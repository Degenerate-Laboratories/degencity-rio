// Frame budget probe for the running game (dev server, default http://127.0.0.1:5173). Times the game's own
// requestAnimationFrame callback (CPU) and the interval between frames over 300 frames per scenario, with the
// renderer's draw and triangle counts and the hottest functions from a CPU profile. Crowd scenarios also report
// walkers in play, walkers within 60 m, skinned actors and live ragdolls.
// Usage: node scripts/check-frame.mjs [base url] [extra query, e.g. water=advanced] [--headed] [--gate] [--big] [--tier=low|medium|high]
// --tier starts the game on that graphics preset (as if picked at first start); without it the hardware recommendation.
// --big measures at 1920 × 1080 CSS pixels on a 2× display (the game caps its pixel ratio).
// --only=<names> runs the scenarios whose name starts with one of these, comma-separated (e.g. --only=forecourt,firefight).
// --only=quadra measures the Tabajaras quadra at 22:40 from a campaign save, without the baile (S1) and during it (S2),
// 15 s after Play so the cast has loaded.
// --gate fails when a scenario's p95 callback time is over 16.7 ms or its p95 interval is over 20 ms.
// Headless frames are vsync-capped: the interval shows dropped frames, the callback time shows the headroom.
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), flags = args.filter(a => a.startsWith("--")), plain = args.filter(a => !a.startsWith("--"));
const base = plain[0] ?? "http://127.0.0.1:5173", extra = plain[1] ?? "";
const browser = await chromium.launch({ channel: "chrome", headless: !flags.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const q = (v, p) => v[Math.min(v.length - 1, Math.floor(v.length * p))];
const failures = [];

// Crowd numbers at the end of a scenario: walkers in play, walkers within 60 m of the player, people drawn with
// their skinned model, and live ragdolls.
const crowd = () => {
  const street = globalThis.__street, me = globalThis.__controller?.state, people = [...(globalThis.__castPeople ?? [])];
  if (!street || !me) return {};
  const walking = street.peds.filter(p => p.state === "walk");
  return { walkers: walking.length, near: walking.filter(p => Math.hypot(p.x - me.x, p.z - me.z) < 60).length,
    actors: people.filter(p => p.actor?.root.visible).length, ragdolls: street.peds.filter(p => p.state === "ragdoll").length };
};
// A 10-second firefight round the player: a round every half second scares the street, and every other one
// hits the nearest walker until it goes down.
const firefight = () => {
  const street = globalThis.__street, injuries = globalThis.__injuries;
  let n = 0;
  const id = setInterval(() => {
    const me = globalThis.__controller.state;
    street.scare(me.x, me.z, 48, 8);
    if (n++ % 2) {
      const ped = street.peds.filter(p => p.state === "walk" && p.spawn.look >= 0).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
      if (ped) { const d = Math.hypot(ped.x - me.x, ped.z - me.z) || 1; injuries?.hitPed(ped, { x: ped.x, y: ped.y + 1.3, z: ped.z }, { x: (ped.x - me.x) / d, y: 0, z: (ped.z - me.z) / d }, 140); }
    }
    if (n >= 20) clearInterval(id);
  }, 500);
};

const only = flags.find(f => f.startsWith("--only="))?.slice(7).split(",");
async function run(name, query, drive, { frames = 300, during, campaign, settle = 5000 } = {}) {
  if (only && !only.some(o => name.startsWith(o))) return;
  const context = await browser.newContext({ ...(flags.includes("--big") ? { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } }) }), page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  // Use the game's dev probe. Counting every rAF callback also counts the coordinates
  // display and Playwright polling, inflating FPS and diluting the frame percentiles.
  const tier = flags.find(f => f.startsWith("--tier="))?.slice(7);
  if (tier) await page.addInitScript(t => { localStorage.setItem("rio-quality", t); localStorage.removeItem("rio-graphics"); }, tier);
  await page.addInitScript(() => {
    const probe = (globalThis.__probe = { cpu: [], gap: [], last: 0, on: false });
    globalThis.__yardFrame = (t, cpu) => {
      if (!probe.on || t === probe.last) return;
      probe.cpu.push(cpu);
      if (probe.last) probe.gap.push(t - probe.last);
      probe.last = t;
    };
  });
  // A campaign save from a Quest jump, patched (steps, flags, clock), for scenarios inside a mission.
  if (campaign) {
    await page.goto(base);
    await page.evaluate(async ([id, patch]) => {
      const { qaCheckpoint } = await import("/src/campaign/qa-checkpoints.ts"), save = qaCheckpoint(id), c = save.campaign;
      Object.assign(c.steps, patch.steps); Object.assign(c.flags, patch.flags); for (const k of patch.drop ?? []) delete c.flags[k];
      c.minutes = patch.minutes ?? c.minutes; localStorage.setItem("rio-save", JSON.stringify(save)); sessionStorage.clear();
    }, campaign);
  }
  await page.goto(`${base}/?${["profile=1", "yard-profile", query, extra].filter(Boolean).join("&")}`);
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
  await page.click("#play");
  await page.waitForTimeout(settle);
  if (drive) { await page.keyboard.press("KeyE"); await page.waitForTimeout(1500); await page.keyboard.down("KeyW"); }
  const cdp = await context.newCDPSession(page);
  await cdp.send("Profiler.enable"); await cdp.send("Profiler.start");
  await page.evaluate(() => { const p = globalThis.__probe; p.cpu.length = p.gap.length = p.last = 0; p.on = true; if (globalThis.__gpuMs) globalThis.__gpuMs.length = 0; });
  if (during) await page.evaluate(during);
  await page.waitForFunction(n => globalThis.__probe.cpu.length >= n, frames, { timeout: 120000 });
  const r = await page.evaluate(() => {
    const p = globalThis.__probe; p.on = false; const d = document.querySelector("#view").dataset;
    return { cpu: p.cpu.slice().sort((a, b) => a - b), gap: p.gap.slice().sort((a, b) => a - b), profile: JSON.parse(d.profile ?? "{}"), renderer: d.renderer, ocean: d.ocean, gpu: (globalThis.__gpuMs ?? []).slice().sort((a, b) => a - b) };
  });
  const people = await page.evaluate(crowd);
  if (campaign) console.log(name, "campaign", JSON.stringify(await page.evaluate(() => ({ step: globalThis.__campaign?.ctx.state.steps.gang, at: globalThis.__controller?.state && [Math.round(globalThis.__controller.state.x), Math.round(globalThis.__controller.state.z)], baile: globalThis.__campaign?.gangInspect().baile }))));
  const { profile } = await cdp.send("Profiler.stop");
  if (drive) await page.keyboard.up("KeyW");
  // Self time per function, as ms per frame.
  const self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map(n => [n.id, n]));
  profile.samples.forEach((id, i) => { const f = byId.get(id).callFrame, k = `${f.functionName || "(anon)"} ${f.url.split("/").slice(-2).join("/").split("?")[0]}:${f.lineNumber + 1}`; self.set(k, (self.get(k) ?? 0) + dt[i] / 1000); });
  const hot = [...self].filter(([k]) => !/^\((idle|program|garbage collector)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, ms]) => `    ${(ms / r.cpu.length).toFixed(2)} ms  ${k}`);
  const gc = [...self].find(([k]) => k.startsWith("(garbage collector)"))?.[1] ?? 0;
  const mean = r.gap.reduce((a, b) => a + b, 0) / r.gap.length;
  console.log(`${name} [${r.renderer}, ${r.ocean}]  callback median ${q(r.cpu, .5).toFixed(1)} p95 ${q(r.cpu, .95).toFixed(1)} max ${r.cpu.at(-1).toFixed(1)} ms | interval mean ${mean.toFixed(1)} p95 ${q(r.gap, .95).toFixed(1)} max ${r.gap.at(-1).toFixed(1)} ms (${(1000 / mean).toFixed(0)} fps) | gpu ${r.gpu.length ? `median ${q(r.gpu, .5).toFixed(1)} p95 ${q(r.gpu, .95).toFixed(1)}` : "n/a"} ms | draws ${r.profile.draws} tris ${r.profile.triangles} | walkers ${people.walkers} (${people.near} within 60 m) actors ${people.actors} ragdolls ${people.ragdolls} | gc ${(gc / r.cpu.length).toFixed(2)} ms/frame`);
  console.log(hot.join("\n"));
  if (errors.length) failures.push(`${name}: ${errors[0]}`);
  if (flags.includes("--gate") && (q(r.cpu, .95) > 16.7 || q(r.gap, .95) > 20)) failures.push(`${name}: over budget`);
  await context.close();
}

try {
  await run("home      ", "story=0.01", false);
  await run("lapa foot ", "freeroam", false);
  await run("copa foot ", "at=copa", false);
  await run("copa drive", "at=copa", true);
  await run("copa air  ", "at=copa&eye=150,1", false);
  await run("forecourt ", "at=race-atlantica", false);
  await run("firefight ", "at=copa", false, { frames: 600, during: firefight });
  await run("car crowd ", "at=race-atlantica", true);
  await run("quadra S1 ", "campaign", false, { campaign: ["gang:batismo", { steps: { gang: 5 }, drop: ["gangBaile"], minutes: 1000 }], settle: 15000 });
  await run("quadra S2 ", "campaign", false, { campaign: ["gang:batismo", { steps: { gang: 17 }, flags: { gangBaile: true }, minutes: 1000 }], settle: 15000 });
} finally { await browser.close(); }
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
