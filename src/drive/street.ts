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
  crate: { half: [0.3, 0.22, 0.4], mass: 6, breakSpeed: 1 },
  bench: { half: [0.9, 0.4, 0.28], mass: 40, breakSpeed: 6 },
  stall: { half: [1, 0.48, 0.55], mass: 35, breakSpeed: 4 },
  umbrella: { half: [0.12, 1.1, 0.12], mass: 6, breakSpeed: 1.5 },
  chair: { half: [0.24, 0.4, 0.24], mass: 4, breakSpeed: 0.8 },
  table: { half: [0.4, 0.37, 0.4], mass: 10, breakSpeed: 1.5 },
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

/** A walker between two points. `ride` sits on a motorcycle until it is hit. */
export interface PedSpawn { ax: number; az: number; bx: number; bz: number; y: number; speed: number; look: number; cell?: string }
export interface Ped {
  spawn: PedSpawn; x: number; y: number; z: number; heading: number; phase: number; toB: boolean; panic: number; jogging?: boolean;
  /** What the walker is running from while `panic` lasts, and how long it stands startled before it runs. */
  fear?: { x: number; z: number }; freeze?: number;
  /** Speed over the ground this step in m/s, for the view's gait. Officers (look < 0) are moved by the heat. */
  pace?: number;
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
  return y < car.pos.y + 0.9 && y + height > car.pos.y - 0.45;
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

  private readonly host: StreetHost;
  private readonly course?: Course;

  constructor(host: StreetHost, course?: Course) { this.host = host; this.course = course; }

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
        phase:s.look*7,toB:true,panic:0,hitAt:0,state:"walk"});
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
      if (ped.state === "walk" && !ped.external && ped.fear && ped.panic > 0 && ped.spawn.look >= 0) this.flee(ped, dt);
      else if (ped.state === "walk" && !ped.external) {
        const s = ped.spawn, tx = ped.toB ? s.bx : s.ax, tz = ped.toB ? s.bz : s.az, dx = tx - ped.x, dz = tz - ped.z, d = Math.hypot(dx, dz);
        if (d < 0.3) ped.toB = !ped.toB;
        else {
          const pace = s.speed * (ped.panic > 0 ? 2.6 : ped.jogging ? 1.9 : 1);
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
        if (near < 196 && car.speed > 8) ped.panic = 1.5;
        if (car.speed > 2.5 && sweeps(car, ped.x, ped.y, ped.z, 0.3, 1.75, dt)) {
          this.ragdoll(i, addScaled(scale(car.vel, 0.8), car.up, 3 + car.speed * 0.1 * streetTuning.drama));
          this.events.push({ type: "pedHit", ped: i, car: carIndex, speed: car.speed, at: { x: ped.x, y: ped.y + 1, z: ped.z } });
          car.body.applyImpulse(scale(unit(car.vel), -Math.min(70 * car.speed * 0.6, car.spec.mass)), true);
        }
      });
      if (ped.state === "ragdoll" && (time - ped.hitAt > 7 || (time - ped.hitAt > 1.5 && ped.parts.every(part => len(part.linvel()) < 0.12)))) this.settle(i);
    });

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

  /**
   * Something frightening happened here (a shot, a blast, a body): walkers within `radius` run from it for about
   * `seconds`. Those further off start later, as the sound and the sight of others running reaches them. Returns
   * the few who cry out, for the game's sound.
   */
  scare(x: number, z: number, radius: number, seconds: number) {
    const r = this.host.random, cries: Ped[] = [];
    for (const ped of this.peds) {
      if (ped.state !== "walk" || ped.external || ped.spawn.look < 0) continue;
      const d = Math.hypot(ped.x - x, ped.z - z);
      if (d > radius) continue;
      if (ped.panic <= 0 || !ped.fear) {
        ped.freeze = 0.15 + d / 60 + r() * 0.5;
        if (cries.length < 3 && r() < 0.3) cries.push(ped);
      }
      ped.fear = { x, z }; ped.panic = Math.max(ped.panic, seconds * (0.7 + r() * 0.6));
    }
    return cries;
  }

  /** Run from what frightened the walker: straight away from it, round whatever is in the way, or stay put if cornered. */
  private flee(ped: Ped, dt: number) {
    ped.panic = Math.max(0, ped.panic - dt);
    if (ped.panic === 0) { ped.fear = undefined; ped.pace = undefined; return; }
    if ((ped.freeze = (ped.freeze ?? 0) - dt) > 0) { ped.pace = 0; return; }
    const fear = ped.fear!, away = Math.atan2(ped.x - fear.x, ped.z - fear.z), pace = Math.max(ped.spawn.speed, 1.3) * 2.7;
    // Each walker keeps to one side when it has to turn, so a crowd splits round a corner instead of bunching.
    const side = ped.spawn.look % 2 ? 1 : -1;
    for (const turn of [0, 0.6, -0.6, 1.25, -1.25, 1.9, -1.9]) {
      const a = away + turn * side, dx = Math.sin(a), dz = Math.cos(a);
      if (this.walkable && !this.walkable(ped.x + dx * 0.9, ped.z + dz * 0.9)) continue;
      ped.x += dx * pace * dt; ped.z += dz * pace * dt;
      ped.heading = Math.atan2(dx, -dz); ped.phase += pace * dt * 2.4; ped.pace = pace;
      return;
    }
    ped.pace = 0;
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
    ped.state = "ragdoll"; ped.hitAt = this.host.time;
    this.ragdolls.push(i);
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
