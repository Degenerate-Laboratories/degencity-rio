// One public speedrun board: name, seconds, ending and whether cheats were used. Clean runs always rank first.
// Every entry is the game's own claim and can be forged;
// remove a bad row by hand. ponytail: one array of the fastest 200 in one object, a table if it ever matters.
import { numberIn, readBody } from "./metrics-request.mjs";

export const endings = ["ransom", "police", "rival-kill", "rival-spare"];
const allowed = /^https:\/\/(degencity\.ai|[a-z0-9-]+\.opengame\.gg)$/;

export function parseScore(input) {
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  if (!/^[\p{L}\p{N} _.-]{2,20}$/u.test(name) || typeof input.runId !== "string" || !/^[a-z0-9-]{1,64}$/.test(input.runId)
    || typeof input.cheated !== "boolean" || !numberIn(input.seconds, input.cheated ? 0 : 60, 86400) || !endings.includes(input.ending)) return null;
  return { runId: input.runId, name, seconds: Math.round(input.seconds * 10) / 10, ending: input.ending, cheated: input.cheated };
}

/** The board with this run added: one row per run, the first claim for it stands. */
export function ranked(rows, score) {
  if (rows.some(row => row.runId === score.runId)) return rows;
  return [...rows, score].sort((a, b) => a.cheated - b.cheated || a.seconds - b.seconds).slice(0, 200);
}

export async function leaderboard(request, env) {
  const origin = request.headers.get("Origin");
  const headers = { "Cache-Control": "no-store", Vary: "Origin" };
  if (origin && allowed.test(origin)) headers["Access-Control-Allow-Origin"] = origin;
  const respond = (status, body) => new Response(body ?? null, { status, headers });
  const board = env.BOARD.get(env.BOARD.idFromName("campaign"));
  if (request.method === "GET") return respond(200, await (await board.fetch("https://board/")).text());
  if (request.method !== "POST") return respond(405);
  if (!origin || !allowed.test(origin)) return respond(403);
  // The body is sent as text/plain, so the browser needs no preflight. The address only counts toward the limit.
  const { success } = await env.BOARD_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
  if (!success) return respond(429);
  let score;
  try { score = parseScore(JSON.parse(await readBody(request))); } catch { return respond(400); }
  if (!score) return respond(400);
  await board.fetch("https://board/", { method: "POST", body: JSON.stringify(score) });
  return respond(204);
}

export class Board {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(request) {
    const rows = await this.ctx.storage.get("rows") ?? [];
    if (request.method === "POST") {
      await this.ctx.storage.put("rows", ranked(rows, await request.json()));
      return new Response(null, { status: 204 });
    }
    return Response.json(rows.slice(0, 20).map(({ name, seconds, ending, cheated }) => ({ name, seconds, ending, cheated })));
  }
}
