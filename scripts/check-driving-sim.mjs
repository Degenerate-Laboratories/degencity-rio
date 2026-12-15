// Headless check of the Driving / Racing gym simulation: handling numbers, replay, race rules, street wreckage,
// flat tyres, the passenger shooter and a full race on the gym circuit.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) { if (specifier.startsWith(".")) return next(specifier + ".ts", context); throw error; }
  },
});
const { DriveSim, STEP } = await import("../src/drive/sim.ts");
const { cars } = await import("../src/drive/cars.ts");
const { carTuning } = await import("../src/drive/car.ts");
const { BRAKES, tuneBrakes } = await import("../src/client/car-shop-catalog.ts");
const { Race } = await import("../src/drive/race.ts");
const { gunnerTuning } = await import("../src/drive/gunner.ts");
const { streetTuning } = await import("../src/drive/street.ts");
const { buildTrack, installTrack } = await import("../src/gyms/driving/track.ts");

const report = [];
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nos: 0 };
/** A flat, empty world with one car at the origin facing north. */
async function flat(spec = cars[0], assist = true) {
  const sim = await DriveSim.create();
  sim.addBox({ x: 0, y: -1, z: 0 }, { x: 5000, y: 1, z: 5000 }, 0, true);
  const car = sim.addCar(spec, { x: 0, y: 0, z: 0, yaw: 0 });
  car.assist = assist;
  const run = (seconds, input = {}, each) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) { Object.assign(car.input, idle, input); each?.(i * STEP); sim.step(); }
  };
  return { sim, car, run };
}

// The circuit closes and carries its gates, grid and street life.
const track = buildTrack();
assert.ok(track.course.length > 1500 && track.course.length < 1800, `circuit length ${track.course.length}`);
assert.ok(track.gates.length >= 10 && track.grid.length === 4 && track.props.length > 200 && track.peds.length > 40);
report.push(`circuit ${track.course.length.toFixed(0)} m, ${track.gates.length} gates, ${track.props.length} props, ${track.peds.length} walkers, ${track.movers.length} vehicles`);

// Rest, launch, top speed and nitro for every car in the roster.
for (const spec of cars) {
  const { car, run } = await flat(spec);
  run(1);
  const x = car.pos.x, z = car.pos.z;
  run(3);
  assert.ok(Math.hypot(car.pos.x - x, car.pos.z - z) < 0.01 && car.grounded === 4, `${spec.id} rests`);
  let to100 = 0;
  run(30, { throttle: 1 }, t => { if (!to100 && car.kmh >= 100) to100 = t; });
  const maxTo100 = spec.topSpeed < 45 ? 8.5 : 6.2;
  assert.ok(to100 > 2 && to100 < maxTo100, `${spec.id} 0-100 ${to100}`);
  assert.ok(Math.abs(car.speed - spec.topSpeed) < spec.topSpeed * 0.06, `${spec.id} top speed ${car.speed}`);
  assert.ok(Math.abs(car.pos.x) < 0.5 && car.up.y > 0.99, `${spec.id} runs straight`);
  assert.equal(car.gear, spec.gears?.length ?? 6, spec.id + " reaches top gear");
  assert.ok(car.rpm < spec.redline * .86, spec.id + " cruises below the limiter");
  const top = car.speed;
  run(3, { throttle: 1, nos: 1 });
  assert.ok(car.speed > top + 2, `${spec.id} nitro`);
  report.push(`${spec.name}: 0-100 ${to100.toFixed(2)} s, top ${(top * 3.6).toFixed(0)} km/h, nitro ${(car.speed * 3.6).toFixed(0)} km/h`);
}

// Braking is short and straight.
{
  const { car, run } = await flat();
  run(3.6, { throttle: 1 });
  const from = car.kmh, z = car.pos.z;
  let stopped = 0;
  run(5, { brake: 1 }, t => { if (!stopped && car.vLong < 0.5) stopped = Math.abs(car.pos.z - z); });
  assert.ok(from > 95 && stopped > 10 && stopped < 45 && Math.abs(car.yaw) < 0.02, `braking ${stopped} m from ${from}`);
  report.push(`brake ${from.toFixed(0)}-0 km/h in ${stopped.toFixed(1)} m`);
}

// Garage stages shorten a pedal stop without changing a handbrake turn or reverse.
{
  const base = cars.find(s => s.id === "jaguar");
  const distances = [];
  let stockTurn, stockReverse;
  for (const { id } of BRAKES) {
    const spec = tuneBrakes({ ...base }, id);
    const stop = await flat(spec), turn = await flat(spec), back = await flat(spec);
    for (const { run } of [stop, turn, back]) run(1);
    for (const { car } of [stop, turn]) car.body.setLinvel({ x: 0, y: 0, z: -100 / 3.6 }, true);
    const z = stop.car.pos.z;
    let distance = 0;
    stop.run(4, { brake: 1 }, t => {
      if (t > 0 && !distance && stop.car.vLong < .5) distance = z - stop.car.pos.z;
    });
    assert.ok(distance > 0 && distance < (distances.at(-1) ?? Infinity), `${id} brake distance ${distance} m after ${distances}`);
    distances.push(distance);
    turn.run(.8, { handbrake: 1, steer: 1 });
    back.run(1, { brake: 1 });
    const pose = [turn.car.pos.x, turn.car.pos.z, turn.car.yaw, turn.car.speed, ...turn.car.wheels.map(w => w.skid)];
    stockTurn ??= pose;
    stockReverse ??= back.car.vLong;
    assert.deepEqual(pose, stockTurn, `${id} changed the handbrake turn`);
    assert.equal(back.car.vLong, stockReverse, `${id} changed reverse`);
  }
  report.push(`garage brakes from 100 km/h: ${distances.map(d => d.toFixed(1)).join(", ")} m, handbrake and reverse unchanged`);
}

// Cornering: the player layer holds a tighter line than the raw model, and the car stays on its wheels.
for (const assist of [true, false]) {
  const { car, run } = await flat(cars[0], assist);
  run(20, {}, () => { car.input.throttle = car.kmh < 120 ? 1 : 0; });
  let sum = 0, n = 0, upright = 1;
  run(5, { steer: 1 }, t => { car.input.throttle = car.kmh < 120 ? 1 : 0.15; if (t > 2) { sum += car.yawRate * car.speed / 9.81; n++; } upright = Math.min(upright, car.up.y); });
  const g = sum / n;
  assert.ok(g > (assist ? 1.3 : 0.9) && g < 2.6 && upright > 0.95 && car.grounded === 4, `corner ${g} g`);
  report.push(`${assist ? "player" : "rival"} cornering at 120 km/h: ${g.toFixed(2)} g`);
}

// A handbrake turn rotates the car and it gathers itself up afterwards.
{
  const { car, run } = await flat();
  run(4, { throttle: 1 });
  run(1.2, { steer: 1, handbrake: 1 });
  const turned = car.yaw;
  run(2.5, { throttle: 0.6 });
  assert.ok(turned > 0.6 && Math.abs(car.beta) < 0.1 && car.up.y > 0.95, `handbrake turn ${turned}`);
  report.push(`handbrake turn ${turned.toFixed(2)} rad in 1.2 s, recovered`);
}

// The same inputs replay to the same place.
{
  const drive = async () => {
    const { car, run } = await flat();
    run(3, { throttle: 1 }); run(1.5, { throttle: 1, steer: 0.6 }); run(1, { handbrake: 1, steer: -1 }); run(2, { throttle: 0.8, steer: -0.3 }); run(1.5, { brake: 1 });
    return [car.pos.x, car.pos.y, car.pos.z, car.yaw];
  };
  assert.deepEqual(await drive(), await drive(), "replay diverged");
  report.push("input trace replays exactly");
}

// A flat pulls toward its own side, costs speed and holds air again after the set time.
{
  const one = await flat(), two = await flat();
  for (const t of [one, two]) t.run(3, { throttle: 1 });
  two.car.puncture(0);
  for (const t of [one, two]) t.run(4, { throttle: 1 });
  assert.ok(two.car.pos.x < -5 && two.car.speed < one.car.speed - 5, `flat pulls ${two.car.pos.x} m and slows to ${two.car.speed} from ${one.car.speed}`);
  report.push(`front-left flat: ${(-two.car.pos.x).toFixed(0)} m pull in 4 s, ${((one.car.speed - two.car.speed) * 3.6).toFixed(0)} km/h slower`);
  two.run(carTuning.flatSeconds);
  assert.equal(two.car.flats, 0, "flat recovers");
}

// Street furniture: solid to a slow car, knocked loose by a fast one without stopping it.
{
  const slow = await flat();
  slow.sim.street.addProp({ kind: "kiosk", x: 0, y: 0, z: -40, yaw: 0 });
  slow.run(6, {}, () => { slow.car.input.throttle = slow.car.speed < 9 ? 0.6 : 0; });
  assert.ok(!slow.sim.street.props[0].broken && slow.car.pos.z > -38, "a slow car is stopped by the kiosk");
  const fast = await flat();
  fast.sim.street.addProp({ kind: "lamp", x: 0, y: 0, z: -70, yaw: 0 });
  let before = 0, broke;
  fast.run(5, { throttle: 1 }, () => { broke ??= fast.sim.events.find(e => e.type === "break"); if (!broke) before = fast.car.speed; });
  const lamp = fast.sim.street.props[0], moved = lamp.body.translation();
  assert.ok(broke && lamp.broken && Math.hypot(moved.x, moved.z + 70) > 5, "a fast car folds the lamp");
  assert.ok(broke.speed > 20 && fast.car.speed > before * 0.9, "the car keeps its speed");
  report.push(`lamp folded at ${(broke.speed * 3.6).toFixed(0)} km/h and thrown ${Math.hypot(moved.x, moved.z + 70).toFixed(0)} m`);
}

// A walker goes down as a ragdoll, comes to rest and stops costing physics. A hit motorcycle throws its rider.
{
  const { sim, car, run } = await flat();
  sim.street.addPed({ ax: 0, az: -60, bx: 0.01, bz: -60, y: 0, speed: 1, look: 1 });
  const bodies = sim.world.bodies.len();
  let hit;
  run(4, { throttle: 1 }, () => { hit ??= sim.events.find(e => e.type === "pedHit"); });
  const ped = sim.street.peds[0];
  assert.ok(hit && hit.speed > 15, "the walker is hit");
  run(8, { brake: 1 });
  assert.equal(ped.state, "down");
  assert.equal(sim.world.bodies.len(), bodies, "ragdoll bodies are retired");
  assert.ok(ped.pose.length === 8 && ped.pose.every(p => p.p.y > -0.2 && p.p.y < 1.2), "the body rests on the ground");
  report.push(`walker hit at ${(hit.speed * 3.6).toFixed(0)} km/h, settled ${Math.hypot(ped.pose[0].p.x, ped.pose[0].p.z + 60).toFixed(0)} m away`);
}
{
  const course = buildTrack().course, sim = await DriveSim.create(course);
  installTrack(sim, track, false);
  sim.street.addMover({ kind: "bike", s: 85, lane: 0, speed: 6, reverse: false, look: 0 });
  sim.street.addMover({ kind: "car", s: 125, lane: 0, speed: 6, reverse: false, look: 0 });
  const car = sim.addCar(cars[0], course.pose(40, 0));
  const seen = [];
  for (let i = 0; i < 9 / STEP; i++) { car.input.throttle = car.speed < 32 ? 1 : 0.2; sim.step(); seen.push(...sim.events.filter(e => e.type === "wreck" || e.type === "pedHit")); }
  assert.deepEqual(seen.map(e => e.type + (e.kind ?? "")), ["pedHit", "wreckbike", "wreckcar"], "bike then car are wrecked");
  assert.ok(sim.street.movers.every(m => m.state === "wreck" && m.body.isDynamic()));
  assert.ok(sim.street.peds[0].state !== "ride", "the rider leaves the seat");
  report.push("motorcycle and traffic car turn physical when hit");
}

// The passenger: one press, they pick the rival, lean out and shoot a tyre. A wall in the way saves the tyre.
{
  const duel = async wall => {
    const sim = await DriveSim.create();
    sim.addBox({ x: 0, y: -1, z: 0 }, { x: 500, y: 1, z: 500 }, 0, true);
    const mine = sim.addCar(cars[0], { x: 0, y: 0, z: 0, yaw: 0 }), theirs = sim.addCar(cars[1], { x: 7, y: 0, z: -3, yaw: 0 });
    if (wall) sim.addBox({ x: 3.5, y: 1.5, z: 0 }, { x: 0.2, y: 1.5, z: 20 });
    const seen = {};
    for (let attempt = 0; attempt < 12 && !theirs.flats; attempt++) {
      sim.gunners[0].trigger();
      for (let i = 0; i < 3 / STEP; i++) { sim.step(); for (const e of sim.events) seen[e.type] = (seen[e.type] ?? 0) + 1; }
    }
    return { mine, theirs, seen, gunner: sim.gunners[0] };
  };
  const open = await duel(false), blocked = await duel(true);
  assert.ok(open.theirs.flats === 1 && open.seen.lean >= 1 && open.seen.shot >= 1 && open.seen.tyre === 1, `open shot ${JSON.stringify(open.seen)}`);
  assert.ok(blocked.theirs.flats === 0 && blocked.seen.shot >= gunnerTuning.magazine && blocked.seen.reload >= 1, `blocked shot ${JSON.stringify(blocked.seen)}`);
  const alone = await flat();
  alone.sim.gunners[0].trigger();
  alone.sim.step();
  assert.ok(alone.sim.events.some(e => e.type === "noTarget"), "nobody to shoot");
  report.push(`passenger popped a tyre at 7 m in ${open.seen.shot} shots; a wall blocked ${blocked.seen.shot}`);
}

// Race rules on three gates: order, a skipped gate, a reverse crossing, the reset pose and the finish.
{
  const gates = [0, -100, -200].map(z => ({ x: 0, y: 0, z, fx: 0, fz: -1, half: 6 }));
  const car = { pos: { x: 0, y: 0, z: 10 }, vel: { x: 0, y: 0, z: 0 }, speed: 0, frozen: false };
  const race = new Race(gates, "sprint");
  race.add(car, "P", true);
  race.start();
  assert.ok(car.frozen, "held on the grid");
  const seen = [], tick = (z, x = 0) => { car.pos = { x, y: 0, z }; race.step(0.1); seen.push(...race.events.map(e => e.type)); };
  for (let i = 0; i < 31; i++) tick(10);
  assert.ok(race.state === "running" && !car.frozen && seen.filter(e => e === "count").length === 2 && seen.includes("go"));
  tick(-1); assert.equal(race.entrants[0].next, 1, "first gate");
  tick(-99); tick(-250, 40); tick(-250); assert.equal(race.entrants[0].next, 1, "driving round a gate does not count");
  assert.deepEqual(race.resetPose(race.entrants[0]), { x: 0, y: 0, z: 0, yaw: 0 }, "reset to the last gate crossed");
  tick(-99); tick(-101); tick(-99); assert.equal(race.entrants[0].next, 2, "a reverse crossing changes nothing");
  tick(-199); tick(-201);
  assert.ok(race.state === "finished" && race.entrants[0].finish > 0.5 && seen.includes("finish"));
  report.push("race rules: countdown, ordered gates, skipped and reverse crossings, reset pose, finish");
}

// A full dirty race on the circuit with street life: every system together, to the flag.
{
  const sim = await DriveSim.create(track.course);
  installTrack(sim, track);
  const race = sim.race = new Race(track.gates, "circuit", 2);
  track.grid.forEach((pose, i) => race.add(sim.addCar(cars[i], pose, { skill: 0.72 + i * 0.07 }), "R" + i, i === 3));
  race.start();
  const counts = {}, start = performance.now();
  let loose = 0;
  while (race.state !== "finished" && sim.time < 300) {
    sim.step();
    for (const e of sim.events) counts[e.type] = (counts[e.type] ?? 0) + 1;
    if (Math.round(sim.time / STEP) % 600 === 0) loose = Math.max(loose, sim.street.props.filter(p => p.broken && !p.gone).length);
  }
  const cost = (performance.now() - start) / (sim.time / STEP);
  assert.equal(race.state, "finished", `race still ${race.state} after ${sim.time.toFixed(0)} s`);
  assert.ok(counts.lap >= 2 && counts.gate > 40 && counts.finish >= 1, JSON.stringify(counts));
  assert.ok(loose <= streetTuning.looseCap && sim.cars.every(c => Number.isFinite(c.pos.x + c.pos.y + c.pos.z) && c.pos.y > -5));
  assert.ok(cost < STEP * 1000 / 2, `sim costs ${cost} ms a step`);
  report.push(`2-lap dirty race finished in ${race.clock.toFixed(0)} s: ${counts.break ?? 0} props, ${counts.pedHit ?? 0} people, ${counts.wreck ?? 0} wrecks, ${counts.tyre ?? 0} tyres, ${cost.toFixed(2)} ms a step`);
}

console.log(report.map(line => "ok  " + line).join("\n"));
