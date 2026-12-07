// Street life a car can wreck: breakable furniture, pedestrians, motorcycles and traffic.
// Everything stays cheap and fixed until a race car is about to touch it. Then it becomes a real Rapier body
// with the car's momentum, so a lamp folds, a rider flies and a sedan spins without ever stopping the car dead.
import RAPIER, { type RigidBody, type World } from "@dimforge/rapier3d-compat";
import { carTuning, type Car } from "./car";
import type { Course } from "./course";
import { BODY, CAR, GROUND, PROP, WALL, add, addScaled, dot, groups, len, rotate, scale, sub, unit, yawForward, yawQuat, type Pose, type Quat, type V3 } from "./math";

export const streetTuning = {
  /** Scales how high and how hard things are thrown. 1 is already generous. */
  drama: 1,
  /** Gravity on loose props and bodies. Cars use their own, heavier value. */
  gravity: 1,
  /** Loose props and live ragdolls kept simulating before the oldest is retired. */
  looseCap: 160, ragdollCap: 8,
};

export type PropKind = "lamp" | "sign" | "bin" | "cone" | "barrier" | "crate" | "bench" | "stall" | "umbrella" | "chair" | "table" | "hydrant" | "kiosk" | "signal" | "cart" | "fruit";
/** Half extents in metres, mass in kilograms, and the car speed in m/s below which the prop stands its ground. */
export const propKinds: Record<PropKind, { half: [number, number, number]; mass: number; breakSpeed: number }> = {
  lamp: { half: [0.09, 3.1, 0.09], mass: 90, breakSpeed: 9 },
  sign: { half: [0.3, 1.25, 0.04], mass: 18, breakSpeed: 5 },
  bin: { half: [0.28, 0.45, 0.28], mass: 12, breakSpeed: 2 },
  cone: { half: [0.18, 0.3, 0.18], mass: 2, breakSpeed: 0.5 },
  barrier: { half: [0.9, 0.42, 0.22], mass: 25, breakSpeed: 3 },
  crate: { half: [0.3, 0.22, 0.4], mass: 4, breakSpeed: 0.8 },
  bench: { half: [0.9, 0.4, 0.28], mass: 40, breakSpeed: 6 },
  stall: { half: [1, 0.48, 0.55], mass: 35, breakSpeed: 4 },
  umbrella: { half: [0.12, 1.1, 0.12], mass: 6, breakSpeed: 1.5 },
  chair: { half: [0.24, 0.4, 0.24], mass: 4, breakSpeed: 0.8 },
  table: { half: [0.4, 0.37, 0.4], mass: 6, breakSpeed: 0.5 },
  hydrant: { half: [0.16, 0.4, 0.16], mass: 60, breakSpeed: 8 },
  kiosk: { half: [1.5, 1.35, 1.5], mass: 520, breakSpeed: 15 },
  signal: { half: [0.11, 2.6, 0.11], mass: 70, breakSpeed: 8 },
  cart: { half: [0.55, 0.6, 0.9], mass: 30, breakSpeed: 2.5 },
  fruit: { half: [0.09, 0.09, 0.09], mass: 0.4, breakSpeed: 0 },
};
/** What bursts out of a stand or a cart when it is hit, and how many. */
const cargo: Partial<Record<PropKind, [PropKind, number]>> = { stall: ["fruit", 14], cart: ["fruit", 9], kiosk: ["crate", 6] };
/** `cell` names the patch of world a prop belongs to, so a streaming world can retire it with that patch. */
export interface PropSpawn { kind: PropKind; x: number; y: number; z: number; yaw: number; cell?: string }
export interface Prop extends PropSpawn { body: RigidBody; broken: boolean; gone: boolean }

/** What frightened a walker: a shot, a blast, a fast car, a body on the ground, a gun pointed at it, a gun it saw drawn, or others running. */
export type ThreatKind = "shot" | "blast" | "car" | "body" | "aim" | "gun" | "panic";
/**
 * A walker's reaction, unset when calm. `alarmed` is the startled beat before it decides; `hiding` runs to cover
 * and crouches there; `down` has dived flat at gunfire or a blast and stays there until it goes quiet; `returning`
 * walks back along the way it came to the route it left; `brawling` squares up to the one who hit it and swings back.
 */
export type Mood = "alarmed" | "down" | "fleeing" | "hiding" | "cowering" | "handsUp" | "filming" | "returning" | "brawling";
/** What a reacting walker shouts, for the game's sound. */
export type Bark = "run" | "hide" | "cower" | "beg" | "film" | "body";
/** How a walker answers a fright, fixed by its seed: run, take cover, cower where it stands, or stand off and film. */
export type Temperament = "runner" | "hider" | "cowerer" | "filmer";
export function temperament(look: number): Temperament {
  const h = Math.imul(look + 1, 2654435761) >>> 24;
  return h < 105 ? "runner" : h < 165 ? "hider" : h < 210 ? "cowerer" : "filmer";
}
/** Whether a walker hits back when hit with fists: about seven in ten, on a hash of its own so its fright stays as it was. */
export function fights(look: number) { return (Math.imul(look ^ 0x5bd1, 2246822519) >>> 20) % 10 < 7; }
/** A brawler who has boxed: one in four covers up more often. */
export function boxer(look: number) { return (Math.imul(look ^ 0x2c1b, 3266489917) >>> 22) % 4 === 0; }
/**
 * A brawler's swings: its crowd clip (bake-crowd-clips), when each blow lands and when the arm is back at guard, in
 * seconds from the clip's start; `deck` deals them, the straights most often.
 */
export const swingKinds = [
  { clip: "jab", hits: [0.27], end: 0.8 }, { clip: "cross", hits: [0.37], end: 0.87 }, { clip: "hookL", hits: [0.4], end: 1 },
  { clip: "hookR", hits: [0.45], end: 1 }, { clip: "upper", hits: [0.37], end: 0.82 }, { clip: "upperL", hits: [0.35], end: 0.95 },
  { clip: "jabCross", hits: [0.3, 0.57], end: 1.3 },
];
const deck = [0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 5, 6, 6];
type Swing = { k: number; at: number; n: number };

/** A walker between two points. `ride` sits on a motorcycle until it is hit. */
export interface PedSpawn { ax: number; az: number; bx: number; bz: number; y: number; speed: number; look: number; cell?: string }
export interface Ped {
  spawn: PedSpawn; x: number; y: number; z: number; heading: number; phase: number; toB: boolean; panic: number; jogging?: boolean;
  /** What the walker is running from while `panic` lasts, and how long it stands startled before it runs. */
  fear?: { x: number; z: number }; freeze?: number;
  /** An officer or soldier: how it holds its rifle (set by the heat system). */
  stance?: "aim" | "fire" | "runGun" | "kneel" | "cover";
  /** Speed over the ground this step in m/s, for the view's gait. Officers (look < 0) are moved by the heat. */
  pace?: number;
  /** Wounded: it moves at 40% of its pace. */
  limp?: boolean;
  /** Down: the sim time it may get up (each shot or blast pushes it on), and seconds since it dived. Up again, it sprints. */
  lull?: number; downFor?: number; sprint?: boolean;
  /**
   * Where a downed walker is in its drop: diving (from a stand or at a run), flat, crawling away, getting up, or
   * only ducking at a distant shot. The view plays one clip for each; the sim moves it to match.
   */
  ground?: "dive" | "runDive" | "prone" | "crawl" | "rise" | "duck" | "ko" | "getUp"; riseAt?: number;
  /** How the walker is reacting, to what, and how frightened it is (1 at the source of a threat, less as panic spreads). */
  mood?: Mood; threat?: ThreatKind; dread?: number;
  /**
   * Brawling: who it fights (kept up to date by the game), when its next blow lands, and how long the foe has been out
   * of reach. `swing` is the swing under way or next (its kind, start and blows landed), `last` the one before, whose
   * recovery may still be playing.
   */
  foe?: { x: number; z: number }; swingAt?: number; lost?: number; swing?: Swing; last?: Swing;
  /** Reeling from a blow: the sim time until which it stands where it is. */
  held?: number;
  /** Where a hiding walker crouches, and whether it got there. */
  cover?: { x: number; z: number; in?: boolean };
  /** The way back: points the walker passed since it left its route, x then z, oldest first. */
  trail?: number[];
  /** When it was last frightened and last shouted, in sim seconds. */
  scaredAt?: number; barkAt?: number;
  state: "walk" | "ride" | "ragdoll" | "down" | "gone";
  external?:boolean; makeRagdoll?:(world:World,velocity:V3)=>void;
  parts: RigidBody[]; pose: { p: V3; q: Quat }[]; hitAt: number;
}
/** Ragdoll segments in the walker's own frame (feet at the origin, facing -Z). The view draws the same sizes. */
export const pedParts: { name: string; shape: "box" | "ball" | "capsule"; size: [number, number, number]; at: [number, number, number]; mass: number; parent: number; joint: [number, number, number]; knee?: boolean }[] = [
  { name: "torso", shape: "box", size: [0.17, 0.26, 0.1], at: [0, 1.16, 0], mass: 34, parent: -1, joint: [0, 0, 0] },
  { name: "head", shape: "ball", size: [0.11, 0, 0], at: [0, 1.6, 0], mass: 5, parent: 0, joint: [0, 1.46, 0] },
  { name: "armL", shape: "capsule", size: [0.045, 0.24, 0], at: [-0.25, 1.12, 0], mass: 4, parent: 0, joint: [-0.23, 1.38, 0] },
  { name: "armR", shape: "capsule", size: [0.045, 0.24, 0], at: [0.25, 1.12, 0], mass: 4, parent: 0, joint: [0.23, 1.38, 0] },
  { name: "thighL", shape: "capsule", size: [0.07, 0.17, 0], at: [-0.09, 0.69, 0], mass: 9, parent: 0, joint: [-0.09, 0.9, 0] },
  { name: "thighR", shape: "capsule", size: [0.07, 0.17, 0], at: [0.09, 0.69, 0], mass: 9, parent: 0, joint: [0.09, 0.9, 0] },
  { name: "shinL", shape: "capsule", size: [0.055, 0.18, 0], at: [-0.09, 0.25, 0], mass: 5, parent: 4, joint: [-0.09, 0.47, 0], knee: true },
  { name: "shinR", shape: "capsule", size: [0.055, 0.18, 0], at: [0.09, 0.25, 0], mass: 5, parent: 5, joint: [0.09, 0.47, 0], knee: true },
];

export interface MoverSpawn { kind: "car" | "bike"; s: number; lane: number; speed: number; reverse: boolean; look: number }
export interface Mover { spawn: MoverSpawn; s: number; speed: number; pose: Pose; pos: V3; state: "drive" | "wreck"; body?: RigidBody; rider: number }
export const moverKinds = {
  // Ordinary traffic is light, so a race car bats it aside.
  car: { half: [0.9, 0.62, 2.1] as [number, number, number], mass: 420 },
  bike: { half: [0.28, 0.5, 0.95] as [number, number, number], mass: 90 },
};

export type StreetEvent =
  | { type: "break"; prop: number; kind: PropKind; car: number; speed: number; at: V3 }
  | { type: "pedHit"; ped: number; car: number; speed: number; at: V3 }
  | { type: "wreck"; mover: number; kind: "car" | "bike"; car: number; speed: number; at: V3 };

export interface StreetHost {
  world: World; cars: Car[]; time: number;
  random(): number;
  groundAt(x: number, z: number, y: number): number | undefined;
}

/** True when the car's body, swept a couple of ticks ahead, reaches an upright object of this radius and height. */
export function sweeps(car: Car, x: number, y: number, z: number, radius: number, height: number, dt: number) {
  const d = { x: x - car.pos.x, y: 0, z: z - car.pos.z };
  if (d.x * d.x + d.z * d.z > 81) return false;
  const side = dot(d, car.right), along = dot(d, car.forward), s = car.spec, reach = Math.abs(car.vLong) * dt * 2 + 0.25;
  if (Math.abs(side) > s.width / 2 + radius + 0.05) return false;
  if (along > s.length / 2 + radius + (car.vLong > 0 ? reach : 0) || along < -s.length / 2 - radius - (car.vLong < 0 ? reach : 0)) return false;
  // y is the prop's collider centre height, height is its full height.
  // Check the prop's vertical span against the car's vertical detection band.
  const propBottom = y - height / 2;
  const propTop = y + height / 2;
  return propBottom < car.pos.y + 0.9 && propTop > car.pos.y - 0.45;
}

const cell = (x: number, z: number) => (Math.floor(x / 8) + 4096) * 8192 + Math.floor(z / 8) + 4096;

export class Street {
  readonly props: Prop[] = [];
  readonly peds: Ped[] = [];
  readonly movers: Mover[] = [];
  events: StreetEvent[] = [];
  private grid = new Map<number, number[]>();
  private loose: number[] = [];
  private ragdolls: number[] = [];
  private tick = 0;
  /** How many walkers have taken up each response since the street began. */
  readonly tally = { fled: 0, hid: 0, cowered: 0, dove: 0, handsUp: 0, filmed: 0 };
  /** Walkers who shouted, oldest first, for the game's sound. Whoever reads them takes them; at most 8 wait. */
  barks: { ped: Ped; bark: Bark }[] = [];
  /** Brawlers' swings that reached their foe since the game last looked, for it to hurt the player. */
  swings: Ped[] = [];

  private readonly host: StreetHost;
  private readonly course?: Course;

  constructor(host: StreetHost, course?: Course) { this.host = host; this.course = course; }
  /** Sim seconds. */
  get time() { return this.host.time; }

  addProp(spawn: PropSpawn) {
    const kind = propKinds[spawn.kind], [hx, hy, hz] = kind.half;
    const body = this.host.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(spawn.x, spawn.y + hy, spawn.z).setRotation(yawQuat(spawn.yaw))
      .setGravityScale(streetTuning.gravity).setAngularDamping(0.4));
    this.host.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setMass(kind.mass).setFriction(0.6).setRestitution(0.25)
      .setCollisionGroups(groups(PROP, GROUND | WALL | CAR | PROP | BODY)), body);
    const key = cell(spawn.x, spawn.z);
    this.grid.set(key, [...(this.grid.get(key) ?? []), this.props.length]);
    this.props.push({ ...spawn, body, broken: false, gone: false });
    return this.props.length - 1;
  }

  /**
   * Retire a patch of world that has streamed out: its standing props and its walkers. What has already been
   * knocked loose stays until the loose cap retires it.
   * ponytail: the lists only grow, with retired entries skipped. Compact them if a session ever runs long enough to matter.
   */
  dropCell(cell: string) {
    for (const p of this.props) if (p.cell === cell && !p.broken && !p.gone) { this.host.world.removeRigidBody(p.body); p.gone = true; }
    this.peds.forEach((ped,i)=>{
      if(ped.spawn.cell!==cell || ped.state==="gone")return;
      if(ped.parts.length)this.settle(i);
      ped.state="gone";
    });
  }

  /** Throw loose things out from a point: fruit from a stand, crates from a kiosk. */
  private scatter(kind: PropKind, count: number, at: V3, velocity: V3) {
    const r = this.host.random, drama = streetTuning.drama;
    for (let n = 0; n < count; n++) {
      const i = this.addProp({ kind, x: at.x + (r() - 0.5) * 0.9, y: at.y + r() * 0.5, z: at.z + (r() - 0.5) * 0.9, yaw: r() * 6.28 }), p = this.props[i];
      p.broken = true;
      p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      p.body.setLinvel({ x: velocity.x * (0.5 + r() * 0.6) + (r() - 0.5) * 9 * drama, y: (3 + r() * 7) * drama, z: velocity.z * (0.5 + r() * 0.6) + (r() - 0.5) * 9 * drama }, true);
      p.body.setAngvel(this.spin(20), true);
      this.loose.push(i);
    }
  }

  addPed(spawn: PedSpawn, state: "walk" | "ride" = "walk") {
    this.peds.push({ spawn, x: spawn.ax, y: spawn.y, z: spawn.az, heading: Math.atan2(spawn.bx - spawn.ax, -(spawn.bz - spawn.az)), phase: spawn.look * 7, toB: true, panic: 0, state, parts: [], pose: [], hitAt: 0 });
    return this.peds.length - 1;
  }

  /** Restore streamed city walkers, including the ones that fell on this visit. */
  restartWalkers(liveCells: ReadonlySet<string>) {
    this.peds.forEach((ped,i)=>{
      const s=ped.spawn;
      if(!s.cell || ped.state==="gone" || ped.state==="ride")return;
      if(ped.parts.length)this.settle(i);
      ped.pose=[];
      if(!liveCells.has(s.cell)){ped.state="gone";return;}
      Object.assign(ped,{x:s.ax,y:s.y,z:s.az,heading:Math.atan2(s.bx-s.ax,s.az-s.bz),
        phase:s.look*7,toB:true,panic:0,hitAt:0,state:"walk",mood:undefined,fear:undefined,cover:undefined,trail:undefined,dread:0,pace:undefined});
    });
  }

  addMover(spawn: MoverSpawn) {
    const rider = spawn.kind === "bike" ? this.addPed({ ax: 0, az: 0, bx: 0, bz: 1, y: 0, speed: 0, look: spawn.look }, "ride") : -1;
    const mover: Mover = { spawn, s: spawn.s, speed: spawn.speed, pose: { x: 0, y: 0, z: 0, yaw: 0 }, pos: { x: 0, y: 0, z: 0 }, state: "drive", rider };
    this.place(mover);
    this.movers.push(mover);
  }

  /** Put everything back where it started. */
  reset() {
    const { world } = this.host, props = this.props.map(({ kind, x, y, z, yaw }) => ({ kind, x, y, z, yaw }));
    const walkers = this.peds.filter(p => p.spawn.speed > 0).map(p => p.spawn), movers = this.movers.map(m => m.spawn);
    for (const p of this.props) if (!p.gone) world.removeRigidBody(p.body);
    for (const p of this.peds) for (const part of p.parts) world.removeRigidBody(part);
    for (const m of this.movers) if (m.body) world.removeRigidBody(m.body);
    this.props.length = this.peds.length = this.movers.length = this.loose.length = this.ragdolls.length = 0;
    this.grid.clear();
    props.forEach(p => this.addProp(p));
    walkers.forEach(p => this.addPed(p));
    movers.forEach(m => this.addMover(m));
  }

  private place(m: Mover) {
    // Keep to the lane the road has room for.
    const lane = Math.min(m.spawn.lane, this.course!.at(Math.round(m.s / this.course!.spacing)).half - 1.4);
    const pose = m.pose = this.course!.pose(m.s, m.spawn.reverse ? -lane : lane, m.spawn.reverse);
    m.pos = { x: pose.x, y: pose.y + moverKinds[m.spawn.kind].half[1], z: pose.z };
    if (m.rider >= 0) Object.assign(this.peds[m.rider], { x: pose.x, y: pose.y, z: pose.z, heading: pose.yaw });
  }

  step(dt: number) {
    this.events = [];
    const { cars, time } = this.host;
    this.tick++;

    // Furniture: a car arriving fast enough knocks it loose just before contact. Slower, it is a solid obstacle.
    cars.forEach((car, carIndex) => {
      if(!car.body.isEnabled())return;
      const cx = Math.floor(car.pos.x / 8), cz = Math.floor(car.pos.z / 8);
      for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
        for (const i of this.grid.get((ix + 4096) * 8192 + iz + 4096) ?? []) {
          const p = this.props[i], kind = propKinds[p.kind];
          // The player's car (the one with the arcade assist) knocks light furniture loose at a crawl: it should never stop dead on a bin. A kiosk still stops it.
          if (p.broken || p.gone || car.speed < kind.breakSpeed * (car.assist && kind.mass < 100 ? 0.3 : 1)) continue;
          if (sweeps(car, p.x, p.y, p.z, Math.max(kind.half[0], kind.half[2]), kind.half[1] * 2, dt)) this.breakProp(i, car, carIndex);
        }
      }
    });

    // Walkers pace between their two points, run when a fast car is close, and go down when one arrives.
    this.peds.forEach((ped, i) => {
      if (ped.state === "walk" && !ped.external && ped.mood && ped.spawn.look >= 0) {
        if (ped.mood === "returning") this.retrace(ped, dt); else this.react(ped, dt);
        // A walker running past scares those it brushes by, a little less each time it is passed on.
        if (ped.mood === "fleeing" && (ped.dread ?? 0) > 0.3 && (this.tick + i) % 6 === 0) this.spread(ped);
      } else if (ped.state === "walk" && !ped.external) {
        const s = ped.spawn, tx = ped.toB ? s.bx : s.ax, tz = ped.toB ? s.bz : s.az, dx = tx - ped.x, dz = tz - ped.z, d = Math.hypot(dx, dz);
        // A route can cross something the drawn street puts in its way (a bed, a kiosk, a corner): near the player,
        // turn back short of it.
        const ahead = d > 1 && s.look >= 0 && (this.tick + i) % 24 === 0 && this.walkable && (!this.focus || (ped.x - this.focus.x) ** 2 + (ped.z - this.focus.z) ** 2 < 8100);
        if (d < 0.3 || ahead && !this.walkable!(ped.x + dx / d * 0.9, ped.z + dz / d * 0.9) && this.walkable!(ped.x, ped.z)) ped.toB = !ped.toB;
        else {
          const pace = s.speed * (ped.panic > 0 ? 2.6 : ped.jogging ? 1.9 : 1) * (ped.limp ? 0.4 : 1);
          ped.x += dx / d * pace * dt; ped.z += dz / d * pace * dt;
          ped.heading = Math.atan2(dx, -dz); ped.phase += pace * dt * 2.4;
          if (s.look >= 0) ped.pace = pace;
        }
        ped.panic = Math.max(0, ped.panic - dt);
      }
      if (ped.state === "walk" && !ped.external && (this.tick + i) % (ped.fear ? 3 : 12) === 0) ped.y = this.terrain?.(ped.x, ped.z, ped.y + 1.2) ?? this.host.groundAt(ped.x, ped.z, ped.y + 1.2) ?? ped.y;
      // The game lays a flat slab of ground under each ragdoll (see city-injury). This is the net under that, for a
      // part thrown clear of its slab or lying over a kerb: its centre of mass is held most of its radius over the
      // city's own ground (`terrain`). Held by its joint instead, a limb swings up and stays up, because only its
      // falls are stopped.
      if (ped.state === "ragdoll") for (const part of ped.parts) {
        const c = part.worldCom(), floor = this.floorAt(c.x, c.z, c.y), low = floor! + (part.collider(0).radius() || 0.07) * 0.7;
        if (floor === undefined || !(c.y < low)) continue;
        const t = part.translation(), v = part.linvel();
        part.setTranslation({ x: t.x, y: t.y + low - c.y, z: t.z }, true);
        part.setLinvel({ x: v.x * 0.9, y: Math.max(0, v.y), z: v.z * 0.9 }, true);
      }
      if (ped.state === "walk") cars.forEach((car, carIndex) => {
        if (ped.state !== "walk" || !car.body.isEnabled()) return;
        const near = (car.pos.x - ped.x) ** 2 + (car.pos.z - ped.z) ** 2;
        if (near < 196 && car.speed > 8) {
          // Out of the car's way: the fright is the nearest point of its line of travel, so the walker steps aside.
          const u = unit(car.vel), along = (ped.x - car.pos.x) * u.x + (ped.z - car.pos.z) * u.z;
          if (ped.spawn.look >= 0) { if (ped.mood !== "fleeing") this.threat("car", car.pos.x + u.x * along, car.pos.z + u.z * along, 14, 2.5, 0.7, ped); }
          else ped.panic = 1.5;
        }
        if (car.speed > 2.5 && sweeps(car, ped.x, ped.y, ped.z, 0.3, 1.75, dt)) {
          this.ragdoll(i, addScaled(scale(car.vel, 0.8), car.up, 3 + car.speed * 0.1 * streetTuning.drama));
          this.events.push({ type: "pedHit", ped: i, car: carIndex, speed: car.speed, at: { x: ped.x, y: ped.y + 1, z: ped.z } });
          car.body.applyImpulse(scale(unit(car.vel), -Math.min(70 * car.speed * 0.6, car.spec.mass)), true);
        }
      });
      if (ped.state === "ragdoll" && (time - ped.hitAt > 7 || (time - ped.hitAt > 1.5 && ped.parts.every(part => len(part.linvel()) < 0.12)))) this.settle(i);
    });

    // A body on the ground frightens the calm walkers who come by it.
    if (this.tick % 30 === 0) for (const body of this.peds) {
      const at = body.state === "down" ? body.pose[0]?.p : undefined;
      if (at) this.threat("body", at.x, at.z, 7, 4, 0.5);
    }

    // Traffic and motorcycles ride the course, hold back behind a slower car and turn physical when hit.
    this.movers.forEach((m, i) => {
      if (m.state === "wreck") { m.pos = m.body!.translation(); return; }
      const kind = moverKinds[m.spawn.kind], fwd = yawForward(m.pose.yaw);
      let limit = m.spawn.speed;
      for (const car of cars) {
        const rel = sub(car.pos, m.pos), ahead = dot(rel, fwd), side = Math.abs(dot(rel, { x: -fwd.z, y: 0, z: fwd.x }));
        if (ahead > 0 && ahead < 16 && side < 2.2) limit = Math.min(limit, Math.max(0, dot(car.vel, fwd)) * ahead / 16);
      }
      m.speed += Math.max(-9 * dt, Math.min(3 * dt, limit - m.speed));
      m.s = (m.s + m.speed * dt * (m.spawn.reverse ? -1 : 1) + this.course!.length) % this.course!.length;
      this.place(m);
      const offsets = m.spawn.kind === "car" ? [-1, 1] : [0], radius = m.spawn.kind === "car" ? 1.1 : 0.55;
      cars.forEach((car, carIndex) => {
        if (m.state !== "drive") return;
        if (offsets.some(o => sweeps(car, m.pose.x + fwd.x * o, m.pose.y, m.pose.z + fwd.z * o, radius, kind.half[1] * 2, dt))) this.wreck(i, car, carIndex);
      });
    });
  }

  /** The city's own ground height, set by the game. The physics world only has ground where streets are meshed. */
  terrain?: (x: number, z: number, from?: number) => number;
  /** The ground a loose body rests on at a point: the city's where it is known, else whatever the sim has below. */
  floorAt(x: number, z: number, y: number) { return this.terrain?.(x, z, y + 1.5) ?? this.host.groundAt(x, z, y + 1.5); }
  /** Where a walker may run, set by the game: false inside buildings, walls and water. Unset, anywhere. */
  walkable?: (x: number, z: number) => boolean;
  /** Set by the game: true when a wall stands between a fright at a and a walker at b, who then takes no notice of it. */
  shield?: (ax: number, az: number, bx: number, bz: number) => boolean;
  /** Set by the game: where to head for `t` from `f` when a doorway is in the way, if not straight at it. */
  route?: (fx: number, fz: number, tx: number, tz: number) => { x: number; z: number } | undefined;
  /** Where the player is, set by the game: calm walkers far from it are not kept off what their route crosses. */
  focus?: { x: number; z: number };

  /** Cars a walker could crouch behind, set by the game: those near a point, and whether one stands on a spot. Walls come from `walkable`. */
  shelter?: { near(x: number, z: number, r: number): { x: number; z: number }[]; blocks(x: number, z: number): boolean };

  /** Told of every threat to a whole area before the walkers in it react, so the game can hand them more walkers. */
  onThreat?: (x: number, z: number, radius: number) => void;
  /** Told once when a walker or rider first goes down, set by the game: a body knocked again does not count. */
  onFall?: (ped: Ped, i: number) => void;

  /** A shot here: walkers within `radius` react for about `seconds`. Returns the few who cry out, for the game's sound. */
  scare(x: number, z: number, radius: number, seconds: number) { return this.threat("shot", x, z, radius, seconds); }

  /**
   * Something frightening happened here. Walkers within `radius` (or just `one`) react for about `seconds`, each by
   * its temperament, those further off a moment later. `level` is how frightening it is: 1 at the source, less as
   * panic is passed on. A body merely seen (level 0.5 or less) only frightens the calm, and not those frightened in
   * the last 25 s. Returns the few who cry out.
   */
  threat(kind: ThreatKind, x: number, z: number, radius: number, seconds: number, level = 1, one?: Ped) {
    const r = this.host.random, cries: Ped[] = [];
    if (!one) this.onThreat?.(x, z, radius);
    for (const ped of one ? [one] : this.peds) {
      if (ped.state !== "walk" || ped.external || ped.spawn.look < 0) continue;
      const d = Math.hypot(ped.x - x, ped.z - z);
      if (d > radius || !one && this.shield?.(x, z, ped.x, ped.z)) continue;
      if (kind === "body" && level <= 0.5 && (ped.mood && ped.mood !== "returning" || this.host.time - (ped.scaredAt ?? -99) < 25)) continue;
      if (this.alarm(ped, kind, x, z, seconds * (0.7 + r() * 0.6), level, d) && cries.length < 3 && r() < 0.3) cries.push(ped);
    }
    return cries;
  }

  /**
   * Hit with fists, or threatened with them, at close range: `fight` squares the walker up to `foe` (the game moves
   * that point with the player), otherwise it runs from it. Officers keep to their own orders.
   */
  provoke(ped: Ped, foe: { x: number; z: number }, fight: boolean) {
    if (ped.state !== "walk" || ped.external || ped.spawn.look < 0 || ped.ground === "ko" || ped.ground === "getUp") return;
    if (!ped.trail?.length) ped.trail = [ped.x, ped.z];
    Object.assign(ped, { scaredAt: this.host.time, fear: { x: foe.x, z: foe.z }, threat: "panic", dread: 1, cover: undefined, ground: undefined, freeze: 0, sprint: false });
    if (fight) {
      if (ped.mood !== "brawling") this.swingFrom(ped, Math.max(this.host.time, ped.held ?? 0) + 0.2 + this.host.random() * 0.4);
      Object.assign(ped, { mood: "brawling", foe, lost: 0 }); ped.panic = Math.max(ped.panic, 4);
    } else {
      Object.assign(ped, { mood: "fleeing", foe: undefined }); ped.panic = Math.max(ped.panic, 6); this.tally.fled++; this.bark(ped, "run");
    }
  }

  /** Deal a brawler its next swing, starting at `start`. */
  private swingFrom(ped: Ped, start: number) {
    const k = deck[Math.floor(this.host.random() * deck.length)];
    ped.last = ped.swing; ped.swing = { k, at: start, n: 0 }; ped.swingAt = start + swingKinds[k].hits[0];
  }

  /**
   * A blow it took: it stands reeling for `seconds`, a swing under way cut short, then swings again. Reeling or just
   * over it, it shrugs off what else lands and keeps to its time, so a flurry cannot stop it hitting back. Returns the
   * seconds it still reels.
   */
  stagger(ped: Ped, seconds: number) {
    const t = this.host.time;
    if (t < (ped.held ?? -9) + 1.2) return Math.max(0, ped.held! - t);
    ped.held = t + seconds;
    if (ped.mood === "brawling") { this.swingFrom(ped, ped.held + 0.15 + this.host.random() * 0.3); ped.last = undefined; }
    return seconds;
  }

  /** Put down where it stands by a blow: it falls on its back, and after a while gets up and runs, unless the game lays it out first. */
  floor(ped: Ped) {
    if (ped.state !== "walk" || ped.external || ped.spawn.look < 0) return false;
    if (ped.ground === "ko") return true;
    if (!ped.trail?.length) ped.trail = [ped.x, ped.z];
    Object.assign(ped, { mood: "down", ground: "ko", downFor: 0, lull: this.host.time + 6 + this.host.random() * 4, fear: ped.foe ?? ped.fear ?? { x: ped.x, z: ped.z },
      threat: "panic", foe: undefined, swing: undefined, last: undefined, held: 0, pace: 0, sprint: false, cover: undefined });
    ped.panic = Math.max(ped.panic, 4);
    return true;
  }

  /** Panic passed on by a running walker: the calm ones within a few metres of it catch some of its fright. */
  private spread(runner: Ped) {
    const fear = runner.fear!, level = runner.dread! * 0.6;
    for (const ped of this.peds) {
      if (ped === runner || ped.state !== "walk" || ped.external || ped.spawn.look < 0 || ped.mood && ped.mood !== "returning") continue;
      if ((ped.x - runner.x) ** 2 + (ped.z - runner.z) ** 2 > 20) continue;
      this.alarm(ped, "panic", fear.x, fear.z, 5, level, Math.hypot(ped.x - fear.x, ped.z - fear.z));
    }
  }

  /** Frighten one walker. True when it was calm (or on its way back) until now. */
  private alarm(ped: Ped, kind: ThreatKind, x: number, z: number, seconds: number, level: number, d: number) {
    const r = this.host.random, fresh = !ped.mood || ped.mood === "returning", fire = kind === "shot" || kind === "blast";
    ped.scaredAt = this.host.time;
    // A runner under fire throws itself down at once, out of its stride.
    const running = (ped.pace ?? 0) > 2.5;
    if (fire && ped.mood === "down") {
      ped.lull = Math.max(ped.lull ?? 0, this.host.time + 2.5 + r() * 1.5); ped.panic = Math.max(ped.panic, seconds);
      // Getting up, it drops flat again; ducking, it now hits the deck.
      if (ped.ground === "rise") ped.ground = "prone";
      if (ped.ground === "duck" && d < 30) { ped.ground = "dive"; ped.downFor = 0; }
      return false;
    }
    // Flat on the ground it stays there: a gun pointed at it or a car going by does not stand it up.
    if (ped.mood === "down" && ped.ground !== "duck") return false;
    if (fire && !fresh && ped.mood !== "handsUp" && ped.mood !== "alarmed") {
      ped.fear = { x, z }; ped.threat = kind; ped.dread = Math.max(level, ped.dread ?? 0); ped.panic = Math.max(ped.panic, seconds);
      ped.mood = "alarmed"; ped.freeze = running ? 0 : 0.05 + r() * 0.15; ped.cover = undefined; ped.sprint = false;
      return false;
    }
    // A lesser fright from somewhere else does not turn someone already reacting to a greater one.
    if (!fresh && kind !== "aim" && level < (ped.dread ?? 0) * 0.8) { ped.panic = Math.max(ped.panic, seconds * 0.5); return false; }
    ped.fear = { x, z }; ped.threat = kind; ped.dread = Math.max(level, fresh ? 0 : ped.dread ?? 0); ped.panic = Math.max(ped.panic, seconds);
    if (fresh) {
      ped.freeze = fire && running ? 0 : kind === "car" || fire ? 0.05 + r() * 0.2 : 0.15 + d / 60 + r() * 0.5;
      ped.mood = "alarmed"; ped.cover = undefined;
      if (!ped.trail?.length) ped.trail = [ped.x, ped.z];
    } else if (ped.mood !== "alarmed" && (kind === "aim" ? ped.mood !== "handsUp" : (kind === "car" || kind === "blast" || d < 12) && ped.mood !== "fleeing" && !ped.cover?.in)) {
      // Something worse, or closer: decide again. One still startled decides on the latest fright when its beat ends,
      // so a threat repeated every tick (a car bearing down) does not hold it frozen.
      ped.mood = "alarmed"; ped.freeze = 0.1;
    }
    return fresh;
  }

  /** The startled beat is over: answer the fright by temperament. */
  private choose(ped: Ped) {
    const fear = ped.fear!, d = Math.hypot(ped.x - fear.x, ped.z - fear.z), t = temperament(ped.spawn.look), kind = ped.threat;
    let mood: Mood;
    if (kind === "aim") mood = "handsUp";
    else if ((kind === "shot" || kind === "blast") && !ped.sprint) {
      mood = "down"; ped.lull = this.host.time + 2.5 + this.host.random() * 1.5; ped.downFor = 0;
      ped.ground = kind === "shot" && d > 30 ? "duck" : (ped.pace ?? 0) > 2.5 ? "runDive" : "dive";
    }
    else if (kind === "car") mood = "fleeing";
    else if (t === "filmer" && (d > 16 || kind === "body")) mood = "filming";
    else if (t === "cowerer" && d < 50 && !ped.sprint) mood = "cowering";
    else if (t === "hider" && (ped.cover = this.findCover(ped, fear))) mood = "hiding";
    else mood = "fleeing";
    ped.mood = mood;
    if (mood !== "down") ped.ground = undefined;
    if (mood === "down") this.tally.dove++;
    else if (mood === "fleeing") this.tally.fled++;
    else if (mood === "cowering") this.tally.cowered++;
    else if (mood === "handsUp") this.tally.handsUp++;
    else if (mood === "filming") this.tally.filmed++;
    const barks = { down: "cower", fleeing: "run", hiding: "hide", cowering: "cower", handsUp: "beg", filming: "film" } as const;
    if (kind !== "car") this.bark(ped, kind === "body" && mood !== "filming" ? "body" : barks[mood as keyof typeof barks]);
  }

  /** Shout, now and then: at most once in six seconds each. */
  private bark(ped: Ped, bark: Bark) {
    if (this.host.time - (ped.barkAt ?? -99) < 6 || this.host.random() > 0.45) return;
    ped.barkAt = this.host.time;
    this.barks.push({ ped, bark });
    if (this.barks.length > 8) this.barks.shift();
  }

  /**
   * Somewhere to crouch out of sight of the threat, within a dozen metres and not toward it: just behind a standing
   * stand, bin or bench, a car, or a wall (a spot the walker may stand on with no-go ground just beyond it on the
   * threat's side). The nearest wins.
   */
  private findCover(ped: Ped, fear: { x: number; z: number }) {
    const from = Math.hypot(ped.x - fear.x, ped.z - fear.z), open = (x: number, z: number) => !this.walkable || this.walkable(x, z);
    const clear = (x: number, z: number) => open(x, z) && !this.shelter?.blocks(x, z) && !this.standing(x, z);
    let best: { x: number; z: number } | undefined, near = 12;
    const offer = (x: number, z: number) => {
      const d = Math.hypot(x - ped.x, z - ped.z);
      if (d < near && Math.hypot(x - fear.x, z - fear.z) >= from - 1 && clear(x, z)) { best = { x, z }; near = d; return true; }
      return false;
    };
    // Behind something solid: step out from it, away from the threat, to the first clear spot.
    const behind = (x: number, z: number, r: number) => {
      const d = Math.hypot(x - fear.x, z - fear.z) || 1, ux = (x - fear.x) / d, uz = (z - fear.z) / d;
      for (const t of [r + 0.4, r + 0.8, r + 1.3]) if (offer(x + ux * t, z + uz * t)) return;
    };
    const cx = Math.floor(ped.x / 8), cz = Math.floor(ped.z / 8);
    for (let ix = cx - 2; ix <= cx + 2; ix++) for (let iz = cz - 2; iz <= cz + 2; iz++) for (const i of this.grid.get((ix + 4096) * 8192 + iz + 4096) ?? []) {
      const p = this.props[i], h = propKinds[p.kind].half;
      if (!p.broken && !p.gone && h[1] > 0.35 && Math.max(h[0], h[2]) > 0.25) behind(p.x, p.z, Math.max(h[0], h[2]));
    }
    for (const car of this.shelter?.near(ped.x, ped.z, 14) ?? []) behind(car.x, car.z, 0.9);
    for (const reach of [2.5, 4, 6, 8.5]) {
      if (reach >= near) break;
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2, x = ped.x + Math.sin(a) * reach, z = ped.z + Math.cos(a) * reach, d = Math.hypot(x - fear.x, z - fear.z);
        if (!open(x + (fear.x - x) / d * 0.9, z + (fear.z - z) / d * 0.9)) offer(x, z);
      }
    }
    return best;
  }

  /** True where a standing prop solid enough to crouch behind is. */
  private standing(x: number, z: number) {
    for (const i of this.grid.get(cell(x, z)) ?? []) {
      const p = this.props[i], h = propKinds[p.kind].half, r = Math.max(h[0], h[2]);
      if (!p.broken && !p.gone && h[1] > 0.35 && r > 0.25 && Math.hypot(x - p.x, z - p.z) < r + 0.15) return true;
    }
    return false;
  }

  /** One step of a frightened walker's reaction. */
  private react(ped: Ped, dt: number) {
    const fear = ped.fear!, face = () => { ped.heading = Math.atan2(fear.x - ped.x, -(fear.z - ped.z)); ped.pace = 0; };
    ped.panic = Math.max(0, ped.panic - dt);
    if ((ped.held ?? 0) > this.host.time && ped.mood !== "down") { ped.pace = 0; return; }
    if (ped.mood === "alarmed") {
      if ((ped.freeze = (ped.freeze ?? 0) - dt) > 0) return face();
      this.choose(ped);
    }
    if (ped.mood === "down") {
      const t = ped.downFor = (ped.downFor ?? 0) + dt, g = ped.ground, away = Math.atan2(ped.x - fear.x, ped.z - fear.z);
      if (g === "ko" || g === "getUp") {
        // The clips fall and rise in place: it slides a metre back as it goes down, and forward over its feet as it stands.
        const up = t - (ped.riseAt ?? 0), f = g === "ko" ? (t < 1.4 ? -0.7 : 0) : up > 2.2 && up < 3.55 ? 0.45 : 0;
        const x = ped.x + Math.sin(ped.heading) * f * dt, z = ped.z - Math.cos(ped.heading) * f * dt;
        if (f && (!this.walkable || this.walkable(x, z))) { ped.x = x; ped.z = z; }
        ped.pace = 0; ped.panic = Math.max(ped.panic, 4);
        if (g === "ko" && this.host.time >= ped.lull!) { ped.ground = "getUp"; ped.riseAt = t; }
        if (g === "getUp" && up > 3.85) { Object.assign(ped, { ground: undefined, mood: "fleeing", sprint: true }); ped.panic = 6; this.tally.fled++; this.bark(ped, "run"); }
        return;
      }
      ped.heading = Math.atan2(ped.x - fear.x, -(ped.z - fear.z)); ped.pace = 0; ped.panic = Math.max(ped.panic, 4);
      const up = () => { ped.ground = undefined; ped.sprint = true; ped.threat = "panic"; this.choose(ped); };
      if (g === "duck") { if (t > 1.3) up(); return; }
      if (g === "rise") { if (t > ped.riseAt! + 1.6) up(); return; }
      if (g === "dive" || g === "runDive") {
        // The dive carries it a metre or two; the clip is cut in flight (it rolls over after) and blends into lying
        // flat. Then about half crawl off and the rest stay down.
        if (t < 0.5) this.go(ped, away, g === "runDive" ? 3.5 : 2, dt);
        if (t > 0.5) ped.ground = (ped.spawn.look * 0.618) % 1 < 0.5 ? "crawl" : "prone";
        return;
      }
      if (g === "crawl") this.go(ped, away, 0.45, dt);
      if (this.host.time >= (ped.lull ?? 0)) { ped.ground = "rise"; ped.riseAt = t; }
      return;
    }
    if (ped.mood === "brawling") {
      // Close in at a run, square up at arm's length and swing every second or so. A foe gone 25 m for 3 s is let go.
      const foe = ped.foe!, dx = foe.x - ped.x, dz = foe.z - ped.z, d = Math.hypot(dx, dz) || 1e-6;
      ped.lost = d > 25 ? (ped.lost ?? 0) + dt : 0;
      if (ped.lost > 3) { ped.foe = undefined; ped.panic = 0; }
      else {
        ped.panic = Math.max(ped.panic, 4); ped.fear = foe;
        // A foe just the other side of a wall is not in reach: it goes round by the doorway.
        const walled = d < 1.5 && !!this.shield?.(ped.x, ped.z, foe.x, foe.z), way = d > 1.1 || walled ? this.route?.(ped.x, ped.z, foe.x, foe.z) : undefined;
        if (d > 1.1 || walled) this.go(ped, way ? Math.atan2(way.x - ped.x, way.z - ped.z) : Math.atan2(dx, dz), Math.min(Math.max(ped.spawn.speed, 1.3) * 2.7, walled ? Infinity : (d - 1) / dt), dt);
        else { if (d < 0.8) this.go(ped, Math.atan2(-dx, -dz), 1, dt); ped.heading = Math.atan2(dx, -dz); ped.pace = 0; }
        if (this.host.time >= ped.swingAt!) {
          // Each blow of the swing lands at its contact; after the last, the next swing starts as this one's arm comes back.
          const s = ped.swing!, kind = swingKinds[s.k];
          if (d < 1.5 && !walled && (Math.sin(ped.heading) * dx - Math.cos(ped.heading) * dz) / d > 0.5) { this.swings.push(ped); if (this.swings.length > 8) this.swings.shift(); }
          if (++s.n < kind.hits.length) ped.swingAt = s.at + kind.hits[s.n];
          else this.swingFrom(ped, s.at + kind.end * 0.75 + 0.1 + this.host.random() * 0.45);
        }
        return;
      }
    }
    if (ped.panic === 0) {
      // Over. Walk back to the route the way it came.
      ped.fear = ped.cover = undefined; ped.dread = 0; ped.pace = undefined; ped.sprint = false;
      ped.mood = ped.trail && ped.trail.length > 2 ? "returning" : undefined;
      if (!ped.mood) ped.trail = undefined;
      return;
    }
    ped.dread = Math.max(0, (ped.dread ?? 0) - dt * 0.08);
    const run = Math.max(ped.spawn.speed, 1.3) * (ped.sprint ? 4.2 : 2.7), away = Math.atan2(ped.x - fear.x, ped.z - fear.z);
    if (ped.mood === "fleeing") { this.go(ped, away, run, dt); return; }
    if (ped.mood === "hiding" && ped.cover && !ped.cover.in) {
      const c = ped.cover, dx = c.x - ped.x, dz = c.z - ped.z, d = Math.hypot(dx, dz);
      if (d > 0.35) { this.go(ped, Math.atan2(dx, dz), Math.min(run, d / dt), dt); return; }
      c.in = true; this.tally.hid++;
    }
    // Filming from a distance stops being a good idea when the trouble comes close.
    if (ped.mood === "filming" && Math.hypot(ped.x - fear.x, ped.z - fear.z) < 12) { ped.mood = "fleeing"; this.tally.fled++; this.bark(ped, "run"); return; }
    face();
  }

  /**
   * Move toward a heading (radians, 0 is +Z), round whatever is in the way, or stay put if cornered. Each walker
   * keeps to one side when it has to turn, so a crowd splits round a corner instead of bunching. Off its route it
   * leaves a trail to come back by.
   */
  private go(ped: Ped, heading: number, pace: number, dt: number, mark = true) {
    if (ped.limp) pace *= 0.4;
    const side = ped.spawn.look % 2 ? 1 : -1;
    for (const turn of [0, 0.6, -0.6, 1.25, -1.25, 1.9, -1.9]) {
      const a = heading + turn * side, dx = Math.sin(a), dz = Math.cos(a);
      // Clear ahead, and clear where it steps to: running along a wall, the way ahead can be open while the wall is at its shoulder.
      if (this.walkable && (!this.walkable(ped.x + dx * 0.9, ped.z + dz * 0.9) || !this.walkable(ped.x + dx * pace * dt, ped.z + dz * pace * dt))) continue;
      ped.x += dx * pace * dt; ped.z += dz * pace * dt;
      ped.heading = Math.atan2(dx, -dz); ped.phase += pace * dt * 2.4; ped.pace = pace;
      if (mark && ped.trail) this.mark(ped.trail, ped.x, ped.z);
      return true;
    }
    ped.pace = 0;
    return false;
  }

  /** Add a point to a trail every metre and a half. Coming back near an earlier point cuts out the loop. */
  private mark(trail: number[], x: number, z: number) {
    const n = trail.length;
    if (Math.hypot(x - trail[n - 2], z - trail[n - 1]) < 1.5) return;
    for (let k = 0; k < n - 4; k += 2) if (Math.hypot(x - trail[k], z - trail[k + 1]) < 1.2) { trail.length = k + 2; return; }
    trail.push(x, z);
    // ponytail: a very long chase keeps every other point. The walk back steers round anything it then cuts across.
    if (trail.length > 240) { const kept = trail.filter((_, j) => (j >> 1) % 2 === 0); trail.length = 0; trail.push(...kept, x, z); }
  }

  /** Walk back briskly along the trail to where the walker left its route, then carry on along it. */
  private retrace(ped: Ped, dt: number) {
    const t = ped.trail ?? [], n = t.length, dx = t[n - 2] - ped.x, dz = t[n - 1] - ped.z, d = Math.hypot(dx, dz);
    if (!(d >= 0.4)) {
      t.length = Math.max(0, n - 2);
      if (!t.length) { ped.mood = ped.trail = undefined; ped.pace = undefined; }
      return;
    }
    // Something now stands in the way (a stopped car): skip to the next point once close.
    if (!this.go(ped, Math.atan2(dx, dz), Math.min(ped.spawn.speed * 1.4, d / dt), dt, false) && d < 3) t.length = n - 2;
  }

  private spin(amount: number) { const r = this.host.random; return { x: (r() - 0.5) * amount, y: (r() - 0.5) * amount, z: (r() - 0.5) * amount }; }

  private breakProp(i: number, car: Car, carIndex: number) {
    const p = this.props[i], kind = propKinds[p.kind], speed = car.speed, drama = streetTuning.drama;
    p.broken = true;
    p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    const side = Math.sign(dot(sub(p, car.pos), car.right)) || 1;
    p.body.setLinvel(add(addScaled(scale(car.vel, 0.85), car.up, (2 + speed * 0.12) * drama), scale(car.right, side * speed * 0.15)), true);
    p.body.setAngvel(this.spin((6 + speed * 0.3) * drama), true);
    car.body.applyImpulse(scale(unit(car.vel), -Math.min(kind.mass * speed * 0.8, car.spec.mass * 2)), true);
    car.trauma = Math.min(1, car.trauma + Math.min(0.5, kind.mass * speed / 9000));
    this.events.push({ type: "break", prop: i, kind: p.kind, car: carIndex, speed, at: { x: p.x, y: p.y + kind.half[1], z: p.z } });
    this.loosen(i, car.vel);
  }

  /** A standing prop is knocked loose by something other than a car, such as a shot, and leaves with this velocity. */
  knockProp(i: number, velocity: V3) {
    const p = this.props[i];
    if (p.broken || p.gone) return false;
    p.broken = true;
    p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    p.body.setLinvel(velocity, true);
    p.body.setAngvel(this.spin(5 * streetTuning.drama), true);
    this.loosen(i, velocity);
    return true;
  }

  /** A walker goes down with this velocity, without a car. */
  knockPed(i: number, velocity: V3) {
    if (!this.peds[i] || !["walk","ride","down"].includes(this.peds[i].state)) return false;
    this.ragdoll(i, velocity);
    return true;
  }

  /** Bookkeeping for a prop that has just come loose: spill what it carries and retire the oldest past the cap. */
  private loosen(i: number, velocity: V3) {
    const p = this.props[i], kind = propKinds[p.kind];
    this.loose.push(i);
    const load = cargo[p.kind];
    if (load) this.scatter(load[0], load[1], { x: p.x, y: p.y + kind.half[1], z: p.z }, velocity);
    while (this.loose.length > streetTuning.looseCap) {
      const old = this.props[this.loose.shift()!];
      if (old.gone) continue;
      this.host.world.removeRigidBody(old.body);
      old.gone = true;
    }
  }

  private ragdoll(i: number, velocity: V3) {
    const ped = this.peds[i], { world } = this.host, q = yawQuat(ped.heading), root = { x: ped.x, y: ped.y, z: ped.z };
    if(ped.makeRagdoll)ped.makeRagdoll(world,velocity);
    else {
    ped.parts = pedParts.map((part, n) => {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...Object.values(add(root, rotate(q, { x: part.at[0], y: part.at[1], z: part.at[2] }))) as [number, number, number])
        .setRotation(q).setLinvel(velocity.x, velocity.y, velocity.z).setAngvel(this.spin(n ? 3 : 9 * streetTuning.drama))
        .setGravityScale(streetTuning.gravity).setLinearDamping(0.05).setAngularDamping(0.9).setCcdEnabled(n === 0));
      const [a, b, c] = part.size;
      const shape = part.shape === "box" ? RAPIER.ColliderDesc.cuboid(a, b, c) : part.shape === "ball" ? RAPIER.ColliderDesc.ball(a) : RAPIER.ColliderDesc.capsule(b, a);
      world.createCollider(shape.setMass(part.mass).setFriction(0.8).setRestitution(0.2).setCollisionGroups(groups(BODY, GROUND | WALL | CAR | PROP)), body);
      return body;
    });
    pedParts.forEach((part, n) => {
      if (part.parent < 0) return;
      const parent = pedParts[part.parent];
      const a = { x: part.joint[0] - parent.at[0], y: part.joint[1] - parent.at[1], z: part.joint[2] - parent.at[2] };
      const b = { x: part.joint[0] - part.at[0], y: part.joint[1] - part.at[1], z: part.joint[2] - part.at[2] };
      if (part.knee) (world.createImpulseJoint(RAPIER.JointData.revolute(a, b, { x: 1, y: 0, z: 0 }), ped.parts[part.parent], ped.parts[n], true) as RAPIER.RevoluteImpulseJoint).setLimits(-2.3, 0.05);
      else world.createImpulseJoint(RAPIER.JointData.spherical(a, b), ped.parts[part.parent], ped.parts[n], true);
    });
    }
    const first = ped.state === "walk" || ped.state === "ride";
    ped.state = "ragdoll"; ped.hitAt = this.host.time; ped.mood = ped.fear = ped.trail = undefined;
    if (first) this.onFall?.(ped, i);
    this.ragdolls.push(i);
    this.threat("body", ped.x, ped.z, 14, 6, 0.6);
    if (this.ragdolls.length > (ped.makeRagdoll?32:streetTuning.ragdollCap)) {
      const oldest=this.ragdolls.find(n=>!this.peds[n].makeRagdoll || this.peds[n].parts.every(b=>len(b.linvel())<.65));
      if(oldest!==undefined)this.settle(oldest);
    }
  }

  /** Keep the pose the body came to rest in and hand its bodies back to the solver. */
  releasePed(ped:Ped){
    const i=this.peds.indexOf(ped);
    if(i<0)return;
    if(ped.parts.length)this.settle(i);
    ped.state="gone";ped.makeRagdoll=undefined;ped.pose=[];
  }

  private settle(i: number) {
    const ped = this.peds[i];
    ped.pose = ped.parts.map(part => ({ p: part.translation(), q: part.rotation() }));
    for (const part of ped.parts) this.host.world.removeRigidBody(part);
    ped.parts = []; ped.state = "down";
    this.ragdolls = this.ragdolls.filter(n => n !== i);
  }

  private wreck(i: number, car: Car, carIndex: number) {
    const m = this.movers[i], kind = moverKinds[m.spawn.kind], [hx, hy, hz] = kind.half, { world } = this.host;
    const velocity = scale(yawForward(m.pose.yaw), m.speed), isCar = m.spawn.kind === "car";
    m.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(m.pos.x, m.pos.y + 0.12, m.pos.z).setRotation(yawQuat(m.pose.yaw))
      .setLinvel(velocity.x, velocity.y, velocity.z).setGravityScale(isCar ? carTuning.gravity : streetTuning.gravity).setLinearDamping(0.5).setAngularDamping(0.5).setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setMass(kind.mass).setFriction(0.7).setRestitution(0.2)
      .setCollisionGroups(groups(isCar ? CAR : PROP, GROUND | WALL | CAR | PROP | BODY)), m.body);
    m.state = "wreck";
    const closing = len(sub(car.vel, velocity));
    if (!isCar) {
      // A motorcycle is light enough to be thrown outright, and its rider leaves the seat.
      m.body.setLinvel(addScaled(add(scale(velocity, 0.2), scale(car.vel, 0.8)), car.up, 3 * streetTuning.drama), true);
      m.body.setAngvel(this.spin(8 * streetTuning.drama), true);
      const rider = this.peds[m.rider];
      rider.y += 0.35;
      this.ragdoll(m.rider, addScaled(add(scale(velocity, 0.3), scale(car.vel, 0.7)), car.up, 4.5 + closing * 0.1 * streetTuning.drama));
      this.events.push({ type: "pedHit", ped: m.rider, car: carIndex, speed: closing, at: { ...m.pos } });
    }
    this.events.push({ type: "wreck", mover: i, kind: m.spawn.kind, car: carIndex, speed: closing, at: { ...m.pos } });
  }

  /** Where a ragdoll segment is, live or at rest. */
  partPose(ped: Ped, n: number) {
    return ped.parts.length ? { p: ped.parts[n].translation(), q: ped.parts[n].rotation() } : ped.pose[n];
  }
}
