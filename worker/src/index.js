export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method === "GET") {
      return new Response(
        JSON.stringify({ ok: true, service: "hamap-dify-proxy" }),
        {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
        }
      );
    }

    if (request.method !== "POST") {
      return new Response(
        JSON.stringify({ error: "Method Not Allowed" }),
        {
          status: 405,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
        }
      );
    }

    const defaultBaseUrl = (env.DIFY_API_BASE_URL || "").trim().replace(/\/+$/, "");
    const apiKey = (env.DIFY_API_KEY || "").trim();

    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "Missing DIFY_API_KEY" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
        }
      );
    }

    try {
      const reqUrl = new URL(request.url);
      let targetPath = reqUrl.pathname;

      if (!targetPath || targetPath === "/") {
        targetPath = "/v1/chat-messages";
      } else if (!targetPath.startsWith("/v1/")) {
        targetPath = `/v1${targetPath.startsWith("/") ? "" : "/"}${targetPath}`;
      }

      const bodyText = await request.text();
      let parsedBody = null;
      try {
        parsedBody = JSON.parse(bodyText);
      } catch {
        parsedBody = null;
      }

      const inputs = parsedBody && typeof parsedBody.inputs === "object" && parsedBody.inputs !== null
        ? parsedBody.inputs
        : {};

      const connMode = typeof inputs.connection_mode === "string" ? inputs.connection_mode.trim() : "";
      const rawTunnelUrl = typeof inputs.tunnel_url === "string" ? inputs.tunnel_url.trim().replace(/\/+$/, "") : "";

      let activeBaseUrl = defaultBaseUrl;
      if (connMode === "tunnel" && rawTunnelUrl) {
        let parsedTunnel;
        try {
          parsedTunnel = new URL(rawTunnelUrl);
        } catch {
          return new Response(
            JSON.stringify({ error: "Invalid tunnel_url" }),
            {
              status: 400,
              headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
            }
          );
        }

        if (parsedTunnel.protocol !== "https:") {
          return new Response(
            JSON.stringify({ error: "tunnel_url must use https:" }),
            {
              status: 400,
              headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
            }
          );
        }

        activeBaseUrl = `${parsedTunnel.origin}${parsedTunnel.pathname.replace(/\/+$/, "")}`;
      }

      if (!activeBaseUrl) {
        return new Response(
          JSON.stringify({ error: "Missing DIFY_API_BASE_URL or tunnel_url" }),
          {
            status: 500,
            headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
          }
        );
      }

      const targetUrl = `${activeBaseUrl.replace(/\/v1$/, "")}${targetPath}${reqUrl.search}`;

      const upstreamRes = await fetch(targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: bodyText,
      });

      const responseBody = await upstreamRes.text();
      const contentType =
        upstreamRes.headers.get("Content-Type") || "application/json; charset=utf-8";

      return new Response(responseBody, {
        status: upstreamRes.status,
        headers: { "Content-Type": contentType, ...corsHeaders },
      });
    } catch (err) {
      return new Response(
        JSON.stringify({
          error: "Upstream relay failed",
          detail: err instanceof Error ? err.message : String(err),
        }),
        {
          status: 502,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
        }
      );
    }
  },
};