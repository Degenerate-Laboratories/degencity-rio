// Traffic cars near the race car as solid bodies in its physics world. Each is a kinematic box that follows its
// driver's pose step by step, so the race car meets something solid while the driver keeps its lane. Before each
// step the race car's sweep is run against them: when a hard hit is coming, the box turns dynamic first, with the
// car's own speed, so the race car never strikes an immovable box at speed. A knocked car that comes to rest
// upright beside a lane running its way drives on; a wrecked one stays where it lies.
import RAPIER, { type RigidBody } from "@dimforge/rapier3d-compat";
import * as T from "three/webgpu";
import { carTuning } from "../drive/car";
import type { CityDrive } from "../drive/city";
import { BODY, CAR, GROUND, PROP, WALL, groups, yawQuat } from "../drive/math";
import { SLAB, STEP } from "../drive/sim";
import { sweeps } from "../drive/street";
import { region } from "../world/regional";
import type { TrafficCar, TrafficEvent } from "../world/traffic";
import type { Witness } from "./heat";
import { dimensions, type BodyType } from "../world/traffic-fleet";

/** Cars within this many metres of the race car get a body. */
const BIND_RADIUS = 60;
/** A following body is dropped once its car is this far away. */
const DROP_RADIUS = 75;
/** At most this many following bodies at once. */
const MAX_BODIES = 20;
/** Closing speed in m/s under which a contact is a bump: the car keeps its lane and nothing is wrecked. */
// Closing speed (m/s) below which a hit is a gentle bump that leaves the struck car on its lane, above which it comes
// loose and can be shoved forward. Kept low so a same-speed rear-end still dislodges the car ahead (it rolls on with
// its own momentum) instead of acting like an immovable wall. Feel value — raise it if traffic dislodges too easily.
const BUMP_BELOW = 1.3;
/** Closing speed in m/s from which a contact wrecks the car for good. Between the two it is knocked loose. */
const WRECK_FROM = 7;
/** Closing speed in m/s under which a touch does not even annoy the driver. */
const ANNOY_FROM = 0.3;
/** Seconds ahead the hit prediction looks: three fixed steps. */
const LOOKAHEAD = 3 * STEP;
/** Fast approaches look ahead by this many steps of the closing speed plus `LOOKAHEAD_PAD` metres, so a bike is loosened before the car reaches it. */
const LOOKAHEAD_STEPS = 2.5;
const LOOKAHEAD_PAD = 1;
/** Kilograms-per-kilogram shove: m/s of sideways speed a loosened bike is kicked out of the car's path with. */
const BIKE_SHOVE = 1.5;
/** Metres of gap still counted as contact by the prediction. */
const CONTACT_GAP = 0.05;
/** Kilograms of each kind against the 3,800 kg race car. Kinds not named here use `MASS_OTHER`. */
const MASS: Partial<Record<BodyType, number>> = { hatch: 1100, sedan: 1300, van: 1900, bike: 190, viatura: 1500, cunha: 2300 };
/** Kilograms of the supercars. */
const MASS_OTHER = 1450;
/** Vehicles over this mass in the fleet table (buses, lorries, armoured units, the tank) never come loose from a hit. */
const FIXED_ABOVE = 3000;
/** Heat for knocking a car out of its lane: none. A wreck adds 3 if police see it, a responder 20 whoever sees it. */
const KNOCK_HEAT = 0;
/** A knocked car is at rest under this speed in m/s and spin in rad/s, and upright within this many radians. */
const REST_SPEED = 0.5, REST_SPIN = 0.5, UPRIGHT = 0.3;
/** Seconds at rest before a knocked car drives on. */
const REST_SECONDS = 1;
/** Metres the race car must be from a knocked car for it to drive on. */
const REJOIN_CLEAR = 8;
/** Seconds after a knock that a car still not back in a lane stays a wreck. */
const GIVE_UP = 10;
/** Loose cars kept simulating before the oldest is retired. */
const LOOSE_CAP = 14;
/** Seconds a driver stays annoyed before another bump counts again. */
const BUMP_COOLDOWN = 2;
/** Minimum seconds a knocked car must remain dynamic before it can rejoin a lane.
 * Ensures a car knocked while moving slowly has time to actually move before
 * recovering and becoming kinematic (unresponsive to further impacts). */
const MIN_DYNAMIC_TIME = 2.0;
/** Seconds with no frame after which the sim is taken to have stopped (a story ride) and following bodies are rebuilt. */
const STALE = 0.3;
/** Metres a following body may be asked to move in one frame. Further, its car has jumped and the body is rebuilt. */
const JUMP = 3;
/**
 * Metres the ground slab under a loose car reaches past its box on each side. It is laid under the car every frame,
 * centred where the car will be half a frame on, so this covers a frame's slide and a little tumble.
 */
const SLAB_MARGIN = 0.5;
/**
 * A hit costs heat only when the player's car carries more than this share of the closing speed: it drove into the
 * other car. Traffic that drives into a stopped or slower race car is knocked or wrecked all the same, at no heat.
 */
const FAULT_SHARE = 0.5;
/** m/s of the race car's own speed toward a car that makes a hit its fault whatever the other car was doing, so a head-on ram costs heat. */
const FAULT_DRIVE = 3;
/**
 * Metres the box is inset from the car's length and width. The gun tests traffic against the full box after its
 * physics ray, so the collider must sit inside it for a shot to reach the car rather than stop at its body.
 */
const INSET = 0.03;

/** What this layer needs of the traffic. */
export interface TrafficHooks {
  near(x: number, z: number, radius: number): TrafficCar[];
  seize(car: TrafficCar): void;
  retire(car: TrafficCar): void;
  release(car: TrafficCar, at: { x: number; y: number; z: number; yaw: number }): boolean;
  events: TrafficEvent[];
}
/** A box on the ground plane: centre, unit nose direction, half length and width, velocity. */
interface Box { x: number; z: number; fx: number; fz: number; hl: number; hw: number; vx: number; vz: number }
interface Bound {
  car: TrafficCar; body: RigidBody; half: { x: number; y: number; z: number };
  /** Metres from the car's ground point up to the bottom of its box. */
  lift: number;
  mode: "follow" | "knock" | "wreck";
  /** Where a following body starts this frame and where it is to end, as position and rotation. */
  from: { p: T.Vector3; q: T.Quaternion }; to: { p: T.Vector3; q: T.Quaternion };
  /** Fallback ground under a loose car. */
  slab?: RigidBody;
  /** Fault flag and rest tracking. */
  fault: boolean;
  rest: number; since: number; annoyed: number;
  /** Earliest sim time at which this knocked car may rejoin a lane. Prevents immediate
   * recovery of a car that was moving slowly before impact and stops almost immediately. */
  rejoinBlockedUntil: number;
}

export interface CollisionDiagnostic {
  type: "bump" | "knock" | "wreck";
  closing: number;
  playerVyBefore: number;
  playerVyAfter: number;
  trafficVyBefore: number;
  trafficVyAfter: number;
  contactNormalY: number;
  relativeVelocityY: number;
  wasKinematic: boolean;
  restitution: number;
  /** The traffic car this diagnostic snapshot belongs to, so post-step updates don't mix collisions. */
  car?: TrafficCar;
}

/** Last collision diagnostic, populated for debugging vertical launches. */
export const collisionDiagnostic: CollisionDiagnostic = {
  type: "bump", closing: 0, playerVyBefore: 0, playerVyAfter: 0,
  trafficVyBefore: 0, trafficVyAfter: 0, contactNormalY: 0, relativeVelocityY: 0,
  wasKinematic: true, restitution: 0, car: undefined,
};

export function createTrafficBodies(drive: CityDrive, traffic: TrafficHooks, mayhem?: (points: number, who?: Witness) => void) {
  const sim = drive.sim, world = sim.world, bound = new Map<TrafficCar, Bound>(), loose: Bound[] = [];
  // The city draws its cars nose to +Z at a heading; a body's nose is -Z.
  const flip = new T.Quaternion().setFromAxisAngle(T.Object3D.DEFAULT_UP, Math.PI), euler = new T.Euler(), q = new T.Quaternion(), p = new T.Vector3();
  let lastFrame = -Infinity, time = 0, stepMs = 0, steps = 0;
  const massOf = (t: TrafficCar) => MASS[t.type] ?? MASS_OTHER;
  const note = (type: TrafficEvent["type"], t: TrafficCar, closing: number) => {
    traffic.events.push({ type, car: t, at: { x: t.x, z: t.z }, closing });
    if (traffic.events.length > 32) traffic.events.shift();
  };
  /** The body's centre and heading for a car's pose, `ahead` seconds along its lane at its speed. Level, so it stays inside the gun's box on a hill. */
  function poseOf(b: Bound, ahead: number, out: { p: T.Vector3; q: T.Quaternion }) {
    const t = b.car, fx = Math.sin(t.yaw), fz = -Math.cos(t.yaw), s = t.speed * ahead, r = yawQuat(t.yaw);
    out.p.set(t.x + fx * s, t.y + b.lift + b.half.y, t.z + fz * s);
    out.q.set(r.x, r.y, r.z, r.w);
  }
  /** Copy a loose body's pose back onto its car, which the city draws. */
  function readBack(b: Bound) {
    const t = b.body.translation(), r = b.body.rotation();
    euler.setFromQuaternion(q.set(r.x, r.y, r.z, r.w).multiply(flip), "YXZ");
    Object.assign(b.car, { x: t.x, y: t.y - b.half.y - b.lift, z: t.z, yaw: Math.PI - euler.y, pitch: euler.x, roll: euler.z });
  }

  function bind(t: TrafficCar) {
    const d = dimensions[t.type], bike = t.type === "bike";
    // A bike's box is short and flush with the road, so the car's low slab meets it squarely and shoves it rather than vaulting it.
    const half = { x: d.width / 2 - INSET, y: bike ? 0.28 : d.height / 2 - 0.12, z: d.length / 2 - INSET };
    const b: Bound = { car: t, body: undefined as unknown as RigidBody, half, lift: bike ? 0.02 : 0.14, mode: "follow", from: { p: new T.Vector3(), q: new T.Quaternion() },
      to: { p: new T.Vector3(), q: new T.Quaternion() }, fault: false, rest: 0, since: 0, annoyed: -Infinity, rejoinBlockedUntil: 0 };
    poseOf(b, 0, b.to);
    b.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(b.to.p.x, b.to.p.y, b.to.p.z).setRotation(b.to.q)
      .setGravityScale(t.type === "bike" ? 1 : carTuning.gravity).setLinearDamping(0.35).setAngularDamping(0.5));
    world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setMass(massOf(t)).setFriction(bike ? 0.15 : 0.7).setRestitution(0)
      .setCollisionGroups(groups(CAR | SLAB, GROUND | WALL | CAR | PROP | BODY | SLAB)), b.body);
    bound.set(t, b);
    return b;
  }
  function drop(b: Bound) {
    world.removeRigidBody(b.body);
    if (b.slab) world.removeRigidBody(b.slab);
    bound.delete(b.car);
    const i = loose.indexOf(b);
    if (i >= 0) loose.splice(i, 1);
  }
  /** The car leaves its driver's hands: the same body turns dynamic, moving as the car was. */
  function loosen(b: Bound, mode: "knock" | "wreck", fault: boolean) {
    const t = b.car, fx = Math.sin(t.yaw), fz = -Math.cos(t.yaw), speed = t.speed;
    traffic.seize(t);
    if (b.mode === "follow") {
      b.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      b.body.enableCcd(true);
      b.body.setLinvel({ x: fx * speed, y: 0, z: fz * speed }, true);
      b.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      // A bike is kicked sideways out of the wheel path, away from the race car's line.
      if (t.type === "bike") {
        const c = drive.car, side = (t.x - c.pos.x) * c.right.x + (t.z - c.pos.z) * c.right.z, k = (side < 0 ? -1 : 1) * massOf(t) * BIKE_SHOVE;
        b.body.applyImpulse({ x: c.right.x * k, y: 0, z: c.right.z * k }, true);
      }
      // Separate slightly from the player so the dynamic transition does not start
      // from an overlapping position. Rapier would otherwise resolve the overlap
      // with a depenetration impulse that can launch the car vertically.
      // Nudge by translation only — horizontal, proportional to measured overlap,
      // capped at a strict maximum — so no artificial energy is added and no
      // vertical velocity is ever introduced.
      const MAX_SEP_NUDGE = 0.30;
      const SEP_FACTOR = 0.5;
      const c = drive.car;
      const race = raceBox();
      const trafficBox: Box = { x: t.x, z: t.z, fx, fz, hl: b.half.z, hw: b.half.x, vx: fx * t.speed, vz: fz * t.speed };
      const { gap } = approach(race, trafficBox);
      const overlap = Math.max(0, -gap);
      const nudge = Math.min(overlap * SEP_FACTOR, MAX_SEP_NUDGE);
      if (nudge > 0.01) {
        const dx = t.x - c.pos.x, dz = t.z - c.pos.z, d = Math.hypot(dx, dz);
        if (d > 0.01) {
          const at = b.body.translation();
          b.body.setTranslation({ x: at.x + (dx / d) * nudge, y: at.y, z: at.z + (dz / d) * nudge }, true);
        }
      }
      b.slab = sim.addMovingGround(b.half.x + SLAB_MARGIN, b.half.z + SLAB_MARGIN, true);
      placeSlab(b, 0);
      loose.push(b);
    }
    b.mode = mode; b.rest = 0; b.since = 0; b.fault ||= fault;
    b.rejoinBlockedUntil = time + MIN_DYNAMIC_TIME;
    // Past the cap the oldest wreck goes, else the oldest knock; never this one, which the caller may still push.
    while (loose.length > LOOSE_CAP) { const old = loose.find(l => l !== b && l.mode === "wreck") ?? loose.find(l => l !== b)!; drop(old); traffic.retire(old.car); }
  }
  /**
   * Ground of its own under a loose car wherever it lies, so a car knocked off the street mesh does not fall through:
   * its footprint along its heading, where it will be `dt / 2` seconds on. Only loose cars collide with it.
   */
  function placeSlab(b: Bound, dt: number) {
    const at = b.body.translation(), v = b.body.linvel();
    drive.underlay(at.x + v.x * dt / 2, at.z + v.z * dt / 2, at.y, (x, z, from) => region.groundHeight(x, z, from), true, b.slab, yawQuat(b.car.yaw));
  }
  /**
   * World-space Y interval [bottom, top] of a rotated cuboid collider, given the
   * body's world-space center Y, its rotation quaternion, the collider's local
   * Y offset from the body center, and the collider's local half-extents.
   *
   * Computes the rotated box's world-space AABB height without allocating
   * objects, using the rotation matrix's second row (world Y contributions
   * from each local axis). Handles pitch and roll so that a vehicle climbing
   * a crest or banking through a turn is tested against its true vertical
   * extent rather than a fixed axis-aligned box.
   */
  function colliderYInterval(
    bodyY: number,
    q: { x: number; y: number; z: number; w: number },
    localOffsetY: number,
    localHalf: { x: number; y: number; z: number },
  ): { bottom: number; top: number } {
    const x = q.x, y = q.y, z = q.z, w = q.w;
    const xx = x * x, zz = z * z;
    const xy = x * y, wz = w * z, yz = y * z, wx = w * x;
    // Rotation matrix row 1 (world Y from each local axis), column-major:
    // elements[1] = 2(xy + wz), elements[5] = 1 - 2(xx + zz), elements[9] = 2(yz - wx)
    const r10 = Math.abs(2 * (xy + wz));
    const r11 = Math.abs(1 - 2 * (xx + zz));
    const r12 = Math.abs(2 * (yz - wx));
    const worldHalfY = r10 * localHalf.x + r11 * localHalf.y + r12 * localHalf.z;
    // World Y of collider center = bodyY + localOffsetY * elements[5]
    const centerY = bodyY + localOffsetY * (1 - 2 * (xx + zz));
    return { bottom: centerY - worldHalfY, top: centerY + worldHalfY };
  }

  /**
   * Gap between two boxes on the ground plane and how fast it is closing, from the separating axis between them:
   * negative gap is overlap. `own` is the part of the closing speed carried by `a`'s own motion toward `b`.
   */
  function approach(a: Box, b: Box) {
    const dx = b.x - a.x, dz = b.z - a.z, rvx = b.vx - a.vx, rvz = b.vz - a.vz;
    let gap = -Infinity, closing = 0, own = 0;
    for (const [ax, az] of [[a.fx, a.fz], [-a.fz, a.fx], [b.fx, b.fz], [-b.fz, b.fx]]) {
      const along = dx * ax + dz * az, sign = along < 0 ? -1 : 1;
      const reach = a.hl * Math.abs(a.fx * ax + a.fz * az) + a.hw * Math.abs(a.fz * ax - a.fx * az) + b.hl * Math.abs(b.fx * ax + b.fz * az) + b.hw * Math.abs(b.fz * ax - b.fx * az);
      const g = Math.abs(along) - reach;
      if (g > gap) { gap = g; closing = -sign * (rvx * ax + rvz * az); own = sign * (a.vx * ax + a.vz * az); }
    }
    return { gap, closing, own };
  }
  function raceBox(): Box {
    const c = drive.car, s = c.spec, n = Math.hypot(c.forward.x, c.forward.z) || 1;
    return { x: c.pos.x, z: c.pos.z, fx: c.forward.x / n, fz: c.forward.z / n, hl: s.length / 2 - 0.05, hw: s.width / 2, vx: c.vel.x, vz: c.vel.z };
  }
  /** A loose car's box as it lies now: nose along its body's -Z. */
  function looseBox(b: Bound): Box {
    const t = b.body.translation(), r = b.body.rotation(), v = b.body.linvel();
    const fx = -2 * (r.x * r.z + r.w * r.y), fz = -(1 - 2 * (r.x * r.x + r.y * r.y)), n = Math.hypot(fx, fz) || 1;
    return { x: t.x, z: t.z, fx: fx / n, fz: fz / n, hl: b.half.z, hw: b.half.x, vx: v.x, vz: v.z };
  }
  /**
   * Something is about to meet a following car at `closing` m/s. Hard enough, and not one of the heavy vehicles, it
   * comes loose now, before the solver meets an immovable box. `fault` says the player's side did the hitting, which
   * is what costs heat. Returns whether it came loose.
   */
  function strike(b: Bound, closing: number, fault: boolean) {
    const t = b.car;
    const c = drive.car;
    const playerVyBefore = c.vel.y;
    const trafficVyBefore = b.body.linvel().y;
    if (closing < BUMP_BELOW || dimensions[t.type].mass > FIXED_ABOVE) {
      if (closing >= ANNOY_FROM && time - b.annoyed > BUMP_COOLDOWN) { b.annoyed = time; note("bump", t, closing); }
      return false;
    }
    const wreck = closing >= WRECK_FROM;
    loosen(b, wreck ? "wreck" : "knock", fault);
    if (fault) mayhem?.(wreck ? (t.chase ? 20 : 3) : KNOCK_HEAT, t.chase ? "known" : "police");
    note(wreck ? "wreck" : "knock", t, closing);
    // Capture diagnostic snapshot right after the transition.
    collisionDiagnostic.type = wreck ? "wreck" : "knock";
    collisionDiagnostic.closing = closing;
    collisionDiagnostic.playerVyBefore = playerVyBefore;
    collisionDiagnostic.playerVyAfter = c.vel.y;
    collisionDiagnostic.trafficVyBefore = trafficVyBefore;
    collisionDiagnostic.trafficVyAfter = b.body.linvel().y;
    collisionDiagnostic.wasKinematic = true;
    collisionDiagnostic.restitution = 0;
    collisionDiagnostic.car = t;
    if (Math.abs(collisionDiagnostic.trafficVyAfter) > 2 || Math.abs(collisionDiagnostic.playerVyAfter) > 2) {
      console.warn("[collision] excessive vertical velocity after strike:", {
        closing, playerVyBefore: playerVyBefore.toFixed(2), playerVyAfter: c.vel.y.toFixed(2),
        trafficVyBefore: trafficVyBefore.toFixed(2), trafficVyAfter: b.body.linvel().y.toFixed(2),
        wreck, fault,
      });
    }
    return true;
  }

  drive.beforeStep = (step, count) => {
    const started = performance.now();
    // The sim did not step for a while, as through a story ride: the cars drove on without their bodies.
    if (step === 0 && started - lastFrame > STALE * 1000) for (const b of [...bound.values()]) if (b.mode === "follow") drop(b);
    const c = drive.car, f = (step + 1) / count, race = raceBox(), knocked = loose.map(l => ({ l, box: looseBox(l) }));
    for (const b of [...bound.values()]) {
      if (b.mode !== "follow") continue;
      if (step === 0) {
        const r = b.body.translation(), o = b.body.rotation();
        b.from.p.set(r.x, r.y, r.z); b.from.q.set(o.x, o.y, o.z, o.w);
        poseOf(b, count * STEP, b.to);
        if (b.from.p.distanceTo(b.to.p) > JUMP) { drop(b); continue; }
      }
      p.lerpVectors(b.from.p, b.to.p, f); q.slerpQuaternions(b.from.q, b.to.q, f);
      // Predict contact with the race car, and with the cars it has knocked loose, before the solver sees it.
      const t = b.car, d = dimensions[t.type], fx = Math.sin(t.yaw), fz = -Math.cos(t.yaw), spots = t.type === "bike" ? [0] : [-d.length * 0.27, d.length * 0.27];
      const box: Box = { x: p.x, z: p.z, fx, fz, hl: b.half.z, hw: b.half.x, vx: fx * t.speed, vz: fz * t.speed };
      let struck = false;
      // Fast approaches look further ahead (never under the fixed lookahead); gentle taps keep it, so they stay bumps.
      const rel = Math.hypot(c.vel.x - box.vx, c.vel.z - box.vz), look = rel >= BUMP_BELOW ? Math.max(LOOKAHEAD, (rel * STEP * LOOKAHEAD_STEPS + LOOKAHEAD_PAD) / rel) : LOOKAHEAD;
      if (spots.some(o => sweeps(c, p.x + fx * o, t.y, p.z + fz * o, d.width * 0.6, d.height, look))) {
        // Vertical interval overlap with rotation-aware world-space AABBs.
        // Only treat as a horizontal car-to-car collision when the vehicles'
        // actual vertical extents intersect (with tolerance). A large height
        // mismatch (one car on a curb, the other on the road) would produce a
        // mostly-vertical contact normal and launch vehicles — skip the strike
        // in that case, preserving legitimate collisions on slopes and when
        // vehicles are pitched or rolled.
        const qPlayer = c.body.rotation();
        const playerMain = colliderYInterval(c.pos.y, qPlayer, 0.12, {
          x: c.spec.width / 2, y: 0.32, z: c.spec.length / 2 - 0.05,
        });
        const playerBumper = colliderYInterval(c.pos.y, qPlayer, 0.28, {
          x: c.spec.width / 2 - 0.1, y: 0.22, z: c.spec.length / 2 - 0.15,
        });
        const playerBottom = Math.min(playerMain.bottom, playerBumper.bottom);
        const playerTop = Math.max(playerMain.top, playerBumper.top);

        const qTraffic = b.body.rotation();
        const trafficPos = b.body.translation();
        const traffic = colliderYInterval(trafficPos.y, qTraffic, 0, b.half);

        const VERTICAL_TOLERANCE = 0.15;
        const verticalOverlap =
          playerTop >= traffic.bottom - VERTICAL_TOLERANCE &&
          traffic.top >= playerBottom - VERTICAL_TOLERANCE;
        const { gap, closing, own } = approach(race, box);
        if (verticalOverlap && gap - Math.max(0, closing) * look < CONTACT_GAP) {
          struck = strike(b, closing, own > closing * FAULT_SHARE || own >= FAULT_DRIVE);
          if (!struck) drive.held();
        }
      }
      for (const { l, box: other } of knocked) {
        if (struck || Math.abs(l.car.y - t.y) > 2.6 || (other.x - p.x) ** 2 + (other.z - p.z) ** 2 > 100) continue;
        // Vertical interval overlap between the two dynamic bodies, rotation-aware.
        const qL = l.body.rotation();
        const lPos = l.body.translation();
        const lInterval = colliderYInterval(lPos.y, qL, 0, l.half);
        const qT = b.body.rotation();
        const tPos = b.body.translation();
        const tInterval = colliderYInterval(tPos.y, qT, 0, b.half);
        const VERTICAL_TOLERANCE = 0.15;
        const verticalOverlap =
          lInterval.top >= tInterval.bottom - VERTICAL_TOLERANCE &&
          tInterval.top >= lInterval.bottom - VERTICAL_TOLERANCE;
        if (!verticalOverlap) continue;
        // A car the player set loose, sliding into this one, passes the blame on; one this car drives into does not.
        const { gap, closing, own } = approach(other, box);
        if (gap - Math.max(0, closing) * LOOKAHEAD < CONTACT_GAP) struck = strike(b, closing, l.fault && own > closing * FAULT_SHARE);
      }
      if (!struck) { b.body.setNextKinematicTranslation(p); b.body.setNextKinematicRotation(q); }
    }
    stepMs += performance.now() - started; steps++;
  };

  return {
    /** Following, knocked and wrecked bodies, and the hook's total cost in ms over all the steps it has run. */
    counts: () => ({ follow: bound.size - loose.length, knocked: loose.filter(b => b.mode === "knock").length, wrecks: loose.filter(b => b.mode === "wreck").length, hookMs: stepMs, steps }),
    /** The bodies by car, for browser checks. */
    bound,
    forget(t:TrafficCar){const b=bound.get(t);if(b)drop(b);},
    /** A car is wrecked outright, as by a shot: the body it has, or a new one, comes loose and is returned. */
    wreck(t: TrafficCar) {
      const b = bound.get(t) ?? bind(t);
      if (b.mode === "follow") mayhem?.(t.chase ? 20 : 3, t.chase ? "known" : "police");
      loosen(b, "wreck", true);
      note("wreck", t, 0);
      return b.body;
    },
    update(dt: number) {
      lastFrame = performance.now(); time += dt;
      const c = drive.car;
      for (const b of [...bound.values()]) {
        const far = Math.hypot(b.car.x - c.pos.x, b.car.z - c.pos.z);
        if (b.mode === "follow") { if (b.car.done || b.car.seized || far > DROP_RADIUS) drop(b); continue; }
        readBack(b);
        const at = b.body.translation();
        if (b.car.done || far > 230 || at.y < c.pos.y - 25) { drop(b); traffic.retire(b.car); continue; }
        placeSlab(b, dt);
        // Post-step diagnostic: track vertical velocity of loose bodies (knock and wreck).
        const v = b.body.linvel(), w = b.body.angvel(), r = b.body.rotation(), up = 1 - 2 * (r.x * r.x + r.z * r.z);
        if (Math.abs(v.y) > 1 && collisionDiagnostic.car === b.car) {
          collisionDiagnostic.trafficVyAfter = v.y;
          collisionDiagnostic.playerVyAfter = c.vel.y;
          if (Math.abs(v.y) > 3) {
            console.warn("[collision] loose body vertical velocity after step:", {
              vy: v.y.toFixed(2), ay: at.y.toFixed(2), mode: b.mode, since: b.since.toFixed(2),
              playerVy: c.vel.y.toFixed(2),
            });
          }
        }
        if (b.mode !== "knock") continue;
        b.since += dt;
        // Extend the minimum dynamic period if the car is still moving from an impact.
        // A subsequent meaningful collision before recovery keeps the car dynamic and
        // responsive to further impacts instead of snapping back to kinematic (immovable).
        if (Math.hypot(v.x, v.z) > REST_SPEED) {
          b.rejoinBlockedUntil = time + MIN_DYNAMIC_TIME;
        }
        b.rest = Math.hypot(v.x, v.y, v.z) < REST_SPEED && Math.hypot(w.x, w.y, w.z) < REST_SPIN && up > Math.cos(UPRIGHT) ? b.rest + dt : 0;
        if (b.rest > REST_SECONDS && far > REJOIN_CLEAR && time > b.rejoinBlockedUntil && traffic.release(b.car, b.car)) {
          // Back in its driver's hands: kinematic again, eased from where it lies onto the lane next frame.
          b.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
          b.body.enableCcd(false);
          world.removeRigidBody(b.slab!); b.slab = undefined;
          loose.splice(loose.indexOf(b), 1);
          b.mode = "follow"; b.fault = false;
          note("rejoin", b.car, 0);
        } else if (b.since > GIVE_UP) b.mode = "wreck";
      }
      const near = traffic.near(c.pos.x, c.pos.z, BIND_RADIUS).sort((a, b) => Math.hypot(a.x - c.pos.x, a.z - c.pos.z) - Math.hypot(b.x - c.pos.x, b.z - c.pos.z));
      let following = bound.size - loose.length;
      for (const t of near) {
        if (following >= MAX_BODIES) break;
        if (bound.has(t)) continue;
        // Not inside the race car, as after a teleport: it waits until the car has moved off.
        const b = bind(t);
        const fx = Math.sin(t.yaw), fz = -Math.cos(t.yaw);
        if (approach(raceBox(), { x: t.x, z: t.z, fx, fz, hl: b.half.z, hw: b.half.x, vx: 0, vz: 0 }).gap < 0.3) { drop(b); continue; }
        following++;
      }
    },
    dispose() { drive.beforeStep = undefined; for (const b of [...bound.values()]) drop(b); },
  };
}
