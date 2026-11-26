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
  // Knock down every walker within 60 m and see where the bodies end up.
  const bodies = await page.evaluate(async () => {
    const street = globalThis.__street, me = globalThis.__controller.state, ground = globalThis.__groundHeight;
    const near = street.peds.map((p, i) => [p, i]).filter(([p]) => p.state === "walk" && !p.external && Math.hypot(p.x - me.x, p.z - me.z) < 60).slice(0, 8);
    for (const [, i] of near) street.knockPed(i, { x: 2.5, y: 3, z: 1 });
    await new Promise(r => setTimeout(r, 6000));
    let lowest = Infinity, parts = 0;
    for (const [p] of near) for (const part of p.parts.length ? p.parts.map(b => b.translation()) : p.pose.map(s => s.p)) { parts++; lowest = Math.min(lowest, part.y - ground(part.x, part.z, part.y + 1.5)); }
    return { knocked: near.length, parts, lowest };
  });
  fail(bodies.knocked > 0 && bodies.lowest > -0.05, `${name}: ${bodies.knocked} knocked down, ${bodies.parts} parts, lowest ${bodies.lowest.toFixed(2)} m from the ground`);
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
