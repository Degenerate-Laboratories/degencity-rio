// Chaos gate 1, in the running game (dev server on 5173). Checks that:
// - walkers run from a gunshot: of those within 48 m, most are further from it 4 s later, and none ends up
//   somewhere a walker may not stand;
// - a knocked-down walker stays on the ground wherever it falls, including sand and plazas with no street mesh;
// - with two stars and the player standing in the open, Chaos mode takes health faster than the ordinary game
//   and its officers close in on foot.
// Usage: node scripts/check-chaos.mjs [base url] [--headed]
import { chromium } from "@playwright/test";

const base = process.argv.slice(2).find(a => !a.startsWith("--")) ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "chrome", headless: !process.argv.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
const failures = [], fail = (ok, text) => { console.log((ok ? "ok   " : "FAIL ") + text); if (!ok) failures.push(text); };

async function open(query) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.on("pageerror", e => { console.log("page error in ?" + query + "\n" + (e.stack || String(e)).split("\n").slice(0, 12).join("\n")); failures.push("page error: " + String(e).slice(0, 200)); });
  await page.goto(`${base}/?${query}`);
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
  await page.click("#play");
  await page.waitForFunction(() => globalThis.__street && globalThis.__heat && globalThis.__controller, null, { timeout: 60000 });
  await page.waitForTimeout(5000);
  return page;
}

for (const place of ["at=copa", ""]) {
  const page = await open(place), name = place ? "Copacabana" : "Lapa";
  // A shot at the player's feet.
  const flight = await page.evaluate(async () => {
    const street = globalThis.__street, me = globalThis.__controller.state, at = { x: me.x, z: me.z };
    const near = street.peds.filter(p => p.state === "walk" && !p.external && p.spawn.look >= 0 && Math.hypot(p.x - at.x, p.z - at.z) < 48);
    const before = near.map(p => Math.hypot(p.x - at.x, p.z - at.z));
    const cries = street.scare(at.x, at.z, 48, 8).length;
    await new Promise(r => setTimeout(r, 4000));
    const gained = near.map((p, i) => Math.hypot(p.x - at.x, p.z - at.z) - before[i]);
    return { near: near.length, cries, fled: gained.filter(g => g > 3).length, stuck: near.filter(p => p.state === "walk" && globalThis.__carBlocked(p.x, p.z, 0.2)).length,
      median: gained.slice().sort((a, b) => a - b)[gained.length >> 1] ?? 0 };
  });
  fail(flight.near >= 3, `${name}: ${flight.near} walkers within 48 m of the shot`);
  fail(flight.fled >= flight.near * 0.7, `${name}: ${flight.fled} of ${flight.near} ran more than 3 m further off in 4 s (median ${flight.median.toFixed(1)} m), ${flight.cries} cried out`);
  fail(flight.stuck === 0, `${name}: ${flight.stuck} ended inside a wall or the water`);
  // Knock down every walker within 60 m and see where the bodies end up. Each part is a capsule along its body's
  // y axis: both ends are measured, less the radius, so a limb hanging under the ground or a torso sunk in it shows.
  // The ground under a body is a flat slab, so a limb lying across a kerb may sit into it by the kerb's height.
  const bodies = await page.evaluate(async () => {
    const street = globalThis.__street, me = globalThis.__controller.state, ground = globalThis.__groundHeight;
    const near = street.peds.map((p, i) => [p, i]).filter(([p]) => p.state === "walk" && !p.external && Math.hypot(p.x - me.x, p.z - me.z) < 60).slice(0, 8);
    for (const [, i] of near) street.knockPed(i, { x: 2.5, y: 3, z: 1 });
    await new Promise(r => setTimeout(r, 300));
    const shapes = near.map(([p]) => p.parts.map(b => { const c = b.collider(0); return { off: c.translationWrtParent()?.y ?? 0, half: c.halfHeight() || 0, r: c.radius() || 0 }; }));
    await new Promise(r => setTimeout(r, 7500));
    let lowest = Infinity, highest = -Infinity, parts = 0;
    near.forEach(([p], n) => (p.parts.length ? p.parts.map(b => ({ p: b.translation(), q: b.rotation() })) : p.pose).forEach(({ p: at, q }, k) => {
      const s = shapes[n][k], up = { x: 2 * (q.x * q.y - q.w * q.z), y: 1 - 2 * (q.x * q.x + q.z * q.z), z: 2 * (q.y * q.z + q.w * q.x) };
      parts++;
      for (const d of [s.off - s.half, s.off + s.half]) {
        const e = { x: at.x + up.x * d, y: at.y + up.y * d, z: at.z + up.z * d }, floor = ground(e.x, e.z, e.y + 1.5);
        lowest = Math.min(lowest, e.y - s.r - floor); highest = Math.max(highest, e.y + s.r - floor);
      }
    }));
    // The same against what is drawn: the highest upward face under each body's hips. A body whose hips are below
    // it lies under the paving, whatever the game's ground height says.
    const T = await import(performance.getEntriesByType("resource").map(e => e.name).find(n => /deps\/three_webgpu\.js/.test(n)));
    let scene = globalThis.__camera; while (scene.parent) scene = scene.parent;
    const ray = new T.Raycaster(); ray.far = 3; ray.camera = globalThis.__camera;
    let buried = 0, seen = 0, deepest = Infinity;
    for (const [p] of near) {
      const hips = (p.parts[0]?.translation() ?? p.pose[0]?.p);
      if (!hips) continue;
      ray.set(new T.Vector3(hips.x, hips.y + 0.5, hips.z), new T.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(scene.children, true).find(h => !h.object.isSkinnedMesh && !h.object.isInstancedMesh && !h.object.isSprite && h.face && Math.abs(h.face.normal.y) > 0.9);
      if (!hit) continue;
      seen++; deepest = Math.min(deepest, hips.y - hit.point.y); if (hips.y < hit.point.y - 0.02) buried++;
    }
    return { knocked: near.length, parts, lowest, highest, buried, seen, deepest };
  });
  fail(bodies.seen > 0 && bodies.buried === 0, `${name}: ${bodies.buried} of ${bodies.seen} bodies lie under the drawn surface (lowest hips ${bodies.deepest.toFixed(2)} m over it)`);
  fail(bodies.knocked > 0 && bodies.lowest > -0.15, `${name}: ${bodies.knocked} knocked down, ${bodies.parts} parts, lowest point ${bodies.lowest.toFixed(2)} m from the ground`);
  fail(bodies.highest < 0.75, `${name}: highest point of a body at rest ${bodies.highest.toFixed(2)} m over the ground`);
  await page.context().close();
}

// Two stars (patrol cars and their crews, no helicopter), standing still in the open and kept in sight for 45 s.
const stand = async chaos => {
  const page = await open("at=copa&chaos=" + chaos);
  const result = await page.evaluate(async () => {
    const heat = globalThis.__heat, street = globalThis.__street, samples = [];
    let moved = 0, first, downAt;
    const started = performance.now();
    heat.add(13);
    for (let t = 0; t < 45; t++) {
      heat.spot();
      await new Promise(r => setTimeout(r, 1000));
      const officers = street.peds.filter(p => p.state === "walk" && p.spawn.look < 0);
      first ??= officers.length ? new Map(officers.map(p => [p, { x: p.x, z: p.z }])) : undefined;
      if (first) moved = Math.max(moved, ...[...first].map(([p, o]) => Math.hypot(p.x - o.x, p.z - o.z)));
      samples.push(Math.round(heat.health));
      if (heat.health <= 0 && downAt === undefined) { downAt = (performance.now() - started) / 1000; break; }
    }
    return { stars: heat.stars, lowest: Math.min(...samples), downAt, moved, notice: document.querySelector("#down").textContent };
  });
  await page.context().close();
  return result;
};
const calm = await stand(0), hard = await stand(1);
console.log("ordinary", JSON.stringify(calm)); console.log("chaos   ", JSON.stringify(hard));
fail(hard.downAt !== undefined && (calm.downAt === undefined || hard.downAt < calm.downAt), `Chaos mode put the player down in ${hard.downAt?.toFixed(0)} s (ordinary: ${calm.downAt === undefined ? "survived 45 s, lowest health " + calm.lowest : calm.downAt.toFixed(0) + " s"})`);
fail(hard.moved > 5, `Chaos officers closed in ${hard.moved.toFixed(1)} m on foot (ordinary ${calm.moved.toFixed(1)} m)`);
fail(/\d:\d\d/.test(hard.notice), `Chaos notice shows the survival time: "${hard.notice}"`);
await browser.close();
if (failures.length) { console.error("\n" + failures.join("\n")); process.exit(1); }
