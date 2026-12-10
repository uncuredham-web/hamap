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

    const baseUrl = (env.DIFY_API_BASE_URL || "").trim().replace(/\/+$/, "");
    const apiKey = (env.DIFY_API_KEY || "").trim();

    if (!baseUrl || !apiKey) {
      return new Response(
        JSON.stringify({ error: "Missing DIFY_API_BASE_URL or DIFY_API_KEY" }),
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

      const targetUrl = `${baseUrl.replace(/\/v1$/, "")}${targetPath}${reqUrl.search}`;
      const bodyText = await request.text();
      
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