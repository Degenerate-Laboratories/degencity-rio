import assert from "node:assert/strict";
import { leaderboard, Board } from "../edge/leaderboard.mjs";

const store = new Map();
const board = new Board({ storage: { get: async k => store.get(k), put: async (k, v) => store.set(k, v) } });
const env = {
  BOARD: { idFromName: n => n, get: () => ({ fetch: (url, init) => board.fetch(new Request(url, init)) }) },
  BOARD_LIMIT: { limit: async () => ({ success: true }) },
};
const post = (body, origin = "https://bu2vxh2zfseh.opengame.gg") => leaderboard(new Request("https://degencity.ai/api/leaderboard",
  { method: "POST", headers: { Origin: origin }, body: JSON.stringify(body) }), env);
const run = { runId: "a", name: "Zé 1", seconds: 900.04, ending: "police", cheated: false };
assert.equal((await post({ ...run, runId: "x", name: "god", seconds: 5, cheated: true })).status, 204);
assert.equal((await post({ ...run, runId: "y", seconds: 5 })).status, 400);

assert.equal((await post(run)).status, 204);
assert.equal((await post({ ...run, runId: "b", name: "fast", seconds: 700, ending: "ransom" }, "https://degencity.ai")).status, 204);
assert.equal((await post({ ...run, seconds: 61 })).status, 204); // same run: ignored
assert.equal((await post({ ...run, runId: "c", name: "<img>" })).status, 400);
assert.equal((await post({ ...run, runId: "d", ending: "deadline" })).status, 400);
assert.equal((await post(run, "https://evil.example")).status, 403);
const top = await leaderboard(new Request("https://degencity.ai/api/leaderboard", { headers: { Origin: "https://degencity.ai" } }), env);
assert.equal(top.headers.get("Access-Control-Allow-Origin"), "https://degencity.ai");
assert.deepEqual(await top.json(), [{ name: "fast", seconds: 700, ending: "ransom", cheated: false },
  { name: "Zé 1", seconds: 900, ending: "police", cheated: false }, { name: "god", seconds: 5, ending: "police", cheated: true }]);
console.log("leaderboard ok");
