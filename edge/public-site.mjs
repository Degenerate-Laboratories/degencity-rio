import { receiveCombatMetrics } from "./combat-metrics.mjs";
import { receiveCampaignMetrics } from "./campaign-metrics.mjs";
import { roomName } from "./room-relay.mjs";
export { Room } from "./room-relay.mjs";
import { leaderboard } from "./leaderboard.mjs";
export { Board } from "./leaderboard.mjs";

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
    const url = new URL(request.url);
    if (url.pathname === "/api/gyms/combat/metrics") return receiveCombatMetrics(request, env, url.origin);
    if (url.pathname === "/api/campaign/metrics") return receiveCampaignMetrics(request, env, url.origin);
    if (url.pathname === "/api/leaderboard") return leaderboard(request, env);
    if (url.pathname.startsWith("/api/room/")) {
      const room = env.ROOMS.get(env.ROOMS.idFromName(roomName(url.pathname.slice("/api/room/".length))));
      return room.fetch(request);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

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
