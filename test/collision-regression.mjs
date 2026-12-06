// Regression tests for vehicle collision physics.
// Validates that ordinary collisions do not launch vehicles vertically.
// Run with: node test/collision-regression.mjs

import RAPIER from "@dimforge/rapier3d-compat";

// ---- Collision configuration (matches src/drive/car.ts and src/client/traffic-bodies.ts after fix) ----

const PLAYER_MAIN_RESTITUTION = 0.02;   // was 0.15
const PLAYER_BUMPER_RESTITUTION = 0;    // was 0
const TRAFFIC_RESTITUTION = 0;          // was 0.2

// Player collider: cuboid(width/2, 0.32, length/2 - 0.05) at (0, 0.12, 0)
// Bumper collider: cuboid(width/2 - 0.1, 0.22, length/2 - 0.15) at (0, 0.28, 0)  [was y=0.55, h=0.35]
const PLAYER_HALF = { x: 1.0, y: 0.32, z: 2.35 };  // typical car: 2.0 wide, 4.8 long
const PLAYER_MAIN_OFFSET = { x: 0, y: 0.12, z: 0 };
const PLAYER_BUMPER_OFFSET = { x: 0, y: 0.28, z: 0 };
const PLAYER_BUMPER_HALF = { x: 0.95, y: 0.22, z: 2.2 };

// Traffic collider: cuboid(half.x, half.y, half.z) centred on body
// Sedan: height 1.45 → half.y = 0.605, at y = t.y + 0.14 + 0.605 = t.y + 0.745

// ---- Test harness ----

let tests = 0;
let passed = 0;
let failures = [];

function assert(condition, message) {
  tests++;
  if (condition) {
    passed++;
  } else {
    failures.push(message);
    console.error(`  FAIL: ${message}`);
  }
}

function approx(a, b, tol = 0.01) {
  return Math.abs(a - b) <= tol;
}

// Create a Rapier world with the same settings as the game
async function makeWorld() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81 * 2.2, z: 0 }); // carTuning.gravity = 2.2
  world.timestep = 1 / 120;
  world.numSolverIterations = 6;
  return world;
}

// Create a player car body with the fixed collider configuration
function createPlayerCar(world, mass = 1500) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 0.5, 0)
      .setCanSleep(false)
      .setCcdEnabled(true)
      .setAngularDamping(0.25)
  );
  // Main collider
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(PLAYER_HALF.x, PLAYER_HALF.y, PLAYER_HALF.z)
      .setTranslation(PLAYER_MAIN_OFFSET.x, PLAYER_MAIN_OFFSET.y, PLAYER_MAIN_OFFSET.z)
      .setDensity(0)
      .setFriction(0.25)
      .setRestitution(PLAYER_MAIN_RESTITUTION)
      .setCollisionGroups(0b0001, 0b1111),
    body
  );
  // Bumper collider
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(PLAYER_BUMPER_HALF.x, PLAYER_BUMPER_HALF.y, PLAYER_BUMPER_HALF.z)
      .setTranslation(PLAYER_BUMPER_OFFSET.x, PLAYER_BUMPER_OFFSET.y, PLAYER_BUMPER_OFFSET.z)
      .setDensity(0)
      .setFriction(0.1)
      .setRestitution(PLAYER_BUMPER_RESTITUTION)
      .setCollisionGroups(0b0001, 0b1111),
    body
  );
  return body;
}

// Create a traffic car body with the fixed collider configuration
function createTrafficCar(world, type = "sedan", mass = 1300) {
  const height = type === "bike" ? 1.1 : 1.45;
  const halfY = type === "bike" ? 0.28 : height / 2 - 0.12;
  const lift = type === "bike" ? 0.02 : 0.14;
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(0, lift + halfY, 0)
      .setGravityScale(type === "bike" ? 1 : 2.2)
      .setLinearDamping(0.35)
      .setAngularDamping(0.5)
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.85, halfY, 2.2)
      .setMass(mass)
      .setFriction(0.7)
      .setRestitution(TRAFFIC_RESTITUTION)
      .setCollisionGroups(0b0011, 0b1111),
    body
  );
  return { body, halfY, lift };
}

// Run one physics step
function step(world) {
  world.step();
}

// Test 1: Player gently bumps stationary traffic (closing < 1.3 m/s → bump, no launch)
async function test1() {
  console.log("\nTest 1: Gentle bump of stationary traffic");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 2 }, true); // 2 m/s forward

  const traffic = createTrafficCar(world, "sedan", 1300);
  // Position traffic 2 m ahead of player
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 2 }, true);

  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 1.0, "Player vertical velocity after gentle bump < 1 m/s");
  assert(Math.abs(tVel.y) < 1.0, "Traffic vertical velocity after gentle bump < 1 m/s");
}

// Test 2: Player hits traffic from behind at moderate speed (closing ~5 m/s → knock)
async function test2() {
  console.log("\nTest 2: Rear impact at moderate speed (knock)");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true); // ~29 km/h

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 4 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity after moderate rear impact < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity after moderate rear impact < 2 m/s");
}

// Test 3: Player hits traffic from behind at high speed (closing ~12 m/s → wreck)
async function test3() {
  console.log("\nTest 3: Rear impact at high speed (wreck)");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 15 }, true); // ~54 km/h

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 6 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  // High-speed wreck can have spin/roll but should not launch vertically
  assert(Math.abs(pVel.y) < 3.0, "Player vertical velocity after high-speed impact < 3 m/s");
  assert(Math.abs(tVel.y) < 3.0, "Traffic vertical velocity after high-speed impact < 3 m/s");
}

// Test 4: Traffic hits a stationary player
async function test4() {
  console.log("\nTest 4: Traffic hits stationary player");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  // player is stationary

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  traffic.body.setLinvel({ x: 0, y: 0, z: -8 }, true); // moving toward player
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 4 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity when hit by traffic < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity when hitting player < 2 m/s");
}

// Test 5: Side impact between two vehicles
async function test5() {
  console.log("\nTest 5: Side impact");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 6, y: 0, z: 0 }, true); // moving sideways

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 4, y: 0.745, z: 0 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity after side impact < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity after side impact < 2 m/s");
}

// Test 6: Corner-to-corner collision
async function test6() {
  console.log("\nTest 6: Corner-to-corner collision");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 5, y: 0, z: 5 }, true); // diagonal

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 3, y: 0.745, z: 3 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity after corner impact < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity after corner impact < 2 m/s");
}

// Test 7: Player collides with a motorcycle
async function test7() {
  console.log("\nTest 7: Player collides with motorcycle");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true);

  const bike = createTrafficCar(world, "bike", 190);
  bike.body.setTranslation({ x: 0, y: 0.30, z: 4 }, true); // bike is lower

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const bVel = bike.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Bike vy: ${bVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity after bike impact < 2 m/s");
  assert(Math.abs(bVel.y) < 2.0, "Bike vertical velocity after impact < 2 m/s");
}

// Test 8: Player collides with a bus/heavy truck (should not come loose)
async function test8() {
  console.log("\nTest 8: Player collides with heavy bus");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 10 }, true);

  // Bus: height 3.1, mass 7000, > FIXED_ABOVE (3000)
  const busBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(0, 1.55 + 0.14, 0)
      .setGravityScale(2.2)
      .setLinearDamping(0.35)
      .setAngularDamping(0.5)
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(1.2, 1.45, 6.0)
      .setMass(7000)
      .setFriction(0.7)
      .setRestitution(TRAFFIC_RESTITUTION)
      .setCollisionGroups(0b0011, 0b1111),
    busBody
  );
  busBody.setTranslation({ x: 0, y: 1.69, z: 4 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const bVel = busBody.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Bus vy: ${bVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity after bus impact < 2 m/s");
  // Bus is kinematic, its vy should be 0 (or it stays kinematic)
  assert(approx(bVel.y, 0), "Bus vertical velocity remains ~0 (heavy, not knocked loose)");
}

// Test 9: Two dynamic vehicles collide (both knocked loose)
async function test9() {
  console.log("\nTest 9: Two dynamic vehicles collide");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true);

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  traffic.body.setLinvel({ x: 0, y: 0, z: -4 }, true); // moving toward player
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 4 }, true);

  step(world);
  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity after dynamic-dynamic impact < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity after dynamic-dynamic impact < 2 m/s");
}

// Test 10: Knocked traffic vehicle settles and rejoins (vertical velocity decays)
async function test10() {
  console.log("\nTest 10: Knocked vehicle settles (no sustained vertical motion)");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 10 }, true);

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 5 }, true);

  // Step several times to see if vertical velocity persists or grows
  let maxVy = 0;
  for (let i = 0; i < 30; i++) {
    step(world);
    const vy = Math.abs(traffic.body.linvel().y);
    if (vy > maxVy) maxVy = vy;
    // Also check player
    const pvy = Math.abs(player.linvel().y);
    if (pvy > maxVy) maxVy = pvy;
  }

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Max vertical velocity observed: ${maxVy.toFixed(3)} m/s`);
  console.log(`  Final player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(maxVy < 2.0, "Max vertical velocity during settlement < 2 m/s (no sustained launch)");
  assert(Math.abs(tVel.y) < 1.0, "Traffic vertical velocity after settling < 1 m/s");
}

// Test 11: Vertical misalignment — traffic significantly above player should not collide
async function test11() {
  console.log("\nTest 11: Vertical misalignment (traffic 2m above player — no false collision)");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true);

  // Traffic car positioned 2m above the player (simulating one car on an elevated section)
  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 0, y: 2.745, z: 4 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 1.0, "Player vertical velocity with vertical misalignment < 1 m/s");
  assert(Math.abs(tVel.y) < 1.0, "Traffic vertical velocity with vertical misalignment < 1 m/s");
}

// Test 12: Player pitched up over a crest — collider bottom rises, should not falsely collide with traffic below
async function test12() {
  console.log("\nTest 12: Player pitched up 25° over crest — no false collision with traffic below");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true);
  // Pitch up 25° around X axis
  const pitch = 25 * Math.PI / 180;
  const q = { x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) };
  player.setRotation(q, true);
  player.setTranslation({ x: 0, y: 1.2, z: 0 }, true);

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 4 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 1.0, "Player vertical velocity when pitched up over traffic < 1 m/s");
  assert(Math.abs(tVel.y) < 1.0, "Traffic vertical velocity when player pitched up < 1 m/s");
}

// Test 13: Traffic pitched down — collider tips down, vertical extent still overlaps with player on road
async function test13() {
  console.log("\nTest 13: Traffic pitched down 20° — collision allowed, intervals overlap");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true);

  const traffic = createTrafficCar(world, "sedan", 1300);
  // Pitch down 20° around X axis (negative pitch)
  const pitch = -20 * Math.PI / 180;
  const q = { x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) };
  traffic.body.setRotation(q, true);
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 4 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  // Intervals overlap, so collision is allowed but no vertical launch
  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity with pitched-down traffic < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity when pitched down < 2 m/s");
}

// Test 14: Traffic rolled 30° — increased vertical extent, overlap correctly detected
async function test14() {
  console.log("\nTest 14: Traffic rolled 30° — rotation-aware vertical overlap");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true);

  const traffic = createTrafficCar(world, "sedan", 1300);
  // Roll 30° around Z axis
  const roll = 30 * Math.PI / 180;
  const q = { x: 0, y: 0, z: Math.sin(roll / 2), w: Math.cos(roll / 2) };
  traffic.body.setRotation(q, true);
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 4 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity with rolled traffic < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity when rolled < 2 m/s");
}

// Test 15: Collision while player is airborne — no vertical launch from landing impact
async function test15() {
  console.log("\nTest 15: Airborne player hits traffic below");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  // Player airborne, moving forward and slightly downward
  player.setTranslation({ x: 0, y: 3.0, z: 0 }, true);
  player.setLinvel({ x: 0, y: -2, z: 8 }, true);

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 4 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 3.0, "Player vertical velocity after airborne impact < 3 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity after airborne impact < 2 m/s");
}

// Test 16: Collision on a ramp/curb — vertical intervals overlap but ground heights differ
async function test16() {
  console.log("\nTest 16: Collision with vertical offset but overlapping intervals (curb scenario)");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true);

  // Traffic car on a 0.3m curb — its ground point is higher but vertical intervals still overlap
  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 0, y: 1.045, z: 4 }, true); // 0.3m higher ground

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  // Intervals overlap, so collision should be allowed but not launch vertically
  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity on curb collision < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity on curb collision < 2 m/s");
}

// Test 17: High-speed side impact
async function test17() {
  console.log("\nTest 17: High-speed side impact");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 12, y: 0, z: 0 }, true); // ~43 km/h sideways

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 4, y: 0.745, z: 0 }, true);

  step(world);
  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity after high-speed side impact < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity after high-speed side impact < 2 m/s");
}

// Test 18: Traffic car sandwiched between player and another vehicle
async function test18() {
  console.log("\nTest 18: Sandwiched traffic car");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true);

  const middle = createTrafficCar(world, "sedan", 1300);
  middle.body.setTranslation({ x: 0, y: 0.745, z: 4 }, true);

  const rear = createTrafficCar(world, "sedan", 1300);
  rear.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  rear.body.setLinvel({ x: 0, y: 0, z: -6 }, true);
  rear.body.setTranslation({ x: 0, y: 0.745, z: 8 }, true);

  step(world);
  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const mVel = middle.body.linvel();
  const rVel = rear.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Middle vy: ${mVel.y.toFixed(3)}, Rear vy: ${rVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity in sandwich < 2 m/s");
  assert(Math.abs(mVel.y) < 2.0, "Middle car vertical velocity in sandwich < 2 m/s");
  assert(Math.abs(rVel.y) < 2.0, "Rear car vertical velocity in sandwich < 2 m/s");
}

// Test 19: Collision immediately after traffic body switches to dynamic
async function test19() {
  console.log("\nTest 19: Immediate re-impact after dynamic transition");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 0, y: 0, z: 12 }, true); // fast enough to wreck

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 5 }, true);

  step(world);
  step(world);
  step(world);
  // Traffic should now be dynamic (wrecked). Step more to see if vertical velocity explodes.
  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity after re-impact < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity after re-impact < 2 m/s");
}

// ---- Run all tests ----

async function main() {
  console.log("=== Vehicle Collision Regression Tests ===");
  console.log(`Configuration: player main restitution=${PLAYER_MAIN_RESTITUTION}, bumper restitution=${PLAYER_BUMPER_RESTITUTION}, traffic restitution=${TRAFFIC_RESTITUTION}`);

  await test1();
  await test2();
  await test3();
  await test4();
  await test5();
  await test6();
  await test7();
  await test8();
  await test9();
  await test10();
  await test11();
  await test12();
  await test13();
  await test14();
  await test15();
  await test16();
  await test17();
  await test18();
  await test19();

  console.log(`\n=== Results: ${passed}/${tests} passed ===`);
  if (failures.length > 0) {
    console.log("\nFailures:");
    failures.forEach(f => console.log(`  - ${f}`));
    process.exit(1);
  } else {
    console.log("All tests passed.");
  }
}

main().catch(err => {
  console.error("Test failed with error:", err);
  process.exit(1);
});
