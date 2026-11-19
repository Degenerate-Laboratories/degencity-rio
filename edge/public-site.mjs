const redirects = new Map([
  ["/index.html", "/"],
  ["/rio", "/"],
  ["/rio/", "/"],
  ["/cities", "/"],
  ["/cities/", "/"],
  ["/cities/rio", "/play/"],
  ["/play", "/play/"],
  ["/rio.html", "/play/"],
]);

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const url = new URL(request.url);
    const legacy = url.pathname.startsWith("/cities/rio/") ? "/play/" : redirects.get(url.pathname);
    if (legacy) {
      url.pathname = legacy;
      return Response.redirect(url, 307);
    }

    if (url.pathname.startsWith("/rio/")) {
      // Let the asset service resolve directory indexes and keep missing legacy URLs a 404.
      url.pathname = url.pathname.slice("/rio".length);
      const asset = await env.ASSETS.fetch(new Request(url, { method: "HEAD", redirect: "manual" }));
      const location = asset.headers.get("Location");
      if (location) url.pathname = new URL(location, url).pathname;
      if (asset.ok || location) return Response.redirect(url, 307);
      return new Response(null, { status: asset.status });
    }

    return env.ASSETS.fetch(request);
  },
};
