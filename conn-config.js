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
    const localBase =
      normalizeUrl(localApiKey ? cfg.localBaseUrl : "") ||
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

  function toProbeUrl(tunnelUrl) {
    const base = normalizeUrl(tunnelUrl);
    if (!base) return "";
    return base.endsWith("/v1") ? `${base}/models` : base;
  }

  async function probeTunnelUrl(tunnelUrl, timeoutMs = 3000) {
    const targetUrl = toProbeUrl(tunnelUrl);
    if (!targetUrl) return false;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      await fetch(targetUrl, {
        method: "GET",
        mode: "no-cors",
        cache: "no-store",
        signal: controller.signal,
      });
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async function verifyAndFallbackTunnel(timeoutMs = 3000) {
    const cfg = loadConfig();
    if (cfg.mode !== "tunnel" || !cfg.tunnelUrl) {
      return { reset: false, config: cfg };
    }

    const alive = await probeTunnelUrl(cfg.tunnelUrl, timeoutMs);
    if (alive) {
      return { reset: false, config: cfg };
    }

    const next = saveConfig({
      mode: "local",
      tunnelUrl: "",
    });
    return { reset: true, config: next };
  }

  window.HamapConnConfig = {
    STORAGE_KEY,
    DEFAULTS,
    load: loadConfig,
    save: saveConfig,
    resolveTarget: resolveDifyTarget,
    probeTunnelUrl,
    verifyAndFallbackTunnel,
  };
})();
