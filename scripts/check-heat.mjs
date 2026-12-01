// Calor 2.0 (docs/FUN-DAY.md §7.2) in the running game (dev server on BASE). Checks that:
// - two cars stolen with no one about give no stars;
// - six shots at the sky with no one near give no stars;
// - a walker shot in front of others, plus the gunfire, is phoned in (the caption shows) and gives a star 6 s on;
// - gunfire seen by walkers is phoned in, and once only in 10 s; a knocked-out walker never takes a call; a caller
//   struck down hands the call to the next witness; 40 m away, or a gun on the caller lying flat, ends a call;
// - two stars, standing still with the police looking, never drop;
// - F at a kiosk counter while the police can see the player is refused and clears nothing;
// - points short of a star, with no one seeing anything more, are gone within 30 s.
// Not checked here: 5★ to 0 taking at least 140 s, which needs the search ring (gate G4).
// Usage: node scripts/check-heat.mjs [base url] [--headed]
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), base = args.find(a => !a.startsWith("--")) ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "chrome", headless: !args.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [], fail = (ok, text) => { console.log((ok ? "ok   " : "FAIL ") + text); if (!ok) failures.push(text); };
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on("pageerror", e => { console.log("page error " + String(e).slice(0, 300)); failures.push("page error"); });
await page.goto(`${base}/?solo&time=11&weather=clear`);
await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
await page.click("#play");
await page.waitForFunction(() => globalThis.__heat && globalThis.__street && globalThis.__controller && globalThis.__gun && globalThis.__streetLife, null, { timeout: 60000 });
await page.waitForTimeout(3000);
const home = await page.evaluate(() => { globalThis.__heat.immortal = true; globalThis.__gun.grant("sidearm"); const s = globalThis.__controller.state; return { x: s.x, z: s.z }; });

// Nobody within 60 m: the scripted crowd there is handed to the street sim and every civilian sent off, and the
// traffic taken away (a driver who bails out at gunfire is a witness too).
const empty = () => page.evaluate(() => {
  const s = globalThis.__controller.state, street = globalThis.__street;
  for (const c of globalThis.__traffic.near(s.x, s.z, 60)) { globalThis.__traffic.seize(c); globalThis.__traffic.retire(c); }
  globalThis.__streetLife.crowd.adopt(s.x, s.z, 60);
  for (const p of street.peds) if (p.state === "walk" && !p.external && p.spawn.look >= 0 && Math.hypot(p.x - s.x, p.z - s.z) < 60) p.state = "gone";
  globalThis.__heat.clear();
});
const heat = () => page.evaluate(() => ({ stars: globalThis.__heat.stars, points: +globalThis.__heat.points.toFixed(2), calling: globalThis.__heat.calling }));

// Two cars taken unseen, the way the fleet reports a theft (a carjack, then a parked car).
await empty();
await page.evaluate(() => { globalThis.__heat.stole(true); globalThis.__heat.stole(false); });
let h = await heat();
await page.waitForTimeout(7000);
const thefts = await heat();
fail(!h.calling && thefts.stars === 0 && thefts.points === 0, `2 unwitnessed thefts: ${thefts.stars}★, ${thefts.points} points, no call`);

// Six shots straight up.
await empty();
await page.evaluate(async () => {
  for (let i = 0; i < 6; i++) { const c = globalThis.__camera.position; globalThis.__gun.shoot({ x: c.x + .2, y: c.y + 60, z: c.z }); await new Promise(r => setTimeout(r, 250)); }
});
h = await heat();
await page.waitForTimeout(7000);
const sky = await heat();
fail(!h.calling && sky.stars === 0 && sky.points === 0, `6 shots at the sky with no one near: ${sky.stars}★, ${sky.points} points`);

// Walk among people, then shoot one in the leg with others looking on.
const crowd = await page.evaluate(async () => {
  const street = globalThis.__street, me = globalThis.__controller.state, car = globalThis.__raceCar.car;
  const civ = p => p.state === "walk" && !p.external && p.spawn.look >= 0;
  globalThis.__streetLife.crowd.adopt(me.x, me.z, 150);
  await new Promise(r => setTimeout(r, 500));
  // The walker with the most others within 20 m.
  const all = street.peds.filter(civ), pick = all.map(p => ({ p, n: all.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < 20).length })).sort((a, b) => b.n - a.n)[0];
  if (!pick) return { near: 0 };
  const v = pick.p;
  // 4 m from the walker, a round into its body; one that strikes something else first is tried again from beside it.
  let struck = "";
  for (let i = 0; i < 4 && !/^body/.test(struck); i++) {
    globalThis.__controller.reset({ x: v.x + 4, z: v.z, yaw: -Math.PI / 2 }, { x: car.pos.x, z: car.pos.z, yaw: car.yaw });
    await new Promise(r => setTimeout(r, 400));
    globalThis.__heat.clear(); struck = globalThis.__gun.shoot({ x: v.x, y: v.y + 1.2, z: v.z });
  }
  // Gun away, so no one is held at gunpoint and the call goes through.
  globalThis.__gun.equip(0);
  await new Promise(r => setTimeout(r, 300));
  return { near: pick.n, struck, calling: globalThis.__heat.calling, caption: document.getElementById("subtitles").textContent };
});
h = await heat();
// Until the call goes through (one passed on to another witness starts its 6 s again), at most 14 s.
await page.evaluate(async () => { const t0 = performance.now(); while (globalThis.__heat.calling && performance.now() - t0 < 14000) await new Promise(r => setTimeout(r, 100)); });
const shot = await heat();
fail(crowd.calling && /polícia/.test(crowd.caption) && shot.stars >= 1, `witnessed injury plus gunfire (${crowd.near} walkers about, ${crowd.struck}): a call ("${crowd.caption}"), then ${shot.stars}★ (${shot.points} points)`);

// The ways a call goes, among the same crowd.
const calls = await page.evaluate(async () => {
  const heat = globalThis.__heat, street = globalThis.__street, me = globalThis.__controller.state, car = globalThis.__raceCar.car, gun = globalThis.__gun;
  const wait = ms => new Promise(r => setTimeout(r, ms)), civ = p => p.state === "walk" && !p.external && p.spawn.look >= 0;
  const go = (x, z, yaw = -Math.PI / 2) => globalThis.__controller.reset({ x, z, yaw }, { x: car.pos.x, z: car.pos.z, yaw: car.yaw });
  // 4 m east of the walker with the most others within 20 m, gun away, no heat.
  const among = async () => {
    globalThis.__streetLife.crowd.adopt(me.x, me.z, 150);
    const all = street.peds.filter(civ), v = all.map(p => ({ p, n: all.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < 20).length })).sort((a, b) => b.n - a.n)[0].p;
    gun.equip(0); go(v.x + 4, v.z); await wait(400); heat.clear();
  };
  const sky = () => { gun.grant("sidearm"); const c = globalThis.__camera.position; gun.shoot({ x: c.x + .2, y: c.y + 60, z: c.z }); gun.equip(0); };
  const out = {};
  // Witnessed gunfire: a call, 3 points once it goes through, and a second burst within 10 s starts no call.
  await among(); const t0 = performance.now(); sky(); await wait(50);
  out.gun = { calling: heat.calling }; while (heat.calling && performance.now() - t0 < 14000) await wait(100);
  out.gun.points = heat.points; out.gun.s = (performance.now() - t0) / 1000; sky(); await wait(100); out.gun.again = out.gun.s < 9.5 ? heat.calling : "late";
  // Everyone near knocked out: nobody takes the call.
  await among(); globalThis.__streetLife.crowd.adopt(me.x, me.z, 40);
  const near = street.peds.filter(p => civ(p) && Math.hypot(p.x - me.x, p.z - me.z) < 30), was = near.map(p => p.ground);
  near.forEach(p => p.ground = "ko"); heat.report(8); out.ko = { calling: heat.calling, near: near.length }; near.forEach((p, i) => p.ground = was[i]); heat.clear();
  // The caller struck down in front of others: another witness takes the call over.
  await among(); heat.report(8); const first = heat.caller; heat.report(14); if (first) first.state = "gone"; await wait(300);
  out.struck = { first: !!first, calling: heat.calling, other: !!heat.caller && heat.caller !== first };
  // 40 m from where the call began: it is off, and nothing comes of it.
  await among(); heat.report(8); out.far = { was: heat.calling }; go(me.x + 60, me.z); await wait(300); out.far.calling = heat.calling; await wait(6500); out.far.points = heat.points;
  // A gun on the caller lying flat.
  await among(); heat.report(8); const c = heat.caller; out.aim = { was: !!c };
  if (c) { Object.assign(c, { mood: "down", ground: "prone", lull: 1e9, fear: c.fear ?? { x: me.x, z: me.z } }); go(c.x + 5, c.z); gun.grant("sidearm"); await wait(700); out.aim.calling = heat.calling; gun.equip(0); }
  heat.clear();
  return out;
});
fail(calls.gun.calling && calls.gun.points >= 2.5 && calls.gun.again === false, `witnessed gunfire: a call, then ${calls.gun.points} points at ${calls.gun.s.toFixed(1)} s; a second burst within 10 s, a new call: ${calls.gun.again}`);
fail(calls.ko.near > 0 && !calls.ko.calling, `${calls.ko.near} walkers near, all knocked out: no call`);
fail(calls.struck.first && calls.struck.calling && calls.struck.other, `the caller struck down: another witness takes the call (${JSON.stringify(calls.struck)})`);
fail(calls.far.was && !calls.far.calling && calls.far.points === 0, `40 m from the call: off, ${calls.far.points} points`);
fail(calls.aim.was && calls.aim.calling === false, `a gun on the caller lying flat: the call is off (${JSON.stringify(calls.aim)})`);

// Two stars, in sight the whole time.
const held = await page.evaluate(async () => {
  const heat = globalThis.__heat; heat.clear(); heat.add(30);
  let least = 5;
  for (let t = 0; t < 60; t++) { heat.spot(); await new Promise(r => setTimeout(r, 500)); least = Math.min(least, heat.stars); }
  return least;
});
fail(held === 2, `2★ standing still in police view for 30 s: never below ${held}★`);

// A kiosk counter with the police looking on. The counter is where the kiosk offers to lie low.
const kiosk = await page.evaluate(async home => {
  const heat = globalThis.__heat, jobs = globalThis.__jobs, s = { mode: "foot", ...home }, car = globalThis.__raceCar.car;
  heat.clear(); heat.add(30);
  await new Promise(r => setTimeout(r, 200));
  const shops = jobs.blips(s).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z));
  for (const shop of shops) for (let dx = -3; dx <= 3; dx += .25) for (let dz = -3; dz <= 3; dz += .25) {
    const at = { mode: "foot", x: shop.x + dx, z: shop.z + dz, heading: 0, speedKmh: 0 };
    if (!/Lie low/.test(jobs.prompt(at) ?? "")) continue;
    globalThis.__controller.reset({ x: at.x, z: at.z, yaw: 0 }, { x: car.pos.x, z: car.pos.z, yaw: car.yaw });
    return at;
  }
}, home);
let refused, kept;
if (kiosk) {
  // Police eyes on the player every frame.
  await page.evaluate(() => { const look = () => { if (globalThis.__looking) { globalThis.__heat.spot(); requestAnimationFrame(look); } }; globalThis.__looking = true; look(); });
  await page.waitForTimeout(500);
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(300);
  refused = await page.evaluate(() => [...document.querySelectorAll("#toasts *")].map(t => t.textContent).find(t => /see you|Too hot/.test(t)));
  kept = await page.evaluate(async () => {
    let least = 5;
    for (let t = 0; t < 40; t++) { await new Promise(r => setTimeout(r, 500)); least = Math.min(least, globalThis.__heat.stars); }
    globalThis.__looking = false;
    return least;
  });
}
fail(kiosk && refused && kept === 2, `kiosk while a unit has line of sight: "${refused}", stars stay at ${kept}★ for 20 s`);

// A few points, then nothing more: they fade out.
await empty();
await page.evaluate(() => globalThis.__heat.add(5));
const start = await heat();
const faded = await page.evaluate(async () => { const t0 = performance.now(); while (globalThis.__heat.points > 0 && performance.now() - t0 < 30000) await new Promise(r => setTimeout(r, 200)); return { s: (performance.now() - t0) / 1000, points: globalThis.__heat.points }; });
fail(start.points === 5 && start.stars === 0 && faded.points === 0, `sub-threshold ${start.points} points unseen: 0 after ${faded.s.toFixed(1)} s (limit 30 s)`);

console.log("skip 5★ to 0 ≥ 140 s: needs the search ring (G4)");
await browser.close();
if (failures.length) { console.error("\n" + failures.join("\n")); process.exit(1); }
