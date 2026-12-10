(() => {
  // =========================================================================
  // 1. 設定（ローカル直結 / Cloudflare Worker 経由の自動切り替え）
  // =========================================================================
  const CONFIG = {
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
  // 2. Dify API 呼び出し処理（/chat-messages）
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
    summaryContent.textContent = `対象キャラ（${charId} / ${currentAssistantName}）の公開あらすじ表示は、GAS連携時に実装予定です。`;
  });
})();
