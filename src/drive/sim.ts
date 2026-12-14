// The driving simulation: one Rapier world at a fixed step holding the road, the cars and the street around them.
// It has no renderer and no page, so the gym, the headless checks and later the city all run the same code.
import RAPIER, { type Collider, type World } from "@dimforge/rapier3d-compat";
import { Car } from "./car";
import type { CarSpec } from "./cars";
import type { Course } from "./course";
import { Gunner, type GunnerEvent } from "./gunner";
import { GROUND, WALL, CAR, PROP, BODY, groups, rng, yawQuat, type Pose, type V3 } from "./math";
import type { Race, RaceEvent } from "./race";
import { Rival } from "./rival";
import { Street, type StreetEvent } from "./street";

export const STEP = 1 / 120;
/**
 * Collision group of the ground slab under a loose traffic car. Only bodies that are members of it, and so only
 * loose traffic cars, touch it: the race car's wheels and body, walkers and props pass through.
 */
export const SLAB = 32;
export type DriveEvent = StreetEvent | GunnerEvent | RaceEvent | { type: "crash"; car: number; force: number; at: V3 } | { type: "righted"; car: number };

export class DriveSim {
  readonly cars: Car[] = [];
  readonly rivals: Rival[] = [];
  readonly gunners: Gunner[] = [];
  race?: Race;
  /** Rivals' passengers shoot too. */
  dirty = true;
  time = 0;
  /** Everything that happened in the last tick, for the view, the audio and the checks. */
  events: DriveEvent[] = [];
  readonly random = rng(20261119);
  private readonly queue = new RAPIER.EventQueue(true);
  private readonly byCollider = new Map<number, number>();
  private rivalShot: number[] = [];

  static async create(course?: Course) {
    await RAPIER.init();
    return new DriveSim(new RAPIER.World({ x: 0, y: -9.81, z: 0 }), course);
  }

  readonly world: World;
  readonly course?: Course;
  readonly street: Street;

  private constructor(world: World, course?: Course) {
    this.world = world; this.course = course;
    world.timestep = STEP;
    world.numSolverIterations = 6;
    this.street = new Street(this, course);
  }

  /** Road, sidewalks and anything else wheels roll on, as one triangle mesh. */
  addGround(vertices: Float32Array, indices: Uint32Array) {
    return this.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices).setFriction(0.9).setCollisionGroups(groups(GROUND, CAR | PROP | BODY)));
  }

  /**
   * A flat slab of ground that is moved about, for wherever the world has a surface this sim holds no mesh for.
   * Position it with `setNextKinematicTranslation` and `setNextKinematicRotation` before a step. `slab` puts it in
   * the `SLAB` group, ground for loose traffic cars alone.
   */
  addMovingGround(halfWidth: number, halfDepth: number, slab = false) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(halfWidth, 0.1, halfDepth).setFriction(0.9)
      .setCollisionGroups(slab ? groups(SLAB, SLAB) : groups(GROUND, CAR | PROP | BODY)), body);
    return body;
  }

  /** A loose box with mass: a traffic car that has just been hit, a dumpster, a crate. It collides as a car does. */
  addLoose(half: V3, mass: number, pose: Pose, velocity: V3, gravity = 1) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(pose.x, pose.y + half.y, pose.z).setRotation(yawQuat(pose.yaw))
      .setLinvel(velocity.x, velocity.y, velocity.z).setGravityScale(gravity).setLinearDamping(0.35).setAngularDamping(0.5).setCcdEnabled(true));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setMass(mass).setFriction(0.7).setRestitution(0.2)
      .setCollisionGroups(groups(CAR, GROUND | WALL | CAR | PROP | BODY)), body);
    return body;
  }

  /** Drop a ground mesh the cars have left behind, such as a street tile that streamed out. */
  removeGround(collider: Collider) { this.world.removeCollider(collider, false); }

  /** A solid box: a building, a barrier, a seawall. `ground` lets wheels roll on it. */
  addBox(center: V3, half: V3, yaw = 0, ground = false) {
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(center.x, center.y, center.z).setRotation(yawQuat(yaw))
      .setFriction(ground ? 0.9 : 0.35).setRestitution(0.2).setCollisionGroups(groups(ground ? GROUND : WALL, CAR | PROP | BODY)));
  }

  addCar(spec: CarSpec, pose: Pose, rival?: { skill: number }) {
    const car = new Car(this.world, spec, pose), index = this.cars.length;
    this.cars.push(car);
    this.byCollider.set(car.collider.handle, index);
    this.gunners.push(new Gunner(this.world, this.cars, index, this.random));
    if (rival && this.course) this.rivals.push(new Rival(car, this.course, rival.skill, index + 1));
    this.rivalShot[index] = 9 + this.random() * 9;
    return car;
  }

  /** Remove the last temporary entrant without shifting gunner or collision indices. */
  removeLastOpponent(car: Car) {
    if (this.cars.length < 2 || this.cars.at(-1) !== car) return;
    const rival = this.rivals.findIndex(entry => entry.car === car);
    if (rival !== -1) this.rivals.splice(rival, 1);
    this.byCollider.delete(car.collider.handle);
    this.world.removeRigidBody(car.body);
    this.cars.pop();
    this.gunners.pop();
    this.rivalShot.pop();
  }

  selectPlayerCar(next:Car){
    const old=this.cars[0];
    if(old===next)return;
    old.input={throttle:0,brake:0,steer:0,handbrake:1,nos:0};
    old.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);old.assist=false;
    this.byCollider.delete(old.collider.handle);
    next.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);next.assist=true;
    this.cars[0]=next;this.byCollider.set(next.collider.handle,0);
    const entrant=this.race?.entrants.find(e=>e.player);
    if(entrant){entrant.car=next;entrant.last={...next.pos};next.frozen=this.race?.state==="countdown";}
  }

  /** Height of the road or ground under a point, looking down from `y`. */
  groundAt(x: number, z: number, y: number) {
    const hit = this.world.castRay(new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 40, true, undefined, groups(CAR, GROUND));
    return hit ? y - hit.timeOfImpact : undefined;
  }

  step() {
    const dt = STEP, events: DriveEvent[] = this.events = [];
    this.time += dt;
    const race = this.race, racing = !!race && race.state === "running";
    const obstacles = [...this.cars, ...this.street.movers];
    const player = race?.entrants.find(e => e.player);
    for (const rival of this.rivals) {
      const entrant = race?.entrants.find(e => e.car === rival.car);
      // City races carry their course on the driver. Match the pace of the
      // pack on straights, without moving cars or bypassing gates.
      const gap = racing && player && entrant ? (entrant.progress - player.progress) * rival.course.length / race!.gates.length : 0;
      rival.update(dt, obstacles, gap, racing);
      // A rival's passenger takes a shot when someone is close and the mood is right.
      const index = this.cars.indexOf(rival.car);
      if (this.dirty && racing && (this.rivalShot[index] -= dt) < 0) {
        this.rivalShot[index] = 10 + this.random() * 12;
        if (this.cars.some((o, i) => i !== index && Math.hypot(o.pos.x - rival.car.pos.x, o.pos.z - rival.car.pos.z) < 28)) this.gunners[index].trigger();
      }
    }
    for (const car of this.cars) if(car.body.isEnabled())car.step(dt);
    this.street.step(dt);
    for (const gunner of this.gunners) { gunner.step(dt); events.push(...gunner.events); gunner.events.length = 0; }
    this.world.step(this.queue);
    this.queue.drainContactForceEvents(event => {
      const force = event.totalForceMagnitude();
      for (const handle of [event.collider1(), event.collider2()]) {
        const index = this.byCollider.get(handle);
        if (index === undefined) continue;
        this.cars[index].hit(force);
        events.push({ type: "crash", car: index, force, at: this.cars[index].pos });
      }
    });
    this.cars.forEach((car, index) => {
      car.after();
      // A car left on its roof is set back on its wheels where it lies.
      if (car.tipped > 2) {
        car.reset({ x: car.pos.x, y: this.groundAt(car.pos.x, car.pos.z, car.pos.y + 2) ?? car.pos.y, z: car.pos.z, yaw: car.yaw }, false);
        events.push({ type: "righted", car: index });
      }
    });
    events.push(...this.street.events);
    if (race) { race.step(dt); events.push(...race.events); }
  }
}
