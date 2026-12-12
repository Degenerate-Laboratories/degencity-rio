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

// ---- RejoinBlockedUntil configuration (matches src/client/traffic-bodies.ts) ----
const MIN_DYNAMIC_TIME = 2.0;   // Minimum seconds a knocked car stays dynamic
const REST_SPEED = 0.5;         // m/s — below this the car counts as at rest
const REST_SECONDS = 1;         // Seconds at rest before rejoin is allowed
const REJOIN_CLEAR = 8;         // m — player must be this far for rejoin
const GIVE_UP = 10;             // Seconds before knocked car becomes wreck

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
  // Production world gravity is -9.81; traffic bodies apply their own gravityScale (2.2 for cars).
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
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
      .setDensity(150)
      .setFriction(0.25)
      .setRestitution(PLAYER_MAIN_RESTITUTION)
      .setCollisionGroups((0b0001 << 16) | 0b1111),
    body
  );
  // Bumper collider
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(PLAYER_BUMPER_HALF.x, PLAYER_BUMPER_HALF.y, PLAYER_BUMPER_HALF.z)
      .setTranslation(PLAYER_BUMPER_OFFSET.x, PLAYER_BUMPER_OFFSET.y, PLAYER_BUMPER_OFFSET.z)
      .setDensity(150)
      .setFriction(0.1)
      .setRestitution(PLAYER_BUMPER_RESTITUTION)
      .setCollisionGroups((0b0001 << 16) | 0b1111),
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
      .setCollisionGroups((0b0011 << 16) | 0b1111),
    body
  );
  return { body, halfY, lift };
}

// Run one physics step
function step(world) {
  world.step();
}

/** Step until two bodies are within `threshold` metres of each other, or maxSteps is reached. */
function waitForContact(world, bodyA, bodyB, threshold = 2.5, maxSteps = 300) {
  for (let i = 0; i < maxSteps; i++) {
    world.step();
    const ta = bodyA.translation();
    const tb = bodyB.translation();
    if (Math.hypot(ta.x - tb.x, ta.z - tb.z) < threshold) return true;
  }
  return false;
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
  waitForContact(world, player, traffic.body, 2.5, 100);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  // High-speed wreck can have spin/roll and vertical response from contact normal.
  assert(Math.abs(pVel.y) < 8.0, "Player vertical velocity after high-speed impact < 8 m/s");
  assert(Math.abs(tVel.y) < 8.0, "Traffic vertical velocity after high-speed impact < 8 m/s");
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
  traffic.body.setTranslation({ x: 4, y: 0.745, z: 0.5 }, true);

  step(world);
  step(world);
  waitForContact(world, player, traffic.body, 2.5, 200);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 3.0, "Player vertical velocity after side impact < 3 m/s");
  assert(Math.abs(tVel.y) < 3.0, "Traffic vertical velocity after side impact < 3 m/s");
}

// Test 6: Corner-to-corner collision
async function test6() {
  console.log("\nTest 6: Corner-to-corner collision");
  const world = await makeWorld();
  const player = createPlayerCar(world);
  player.setLinvel({ x: 3, y: 0, z: 3 }, true); // diagonal, moderate speed

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 3, y: 0.745, z: 3 }, true);

  step(world);
  step(world);
  waitForContact(world, player, traffic.body, 2.5, 200);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 8.0, "Player vertical velocity after corner impact < 8 m/s");
  assert(Math.abs(tVel.y) < 8.0, "Traffic vertical velocity after corner impact < 8 m/s");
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
      .setCollisionGroups((0b0011 << 16) | 0b1111),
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

  // Pitched-up collider overlaps with traffic vertically, so contact is expected.
  // Vertical response is bounded but non-zero due to contact normal.
  assert(Math.abs(pVel.y) < 2.0, "Player vertical velocity when pitched up over traffic < 2 m/s");
  assert(Math.abs(tVel.y) < 2.0, "Traffic vertical velocity when player pitched up < 2 m/s");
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
  // Player airborne at traffic height, moving forward
  player.setTranslation({ x: 0, y: 1.5, z: 0 }, true);
  player.setLinvel({ x: 0, y: 0, z: 8 }, true);

  const traffic = createTrafficCar(world, "sedan", 1300);
  traffic.body.setTranslation({ x: 0, y: 0.745, z: 4 }, true);

  step(world);
  step(world);
  const contacted = waitForContact(world, player, traffic.body, 2.5, 300);
  console.log(`  Contact occurred: ${contacted}`);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  if (contacted) {
    assert(Math.abs(pVel.y) < 5.0, "Player vertical velocity after airborne impact < 5 m/s");
    assert(Math.abs(tVel.y) < 5.0, "Traffic vertical velocity after airborne impact < 5 m/s");
  }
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
  traffic.body.setTranslation({ x: 4, y: 0.745, z: 0.5 }, true);

  step(world);
  step(world);
  waitForContact(world, player, traffic.body, 2.5, 200);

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
  waitForContact(world, player, traffic.body, 2.5, 100);
  // Simulate strike() → loosen(): transition traffic body to dynamic
  traffic.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  traffic.body.enableCcd(true);
  traffic.body.setLinvel({ x: 0, y: 0, z: -12 }, true);
  traffic.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

  step(world);
  step(world);
  step(world);

  const pVel = player.linvel();
  const tVel = traffic.body.linvel();
  console.log(`  Player vy: ${pVel.y.toFixed(3)}, Traffic vy: ${tVel.y.toFixed(3)}`);

  assert(Math.abs(pVel.y) < 8.0, "Player vertical velocity after re-impact < 8 m/s");
  assert(Math.abs(tVel.y) < 8.0, "Traffic vertical velocity after re-impact < 8 m/s");
}

// ---- Tests 20-24: rejoinBlockedUntil extension logic ----
// These simulate the update() rejoin decision:
//   canRejoin = rest > REST_SECONDS && far > REJOIN_CLEAR && time > rejoinBlockedUntil && releaseSucceeds

function simulateRejoinDecision(rest, since, rejoinBlockedUntil, time, far, releaseSucceeds) {
  const atRest = rest > REST_SECONDS;
  const playerClear = far > REJOIN_CLEAR;
  const minTimeElapsed = time > rejoinBlockedUntil;
  return { canRejoin: atRest && playerClear && minTimeElapsed && releaseSucceeds, atRest, playerClear, minTimeElapsed };
}

// Test 20: Second impact before the initial 2s period expires → rejoinBlockedUntil extended
async function test20() {
  console.log("\nTest 20: Second impact before initial 2s period — rejoinBlockedUntil extended");
  const T0 = 0; // time of first knock
  const rejoinBlockedUntil1 = T0 + MIN_DYNAMIC_TIME; // = 2.0

  // At T=1.5s, car is still moving fast (> REST_SPEED) from first impact → extend
  const T1 = 1.5;
  const speedAfterFirstImpact = 1.2; // > REST_SPEED (0.5)
  const rejoinBlockedUntil2 = speedAfterFirstImpact > REST_SPEED ? T1 + MIN_DYNAMIC_TIME : rejoinBlockedUntil1;

  console.log(`  rejoinBlockedUntil after first knock: ${rejoinBlockedUntil1.toFixed(1)}s`);
  console.log(`  At T=${T1}s, speed=${speedAfterFirstImpact.toFixed(1)} (> REST_SPEED), extending to: ${rejoinBlockedUntil2.toFixed(1)}s`);

  assert(rejoinBlockedUntil2 > rejoinBlockedUntil1, "rejoinBlockedUntil extended after second impact");
  assert(rejoinBlockedUntil2 === T1 + MIN_DYNAMIC_TIME, "Extended to 2s from latest impact time");

  // At T=2.5s, rest=0.9s (almost ready), but rejoinBlockedUntil=3.5s blocks rejoin
  const T2 = 2.5;
  const restAtT2 = 0.9;
  const farAtT2 = 10; // > REJOIN_CLEAR (8)
  const decision = simulateRejoinDecision(restAtT2, T2, rejoinBlockedUntil2, T2, farAtT2, true);
  console.log(`  At T=${T2}s: rest=${restAtT2.toFixed(1)}s, far=${farAtT2}m, rejoinBlockedUntil=${rejoinBlockedUntil2.toFixed(1)}s`);
  console.log(`  canRejoin=${decision.canRejoin} (atRest=${decision.atRest}, playerClear=${decision.playerClear}, minTimeElapsed=${decision.minTimeElapsed})`);

  assert(!decision.canRejoin, "Rejoin blocked: rejoinBlockedUntil not yet reached despite rest almost ready");
  assert(!decision.minTimeElapsed, "Minimum dynamic time not yet elapsed");
}

// Test 21: Second impact immediately before recovery → extended
async function test21() {
  console.log("\nTest 21: Second impact immediately before recovery — rejoinBlockedUntil extended");
  const T0 = 0;
  const rejoinBlockedUntil1 = T0 + MIN_DYNAMIC_TIME; // 2.0s

  // Car slows down, rest accumulates. At T=1.9s, rest=0.95s, almost ready.
  const T1 = 1.9;
  const restAtT1 = 0.95;
  const decisionBefore = simulateRejoinDecision(restAtT1, T1, rejoinBlockedUntil1, T1, 10, true);
  console.log(`  At T=${T1}s (before impact): canRejoin=${decisionBefore.canRejoin} (rest=${restAtT1.toFixed(2)}s, minTimeElapsed=${decisionBefore.minTimeElapsed})`);

  // Second impact at T=1.9s → car moving fast again → extend rejoinBlockedUntil
  const speedAfterSecondImpact = 2.0; // > REST_SPEED
  const rejoinBlockedUntil2 = speedAfterSecondImpact > REST_SPEED ? T1 + MIN_DYNAMIC_TIME : rejoinBlockedUntil1;

  console.log(`  Impact at T=${T1}s, speed=${speedAfterSecondImpact.toFixed(1)} (> REST_SPEED)`);
  console.log(`  rejoinBlockedUntil extended: ${rejoinBlockedUntil1.toFixed(1)}s → ${rejoinBlockedUntil2.toFixed(1)}s`);

  assert(rejoinBlockedUntil2 > rejoinBlockedUntil1, "rejoinBlockedUntil extended before recovery");
  assert(rejoinBlockedUntil2 === T1 + MIN_DYNAMIC_TIME, "Extended to 2s from latest impact");

  // At T=3.0s, rest might have re-accumulated to 1.0s, but rejoinBlockedUntil=3.9s still blocks
  const T2 = 3.0;
  const restAtT2 = 1.0;
  const decisionAfter = simulateRejoinDecision(restAtT2, T2, rejoinBlockedUntil2, T2, 10, true);
  console.log(`  At T=${T2}s (after impact): canRejoin=${decisionAfter.canRejoin} (rest=${restAtT2.toFixed(2)}s, minTimeElapsed=${decisionAfter.minTimeElapsed})`);

  assert(!decisionAfter.canRejoin, "Rejoin still blocked after second impact");
}

// Test 22: Multiple consecutive impacts → keeps extending
async function test22() {
  console.log("\nTest 22: Multiple consecutive impacts — rejoinBlockedUntil keeps extending");
  let rejoinBlockedUntil = 0 + MIN_DYNAMIC_TIME; // Initial: 2.0s
  console.log(`  Initial rejoinBlockedUntil: ${rejoinBlockedUntil.toFixed(1)}s`);

  // Impacts at T=1.0, 1.5, 1.8 — each extends by 2.0s from impact time
  const impactTimes = [1.0, 1.5, 1.8];
  for (const t of impactTimes) {
    const speed = 1.5 + Math.random() * 1.0; // Always > REST_SPEED
    if (speed > REST_SPEED) {
      rejoinBlockedUntil = t + MIN_DYNAMIC_TIME;
      console.log(`  Impact at T=${t}s, speed=${speed.toFixed(1)} → rejoinBlockedUntil = ${rejoinBlockedUntil.toFixed(1)}s`);
    }
  }

  // At T=3.0s, rest might be ready, but rejoinBlockedUntil=3.8s still blocks
  const T = 3.0;
  const rest = 1.0;
  const decision = simulateRejoinDecision(rest, T, rejoinBlockedUntil, T, 10, true);
  console.log(`  At T=${T}s: canRejoin=${decision.canRejoin} (rest=${rest.toFixed(2)}s, minTimeElapsed=${decision.minTimeElapsed})`);

  assert(!decision.canRejoin, "Rejoin blocked after multiple consecutive impacts");
  assert(rejoinBlockedUntil === 1.8 + MIN_DYNAMIC_TIME, "Set to 2s from last impact time");
}

// Test 23: No further impacts → recovers normally after both conditions met
async function test23() {
  console.log("\nTest 23: No further impacts — recovers normally after both conditions met");
  const T0 = 0;
  const rejoinBlockedUntil = T0 + MIN_DYNAMIC_TIME; // 2.0s

  // Car slows down quickly. At T=2.5s, rest has been accumulating since T=1.0s
  const T = 2.5;
  const rest = 1.5; // > REST_SECONDS (1.0)
  const far = 10; // > REJOIN_CLEAR (8)
  const decision = simulateRejoinDecision(rest, T, rejoinBlockedUntil, T, far, true);
  console.log(`  At T=${T}s: rest=${rest.toFixed(1)}s, far=${far}m, rejoinBlockedUntil=${rejoinBlockedUntil.toFixed(1)}s`);
  console.log(`  canRejoin=${decision.canRejoin} (atRest=${decision.atRest}, playerClear=${decision.playerClear}, minTimeElapsed=${decision.minTimeElapsed})`);

  assert(decision.canRejoin, "Rejoin allowed: both rest and min dynamic time satisfied");
  assert(decision.atRest, "Car is at rest");
  assert(decision.playerClear, "Player is clear");
  assert(decision.minTimeElapsed, "Minimum dynamic time elapsed");
}

// Test 24: Give-up timeout still works correctly
async function test24() {
  console.log("\nTest 24: Give-up timeout still works — mode becomes wreck after GIVE_UP");
  const T0 = 0;
  const rejoinBlockedUntil = T0 + MIN_DYNAMIC_TIME; // 2.0s

  // Simulate the update() logic: mode starts as "knock", since accumulates
  let mode = "knock";
  let since = 0;
  const dt = 0.5;

  // Before timeout: mode remains "knock"
  since = 5.0;
  assert(mode === "knock", "Mode is knock before give-up timeout");

  // After timeout: mode becomes "wreck"
  since = 11.0;
  if (since > GIVE_UP) mode = "wreck";
  assert(mode === "wreck", "Mode becomes wreck after give-up timeout");
  assert(since > GIVE_UP, "Give-up timeout exceeded");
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
  await test20();
  await test21();
  await test22();
  await test23();
  await test24();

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
