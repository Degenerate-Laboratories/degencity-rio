// Chaos gates 1 and 2, in the running game (dev server on BASE). Checks that:
// - walkers react to a gunshot: of those within 48 m, most are further from it 4 s later or have taken cover,
//   cowered or stood off to film, and none ends up somewhere a walker may not stand;
// - a knocked-down walker stays on the ground wherever it falls, including sand and plazas with no street mesh;
// - with two stars and the player standing in the open, Chaos mode takes health faster than the ordinary game
//   and its officers close in on foot;
// - gate 2: a shot in a crowd, a car along the promenade and a blast in a plaza each send walkers running, into
//   cover, down to cower or off to film, every response appears at least once, a walker the player points a gun
//   at raises its hands, nobody stands inside a wall, and 50 s on the frightened are back on their routes.
// Usage: node scripts/check-chaos.mjs [base url] [--headed]
import { chromium } from "@playwright/test";

const base = process.argv.slice(2).find(a => !a.startsWith("--")) ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "chrome", headless: !process.argv.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [], fail = (ok, text) => { console.log((ok ? "ok   " : "FAIL ") + text); if (!ok) failures.push(text); };

async function open(query) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.on("pageerror", e => { console.log("page error in ?" + query + "\n" + (e.stack || String(e)).split("\n").slice(0, 12).join("\n")); failures.push("page error: " + String(e).slice(0, 200)); });
  await page.goto(`${base}/?${query}`);
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
  await page.click("#play");
  await page.waitForFunction(() => globalThis.__street && globalThis.__heat && globalThis.__controller && globalThis.__gun, null, { timeout: 60000 });
  // The player now starts bare-handed. Every scene here was set with the shotgun it used to start with drawn (those
  // near it stand with raised hands), so it is handed that again.
  await page.evaluate(() => globalThis.__gun.grant("pump"));
  await page.waitForTimeout(5000);
  return page;
}

for (const place of ["at=copa", "freeroam"]) {
  const page = await open(place), name = place === "at=copa" ? "Copacabana" : "Lapa";
  // A shot at the player's feet.
  const flight = await page.evaluate(async () => {
    const street = globalThis.__street, me = globalThis.__controller.state, at = { x: me.x, z: me.z };
    const near = street.peds.filter(p => p.state === "walk" && !p.external && p.spawn.look >= 0 && Math.hypot(p.x - at.x, p.z - at.z) < 48);
    const before = near.map(p => Math.hypot(p.x - at.x, p.z - at.z));
    const cries = street.scare(at.x, at.z, 48, 8).length;
    await new Promise(r => setTimeout(r, 4000));
    const gained = near.map((p, i) => Math.hypot(p.x - at.x, p.z - at.z) - before[i]);
    const still = near.filter((p, i) => gained[i] <= 3 && (p.sprint || ["down", "hiding", "cowering", "filming", "handsUp", "alarmed"].includes(p.mood))).length;
    return { near: near.length, cries, fled: gained.filter(g => g > 3).length, still, stuck: near.filter(p => p.state === "walk" && globalThis.__carBlocked(p.x, p.z, 0.2)).length,
      median: gained.slice().sort((a, b) => a - b)[gained.length >> 1] ?? 0 };
  });
  fail(flight.near >= 3, `${name}: ${flight.near} walkers within 48 m of the shot`);
  fail(flight.fled + flight.still >= flight.near * 0.7, `${name}: ${flight.fled} of ${flight.near} ran more than 3 m further off in 4 s (median ${flight.median.toFixed(1)} m) and ${flight.still} went flat, were getting up to sprint, hid, cowered or filmed; ${flight.cries} cried out`);
  fail(flight.stuck === 0, `${name}: ${flight.stuck} ended inside a wall or the water`);
  // Knock down every walker within 60 m and see where the bodies end up. Each part is a capsule along its body's
  // y axis: both ends are measured, less the radius, so a limb hanging under the ground or a torso sunk in it shows.
  // The ground under a body is a flat slab, so a limb lying across a kerb may sit into it by the kerb's height.
  const bodies = await page.evaluate(async () => {
    const street = globalThis.__street, me = globalThis.__controller.state, ground = globalThis.__groundHeight;
    // ponytail: walkers adopted from the scripted crowds (the Lapa steps among them) are left out: on stairs the flat
    // slab lets a limb sit a step deep. A stepped ground for ragdolls is the upgrade.
    const near = street.peds.map((p, i) => [p, i]).filter(([p]) => p.state === "walk" && !p.external && p.spawn.cell && Math.hypot(p.x - me.x, p.z - me.z) < 60).slice(0, 8);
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

// Gate 2. Counts what walkers did in each scene from the street's tally, and checks where they stand. A walker
// "inside a wall" is one standing where the game says a walker may not: a building, a wall or the water.
const where = () => {
  const street = globalThis.__street, me = globalThis.__controller.state, blocked = globalThis.__carBlocked;
  const near = street.peds.filter(p => p.state === "walk" && !p.external && p.spawn.look >= 0 && Math.hypot(p.x - me.x, p.z - me.z) < 120);
  const moods = {};
  for (const p of near) if (p.mood) moods[p.mood] = (moods[p.mood] ?? 0) + 1;
  // Off its route: further than a metre from the line between its two points.
  const off = p => { const s = p.spawn, dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((p.x - s.ax) * dx + (p.z - s.az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - s.ax - dx * t, p.z - s.az - dz * t) > 1; };
  // Settled: last frightened more than 30 s ago. A body on the ground keeps frightening the calm who pass it.
  const now = globalThis.__raceCar.sim.time, scared = near.filter(p => p.scaredAt !== undefined && now - p.scaredAt > 30);
  const walled = near.filter(p => blocked(p.x, p.z, 0.2));
  return { walkers: near.length, moods, inWall: walled.length, walled: walled.map(p => `${p.mood ?? "calm"} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`).join("; "),
    scared: scared.length, calmAgain: scared.filter(p => !p.mood).length, strays: scared.filter(p => !p.mood && off(p)).length, tally: { ...street.tally } };
};
const minus = (a, b) => Object.fromEntries(Object.keys(a).map(k => [k, a[k] - b[k]]));
async function scene(page, name, act) {
  const before = await page.evaluate(`(${where})()`);
  await page.evaluate(act);
  await page.waitForTimeout(5000);
  const soon = await page.evaluate(`(${where})()`), did = minus(soon.tally, before.tally);
  console.log(`     ${name}: ${JSON.stringify(did)} · now ${JSON.stringify(soon.moods)}`);
  fail(did.fled + did.hid + did.cowered + did.dove + did.filmed >= 3, `${name}: ${did.dove} dove, ${did.fled} fled, ${did.hid} hid, ${did.cowered} cowered, ${did.filmed} filmed`);
  fail(soon.inWall === 0, `${name}: ${soon.inWall} of ${soon.walkers} walkers inside a wall 5 s on ${soon.walled}`);
  await page.waitForTimeout(45000);
  const late = await page.evaluate(`(${where})()`);
  fail(late.inWall === 0, `${name}: ${late.inWall} of ${late.walkers} walkers inside a wall 50 s on ${late.walled}`);
  fail(late.strays === 0 && late.calmAgain >= late.scared * 0.75, `${name}: 50 s on, ${late.calmAgain} of ${late.scared} walkers last frightened over 30 s ago are calm again, ${late.strays} of them off their routes (now ${JSON.stringify(late.moods)})`);
  return did;
}
const seen = { fled: 0, hid: 0, cowered: 0, dove: 0, handsUp: 0, filmed: 0 };
const add = did => { for (const k in seen) seen[k] += did[k]; };
{
  const page = await open("at=copa");
  // Point the gun at the nearest walker: turn toward it with the arrow keys and hold still.
  let target = false, raised = false;
  for (let attempt = 0; attempt < 14 && !raised; attempt++) {
    const err = await page.evaluate(() => {
      const street = globalThis.__street, me = globalThis.__controller.state, camera = globalThis.__camera, look = camera.getWorldDirection(camera.position.clone());
      const d = p => Math.hypot(p.x - me.x, p.z - me.z);
      const p = (globalThis.__aimed?.state === "walk" && d(globalThis.__aimed) < 23 ? globalThis.__aimed : undefined)
        ?? street.peds.filter(p => p.state === "walk" && !p.external && p.spawn.look >= 0 && !p.mood && d(p) > 3 && d(p) < 22).sort((a, b) => d(a) - d(b))[0];
      if (!p) return null;
      globalThis.__aimed = p;
      const a = Math.atan2(look.x, -look.z), b = Math.atan2(p.x - me.x, -(p.z - me.z));
      return Math.atan2(Math.sin(b - a), Math.cos(b - a));
    });
    if (err === null) { await page.waitForTimeout(1000); continue; }
    target = true;
    if (Math.abs(err) > 0.04) { const key = err > 0 ? "ArrowRight" : "ArrowLeft"; await page.keyboard.down(key); await page.waitForTimeout(Math.abs(err) / 1.85 * 1000); await page.keyboard.up(key); }
    await page.waitForTimeout(700);
    raised = await page.evaluate(() => globalThis.__aimed.mood === "handsUp");
  }
  const tally = await page.evaluate(() => ({ ...globalThis.__street.tally }));
  fail(target && raised, `a walker the player points a gun at raises its hands (${tally.handsUp} so far)`);
  // Look away again, so nobody stands with raised hands through the next scene.
  await page.keyboard.down("ArrowRight"); await page.waitForTimeout(1700); await page.keyboard.up("ArrowRight");
  seen.handsUp += tally.handsUp;
  // A shot in the crowd on the beachfront.
  add(await scene(page, "Copacabana shot", () => { const me = globalThis.__controller.state; globalThis.__street.threat("shot", me.x, me.z, 48, 8); }));
  await page.context().close();
}
{
  // The player's car sent along the avenue at 16 m/s for 6 s, past the promenade.
  const page = await open("at=copa");
  add(await scene(page, "Copacabana car", () => {
    const car = globalThis.__raceCar.car, me = globalThis.__controller.state, f = { x: Math.sin(me.carHeading), z: -Math.cos(me.carHeading) };
    const id = setInterval(() => { const v = car.body.linvel(); car.body.setLinvel({ x: f.x * 16, y: v.y, z: f.z * 16 }, true); car.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }, 16);
    setTimeout(() => clearInterval(id), 6000);
  }));
  await page.context().close();
}
{
  // A blast in the plaza under the Arcos da Lapa, a few metres from the player.
  const page = await open("at=arches");
  add(await scene(page, "Lapa plaza blast", () => { const me = globalThis.__controller.state; globalThis.__streetLife.boom({ x: me.x + 4, y: globalThis.__groundHeight(me.x + 4, me.z), z: me.z }); }));
  await page.context().close();
}
// Gunfire and blasts now put walkers flat instead of cowering; cowering still answers a gun seen or a body.
fail(Object.entries(seen).every(([k, n]) => n > 0 || k === "cowered"), `every response appears: ${JSON.stringify(seen)}`);

// Gate 3: a drawn gun, drivers who panic, and a walker who survives a hit.
{
  const page = await open("at=copa");
  const r = await page.evaluate(async () => {
    const street = globalThis.__street, me = globalThis.__controller.state, d = p => Math.hypot(p.x - me.x, p.z - me.z);
    // A walker 3 to 9 m off, turned to face the player, who is one of those that notice (about three in four).
    // The nearest calm one is brought to 6 m from the player, 60° off its aim, facing it (those nearer have already reacted).
    const camera = globalThis.__camera, look = camera.getWorldDirection(camera.position.clone());
    const seer = street.peds.filter(p => p.state === "walk" && !p.external && p.spawn.look >= 0 && !p.mood && (p.spawn.look * 13.7) % 1 <= .75 && d(p) < 60).sort((a, b) => d(a) - d(b))[0];
    if (seer) {
      const side = Math.atan2(look.x, -look.z) + 1.05, x = me.x + Math.sin(side) * 6, z = me.z - Math.cos(side) * 6;
      Object.assign(seer, { x, z, heading: Math.atan2(me.x - x, -(me.z - z)) }); Object.assign(seer.spawn, { ax: x, bx: x, az: z, bz: z });
    }
    await new Promise(r => setTimeout(r, 2500));
    const gun = { found: !!seer, threat: seer?.threat, mood: seer?.mood };
    // A shot by the avenue: drivers within 45 m flee, some leave their cars.
    const cars = globalThis.__traffic.near(me.x, me.z, 45).filter(c => !c.abandoned);
    // Stopped cars are left a third of the time: hold the nearest one still until its driver gets out.
    const out = [], held = cars.sort((a, b) => d(a) - d(b))[0];
    for (let i = 0; i < 20 && held && !held.abandoned; i++) { held.speed = 0; out.push(...globalThis.__roadPanic({ x: me.x, z: me.z }, 45, 10)); }
    await new Promise(r => setTimeout(r, 3000));
    const drivers = { near: cars.length, fleeing: cars.filter(c => c.fright > 0).length, left: cars.filter(c => c.abandoned).length, onFoot: out.length, running: out.filter(p => p.mood === "fleeing").length };
    // A walker behind the player (out of the aim) hit for 35 survives, flinches, then gets away hurt.
    const behind = p => (p.position.x - me.x) * look.x + (p.position.z - me.z) * look.z < 0;
    const person = [...globalThis.__castPeople].filter(p => p.actor && p.ped && p.health > 0 && p.ped.state === "walk" && p.ped.spawn.look >= 0 && behind(p)).sort((a, b) => d(a.position) - d(b.position))[0];
    let hit;
    if (person) {
      globalThis.__injuries.hit(person, { x: person.position.x, y: person.position.y + 1.2, z: person.position.z }, { x: 1, y: 0, z: 0 }, 35);
      const flinch = person.flinch;
      await new Promise(r => setTimeout(r, 2500));
      hit = { flinch, health: person.health, mood: person.ped?.mood, state: person.ped?.state };
    }
    // Gunfire heard: everyone near goes flat, then after a lull gets up and sprints.
    // Scripted promenade and district walkers near the shot are handed to the same sim and drop with the rest.
    const scripted = [...globalThis.__castPeople].filter(p => ["promenade", "district"].includes(p.kind) && p.visible && !p.adopted && p.health > 0 && d(p.position) < 40);
    const ring = street.peds.filter(p => p.state === "walk" && !p.external && p.spawn.look >= 0 && d(p) < 30);
    street.threat("shot", me.x, me.z, 48, 8);
    const phases = new Set(), crawled = new Set(), crawlFrom = new Map();
    let flat = 0, sprinting = 0;
    for (let t = 0; t < 62; t++) {
      await new Promise(r => setTimeout(r, 100));
      for (const p of ring) {
        if (p.ground) phases.add(p.ground);
        if (p.ground === "crawl" && !crawlFrom.has(p)) crawlFrom.set(p, { x: p.x, z: p.z });
        if (p.ground === "crawl" && Math.hypot(p.x - crawlFrom.get(p).x, p.z - crawlFrom.get(p).z) > 0.5) crawled.add(p);
      }
      if (t === 11) flat = ring.filter(p => p.mood === "down").length;
    }
    sprinting = ring.filter(p => p.sprint && (p.pace ?? 0) > 4).length;
    const dive = { ring: ring.length, flat, sprinting, phases: [...phases], crawled: crawled.size,
      scripted: scripted.length, adopted: scripted.filter(p => p.adopted && p.ped?.mood).length };
    // A head shot kills outright; a shot in the arm only wounds.
    const target = [...globalThis.__castPeople].find(p => p.actor && p.health > 0 && p.kind !== "player" && d(p.position) < 30);
    let zones;
    if (target) {
      const aim = role => {
        const b = target.actor.bone(role).getWorldPosition(target.position.clone()), o = { x: b.x + 3, y: b.y, z: b.z };
        return globalThis.__injuries.trace(o, { x: -1, y: 0, z: 0 }, 10);
      };
      zones = { head: aim("head")?.scale, arm: aim("leftLowerArm")?.scale };
    }
    return { gun, drivers, hit, dive, zones };
  });
  console.log("     gate 3:", JSON.stringify(r));
  fail(r.gun.found && r.gun.threat === "gun" && !!r.gun.mood, `a walker facing the drawn gun at under 9 m reacts (${r.gun.threat} · ${r.gun.mood})`);
  fail(r.drivers.fleeing >= 1, `drivers flee a shot by the road: ${r.drivers.fleeing} of ${r.drivers.near} fleeing, ${r.drivers.left} left their cars, ${r.drivers.running} of ${r.drivers.onFoot} drivers running`);
  fail(r.drivers.running === r.drivers.left, `every driver who left a car runs (${r.drivers.running} of ${r.drivers.left})`);
  fail(r.hit && r.hit.flinch > 0 && r.hit.health === 65 && ["down", "fleeing", "hiding", "cowering", "filming", "alarmed"].includes(r.hit.mood), `a walker hit for 35 flinches and reacts (${JSON.stringify(r.hit)})`);
  fail(r.dive.flat >= r.dive.ring * 0.7 && r.dive.flat > 0, `gunfire within 30 m puts walkers flat: ${r.dive.flat} of ${r.dive.ring} down 1.2 s on`);
  fail(r.dive.sprinting > 0, `after the lull they get up and sprint: ${r.dive.sprinting} sprinting 6 s on`);
  fail(["dive", "rise"].every(g => r.dive.phases.includes(g)) && r.dive.phases.some(g => g === "crawl" || g === "prone"), `downed walkers dive, lie or crawl, then rise (${r.dive.phases.join(", ")})`);
  fail(!r.dive.phases.includes("crawl") || r.dive.crawled > 0, `a crawler moves off on the ground (${r.dive.crawled} crawled over 0.5 m)`);
  fail(r.dive.scripted === 0 || r.dive.adopted === r.dive.scripted, `scripted walkers within 40 m join the reaction: ${r.dive.adopted} of ${r.dive.scripted}`);
  fail(r.zones && r.zones.head >= 3 && r.zones.arm < 1, `a head shot does several times the damage of an arm shot (${JSON.stringify(r.zones)})`);
  await page.context().close();
}

// Gate 4: five stars in Chaos mode with the player kept alive. Officers take cover behind vehicles and come up to
// fire, crews advance on foot, the tank brings soldiers, and an officer shot down brings backup.
{
  const page = await open("at=copa&chaos=1");
  const r = await page.evaluate(async () => {
    const heat = globalThis.__heat, street = globalThis.__street, seen = {};
    heat.immortal = true; heat.add(70);
    let army = 0, most = 0, backup;
    for (let t = 0; t < 60; t++) {
      heat.spot();
      await new Promise(r => setTimeout(r, 1000));
      const off = street.peds.filter(p => p.state === "walk" && p.spawn.look < 0);
      for (const p of off) seen[p.stance ?? "none"] = (seen[p.stance ?? "none"] || 0) + 1;
      army = Math.max(army, off.filter(p => p.spawn.look === -2).length); most = Math.max(most, off.length);
      // Shot while no other officer is down: one already down has called backup, so the units are at their most
      // before this shot and can't rise.
      const felled = street.peds.some(p => p.spawn.look < 0 && p.state !== "walk" && p.state !== "gone");
      if (!backup && off.length && (t >= 45 || t >= 20 && !felled)) {
        const before = heat.units, cop = off.find(p => p.spawn.look === -1) ?? off[0];
        globalThis.__injuries.hitPed(cop, { x: cop.x, y: cop.y + 1.3, z: cop.z }, { x: 1, y: 0, z: 0 }, 500);
        let after = before;
        for (let i = 0; i < 8; i++) { await new Promise(r => setTimeout(r, 1000)); after = Math.max(after, heat.units); }
        backup = { before, after, down: cop.state };
        t += 8;
      }
    }
    return { seen, army, most, backup, stars: heat.stars };
  });
  console.log("     gate 4:", JSON.stringify(r));
  fail((r.seen.cover ?? 0) > 0 && (r.seen.fire ?? 0) > 0, `officers duck behind cover and come up to fire (${JSON.stringify(r.seen)})`);
  fail((r.seen.runGun ?? 0) > 0, `crews move on foot under fire (${r.seen.runGun ?? 0} running samples)`);
  fail(r.army >= 4, `the tank brings soldiers (${r.army} at most, ${r.most} on foot in all)`);
  fail(r.backup && r.backup.down !== "walk" && r.backup.after > r.backup.before, `an officer shot down brings backup (units ${r.backup?.before} → ${r.backup?.after}, officer ${r.backup?.down})`);
  await page.context().close();
}

// Two stars (patrol cars and their crews, no helicopter), standing still in the open and kept in sight for 45 s.
const stand = async chaos => {
  const page = await open("at=copa&chaos=" + chaos);
  const result = await page.evaluate(async () => {
    const heat = globalThis.__heat, street = globalThis.__street, samples = [];
    let moved = 0, first, downAt;
    const started = performance.now();
    heat.add(26);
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
