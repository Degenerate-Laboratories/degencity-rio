// Headless check of the Combat / Movement gym simulation: movement fixtures, shot results, death settle and retry.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) { if (specifier.startsWith(".")) return next(specifier + ".ts", context); throw error; }
  },
});
const { CombatSim, STEP, tuning } = await import("../src/gyms/combat/sim.ts");
const { weaponChoices } = await import("../src/gyms/combat/weapons.ts");
const { platformTop } = await import("../src/gyms/combat/court.ts");

// A plain standing skeleton stands in for the animated rig: joint positions in metres for an actor at the origin.
const joints = {
  pelvis: [0, 1.0, 0], chest: [0, 1.22, 0], head: [0, 1.58, 0],
  armL: [0.2, 1.45, 0], foreL: [0.24, 1.17, 0], armR: [-0.2, 1.45, 0], foreR: [-0.24, 1.17, 0],
  legL: [0.1, 0.95, 0], shinL: [0.1, 0.5, 0], legR: [-0.1, 0.95, 0], shinR: [-0.1, 0.5, 0],
};
const down = { x: 0, y: -1, z: 0 }, up = { x: 0, y: 1, z: 0 };
const segments = [
  { zone: "pelvis", parent: -1, shape: "box", radius: 0.15, length: 0.22, box: [0.17, 0.11, 0.11], dir: up },
  { zone: "chest", parent: 0, shape: "box", radius: 0.17, length: 0.3, box: [0.19, 0.15, 0.12], dir: up, hinge: "spine" },
  { zone: "head", parent: 1, shape: "ball", radius: 0.12, length: 0.2, dir: up, hinge: "neck" },
  { zone: "arm", parent: 1, shape: "capsule", radius: 0.05, length: 0.28, dir: down },
  { zone: "arm", parent: 3, shape: "capsule", radius: 0.045, length: 0.34, dir: down, hinge: "elbow" },
  { zone: "arm", parent: 1, shape: "capsule", radius: 0.05, length: 0.28, dir: down },
  { zone: "arm", parent: 5, shape: "capsule", radius: 0.045, length: 0.34, dir: down, hinge: "elbow" },
  { zone: "leg", parent: 0, shape: "capsule", radius: 0.085, length: 0.45, dir: down, hinge: "hip" },
  { zone: "leg", parent: 7, shape: "capsule", radius: 0.065, length: 0.5, dir: down, hinge: "knee" },
  { zone: "leg", parent: 0, shape: "capsule", radius: 0.085, length: 0.45, dir: down, hinge: "hip" },
  { zone: "leg", parent: 9, shape: "capsule", radius: 0.065, length: 0.5, dir: down, hinge: "knee" },
];
const sim = await CombatSim.create(segments);
const idle = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, sprint: false, crouch: false, aim: false, jump: false, fire: false, reload: false, aimOrigin: { x: 0, y: 0, z: 0 }, aimSkip: 0 };
const eye = () => ({ x: sim.player.pos.x, y: sim.player.pos.y + sim.eyeHeight, z: sim.player.pos.z });
function pose() {
  for (let actor = 0; actor < sim.opponentCount; actor++) {
    const o = sim.opponentAt(actor), lean = o.dead ? 0.5 * Math.min(1, o.deadT / 0.3) : 0, crouch = o.crouched ? 0.55 : 1;
    Object.values(joints).forEach(([x, y, z], i) => sim.poseLink(i, o.pos.x + x, o.pos.y + y * crouch, o.pos.z + z + y * lean * 0.3, 0, 0, 0, 1, actor));
  }
}
function run(seconds, input = {}, each) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    pose();
    sim.step({ ...idle, aimOrigin: eye(), ...input, ...(each ? each(i) : {}) });
    for (const e of sim.events) if (e.type === "aimKick") { /* the page applies these to the base aim */ }
  }
}
const place = (x, z, y = 0) => { sim.player.pos = { x, y, z }; sim.playerBody.setTranslation({ x, y: y + 0.92, z }, true); sim.world.propagateModifiedBodyPositionsToColliders(); sim.player.vel = { x: 0, y: 0, z: 0 }; };
const events = type => sim.events.filter(e => e.type === type);
const yawToward = (x, z) => Math.atan2(-(x - sim.player.pos.x), -(z - sim.player.pos.z));
const report = [];
sim.mode = "passive";

// Walk reaches its speed, stops quickly and keeps contact with the ground.
run(1.2, { moveZ: 1 });
assert.ok(Math.abs(sim.playerSpeed - tuning.walk) < 0.05, `walk speed ${sim.playerSpeed}`);
assert.ok(sim.player.grounded);
run(0.5);
assert.ok(sim.playerSpeed < 0.01, "stops");
report.push(`walk ${tuning.walk} m/s, stop < 0.5 s`);

// Sprint, then crouch under way.
sim.reset(); sim.mode = "passive";
place(-1, 7.4);
run(1.5, { moveZ: 1, sprint: true });
assert.ok(Math.abs(sim.playerSpeed - tuning.sprint) < 0.08, `sprint ${sim.playerSpeed}`);
run(1, { moveZ: 1, crouch: true });
assert.ok(sim.player.crouched && Math.abs(sim.playerSpeed - tuning.crouch) < 0.05 && Math.abs(sim.player.pos.y) < 0.02, "crouch walk on the ground");

// Jump returns to the ground and reports the landing.
sim.reset(); sim.mode = "passive"; sim.events.length = 0;
let peak = 0;
run(1.2, {}, i => { peak = Math.max(peak, sim.player.pos.y); return { jump: i === 2 }; });
assert.ok(peak > 0.8 && peak < 1.1, `jump apex ${peak}`);
assert.ok(sim.player.grounded && events("land").length === 1);
report.push(`jump apex ${peak.toFixed(2)} m`);

// The stair: three 0.225 m rises and the platform edge, climbed at a walk without leaving the treads.
sim.reset(); sim.mode = "passive";
place(-0.8, -7.25);
let lost = 0;
run(2.2, { moveZ: 1, yaw: Math.PI / 2 }, () => { if (!sim.player.grounded) lost++; return {}; });
assert.ok(Math.abs(sim.player.pos.y - platformTop) < 0.03 && sim.player.pos.x < -3.2, `stair top ${JSON.stringify(sim.player.pos)}`);
assert.ok(lost < 4, `airborne steps on stair ${lost}`);
report.push("stair climbed to " + sim.player.pos.y.toFixed(2) + " m");

// The 16.7 degree plank ramp up and back down.
sim.reset(); sim.mode = "passive";
place(-9.75, -1.6);
run(2.4, { moveZ: 1 });
assert.ok(Math.abs(sim.player.pos.y - platformTop) < 0.04 && sim.player.pos.z < -5.6, `ramp top ${JSON.stringify(sim.player.pos)}`);
run(2.6, { moveZ: -1 });
assert.ok(sim.player.pos.y < 0.03 && sim.player.grounded, "ramp descent");

// The kerb along the east walk.
sim.reset(); sim.mode = "passive";
place(7.5, 6);
run(1.4, { moveZ: 1, yaw: -Math.PI / 2 });
assert.ok(Math.abs(sim.player.pos.y - 0.18) < 0.02 && sim.player.pos.x > 9.3, `kerb ${JSON.stringify(sim.player.pos)}`);

// The doorway is 1.1 m wide: a 0.7 m body walks through and is stopped by the back wall.
sim.reset(); sim.mode = "passive";
place(-5.5, 6.6);
run(2.5, { moveZ: 1, yaw: Math.PI / 2 });
assert.ok(sim.player.pos.x < -11 && sim.player.pos.x > -11.7, `doorway ${JSON.stringify(sim.player.pos)}`);
// Low cover is solid and a crouched player cannot stand under nothing here, but must be able to stand in the open.
run(0.3, { crouch: true }); run(0.3);
assert.ok(!sim.player.crouched);

// Shots: a miss, a round blocked by cover, a hit the actor survives, a defeat, and a spent round on the defeated actor.
sim.reset(); sim.mode = "passive"; sim.opp.t = 99;
place(4.6, 2.5);
run(0.3, { aim: true });
const o = sim.opp;
const aimAt = (h) => ({ yaw: yawToward(o.pos.x, o.pos.z), pitch: Math.atan2(o.pos.y + h - eye().y, Math.hypot(o.pos.x - sim.player.pos.x, o.pos.z - sim.player.pos.z)) });
const shoot = (extra) => { sim.events.length = 0; run(0.25, { aim: true, ...extra }, i => ({ fire: i === 0 })); return events("shot").find(e => e.by === "player"); };
let shot = shoot({ yaw: yawToward(o.pos.x, o.pos.z) + 0.3, pitch: 0.1 });
assert.equal(shot.result, "miss");
shot = shoot(aimAt(1.05));
assert.equal(shot.result, "blocked", "the 1.2 m wall stops a round aimed at the hips");
assert.equal(shot.surface, "concrete");
shot = shoot(aimAt(1.3));
assert.equal(shot.result, "hit"); assert.equal(shot.zone, "chest");
assert.ok(o.hp > 0 && o.hp < 100 && o.state === "stagger" && events("flinch").length === 1);
shoot(aimAt(1.3));
shot = shoot(aimAt(1.3));
assert.equal(shot.result, "kill");
assert.ok(o.dead && sim.stats.kills === 1);
shot = shoot(aimAt(1.3));
assert.ok(shot.result !== "kill" && sim.stats.kills === 1, "a defeated actor cannot be defeated twice");
report.push(`shots: miss, blocked, hit, kill in ${sim.stats.killTime.toFixed(2)} s, repeat ${shot.result}`);

// The fall hands over to physics, settles above the ground beside the wall and stays down.
sim.events.length = 0;
run(7);
assert.ok(o.ragdoll && o.settled && events("settled").length === 1, "settled");
let low = 9, high = 0, far = 0;
for (let i = 0; i < segments.length; i++) {
  const [x, y, z] = sim.rigNow.subarray(i * 7, i * 7 + 3);
  assert.ok(Number.isFinite(x + y + z));
  low = Math.min(low, y); high = Math.max(high, y); far = Math.max(far, Math.hypot(x - 4.6, z + 4.5));
}
assert.ok(low > 0.02 && high < 0.75, `body rests on the ground: ${low.toFixed(2)}..${high.toFixed(2)}`);
assert.ok(far < 2.5, `body stays where it fell: ${far.toFixed(2)}`);
assert.ok(sim.rigNow[2] < -3.75, "body did not pass through the cover wall");
const rest = Array.from(sim.rigNow);
shoot(aimAt(0.2)); run(1);
assert.deepEqual(Array.from(sim.rigNow), rest, "a settled body does not move again");
assert.equal(sim.stats.kills, 1);
report.push(`death settled, joints ${low.toFixed(2)}–${high.toFixed(2)} m above ground, ${far.toFixed(2)} m from the post`);

// Retry restores the player, the weapon and the actor.
sim.reset();
assert.deepEqual([sim.player.health, sim.player.ammo, sim.player.pos.z, o.hp, o.dead, o.ragdoll, sim.stats.shots], [100, tuning.magazine, 7.4, 100, false, false, 0]);
run(0.5);
assert.ok(Math.abs(sim.hitZonePosition(0).y - 1) < 0.05, "hit zones follow the actor again");

// An active opponent finds and downs a player who stands in the open, then stops.
sim.reset(); sim.mode = "active";
place(4.6, 4);
run(40);
assert.ok(sim.player.down && sim.opp.fired > 5, `active opponent: down=${sim.player.down} fired=${sim.opp.fired}`);
assert.equal(sim.opp.state, "idle");
const fired = sim.opp.fired;
run(3);
assert.equal(sim.opp.fired, fired, "no fire at a downed player");
report.push(`active opponent downed an exposed player with ${fired} rounds`);

// The same seed and inputs reproduce the same run.
const trace = () => { sim.reset(11); sim.mode = "active"; run(12, { moveZ: 0.6, moveX: 0.4 }, i => ({ fire: i % 30 === 0, yaw: 0.1 })); return [sim.player.pos, sim.player.health, sim.opp.pos, sim.opp.fired, sim.stats.shots]; };
assert.deepEqual(trace(), trace(), "deterministic");

sim.mode = "passive";
sim.setOpponentCount(3);
for (let i = 0; i < 3; i++) sim.opponentAt(i).t = 99;
const second = sim.opponentAt(1);
place(second.pos.x, second.pos.z + 1.1);
sim.selectWeapon("knife");
run(0.45, { aim: true });
const blade = shoot({ yaw: 0, pitch: Math.atan2(second.pos.y + 1.3 - eye().y, 1.1) });
assert.equal(blade?.weapon, "knife");
assert.equal(blade?.actor, 1);
assert.ok(second.hp < 100 && sim.opp.hp === 100 && sim.opponentAt(2).hp === 100, "damage belongs to the selected target");

sim.selectWeapon("sidearm");
sim.reset();
sim.mode = "passive";
place(6.6, -5.5);
run(0.45, { aim: true });
shoot({ yaw: 0, pitch: Math.atan2(0.43 - eye().y, 2.1) });
assert.equal(sim.stats.blasts, 2, "a matched barrel cluster produces one blast per barrel");
assert.ok(sim.player.health < 100, "an exposed player receives blast damage");
sim.reset();
assert.equal(sim.stats.blasts, 0);
assert.equal(sim.player.health, 100);
report.push("knife resolves against the second of three opponents, paired barrels chain once and reset");
sim.mode = "runners";
sim.selectWeapon("pump");
sim.setOpponentCount(10);
const runners = Array.from({ length: 10 }, (_, i) => sim.opponentAt(i));
const starts = runners.map(o => ({ ...o.pos }));
assert.equal(new Set(starts.map(p => [p.x, p.z].join())).size, 10, "distinct runner starts");
for (let second = 0; second < 30; second++) {
  const distance = runners.map(() => 0);
  run(1, {}, () => {
    runners.forEach((o, i) => { distance[i] += Math.hypot(o.vel.x, o.vel.z) * STEP; });
  });
  distance.forEach((d, i) => assert.ok(d > 2.1, `runner ${i} covered ${d.toFixed(2)} m during second ${second}`));
  sim.events.length = 0;
}
assert.ok(runners.every(o => !o.fired && !o.dead));
assert.equal(sim.player.health, 100);
sim.reset();
assert.deepEqual(runners.map(o => o.pos), starts);
assert.equal(sim.player.ammo, 6);
report.push("ten runners keep moving through 30 seconds and return to ten distinct starts on reset");
run(STEP, { fire: true });
assert.equal(sim.player.ammo, 5);
assert.equal(events("shot").filter(e => e.by === "player").length, 7, "one shell produces one spread");
for (const [id, capacity] of [["machine", 30], ["minigun", 96]]) {
  sim.selectWeapon(id);
  sim.reset();
  run(0.8, { fire: true, pitch: 1.2 });
  assert.ok(sim.stats.shots > 8 && sim.player.ammo === capacity - sim.stats.shots);
  run(0.2);
  run(STEP, { reload: true });
  run(3);
  assert.equal(sim.player.ammo, capacity);
}
report.push("shotgun spread, sustained city machine pistol and minigun fire, and full reloads");
sim.mode = "passive";
sim.setOpponentCount(1);
const pack = weaponChoices.filter(([, w]) => !w.blade && !w.blast);
assert.equal(pack.length, 29);
for (const [id, weapon] of pack) {
  sim.selectWeapon(id); sim.reset();
  sim.opp.t = 99;
  place(4.6, -2.9);
  run(0.35, { aim: true });
  shoot(aimAt(1.34));
  const shots = events("shot").filter(e => e.by === "player");
  assert.equal(shots.length, weapon.pellets, id);
  const hits = shots.filter(e => e.result === "hit" || e.result === "kill");
  assert.ok(hits.length > 0 && sim.opp.hp < 100, id + " changes target health");
  assert.equal(sim.player.ammo, weapon.magazine - 1, id + " spends one round");
}
report.push("all 29 pack loadouts consume a round and apply damage in the court");
console.log("combat sim ok\n  " + report.join("\n  "));
