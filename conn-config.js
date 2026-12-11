(() => {
  const STORAGE_KEY = "hamap_conn_config_v1";

  const DEFAULTS = {
    mode: "local", // "local" | "tunnel" | "vps"
    tunnelUrl: "",
    localBaseUrl: "http://localhost/v1",
    vpsBaseUrl: "",
  };

  function normalizeUrl(url) {
    return typeof url === "string" ? url.trim().replace(/\/+$/, "") : "";
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULTS };
      const parsed = JSON.parse(raw);
      const mode =
        parsed.mode === "tunnel" || parsed.mode === "vps" || parsed.mode === "local"
          ? parsed.mode
          : "local";

      return {
        mode,
        tunnelUrl: normalizeUrl(parsed.tunnelUrl),
        localBaseUrl: normalizeUrl(parsed.localBaseUrl) || DEFAULTS.localBaseUrl,
        vpsBaseUrl: normalizeUrl(parsed.vpsBaseUrl),
      };
    } catch {
      return { ...DEFAULTS };
    }
  }

  function saveConfig(patch) {
    const current = loadConfig();
    const next = {
      ...current,
      ...patch,
      tunnelUrl:
        patch && Object.prototype.hasOwnProperty.call(patch, "tunnelUrl")
          ? normalizeUrl(patch.tunnelUrl)
          : current.tunnelUrl,
      localBaseUrl:
        patch && Object.prototype.hasOwnProperty.call(patch, "localBaseUrl")
          ? normalizeUrl(patch.localBaseUrl) || DEFAULTS.localBaseUrl
          : current.localBaseUrl,
      vpsBaseUrl:
        patch && Object.prototype.hasOwnProperty.call(patch, "vpsBaseUrl")
          ? normalizeUrl(patch.vpsBaseUrl)
          : current.vpsBaseUrl,
    };

    if (!["local", "tunnel", "vps"].includes(next.mode)) {
      next.mode = "local";
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("hamap:conn-config-changed", { detail: next }));
    return next;
  }

  function resolveDifyTarget({ proxyBaseUrl, fallbackLocalBaseUrl, localApiKey }) {
    const cfg = loadConfig();
    const localBase = normalizeUrl(localApiKey ? cfg.localBaseUrl : "") ||
      normalizeUrl(cfg.localBaseUrl) ||
      normalizeUrl(fallbackLocalBaseUrl) ||
      DEFAULTS.localBaseUrl;

    if (cfg.mode === "local") {
      const key = typeof localApiKey === "string" ? localApiKey.trim() : "";
      const headers = { "Content-Type": "application/json" };
      if (key) {
        headers.Authorization = `Bearer ${key}`;
      }
      return {
        mode: "local",
        label: "ローカル直結",
        endpoint: `${localBase}/chat-messages`,
        headers,
        tunnelUrl: cfg.tunnelUrl,
        vpsBaseUrl: cfg.vpsBaseUrl,
      };
    }

    const proxyBase = normalizeUrl(proxyBaseUrl);
    if (cfg.mode === "tunnel") {
      return {
        mode: "tunnel",
        label: cfg.tunnelUrl ? `クイックトンネル（${cfg.tunnelUrl}）` : "クイックトンネル（URL未設定）",
        endpoint: `${proxyBase}/chat-messages`,
        headers: { "Content-Type": "application/json" },
        tunnelUrl: cfg.tunnelUrl,
        vpsBaseUrl: cfg.vpsBaseUrl,
      };
    }

    return {
      mode: "vps",
      label: cfg.vpsBaseUrl ? `VPS（${cfg.vpsBaseUrl}）` : "VPS（準備中）",
      endpoint: `${proxyBase}/chat-messages`,
      headers: { "Content-Type": "application/json" },
      tunnelUrl: cfg.tunnelUrl,
      vpsBaseUrl: cfg.vpsBaseUrl,
    };
  }

  window.HamapConnConfig = {
    STORAGE_KEY,
    DEFAULTS,
    load: loadConfig,
    save: saveConfig,
    resolveTarget: resolveDifyTarget,
  };
})();