// Headless check of the gym's car inside the city: ground streams in around it and it drives Avenida Atlântica.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createServer } from "vite";

const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
try {
  const { region } = await server.ssrLoadModule("/src/world/regional.ts");
  const { readStreetPlan, roadLevel, walkLevel } = await server.ssrLoadModule("/src/world/street-plan.ts");
  const { circuitCourse, raceStarts } = await server.ssrLoadModule("/src/world/circuits.ts");
  const { structureStrips } = await server.ssrLoadModule("/src/world/road-strips.ts");
  const { mouthSide } = await server.ssrLoadModule("/src/world/ground.ts");
  const { CityDrive } = await server.ssrLoadModule("/src/drive/city.ts");
  const { Course } = await server.ssrLoadModule("/src/drive/course.ts");
  const { Rival } = await server.ssrLoadModule("/src/drive/rival.ts");
  const { cars, heavy } = await server.ssrLoadModule("/src/drive/cars.ts");
  const packed = fs.readFileSync("src/world/data/street-deck.bin");
  const { tiles, scale, cell } = readStreetPlan(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength));
  const ground = { tiles, scale, cell, height: (x, z) => region.terrainHeight(x, z), roadLevel, walkLevel, mouthSide, strips: structureStrips };

  const start = raceStarts.find(s => s.id === "atlantica"), { points, closed } = circuitCourse("atlantica"), course = new Course(points, closed);
  const drive = await CityDrive.create(cars[0], ground, { x: start.x, y: start.y, z: start.z, yaw: start.yaw });
  drive.place({ x: start.x, y: start.y, z: start.z, yaw: start.yaw });
  assert.equal(drive.cellCount, 9, "the nine cells round the start are built at placement");

  // Parked: it sits on its wheels at the road height and does not creep.
  for (let i = 0; i < 120; i++) drive.update(1 / 60);
  const rest = drive.car.pos;
  assert.ok(drive.car.grounded === 4 && Math.abs(rest.y - 0.5 - start.y) < 0.12, `rests on the road: y ${rest.y} over ${start.y}, ${drive.car.grounded} wheels`);
  assert.ok(Math.hypot(rest.x - start.x, rest.z - start.z) < 0.3, "does not creep");

  // Off the street: on the race start's forecourt there is no street mesh, only the city's ground. With the
  // city's height sampler the car stands on it; this is where the game parks the car before a race.
  const terrain = (x, z, from) => region.groundHeight(x, z, from), pad = start.pad;
  drive.place({ x: pad.x, y: terrain(pad.x, pad.z), z: pad.z, yaw: start.yaw }, true, terrain);
  for (let i = 0; i < 180; i++) drive.update(1 / 60, undefined, terrain);
  const parked = drive.car.pos, floor = terrain(pad.x, pad.z);
  assert.ok(drive.car.grounded === 4 && Math.abs(parked.y - 0.5 - floor) < 0.15 && Math.hypot(parked.x - pad.x, parked.z - pad.z) < 0.5,
    `stands on the forecourt: y ${parked.y.toFixed(2)} over ${floor.toFixed(2)}, ${drive.car.grounded} wheels, ${Math.hypot(parked.x - pad.x, parked.z - pad.z).toFixed(2)} m from where it was put`);
  drive.place({ x: start.x, y: start.y, z: start.z, yaw: start.yaw }, true, terrain);

  // Driven down the avenue at up to 200 km/h for 40 s of game time at 60 frames a second.
  const driver = new Rival(drive.car, course, 0.6, 3);
  driver.lineOffset = () => 0;
  drive.car.assist = false;
  let widest = 0, lowest = Infinity, peak = 0, cells = 0, frames = 0, slowFrame = 0;
  for (let i = 0; i < 40 * 60; i++) {
    driver.update(1 / 60, [], 0, true);
    const t = performance.now();
    drive.update(1 / 60, undefined, terrain);
    slowFrame = Math.max(slowFrame, performance.now() - t);
    const here = course.at(driver.station);
    widest = Math.max(widest, Math.abs(course.lateral(drive.car.pos.x, drive.car.pos.z, driver.station)) / here.half);
    lowest = Math.min(lowest, drive.car.pos.y - here.y);
    peak = Math.max(peak, drive.car.speed);
    cells = Math.max(cells, drive.cellCount);
    frames++;
  }
  const travelled = course.at(driver.station).s;
  assert.ok(travelled > 1500, `drove ${travelled} m in 40 s`);
  assert.ok(lowest > 0.2 && widest < 1, `stayed on the road: lowest ${lowest.toFixed(2)} m above it, widest ${(widest * 100).toFixed(0)}% of the half-width`);
  assert.ok(cells <= 25, `ground cells stay bounded: ${cells}`);

  // A wall across the road 60 m ahead, met head-on at speed: the car never gets through it, and it is not left
  // standing either. It turns and slides along the wall. Start on the straightaway so 6 s of slide stays on the avenue.
  drive.place({ x: start.x, y: start.y, z: start.z, yaw: start.yaw }, true, terrain);
  for (let i = 0; i < 3 * 60; i++) { Object.assign(drive.car.input, { throttle: 1, steer: 0, brake: 0, handbrake: 0 }); drive.update(1 / 60, undefined, terrain); }
  const heading = drive.car.forward, wallAt = { x: drive.car.pos.x + heading.x * 60, z: drive.car.pos.z + heading.z * 60 };
  const past = (x, z) => heading.x * (x - wallAt.x) + heading.z * (z - wallAt.z);
  let furthest = -Infinity, slowest = Infinity;
  for (let i = 0; i < 6 * 60; i++) {
    Object.assign(drive.car.input, { throttle: 1, steer: 0, brake: 0, handbrake: 0 });
    drive.update(1 / 60, (x, z) => past(x, z) > 0, terrain);
    furthest = Math.max(furthest, past(drive.car.pos.x, drive.car.pos.z));
    if (i > 200) slowest = Math.min(slowest, drive.car.speed);
  }
  assert.ok(furthest < 2.6, `kept out by the obstacle test: car centre ${furthest.toFixed(1)} m past the line`);
  assert.ok(slowest > 3 && drive.car.up.y > 0.9 && drive.car.pos.y > terrain(drive.car.pos.x, drive.car.pos.z) - 0.3, `keeps moving along the wall: slowest ${slowest.toFixed(1)} m/s, upright ${drive.car.up.y.toFixed(2)}`);

  // Nose against a wall at rest: reverse backs the car away briskly.
  drive.place({ x: start.x, y: start.y, z: start.z, yaw: start.yaw }, true, terrain);
  const nose = drive.car.forward, lineAt = { x: start.x + nose.x * 5, z: start.z + nose.z * 5 };
  const beyond = (x, z) => nose.x * (x - lineAt.x) + nose.z * (z - lineAt.z);
  for (let i = 0; i < 2.5 * 60; i++) { Object.assign(drive.car.input, { throttle: 0, brake: 1, steer: 0, handbrake: 0 }); drive.update(1 / 60, (x, z) => beyond(x, z) > 0, terrain); }
  const backedOff = -beyond(drive.car.pos.x, drive.car.pos.z) - 5;
  assert.ok(backedOff > 8 && drive.car.up.y > 0.9, `reversed ${backedOff.toFixed(1)} m in 2.5 s from rest`);

  // A wall met at a shallow angle turns the car along it rather than stopping it.
  drive.place({ x: start.x, y: start.y, z: start.z, yaw: start.yaw }, true, terrain);
  const h2 = drive.car.forward, side = { x: -h2.z, z: h2.x };
  // Solid ground 3.2 m to the right of the start line, running along the road.
  const beside = (x, z) => (x - start.x) * side.x + (z - start.z) * side.z > 3.2;
  let slideSpeed = 0, slideFor = 0;
  for (let i = 0; i < 5 * 60; i++) {
    Object.assign(drive.car.input, { throttle: 1, brake: 0, steer: 0.35, handbrake: 0 });
    drive.update(1 / 60, beside, terrain);
    if (i > 120) { slideSpeed = Math.max(slideSpeed, drive.car.speed); slideFor = (drive.car.pos.x - start.x) * h2.x + (drive.car.pos.z - start.z) * h2.z; }
  }
  const across = (drive.car.pos.x - start.x) * side.x + (drive.car.pos.z - start.z) * side.z;
  assert.ok(across < 3.4 && slideFor > 40 && slideSpeed > 12, `slides along a wall: ${slideFor.toFixed(0)} m down the road at up to ${(slideSpeed * 3.6).toFixed(0)} km/h, ${across.toFixed(1)} m across`);

  // A flat wall across the car's path should remove motion into it without inventing sideways speed.
  // Vary where the first contact falls within a frame, including backing into the wall.
  const flat = () => 0, origin = { x: 0, y: 0, z: 0, yaw: 0 };
  const starter = heavy(cars.find(c => c.id === "trovao"), 2.5);
  const lot = await CityDrive.create(starter, { tiles: new Map(), scale: 1, cell: 128, height: flat, roadLevel: 0, walkLevel: 0 }, origin);
  const { car } = lot;
  function approach(yaw, speed) {
    lot.place({ ...origin, yaw }, true, flat);
    car.input.steer = car.input.throttle = 0;
    for (let i = 0; i < 60; i++) lot.update(1 / 60, undefined, flat);
    car.body.setLinvel({ x: Math.sin(yaw) * speed, y: 0, z: -Math.cos(yaw) * speed }, true);
  }
  for (const hz of [30, 60, 120]) for (const direction of [-1, 1]) for (const overlap of [0.02, 0.055, 0.085]) {
    approach(0, -direction * 12);
    const wall = car.spec.length / 2 + 12 / hz - overlap;
    lot.update(1 / hz, (x, z, r) => direction * z + r > wall, flat);
    const { x, z } = car.body.linvel(), away = -direction * z;
    assert.ok(Math.abs(car.yaw) < 0.01, `square hit off the gas changed heading to ${car.yaw}`);
    assert.ok(Math.abs(x) < 0.1 && away >= 0 && away <= 1.5,
      `straight hit at ${hz} fps with ${overlap} m overlap produced ${x.toFixed(2)} m/s sideways, ${away.toFixed(2)} m/s away from the wall`);
  }
  // A brief steering input on impact should choose the way out even if the nose leans slightly the other way.
  const departures = [];
  for (const hz of [30, 60, 120]) for (const steer of [-1, 1]) {
    approach(-steer * 0.08, 12);
    const wall = car.spec.length / 2 + 0.035;
    car.input.throttle = 1;
    for (let i = 0; i < 3 * hz; i++) {
      car.input.steer = i === 0 ? steer : 0;
      lot.update(1 / hz, (x, z, r) => -z + r > wall, flat);
    }
    departures.push(car.pos.x * steer);
  }
  assert.ok(Math.min(...departures) > 8 && Math.max(...departures) - Math.min(...departures) < 2,
    `distance along the wall after 3 s steering left or right at 30, 60 and 120 fps: ${departures.join(", ")}`);
  lot.dispose();

  console.log([
    `ok  nine cells at placement, slowest cell built in ${drive.slowestBuild.toFixed(0)} ms`,
    `ok  parked on the road at the Atlântica start`,
    `ok  stands on the forecourt beside it, where there is no street mesh`,
    `ok  drove ${Math.round(travelled)} m in 40 s, peak ${Math.round(peak * 3.6)} km/h, at most ${(widest * 100).toFixed(0)}% of the lane half-width from the centre`,
    `ok  at most ${cells} ground cells held; slowest frame ${slowFrame.toFixed(0)} ms over ${frames} frames`,
    `ok  a wall met head-on at speed keeps the car out and turns it along itself (never slower than ${slowest.toFixed(0)} m/s)`,
    `ok  from rest it reverses ${backedOff.toFixed(0)} m in 2.5 s`,
    `ok  steered into a wall it slides ${slideFor.toFixed(0)} m along it at up to ${(slideSpeed * 3.6).toFixed(0)} km/h`,
    `ok  straight hits forward and in reverse have no sideways kick at 30, 60 and 120 fps`,
    `ok  a steering tap chooses the exit side, ${Math.min(...departures).toFixed(1)}–${Math.max(...departures).toFixed(1)} m along the wall after 3 s`,
  ].join("\n"));
} finally {
  await server.close();
}
