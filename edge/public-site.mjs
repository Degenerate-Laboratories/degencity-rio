const redirects = new Map([
  ["/", "/rio/"],
  ["/index.html", "/rio/"],
  ["/rio", "/rio/"],
  ["/cities", "/rio/"],
  ["/cities/", "/rio/"],
  ["/cities/rio", "/rio/play/"],
  ["/play", "/rio/play/"],
  ["/play/", "/rio/play/"],
  ["/rio.html", "/rio/play/"],
  ["/rio/play", "/rio/play/"],
]);

export default {
  fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    const url = new URL(request.url);
    const destination = url.pathname.startsWith("/cities/rio/")
      ? "/rio/play/"
      : redirects.get(url.pathname);
    if (destination) {
      url.pathname = destination;
      return Response.redirect(url, 307);
    }

    if (url.pathname.startsWith("/rio/")) {
      return env.ASSETS.fetch(request);
    }

    return new Response(null, { status: 404 });
  },
};
