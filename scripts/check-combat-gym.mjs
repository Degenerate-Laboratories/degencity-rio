// Browser check and evidence capture for the Combat / Movement gym.
// Usage: node scripts/check-combat-gym.mjs [url]   (RIO_CAPTURES=<dir> saves screenshots and results.json)
// Runs on WebGPU only, the renderer the main game uses.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.argv[2] || "http://127.0.0.1:5173/gyms/combat/";
const backend = "webgpu";
const capture = process.env.RIO_CAPTURES;
if (capture) await mkdir(capture, { recursive: true });
// The gym is judged on the machine's real GPU, so frame times mean something.
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const results = { backend, url: base };
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors = [], failed = [], outside = new Set();
  page.on("pageerror", error => errors.push(String(error)));
  page.on("console", message => { if (message.type() === "error" && !/favicon|404/.test(message.text())) errors.push(message.text()); });
  page.on("response", response => { if (response.status() >= 400 && !response.url().endsWith("favicon.ico")) failed.push(`${response.status()} ${response.url()}`); });
  page.on("request", request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(base).origin) outside.add(request.url()); });
  const url = new URL(base);
  const shot = async name => { if (capture) await page.screenshot({ path: `${capture}/${backend}-${name}.png` }); };
  const run = (body, arg) => page.evaluate(new Function("arg", `
    const g = window.__gym, sleep = ms => new Promise(r => setTimeout(r, ms));
    const until = async (test, limit = 60000) => { const end = performance.now() + limit; while (!test()) { if (performance.now() > end) throw new Error("Timed out: " + test); await sleep(8); } };
    const aimAt = height => { const p = g.sim.player.pos, o = g.sim.opp.pos, dx = o.x - p.x, dz = o.z - p.z;
      g.rig.yaw = Math.atan2(-dx, -dz) - g.sim.player.recoil.yaw; g.rig.pitch = Math.atan2(o.y + height - (p.y + g.sim.eyeHeight), Math.hypot(dx, dz)) - g.sim.player.recoil.pitch; };
    const fire = async () => { const before = g.sim.stats.shots; g.press("fire"); await until(() => g.sim.stats.shots > before, 3000); return g.sim.stats.last; };
    return (async () => { ${body} })();`), arg);

  // Normal entry: one notice, one Play, then the court.
  await page.goto(url.href);
  await page.waitForFunction(() => document.querySelector("#view")?.dataset.ready === "true", null, { timeout: 90000 });
  assert.equal(await page.locator("#entry").isVisible(), true);
  await shot("entry");
  await page.locator("#auto-reports").uncheck();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  assert.equal(await page.locator("#entry").isVisible(), false);
  results.renderer = await page.locator("#renderer").textContent();
  assert.equal(results.renderer, "WebGPU");

  assert.deepEqual(await run("return [g.sim.selectedWeapon, g.sim.opponentCount, g.sim.mode, g.sim.player.ammo]"), ["pump", 10, "runners", 6]);
  const moving = await run(`
    const actors = g.opponents.filter(a => a.root.visible);
    const starts = actors.map(a => a.root.position.clone());
    const start = g.sim.time;
    await until(() => g.sim.time >= start + 0.8);
    return actors.map((a, i) => a.root.position.distanceTo(starts[i]));
  `);
  assert.ok(moving.length === 10 && moving.every(d => d > 1), "ten visible NPCs run on entry");
  await page.keyboard.press("KeyF");
  await page.waitForFunction(() => window.__gym.sim.player.ammo === 5);
  for (const [index, id] of ["sidearm", "machine", "pump", "carbine", "minigun", "heavy", "compact", "marksman", "support", "launcher"].entries()) {
    await page.keyboard.press(String((index + 1) % 10));
    assert.equal(await page.locator("#loadout").inputValue(), id);
  }
  await page.keyboard.press("5");
  const angle = await run("return g.viewmodel.rotor.rotation.z");
  await page.mouse.down();
  await page.waitForFunction(() => window.__gym.sim.player.ammo <= 88);
  await page.mouse.up();
  assert.notEqual(await run("return g.viewmodel.rotor.rotation.z"), angle, "visible minigun rotor spins under sustained fire");
  await page.keyboard.press("3");
  assert.equal(await run("return g.sim.player.ammo"), 5, "switching back preserves shotgun ammo");
  await page.keyboard.press("Enter");
  assert.deepEqual(await run("return [g.sim.player.ammo, g.sim.stats.shots, g.sim.opponentCount]"), [6, 0, 10]);

  // Looking around works without mouse capture: a held button drags the view.
  await page.evaluate(() => document.exitPointerLock());
  const yaw = await run("return g.rig.yaw");
  await page.mouse.move(640, 360); await page.mouse.down({ button: "right" }); await page.mouse.move(760, 360, { steps: 6 }); await page.mouse.up({ button: "right" });
  assert.notEqual(await run("return g.rig.yaw"), yaw, "drag look without pointer lock");

  // The same route at normal speed and in slow motion.
  await run("g.toggles.panel();");
  results.route = await run("return g.runRoute();");
  assert.equal(results.route.kills, 1, "route defeats the opponent");
  assert.ok(results.route.opponentSettled && !results.route.playerDown, "route ends with a settled opponent and a standing player");
  assert.ok(results.route.end[0] < -9 && Math.abs(results.route.end[2] - 6.6) < 0.5, `route ends in the storeroom: ${results.route.end}`);
  await run("g.speed(0.25);");
  results.slowRoute = await run("const result = await g.runRoute(); g.speed(1); return result;");
  assert.equal(results.slowRoute.kills, 1, "slow-motion route defeats the opponent");
  assert.ok(Math.abs(results.slowRoute.end[0] - results.route.end[0]) < 0.4, "slow-motion route follows the same path");

  // Views.
  await run("g.sim.mode = 'passive'; g.reset(); g.sim.opp.t = 99; await sleep(500);");
  await shot("first-person");
  await run("g.rig.pitch = -1.25; await sleep(400);");
  await shot("first-person-look-down");
  await run("g.rig.pitch = 0; g.toggles.view(); g.aim(true); await sleep(600);");
  await shot("shoulder-aim");
  await run("g.toggles.view(); g.aim(false);");

  // A round stopped by cover, a hit the actor survives, a hit on a moving actor, a defeat and a spent round.
  await run("g.place(4.6, 1.5, 0, 0); g.aim(true); await sleep(500);");
  // Crouched behind nothing, the 1.2 m wall in front of the opponent stops a round aimed at the waist.
  results.blocked = await run("g.hold('ControlLeft', true); await sleep(500); aimAt(1.12); await sleep(120); const last = await fire(); g.hold('ControlLeft', false); return last;");
  assert.ok(results.blocked.startsWith("blocked"), `blocked shot: ${results.blocked}`);
  await shot("blocked-shot");
  results.standingHit = await run("await sleep(500); aimAt(1.42); await sleep(120); const last = await fire(); await sleep(70); return last;");
  assert.equal(results.standingHit, "hit · chest");
  await shot("standing-hit");
  assert.ok(await run("return g.sim.opp.hp > 0 && g.sim.opp.hp < 100"), "the actor survives the first hit");
  results.movingHit = await run(`
    g.reset(); g.sim.mode = 'passive'; g.sim.opp.t = 0; g.place(4.6, 1.5, 0, 0); g.aim(true);
    await until(() => g.sim.opp.state === 'move' && Math.hypot(g.sim.opp.vel.x, g.sim.opp.vel.z) > 1 && g.sim.opp.sees);
    for (let i = 0; i < 6; i++) { aimAt(1.4); await sleep(60); aimAt(1.4); const last = await fire(); if (last.startsWith('hit')) { await sleep(70); return last; } await sleep(350); }
    return g.sim.stats.last;`);
  assert.ok(results.movingHit.startsWith("hit"), `moving hit: ${results.movingHit}`);
  await shot("moving-hit");
  await run("g.reset(); g.sim.mode = 'passive'; g.sim.opp.t = 99; g.toggles.hud(); g.place(4.6, 1.5, 0, 0); g.aim(true); await sleep(500);");
  results.defeat = await run(`
    for (let i = 0; i < 2; i++) { aimAt(1.42); await sleep(120); await fire(); await sleep(450); }
    aimAt(1.42); await sleep(120); g.watch([2, 2, -6.6, 4.6, 0.8, -4.5]); g.speed(0.2);
    const last = await fire(); const t = g.sim.time; window.__defeat = t; await until(() => g.sim.time >= t + 0.2); return last;`);
  assert.ok(results.defeat.startsWith("kill"), `defeat: ${results.defeat}`);
  await shot("death-1-authored-fall");
  await run("await until(() => g.sim.time >= window.__defeat + 0.6);");
  await shot("death-2-physics");
  results.settleSeconds = await run("g.speed(1); await until(() => g.sim.opp.settled); await sleep(200); return +(g.sim.time - window.__defeat).toFixed(2);");
  await shot("death-3-settled");
  const body = await run("return Array.from({ length: 11 }, (_, i) => g.sim.rigNow[i * 7 + 1]);");
  assert.ok(Math.min(...body) > 0 && Math.max(...body) < 0.8, `the body rests on the ground: ${body.map(y => y.toFixed(2))}`);
  // A further round into the settled body is spent: no second fall and no second result.
  results.afterDefeat = await run(`
    g.watch(null); g.place(2, -6.4, 0, 0); await sleep(400);
    const p = g.sim.player.pos, r = g.sim.rigNow, dx = r[7] - p.x, dz = r[9] - p.z;
    g.rig.yaw = Math.atan2(-dx, -dz); g.rig.pitch = Math.atan2(r[8] - (p.y + g.sim.eyeHeight), Math.hypot(dx, dz)); await sleep(300);
    const rest = Array.from(r); const last = await fire(); await sleep(500);
    return [last, g.sim.stats.kills, Array.from(g.sim.rigNow).every((value, i) => value === rest[i])];`);
  assert.ok(results.afterDefeat[0].startsWith("spent"), `round into the settled body: ${results.afterDefeat[0]}`);
  assert.deepEqual(results.afterDefeat.slice(1), [1, true], "a defeated actor takes the round and nothing else changes");

  // The player's own defeat is readable and Enter restores the court.
  await run("g.toggles.hud(); g.aim(false); g.sim.mode = 'active'; g.reset(); g.place(4.6, 3.2, 0, 0); await until(() => g.sim.player.down, 90000); await sleep(1300);");
  assert.equal(await page.locator("#prompt").textContent(), "Downed · Enter to retry");
  await shot("player-downed");
  await page.keyboard.press("Enter");
  results.retry = await run("await sleep(300); const s = g.sim; return { health: s.player.health, down: s.player.down, ammo: s.player.ammo, z: +s.player.pos.z.toFixed(2), opponent: s.opp.hp, dead: s.opp.dead, ragdoll: s.opp.ragdoll, shots: s.stats.shots };");
  assert.deepEqual(results.retry, { health: 100, down: false, ammo: 15, z: 7.4, opponent: 100, dead: false, ragdoll: false, shots: 0 });
  assert.equal(await page.locator("#prompt").textContent(), "");
  await shot("after-retry");

  results.frames = await run("await sleep(4000); return g.frameStats();");
  results.camera = await run(`
    g.manual();
    g.sim.mode = 'passive';
    g.reset();
    g.sim.opp.t = 99;
    const camera = g.camera, rig = g.rig, hz60 = 1000 / 60;
    rig.pitch = 89 * Math.PI / 180;
    rig.update(hz60 / 1000, g.sim, 1, camera);
    const forward = camera.getWorldDirection(camera.position.clone());
    const dir = forward.clone();
    let smallestHorizontalDot = Infinity;
    g.press('fire');
    for (let i = 0; i < 24; i++) {
      await g.tick(hz60);
      camera.getWorldDirection(dir);
      smallestHorizontalDot = Math.min(smallestHorizontalDot, forward.x * dir.x + forward.z * dir.z);
    }
    const shots = g.sim.stats.shots;
    g.reset();
    g.sim.opp.t = 99;
    const time = g.sim.time;
    g.hold('ControlLeft', true);
    await g.tick(100);
    const simulatedOnHitch = g.sim.time - time;
    const eye = [];
    for (let i = 0; i < 6; i++) {
      await g.tick(100);
      eye.push(camera.position.y - g.sim.player.pos.y);
    }
    return { shots, smallestHorizontalDot, simulatedOnHitch, eye };
  `);
  assert.equal(results.camera.shots, 1);
  assert.ok(results.camera.smallestHorizontalDot > 0, "recoil at the upper pitch limit preserves the camera bearing");
  assert.ok(Math.abs(results.camera.simulatedOnHitch - 0.1) < 1e-8, "a 100 ms frame advances six simulation steps");
  assert.ok(results.camera.eye.every(y => y >= 1.09 && y <= 1.65), "the crouching eye remains bounded at 10 FPS");
  assert.deepEqual(errors, [], "no page errors");
  assert.deepEqual(failed, [], "no failed requests");
  assert.deepEqual([...outside], [], "no requests leave the origin");
  if (capture) await writeFile(`${capture}/${backend}-results.json`, JSON.stringify(results, null, 2));
  console.log(`combat gym ok · ${results.renderer}`);
  console.log(JSON.stringify(results, null, 1));
} finally {
  await browser.close();
}
