// Drives the gym's real car round the city's race circuits, headless, and reports what the road does to it.
// Usage: node scripts/check-drive-city.mjs [km/h ...]        (default 130 200)
//        RIO_CIRCUITS=atlantica,tuneis picks circuits (default: all); RIO_REPORT=<file.json> saves every event.
//
// The ground is what the game draws, as Rapier meshes: each street tile's road and sidewalk triangles
// (src/drive/tiles.ts, minus the faces the renderer hides on the hood over a tunnel mouth, where mouthSide
// is 1) plus the bridge, tunnel and
// stacked-road strips for the same cell. There are no
// buildings, traffic or props, so this judges only the surface.
//
// Two measures per circuit:
//  1. Surface: a ray down onto that ground every metre of the centre line. Reports holes, steps and kinks.
//  2. Car: a centre-line driver at each target speed. Reports where the wheels leave the road, the suspension
//     runs out or the body strikes, counting only moments when the car is inside its lane. Running wide and
//     places it cannot pass are listed separately.
import fs from "node:fs";
import { createServer } from "vite";

const speeds = process.argv.slice(2).map(Number).filter(Boolean);
if (!speeds.length) speeds.push(130, 200);
const server = await createServer({ configLoader: "runner", server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
try {
  const { region } = await server.ssrLoadModule("/src/world/regional.ts");
  const { readStreetPlan, roadLevel, walkLevel } = await server.ssrLoadModule("/src/world/street-plan.ts");
  const { circuits, circuitCourse, courseThrough } = await server.ssrLoadModule("/src/world/circuits.ts");
  const { structureStrips } = await server.ssrLoadModule("/src/world/road-strips.ts");
  const { mouthSide } = await server.ssrLoadModule("/src/world/ground.ts");
  const { DriveSim } = await server.ssrLoadModule("/src/drive/sim.ts");
  const { Course } = await server.ssrLoadModule("/src/drive/course.ts");
  const { cars } = await server.ssrLoadModule("/src/drive/cars.ts");
  const { tileGround } = await server.ssrLoadModule("/src/drive/tiles.ts");
  const packed = fs.readFileSync("src/world/data/street-deck.bin");
  const { tiles, scale, cell } = readStreetPlan(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength));
  const height = (x, z) => region.terrainHeight(x, z);
  const meshes = new Map();
  /** The ground meshes for one cell, built once: the street tile and the structures over or under it. */
  const ground = key => {
    if (!meshes.has(key)) {
      const list = [], tile = tiles.get(key), strips = structureStrips(key);
      if (tile) { const mesh = tileGround(tile, scale, cell, height, roadLevel, walkLevel, (x, z) => mouthSide(x, z) === 1); if (mesh.indices.length) list.push(mesh); }
      if (strips?.indices.length) list.push({ vertices: new Float32Array(strips.positions), indices: new Uint32Array(strips.indices) });
      meshes.set(key, list);
    }
    return meshes.get(key);
  };

  // RIO_VIA="x,z;x,z;..." drives one sprint through those waypoints instead, e.g. a mission route.
  const via = process.env.RIO_VIA?.split(";").map(p => p.split(",").map(Number));
  const wanted = via ? ["via"] : process.env.RIO_CIRCUITS?.split(",") ?? circuits.map(c => c.id);
  const report = { speeds, circuits: [] };
  for (const id of wanted) {
    const { points, closed } = via ? { points: courseThrough(via), closed: false } : circuitCourse(id), course = new Course(points, closed), n = course.stations.length;
    const build = async () => {
      const sim = await DriveSim.create(course), seen = new Set();
      for (const p of points) for (const [dx, dz] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]]) {
        const key = Math.floor((p.x + dx) / cell) + "_" + Math.floor((p.z + dz) / cell);
        if (seen.has(key)) continue;
        seen.add(key);
        for (const mesh of ground(key)) sim.addGround(mesh.vertices, mesh.indices);
      }
      sim.world.step();
      return sim;
    };

    // 1. The surface under the centre line, every metre.
    const probe = await build(), surface = [], holes = [];
    let previous, before, hole;
    for (let s = 0; s < course.length; s += 1) {
      const p = course.pose(s, 0), y = probe.groundAt(p.x, p.z, p.y + 2.5);
      if (y === undefined) { hole ??= { x: Math.round(p.x), z: Math.round(p.z), s, metres: 0 }; hole.metres++; previous = before = undefined; continue; }
      if (hole) { holes.push(hole); hole = undefined; }
      if (previous !== undefined) {
        const step = y - previous, kink = before !== undefined ? y - 2 * previous + before : 0;
        if (Math.abs(step) > 0.25 || Math.abs(kink) > 0.1) surface.push({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), s, step: +step.toFixed(2), kink: +kink.toFixed(2), off: +(y - p.y).toFixed(2) });
      }
      before = previous; previous = y;
    }
    if (hole) holes.push(hole);
    const holeMetres = holes.reduce((m, h) => m + h.metres, 0);
    console.log(`\n${id}: ${(course.length / 1000).toFixed(2)} km ${closed ? "lap" : "sprint"}. Surface under the centre line: ${holeMetres} m with no ground in ${holes.length} stretches, ${surface.length} metre-marks with a step over 0.25 m or a kink over 0.10 m.`);
    for (const h of holes.slice(0, 8)) console.log(`  no ground for ${h.metres} m from ${h.x}, ${h.z} (${h.s} m in)`);
    for (const e of [...surface].sort((a, b) => Math.max(Math.abs(b.step), Math.abs(b.kink) * 2) - Math.max(Math.abs(a.step), Math.abs(a.kink) * 2)).slice(0, 8)) console.log(`  ${String(e.x).padStart(8)}, ${String(e.z).padStart(8)}  step ${e.step} m, kink ${e.kink} m  (${e.s} m in)`);
    const entry = { id, metres: Math.round(course.length), closed, holes, surface, runs: [] };
    report.circuits.push(entry);

    // 2. The car, at each speed, one pass.
    for (const kmh of speeds) {
      const sim = await build();
      const car = sim.addCar({ ...cars[0], topSpeed: kmh / 3.6 }, course.pose(10, 0), { skill: 0.6 });
      const rival = sim.rivals[0];
      rival.lineOffset = () => 0;
      const events = [], count = { air: 0, bottom: 0, strike: 0, wide: 0, left: 0, stuck: 0 };
      let air, airMetres = 0, lastBottom = -99, lastWide = -99, peak = 0, travelled = 0, last = rival.station, furthest = 0, since = 0;
      const inLane = () => Math.abs(course.lateral(car.pos.x, car.pos.z, rival.station)) <= course.at(rival.station).half - 0.9;
      const note = (type, more = {}) => { count[type]++; events.push({ type, x: +car.pos.x.toFixed(1), z: +car.pos.z.toFixed(1), kmh: Math.round(car.kmh), s: Math.round(course.at(rival.station).s), ...more }); };
      const skip = stations => {
        const next = course.at(rival.station + stations);
        car.reset({ x: next.x, y: next.y, z: next.z, yaw: Math.atan2(next.fx, -next.fz) }, false);
        travelled += stations; rival.station = last = course.index(rival.station + stations);
        furthest = travelled; since = sim.time; air = undefined;
      };
      const limit = course.length / (kmh / 3.6) * 4 + 60, goal = closed ? n : n - 8;
      while (sim.time < limit && travelled < goal) {
        sim.step();
        peak = Math.max(peak, car.speed);
        const moved = rival.station - last;
        travelled += closed && moved < -n / 2 ? moved + n : closed && moved > n / 2 ? moved - n : moved;
        last = rival.station;
        // No progress for eight seconds: a place it cannot pass. Carry on from 80 m further down the road.
        if (travelled > furthest) { furthest = travelled; since = sim.time; }
        else if (sim.time - since > 8) { note("stuck"); skip(10); continue; }
        // The world here is only the road. A car that leaves it drops, so put it back a little further on.
        if (car.pos.y < course.at(rival.station).y - 2.5) { note("left"); skip(6); continue; }
        if (!inLane()) { if (sim.time - lastWide > 2) { lastWide = sim.time; note("wide"); } air = undefined; continue; }
        if (sim.time - lastWide < 1) continue;
        const flying = car.grounded <= 1 && car.speed > 5;
        if (flying && !air) air = { t: sim.time, x: +car.pos.x.toFixed(1), z: +car.pos.z.toFixed(1), kmh: Math.round(car.kmh), s: Math.round(course.at(rival.station).s) };
        if (!flying && air) {
          const seconds = +(sim.time - air.t).toFixed(2);
          if (seconds >= 0.12) { count.air++; airMetres += seconds * car.speed; events.push({ type: "air", x: air.x, z: air.z, kmh: air.kmh, s: air.s, seconds }); }
          air = undefined;
        }
        if (car.wheels.some(w => w.contact && w.compression >= 0.3) && sim.time - lastBottom > 0.5) { lastBottom = sim.time; note("bottom"); }
        for (const e of sim.events) if (e.type === "crash") note("strike", { force: Math.round(e.force) });
      }
      const done = travelled >= goal;
      entry.runs.push({ kmh, finished: done, seconds: Math.round(sim.time), peak: Math.round(peak * 3.6), airMetres: Math.round(airMetres), ...count, events });
      console.log(`  car at ${kmh} km/h: ${done ? "finished" : "DID NOT FINISH"} in ${sim.time.toFixed(0)} s, peak ${Math.round(peak * 3.6)} km/h. In lane: ${count.air} flights (${Math.round(airMetres)} m), ${count.bottom} bottomed, ${count.strike} body strikes. Ran wide ${count.wide}×, left the road ${count.left}×, could not pass ${count.stuck}×.`);
      // The worst places in lane, merged within 30 m.
      const places = [];
      for (const e of events.filter(e => e.type === "air" || e.type === "bottom" || e.type === "strike" || e.type === "stuck")) {
        const place = places.find(p => Math.hypot(p.x - e.x, p.z - e.z) < 30);
        if (place) { place.count++; place.types.add(e.type); place.seconds = Math.max(place.seconds, e.seconds ?? 0); }
        else places.push({ x: e.x, z: e.z, s: e.s, kmh: e.kmh, count: 1, types: new Set([e.type]), seconds: e.seconds ?? 0 });
      }
      for (const p of places.sort((a, b) => b.count - a.count).slice(0, 8)) console.log(`    ${String(p.x).padStart(8)}, ${String(p.z).padStart(8)}  ${String(p.count).padStart(3)}×  ${[...p.types].join("+").padEnd(16)} ${p.seconds ? p.seconds.toFixed(2) + " s air, " : ""}at ${p.kmh} km/h, ${p.s} m in`);
    }
  }
  if (process.env.RIO_REPORT) fs.writeFileSync(process.env.RIO_REPORT, JSON.stringify(report, null, 1));
} finally {
  await server.close();
}
