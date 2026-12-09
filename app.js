(() => {
  const params = new URLSearchParams(window.location.search);
  const charId = (params.get("char") || "aibo_a").trim();

  const charBadge = document.getElementById("charBadge");
  const tabChat = document.getElementById("tabChat");
  const tabSummary = document.getElementById("tabSummary");
  const viewChat = document.getElementById("viewChat");
  const viewSummary = document.getElementById("viewSummary");
  const chatForm = document.getElementById("chatForm");
  const chatLog = document.getElementById("chatLog");
  const messageInput = document.getElementById("messageInput");
  const extraNoteInput = document.getElementById("extraNoteInput");
  const refreshSummaryBtn = document.getElementById("refreshSummaryBtn");
  const summaryContent = document.getElementById("summaryContent");

  charBadge.textContent = `char: ${charId}`;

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

  function appendAssistantMessage(rawText) {
    const lines = String(rawText).split(/\r?\n/);
    const proposals = [];
    const bodyLines = [];

    for (const line of lines) {
      if (line.trim().startsWith("💡 判定提案：")) {
        proposals.push(line.trim());
      } else {
        bodyLines.push(line);
      }
    }

    const bubble = document.createElement("div");
    bubble.className = "msg assistant";
    bubble.textContent = bodyLines.join("\n").trim();

    for (const prop of proposals) {
      const chip = document.createElement("div");
      chip.className = "proposal-chip";
      chip.textContent = prop;
      bubble.appendChild(chip);
    }

    chatLog.appendChild(bubble);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function appendUserMessage(text, note) {
    const bubble = document.createElement("div");
    bubble.className = "msg user";
    bubble.textContent = note ? `${text}\n[補足: ${note}]` : text;
    chatLog.appendChild(bubble);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    const note = extraNoteInput.value.trim();
    if (!text) return;

    appendUserMessage(text, note);
    messageInput.value = "";

    // TODO: Dify API (/v1/chat-messages) 呼び出しに差し替え
    appendAssistantMessage(
      `（${charId} テスト応答）メッセージを受け取ったよ：「${text}」\n\n💡 判定提案：${charId}の観察判定（周囲の様子を確認）`
    );
  });

  refreshSummaryBtn.addEventListener("click", () => {
    // TODO: GAS (doGet?char_id=...) から public_summary を取得する処理に差し替え
    summaryContent.textContent = `対象キャラ（${charId}）の公開あらすじは、GAS連携後にここに反映されます。`;
  });
})();