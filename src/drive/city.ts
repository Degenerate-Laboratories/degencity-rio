// The driving sim inside the city: one race car on the streets the game draws. Ground is built cell by cell
// from the street tiles and the structures over and under them, kept around the car and dropped behind it.
// No renderer here: the game poses its own car model from `car`.
import type { Collider, RigidBody } from "@dimforge/rapier3d-compat";
import type { Car } from "./car";
import type { CarSpec } from "./cars";
import { wrapAngle, type Pose, type Quat, type V3 } from "./math";
import { DriveSim, STEP, type DriveEvent } from "./sim";
import { tileGround, type TileFaces } from "./tiles";

/** What the city supplies: its street tiles, the height sampler they are drawn with and its hidden-face rule. */
export interface CityGround {
  tiles: ReadonlyMap<string, TileFaces>; scale: number; cell: number;
  height(x: number, z: number): number; roadLevel: number; walkLevel: number;
  /** The renderer's test for a street vertex it does not draw (the hood over a tunnel mouth). */
  mouthSide?(x: number, z: number): number;
  /** Bridge, tunnel and stacked-road surfaces in a cell, as world positions and triangle indices. */
  strips?(key: string): { positions: ArrayLike<number>; indices: ArrayLike<number> } | undefined;
}

export class CityDrive {
  readonly sim: DriveSim;
  readonly raceVehicles=new Map<Car,{paint:number;take():void}>();
  get car():Car {return this.sim.cars[0];}
  /** Called when a ground cell comes in (true) or is dropped (false), so the game can fill or clear its streets. */
  onCell?: (key: string, live: boolean) => void;
  /** Everything the sim reported during the last update, across all of its steps. */
  events: DriveEvent[] = [];
  /** Sweep the vehicle across breakable scenery before correcting wall contacts. */
  beforeWallCheck?: (car:Car,elapsed:number)=>void;
  /**
   * Called before each fixed step of an update with its index and the number of steps this update takes, so the
   * game can move what it drives (traffic bodies) in time with the sim and act on contacts before they happen.
   */
  beforeStep?: (step: number, steps: number) => void;
  /** Milliseconds the slowest ground cell took to build, for the frame-time record. */
  slowestBuild = 0;
  walkerFocus?: {x:number;z:number};
  private readonly ground: CityGround;
  private readonly cells = new Map<string, Collider[]>();
  private readonly patch: RigidBody;
  private pending = 0;
  private good?: { p: V3; q: Quat };
  private stuck = 0;
  private sinceBlocked = 9;

  static async create(spec: CarSpec, ground: CityGround, pose: Pose) {
    const drive = new CityDrive(await DriveSim.create(), ground);
    drive.stream(pose.x, pose.z, 9);
    drive.sim.addCar(spec, pose);
    drive.car.assist = true;
    return drive;
  }

  selectCar(car:Car){
    this.sim.selectPlayerCar(car);this.good=undefined;this.stuck=0;this.pending=0;this.sinceBlocked=9;
  }

  private constructor(sim: DriveSim, ground: CityGround) {
    this.sim = sim; this.ground = ground;
    this.patch = sim.addMovingGround(7, 7);
    this.patch.setTranslation({ x: 0, y: -1000, z: 0 }, false);
  }

  /**
   * Slide the slab of fallback ground under a point, 3 cm below the city's surface there and tilted to its
   * slope. Streets are drawn above the terrain, so on a street the wheels meet the street mesh first; on a
   * forecourt, a verge or the sand, where this sim holds no mesh, they meet the slab. `slab` is the car's own
   * by default; the game passes others from `sim.addMovingGround` for loose bodies, with `turn`, the heading
   * the slab is laid along after its tilt.
   */
  underlay(x: number, z: number, from: number, terrain: (x: number, z: number, from?: number) => number, now = false, slab = this.patch, turn?: Quat) {
    const y = terrain(x, z, from), reach = 3;
    const dx = (terrain(x + reach, z, y) - terrain(x - reach, z, y)) / (2 * reach), dz = (terrain(x, z + reach, y) - terrain(x, z - reach, y)) / (2 * reach);
    // Rotate up onto the surface normal (-dx, 1, -dz), capped so a wall beside the road cannot stand the slab on edge.
    const sx = Math.max(-0.5, Math.min(0.5, dx)), sz = Math.max(-0.5, Math.min(0.5, dz)), length = Math.hypot(sx, 1, sz);
    const n = { x: -sx / length, y: 1 / length, z: -sz / length }, w = 1 + n.y, k = Math.sqrt(2 * w);
    let q = { x: n.z / k, y: 0, z: -n.x / k, w: w / k };
    // The tilt after a turn about the vertical, as one rotation: the tilt quaternion times the turn.
    if (turn) q = { x: q.x * turn.w - q.z * turn.y, y: q.w * turn.y, z: q.z * turn.w + q.x * turn.y, w: q.w * turn.w };
    const p = { x: x - n.x * 0.13, y: y - 0.03 - n.y * 0.1, z: z - n.z * 0.13 };
    if (now) { slab.setTranslation(p, true); slab.setRotation(q, true); }
    else { slab.setNextKinematicTranslation(p); slab.setNextKinematicRotation(q); }
  }

  get cellCount() { return this.cells.size; }
  /** The cells that currently have ground, for a game that attaches after the first ones were built. */
  get liveCells() { return [...this.cells.keys()]; }

  /**
   * Keep ground under and around a point: the nine cells about it, nearest first, building at most `budget`
   * of the missing ones now. Cells more than two away are dropped. Returns how many it built.
   */
  stream(x: number, z: number, budget = 1) {
    const { cell } = this.ground, cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    const wanted: [number, number, number][] = [], requested = new Set<string>();
    const centres = [[cx,cz]];
    if (this.walkerFocus) {
      const px=Math.floor(this.walkerFocus.x/cell), pz=Math.floor(this.walkerFocus.z/cell);
      if (px!==cx || pz!==cz) centres.push([px,pz]);
    }
    if(this.sim.race?.state==="running")for(const {car} of this.sim.rivals){
      if(!car.body.isEnabled())continue;
      const px=Math.floor((car.pos.x+car.vel.x*1.5)/cell),pz=Math.floor((car.pos.z+car.vel.z*1.5)/cell);
      if(!centres.some(([x,z])=>x===px&&z===pz))centres.push([px,pz]);
    }
    for (const [col,row] of centres) for (let i=col-1;i<=col+1;i++) for(let j=row-1;j<=row+1;j++) {
      const key=i+"_"+j;
      if(this.cells.has(key) || requested.has(key))continue;
      requested.add(key);wanted.push([i,j,Math.hypot(i-col,j-row)]);
    }
    wanted.sort((a, b) => a[2] - b[2]);
    let built = 0;
    for (const [i, j] of wanted.slice(0, budget)) { this.build(i + "_" + j); built++; }
    for (const [key, colliders] of this.cells) {
      const [i, j] = key.split("_").map(Number);
      if (centres.some(([col,row])=>Math.max(Math.abs(i-col),Math.abs(j-row))<=2)) continue;
      for (const collider of colliders) this.sim.removeGround(collider);
      this.cells.delete(key);
      this.onCell?.(key, false);
    }
    return built;
  }

  private build(key: string) {
    const g = this.ground, started = performance.now(), colliders: Collider[] = [], tile = g.tiles.get(key), strips = g.strips?.(key);
    if (tile) {
      const mesh = tileGround(tile, g.scale, g.cell, g.height, g.roadLevel, g.walkLevel, g.mouthSide);
      if (mesh.indices.length) colliders.push(this.sim.addGround(mesh.vertices, mesh.indices));
    }
    if (strips?.indices.length) colliders.push(this.sim.addGround(Float32Array.from(strips.positions), Uint32Array.from(strips.indices)));
    this.cells.set(key, colliders);
    this.onCell?.(key, true);
    this.slowestBuild = Math.max(this.slowestBuild, performance.now() - started);
  }

  /** Put the car somewhere, stopped, with ground already under it. `terrain` is the city's own ground height. */
  place(pose: Pose, full = true, terrain?: (x: number, z: number, from?: number) => number) {
    this.walkerFocus=undefined;
    this.stream(pose.x, pose.z, 9);
    if (terrain) this.underlay(pose.x, pose.z, pose.y, terrain, true);
    // A ray only sees colliders the world has stepped with.
    this.sim.world.step();
    this.car.reset(pose, full);
    this.good = undefined;
    this.pending = 0;
  }

  /**
   * Advance by a frame's worth of time at the fixed step.
   * @param blocked the city's own test for a circle a car may not enter (buildings, walls, deep water).
   *   Until buildings are colliders in this world, a car that drives into one slides along it.
   * @param terrain the city's ground height under a point, nearest the given level where roads are stacked.
   *   With it the car has something to stand on wherever there is no street mesh.
   * @returns the number of steps taken and how far into the next step the frame ended, for interpolation
   */
  update(dt: number, blocked?: (x: number, z: number, radius: number) => boolean, terrain?: (x: number, z: number, from?: number) => number) {
    const car = this.car;
    this.stream(car.pos.x + car.vel.x * 1.5, car.pos.z + car.vel.z * 1.5);
    if (terrain) this.underlay(car.pos.x + car.vel.x * dt, car.pos.z + car.vel.z * dt, car.pos.y - 0.5, terrain);
    this.pending += Math.min(0.1, dt);
    let steps = 0;
    this.events = [];
    const count = Math.min(14, Math.floor(this.pending / STEP));
    for (; steps < count; steps++) { this.beforeStep?.(steps, count); this.sim.step(); this.events.push(...this.sim.events); this.pending -= STEP; }
    if (steps === 14) this.pending = 0;
    if (steps) {
      this.beforeWallCheck?.(car,steps*STEP);
      this.forgive(dt, blocked, terrain);
    }
    return { steps, alpha: this.pending / STEP };
  }

  /**
   * Something solid the city's `blocked` test cannot see, such as a traffic car, is against the car this step.
   * The unstick shove then waits as it does at a wall, rather than lifting the car into it.
   */
  held() { this.sinceBlocked = 0; }

  /**
   * Keep the drive moving. Against something solid the car slides along it instead of stopping dead; a car
   * that is trying to move and cannot is lifted free; a car on its side or roof is set back on its wheels.
   */
  private forgive(dt: number, blocked?: (x: number, z: number, radius: number) => boolean, terrain?: (x: number, z: number, from?: number) => number) {
    const car = this.car, body = car.body, I = car.input;
    if (blocked) {
      // Eight points round the outline say whether the car is in something solid.
      const w = car.spec.width / 2 - 0.35, l = car.spec.length / 2 - 0.4;
      const outline = [[0, l], [w, l * 0.6], [w, -l * 0.6], [0, -l], [-w, -l * 0.6], [-w, l * 0.6], [w, 0], [-w, 0]];
      const inside = (x: number, z: number) => outline.some(([across, along]) =>
        blocked(x + car.right.x * across + car.forward.x * along, z + car.right.z * across + car.forward.z * along, 0.4));
      const p = body.translation();
      this.sinceBlocked += dt;
      if (!inside(p.x, p.z)) this.good = { p, q: body.rotation() };
      else {
        // Contacts can be many frames apart. Limit the turn per impact and per second,
        // so a higher frame rate does not leave the nose pinned against the wall.
        const turn = 5 * Math.min(this.sinceBlocked, 1 / 30);
        this.sinceBlocked = 0;
        // Find the nearest ring on which the whole outline can clear the obstacle.
        const v = body.linvel(), speed = Math.hypot(v.x, v.z);
        let out: { x: number; z: number } | undefined;
        for (const reach of [0.12, 0.25, 0.45, 0.75, 1.2, 1.9]) {
          let best = -Infinity, sumX = 0, sumZ = 0;
          for (let k = 0; k < 16; k++) {
            const dx = Math.cos(k * Math.PI / 8) * reach, dz = Math.sin(k * Math.PI / 8) * reach;
            if (inside(p.x + dx, p.z + dz)) continue;
            sumX += dx; sumZ += dz;
            // Keep a clear fallback in case there are separate gaps either side of a corner.
            const keep = speed > 0.5 ? (dx * v.x + dz * v.z) / (reach * speed) : 0;
            if (keep > best) { best = keep; out = { x: dx, z: dz }; }
          }
          if (out) {
            // The middle of the clear arc points away from the wall. Its edges are almost tangent
            // on a shallow overlap, so bouncing off an edge would fling a head-on car sideways.
            const length = Math.hypot(sumX, sumZ);
            if (length > reach) {
              const x = sumX * reach / length, z = sumZ * reach / length;
              if (!inside(p.x + x, p.z + z)) out = { x, z };
            }
            break;
          }
        }
        if (!out) {
          // Boxed in on every side: back to where it last stood clear, stopped.
          if (this.good) { body.setTranslation(this.good.p, true); body.setRotation(this.good.q, true); }
          body.setLinvel({ x: 0, y: Math.min(0, v.y), z: 0 }, true);
        } else {
          const reach = Math.hypot(out.x, out.z), nx = out.x / reach, nz = out.z / reach;
          body.setTranslation({ x: p.x + out.x + nx * 0.03, y: p.y, z: p.z + out.z + nz * 0.03 }, true);
          // Lose only the speed going into the obstacle and scrape off a little of the rest. The rebound is a
          // nudge of at most 1.5 m/s: a real bounce off a wall at speed throws the car back down the road.
          const into = v.x * nx + v.z * nz, scrape = Math.exp(-0.5 * dt), away = into < 0 ? -into + Math.min(1.5, -into * 0.08) : 0;
          if (into < 0) body.setLinvel({ x: (v.x + nx * away) * scrape, y: v.y, z: (v.z + nz * away) * scrape }, true);
          // Keep guiding a driver holding the gas along the wall even after a square hit has cut their speed.
          const f = car.forward, nose = f.x * nx + f.z * nz, square = nose <= -0.94; // within 20° of head-on
          const driving = I.throttle > 0.3 && !I.brake && I.handbrake < 0.5 && !car.frozen;
          if (nose < -0.05 && (driving || (speed > 2 && !square))) {
            let tx = -nz, tz = nx;
            // Near square-on, the player gets to choose which way to pull out.
            const turnRight = square && Math.abs(I.steer) > 0.2 ? I.steer > 0 : f.x * tx + f.z * tz < 0;
            if (turnRight) { tx = -tx; tz = -tz; }
            const half = -wrapAngle(Math.atan2(tx, -tz) - car.yaw) * turn / 2, sin = Math.sin(half), cos = Math.cos(half), q = body.rotation();
            body.setRotation({ x: cos * q.x + sin * q.z, y: cos * q.y + sin * q.w, z: cos * q.z - sin * q.x, w: cos * q.w - sin * q.y }, true);
          }
          const spin = body.angvel();
          body.setAngvel({ x: spin.x * 0.8, y: spin.y, z: spin.z * 0.8 }, true);
          if (into < -3) car.hit(car.spec.mass * -into * 10);
        }
        car.after();
      }
    }
    // Trying to move and not moving, with nothing solid in the way: beached on a kerb or a wreck. Lift it clear and
    // give it a shove the way it is asked to go. Nose against a wall is different: there the answer is reverse.
    const asking = I.throttle > 0.3 ? 1 : I.brake > 0.3 ? -1 : 0;
    this.stuck = asking && car.speed < 0.7 && !car.frozen && I.handbrake < 0.5 && this.sinceBlocked > 1.5 ? this.stuck + dt : 0;
    if (this.stuck > 0.5) {
      const p = body.translation(), f = car.forward;
      body.setTranslation({ x: p.x, y: p.y + 0.45, z: p.z }, true);
      body.setLinvel({ x: f.x * asking * 4.5, y: 2, z: f.z * asking * 4.5 }, true);
      this.stuck = 0;
      car.after();
    }
    // On its side or roof for a moment: back on its wheels where it lies, keeping its heading.
    if (car.tipped > 0.4) {
      const y = terrain ? terrain(car.pos.x, car.pos.z, car.pos.y) : car.pos.y - 0.5;
      car.reset({ x: car.pos.x, y: y + 0.15, z: car.pos.z, yaw: car.yaw }, false);
    }
  }

  dispose() { this.sim.world.free(); }
}
