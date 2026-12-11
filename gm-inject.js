(() => {
  const CONFIG = {
    gasWebAppUrl: "https://script.google.com/macros/s/AKfycbwqGIytlDxh3m7eOYj8iC0UTnnE1ngsn8YTYUpSuuss7LqonsXDaL_5RSqVc2zXV_-J/exec",
    proxyBaseUrl: "https://hamap-dify-proxy.uncured-ham.workers.dev",
    defaultGroupKickWorkerUrl: "https://hamap-group-kick.uncured-ham.workers.dev",
    localDifyBaseUrl: "http://localhost/v1",
    userBase: "hamap_tester",
    charNames: {
      aibo_a: "レオン",
      aibo_b: "こころ",
      proxy_pc1: "ガレス",
    },
  };

  const GROUP_SETTINGS_STORAGE_KEY = "hamap_group_kick_ui_v1";

  const TYPE_LABELS = {
    check_result: "判定結果・調査結果",
    secret_fact: "秘密・思い出した事実",
    situation_note: "状況変化・補足",
  };

  // 共通ヘッダ
  const targetModeBadge = document.getElementById("targetModeBadge");

  // 全体チャットキックUI
  const groupKickForm = document.getElementById("groupKickForm");
  const groupKickWorkerUrlInput = document.getElementById("groupKickWorkerUrlInput");
  const discordChannelIdInput = document.getElementById("discordChannelIdInput");
  const discordThreadIdInput = document.getElementById("discordThreadIdInput");
  const logLimitInput = document.getElementById("logLimitInput");
  const partyMembersInput = document.getElementById("partyMembersInput");
  const groupKickTargetList = document.getElementById("groupKickTargetList");
  const groupCommonNoteInput = document.getElementById("groupCommonNoteInput");
  const groupKickSubmitBtn = document.getElementById("groupKickSubmitBtn");
  const clearGroupKickLogBtn = document.getElementById("clearGroupKickLogBtn");
  const groupKickLog = document.getElementById("groupKickLog");

  // 既存：裏ルート情報差し込みUI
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
  let isGroupKicking = false;
  let hasLoggedAny = false;
  let hasGroupKickLoggedAny = false;

  let loadedCharacters = [
    { char_id: "aibo_a", char_name: "レオン", avatar_url: "" },
    { char_id: "aibo_b", char_name: "こころ", avatar_url: "" },
    { char_id: "proxy_pc1", char_name: "ガレス", avatar_url: "" },
  ];

  // =========================================================================
  // 1. 接続先解決（index.html / conn-config.js と共通）
  // =========================================================================
  function resolveDifyTarget() {
    const localCfg = window.LOCAL_DIFY_CONFIG && typeof window.LOCAL_DIFY_CONFIG === "object"
      ? window.LOCAL_DIFY_CONFIG
      : null;

    if (window.HamapConnConfig) {
      return window.HamapConnConfig.resolveTarget({
        proxyBaseUrl: CONFIG.proxyBaseUrl,
        fallbackLocalBaseUrl: localCfg?.baseUrl || CONFIG.localDifyBaseUrl,
        localApiKey: localCfg?.apiKey || "",
      });
    }

    const proxyBase = CONFIG.proxyBaseUrl.replace(/\/+$/, "");
    return {
      mode: "tunnel",
      label: "Worker経由",
      endpoint: `${proxyBase}/chat-messages`,
      headers: {
        "Content-Type": "application/json",
      },
      tunnelUrl: "",
      vpsBaseUrl: "",
    };
  }

  function ensureDifyV1BaseUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim().replace(/\/+$/, "");
    if (!trimmed) return "";
    return trimmed.endsWith("/v1") ? trimmed : `${trimmed}/v1`;
  }

  function updateTargetBadge() {
    const target = resolveDifyTarget();
    if (!targetModeBadge) return;
    targetModeBadge.textContent = `接続先: ${target.label}`;
    targetModeBadge.title = target.endpoint;
  }

  // =========================================================================
  // 2. 全体チャットWorker用 設定の保存・復元 & キャラ一覧UI生成
  // =========================================================================
  function loadGroupUiSettings() {
    try {
      const raw = localStorage.getItem(GROUP_SETTINGS_STORAGE_KEY);
      if (!raw) return {};
      return JSON.parse(raw) || {};
    } catch {
      return {};
    }
  }

  function saveGroupUiSettings() {
    const data = {
      workerUrl: groupKickWorkerUrlInput?.value.trim() || "",
      channelId: discordChannelIdInput?.value.trim() || "",
      threadId: discordThreadIdInput?.value.trim() || "",
      limit: Number(logLimitInput?.value || 20),
      partyMembers: partyMembersInput?.value.trim() || "",
    };
    localStorage.setItem(GROUP_SETTINGS_STORAGE_KEY, JSON.stringify(data));
  }

  function restoreGroupUiSettings() {
    const saved = loadGroupUiSettings();
    if (groupKickWorkerUrlInput) {
      groupKickWorkerUrlInput.value = saved.workerUrl || CONFIG.defaultGroupKickWorkerUrl;
    }
    if (discordChannelIdInput && saved.channelId) {
      discordChannelIdInput.value = saved.channelId;
    }
    if (discordThreadIdInput && saved.threadId) {
      discordThreadIdInput.value = saved.threadId;
    }
    if (logLimitInput && saved.limit) {
      logLimitInput.value = String(saved.limit);
    }
    if (partyMembersInput && saved.partyMembers) {
      partyMembersInput.value = saved.partyMembers;
    }
  }

  function renderGroupKickTargetList() {
    if (!groupKickTargetList) return;
    groupKickTargetList.innerHTML = "";

    loadedCharacters.forEach((char, idx) => {
      const row = document.createElement("div");
      row.style.display = "flex";
      row.style.gap = "8px";
      row.style.alignItems = "center";
      row.style.flexWrap = "wrap";

      const label = document.createElement("label");
      label.style.display = "flex";
      label.style.alignItems = "center";
      label.style.gap = "6px";
      label.style.minWidth = "170px";
      label.style.cursor = "pointer";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "group-target-checkbox";
      checkbox.dataset.charId = char.char_id;
      checkbox.dataset.charName = char.char_name;
      checkbox.dataset.avatarUrl = char.avatar_url || "";
      if (idx === 0) {
        checkbox.checked = true;
      }

      const nameSpan = document.createElement("span");
      nameSpan.textContent = `${char.char_name}（${char.char_id}）`;

      label.appendChild(checkbox);
      label.appendChild(nameSpan);

      const noteInput = document.createElement("input");
      noteInput.type = "text";
      noteInput.className = "extra-note-input group-target-note";
      noteInput.dataset.charId = char.char_id;
      noteInput.style.flex = "1";
      noteInput.style.minWidth = "200px";
      noteInput.placeholder = `${char.char_name}への個別補足（任意）`;

      row.appendChild(label);
      row.appendChild(noteInput);
      groupKickTargetList.appendChild(row);
    });
  }

  function appendLogToContainer(container, flagRef, title, detail, isError = false) {
    if (!container) return;
    if (!flagRef.value) {
      container.innerHTML = "";
      flagRef.value = true;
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

    container.appendChild(item);
    container.scrollTop = container.scrollHeight;
  }

  // =========================================================================
  // 3. 全体チャットWorker 実行処理
  // =========================================================================
  groupKickForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isGroupKicking) return;

    const workerUrl = (groupKickWorkerUrlInput?.value || "").trim().replace(/\/+$/, "");
    const channelId = (discordChannelIdInput?.value || "").trim();
    const threadId = (discordThreadIdInput?.value || "").trim();
    const limit = Number(logLimitInput?.value || 20);
    const commonGmNote = (groupCommonNoteInput?.value || "").trim();
    const partyMembers = (partyMembersInput?.value || "")
      .split(/[、,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (!workerUrl) {
      appendLogToContainer(
        groupKickLog,
        { get value() { return hasGroupKickLoggedAny; }, set value(v) { hasGroupKickLoggedAny = v; } },
        "入力エラー",
        "全体チャットWorker URLを入力してください。",
        true
      );
      return;
    }

    if (!channelId && !threadId) {
      appendLogToContainer(
        groupKickLog,
        { get value() { return hasGroupKickLoggedAny; }, set value(v) { hasGroupKickLoggedAny = v; } },
        "入力エラー",
        "channel_id または thread_id のどちらかを入力してください。",
        true
      );
      return;
    }

    const checkboxes = Array.from(document.querySelectorAll(".group-target-checkbox:checked"));
    if (checkboxes.length === 0) {
      appendLogToContainer(
        groupKickLog,
        { get value() { return hasGroupKickLoggedAny; }, set value(v) { hasGroupKickLoggedAny = v; } },
        "入力エラー",
        "発言させるAIキャラクターを1人以上チェックしてください。",
        true
      );
      return;
    }

    const connTarget = resolveDifyTarget();
    if (connTarget.mode === "local") {
      appendLogToContainer(
        groupKickLog,
        { get value() { return hasGroupKickLoggedAny; }, set value(v) { hasGroupKickLoggedAny = v; } },
        "接続先エラー",
        "現在『① ローカル直結』になっています。Cloudflare WorkerからDifyへ接続するため、ポータル画面（index.html）で『② クイックトンネル』に切り替えてURLを保存してください。",
        true
      );
      return;
    }

    if (connTarget.mode === "tunnel" && !connTarget.tunnelUrl) {
      appendLogToContainer(
        groupKickLog,
        { get value() { return hasGroupKickLoggedAny; }, set value(v) { hasGroupKickLoggedAny = v; } },
        "接続先エラー",
        "クイックトンネルURLが未設定です。ポータル画面（index.html）から設定してください。",
        true
      );
      return;
    }

    const targets = checkboxes.map((cb) => {
      const cid = cb.dataset.charId || "";
      const noteEl = document.querySelector(`.group-target-note[data-char-id="${CSS.escape(cid)}"]`);
      return {
        char_id: cid,
        char_name: cb.dataset.charName || cid,
        avatar_url: cb.dataset.avatarUrl || "",
        gm_note: noteEl ? noteEl.value.trim() : "",
      };
    });

    saveGroupUiSettings();

    const payload = {
      mode: "ai_kick",
      channel_id: channelId,
      thread_id: threadId,
      party_members: partyMembers,
      targets,
      gm_note: commonGmNote,
      limit,
      inputs: {
        connection_mode: connTarget.mode,
        tunnel_url: connTarget.mode === "tunnel" ? ensureDifyV1BaseUrl(connTarget.tunnelUrl) : "",
        vps_base_url: connTarget.mode === "vps" ? ensureDifyV1BaseUrl(connTarget.vpsBaseUrl) : "",
      },
    };

    isGroupKicking = true;
    groupKickSubmitBtn.disabled = true;
    groupKickSubmitBtn.textContent = "AI発言キック実行中...";

    const logFlagRef = {
      get value() { return hasGroupKickLoggedAny; },
      set value(v) { hasGroupKickLoggedAny = v; },
    };

    try {
      const res = await fetch(workerUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const errMsg = data?.error || `HTTP ${res.status} ${res.statusText}`;
        throw new Error(errMsg);
      }

      const lines = (data.results || []).map((r) => {
        const status = r.posted ? "投稿済" : "未投稿（空応答）";
        return `【${r.char_name}（${status}）】\n${r.answer || "（応答なし）"}`;
      });

      appendLogToContainer(
        groupKickLog,
        logFlagRef,
        `キック完了（対象ID: ${data.target_channel_or_thread_id}）`,
        lines.join("\n\n") || "完了しました。"
      );
    } catch (err) {
      console.error(err);
      appendLogToContainer(groupKickLog, logFlagRef, "キックエラー", err.message, true);
    } finally {
      isGroupKicking = false;
      groupKickSubmitBtn.disabled = false;
      groupKickSubmitBtn.textContent = "選択したAIを発言させる";
    }
  });

  clearGroupKickLogBtn?.addEventListener("click", () => {
    if (groupKickLog) {
      groupKickLog.innerHTML = `<div class="system-notice">実行ログをクリアしました。</div>`;
    }
    hasGroupKickLoggedAny = false;
  });

  // =========================================================================
  // 4. キャラクター一覧の取得（GAS連携）
  // =========================================================================
  function getSelectedCharName(charId) {
    const opt = charSelect?.querySelector(`option[value="${CSS.escape(charId)}"]`);
    if (opt?.dataset.charName) return opt.dataset.charName;
    return CONFIG.charNames[charId] || charId;
  }

  async function populateCharactersFromGas() {
    renderGroupKickTargetList();
    if (!CONFIG.gasWebAppUrl) return;

    try {
      const res = await fetch(`${CONFIG.gasWebAppUrl}?mode=list`);
      if (!res.ok) return;
      const json = await res.json();
      if (!json.ok || !Array.isArray(json.characters) || json.characters.length === 0) return;

      loadedCharacters = json.characters
        .map((char) => {
          const id = String(char.char_id || "").trim();
          if (!id) return null;
          return {
            char_id: id,
            char_name: String(char.char_name || char.name || CONFIG.charNames[id] || id).trim(),
            avatar_url: String(char.avatar_url || "").trim(),
          };
        })
        .filter(Boolean);

      renderGroupKickTargetList();

      if (charSelect) {
        const previousValue = charSelect.value;
        charSelect.innerHTML = "";

        loadedCharacters.forEach((char) => {
          const option = document.createElement("option");
          option.value = char.char_id;
          option.dataset.charName = char.char_name;
          option.textContent = `${char.char_id}（${char.char_name}）`;
          charSelect.appendChild(option);
        });

        if (previousValue && charSelect.querySelector(`option[value="${CSS.escape(previousValue)}"]`)) {
          charSelect.value = previousValue;
        }
      }
    } catch {
      // GAS取得失敗時は初期リストのまま継続
    }
  }

  // =========================================================================
  // 5. 既存：スレッド文脈への情報差し込み（裏ルート）
  // =========================================================================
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
    appendLogToContainer(
      injectLog,
      { get value() { return hasLoggedAny; }, set value(v) { hasLoggedAny = v; } },
      title,
      detail,
      isError
    );
  }

  async function sendInjectionToDify({ charId, charName, conversationId, injectType, contextLabel, fact }) {
    const target = resolveDifyTarget();
    if (target.mode === "tunnel" && !target.tunnelUrl) {
      throw new Error("クイックトンネルURLが未設定です。ポータル画面（index.html）から設定してください。");
    }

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
        connection_mode: target.mode,
        tunnel_url: target.mode === "tunnel" ? target.tunnelUrl : "",
        vps_base_url: target.mode === "vps" ? target.vpsBaseUrl : "",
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

  window.addEventListener("hamap:conn-config-changed", updateTargetBadge);
  restoreGroupUiSettings();
  updateTargetBadge();
  populateCharactersFromGas();
})();
