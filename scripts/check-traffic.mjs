// Watches ambient traffic in the running game (dev server, default http://127.0.0.1:5173, or the base URL argument) with the player standing on foot, and fails when
// it jams, drives through itself, pushes the parked race car or costs too much. Usage:
// node scripts/check-traffic.mjs [lapa|copa ...] [--classic]
// Lapa is watched for 180 s and Copacabana for 120 s. Every 10 s it records the live cars, the moving ones (over
// 0.4 m/s) and the stopped ones waiting at a red light or queued behind one: after 30 s at least 20 must be one or
// the other. At 10 Hz it counts overlapping pairs: 2D oriented boxes from the car dimensions, less than 2.5 m apart in
// height, among cars that are neither seized nor done. It also reports the longest stop of any car, the watchdog's
// retirements, how many cars appeared within sight of the camera, and the cost of traffic.update.
// On the lane traffic (not ?traffic=classic) it also checks, every frame:
// - red-line entries: an ordinary car (not a responder) whose front crosses a stop line, at a junction or a mid-block
//   crossing, more than 0.5 s into its red. None allowed.
// - conflict-zone overlaps: two cars of one intersection each inside its stretch of a crossing conflict pair from
//   lanes.bin at the same moment (merges reported, not gated). None allowed.
// - stops inside an intersection: a car standing in a connector through an intersection for more than 5 s. A car
//   held there by the player, their car or a walker (stepped or rolled into its path after it entered) is reported
//   apart and not gated: it waits rather than push.
// - stops at a green: an ordinary car standing on a lane whose light is green for more than 30 s, unless the head of
//   its queue waits at a red light further on, or for the player or a walker.
// - the parked race car: under 0.2 m of movement on frames when it moves faster than 0.15 m/s with a moving traffic
//   car within 0.3 m of its box. At Lapa it stands on a slope and rolls about 0.05 m/s by itself; that drift is
//   reported apart.
// Each second it samples Avenida Atlântica at Copacabana: the share of samples, among those with two or more cars
// running one way on its multi-lane links, in which they use two or more lanes. Add --classic to watch the older
// traffic instead.
import { chromium } from "@playwright/test";

const runs = { lapa: { query: "freeroam", seconds: 180 }, copa: { query: "at=copa", seconds: 120 } };
const base = process.argv.slice(2).find(a => /^https?:/.test(a)) ?? "http://127.0.0.1:5173";
const picked = process.argv.slice(2).filter(a => a in runs);
const classic = process.argv.includes("--classic");
const limits = { moving: 20, after: 30, overlapsPerMinute: 100, p95: 1.2, redEntries: 0, zoneOverlaps: 0, boxStop: 5, greenStop: 30, raceCar: .2, sideBySide: { copa: .5 }, sideSamples: 10 };
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [];
const debug0 = s => classic ? "" : ` (${s.lights} at lights)`;

async function watch(name, { query, seconds }) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  await page.goto(`${base}/?${[query, classic ? "traffic=classic" : ""].filter(Boolean).join("&")}`);
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
  await page.click("#play");
  await page.waitForFunction(() => globalThis.__traffic && globalThis.__controller, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const result = await page.evaluate(async secs => {
    // The fleet table is plain data, so a second copy of the module is harmless.
    const { dimensions } = await import("/src/world/traffic-fleet.ts");
    const traffic = globalThis.__traffic, controller = globalThis.__controller;
    const cost = [], update = traffic.update, debug = traffic.debug;
    // Stop lines crossed this frame: by every ordinary car whose front passed one on the lane it stayed on.
    let fronts = new Map(), crossings = 0, onRed = 0, onAmber = 0;
    const redEntries = [];
    function crossed() {
      const p = controller.state, now = new Map();
      for (const c of traffic.near(p.x, p.z, 400)) {
        if (c.chase) continue;
        const front = c.distance + dimensions[c.type].length / 2, before = fronts.get(c);
        now.set(c, { lane: c.lane, front });
        if (!before || before.lane !== c.lane) continue;
        for (const line of debug.lines(c.lane)) {
          if (before.front > line.at || front <= line.at) continue;
          crossings++;
          if (line.light.state === 1) onAmber++;
          if (line.light.state !== 2) continue;
          onRed++;
          if (line.light.since > .5) {
            const g = debug.graph, link = g.lanes.link[c.lane], end = line.at >= g.lanes.length[c.lane] - .01;
            redEntries.push({ id: c.id, type: c.type, intoRed: +line.light.since.toFixed(2), speed: +c.speed.toFixed(1), at: [Math.round(c.x), Math.round(c.z)],
              where: end ? `intersection ${g.links.to[link]}` : "mid-block crossing", road: debug.road(c.lane)?.name || debug.road(c.lane)?.id });
          }
        }
      }
      fronts = now;
    }
    // Crossing and merging conflict zones by connector pair, from lanes.bin: the stretch of each connector.
    const zones = new Map();
    let zoneOverlaps = 0, mergeOverlaps = 0, boxWorst = { seconds: 0 }, boxPeople = { seconds: 0 }, greenWorst = { seconds: 0 };
    const zonePairs = new Map(), boxFor = new Map(), boxCause = new Map(), greenFor = new Map();
    if (debug?.graph) {
      const g = debug.graph, X = g.conflicts, n = g.connectors.from.length;
      for (let k = 0; k < X.a.length; k++) {
        const q = [0, 1, 2, 3].map(j => X.s[k * 4 + j] / 10);
        zones.set(X.a[k] * n + X.b[k], { a: [q[0], q[1]], b: [q[2], q[3]], merge: X.kind[k] === 1 });
      }
    }
    /** Zones occupied at once, cars standing in a box, and cars standing at a green, this frame. */
    function inspect(dt) {
      const g = debug.graph, C = g.connectors, L = g.lanes, n = C.from.length, p = controller.state, cars = traffic.near(p.x, p.z, 400);
      const byId = new Map(cars.map(c => [c.id, c])), at = new Map();
      // The car at the head of a car's queue, following leaders through cars and conflict zones, and the way there.
      const headOf = c => {
        let head = c, steps = 0; const chain = [];
        while ((head.why === "car" || head.why === "zone") && byId.has(head.leader) && steps++ < 40) { chain.push(`${head.id} ${head.why} gap ${head.gap?.toFixed(1)} ${head.lane}@${head.distance.toFixed(1)} i${head.turn >= 0 ? C.inter[head.turn] : -1} [${head.commits}] v${head.speed.toFixed(2)} yaw ${(head.yaw * 57.3).toFixed(0)} at ${head.x.toFixed(1)},${head.z.toFixed(1)}`); head = byId.get(head.leader); }
        chain.push(`${head.id} ${head.why} ${head.lane}@${head.distance.toFixed(1)} i${head.turn >= 0 ? C.inter[head.turn] : -1} [${head.commits}] v${head.speed.toFixed(1)}${byId.has(head.leader) || head.leader < 0 ? "" : ` (leader ${head.leader} not driving)`}`);
        return { why: head.why, chain };
      };
      const people = why => why === "player" || why === "walker";
      for (const c of cars) {
        const half = dimensions[c.type].length / 2, past = c.distance - L.length[c.lane], head = headOf(c);
        // Its front over the stop line of an intersection, or in the connector.
        if (c.turn >= 0 && C.inter[c.turn] >= 0 && past + half > 0) {
          const list = at.get(C.inter[c.turn]) ?? []; list.push({ c, conn: c.turn, p: past, half }); at.set(C.inter[c.turn], list);
          if (past > 0 && c.speed < .4) {
            const s = (boxFor.get(c) ?? 0) + dt; boxFor.set(c, s);
            // What held it is taken 2 s into the stop; by its end the car is moving off.
            if (s < 2 || !boxCause.has(c)) boxCause.set(c, { why: c.why, head: head.why, chain: head.chain.slice(0, 6) });
            const note = { seconds: +s.toFixed(1), id: c.id, type: c.type, ...boxCause.get(c), inter: C.inter[c.turn], at: [Math.round(c.x), Math.round(c.z)] };
            if (people(note.head)) { if (s > boxPeople.seconds) boxPeople = note; } else if (s > boxWorst.seconds) boxWorst = note;
          } else { boxFor.delete(c); boxCause.delete(c); }
        } else { boxFor.delete(c); boxCause.delete(c); }
        // Standing on a lane whose light shows green, with the head of its queue held neither by a red further on nor
        // by the player or a walker.
        const end = debug.lines(c.lane).find(l => l.at >= L.length[c.lane] - .01);
        if (!c.chase && c.speed < .4 && end?.light.state === 0 && head.why !== "signal" && !people(head.why)) {
          const s = (greenFor.get(c) ?? 0) + dt; greenFor.set(c, s);
          if (s > greenWorst.seconds) greenWorst = { seconds: +s.toFixed(1), id: c.id, type: c.type, why: c.why, head: head.why, at: [Math.round(c.x), Math.round(c.z)], road: debug.road(c.lane)?.name };
        } else greenFor.delete(c);
      }
      for (const list of at.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], z = zones.get(a.conn * n + b.conn);
        if (!z) continue;
        const inA = a.p + a.half > z.a[0] && a.p - a.half < z.a[1], inB = b.p + b.half > z.b[0] && b.p - b.half < z.b[1];
        if (!inA || !inB) continue;
        if (z.merge) { mergeOverlaps++; continue; }
        zoneOverlaps++;
        const key = Math.min(a.c.id, b.c.id) + "-" + Math.max(a.c.id, b.c.id), pair = zonePairs.get(key) ?? { frames: 0, inter: C.inter[a.conn], conns: [a.conn, b.conn], at: [Math.round(a.c.x), Math.round(a.c.z)], gap: Infinity };
        pair.frames++; pair.gap = +Math.min(pair.gap, Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z) - a.half - b.half).toFixed(2); zonePairs.set(key, pair);
      }
    }
    // The parked race car: how far it went on frames when a traffic car touched it (within 0.3 m of its box), and in
    // all. At Lapa it stands on a slope and rolls a few centimetres a second whatever the traffic does.
    const car0 = [controller.state.carX, controller.state.carZ], spec = globalThis.__raceCar?.car.spec ?? { length: 3.94, width: 1.68 };
    let carMoved = 0, carDrift = 0, carLast = car0.slice();
    function touching() {
      const p = controller.state, h = p.carHeading ?? 0, r = { c: { x: p.carX, z: p.carZ }, fx: Math.sin(h), fz: -Math.cos(h), rx: Math.cos(h), rz: Math.sin(h), hl: spec.length / 2 + .3, hw: spec.width / 2 + .3 };
      return traffic.near(p.carX, p.carZ, 12).some(c => c.speed > .1 && overlap(r, box(c)) > 0);
    }
    function raceCar(dt) {
      const p = controller.state;
      if (car0[0] === undefined) return;
      // Faster than its own roll on a slope (0.05 m/s at Lapa) while a moving traffic car touches it.
      const step = Math.hypot(p.carX - carLast[0], p.carZ - carLast[1]);
      if (step > .15 * dt && touching()) carMoved += step;
      carDrift = Math.max(carDrift, Math.hypot(p.carX - car0[0], p.carZ - car0[1]));
      carLast = [p.carX, p.carZ];
    }
    // Until main.ts passes the camera as the fourth argument, hand it over here so the sight tests use it.
    traffic.update = (dt, view, walkers, eye = globalThis.__camera) => {
      const t = performance.now(); update(dt, view, walkers, eye); cost.push(performance.now() - t);
      if (debug?.graph) { crossed(); inspect(Math.min(.12, dt)); }
      raceCar(Math.min(.12, dt));
    };
    // Cars side by side on Avenida Atlântica: per direction of travel, how many of its lanes are in use.
    const side = { samples: 0, applicable: 0, twoLanes: 0, cars: 0 };
    function sample(cars) {
      const g = debug.graph, groups = [[], []];
      let axis;
      for (const c of cars) {
        if (c.chase || c.distance > g.lanes.length[c.lane] || debug.road(c.lane)?.name !== "Avenida Atlântica" || g.links.lanes[g.lanes.link[c.lane]] < 2) continue;
        const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw);
        axis ??= [fx, fz];
        groups[fx * axis[0] + fz * axis[1] > 0 ? 0 : 1].push(g.lanes.index[c.lane]);
      }
      side.samples++; side.cars += groups[0].length + groups[1].length;
      if (!groups.some(g => g.length >= 2)) return;
      side.applicable++;
      if (groups.some(g => new Set(g).size >= 2)) side.twoLanes++;
    }
    let tick = 0;
    const box = c => { const d = dimensions[c.type], fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw); return { c, fx, fz, rx: -fz, rz: fx, hl: d.length / 2, hw: d.width / 2 }; };
    // Separating axes on two oriented boxes: the penetration depth, or 0 when apart.
    function overlap(a, b) {
      let depth = Infinity;
      for (const [ax, az] of [[a.fx, a.fz], [a.rx, a.rz], [b.fx, b.fz], [b.rx, b.rz]]) {
        const d = Math.abs((b.c.x - a.c.x) * ax + (b.c.z - a.c.z) * az);
        const ra = a.hl * Math.abs(a.fx * ax + a.fz * az) + a.hw * Math.abs(a.rx * ax + a.rz * az);
        const rb = b.hl * Math.abs(b.fx * ax + b.fz * az) + b.hw * Math.abs(b.rx * ax + b.rz * az);
        const p = ra + rb - d; if (p <= 0) return 0; depth = Math.min(depth, p);
      }
      return depth;
    }
    const series = [], stoppedSince = new Map(), pairs = new Map(), seen = new Set();
    let overlaps = 0, deepest = 0, longest = { seconds: 0 }, nextMark = 0, appeared = 0, appearedInSight = 0;
    const start = performance.now(), retiredAtStart = traffic.group.userData.retired ?? 0;
    const note = (c, since, now, ongoing) => {
      const s = (now - since) / 1000, p = controller.state;
      if (s > longest.seconds) longest = { seconds: +s.toFixed(1), id: c.id, type: c.type, at: [Math.round(c.x), Math.round(c.z)], ongoing, fromPlayer: Math.round(Math.hypot(c.x - p.x, c.z - p.z)) };
    };
    while (performance.now() - start < secs * 1000) {
      await new Promise(r => setTimeout(r, 100));
      const now = performance.now(), p = controller.state, cars = traffic.near(p.x, p.z, 400), boxes = cars.map(box);
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (Math.abs(a.c.y - b.c.y) >= 2.5 || (a.c.x - b.c.x) ** 2 + (a.c.z - b.c.z) ** 2 > 900) continue;
        const depth = overlap(a, b); if (!depth) continue;
        overlaps++; deepest = Math.max(deepest, depth);
        const key = Math.min(a.c.id, b.c.id) + "-" + Math.max(a.c.id, b.c.id);
        const pair = pairs.get(key) ?? { n: 0, depth: 0, types: [a.c.type, b.c.type], at: [Math.round(a.c.x), Math.round(a.c.z)] };
        pair.n++; pair.depth = +Math.max(pair.depth, depth).toFixed(2); pairs.set(key, pair);
      }
      // A car new since the last sample appeared there: in sight when within 90 m of the camera and inside its view.
      const camera = globalThis.__camera, e = camera.matrixWorld.elements, look = Math.hypot(e[8], e[10]) || 1;
      for (const c of cars) {
        if (series.length && !seen.has(c)) {
          const dx = c.x - camera.position.x, dz = c.z - camera.position.z, d = Math.hypot(dx, dz);
          appeared++; if (d < 90 && -(dx * e[8] + dz * e[10]) / look > .5 * d) appearedInSight++;
        }
        seen.add(c);
        if (c.speed < .4) { if (!stoppedSince.has(c)) stoppedSince.set(c, now); }
        else if (stoppedSince.has(c)) { note(c, stoppedSince.get(c), now, false); stoppedSince.delete(c); }
      }
      for (const c of stoppedSince.keys()) if (!cars.includes(c)) { note(c, stoppedSince.get(c), now, false); stoppedSince.delete(c); }
      if (now - start >= nextMark) {
        // On the lane traffic, also the stopped cars waiting at a light or queued behind one (not a jam; not counted as moving).
        series.push({ t: Math.round((now - start) / 1000), cars: cars.length, moving: cars.filter(c => c.speed > .4).length, lights: cars.filter(c => c.speed <= .4 && c.excused).length });
        nextMark += 10000;
      }
      if (debug?.graph && tick++ % 10 === 0) sample(cars);
    }
    const end = performance.now();
    for (const [c, since] of stoppedSince) note(c, since, end, true);
    cost.sort((a, b) => a - b);
    const minutes = (end - start) / 60000;
    return {
      series, overlapsPerMinute: Math.round(overlaps / minutes), overlapSamples: overlaps, deepest: +deepest.toFixed(2), overlapPairs: pairs.size,
      worstPairs: [...pairs.values()].sort((a, b) => b.n - a.n).slice(0, 5), longestStop: longest, uniqueCars: seen.size,
      retired: (traffic.group.userData.retired ?? 0) - retiredAtStart, appeared, appearedInSight,
      raceCarMoved: car0[0] === undefined ? null : +carMoved.toFixed(3), raceCarDrift: car0[0] === undefined ? null : +carDrift.toFixed(2),
      lanes: debug?.graph ? {
        stopLinesCrossed: crossings, onAmber, onRed, redEntries: redEntries.length, firstRedEntries: redEntries.slice(0, 6),
        zoneOverlaps, zonePairs: zonePairs.size, worstZonePairs: [...zonePairs.values()].sort((a, b) => b.frames - a.frames).slice(0, 5), mergeOverlaps,
        longestBoxStop: boxWorst, longestBoxStopForPeople: boxPeople, longestGreenStop: greenWorst,
        atlantica: { ...side, twoLaneShare: side.applicable ? +(side.twoLanes / side.applicable).toFixed(2) : null, meanCars: +(side.cars / Math.max(1, side.samples)).toFixed(1) },
      } : "classic",
      updateMs: { frames: cost.length, median: +cost[cost.length >> 1].toFixed(3), p95: +cost[Math.floor(cost.length * .95)].toFixed(3), max: +cost.at(-1).toFixed(3) },
    };
  }, seconds);
  await page.close();
  // On the lane traffic a car waiting at a red light counts as fine; the classic traffic has no lights.
  const low = result.series.filter(s => s.t > limits.after && s.moving + (s.lights ?? 0) < limits.moving);
  if (low.length) failures.push(`${name}: cars moving or waiting at a red below ${limits.moving} at ${low.map(s => `${s.t} s (${s.moving}+${s.lights ?? 0}/${s.cars})`).join(", ")}`);
  if (result.raceCarMoved !== null && result.raceCarMoved >= limits.raceCar) failures.push(`${name}: traffic moved the parked race car ${result.raceCarMoved} m while touching it (limit ${limits.raceCar})`);
  if (result.overlapsPerMinute > limits.overlapsPerMinute) failures.push(`${name}: ${result.overlapsPerMinute} overlapping pair-samples per 60 s (limit ${limits.overlapsPerMinute})`);
  if (result.updateMs.p95 > limits.p95) failures.push(`${name}: traffic.update p95 ${result.updateMs.p95} ms (limit ${limits.p95})`);
  const lanes = result.lanes;
  if (lanes !== "classic") {
    if (lanes.redEntries > limits.redEntries) failures.push(`${name}: ${lanes.redEntries} red-line entries by ordinary cars (limit ${limits.redEntries})`);
    if (lanes.zoneOverlaps > limits.zoneOverlaps) failures.push(`${name}: ${lanes.zoneOverlaps} frames with two cars in crossing conflict zones of one intersection (${lanes.zonePairs} pairs; limit ${limits.zoneOverlaps})`);
    if (lanes.longestBoxStop.seconds > limits.boxStop) failures.push(`${name}: a car stood ${lanes.longestBoxStop.seconds} s inside an intersection (limit ${limits.boxStop}): ${JSON.stringify(lanes.longestBoxStop)}`);
    if (lanes.longestGreenStop.seconds > limits.greenStop) failures.push(`${name}: a car stood ${lanes.longestGreenStop.seconds} s at a green light (limit ${limits.greenStop}): ${JSON.stringify(lanes.longestGreenStop)}`);
    const share = limits.sideBySide[name], a = lanes.atlantica;
    if (share !== undefined && (a.applicable < limits.sideSamples || a.twoLaneShare <= share))
      failures.push(`${name}: Avenida Atlântica used two or more lanes in ${a.twoLanes} of ${a.applicable} samples with two or more cars one way (need ${limits.sideSamples} samples and a share over ${share})`);
  }
  if (errors.length) failures.push(`${name}: page errors ${errors.slice(0, 3).join(" | ")}`);
  console.log(JSON.stringify({ place: name, seconds, ...result, series: result.series.map(s => `${s.t}s ${s.moving}/${s.cars}${debug0(s)}`).join(", ") }, null, 1));
}

try {
  // Another session's edit can hot-reload the page mid-run. Start that place again rather than fail on it.
  for (const name of picked.length ? picked : Object.keys(runs)) {
    for (let attempt = 1; ; attempt++) {
      try { await watch(name, runs[name]); break; }
      catch (error) { if (attempt === 3 || !/context was destroyed|navigation/i.test(String(error))) throw error; console.error(`${name}: page reloaded, starting again`); }
    }
  }
} finally {
  await browser.close();
}
if (failures.length) { console.error("check-traffic failed:\n  " + failures.join("\n  ")); process.exit(1); }
console.log("check-traffic passed");
