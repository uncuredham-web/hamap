(() => {
  // =========================================================================
  // 1. 設定（ローカル直結 / Cloudflare Worker 経由 / GAS連携）
  // =========================================================================
  const CONFIG = {
    // GAS ウェブアプリURL（?char_id=... でキャラ情報を取得）
    gasWebAppUrl: "https://script.google.com/macros/s/AKfycbwqGIytlDxh3m7eOYj8iC0UTnnE1ngsn8YTYUpSuuss7LqonsXDaL_5RSqVc2zXV_-J/exec",
    // デプロイした Cloudflare Worker のエンドポイント（末尾スラッシュなし）
    proxyBaseUrl: "https://hamap-dify-proxy.uncured-ham.workers.dev",
    // ローカルDify直結時の既定ベースURL（config.local.js で上書き可能）
    localDifyBaseUrl: "http://localhost/v1",
    // テスト時のユーザー識別子ベース
    userBase: "hamap_tester",
    // GAS/Difyからキャラ名が返らない場合のフォールバック
    charNames: {
      aibo_a: "レオン",
      aibo_b: "こころ",
      proxy_pc1: "ガレス",
    },
    // 送信中の代替文字列
    typingPlaceholder: "…",
  };

  const params = new URLSearchParams(window.location.search);
  const rawChar = params.get("char");
  const hasCharParam = rawChar !== null && rawChar.trim() !== "";
  const charId = hasCharParam ? rawChar.trim() : "aibo_a";

  let currentAssistantName = CONFIG.charNames[charId] || charId;
  let currentChatPalette = "";
  let copyFeedbackTimer = null;

  const STORAGE_KEYS = {
    conversationId: `hamap_dify_conv_${charId}`,
  };

  const charBadge = document.getElementById("charBadge");
  const convIdBadge = document.getElementById("convIdBadge");
  const copyConvIdBtn = document.getElementById("copyConvIdBtn");
  const resetChatBtn = document.getElementById("resetChatBtn");
  const tabChat = document.getElementById("tabChat");
  const tabSheet = document.getElementById("tabSheet");
  const viewChat = document.getElementById("viewChat");
  const viewSheet = document.getElementById("viewSheet");
  const chatForm = document.getElementById("chatForm");
  const chatLog = document.getElementById("chatLog");
  const messageInput = document.getElementById("messageInput");
  const extraNoteInput = document.getElementById("extraNoteInput");
  const sendBtn = document.getElementById("sendBtn");
  const refreshSheetBtn = document.getElementById("refreshSheetBtn");
  const printSheetFrame = document.getElementById("printSheetFrame");
  const externalSheetLink = document.getElementById("externalSheetLink");
  const sheetNotice = document.getElementById("sheetNotice");

  let isSending = false;

  function isLocalEnvironment() {
    return (
      window.location.protocol === "file:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1"
    );
  }

  function getLocalConfig() {
    const cfg = window.LOCAL_DIFY_CONFIG;
    if (!cfg || typeof cfg !== "object") return null;
    const apiKey = typeof cfg.apiKey === "string" ? cfg.apiKey.trim() : "";
    if (!apiKey) return null;

    const rawBaseUrl =
      typeof cfg.baseUrl === "string" && cfg.baseUrl.trim()
        ? cfg.baseUrl.trim()
        : CONFIG.localDifyBaseUrl;

    return {
      baseUrl: rawBaseUrl.replace(/\/+$/, ""),
      apiKey,
    };
  }

  function resolveDifyTarget() {
    const localCfg = isLocalEnvironment() ? getLocalConfig() : null;
    if (localCfg) {
      return {
        mode: "direct-local",
        endpoint: `${localCfg.baseUrl}/chat-messages`,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localCfg.apiKey}`,
        },
      };
    }

    const proxyBase = CONFIG.proxyBaseUrl.replace(/\/+$/, "");
    return {
      mode: "worker-proxy",
      endpoint: `${proxyBase}/chat-messages`,
      headers: {
        "Content-Type": "application/json",
      },
    };
  }

  function updateCharHeaderLabel() {
    charBadge.textContent = hasCharParam
      ? `char: ${charId}（${currentAssistantName}）`
      : `char: 未指定（既定: ${charId} / ${currentAssistantName}）`;
  }

  function formatShortConvId(convId) {
    if (!convId) return "";
    if (convId.length <= 18) return convId;
    return `${convId.slice(0, 8)}…${convId.slice(-6)}`;
  }

  function syncConversationUi() {
    const convId = getConversationId();
    if (convIdBadge) {
      if (convId) {
        convIdBadge.textContent = `conv: ${formatShortConvId(convId)}`;
        convIdBadge.title = `会話ID（クリックまたはボタンでコピー）: ${convId}`;
      } else {
        convIdBadge.textContent = "conv: 未発行";
        convIdBadge.title = "初回送信後に会話IDが発行されます";
      }
    }
    if (copyConvIdBtn) {
      copyConvIdBtn.disabled = !convId;
    }
  }

  function setCopyButtonLabel(label) {
    if (!copyConvIdBtn) return;
    copyConvIdBtn.textContent = label;
    if (copyFeedbackTimer) {
      clearTimeout(copyFeedbackTimer);
    }
    copyFeedbackTimer = setTimeout(() => {
      copyConvIdBtn.textContent = "IDコピー";
    }, 1500);
  }

  async function copyTextToClipboard(text) {
    if (!text) return false;
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();

    let copied = false;
    try {
      copied = document.execCommand("copy");
    } finally {
      document.body.removeChild(textarea);
    }
    return copied;
  }

  updateCharHeaderLabel();
  syncConversationUi();

  const sheetController = window.HamapSheetRenderer?.createController({
    charId,
    getFallbackName: () => currentAssistantName,
    onCharacterDataLoaded: ({ charName, chatPalette }) => {
      if (charName) {
        currentAssistantName = charName;
        updateCharHeaderLabel();
      }
      if (typeof chatPalette === "string") {
        currentChatPalette = chatPalette;
      }
    },
    gasWebAppUrl: CONFIG.gasWebAppUrl,
    printFrameEl: printSheetFrame,
    externalSheetLinkEl: externalSheetLink,
    sheetNoticeEl: sheetNotice,
    refreshButtons: [refreshSheetBtn],
  });

  function getConversationId() {
    return localStorage.getItem(STORAGE_KEYS.conversationId) || "";
  }

  function setConversationId(id) {
    if (id) {
      localStorage.setItem(STORAGE_KEYS.conversationId, id);
      syncConversationUi();
    }
  }

  function clearConversationId() {
    localStorage.removeItem(STORAGE_KEYS.conversationId);
    syncConversationUi();
  }

  function switchTab(target) {
    const isChat = target === "chat";

    tabChat?.classList.toggle("is-active", isChat);
    tabChat?.setAttribute("aria-selected", String(isChat));
    viewChat?.classList.toggle("is-active", isChat);

    tabSheet?.classList.toggle("is-active", !isChat);
    tabSheet?.setAttribute("aria-selected", String(!isChat));
    viewSheet?.classList.toggle("is-active", !isChat);

    if (!isChat) {
      sheetController?.ensureLoadedOnTabOpen();
    }
  }

  tabChat?.addEventListener("click", () => switchTab("chat"));
  tabSheet?.addEventListener("click", () => switchTab("sheet"));

  function scrollToBottom() {
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function appendSystemNotice(text) {
    const notice = document.createElement("div");
    notice.className = "system-notice";
    notice.textContent = text;
    chatLog.appendChild(notice);
    scrollToBottom();
  }

  function appendUserMessage(text, note) {
    const wrapper = document.createElement("div");
    wrapper.className = "msg-wrapper user";

    const label = document.createElement("div");
    label.className = "speaker-label";
    label.textContent = "自分";

    const bubble = document.createElement("div");
    bubble.className = "msg user";
    bubble.textContent = note ? `${text}\n[補足: ${note}]` : text;

    wrapper.appendChild(label);
    wrapper.appendChild(bubble);
    chatLog.appendChild(wrapper);
    scrollToBottom();
  }

  function createAssistantWrapper() {
    const wrapper = document.createElement("div");
    wrapper.className = "msg-wrapper assistant";

    const label = document.createElement("div");
    label.className = "speaker-label";
    label.textContent = currentAssistantName;

    const bubble = document.createElement("div");
    bubble.className = "msg assistant";

    wrapper.appendChild(label);
    wrapper.appendChild(bubble);
    chatLog.appendChild(wrapper);
    scrollToBottom();

    return { wrapper, bubble };
  }

  function appendTypingIndicator() {
    const { wrapper, bubble } = createAssistantWrapper();
    bubble.classList.add("is-typing");
    bubble.textContent = CONFIG.typingPlaceholder;
    return wrapper;
  }

  function parseAssistantResponse(rawText) {
    const lines = String(rawText ?? "").split(/\r?\n/);
    let detectedCharName = "";
    const proposals = [];
    const bodyLines = [];

    for (const line of lines) {
      const trimmed = line.trim();

      // [[CHAR_NAME:キャラ名]] を抽出（本文には残さない）
      const charMatch = trimmed.match(/^\[\[CHAR_NAME:(.+?)\]\]$/);
      if (charMatch) {
        detectedCharName = charMatch[1].trim();
        continue;
      }

      if (trimmed.startsWith("💡 判定提案：")) {
        proposals.push(trimmed);
        continue;
      }

      bodyLines.push(line);
    }

    return {
      bodyText: bodyLines.join("\n").trim(),
      proposals,
      detectedCharName,
    };
  }

  function renderAssistantContent(wrapper, bubble, rawText) {
    const { bodyText, proposals, detectedCharName } = parseAssistantResponse(rawText);

    if (detectedCharName) {
      currentAssistantName = detectedCharName;
      updateCharHeaderLabel();
    }

    const labelEl = wrapper?.querySelector(".speaker-label");
    if (labelEl) {
      labelEl.textContent = currentAssistantName;
    }

    bubble.classList.remove("is-typing");
    bubble.textContent = bodyText || "（応答テキストが空でした）";

    for (const prop of proposals) {
      const chip = document.createElement("div");
      chip.className = "proposal-chip";
      chip.textContent = prop;
      bubble.appendChild(chip);
    }
  }

  function replaceTypingWithAssistantMessage(typingWrapper, rawText) {
    if (!typingWrapper) {
      const created = createAssistantWrapper();
      renderAssistantContent(created.wrapper, created.bubble, rawText);
      scrollToBottom();
      return;
    }
    const bubble = typingWrapper.querySelector(".msg.assistant");
    renderAssistantContent(typingWrapper, bubble, rawText);
    scrollToBottom();
  }

  // URLクエリ ?char= が指定されていないときだけ案内を表示
  if (!hasCharParam) {
    appendSystemNotice("?char=aibo_a のようにURLクエリを指定して相棒を呼び出せます。");
  }

  // =========================================================================
  // 2. Dify API 呼び出し処理（/chat-messages）
  // =========================================================================
  async function sendToDify({ query, charId, extraNote, chatPalette }) {
    const target = resolveDifyTarget();

    const inputs = {
      mode: "chat",
      char_id: charId,
      char_name: currentAssistantName,
      chat_palette: chatPalette || "",
      extra_note: extraNote || "",
    };

    const payload = {
      inputs,
      query,
      response_mode: "blocking",
      conversation_id: getConversationId(),
      user: `${CONFIG.userBase}_${charId}`,
    };

    const res = await fetch(target.endpoint, {
      method: "POST",
      headers: target.headers,
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}: ${errBody || res.statusText}`);
    }

    const data = await res.json();
    if (data.conversation_id) {
      setConversationId(data.conversation_id);
    }

    return data.answer ?? "";
  }

  async function submitMessage() {
    if (isSending) return;

    const text = messageInput.value.trim();
    const note = extraNoteInput.value.trim();
    if (!text) return;

    isSending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = "送信中...";

    appendUserMessage(text, note);
    messageInput.value = "";
    extraNoteInput.value = "";

    const typingWrapper = appendTypingIndicator();

    try {
      const answer = await sendToDify({
        query: text,
        charId,
        extraNote: note,
        chatPalette: currentChatPalette,
      });
      replaceTypingWithAssistantMessage(typingWrapper, answer);
    } catch (err) {
      console.error(err);
      typingWrapper?.remove();
      appendSystemNotice(`Dify呼び出しエラー: ${err.message}`);
    } finally {
      isSending = false;
      sendBtn.disabled = false;
      sendBtn.textContent = "送信";
      messageInput.focus();
    }
  }

  copyConvIdBtn?.addEventListener("click", async () => {
    const convId = getConversationId();
    if (!convId) return;

    try {
      const ok = await copyTextToClipboard(convId);
      if (ok) {
        setCopyButtonLabel("コピー済み");
      } else {
        setCopyButtonLabel("コピー失敗");
        appendSystemNotice(`会話IDの自動コピーに失敗しました。手動で控えてください: ${convId}`);
      }
    } catch (err) {
      console.error(err);
      setCopyButtonLabel("コピー失敗");
      appendSystemNotice(`会話IDのコピー中にエラーが発生しました: ${convId}`);
    }
  });

  resetChatBtn?.addEventListener("click", () => {
    if (isSending) return;
    if (!confirm(`${currentAssistantName}との会話履歴をリセットしますか？`)) return;

    clearConversationId();
    chatLog.innerHTML = "";
    appendSystemNotice("会話履歴をリセットしました（新しい会話として開始します）。");
    messageInput.focus();
  });

  messageInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    if (e.shiftKey) {
      return;
    }
    e.preventDefault();
    submitMessage();
  });

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    submitMessage();
  });

  refreshSheetBtn?.addEventListener("click", () => {
    sheetController?.load({ silentError: false });
  });

  // ページ表示時に裏側でキャラ情報（char_name / print_url / chat_palette）を取得しておく
  sheetController?.load({ silentError: true });
})();