export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Proxy /api/* to Render
    if (url.pathname.startsWith("/api/")) {
      const target = "https://learnlocal-api.onrender.com" + url.pathname + url.search;
      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.set("x-forwarded-host", url.hostname);
      headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
      const init = {
        method: request.method,
        headers,
        redirect: "manual",
      };
      if (!["GET", "HEAD"].includes(request.method)) {
        init.body = request.body;
      }
      try {
        const resp = await fetch(target, init);
        return resp;
      } catch (e) {
        return new Response(JSON.stringify({ error: "proxy_failed", detail: String(e) }), {
          status: 502,
          headers: { "content-type": "application/json" },
        });
      }
    }
    return env.ASSETS.fetch(request);
  },
};
