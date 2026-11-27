// Online play is optional. Two players in one room see each other and hear each other's shots; a player whose
// network drops keeps playing alone and rejoins when it returns; one with ?solo never connects.
// Usage: node scripts/check-net.mjs <base url of a dev or review server>
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5173", room = "check-" + Math.random().toString(36).slice(2, 8);
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
let failed = false;
const fail = (ok, text) => { console.log((ok ? "ok   " : "FAIL ") + text); if (!ok) failed = true; };
async function open(query) {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } }), page = await context.newPage();
  await page.goto(`${base}/?at=copa&${query}`);
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
  await page.click("#play");
  return page;
}
const online = page => page.evaluate(() => ({ online: document.querySelector("canvas").dataset.online, peers: document.querySelector("canvas").dataset.peers }));
const [a, b] = await Promise.all([open("room=" + room), open("room=" + room)]);
await a.waitForFunction(() => document.querySelector("canvas").dataset.peers === "1", null, { timeout: 30000 }).catch(() => {});
const sa = await online(a), sb = await online(b);
fail(sa.online === "true" && sb.online === "true" && sa.peers === "1" && sb.peers === "1", `two players join one room (${JSON.stringify(sa)} · ${JSON.stringify(sb)})`);

// B stands where it is; A sees a remote person within a metre of B's position.
await b.waitForTimeout(1000);
const where = await b.evaluate(() => { const s = globalThis.__controller.state; return { x: s.x, z: s.z }; });
const seen = await a.evaluate(w => [...globalThis.__castPeople].filter(p => p.kind === "remote").map(p => Math.hypot(p.root.position.x - w.x, p.root.position.z - w.z)), where);
fail(seen.length === 1 && seen[0] < 1, `each sees the other where it stands (${seen.map(d => d.toFixed(2))} m off)`);

// A fires: B's walkers near A hear it.
const heard = await b.evaluate(() => { const st = globalThis.__street; return st.tally.dove + st.tally.fled; });
await a.evaluate(() => globalThis.__gun?.fire?.());
await a.evaluate(() => { const s = globalThis.__controller.state; globalThis.__net.send({ t: "shot", from: { x: s.x, y: 2, z: s.z }, to: { x: s.x + 30, y: 2, z: s.z } }); });
await b.waitForTimeout(1500);
const after = await b.evaluate(() => { const st = globalThis.__street; return st.tally.dove + st.tally.fled; });
fail(after > heard, `a shot in one window frightens the crowd in the other (${heard} → ${after} reactions)`);

// B loses its network: it keeps running alone, and rejoins when the network returns.
await b.context().setOffline(true);
await b.evaluate(() => dispatchEvent(new Event("offline")));
await b.waitForFunction(() => document.querySelector("canvas").dataset.online === "false", null, { timeout: 20000 }).catch(() => {});
const t0 = await b.evaluate(() => performance.now()), frames = await b.evaluate(() => new Promise(r => { let n = 0; const f = () => (++n < 30 ? requestAnimationFrame(f) : r(n)); requestAnimationFrame(f); }));
fail((await online(b)).online === "false" && frames === 30, `with no network the game keeps running solo (${frames} frames in ${((await b.evaluate(() => performance.now())) - t0).toFixed(0)} ms)`);
await b.context().setOffline(false);
await b.waitForFunction(() => document.querySelector("canvas").dataset.online === "true", null, { timeout: 45000 }).catch(() => {});
fail((await online(b)).online === "true", "and rejoins the room when the network is back");

const solo = await open("solo");
await solo.waitForTimeout(2000);
fail((await online(solo)).online === "false", "?solo never connects");
await browser.close();
process.exit(failed ? 1 : 0);
