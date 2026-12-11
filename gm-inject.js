(() => {
  const CONFIG = {
    gasWebAppUrl: "https://script.google.com/macros/s/AKfycbwqGIytlDxh3m7eOYj8iC0UTnnE1ngsn8YTYUpSuuss7LqonsXDaL_5RSqVc2zXV_-J/exec",
    proxyBaseUrl: "https://hamap-dify-proxy.uncured-ham.workers.dev",
    localDifyBaseUrl: "http://localhost/v1",
    userBase: "hamap_tester",
    charNames: {
      aibo_a: "レオン",
      aibo_b: "こころ",
      proxy_pc1: "ガレス",
    },
  };

  const TYPE_LABELS = {
    check_result: "判定結果・調査結果",
    secret_fact: "秘密・思い出した事実",
    situation_note: "状況変化・補足",
  };

  const targetModeBadge = document.getElementById("targetModeBadge");
  const injectForm = document.getElementById("injectForm");
  const charSelect = document.getElementById("charSelect");
  const injectTypeSelect = document.getElementById("injectTypeSelect");
  const conversationIdInput = document.getElementById("conversationIdInput");
  const contextLabelInput = document.getElementById("contextLabelInput");
  const factInput = document.getElementById("factInput");
  const injectSubmitBtn = document.getElementById("injectSubmitBtn");
  const clearHistoryBtn = document.getElementById("clearHistoryBtn");
  const injectLog = document.getElementById("injectLog");

  let isSubmitting = false;
  let hasLoggedAny = false;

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

  function updateTargetBadge() {
    const target = resolveDifyTarget();
    if (!targetModeBadge) return;
    if (target.mode === "direct-local") {
      targetModeBadge.textContent = "接続先: ローカルDify直結";
      targetModeBadge.title = target.endpoint;
    } else {
      targetModeBadge.textContent = "接続先: Worker経由";
      targetModeBadge.title = target.endpoint;
    }
  }

  function getSelectedCharName(charId) {
    const opt = charSelect?.querySelector(`option[value="${CSS.escape(charId)}"]`);
    if (opt?.dataset.charName) return opt.dataset.charName;
    return CONFIG.charNames[charId] || charId;
  }

  async function populateCharactersFromGas() {
    if (!charSelect || !CONFIG.gasWebAppUrl) return;
    try {
      const res = await fetch(`${CONFIG.gasWebAppUrl}?mode=list`);
      if (!res.ok) return;
      const json = await res.json();
      if (!json.ok || !Array.isArray(json.characters) || json.characters.length === 0) return;

      const previousValue = charSelect.value;
      charSelect.innerHTML = "";

      json.characters.forEach((char) => {
        const id = String(char.char_id || "").trim();
        if (!id) return;
        const name = String(char.char_name || char.name || CONFIG.charNames[id] || id).trim();
        const option = document.createElement("option");
        option.value = id;
        option.dataset.charName = name;
        option.textContent = `${id}（${name}）`;
        charSelect.appendChild(option);
      });

      if (previousValue && charSelect.querySelector(`option[value="${CSS.escape(previousValue)}"]`)) {
        charSelect.value = previousValue;
      }
    } catch {
      // GAS取得失敗時は初期オプションのまま継続
    }
  }

  function buildGmInjectPrompt({ charId, charName, injectType, contextLabel, fact }) {
    const typeLabel = TYPE_LABELS[injectType] || injectType;
    const lines = [
      `[GM_INJECT:${injectType.toUpperCase()}]`,
      `対象キャラクター: ${charName}（${charId}）`,
      `情報種別: ${typeLabel}`,
    ];
    if (contextLabel) {
      lines.push(`対象行動・前提: ${contextLabel}`);
    }
    lines.push(`判明した事実・状況: ${fact}`);
    lines.push(
      "扱い指示: これはキャラクター自身が裏で調べた・思い出した・把握した事実として文脈に保持してください。" +
        "GM・システム・差し込み等のメタ言及は絶対に行わないでください。" +
        "まだプレイヤーから尋ねられていない段階では長々と言及せず、次のターン以降でプレイヤーから促されたら「自分が調べた結果・気づいたこと」として自然に答えてください。" +
        "この差し込み直後の返答は「（了解）」とだけ短く返してください。"
    );
    return lines.join("\n");
  }

  function appendLogEntry(title, detail, isError = false) {
    if (!hasLoggedAny) {
      injectLog.innerHTML = "";
      hasLoggedAny = true;
    }
    const item = document.createElement("div");
    item.className = isError ? "system-notice" : "msg-wrapper assistant";

    if (isError) {
      item.textContent = `${title}: ${detail}`;
    } else {
      const label = document.createElement("div");
      label.className = "speaker-label";
      label.textContent = title;

      const bubble = document.createElement("div");
      bubble.className = "msg assistant";
      bubble.textContent = detail;

      item.appendChild(label);
      item.appendChild(bubble);
    }

    injectLog.appendChild(item);
    injectLog.scrollTop = injectLog.scrollHeight;
  }

  async function sendInjectionToDify({ charId, charName, conversationId, injectType, contextLabel, fact }) {
    const target = resolveDifyTarget();
    const query = buildGmInjectPrompt({
      charId,
      charName,
      injectType,
      contextLabel,
      fact,
    });

    const payload = {
      inputs: {
        mode: "gm_inject",
        char_id: charId,
        char_name: charName,
        inject_type: injectType,
        context_label: contextLabel || "",
        gm_fact: fact,
      },
      query,
      response_mode: "blocking",
      conversation_id: conversationId,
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

    return res.json();
  }

  injectForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const charId = charSelect.value.trim();
    const charName = getSelectedCharName(charId);
    const conversationId = conversationIdInput.value.trim();
    const injectType = injectTypeSelect.value;
    const contextLabel = contextLabelInput.value.trim();
    const fact = factInput.value.trim();

    if (!conversationId || !fact) return;

    isSubmitting = true;
    injectSubmitBtn.disabled = true;
    injectSubmitBtn.textContent = "差し込み中...";

    try {
      const data = await sendInjectionToDify({
        charId,
        charName,
        conversationId,
        injectType,
        contextLabel,
        fact,
      });

      const returnedConvId = data.conversation_id || conversationId;
      appendLogEntry(
        `差し込み完了 → ${charName}（${charId}）`,
        `conv: ${returnedConvId}\n種別: ${TYPE_LABELS[injectType] || injectType}\n事実: ${fact}\nAI受領応答: ${data.answer ?? "（応答なし）"}`
      );
      factInput.value = "";
      contextLabelInput.value = "";
    } catch (err) {
      console.error(err);
      appendLogEntry("差し込みエラー", err.message, true);
    } finally {
      isSubmitting = false;
      injectSubmitBtn.disabled = false;
      injectSubmitBtn.textContent = "情報を差し込む";
    }
  });

  clearHistoryBtn?.addEventListener("click", () => {
    injectLog.innerHTML = `<div class="system-notice">差し込み履歴をクリアしました。</div>`;
    hasLoggedAny = false;
  });

  updateTargetBadge();
  populateCharactersFromGas();
})();