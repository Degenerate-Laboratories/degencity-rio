// Drives the race car into traffic cars in the running game (dev server, default http://127.0.0.1:5173; pass another base URL as the first argument) and checks what each hit does.
// Usage: node scripts/check-collide.mjs
// For each closing speed (1.5, 5 and 14 m/s) it picks a car with a body near the race car and places the race car
// 1.2 m behind it and, separately, 1.2 m beside a stopped one facing its flank. Inputs are held off and the race car
// is held at the closing speed (plus a moving target's own speed) until contact, then left to the solver.
// - 1.5 m/s is a bump: the car must stay within 0.5 m of its lane with no knock, wreck or heat, and the race car must
//   not sink more than 0.15 m into it while it keeps pushing on light throttle for 1.5 s.
// - 5 m/s is a knock: the car comes loose, then either drives on in a lane or stays a wreck within 14 s.
// - 14 m/s is a wreck: the car comes loose for good and leaves with at least 60% of the speed that momentum gives it.
// - A responder driving into the parked race car: one is dispatched, and the race car is parked 1 m ahead of it in
//   its lane, too close to stop. It is knocked or wrecked and that costs no heat. Parked 20 m ahead, it must stop
//   short of the race car without a knock or wreck.
// Street furniture and walkers round each approach are cleared first. Throughout, no traffic car may sit more than
// 0.5 m below the ground. It also reports the cost of the drive step.
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
const speeds = [1.5, 5, 14], sides = ["rear", "side"], rooms = [1, 20];
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [];

async function run() {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  await page.goto(`${base}/`);
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
  await page.click("#play");
  await page.waitForFunction(() => globalThis.__traffic?.debug?.graph && globalThis.__raceCar && globalThis.__streetLife?.bodies && globalThis.__heat, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  const result = await page.evaluate(async ({ speeds, sides, rooms }) => {
    const { dimensions } = await import("/src/world/traffic-fleet.ts");
    const drive = globalThis.__raceCar, car = drive.car, traffic = globalThis.__traffic, bodies = globalThis.__streetLife.bodies, heat = globalThis.__heat;
    const ground = globalThis.__groundHeight, blocked = globalThis.__carBlocked;
    const frame = () => new Promise(r => requestAnimationFrame(r));
    const wait = async seconds => { const end = performance.now() + seconds * 1000; while (performance.now() < end) await frame(); };
    // Hold the race car's inputs: the controller's handbrake on a parked car is ignored.
    const held = { throttle: 0, brake: 0, steer: 0, handbrake: 1, nos: 0 };
    Object.defineProperty(car, "input", { get: () => new Proxy(held, { set: () => true }), set() {} });
    // Heat as points, and the cost of each fixed step. Crimes go through `report`, counted here whether or not anyone saw them.
    let points = 0;
    const add = heat.add; heat.add = n => { points += n; add(n); };
    const report = heat.report; heat.report = (n, who) => { points += n; return report(n, who); };
    const stepMs = [], step = drive.sim.step.bind(drive.sim);
    drive.sim.step = () => { const t = performance.now(); step(); stepMs.push(performance.now() - t); };
    let lowest = { below: 0 };
    const watchFalls = () => {
      for (const c of traffic.near(car.pos.x, car.pos.z, 120).concat([...bodies.bound.keys()])) {
        const below = ground(c.x, c.z, c.y + 1) - c.y;
        if (below > lowest.below) lowest = { below: +below.toFixed(2), type: c.type, mode: bodies.bound.get(c)?.mode, at: [Math.round(c.x), Math.round(c.z)] };
      }
    };
    const fwd = yaw => [Math.sin(yaw), -Math.cos(yaw)], right = yaw => [Math.cos(yaw), Math.sin(yaw)];
    // Gap between the race car's collider and a car's box on the ground plane, from their separating axis.
    function gap(c) {
      const d = dimensions[c.type], s = car.spec, f = fwd(c.yaw), r = right(c.yaw), pf = [car.forward.x, car.forward.z], pr = [car.right.x, car.right.z];
      const dx = c.x - car.pos.x, dz = c.z - car.pos.z;
      let best = -Infinity;
      for (const [ax, az] of [pf, pr, f, r]) {
        const reach = (s.length / 2 - 0.05) * Math.abs(pf[0] * ax + pf[1] * az) + s.width / 2 * Math.abs(pr[0] * ax + pr[1] * az) + d.length / 2 * Math.abs(f[0] * ax + f[1] * az) + d.width / 2 * Math.abs(r[0] * ax + r[1] * az);
        best = Math.max(best, Math.abs(dx * ax + dz * az) - reach);
      }
      return best;
    }
    const used = new Set();
    /** A stopped ordinary car with a body, and a clear spot behind or beside it for the race car. */
    const why = {};
    function pick(side) {
      const s = car.spec, no = reason => { why[reason] = (why[reason] ?? 0) + 1; };
      for (const c of traffic.near(car.pos.x, car.pos.z, 55)) {
        if (used.has(c) || c.chase || !["hatch", "sedan", "van"].includes(c.type) || bodies.bound.get(c)?.mode !== "follow") continue;
        // From the side only a stopped car; from behind a moving one too, approached at its speed plus the closing speed.
        if (c.speed > 0.3 && side !== "rear") { no("moving"); continue; }
        const d = dimensions[c.type], f = fwd(c.yaw), r = right(c.yaw);
        // 1.2 m of gap, plus the way a moving car goes while the race car settles on its wheels.
        const back = side === "rear" ? d.length / 2 + s.length / 2 + 1.2 + c.speed * 0.35 : d.width / 2 + s.length / 2 + 1.2;
        // From behind, or from either flank facing it.
        for (const flank of side === "rear" ? [0] : [1, -1]) {
          const [ux, uz] = side === "rear" ? [-f[0], -f[1]] : [r[0] * flank, r[1] * flank];
          const x = c.x + ux * back, z = c.z + uz * back, yaw = side === "rear" ? c.yaw : c.yaw - flank * Math.PI / 2;
          if ([0.6, 1].some(k => blocked(c.x + ux * back * k, c.z + uz * back * k, 1))) { no("blocked"); continue; }
          if (Math.abs(ground(x, z, c.y + 1) - c.y) > 0.4) { no("level"); continue; }
          if (traffic.near(x, z, 6).some(o => o !== c)) { no("taken"); continue; }
          return { c, x, z, yaw };
        }
      }
    }
    const drain = () => traffic.events.splice(0);
    /** Clear standing street furniture and walkers within 14 m of a point, so the traffic car is the only thing hit. */
    function clear(x, z) {
      for (const prop of drive.sim.street.props) {
        if (prop.gone || prop.broken || Math.hypot(prop.x - x, prop.z - z) > 14) continue;
        drive.sim.world.removeRigidBody(prop.body); prop.gone = true;
      }
      for (const ped of drive.sim.street.peds) if (ped.state === "walk" && Math.hypot(ped.x - x, ped.z - z) < 14) ped.state = "gone";
    }
    // The lane traffic's graph: lanes are indices into its typed arrays (?traffic=classic has none and is not checked).
    const graph = traffic.debug.graph, laneLength = lane => graph.lanes.length[lane];
    /** How far a point lies to the side of a car's lane line, while the car is on the lane rather than in a connector
     * or a lane change (mid-change its line is the blend of two lanes, so it is not measured). */
    const offLane = (c, x, z) => {
      if (c.distance > laneLength(c.lane) || c.change) return 0;
      const p = graph.lanePoint(c.lane, c.distance), n = Math.hypot(p.dx, p.dz) || 1;
      return Math.abs((x - p.x) * p.dz - (z - p.z) * p.dx) / n;
    };
    const cases = [];
    for (const speed of speeds) for (const side of sides) for (let attempt = 1; attempt <= 3; attempt++) {
      let spot;
      for (let tries = 0; tries < 60 && !spot; tries++) { spot = pick(side); if (!spot) await wait(0.5); }
      if (!spot) { if (attempt < 3) continue; cases.push({ speed, side, skipped: "no stopped car with a clear spot within 55 m: " + JSON.stringify(why) }); continue; }
      const { c, x, z, yaw } = spot, d = dimensions[c.type];
      used.add(c);
      heat.clear(); points = 0;
      Object.assign(held, { throttle: 0, brake: 0, handbrake: 1 });
      clear((x + c.x) / 2, (z + c.z) / 2);
      drive.place({ x, y: ground(x, z, c.y + 1), z, yaw }, true, ground);
      await wait(0.35);
      drain();
      const start = { x: c.x, z: c.z }, f = fwd(yaw);
      held.handbrake = 0;
      // Until contact the race car is held at the closing speed plus the target's own speed along the approach.
      const hold = () => { const v = car.body.linvel(), u = speed + (side === "rear" ? c.speed : 0); car.body.setLinvel({ x: f[0] * u, y: v.y, z: f[1] * u }, true); };
      hold();
      const steps0 = stepMs.length;
      // `lead` is the target's own speed on the frame before contact; `street` the heat the race car earned from furniture and walkers.
      let deepest = 0, laneOff = 0, before = speed, lead = 0, touched = -1, after, soon, rebound, targetSpeed = 0, mode = "follow", modes = new Set(), t0 = performance.now(), events = [], street = 0;
      while (performance.now() - t0 < (speed < 2 ? 3500 : 2000)) {
        await frame(); watchFalls();
        const g = gap(c), b = bodies.bound.get(c), now = (performance.now() - t0) / 1000;
        // The closing speed is read on the frame before contact; by the contact frame the solver has acted.
        if (touched < 0 && g < 0.05) touched = now;
        if (touched < 0 && !c.seized) { lead = side === "rear" ? c.speed : 0; before = (car.vel.x * f[0] + car.vel.z * f[1]) - lead; }
        // The race car's speed 0.25 s after contact, and its speed toward the target then (negative: bouncing back).
        if (touched >= 0 && soon === undefined && now - touched > 0.05) soon = Math.hypot(car.vel.x, car.vel.z);
        if (touched >= 0 && after === undefined && now - touched > 0.25) { after = Math.hypot(car.vel.x, car.vel.z); rebound = car.vel.x * f[0] + car.vel.z * f[1] - (c.seized ? 0 : lead); }
        // A bump coasts for 0.3 s after contact, then keeps pushing on light throttle for 1.5 s.
        if (touched < 0) hold();
        else held.throttle = speed < 2 && now - touched > 0.3 && now - touched < 1.8 ? 0.35 : 0;
        // Penetration into the kinematic box; once loose the car can tip and its footprint is no longer its box.
        if (!c.seized) deepest = Math.max(deepest, -g);
        // The car's own pose and its body's centre, each measured off the lane line.
        if (!c.seized && b) { const t = b.body.translation(); laneOff = Math.max(laneOff, offLane(c, c.x, c.z), offLane(c, t.x, t.z)); }
        for (const e of drive.events) street += e.type === "pedHit" ? 8 : e.type !== "break" ? 0 : e.kind === "lamp" || e.kind === "signal" ? 2 : e.kind === "fruit" || e.kind === "crate" ? 0 : 1;
        mode = b?.mode ?? "gone"; modes.add(mode);
        if (b && b.mode !== "follow") { const v = b.body.linvel(); targetSpeed = Math.max(targetSpeed, Math.hypot(v.x, v.z)); }
        events.push(...drain());
      }
      Object.assign(held, { throttle: 0, brake: 0, handbrake: 1 });
      const result = {
        speed, side, type: c.type, closing: +before.toFixed(2), targetLead: +lead.toFixed(2), playerSoon: soon === undefined ? null : +soon.toFixed(2), playerAfter: after === undefined ? null : +after.toFixed(2),
        reboundAfter: rebound === undefined ? null : +rebound.toFixed(2), touched: touched >= 0, penetration: +deepest.toFixed(3), modes: [...modes], seized: !!c.seized,
        trafficHeat: points - street, streetHeat: street, steps: stepMs.length - steps0,
        laneDrift: +Math.hypot(c.x - start.x, c.z - start.z).toFixed(2), laneOffset: +laneOff.toFixed(2), events: events.map(e => `${e.type} ${e.closing.toFixed(1)}`),
      };
      if (speed >= 7) {
        // A plastic collision shares the closing speed by mass; the target also keeps the speed it had.
        const mp = car.spec.mass, mt = bodies.bound.get(c)?.body.mass() ?? 0;
        result.targetSpeed = +targetSpeed.toFixed(2); result.momentumSpeed = +(mp * before / (mp + mt) + lead).toFixed(2); result.targetMass = Math.round(mt);
      }
      if (speed > 2 && speed < 7) {
        // Back the race car off so the knocked car is free to drive on, then wait for it to rejoin or give up.
        drive.place({ x: x - f[0] * 25, y: ground(x - f[0] * 25, z - f[1] * 25, c.y + 1), z: z - f[1] * 25, yaw }, true, ground);
        const t1 = performance.now();
        while (performance.now() - t1 < 14000) {
          await frame(); watchFalls();
          const b = bodies.bound.get(c);
          if (!b || b.mode !== "knock") break;
        }
        result.outcome = bodies.bound.get(c)?.mode ?? (c.done ? "retired" : "unbound");
        result.outcomeAfter = +((performance.now() - t1) / 1000).toFixed(1);
        result.seizedAfter = !!c.seized;
        events.push(...drain());
        result.events = events.map(e => `${e.type} ${e.closing.toFixed(1)}`);
      }
      result.stars = heat.stars;
      await wait(0.3);
      // The car drove off before the race car reached it: try another.
      if (!result.touched && result.laneDrift > 1 && attempt < 3) continue;
      cases.push(result);
      break;
    }
    // A responder drives into the parked race car: too close to stop (1 m), then with room to stop (20 m).
    const responders = [], unitWhy = {}, no = reason => { unitWhy[reason] = (unitWhy[reason] ?? 0) + 1; };
    for (const room of rooms) for (let attempt = 1; attempt <= 6; attempt++) {
      heat.clear(); points = 0;
      Object.assign(held, { throttle: 0, brake: 0, handbrake: 1 });
      // Kept by reference: when the race car is parked in its way, its target is moved far off so it does not pull up for that.
      const target = { x: car.pos.x, z: car.pos.z }, unit = traffic.dispatch("viatura", target, 45, 120);
      if (!unit) { no("not dispatched"); await wait(1); continue; }
      const d = dimensions[unit.type], reach = d.length / 2 + car.spec.length / 2 + room;
      // Wait for it to be at speed with the room ahead on a straight lane, wherever it is: the race car is moved to it.
      let spot, t0 = performance.now();
      while (!spot && performance.now() - t0 < 20000 && !unit.done) {
        await frame();
        if (unit.seized || unit.speed < 6) { no("slow"); continue; }
        if (unit.distance > laneLength(unit.lane) || laneLength(unit.lane) - unit.distance < reach + 2) { no("short lane"); continue; }
        const f = fwd(unit.yaw), x = unit.x + f[0] * reach, z = unit.z + f[1] * reach;
        if ([0.5, 1].some(k => blocked(unit.x + f[0] * reach * k, unit.z + f[1] * reach * k, 1)) || Math.abs(ground(x, z, unit.y + 1) - unit.y) > 0.4) { no("blocked"); continue; }
        if (traffic.near(x, z, 6).some(o => o !== unit) || traffic.near((x + unit.x) / 2, (z + unit.z) / 2, reach / 2 + 2).some(o => o !== unit)) { no("taken"); continue; }
        spot = { x, z, yaw: unit.yaw };
      }
      if (!spot) { traffic.retire(unit); continue; }
      target.x = unit.x + 4000; target.z = unit.z + 4000;
      clear(spot.x, spot.z); clear(unit.x, unit.z);
      const speed = unit.speed;
      // The player stands on foot 2 m past the parked race car's nose, as after getting out: the traffic's yield
      // rules only look at a parked car on the player's level.
      const f = fwd(spot.yaw), ahead = car.spec.length / 2 + 2;
      globalThis.__controller.reset({ x: spot.x + f[0] * ahead, z: spot.z + f[1] * ahead, yaw: spot.yaw }, spot);
      drain();
      let closest = Infinity, events = [], t1 = performance.now(), street = 0;
      while (performance.now() - t1 < 5000) {
        await frame(); watchFalls();
        if (!unit.seized) closest = Math.min(closest, gap(unit));
        for (const e of drive.events) street += e.type === "pedHit" ? 8 : e.type !== "break" ? 0 : e.kind === "lamp" || e.kind === "signal" ? 2 : e.kind === "fruit" || e.kind === "crate" ? 0 : 1;
        events.push(...drain().filter(e => e.car === unit));
      }
      responders.push({ room, type: unit.type, speed: +speed.toFixed(2), closest: +closest.toFixed(2), unitSpeedAfter: +unit.speed.toFixed(2), mode: bodies.bound.get(unit)?.mode ?? "unbound",
        trafficHeat: points - street, streetHeat: street, stars: heat.stars, events: events.map(e => `${e.type} ${e.closing.toFixed(1)}`) });
      traffic.retire(unit);
      await wait(0.3);
      break;
    }

    const sorted = stepMs.slice().sort((a, b) => a - b), counts = bodies.counts();
    return {
      cases, responders, unitWhy, lowest, counts,
      stepMs: { steps: sorted.length, median: +sorted[sorted.length >> 1].toFixed(3), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(3), max: +sorted.at(-1).toFixed(3) },
      hookMsPerStep: +(counts.hookMs / counts.steps).toFixed(4), worldBodies: drive.sim.world.bodies.len(),
    };
  }, { speeds, sides, rooms });
  await page.close();
  for (const c of result.cases) {
    const name = `${c.speed} m/s ${c.side}`;
    if (c.skipped) { failures.push(`${name}: skipped, ${c.skipped}`); continue; }
    if (!c.touched) failures.push(`${name}: never reached the car`);
    if (c.speed < 2) {
      if (c.modes.some(m => m !== "follow") || c.seized) failures.push(`${name}: the car came loose (${c.modes.join(", ")})`);
      if (c.trafficHeat || c.stars) failures.push(`${name}: heat ${c.trafficHeat} points from traffic, ${c.stars} stars`);
      if (c.penetration >= 0.15) failures.push(`${name}: penetration ${c.penetration} m`);
      if (c.laneOffset > 0.5) failures.push(`${name}: the car strayed ${c.laneOffset} m off its lane`);
    } else if (c.speed < 7) {
      if (!c.modes.includes("knock")) failures.push(`${name}: not knocked (${c.modes.join(", ")})`);
      if (!["follow", "wreck", "retired"].includes(c.outcome)) failures.push(`${name}: after 14 s still ${c.outcome}`);
    } else {
      if (!c.modes.includes("wreck")) failures.push(`${name}: not wrecked (${c.modes.join(", ")})`);
      if (c.targetSpeed < c.momentumSpeed * 0.6) failures.push(`${name}: the wreck left at ${c.targetSpeed} m/s, momentum gives ${c.momentumSpeed}`);
    }
  }
  for (const room of rooms) {
    const r = result.responders.find(r => r.room === room), name = `responder parked ${room} m ahead`;
    if (!r) { failures.push(`${name}: no unit found with that room ahead: ${JSON.stringify(result.unitWhy)}`); continue; }
    if (r.trafficHeat || r.stars) failures.push(`${name}: heat ${r.trafficHeat} points from traffic, ${r.stars} stars`);
    const loose = r.events.some(e => /^(knock|wreck)/.test(e));
    if (room < 2 && !loose) failures.push(`${name}: it never came loose, so the no-heat rule was not exercised (${r.events.join(", ") || "no events"})`);
    if (room >= 2 && loose) failures.push(`${name}: it ran into the parked race car (${r.events.join(", ")})`);
  }
  if (result.lowest.below > 0.5) failures.push(`a traffic car sank ${result.lowest.below} m below the ground (${JSON.stringify(result.lowest)})`);
  if (errors.length) failures.push(`page errors ${errors.slice(0, 3).join(" | ")}`);
  console.log(JSON.stringify(result, null, 1));
}

try {
  // Another session's edit can hot-reload the page mid-run. Start again rather than fail on it.
  for (let attempt = 1; ; attempt++) {
    try { await run(); break; }
    catch (error) { if (attempt === 3 || !/context was destroyed|navigation/i.test(String(error))) throw error; console.error("page reloaded, starting again"); }
  }
} finally {
  await browser.close();
}
if (failures.length) { console.error("check-collide failed:\n  " + failures.join("\n  ")); process.exit(1); }
console.log("check-collide passed");
