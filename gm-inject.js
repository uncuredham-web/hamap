(() => {
  const GM_AVATAR_URL = "https://uncuredham-web.github.io/hamap/avatars/gm.png";
  const NPC_AVATAR_BASE = "https://uncuredham-web.github.io/hamap/avatars/npc";

  function buildNpcAvatarUrl(username) {
    const name = String(username || "").trim();
    if (!name) return "";
    return `${NPC_AVATAR_BASE}/${encodeURIComponent(name)}.png`;
  }

  function normalizeRoleType(roleType) {
    return String(roleType || "").trim().toLowerCase();
  }

  const CONFIG = {
    gasWebAppUrl: "https://script.google.com/macros/s/AKfycbwqGIytlDxh3m7eOYj8iC0UTnnE1ngsn8YTYUpSuuss7LqonsXDaL_5RSqVc2zXV_-J/exec",
    proxyBaseUrl: "https://hamap-dify-proxy.uncured-ham.workers.dev",
    defaultGroupKickWorkerUrl: "https://hamap-group-kick.uncured-ham.workers.dev",
    localDifyBaseUrl: "http://localhost/v1",
    userBase: "hamap_tester",
    maxInjectTabs: 3,
    charNames: {
      aibo_a: "レオン",
      aibo_b: "こころ",
      proxy_pc1: "ガレス",
    },
    gmPresets: [
      {
        label: "シーン転換",
        username: "GM進行",
        avatar_url: GM_AVATAR_URL,
        content: "━━━ シーン転換：【新規エリア名】 ━━━\n周囲の状況を確認してください。",
        quote: true,
      },
      {
        label: "判定・進行アナウンス",
        username: "GM進行",
        avatar_url: GM_AVATAR_URL,
        content: "【進行】状況が動きました。行動宣言や必要な判定を行ってください。",
        quote: true,
      },
      {
        label: "パーティ分割案内",
        username: "GM進行",
        avatar_url: GM_AVATAR_URL,
        content: "【別行動】ここから二手に分かれて行動します。それぞれの班で進行します。",
        quote: true,
      },
    ],
  };

  const STORAGE_KEYS = {
    groupSettings: "hamap_group_kick_ui_v1",
    convByChar: "hamap_gm_conv_by_char_v1",
  };

  const TYPE_LABELS = {
    check_result: "判定結果・調査結果",
    secret_fact: "秘密・思い出した事実",
    situation_note: "状況変化・補足",
  };

  const targetModeBadge = document.getElementById("targetModeBadge");
  const reloadGasBtn = document.getElementById("reloadGasBtn");
  const saveCommonSettingsBtn = document.getElementById("saveCommonSettingsBtn");
  const quickSheetSyncBtn = document.getElementById("quickSheetSyncBtn");
  const sheetSyncStatus = document.getElementById("sheetSyncStatus");

  const groupKickWorkerUrlInput = document.getElementById("groupKickWorkerUrlInput");
  const discordChannelIdInput = document.getElementById("discordChannelIdInput");
  const discordThreadIdInput = document.getElementById("discordThreadIdInput");
  const logLimitInput = document.getElementById("logLimitInput");
  const partyMembersInput = document.getElementById("partyMembersInput");
  const globalSceneInput = document.getElementById("globalSceneInput");

  const injectCharTabs = document.getElementById("injectCharTabs");
  const injectForm = document.getElementById("injectForm");
  const charSelect = document.getElementById("charSelect");
  const injectTypeSelect = document.getElementById("injectTypeSelect");
  const conversationIdInput = document.getElementById("conversationIdInput");
  const contextLabelInput = document.getElementById("contextLabelInput");
  const factInput = document.getElementById("factInput");
  const injectSubmitBtn = document.getElementById("injectSubmitBtn");

  const groupKickForm = document.getElementById("groupKickForm");
  const groupKickTargetList = document.getElementById("groupKickTargetList");
  const groupCommonNoteInput = document.getElementById("groupCommonNoteInput");
  const groupKickSubmitBtn = document.getElementById("groupKickSubmitBtn");

  const npcPostForm = document.getElementById("npcPostForm");
  const npcPresetButtons = document.getElementById("npcPresetButtons");
  const npcAvatarPreview = document.getElementById("npcAvatarPreview");
  const npcUsernameInput = document.getElementById("npcUsernameInput");
  const npcAvatarUrlInput = document.getElementById("npcAvatarUrlInput");
  const npcContentInput = document.getElementById("npcContentInput");
  const npcPostSubmitBtn = document.getElementById("npcPostSubmitBtn");

  const gmNoticeForm = document.getElementById("gmNoticeForm");
  const gmPresetButtons = document.getElementById("gmPresetButtons");
  const gmAvatarPreview = document.getElementById("gmAvatarPreview");
  const gmUsernameInput = document.getElementById("gmUsernameInput");
  const gmAvatarUrlInput = document.getElementById("gmAvatarUrlInput");
  const gmNoticeContentInput = document.getElementById("gmNoticeContentInput");
  const gmFormatQuoteCheckbox = document.getElementById("gmFormatQuoteCheckbox");
  const gmSyncSheetCheckbox = document.getElementById("gmSyncSheetCheckbox");
  const gmSelectAllCharsBtn = document.getElementById("gmSelectAllCharsBtn");
  const gmClearCharsBtn = document.getElementById("gmClearCharsBtn");
  const gmSheetTargetChecks = document.getElementById("gmSheetTargetChecks");
  const gmUpdateSceneInput = document.getElementById("gmUpdateSceneInput");
  const gmUpdateMembersInput = document.getElementById("gmUpdateMembersInput");
  const gmUpdateMemoryInput = document.getElementById("gmUpdateMemoryInput");
  const gmNoticeSubmitBtn = document.getElementById("gmNoticeSubmitBtn");

  const unifiedLog = document.getElementById("unifiedLog");
  const clearAllLogsBtn = document.getElementById("clearAllLogsBtn");

  let isBusy = false;
  const injectActionStatus = document.getElementById("injectActionStatus");
  const groupKickActionStatus = document.getElementById("groupKickActionStatus");
  const npcPostActionStatus = document.getElementById("npcPostActionStatus");
  const gmNoticeActionStatus = document.getElementById("gmNoticeActionStatus");

  const floatingLogCard = document.getElementById("floatingLogCard");
  const toggleFollowLogBtn = document.getElementById("toggleFollowLogBtn");
  const toggleCompactLogBtn = document.getElementById("toggleCompactLogBtn");
  const floatingLogDot = document.getElementById("floatingLogDot");
  const floatingLatestTitle = document.getElementById("floatingLatestTitle");
  const floatingLatestDetail = document.getElementById("floatingLatestDetail");

  let submitCooldownTimer = null;
  let followLogEnabled = true;
  let compactLogEnabled = false;

  const BUTTON_DEFAULT_LABELS = new Map([
    [injectSubmitBtn, injectSubmitBtn?.textContent || "情報を差し込む"],
    [groupKickSubmitBtn, groupKickSubmitBtn?.textContent || "選択したAIを発言させる"],
    [npcPostSubmitBtn, npcPostSubmitBtn?.textContent || "NPC発言を投稿"],
    [gmNoticeSubmitBtn, gmNoticeSubmitBtn?.textContent || "GM通知（＋シート連動）を送信"],
    [quickSheetSyncBtn, quickSheetSyncBtn?.textContent || "シート状態を一括反映"],
  ]);

  function setActionStatus(el, text, state = "idle") {
    if (!el) return;
    el.textContent = text;
    el.classList.remove("is-running", "is-success", "is-error");
    if (state === "running") el.classList.add("is-running");
    if (state === "success") el.classList.add("is-success");
    if (state === "error") el.classList.add("is-error");
  }

  function updateFloatingLog(title, detail, state = "idle") {
    if (floatingLatestTitle) {
      floatingLatestTitle.textContent = title;
    }
    if (floatingLatestDetail) {
      floatingLatestDetail.textContent = detail;
    }
    if (floatingLogDot) {
      floatingLogDot.classList.remove("is-running", "is-success", "is-error");
      if (state === "running") floatingLogDot.classList.add("is-running");
      if (state === "success") floatingLogDot.classList.add("is-success");
      if (state === "error") floatingLogDot.classList.add("is-error");
    }
  }

  function applyFloatingLogLayout() {
    if (!floatingLogCard) return;
    floatingLogCard.classList.toggle("is-detached", !followLogEnabled);
    floatingLogCard.classList.toggle("is-compact", compactLogEnabled);
    if (toggleFollowLogBtn) {
      toggleFollowLogBtn.textContent = followLogEnabled ? "追従: ON" : "追従: ページ下部に固定";
    }
    if (toggleCompactLogBtn) {
      toggleCompactLogBtn.textContent = compactLogEnabled ? "展開" : "折りたたみ";
    }
  }

  toggleFollowLogBtn?.addEventListener("click", () => {
    followLogEnabled = !followLogEnabled;
    applyFloatingLogLayout();
  });

  toggleCompactLogBtn?.addEventListener("click", () => {
    compactLogEnabled = !compactLogEnabled;
    applyFloatingLogLayout();
  });

  applyFloatingLogLayout();
  let hasLoggedAny = false;
  let activeInjectCharId = "aibo_a";
  let npcAvatarManuallyEdited = false;
  let loadedCharacters = [
    { char_id: "aibo_a", char_name: "レオン", role_type: "partner", avatar_url: "", current_scene: "", party_members: "" },
    { char_id: "aibo_b", char_name: "こころ", role_type: "partner", avatar_url: "", current_scene: "", party_members: "" },
    { char_id: "proxy_pc1", char_name: "ガレス", role_type: "proxy", avatar_url: "", current_scene: "", party_members: "" },
  ];

  // =========================================================================
  // ロール種別フィルタヘルパー
  // =========================================================================
  function isPartnerOrProxy(roleType) {
    const r = normalizeRoleType(roleType);
    return r === "partner" || r === "proxy";
  }

  // ① 会話差し込み（個別トーク）: partner / proxy 対象
  function getInjectCandidateChars() {
    const filtered = loadedCharacters.filter((c) => isPartnerOrProxy(c.role_type));
    return (filtered.length > 0 ? filtered : loadedCharacters).slice(0, CONFIG.maxInjectTabs);
  }

  // ② 全体チャットAIキック: role_type が partner または proxy のみ
  function getAiKickCandidateChars() {
    return loadedCharacters.filter((c) => isPartnerOrProxy(c.role_type));
  }

  // ③ 全体チャットNPCポストのプリセット: role_type が npc のみ（＋先頭に「手入力」）
  function getNpcPresetChars() {
    return loadedCharacters.filter((c) => normalizeRoleType(c.role_type) === "npc");
  }

  // ④ 全体チャットGM（シート連動）および一括シート更新: role_type が partner または proxy のみ
  function getSheetUpdateTargetChars() {
    return loadedCharacters.filter((c) => isPartnerOrProxy(c.role_type));
  }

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
      headers: { "Content-Type": "application/json" },
      tunnelUrl: "",
      vpsBaseUrl: "",
    };
  }

  function ensureDifyV1BaseUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim().replace(/\/+$/, "");
    if (!trimmed) return "";
    return trimmed.endsWith("/v1") ? trimmed : `${trimmed}/v1`;
  }

  function getWorkerUrl() {
    return (groupKickWorkerUrlInput?.value || CONFIG.defaultGroupKickWorkerUrl || "")
      .trim()
      .replace(/\/+$/, "");
  }

  function updateTargetBadge() {
    const target = resolveDifyTarget();
    if (!targetModeBadge) return;
    targetModeBadge.textContent = `接続先: ${target.label}`;
    targetModeBadge.title = target.endpoint;
  }

  function loadCommonSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.groupSettings);
      return raw ? JSON.parse(raw) || {} : {};
    } catch {
      return {};
    }
  }

  function saveCommonSettings() {
    const data = {
      workerUrl: (groupKickWorkerUrlInput?.value || "").trim(),
      channelId: (discordChannelIdInput?.value || "").trim(),
      threadId: (discordThreadIdInput?.value || "").trim(),
      limit: Number(logLimitInput?.value || 20),
      partyMembers: (partyMembersInput?.value || "").trim(),
      currentScene: (globalSceneInput?.value || "").trim(),
    };
    localStorage.setItem(STORAGE_KEYS.groupSettings, JSON.stringify(data));
    appendLog("共通設定保存", "Worker / チャンネル・スレッド / シーン設定を保存しました。");
  }

  function restoreCommonSettings() {
    const saved = loadCommonSettings();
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
    if (globalSceneInput && saved.currentScene) {
      globalSceneInput.value = saved.currentScene;
    }
  }

  function loadConvMap() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.convByChar);
      return raw ? JSON.parse(raw) || {} : {};
    } catch {
      return {};
    }
  }

  function saveConvIdForChar(charId, convId) {
    if (!charId || !convId) return;
    const map = loadConvMap();
    map[charId] = convId.trim();
    localStorage.setItem(STORAGE_KEYS.convByChar, JSON.stringify(map));
  }

  function appendLog(title, detail, isError = false) {
    const now = new Date().toLocaleTimeString("ja-JP", { hour12: false });
    updateFloatingLog(`[${now}] ${title}`, detail, isError ? "error" : "success");

    if (!unifiedLog) return;
    if (!hasLoggedAny) {
      unifiedLog.innerHTML = "";
      hasLoggedAny = true;
    }

    if (isError) {
      const notice = document.createElement("div");
      notice.className = "system-notice";
      notice.textContent = `[${now}] ${title}: ${detail}`;
      unifiedLog.appendChild(notice);
    } else {
      const wrapper = document.createElement("div");
      wrapper.className = "msg-wrapper assistant";

      const label = document.createElement("div");
      label.className = "speaker-label";
      label.textContent = `[${now}] ${title}`;

      const bubble = document.createElement("div");
      bubble.className = "msg assistant";
      bubble.textContent = detail;

      wrapper.appendChild(label);
      wrapper.appendChild(bubble);
      unifiedLog.appendChild(wrapper);
    }

    unifiedLog.scrollTop = unifiedLog.scrollHeight;
  }

  function setBusyState(busy, activeBtn = null) {
    if (submitCooldownTimer) {
      clearTimeout(submitCooldownTimer);
      submitCooldownTimer = null;
    }

    if (busy) {
      isBusy = true;
      BUTTON_DEFAULT_LABELS.forEach((defaultLabel, btn) => {
        if (!btn) return;
        btn.disabled = true;
        if (btn === activeBtn) {
          btn.dataset.prevLabel = btn.textContent;
          btn.textContent = "送信中...";
          btn.classList.add("is-submitting");
        }
      });
    } else {
      // 連打防止のため解除後も短いクールダウンを設ける
      submitCooldownTimer = setTimeout(() => {
        isBusy = false;
        BUTTON_DEFAULT_LABELS.forEach((defaultLabel, btn) => {
          if (!btn) return;
          btn.disabled = false;
          btn.classList.remove("is-submitting");
          if (btn.dataset.prevLabel) {
            btn.textContent = defaultLabel;
            delete btn.dataset.prevLabel;
          }
        });
      }, 450);
    }
  }

  function renderInjectTabsAndSelect() {
    const candidates = getInjectCandidateChars();
    if (!candidates.some((c) => c.char_id === activeInjectCharId)) {
      activeInjectCharId = candidates[0]?.char_id || "aibo_a";
    }

    if (injectCharTabs) {
      injectCharTabs.innerHTML = "";
      candidates.forEach((char) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `gm-char-tab${char.char_id === activeInjectCharId ? " is-active" : ""}`;
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", String(char.char_id === activeInjectCharId));
        btn.textContent = `${char.char_name}（${char.char_id}）`;
        btn.addEventListener("click", () => {
          selectInjectChar(char.char_id);
        });
        injectCharTabs.appendChild(btn);
      });
    }

    if (charSelect) {
      charSelect.innerHTML = "";
      candidates.forEach((char) => {
        const opt = document.createElement("option");
        opt.value = char.char_id;
        opt.dataset.charName = char.char_name;
        opt.textContent = `${char.char_name}（${char.char_id}）`;
        charSelect.appendChild(opt);
      });
      charSelect.value = activeInjectCharId;
    }

    const convMap = loadConvMap();
    if (conversationIdInput && convMap[activeInjectCharId] && !conversationIdInput.value) {
      conversationIdInput.value = convMap[activeInjectCharId];
    }
  }

  function selectInjectChar(charId) {
    activeInjectCharId = charId;
    if (charSelect && charSelect.value !== charId) {
      charSelect.value = charId;
    }
    const convMap = loadConvMap();
    if (conversationIdInput) {
      conversationIdInput.value = convMap[charId] || "";
    }
    renderInjectTabsAndSelect();
  }

  charSelect?.addEventListener("change", () => {
    selectInjectChar(charSelect.value);
  });

  conversationIdInput?.addEventListener("change", () => {
    const val = conversationIdInput.value.trim();
    if (val && activeInjectCharId) {
      saveConvIdForChar(activeInjectCharId, val);
    }
  });

  function renderGroupKickTargets() {
    if (!groupKickTargetList) return;
    groupKickTargetList.innerHTML = "";

    const kickCandidates = getAiKickCandidateChars();
    if (kickCandidates.length === 0) {
      groupKickTargetList.innerHTML = `<div class="system-notice">対象キャラ（role_type: partner / proxy）がいません。</div>`;
      return;
    }

    kickCandidates.forEach((char, idx) => {
      const role = normalizeRoleType(char.role_type);
      const row = document.createElement("div");
      row.style.display = "flex";
      row.style.gap = "8px";
      row.style.alignItems = "center";
      row.style.flexWrap = "wrap";

      const label = document.createElement("label");
      label.style.display = "flex";
      label.style.alignItems = "center";
      label.style.gap = "6px";
      label.style.minWidth = "200px";
      label.style.cursor = "pointer";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "group-target-checkbox";
      cb.dataset.charId = char.char_id;
      cb.dataset.charName = char.char_name;
      cb.dataset.roleType = role;
      cb.dataset.avatarUrl = char.avatar_url || "";
      if (idx === 0) cb.checked = true;

      const span = document.createElement("span");
      span.textContent = `${char.char_name}（${role}）`;

      label.appendChild(cb);
      label.appendChild(span);

      const noteInput = document.createElement("input");
      noteInput.type = "text";
      noteInput.className = "extra-note-input group-target-note";
      noteInput.dataset.charId = char.char_id;
      noteInput.style.flex = "1";
      noteInput.style.minWidth = "180px";
      noteInput.placeholder = `${char.char_name}への個別補足（任意）`;

      row.appendChild(label);
      row.appendChild(noteInput);
      groupKickTargetList.appendChild(row);
    });
  }

  function renderGmSheetTargetChecks() {
    if (!gmSheetTargetChecks) return;
    gmSheetTargetChecks.innerHTML = "";

    const sheetTargets = getSheetUpdateTargetChars();
    if (sheetTargets.length === 0) {
      gmSheetTargetChecks.innerHTML = `<div class="system-notice">更新対象キャラ（partner / proxy）がいません。</div>`;
      return;
    }

    sheetTargets.forEach((char) => {
      const chip = document.createElement("label");
      chip.className = "gm-check-chip";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "gm-sheet-char-checkbox";
      cb.value = char.char_id;
      cb.checked = true;

      const text = document.createElement("span");
      text.textContent = char.char_name;

      chip.appendChild(cb);
      chip.appendChild(text);
      gmSheetTargetChecks.appendChild(chip);
    });
  }

  gmSelectAllCharsBtn?.addEventListener("click", () => {
    document.querySelectorAll(".gm-sheet-char-checkbox").forEach((cb) => {
      cb.checked = true;
    });
  });

  gmClearCharsBtn?.addEventListener("click", () => {
    document.querySelectorAll(".gm-sheet-char-checkbox").forEach((cb) => {
      cb.checked = false;
    });
  });

  async function loadCharactersFromGas(showFeedback = false) {
    renderInjectTabsAndSelect();
    renderGroupKickTargets();
    renderGmSheetTargetChecks();
    renderNpcPresetButtons();

    if (!CONFIG.gasWebAppUrl) return;

    try {
      const res = await fetch(`${CONFIG.gasWebAppUrl}?mode=list`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json.ok || !Array.isArray(json.characters) || json.characters.length === 0) {
        throw new Error(json.error || "キャラ一覧が空です");
      }

      loadedCharacters = json.characters
        .map((c) => {
          const id = String(c.char_id || "").trim();
          if (!id) return null;
          return {
            char_id: id,
            char_name: String(c.char_name || c.name || CONFIG.charNames[id] || id).trim(),
            role_type: normalizeRoleType(c.role_type),
            avatar_url: String(c.avatar_url || "").trim(),
            current_scene: String(c.current_scene || "").trim(),
            party_members: String(c.party_members || "").trim(),
          };
        })
        .filter(Boolean);

      const firstWithScene = loadedCharacters.find((c) => c.current_scene);
      if (firstWithScene && globalSceneInput && !globalSceneInput.value) {
        globalSceneInput.value = firstWithScene.current_scene;
      }
      const firstWithMembers = loadedCharacters.find((c) => c.party_members);
      if (firstWithMembers && partyMembersInput && !partyMembersInput.value) {
        partyMembersInput.value = firstWithMembers.party_members;
      }

      renderInjectTabsAndSelect();
      renderGroupKickTargets();
      renderGmSheetTargetChecks();
      renderNpcPresetButtons();

      if (sheetSyncStatus) {
        const summary = loadedCharacters
          .map((c) => `${c.char_name}[${c.role_type || "未設定"}/${c.current_scene || "未設定"}]`)
          .join(" / ");
        sheetSyncStatus.textContent = `GAS読込完了（${loadedCharacters.length}件）: ${summary}`;
      }

      if (showFeedback) {
        appendLog("シート再読込", `${loadedCharacters.length}件のキャラクター情報を取得しました。`);
      }
    } catch (err) {
      if (sheetSyncStatus) {
        sheetSyncStatus.textContent = `GAS読込フォールバック中（${err.message}）`;
      }
      if (showFeedback) {
        appendLog("シート再読込エラー", err.message, true);
      }
    }
  }

  function syncAvatarPreview(inputEl, imgEl, fallbackUrl = "") {
    if (!inputEl || !imgEl) return;
    const url = inputEl.value.trim() || fallbackUrl;
    if (url) {
      imgEl.src = url;
      imgEl.classList.add("is-loaded");
    } else {
      imgEl.removeAttribute("src");
      imgEl.classList.remove("is-loaded");
    }
  }

  function applyNpcAvatarByName(name) {
    if (!npcAvatarUrlInput) return;
    const trimmed = String(name || "").trim();
    if (!trimmed) {
      npcAvatarUrlInput.value = "";
      syncAvatarPreview(npcAvatarUrlInput, npcAvatarPreview);
      return;
    }
    const matched = loadedCharacters.find(
      (c) => c.char_name === trimmed || c.char_id === trimmed
    );
    npcAvatarUrlInput.value = matched?.avatar_url || buildNpcAvatarUrl(trimmed);
    syncAvatarPreview(npcAvatarUrlInput, npcAvatarPreview);
  }

  npcUsernameInput?.addEventListener("input", () => {
    if (!npcAvatarManuallyEdited) {
      applyNpcAvatarByName(npcUsernameInput.value);
    }
  });

  npcAvatarUrlInput?.addEventListener("input", () => {
    npcAvatarManuallyEdited = npcAvatarUrlInput.value.trim().length > 0;
    syncAvatarPreview(npcAvatarUrlInput, npcAvatarPreview);
  });

  gmAvatarUrlInput?.addEventListener("input", () => {
    syncAvatarPreview(gmAvatarUrlInput, gmAvatarPreview, GM_AVATAR_URL);
  });

  function renderNpcPresetButtons() {
    if (!npcPresetButtons) return;
    npcPresetButtons.innerHTML = "";

    // 「手入力」ボタンを先頭に配置
    const manualBtn = document.createElement("button");
    manualBtn.type = "button";
    manualBtn.className = "sub-btn";
    manualBtn.textContent = "手入力";
    manualBtn.addEventListener("click", () => {
      npcAvatarManuallyEdited = false;
      if (npcUsernameInput) npcUsernameInput.value = "";
      if (npcAvatarUrlInput) npcAvatarUrlInput.value = "";
      syncAvatarPreview(npcAvatarUrlInput, npcAvatarPreview);
      npcUsernameInput?.focus();
    });
    npcPresetButtons.appendChild(manualBtn);

    // role_type === "npc" のキャラクターのみプリセットとして表示
    const npcChars = getNpcPresetChars();
    npcChars.forEach((char) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sub-btn";
      btn.textContent = char.char_name;
      btn.addEventListener("click", () => {
        npcAvatarManuallyEdited = false;
        if (npcUsernameInput) npcUsernameInput.value = char.char_name;
        if (npcAvatarUrlInput) {
          npcAvatarUrlInput.value = char.avatar_url || buildNpcAvatarUrl(char.char_name);
        }
        syncAvatarPreview(npcAvatarUrlInput, npcAvatarPreview);
      });
      npcPresetButtons.appendChild(btn);
    });
  }

  function renderPresets() {
    renderNpcPresetButtons();

    if (gmPresetButtons) {
      gmPresetButtons.innerHTML = "";
      CONFIG.gmPresets.forEach((preset) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sub-btn";
        btn.textContent = preset.label;
        btn.addEventListener("click", () => {
          if (gmUsernameInput) gmUsernameInput.value = preset.username;
          if (gmAvatarUrlInput) gmAvatarUrlInput.value = GM_AVATAR_URL;
          if (gmNoticeContentInput) gmNoticeContentInput.value = preset.content;
          if (gmFormatQuoteCheckbox) gmFormatQuoteCheckbox.checked = preset.quote !== false;
          syncAvatarPreview(gmAvatarUrlInput, gmAvatarPreview, GM_AVATAR_URL);
        });
        gmPresetButtons.appendChild(btn);
      });
    }

    if (gmAvatarUrlInput && !gmAvatarUrlInput.value.trim()) {
      gmAvatarUrlInput.value = GM_AVATAR_URL;
    }
    syncAvatarPreview(gmAvatarUrlInput, gmAvatarPreview, GM_AVATAR_URL);
    syncAvatarPreview(npcAvatarUrlInput, npcAvatarPreview);
  }

  function buildGmInjectPrompt({ charId, charName, injectType, contextLabel, fact }) {
    const typeLabel = TYPE_LABELS[injectType] || injectType;
    const lines = [
      `[GM_INJECT:${injectType.toUpperCase()}]`,
      `対象キャラクター: ${charName}（${charId}）`,
      `情報種別: ${typeLabel}`,
    ];
    if (contextLabel) lines.push(`対象行動・前提: ${contextLabel}`);
    lines.push(`判明した事実・状況: ${fact}`);
    lines.push(
      "扱い指示: これはキャラクター自身が裏で調べた・思い出した・把握した事実として文脈に保持してください。" +
        "GM・システム・差し込み等のメタ言及は絶対に行わないでください。" +
        "まだプレイヤーから尋ねられていない段階では長々と言及せず、次のターン以降でプレイヤーから促されたら「自分が調べた結果・気づいたこと」として自然に答えてください。" +
        "この差し込み直後の返答は「（了解）」とだけ短く返してください。"
    );
    return lines.join("\n");
  }

  injectForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isBusy) return;

    const selectedId = (charSelect?.value || activeInjectCharId || "").trim();
    const charObj = loadedCharacters.find((c) => c.char_id === selectedId);
    const charName = charObj?.char_name || CONFIG.charNames[selectedId] || selectedId;
    const conversationId = (conversationIdInput?.value || "").trim();
    const injectType = injectTypeSelect?.value || "check_result";
    const contextLabel = (contextLabelInput?.value || "").trim();
    const fact = (factInput?.value || "").trim();

    if (!selectedId || !conversationId || !fact) return;

    const target = resolveDifyTarget();
    if (target.mode === "tunnel" && !target.tunnelUrl) {
      setActionStatus(injectActionStatus, "トンネルURL未設定", "error");
      appendLog("差し込みエラー", "クイックトンネルURLが未設定です。ポータル画面から設定してください。", true);
      return;
    }

    setBusyState(true, injectSubmitBtn);
    setActionStatus(injectActionStatus, `${charName} へ送信中...`, "running");
    updateFloatingLog("① 会話差し込み 実行中", `${charName}（${selectedId}）へ差し込みを送信しています...`, "running");
    try {
      saveConvIdForChar(selectedId, conversationId);
      const payload = {
        inputs: {
          mode: "gm_inject",
          connection_mode: target.mode,
          tunnel_url: target.mode === "tunnel" ? target.tunnelUrl : "",
          vps_base_url: target.mode === "vps" ? target.vpsBaseUrl : "",
          char_id: selectedId,
          char_name: charName,
          inject_type: injectType,
          context_label: contextLabel,
          gm_fact: fact,
        },
        query: buildGmInjectPrompt({ charId: selectedId, charName, injectType, contextLabel, fact }),
        response_mode: "blocking",
        conversation_id: conversationId,
        user: `${CONFIG.userBase}_${selectedId}`,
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
      const returnedConvId = data.conversation_id || conversationId;
      saveConvIdForChar(selectedId, returnedConvId);

      setActionStatus(injectActionStatus, `完了（${charName}）`, "success");
      appendLog(
        `会話差し込み完了 → ${charName}（${selectedId}）`,
        `conv: ${returnedConvId}\n種別: ${TYPE_LABELS[injectType] || injectType}\n事実: ${fact}\n応答: ${data.answer ?? "（応答なし）"}`
      );
      if (factInput) factInput.value = "";
      if (contextLabelInput) contextLabelInput.value = "";
    } catch (err) {
      setActionStatus(injectActionStatus, `失敗: ${err.message}`, "error");
      appendLog("会話差し込みエラー", err.message, true);
    } finally {
      setBusyState(false);
    }
  });

  groupKickForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isBusy) return;

    const workerUrl = getWorkerUrl();
    const channelId = (discordChannelIdInput?.value || "").trim();
    const threadId = (discordThreadIdInput?.value || "").trim();
    const limit = Number(logLimitInput?.value || 20);
    const commonGmNote = (groupCommonNoteInput?.value || "").trim();
    const partyMembers = (partyMembersInput?.value || "")
      .split(/[、,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (!workerUrl) {
      appendLog("AIキックエラー", "全体チャットWorker URLを入力してください。", true);
      return;
    }
    if (!channelId && !threadId) {
      appendLog("AIキックエラー", "channel_id または thread_id を入力してください。", true);
      return;
    }

    const allowedIds = new Set(getAiKickCandidateChars().map((c) => c.char_id));
    const checked = Array.from(document.querySelectorAll(".group-target-checkbox:checked")).filter(
      (cb) => allowedIds.has(cb.dataset.charId || "")
    );
    if (checked.length === 0) {
      appendLog("AIキックエラー", "発言させるAIキャラクター（partner / proxy）を1人以上チェックしてください。", true);
      return;
    }

    const connTarget = resolveDifyTarget();
    if (connTarget.mode === "local") {
      appendLog("AIキックエラー", "『① ローカル直結』になっています。ポータルで『② クイックトンネル』に切り替えてください。", true);
      return;
    }
    if (connTarget.mode === "tunnel" && !connTarget.tunnelUrl) {
      appendLog("AIキックエラー", "クイックトンネルURLが未設定です。", true);
      return;
    }

    const targets = checked.map((cb) => {
      const cid = cb.dataset.charId || "";
      const noteEl = document.querySelector(`.group-target-note[data-char-id="${CSS.escape(cid)}"]`);
      return {
        char_id: cid,
        char_name: cb.dataset.charName || cid,
        avatar_url: cb.dataset.avatarUrl || "",
        gm_note: noteEl ? noteEl.value.trim() : "",
      };
    });

    setBusyState(true, groupKickSubmitBtn);
    const targetNames = checked.map((cb) => cb.dataset.charName || cb.dataset.charId).join(" → ");
    setActionStatus(groupKickActionStatus, `送信中（${targetNames}）...`, "running");
    updateFloatingLog("② 全体チャットAIキック 実行中", `対象: ${targetNames}`, "running");
    try {
      const payload = {
        mode: "ai_kick",
        channel_id: channelId,
        thread_id: threadId,
        party_members: partyMembers,
        targets,
        gm_note: commonGmNote,
        limit,
        gas_url: CONFIG.gasWebAppUrl,
        inputs: {
          connection_mode: connTarget.mode,
          tunnel_url: connTarget.mode === "tunnel" ? ensureDifyV1BaseUrl(connTarget.tunnelUrl) : "",
          vps_base_url: connTarget.mode === "vps" ? ensureDifyV1BaseUrl(connTarget.vpsBaseUrl) : "",
        },
      };

      const res = await fetch(workerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `HTTP ${res.status} ${res.statusText}`);
      }

      const lines = (data.results || []).map((r) => {
        const st = r.posted ? "投稿済" : "未投稿";
        return `【${r.char_name}（${st}）】\n${r.answer || "（応答なし）"}`;
      });
      setActionStatus(groupKickActionStatus, `完了（${checked.length}名）`, "success");
      appendLog(`全体AIキック完了（${data.target_channel_or_thread_id}）`, lines.join("\n\n"));
    } catch (err) {
      setActionStatus(groupKickActionStatus, `失敗: ${err.message}`, "error");
      appendLog("全体AIキックエラー", err.message, true);
    } finally {
      setBusyState(false);
    }
  });

  async function postNpcOrSystemViaWorker(payload) {
    const workerUrl = getWorkerUrl();
    if (!workerUrl) {
      throw new Error("全体チャットWorker URLを入力してください。");
    }
    const channelId = (discordChannelIdInput?.value || "").trim();
    const threadId = (discordThreadIdInput?.value || "").trim();
    if (!channelId && !threadId) {
      throw new Error("channel_id または thread_id を入力してください。");
    }

    const res = await fetch(workerUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "npc_post",
        channel_id: channelId,
        thread_id: threadId,
        gas_url: CONFIG.gasWebAppUrl,
        ...payload,
      }),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || `HTTP ${res.status} ${res.statusText}`);
    }
    return data;
  }

  npcPostForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isBusy) return;

    const username = (npcUsernameInput?.value || "").trim();
    const avatarUrl = (npcAvatarUrlInput?.value || "").trim() || buildNpcAvatarUrl(username);
    const content = (npcContentInput?.value || "").trim();
    if (!username || !content) return;

    setBusyState(true, npcPostSubmitBtn);
    setActionStatus(npcPostActionStatus, `${username} 投稿中...`, "running");
    updateFloatingLog("③ 全体チャットNPCポスト 実行中", `${username} の発言を送信しています...`, "running");
    try {
      const data = await postNpcOrSystemViaWorker({
        speaker_type: "npc",
        username,
        avatar_url: avatarUrl,
        content,
      });
      setActionStatus(npcPostActionStatus, `完了（${username}）`, "success");
      appendLog(
        `NPC発言投稿完了 → ${username}`,
        `宛先ID: ${data.target_channel_or_thread_id}\nアイコン: ${avatarUrl || "なし"}\n${content}`
      );
      if (npcContentInput) npcContentInput.value = "";
    } catch (err) {
      setActionStatus(npcPostActionStatus, `失敗: ${err.message}`, "error");
      appendLog("NPC発言エラー", err.message, true);
    } finally {
      setBusyState(false);
    }
  });

  gmNoticeForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isBusy) return;

    const username = (gmUsernameInput?.value || "GM進行").trim();
    const avatarUrl = (gmAvatarUrlInput?.value || "").trim() || GM_AVATAR_URL;
    const content = (gmNoticeContentInput?.value || "").trim();
    const formatAsQuote = Boolean(gmFormatQuoteCheckbox?.checked);
    const syncSheet = Boolean(gmSyncSheetCheckbox?.checked);
    if (!content) return;

    const allowedSheetIds = new Set(getSheetUpdateTargetChars().map((c) => c.char_id));
    const selectedCharIds = Array.from(document.querySelectorAll(".gm-sheet-char-checkbox:checked"))
      .map((cb) => cb.value)
      .filter((id) => id && allowedSheetIds.has(id));

    const currentScene = (gmUpdateSceneInput?.value || "").trim();
    const partyMembers = (gmUpdateMembersInput?.value || "").trim();
    const newMemoryLog = (gmUpdateMemoryInput?.value || "").trim();

    if (syncSheet && selectedCharIds.length === 0) {
      appendLog("GM通知エラー", "シート更新をONにしている場合は、対象キャラ（partner / proxy）を1人以上選択してください。", true);
      return;
    }

    setBusyState(true, gmNoticeSubmitBtn);
    setActionStatus(gmNoticeActionStatus, syncSheet ? "通知＋シート更新中..." : "通知送信中...", "running");
    updateFloatingLog("④ 全体チャットGM 実行中", `${username}（シート連動: ${syncSheet ? "ON" : "OFF"}）`, "running");
    try {
      const data = await postNpcOrSystemViaWorker({
        speaker_type: "system",
        username,
        avatar_url: avatarUrl,
        content,
        format_as_quote: formatAsQuote,
        sheet_update: syncSheet
          ? {
              enabled: true,
              target_all: false,
              char_ids: selectedCharIds,
              current_scene: currentScene,
              party_members: partyMembers,
              new_memory_log: newMemoryLog,
            }
          : { enabled: false },
      });

      if (currentScene && globalSceneInput) globalSceneInput.value = currentScene;
      if (partyMembers && partyMembersInput) partyMembersInput.value = partyMembers;

      const sheetInfo = data.sheet_updated
        ? `\nシート更新: 対象[${(data.updated_char_ids || []).join(", ")}] / 項目[${(data.updated_fields || []).join(", ")}]`
        : "\nシート更新: なし";

      setActionStatus(gmNoticeActionStatus, data.sheet_updated ? "送信＋シート更新完了" : "通知送信完了", "success");
      appendLog(`GM通知送信完了 → ${username}`, `宛先ID: ${data.target_channel_or_thread_id}${sheetInfo}\n${content}`);
      if (newMemoryLog && gmUpdateMemoryInput) gmUpdateMemoryInput.value = "";
      if (syncSheet) await loadCharactersFromGas(false);
    } catch (err) {
      setActionStatus(gmNoticeActionStatus, `失敗: ${err.message}`, "error");
      appendLog("GM通知エラー", err.message, true);
    } finally {
      setBusyState(false);
    }
  });

  quickSheetSyncBtn?.addEventListener("click", async () => {
    if (isBusy) return;
    const currentScene = (globalSceneInput?.value || "").trim();
    const partyMembers = (partyMembersInput?.value || "").trim();
    if (!currentScene && !partyMembers) {
      appendLog("シート一括反映", "current_scene または party_members を入力してください。", true);
      return;
    }

    const sheetTargetIds = getSheetUpdateTargetChars().map((c) => c.char_id);
    if (sheetTargetIds.length === 0) {
      appendLog("シート一括反映", "更新対象キャラ（partner / proxy）がいません。", true);
      return;
    }

    setBusyState(true, quickSheetSyncBtn);
    updateFloatingLog("シート一括反映 実行中", `対象（partner / proxy）: ${sheetTargetIds.join(", ")}`, "running");
    try {
      const data = await postNpcOrSystemViaWorker({
        speaker_type: "system",
        username: (gmUsernameInput?.value || "GM進行").trim(),
        avatar_url: (gmAvatarUrlInput?.value || "").trim() || GM_AVATAR_URL,
        content: `【状態更新】シーン: ${currentScene || "変更なし"} / メンバー: ${partyMembers || "変更なし"}`,
        format_as_quote: true,
        sheet_update: {
          enabled: true,
          target_all: false,
          char_ids: sheetTargetIds,
          current_scene: currentScene,
          party_members: partyMembers,
        },
      });
      appendLog(
        "シート状態一括反映完了",
        `対象（partner / proxy）: [${(data.updated_char_ids || []).join(", ")}] / 項目: ${(data.updated_fields || []).join(", ")}`
      );
      await loadCharactersFromGas(false);
    } catch (err) {
      appendLog("シート一括反映エラー", err.message, true);
    } finally {
      setBusyState(false);
    }
  });

  saveCommonSettingsBtn?.addEventListener("click", saveCommonSettings);
  reloadGasBtn?.addEventListener("click", () => loadCharactersFromGas(true));
  clearAllLogsBtn?.addEventListener("click", () => {
    if (unifiedLog) {
      unifiedLog.innerHTML = `<div class="system-notice">ログをクリアしました。</div>`;
    }
    hasLoggedAny = false;
  });

  window.addEventListener("hamap:conn-config-changed", updateTargetBadge);

  async function runStartupTunnelCheck() {
    const result = await window.HamapConnConfig?.verifyAndFallbackTunnel(3000);
    if (result?.reset) {
      updateTargetBadge();
      appendLog(
        "接続先自動切替",
        `前回のクイックトンネルURLに接続できなかったためクリアし、① ローカル直結（${result.config.localBaseUrl}）に切り替えました。`
      );
    }
  }

  restoreCommonSettings();
  updateTargetBadge();
  renderPresets();
  loadCharactersFromGas(false);
  runStartupTunnelCheck();
})();
