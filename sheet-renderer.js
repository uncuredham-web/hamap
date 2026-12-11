(() => {
  function normalizeHttpUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return "";
    return /^https?:\/\//i.test(trimmed) ? trimmed : "";
  }

  function normalizePaletteText(rawPalette) {
    return String(rawPalette || "")
      .replace(/\r\n/g, "\n")
      .trim();
  }

  function createController({
    charId,
    getFallbackName,
    onCharacterDataLoaded,
    gasWebAppUrl,
    printFrameEl,
    externalSheetLinkEl,
    sheetNoticeEl,
    refreshButtons = [],
  }) {
    let isLoading = false;
    let hasLoadedOnce = false;
    let latestCharacterData = null;

    function getCurrentName() {
      return typeof getFallbackName === "function" ? getFallbackName() : charId;
    }

    function setLoadingState(loading) {
      isLoading = loading;
      refreshButtons.forEach((btn) => {
        if (!btn) return;
        btn.disabled = loading;
        btn.textContent = loading ? "読込中..." : "再読込";
      });
    }

    function showNotice(message) {
      if (!sheetNoticeEl) return;
      if (message) {
        sheetNoticeEl.textContent = message;
        sheetNoticeEl.style.display = "block";
      } else {
        sheetNoticeEl.textContent = "";
        sheetNoticeEl.style.display = "none";
      }
    }

    function applyPrintUrl(printUrl, charDisplayName) {
      const validUrl = normalizeHttpUrl(printUrl);

      if (externalSheetLinkEl) {
        if (validUrl) {
          externalSheetLinkEl.href = validUrl;
          externalSheetLinkEl.style.display = "inline-block";
        } else {
          externalSheetLinkEl.removeAttribute("href");
          externalSheetLinkEl.style.display = "none";
        }
      }

      if (printFrameEl) {
        if (validUrl) {
          if (printFrameEl.src !== validUrl) {
            printFrameEl.src = validUrl;
          }
          printFrameEl.style.display = "block";
          showNotice("");
        } else {
          printFrameEl.removeAttribute("src");
          printFrameEl.style.display = "none";
          showNotice(
            `${charDisplayName || charId} の印刷用シートURL（print_url）がスプレッドシートに未設定です。`
          );
        }
      }
    }

    async function load({ silentError = true } = {}) {
      if (isLoading) return;

      const baseUrl = String(gasWebAppUrl || "").trim();
      if (!baseUrl || baseUrl.includes("あなたのデプロイID")) {
        if (!silentError) {
          showNotice("GASのウェブアプリURL（CONFIG.gasWebAppUrl）が未設定です。");
        }
        return;
      }

      setLoadingState(true);
      if (!hasLoadedOnce) {
        showNotice("キャラクター情報を読み込み中です...");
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

        const data = json.data;
        latestCharacterData = data;

        const resolvedName = String(data.char_name || data.name || getCurrentName() || charId).trim();
        const printUrl = normalizeHttpUrl(data.print_url);
        const chatPalette = normalizePaletteText(data.chat_palette);

        applyPrintUrl(printUrl, resolvedName);

        if (typeof onCharacterDataLoaded === "function") {
          onCharacterDataLoaded({
            charId,
            charName: resolvedName,
            printUrl,
            chatPalette,
            raw: data,
          });
        }

        hasLoadedOnce = true;
      } catch (err) {
        console.error("キャラデータ取得エラー:", err);
        if (!silentError || !hasLoadedOnce) {
          showNotice(`キャラクターシート情報の読み込みに失敗しました: ${err.message}`);
        }
      } finally {
        setLoadingState(false);
      }
    }

    function ensureLoadedOnTabOpen() {
      if (!hasLoadedOnce && !isLoading) {
        load({ silentError: false });
      }
    }

    function getLatestData() {
      return latestCharacterData;
    }

    return {
      load,
      ensureLoadedOnTabOpen,
      getLatestData,
    };
  }

  window.HamapSheetRenderer = {
    createController,
  };
})();