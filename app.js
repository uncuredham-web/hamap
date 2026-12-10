(() => {
  // =========================================================================
  // 1. 設定（ローカル直結 / Cloudflare Worker 経由 / GAS連携）
  // =========================================================================
  const CONFIG = {
    // GAS ウェブアプリURL（?char_id=... でキャラ情報・public_summary を取得）
    gasWebAppUrl: "https://script.google.com/macros/s/AKfycbwqGIytlDxh3m7eOYj8iC0UTnnE1ngsn8YTYUpSuuss7LqonsXDaL_5RSqVc2zXV_-J/exec",
    // デプロイした Cloudflare Worker のエンドポイント（末尾スラッシュなし）
    proxyBaseUrl: "https://hamap-dify-proxy.uncured-ham.workers.dev",
    // ローカルDify直結時の既定ベースURL（config.local.js で上書き可能）
    localDifyBaseUrl: "http://localhost/v1",
    // テスト時のユーザー識別子ベース
    userBase: "hamap_tester",
    // Difyからキャラ名が返らない場合のフォールバック（未登録時は charId を表示）
    charNames: {
      aibo_a: "レオン",
      aibo_b: "フィオ",
    },
    // 送信中の代替文字列
    typingPlaceholder: "…",
  };

  const params = new URLSearchParams(window.location.search);
  const rawChar = params.get("char");
  const hasCharParam = rawChar !== null && rawChar.trim() !== "";
  const charId = hasCharParam ? rawChar.trim() : "aibo_a";

  let currentAssistantName = CONFIG.charNames[charId] || charId;

  const STORAGE_KEYS = {
    conversationId: `hamap_dify_conv_${charId}`,
  };

  const charBadge = document.getElementById("charBadge");
  const tabChat = document.getElementById("tabChat");
  const tabSummary = document.getElementById("tabSummary");
  const viewChat = document.getElementById("viewChat");
  const viewSummary = document.getElementById("viewSummary");
  const chatForm = document.getElementById("chatForm");
  const chatLog = document.getElementById("chatLog");
  const messageInput = document.getElementById("messageInput");
  const extraNoteInput = document.getElementById("extraNoteInput");
  const sendBtn = document.getElementById("sendBtn");
  const refreshSummaryBtn = document.getElementById("refreshSummaryBtn");
  const summaryContent = document.getElementById("summaryContent");

  let isSending = false;
  let isLoadingSummary = false;
  let hasLoadedSummaryOnce = false;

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

  updateCharHeaderLabel();

  function getConversationId() {
    return localStorage.getItem(STORAGE_KEYS.conversationId) || "";
  }

  function setConversationId(id) {
    if (id) {
      localStorage.setItem(STORAGE_KEYS.conversationId, id);
    }
  }

  function switchTab(target) {
    const isChat = target === "chat";
    tabChat.classList.toggle("is-active", isChat);
    tabChat.setAttribute("aria-selected", String(isChat));
    viewChat.classList.toggle("is-active", isChat);

    tabSummary.classList.toggle("is-active", !isChat);
    tabSummary.setAttribute("aria-selected", String(!isChat));
    viewSummary.classList.toggle("is-active", !isChat);

    // あらすじタブを開いたとき、まだ未取得なら自動で読み込む
    if (!isChat && !hasLoadedSummaryOnce && !isLoadingSummary) {
      loadCharacterSummary({ silentError: false });
    }
  }

  tabChat.addEventListener("click", () => switchTab("chat"));
  tabSummary.addEventListener("click", () => switchTab("summary"));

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
  // 2. GAS からキャラ情報・公開あらすじ（public_summary）を取得
  // =========================================================================
  function extractNameFromCcfoliaJson(rawJson) {
    if (!rawJson) return "";
    try {
      const parsed = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson;
      const name = parsed?.data?.name;
      return typeof name === "string" ? name.trim() : "";
    } catch (_) {
      return "";
    }
  }

  async function loadCharacterSummary({ silentError = true } = {}) {
    if (!summaryContent || isLoadingSummary) return;

    const baseUrl = String(CONFIG.gasWebAppUrl || "").trim();
    if (!baseUrl || baseUrl.includes("あなたのデプロイID")) {
      if (!silentError) {
        summaryContent.textContent = "GASのウェブアプリURL（CONFIG.gasWebAppUrl）が未設定です。";
      }
      return;
    }

    isLoadingSummary = true;
    if (refreshSummaryBtn) {
      refreshSummaryBtn.disabled = true;
      refreshSummaryBtn.textContent = "読込中...";
    }
    if (!hasLoadedSummaryOnce) {
      summaryContent.textContent = "公開あらすじを読み込み中です...";
    }

    try {
      const url = `${baseUrl}?char_id=${encodeURIComponent(charId)}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const json = await res.json();
      if (!json.ok || !json.data) {
        throw new Error(json.error || "キャラクターデータの取得に失敗しました");
      }

      // ccfolia_json 内のキャラ名があれば初期表示名に反映（Dify応答で上書き可能）
      const sheetCharName = extractNameFromCcfoliaJson(json.data.ccfolia_json);
      if (sheetCharName) {
        currentAssistantName = sheetCharName;
        updateCharHeaderLabel();
      }

      const summaryText = String(json.data.public_summary ?? "").trim();
      summaryContent.textContent =
        summaryText || `まだ公開あらすじはありません（対象: ${currentAssistantName}）。`;
      hasLoadedSummaryOnce = true;
    } catch (err) {
      console.error("あらすじ取得エラー:", err);
      if (!silentError || !hasLoadedSummaryOnce) {
        summaryContent.textContent = `公開あらすじの読み込みに失敗しました: ${err.message}`;
      }
    } finally {
      isLoadingSummary = false;
      if (refreshSummaryBtn) {
        refreshSummaryBtn.disabled = false;
        refreshSummaryBtn.textContent = "再読込";
      }
    }
  }

  // =========================================================================
  // 3. Dify API 呼び出し処理（/chat-messages）
  // =========================================================================
  async function sendToDify({ query, charId, extraNote }) {
    const target = resolveDifyTarget();

    const inputs = {
      mode: "chat",
      char_id: charId,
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

  refreshSummaryBtn.addEventListener("click", () => {
    loadCharacterSummary({ silentError: false });
  });

  // ページ表示時に裏側でキャラ名・公開あらすじを取得しておく
  loadCharacterSummary({ silentError: true });
})();