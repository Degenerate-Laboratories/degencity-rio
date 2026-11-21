// Fixed-step combat simulation. Rapier owns movement, cover, shot occlusion, hit zones and the death settle,
// so every system answers from one physics scene. Rendering reads interpolated state and drains `events`.
import RAPIER, { type Collider, type ImpulseJoint, type KinematicCharacterController, type RigidBody } from "@dimforge/rapier3d-compat";
import { opponentSpawn, playerSpawn, posts, props, solids, type Surface } from "./court";

export const STEP = 1 / 60;
export type V3 = { x: number; y: number; z: number };
export type Quat = { x: number; y: number; z: number; w: number };
export type Zone = "head" | "chest" | "pelvis" | "arm" | "leg";
export type ShotResult = "miss" | "blocked" | "hit" | "kill" | "spent";
export type OpponentMode = "active" | "passive";

/** One hit-zone body. It follows a bone while the actor lives and becomes a ragdoll link at death. */
export interface Segment {
  zone: Zone;
  parent: number;
  shape: "capsule" | "box" | "ball";
  radius: number;
  length: number;
  box?: readonly [number, number, number];
  /** Unit direction to the child joint in the bone's own frame. */
  dir: V3;
  /** Limbs and spine bend on one axis with a human range, so the settle never folds the body in half. */
  hinge?: "knee" | "elbow" | "hip" | "spine" | "neck";
}

export interface StepInput {
  moveX: number; moveZ: number;
  yaw: number; pitch: number;
  sprint: boolean; crouch: boolean; aim: boolean;
  /** Edges. The simulation buffers them briefly so a press just before it is allowed still counts. */
  jump: boolean; fire: boolean; reload: boolean;
  /** Camera position for the shot ray and how far along it the ray starts (third person skips to the player). */
  aimOrigin: V3; aimSkip: number;
}

export type SimEvent =
  | { type: "shot"; by: "player" | "opponent"; from: V3; to: V3; dir: V3; normal: V3 | null; surface: Surface | null; result: ShotResult; zone?: Zone }
  | { type: "dry" } | { type: "reload"; empty: boolean } | { type: "reloadCommit" }
  | { type: "footstep"; by: "player" | "opponent"; surface: Surface; at: V3; loud: number }
  | { type: "jump" } | { type: "land"; speed: number }
  | { type: "hurt"; amount: number; dir: V3 } | { type: "down" }
  | { type: "flinch"; zone: Zone; dir: V3; point: V3; lethal: boolean }
  | { type: "ragdoll" } | { type: "settled" } | { type: "whiz"; at: V3 }
  | { type: "aimKick"; pitch: number; yaw: number };

export const tuning = {
  walk: 4.6, sprint: 6.8, crouch: 2, adsMove: 0.55, backMove: 0.85,
  accel: 10, friction: 6, stopSpeed: 2.5, airAccel: 12, airCap: 0.9, gravity: 20, jump: 6.2,
  fireInterval: 60 / 420, magazine: 15, reload: 1.35, reloadEmpty: 1.75, reloadCommit: 0.8,
  adsTime: 0.16, sprintOut: 0.1, recoil: 1,
  /** Seconds of authored fall before physics takes the body. */
  deathBlend: 0.24,
  /** Scales the opponent's aim error. Lower is deadlier. */
  opponentError: 1,
};
export const tuningDefaults = { ...tuning };

const radius = 0.35, standHeight = 1.8, crouchHeight = 1.2;
/** The character controller rests this far off every surface. Feet positions are reported without it. */
const skin = 0.02;
export const eyeStand = 1.65, eyeCrouch = 1.1;
const WORLD = 1, PLAYER = 2, ACTOR = 4, HIT = 8, RAGDOLL = 16, DEBRIS = 32, QUERY = 64;
const groups = (member: number, filter: number) => (member << 16) | filter;
const deg = Math.PI / 180;
const identity: Quat = { x: 0, y: 0, z: 0, w: 1 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: V3, b: V3, s = 1): V3 => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V3, b: V3): V3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const length = (a: V3) => Math.hypot(a.x, a.y, a.z);
const unit = (a: V3): V3 => { const l = length(a) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
const qmul = (a: Quat, b: Quat): Quat => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});
const qinv = (q: Quat): Quat => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
const qrot = (q: Quat, v: V3): V3 => {
  const t = cross(q, v); t.x *= 2; t.y *= 2; t.z *= 2;
  const u = cross(q, t);
  return { x: v.x + q.w * t.x + u.x, y: v.y + q.w * t.y + u.y, z: v.z + q.w * t.z + u.z };
};
/** Shortest rotation taking +Y onto a unit direction. */
function fromY(d: V3): Quat {
  if (d.y < -0.9999) return { x: 1, y: 0, z: 0, w: 0 };
  const q = { x: d.z, y: 0, z: -d.x, w: 1 + d.y }, l = Math.hypot(q.x, q.z, q.w);
  return { x: q.x / l, y: 0, z: q.z / l, w: q.w / l };
}
const yawQuat = (yaw: number): Quat => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
export const heading = (yaw: number, pitch = 0): V3 => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
const yawTo = (d: V3) => Math.atan2(-d.x, -d.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const zoneDamage: Record<Zone, number> = { head: 3, chest: 1, pelvis: 1, arm: 0.7, leg: 0.8 };
type OppState = "idle" | "duck" | "rise" | "fire" | "move" | "stagger" | "reload" | "dead";
interface RigLink { body: RigidBody; collider: Collider; localPos: V3; localRot: Quat; rot0: Quat; vel: V3; spin: V3; }
const debrisCount = 13;

export class CombatSim {
  readonly world: RAPIER.World;
  readonly events: SimEvent[] = [];
  mode: OpponentMode = "active";
  time = 0;
  private rng = mulberry(7);
  private readonly surfaces = new Map<number, Surface>();
  private readonly controller: KinematicCharacterController;
  private readonly playerBody: RigidBody;
  private readonly playerCollider: Collider;
  private readonly oppBody: RigidBody;
  private readonly oppCollider: Collider;
  private readonly stand = new RAPIER.Capsule(standHeight / 2 - radius, radius);
  private readonly crouchShape = new RAPIER.Capsule(crouchHeight / 2 - radius, radius);
  private readonly cameraProbe = new RAPIER.Ball(0.16);
  private readonly links: RigLink[] = [];
  private readonly zoneOf = new Map<number, number>();
  private joints: ImpulseJoint[] = [];
  /** Interpolation snapshots, seven floats per ragdoll link: position then world bone rotation. */
  readonly rigPrev: Float32Array;
  readonly rigNow: Float32Array;
  private readonly rigTarget: Float32Array;
  private rigPosed = false;
  readonly debris: { body: RigidBody; prev: Float32Array; now: Float32Array; live: boolean }[] = [];
  private nextBrass = 0;
  private lastPitch = 0;

  readonly player = {
    pos: { ...playerSpawn } as V3, prev: { ...playerSpawn } as V3, vel: { x: 0, y: 0, z: 0 },
    grounded: true, crouched: false, sprinting: false, aim: 0, health: 100, down: false,
    ammo: tuning.magazine, reloadT: 0, reloadDur: 0, reloadEmpty: false, committed: false, cooldown: 0, raise: 0,
    bloom: 0, sinceShot: 9, sinceHurt: 9, stride: 0, air: 0, jumpBuffer: 0, fireBuffer: 0, stepRise: 0,
    recoil: { pitch: 0, yaw: 0, pendPitch: 0, pendYaw: 0, shots: 0, returning: true },
  };

  readonly opp = {
    pos: { ...opponentSpawn } as V3, prev: { ...opponentSpawn } as V3, vel: { x: 0, y: 0, z: 0 }, yaw: opponentSpawn.yaw,
    hp: 100, state: "idle" as OppState, t: 0, post: 0, path: [] as number[], crouched: false, aim: false, alert: false,
    sees: false, notice: 0, track: 0, lost: 0, burst: 0, shotT: 0, peeks: 0, ammo: 12, sinceHit: 9, strafe: 1, strafeT: 0,
    stride: 0, fired: 0, dead: false, deadT: 0, ragdoll: false, settled: false, calm: 0,
    kill: null as null | { link: number; dir: V3; point: V3 },
  };

  readonly stats = { shots: 0, hits: 0, head: 0, blocked: 0, misses: 0, spent: 0, kills: 0, firstShot: -1, killTime: -1, taken: 0, last: "—" };

  static async create(segments: Segment[]) {
    await RAPIER.init();
    return new CombatSim(segments);
  }

  private readonly segments: Segment[];

  private constructor(segments: Segment[]) {
    this.segments = segments;
    const world = this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = STEP;
    world.numSolverIterations = 8;
    const all = groups(WORLD, 0xffff);
    for (const s of solids) {
      if (s.trim) continue;
      const desc = RAPIER.ColliderDesc.cuboid(s.size[0] / 2, s.size[1] / 2, s.size[2] / 2).setTranslation(...s.at).setCollisionGroups(all);
      if (s.tilt) desc.setRotation({ x: Math.sin(s.tilt / 2), y: 0, z: 0, w: Math.cos(s.tilt / 2) });
      this.surfaces.set(world.createCollider(desc).handle, s.surface);
    }
    for (const p of props) {
      if (!p.box && !p.cylinder) continue;
      const half = p.box ? p.box[1] : p.cylinder![1];
      const desc = (p.box ? RAPIER.ColliderDesc.cuboid(...p.box) : RAPIER.ColliderDesc.cylinder(p.cylinder![1], p.cylinder![0]))
        .setTranslation(p.at[0], p.at[1] + half, p.at[2]).setRotation(yawQuat(p.yaw ?? 0)).setCollisionGroups(all);
      this.surfaces.set(world.createCollider(desc).handle, p.surface);
    }

    this.controller = world.createCharacterController(skin);
    this.controller.setMaxSlopeClimbAngle(50 * deg);
    this.controller.setMinSlopeSlideAngle(55 * deg);
    this.controller.enableSnapToGround(0.35);
    this.playerBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.playerCollider = world.createCollider(
      RAPIER.ColliderDesc.capsule(standHeight / 2 - radius, radius).setCollisionGroups(groups(PLAYER, WORLD | ACTOR | QUERY)), this.playerBody);
    this.oppBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.oppCollider = world.createCollider(
      RAPIER.ColliderDesc.capsule(standHeight / 2 - 0.33, 0.33).setCollisionGroups(groups(ACTOR, WORLD | PLAYER)), this.oppBody);

    for (const [index, s] of segments.entries()) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -20 - index, 0));
      const localPos = { x: s.dir.x * s.length / 2, y: s.dir.y * s.length / 2, z: s.dir.z * s.length / 2 };
      const localRot = s.shape === "capsule" ? fromY(s.dir) : identity;
      const desc = s.shape === "ball" ? RAPIER.ColliderDesc.ball(s.radius)
        : s.shape === "box" ? RAPIER.ColliderDesc.cuboid(...s.box!)
        : RAPIER.ColliderDesc.capsule(Math.max(0.01, s.length / 2 - s.radius * 0.5), s.radius);
      const collider = world.createCollider(
        desc.setTranslation(localPos.x, localPos.y, localPos.z).setRotation(localRot).setDensity(1000).setFriction(0.9).setRestitution(0.05)
          .setCollisionGroups(groups(HIT, QUERY)), body);
      this.zoneOf.set(collider.handle, index);
      this.surfaces.set(collider.handle, "body");
      this.links.push({ body, collider, localPos, localRot, rot0: identity, vel: { x: 0, y: 0, z: 0 }, spin: { x: 0, y: 0, z: 0 } });
    }
    this.rigPrev = new Float32Array(segments.length * 7);
    this.rigNow = new Float32Array(segments.length * 7);
    this.rigTarget = new Float32Array(segments.length * 7);

    // Twelve casings and one dropped magazine share a small pool of real bodies.
    for (let i = 0; i < debrisCount; i++) {
      const magazine = i === debrisCount - 1;
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(i, -40, 0).setCcdEnabled(true).setAngularDamping(1.2));
      world.createCollider((magazine ? RAPIER.ColliderDesc.cuboid(0.012, 0.055, 0.02) : RAPIER.ColliderDesc.cylinder(0.011, 0.006))
        .setDensity(magazine ? 1800 : 6000).setRestitution(0.42).setFriction(0.7).setCollisionGroups(groups(DEBRIS, WORLD)), body);
      body.sleep();
      this.debris.push({ body, prev: new Float32Array(7), now: new Float32Array(7), live: false });
    }
    this.reset();
  }

  destroy() {
    this.world.removeCharacterController(this.controller);
    this.world.free();
  }

  // ───── reset ─────

  reset(seed = 7) {
    const p = this.player, o = this.opp;
    this.rng = mulberry(seed);
    this.time = 0;
    this.events.length = 0;
    for (const joint of this.joints) this.world.removeImpulseJoint(joint, false);
    this.joints = [];
    for (const link of this.links) {
      link.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, false);
      link.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      link.body.setAngvel({ x: 0, y: 0, z: 0 }, false);
      link.collider.setTranslationWrtParent(link.localPos);
      link.collider.setRotationWrtParent(link.localRot);
      link.collider.setCollisionGroups(groups(HIT, QUERY));
    }
    this.rigPosed = false;
    for (const [i, d] of this.debris.entries()) {
      d.live = false;
      d.body.setTranslation({ x: i, y: -40, z: 0 }, false);
      d.body.sleep();
    }
    Object.assign(p, {
      pos: { ...playerSpawn }, prev: { ...playerSpawn }, vel: { x: 0, y: 0, z: 0 }, grounded: true, crouched: false, sprinting: false,
      aim: 0, health: 100, down: false, ammo: tuning.magazine, reloadT: 0, reloadDur: 0, reloadEmpty: false, committed: false, cooldown: 0,
      raise: 0, bloom: 0, sinceShot: 9, sinceHurt: 9, stride: 0, air: 0, jumpBuffer: 0, fireBuffer: 0, stepRise: 0,
      recoil: { pitch: 0, yaw: 0, pendPitch: 0, pendYaw: 0, shots: 0, returning: true },
    });
    this.playerCollider.setShape(this.stand);
    this.playerBody.setTranslation({ x: p.pos.x, y: p.pos.y + standHeight / 2 + skin, z: p.pos.z }, false);
    Object.assign(o, {
      pos: { ...opponentSpawn }, prev: { ...opponentSpawn }, vel: { x: 0, y: 0, z: 0 }, yaw: opponentSpawn.yaw, hp: 100, state: "idle",
      t: 2.5, post: 0, path: [], crouched: false, aim: false, alert: false, sees: false, notice: 0, track: 0, lost: 0, burst: 0, shotT: 0,
      peeks: 0, ammo: 12, sinceHit: 9, strafe: 1, strafeT: 0, stride: 0, fired: 0, dead: false, deadT: 0, ragdoll: false, settled: false,
      calm: 0, kill: null,
    });
    this.oppCollider.setEnabled(true);
    this.oppBody.setTranslation({ x: o.pos.x, y: o.pos.y + standHeight / 2 + skin, z: o.pos.z }, false);
    Object.assign(this.stats, { shots: 0, hits: 0, head: 0, blocked: 0, misses: 0, spent: 0, kills: 0, firstShot: -1, killTime: -1, taken: 0, last: "—" });
    this.lastPitch = 0;
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  // ───── queries used by the presentation layer ─────

  get eyeHeight() { return this.player.crouched ? eyeCrouch : eyeStand; }
  get reloadProgress() { return this.player.reloadDur ? 1 - this.player.reloadT / this.player.reloadDur : 0; }
  get playerSpeed() { return Math.hypot(this.player.vel.x, this.player.vel.z); }
  /** Half angle of the shot cone in degrees for the next round. */
  get spread() {
    const p = this.player;
    return (lerp(1.5, 0.1, p.aim) + p.bloom * lerp(1, 0.4, p.aim) + this.playerSpeed / tuning.walk * lerp(1.32, 0.6, p.aim) + (p.grounded ? 0 : lerp(3, 2, p.aim)))
      * (p.crouched ? 0.8 : 1);
  }

  /** Fraction of the way from `from` to `to` a camera-sized ball can travel before the court stops it. */
  sweepCamera(from: V3, to: V3) {
    const hit = this.world.castShape(from, identity, sub(to, from), this.cameraProbe, 0, 1, true, undefined, groups(QUERY, WORLD));
    return hit ? Math.max(0, hit.time_of_impact) : 1;
  }

  /** The court surface under a point, for footsteps and debris sounds. */
  surfaceBelow(at: V3): Surface {
    const hit = this.world.castRay(new RAPIER.Ray({ x: at.x, y: at.y + 0.3, z: at.z }, { x: 0, y: -1, z: 0 }), 1.2, true, undefined, groups(QUERY, WORLD));
    return (hit && this.surfaces.get(hit.collider.handle)) || "concrete";
  }

  /** The animated pose of one hit-zone bone. Call for every link each frame while the actor lives. */
  poseLink(index: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number) {
    this.rigTarget.set([x, y, z, qx, qy, qz, qw], index * 7);
    if (index === this.links.length - 1) this.rigPosed = true;
  }

  /** Places the player's feet for a drill or a capture. */
  movePlayer(x: number, y: number, z: number) {
    const height = this.player.crouched ? crouchHeight : standHeight;
    this.playerBody.setTranslation({ x, y: y + height / 2 + skin, z }, true);
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  spawnDebris(magazine: boolean, at: V3, rot: Quat, vel: V3, spin: V3) {
    const index = magazine ? debrisCount - 1 : this.nextBrass++ % (debrisCount - 1);
    const d = this.debris[index];
    d.body.setTranslation(at, true);
    d.body.setRotation(rot, true);
    d.body.setLinvel(vel, true);
    d.body.setAngvel(spin, true);
    d.live = true;
    d.prev.set([at.x, at.y, at.z, rot.x, rot.y, rot.z, rot.w]);
    d.now.set(d.prev);
    return index;
  }

  // ───── step ─────

  step(input: StepInput) {
    this.time += STEP;
    this.stepPlayer(input);
    this.stepOpponent();
    if (this.rigPosed && !this.opp.ragdoll) this.followPose();
    this.world.step();
    this.afterStep();
  }

  private stepPlayer(input: StepInput) {
    const p = this.player, dt = STEP;
    p.prev = { ...p.pos };
    p.sinceShot += dt; p.sinceHurt += dt;
    p.cooldown = Math.max(0, p.cooldown - dt);
    p.raise = Math.max(0, p.raise - dt);
    p.jumpBuffer = input.jump ? 0.12 : Math.max(0, p.jumpBuffer - dt);
    p.fireBuffer = input.fire ? 0.14 : Math.max(0, p.fireBuffer - dt);
    this.stepRecoil(input);
    if (p.down) {
      // A downed player keeps falling and sliding to rest, and takes no input.
      input = { ...input, moveX: 0, moveZ: 0, sprint: false, jump: false, fire: false, reload: false, aim: false, crouch: true };
      p.jumpBuffer = p.fireBuffer = 0;
    } else if (p.sinceHurt > 5) p.health = Math.min(100, p.health + 14 * dt);

    // Stance. Standing needs head room.
    if (input.crouch !== p.crouched) {
      const centre = { x: p.pos.x, y: p.pos.y + standHeight / 2 + skin + 0.02, z: p.pos.z };
      const blocked = !input.crouch && this.world.intersectionWithShape(centre, identity, this.stand, undefined, groups(PLAYER, WORLD | ACTOR), this.playerCollider);
      if (!blocked) {
        // The capsule changes height around the feet.
        p.crouched = input.crouch;
        this.playerCollider.setShape(p.crouched ? this.crouchShape : this.stand);
        this.playerBody.setTranslation({ x: p.pos.x, y: p.pos.y + (p.crouched ? crouchHeight : standHeight) / 2 + skin, z: p.pos.z }, true);
        this.world.propagateModifiedBodyPositionsToColliders();
      }
    }
    const height = p.crouched ? crouchHeight : standHeight;

    const wantsAim = input.aim && !p.reloadT;
    const moving = Math.hypot(input.moveX, input.moveZ) > 0.1;
    const wasSprinting = p.sprinting;
    p.sprinting = input.sprint && !p.crouched && !wantsAim && input.moveZ > 0.5 && p.grounded && !p.fireBuffer && !p.reloadT;
    if (wasSprinting && !p.sprinting) p.raise = tuning.sprintOut;
    p.aim = clamp(p.aim + (wantsAim && !p.sprinting ? dt / tuning.adsTime : -dt * 1.3 / tuning.adsTime), 0, 1);

    // Quake-style ground friction and acceleration.
    const f = heading(input.yaw), r = { x: -f.z, y: 0, z: f.x };
    let wish = { x: f.x * input.moveZ + r.x * input.moveX, y: 0, z: f.z * input.moveZ + r.z * input.moveX };
    const wishLength = Math.hypot(wish.x, wish.z);
    if (wishLength > 1) wish = { x: wish.x / wishLength, y: 0, z: wish.z / wishLength };
    let cap = p.crouched ? tuning.crouch : p.sprinting ? tuning.sprint : tuning.walk;
    cap *= lerp(1, tuning.adsMove, p.aim) * (input.moveZ < -0.5 ? tuning.backMove : 1);
    if (p.grounded) {
      const speed = Math.hypot(p.vel.x, p.vel.z);
      if (speed > 0) {
        const keep = Math.max(0, speed - Math.max(speed, tuning.stopSpeed) * tuning.friction * dt) / speed;
        p.vel.x *= keep; p.vel.z *= keep;
      }
    }
    if (moving) {
      const limit = p.grounded ? cap : Math.min(cap, tuning.airCap);
      const gain = Math.min((p.grounded ? tuning.accel : tuning.airAccel) * cap * dt, limit - (p.vel.x * wish.x + p.vel.z * wish.z));
      if (gain > 0) { p.vel.x += wish.x * gain; p.vel.z += wish.z * gain; }
    }

    p.air = p.grounded ? 0 : p.air + dt;
    if (p.jumpBuffer && p.air < 0.15 && p.vel.y <= 0.01 && !p.crouched) {
      p.vel.y = tuning.jump; p.jumpBuffer = 0; p.air = 1; p.grounded = false;
      this.events.push({ type: "jump" });
    } else if (p.grounded) p.vel.y = 0;
    else p.vel.y -= tuning.gravity * dt;

    const from = this.playerBody.translation();
    const want = { x: p.vel.x * dt, y: p.vel.y * dt, z: p.vel.z * dt };
    this.controller.computeColliderMovement(this.playerCollider, want, undefined, groups(PLAYER, WORLD | ACTOR));
    let moved = this.controller.computedMovement();
    const wasGrounded = p.grounded, fall = -p.vel.y;
    p.grounded = this.controller.computedGrounded() && p.vel.y <= 0;
    const wanted = Math.hypot(want.x, want.z);
    if (wasGrounded && p.grounded && wanted > 1e-4 && Math.hypot(moved.x, moved.z) < wanted * 0.8) {
      // A blocked walk retries as up, across and down. Narrow stair treads defeat the controller's own autostep.
      const probe = (at: V3, delta: V3) => {
        this.playerBody.setTranslation(at, false);
        this.world.propagateModifiedBodyPositionsToColliders();
        this.controller.computeColliderMovement(this.playerCollider, delta, undefined, groups(PLAYER, WORLD | ACTOR));
        return add(at, this.controller.computedMovement());
      };
      const raised = probe(from, { x: 0, y: 0.4, z: 0 });
      const across = probe(raised, { x: want.x, y: 0, z: want.z });
      const landed = probe(across, { x: 0, y: from.y - raised.y - 0.05, z: 0 });
      const gained = Math.hypot(landed.x - from.x, landed.z - from.z);
      if (this.controller.computedGrounded() && landed.y > from.y + 0.03 && gained > Math.hypot(moved.x, moved.z) + wanted * 0.2) moved = sub(landed, from);
      this.playerBody.setTranslation(from, false);
      this.world.propagateModifiedBodyPositionsToColliders();
    }
    const centre = { x: from.x + moved.x, y: from.y + moved.y, z: from.z + moved.z };
    this.playerBody.setNextKinematicTranslation(centre);
    p.pos = { x: centre.x, y: centre.y - height / 2 - skin, z: centre.z };
    // A wall that stopped the capsule also takes the speed, so the player never stores momentum against it.
    if (Math.abs(moved.x - want.x) > 1e-4) p.vel.x = moved.x / dt;
    if (Math.abs(moved.z - want.z) > 1e-4) p.vel.z = moved.z / dt;
    if (p.vel.y > 0 && moved.y < want.y * 0.5) p.vel.y = 0;
    // The camera eases over a stair rise instead of snapping with the capsule.
    const rise = p.pos.y - p.prev.y;
    p.stepRise = wasGrounded && p.grounded && rise > 0.04 ? rise : 0;
    if (!wasGrounded && p.grounded && fall > 2) this.events.push({ type: "land", speed: fall });

    if (p.grounded) {
      p.stride += Math.hypot(moved.x, moved.z);
      const stride = p.crouched ? 1.1 : p.sprinting ? 2 : 1.6;
      if (p.stride >= stride / 2) {
        p.stride = 0;
        this.events.push({ type: "footstep", by: "player", surface: this.surfaceBelow(p.pos), at: p.pos, loud: p.crouched ? 0.25 : p.sprinting ? 0.9 : 0.55 });
      }
    }

    this.stepWeapon(input, moving);
  }

  private stepRecoil(input: StepInput) {
    const r = this.player.recoil, p = this.player, dt = STEP;
    const ease = 1 - Math.exp(-38 * dt);
    r.pitch += r.pendPitch * ease; r.pendPitch *= 1 - ease;
    r.yaw += r.pendYaw * ease; r.pendYaw *= 1 - ease;
    // Pulling down against the climb spends the part that would have returned by itself.
    const pulled = Math.min(Math.max(0, this.lastPitch - input.pitch), Math.max(0, r.pitch));
    if (pulled > 0) { r.pitch -= pulled; this.events.push({ type: "aimKick", pitch: pulled, yaw: 0 }); }
    this.lastPitch = input.pitch + pulled;
    if (p.sinceShot > Math.max(0.12, 1.2 * tuning.fireInterval)) {
      if (!r.returning) {
        // A single tap returns to the point of aim. A string keeps part of its climb.
        r.returning = true;
        const keep = r.shots <= 1 ? 0 : 1 - lerp(0.9, 0.5, Math.min(1, (r.shots - 1) / 9));
        const pitch = (r.pitch + r.pendPitch) * keep, yaw = (r.yaw + r.pendYaw) * keep;
        r.pitch -= pitch; r.yaw -= yaw;
        if (keep) { this.events.push({ type: "aimKick", pitch, yaw }); this.lastPitch += pitch; }
        r.shots = 0;
      }
      const decay = Math.exp(-10 * dt);
      r.pitch *= decay; r.yaw *= decay;
    }
  }

  private stepWeapon(input: StepInput, moving: boolean) {
    const p = this.player, dt = STEP;
    if (p.sinceShot > 0.1 + tuning.fireInterval) p.bloom = Math.max(0, p.bloom - 8 * dt);
    if (p.reloadT) {
      p.reloadT = Math.max(0, p.reloadT - dt);
      if (!p.committed && this.reloadProgress >= tuning.reloadCommit) {
        p.committed = true;
        p.ammo = tuning.magazine + (p.reloadEmpty ? 0 : 1);
        this.events.push({ type: "reloadCommit" });
      }
      return;
    }
    if (p.down) return;
    const startReload = () => {
      p.reloadEmpty = p.ammo === 0;
      p.reloadDur = p.reloadT = p.reloadEmpty ? tuning.reloadEmpty : tuning.reload;
      p.committed = false; p.fireBuffer = 0;
      this.events.push({ type: "reload", empty: p.reloadEmpty });
    };
    if (input.reload && p.ammo <= tuning.magazine) return startReload();
    if (!p.fireBuffer || p.cooldown || p.raise || p.sprinting) return;
    p.fireBuffer = 0;
    if (!p.ammo) {
      this.events.push({ type: "dry" });
      return startReload();
    }

    // The shot uses the bloom from before it, so a first shot is honest.
    p.ammo--; p.cooldown = tuning.fireInterval;
    const spread = this.spread * deg;
    p.bloom = Math.min(3, p.bloom + 0.6);
    const r = p.recoil, i = r.shots;
    const cone = Math.tan(spread) * this.rng() ** 0.65, around = this.rng() * Math.PI * 2;
    const yaw = input.yaw + r.yaw, pitch = input.pitch + r.pitch;
    const forward = heading(yaw, pitch), side = { x: -heading(yaw).z, y: 0, z: heading(yaw).x }, up = cross(side, forward);
    const dir = unit(add(add(forward, side, Math.cos(around) * cone), up, Math.sin(around) * cone));
    this.resolvePlayerShot(input, dir);

    const shape = i === 0 ? 1 : i <= 5 ? 1 + 0.04 * i : 1.1;
    const stance = (p.crouched ? 0.85 : 1) * (moving ? 1.15 : 1) * (p.grounded ? 1 : 1.5) * tuning.recoil;
    r.pendPitch += shape * (1 + (this.rng() * 2 - 1) * 0.15) * lerp(1.45, 1, p.aim) * stance * deg;
    r.pendYaw -= (0.1 + 0.08 * Math.sin(Math.PI * 2 * i / 5) + (this.rng() * 2 - 1) * 0.22 * (1 + 0.05 * Math.min(i, 10)))
      * lerp(2, 1, p.aim) * stance * deg;
    r.shots++; r.returning = false; p.sinceShot = 0;
    if (this.mode === "active" && !this.opp.dead) this.opp.alert = true;
  }

  private resolvePlayerShot(input: StepInput, dir: V3) {
    const o = this.opp, stats = this.stats, shots = groups(QUERY, WORLD | HIT);
    const eye = add(this.player.pos, { x: 0, y: this.eyeHeight, z: 0 });
    let from = add(input.aimOrigin, dir, input.aimSkip);
    let hit = this.world.castRayAndGetNormal(new RAPIER.Ray(from, dir), 160, true, undefined, shots);
    let point = add(from, dir, hit ? hit.timeOfImpact : 160);
    if (input.aimSkip > 0) {
      // Third person aims with the camera and fires from the body, so cover beside the shoulder still stops the round.
      const toward = sub(point, eye), reach = length(toward), line = unit(toward);
      const near = this.world.castRayAndGetNormal(new RAPIER.Ray(eye, line), reach + 0.05, true, undefined, shots);
      from = eye;
      if (near && near.timeOfImpact < reach - 0.12) { hit = near; point = add(eye, line, near.timeOfImpact); dir = line; }
    }
    stats.shots++;
    if (stats.firstShot < 0) stats.firstShot = this.time;
    let result: ShotResult = "miss", zone: Zone | undefined;
    const link = hit ? this.zoneOf.get(hit.collider.handle) : undefined;
    if (link !== undefined) {
      zone = this.segments[link].zone;
      if (o.dead) {
        // A defeated actor can still be pushed while it settles. It never falls or scores twice.
        result = "spent"; stats.spent++;
        if (o.ragdoll && !o.settled) this.links[link].body.applyImpulseAtPoint({ x: dir.x * 9, y: dir.y * 9, z: dir.z * 9 }, point, true);
      } else {
        const range = length(sub(point, eye));
        const damage = lerp(34, 22, clamp((range - 15) / 20, 0, 1)) * zoneDamage[zone];
        o.hp = Math.max(0, o.hp - damage);
        o.sinceHit = 0; o.alert = this.mode === "active";
        stats.hits++;
        if (zone === "head") stats.head++;
        result = o.hp ? "hit" : "kill";
        this.events.push({ type: "flinch", zone, dir, point, lethal: !o.hp });
        if (o.hp) { o.state = "stagger"; o.t = 0.42; }
        else {
          o.dead = true; o.state = "dead"; o.deadT = 0; o.aim = false;
          o.kill = { link, dir, point };
          this.oppCollider.setEnabled(false);
          stats.kills++; stats.killTime = this.time - stats.firstShot;
        }
      }
    } else if (hit) {
      // Cover that stopped a round which was otherwise on target is reported as blocked.
      const behind = !o.dead && this.world.castRay(new RAPIER.Ray(from, dir), 160, true, undefined, groups(QUERY, HIT));
      if (behind) { result = "blocked"; stats.blocked++; } else stats.misses++;
    } else stats.misses++;
    stats.last = zone ? `${result} · ${zone}` : result;
    this.events.push({
      type: "shot", by: "player", from, to: point, dir, result, zone,
      normal: hit ? { ...hit.normal } : null, surface: hit ? this.surfaces.get(hit.collider.handle) ?? "concrete" : null,
    });
  }

  // ───── opponent ─────

  private clear(from: V3, to: V3) {
    const d = sub(to, from), reach = length(d);
    return !this.world.castRay(new RAPIER.Ray(from, unit(d)), reach, true, undefined, groups(QUERY, WORLD));
  }

  private enter(state: OppState, t = 0) { this.opp.state = state; this.opp.t = t; }

  private relocate() {
    const o = this.opp, choices = [0, 1, 2, 3].filter(i => i !== o.post);
    const cover = choices.filter(i => posts[i].cover);
    const pool = this.mode === "active" && cover.length && this.rng() < 0.7 ? cover : choices;
    const goal = pool[Math.floor(this.rng() * pool.length)];
    // Breadth-first over five posts.
    const came = new Map<number, number>([[o.post, -1]]), queue = [o.post];
    while (queue.length) {
      const at = queue.shift()!;
      if (at === goal) break;
      for (const next of posts[at].links) if (!came.has(next)) { came.set(next, at); queue.push(next); }
    }
    o.path = [];
    for (let at = goal; at !== o.post && at !== undefined; at = came.get(at)!) o.path.unshift(at);
    o.peeks = 0;
    this.enter("move");
  }

  private stepOpponent() {
    const o = this.opp, p = this.player, dt = STEP;
    o.prev = { ...o.pos };
    if (o.dead) {
      o.deadT += dt;
      if (!o.ragdoll && o.deadT >= tuning.deathBlend && this.rigPosed) this.startRagdoll();
      return;
    }
    o.sinceHit += dt;
    const eye = add(o.pos, { x: 0, y: o.crouched ? 0.95 : 1.55, z: 0 });
    const target = add(p.pos, { x: 0, y: this.eyeHeight - 0.25, z: 0 });
    const toward = sub(target, eye), range = length(toward), face = heading(o.yaw);
    const flat = unit({ x: toward.x, y: 0, z: toward.z });
    o.sees = !p.down && range < 60 && this.clear(eye, target);
    o.track = o.sees ? o.track + dt : Math.max(0, o.track - dt * 2);
    const post = posts[o.post];
    let wish = { x: 0, z: 0 }, speed = 0;
    const walkTo = (x: number, z: number, pace: number) => {
      const dx = x - o.pos.x, dz = z - o.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.12) { wish = { x: dx / d, z: dz / d }; speed = Math.min(pace, d / dt); }
      return d <= 0.12;
    };

    if (this.mode === "passive") {
      // A review loop with no return fire: stand, walk to the next post, crouch.
      o.aim = false; o.alert = false;
      if (o.state === "stagger") { if ((o.t -= dt) <= 0) this.enter("idle", 1.2); }
      else if (o.state === "move") {
        o.crouched = false;
        if (walkTo(posts[o.path[0]].x, posts[o.path[0]].z, 1.5)) { o.post = o.path.shift()!; if (!o.path.length) this.enter("duck", 3); }
      } else if (o.state === "duck") { o.crouched = true; if ((o.t -= dt) <= 0) this.enter("idle", 2.5); }
      else { o.crouched = false; o.state = "idle"; if ((o.t -= dt) <= 0) { this.relocate(); } }
    } else if (p.down) {
      o.alert = false; o.aim = false; o.crouched = false; this.enter("idle");
    } else {
      switch (o.state) {
        case "idle":
          o.crouched = false; o.aim = false;
          o.notice = o.sees && dot(face, flat) > 0.5 ? o.notice + dt : Math.max(0, o.notice - dt);
          if (o.notice > 0.45 || o.alert) { o.alert = true; this.enter(post.cover ? "duck" : "rise", post.cover ? 0.5 : 0.42); }
          break;
        case "duck":
          o.crouched = true; o.aim = true;
          if (!o.ammo) this.enter("reload", 1.9);
          else if ((o.t -= dt) <= 0) this.enter("rise", 0.42);
          break;
        case "reload":
          o.crouched = post.cover;
          if ((o.t -= dt) <= 0) { o.ammo = 12; this.enter(post.cover ? "duck" : "rise", 0.4); }
          break;
        case "rise":
          o.crouched = false; o.aim = true;
          if ((o.t -= dt) <= 0) { o.burst = 2 + Math.floor(this.rng() * 2); o.shotT = 0.12; o.lost = 0; this.enter("fire"); }
          break;
        case "fire": {
          o.crouched = false; o.aim = true;
          if (!post.cover) {
            // In the open the opponent keeps moving across the player's aim.
            if ((o.strafeT -= dt) <= 0) { o.strafe = -o.strafe; o.strafeT = 0.7 + this.rng() * 1.1; }
            walkTo(post.x - flat.z * o.strafe * 1.2, post.z + flat.x * o.strafe * 1.2, 1.4);
          }
          const done = () => {
            o.peeks++;
            if (o.peeks >= 2 || (!post.cover && this.rng() < 0.5)) this.relocate();
            else this.enter(post.cover ? "duck" : "rise", 0.7 + this.rng() * 0.8);
          };
          if (!o.sees) { if ((o.lost += dt) > 1.4) done(); break; }
          o.lost = 0;
          if ((o.shotT -= dt) <= 0 && dot(face, flat) > 0.985) {
            this.opponentShot(eye, target, range);
            o.burst--; o.ammo--; o.shotT = 0.3 + 0.08 + this.rng() * 0.12;
            if (o.burst <= 0 || !o.ammo) done();
          }
          break;
        }
        case "move":
          o.crouched = false; o.aim = true;
          if (walkTo(posts[o.path[0]].x, posts[o.path[0]].z, 3.6)) {
            o.post = o.path.shift()!;
            if (!o.path.length) this.enter(posts[o.post].cover ? "duck" : "rise", 0.45);
          }
          break;
        case "stagger":
          if ((o.t -= dt) <= 0) { if (this.rng() < 0.55) this.relocate(); else this.enter(post.cover ? "duck" : "rise", 0.4); }
          break;
      }
    }

    const wantYaw = o.alert ? yawTo(flat) : speed > 0.3 ? yawTo({ x: wish.x, y: 0, z: wish.z }) : o.yaw;
    o.yaw = wrap(o.yaw + clamp(wrap(wantYaw - o.yaw), -5.2 * dt, 5.2 * dt));
    const gain = 18 * dt, dvx = wish.x * speed - o.vel.x, dvz = wish.z * speed - o.vel.z, dv = Math.hypot(dvx, dvz);
    if (dv > gain) { o.vel.x += dvx / dv * gain; o.vel.z += dvz / dv * gain; } else { o.vel.x = wish.x * speed; o.vel.z = wish.z * speed; }
    const from = this.oppBody.translation();
    this.controller.computeColliderMovement(this.oppCollider, { x: o.vel.x * dt, y: -4 * dt, z: o.vel.z * dt }, undefined, groups(ACTOR, WORLD | PLAYER));
    const moved = this.controller.computedMovement();
    const centre = { x: from.x + moved.x, y: from.y + moved.y, z: from.z + moved.z };
    this.oppBody.setNextKinematicTranslation(centre);
    o.pos = { x: centre.x, y: centre.y - standHeight / 2 - skin, z: centre.z };
    o.vel.x = moved.x / dt; o.vel.z = moved.z / dt;
    o.stride += Math.hypot(moved.x, moved.z);
    if (o.stride > 0.85) {
      o.stride = 0;
      this.events.push({ type: "footstep", by: "opponent", surface: this.surfaceBelow(o.pos), at: o.pos, loud: 0.6 });
    }
  }

  private opponentShot(eye: V3, target: V3, range: number) {
    const o = this.opp, p = this.player;
    // Error starts wide and tightens while the opponent keeps the player in view.
    const error = (4.5 * Math.exp(-o.track) + 1) * (this.playerSpeed > 1.5 ? 1.5 : 1) * (Math.hypot(o.vel.x, o.vel.z) > 0.5 ? 1.4 : 1)
      * (o.sinceHit < 1 ? 1.3 : 1) * tuning.opponentError * deg;
    const from = add(add(eye, heading(o.yaw), 0.45), { x: 0, y: -0.1, z: 0 });
    const line = unit(sub(target, from)), side = unit(cross(line, { x: 0, y: 1, z: 0 })), up = cross(side, line);
    const cone = Math.tan(error) * this.rng() ** 0.65, around = this.rng() * Math.PI * 2;
    const dir = unit(add(add(line, side, Math.cos(around) * cone), up, Math.sin(around) * cone));
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(from, dir), 160, true, undefined, groups(QUERY, WORLD | PLAYER));
    const to = add(from, dir, hit ? hit.timeOfImpact : 160);
    const struck = hit?.collider.handle === this.playerCollider.handle;
    o.fired++;
    this.events.push({
      type: "shot", by: "opponent", from, to, dir, result: struck ? "hit" : "miss",
      normal: hit && !struck ? { ...hit.normal } : null, surface: hit && !struck ? this.surfaces.get(hit.collider.handle) ?? "concrete" : null,
    });
    if (!struck) {
      const head = add(p.pos, { x: 0, y: this.eyeHeight, z: 0 }), along = clamp(dot(sub(head, from), dir), 0, range + 2);
      if (length(sub(add(from, dir, along), head)) < 1.3) this.events.push({ type: "whiz", at: add(from, dir, along) });
      return;
    }
    const amount = 17;
    p.health = Math.max(0, p.health - amount); p.sinceHurt = 0;
    this.stats.taken += amount;
    this.events.push({ type: "hurt", amount, dir });
    if (!p.health && !p.down) { p.down = true; this.events.push({ type: "down" }); }
  }

  // ───── hit zones and the death settle ─────

  private followPose() {
    const t = this.rigTarget;
    for (const [i, link] of this.links.entries()) {
      const o = i * 7, at = link.body.translation(), rot = link.body.rotation();
      const next = { x: t[o], y: t[o + 1], z: t[o + 2] }, turn = { x: t[o + 3], y: t[o + 4], z: t[o + 5], w: t[o + 6] };
      // Remember how the animation is moving each link so the fall inherits it.
      const vel = { x: (next.x - at.x) / STEP, y: (next.y - at.y) / STEP, z: (next.z - at.z) / STEP };
      let d = qmul(turn, qinv(rot));
      if (d.w < 0) d = { x: -d.x, y: -d.y, z: -d.z, w: -d.w };
      const half = Math.hypot(d.x, d.y, d.z), rate = half > 1e-6 ? 2 * Math.atan2(half, d.w) / half / STEP : 0;
      link.vel = { x: lerp(link.vel.x, vel.x, 0.5), y: lerp(link.vel.y, vel.y, 0.5), z: lerp(link.vel.z, vel.z, 0.5) };
      link.spin = { x: lerp(link.spin.x, d.x * rate, 0.5), y: lerp(link.spin.y, d.y * rate, 0.5), z: lerp(link.spin.z, d.z * rate, 0.5) };
      link.body.setNextKinematicTranslation(next);
      link.body.setNextKinematicRotation(turn);
    }
  }

  private startRagdoll() {
    const o = this.opp, face = heading(o.yaw), limit = (v: V3, max: number) => { const l = length(v); return l > max ? { x: v.x * max / l, y: v.y * max / l, z: v.z * max / l } : v; };
    const at = this.links.map(link => ({ ...link.body.translation() }));
    for (const [i, link] of this.links.entries()) {
      // Every link takes an unrotated frame so parent and child agree on the hinge axis.
      link.rot0 = { ...link.body.rotation() };
      link.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      link.body.setRotation(identity, true);
      link.collider.setTranslationWrtParent(qrot(link.rot0, link.localPos));
      link.collider.setRotationWrtParent(qmul(link.rot0, link.localRot));
      link.collider.setCollisionGroups(groups(RAGDOLL | HIT, WORLD | QUERY));
      link.body.setLinearDamping(0.15);
      link.body.setAngularDamping(1.4);
      link.body.enableCcd(this.segments[i].zone !== "arm");
      link.body.setLinvel(limit(link.vel, 5), true);
      link.body.setAngvel(limit(link.spin, 9), true);
    }
    for (const [i, s] of this.segments.entries()) {
      if (s.parent < 0) continue;
      const anchor = sub(at[i], at[s.parent]), zero = { x: 0, y: 0, z: 0 };
      let joint: ImpulseJoint;
      if (s.hinge === "hip" || s.hinge === "spine" || s.hinge === "neck") {
        // Bending forward and back about the actor's own left-to-right axis, measured from the pose at handover.
        const [low, high] = { hip: [-0.5, 1.5], spine: [-0.6, 0.35], neck: [-0.5, 0.45] }[s.hinge];
        joint = this.world.createImpulseJoint(RAPIER.JointData.revolute(anchor, zero, { x: -face.z, y: 0, z: face.x }), this.links[s.parent].body, this.links[i].body, true);
        (joint as RAPIER.RevoluteImpulseJoint).setLimits(low, high);
      } else if (s.hinge) {
        const a = unit(anchor), b = qrot(this.links[i].rot0, s.dir), c = cross(a, b), bend = length(c);
        let axis = c, angle = 0;
        if (bend > 0.09) { axis = unit(c); angle = Math.atan2(bend, dot(a, b)); }
        else {
          // A straight limb gives no bend axis, so knees fold backward and elbows forward of the actor.
          axis = cross(a, s.hinge === "knee" ? { x: -face.x, y: 0, z: -face.z } : face);
          axis = length(axis) > 0.1 ? unit(axis) : { x: 1, y: 0, z: 0 };
        }
        joint = this.world.createImpulseJoint(RAPIER.JointData.revolute(anchor, zero, axis), this.links[s.parent].body, this.links[i].body, true);
        (joint as RAPIER.RevoluteImpulseJoint).setLimits(-angle - 0.06, 2.45 - angle);
      } else joint = this.world.createImpulseJoint(RAPIER.JointData.spherical(anchor, zero), this.links[s.parent].body, this.links[i].body, true);
      joint.setContactsEnabled(false);
      this.joints.push(joint);
    }
    if (o.kill) {
      const k = o.kill, push = this.segments[k.link].zone === "head" ? 16 : 26;
      this.links[k.link].body.applyImpulseAtPoint({ x: k.dir.x * push, y: k.dir.y * push + 3, z: k.dir.z * push }, k.point, true);
    }
    o.ragdoll = true; o.calm = 0;
    this.snapshotRig(); this.rigPrev.set(this.rigNow);
    this.events.push({ type: "ragdoll" });
  }

  private snapshotRig() {
    for (const [i, link] of this.links.entries()) {
      const at = link.body.translation(), q = qmul(link.body.rotation(), link.rot0);
      this.rigNow.set([at.x, at.y, at.z, q.x, q.y, q.z, q.w], i * 7);
    }
  }

  private afterStep() {
    const o = this.opp;
    if (o.ragdoll && !o.settled) {
      // The settle is bounded: capped speeds while it falls, then frozen once it is at rest.
      let fastest = 0;
      for (const link of this.links) {
        const v = link.body.linvel(), w = link.body.angvel(), speed = length(v), spin = length(w);
        if (speed > 8) link.body.setLinvel({ x: v.x * 8 / speed, y: v.y * 8 / speed, z: v.z * 8 / speed }, true);
        if (spin > 14) link.body.setAngvel({ x: w.x * 14 / spin, y: w.y * 14 / spin, z: w.z * 14 / spin }, true);
        fastest = Math.max(fastest, speed, spin * 0.15);
      }
      this.rigPrev.set(this.rigNow);
      this.snapshotRig();
      o.calm = fastest < 0.25 ? o.calm + STEP : 0;
      if (o.calm > 0.4 || o.deadT > 5) {
        o.settled = true;
        for (const link of this.links) link.body.setBodyType(RAPIER.RigidBodyType.Fixed, false);
        this.rigPrev.set(this.rigNow);
        this.events.push({ type: "settled" });
      }
    }
    for (const d of this.debris) {
      if (!d.live) continue;
      d.prev.set(d.now);
      const at = d.body.translation(), q = d.body.rotation();
      d.now.set([at.x, at.y, at.z, q.x, q.y, q.z, q.w]);
    }
  }
}
