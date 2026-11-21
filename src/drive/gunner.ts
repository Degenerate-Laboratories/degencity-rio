// The passenger. One key asks them to lean out and shoot the nearest rival's tyres. They pick the target, aim
// and fire a burst on their own, and how well they do depends on range, relative speed and how hard the car is cornering.
import RAPIER, { type World } from "@dimforge/rapier3d-compat";
import type { Car } from "./car";
import { BODY, CAR, GROUND, PROP, WALL, add, addScaled, cross, dot, groups, len, rotate, scale, sub, unit, type V3 } from "./math";

export const gunnerTuning = { range: 55, error: 1, magazine: 12, burst: 6, interval: 0.17, lean: 0.4, reload: 2.2 };

export type GunnerEvent =
  | { type: "lean"; car: number } | { type: "noTarget"; car: number } | { type: "reload"; car: number }
  | { type: "shot"; car: number; from: V3; to: V3; hit: "tyre" | "car" | "world" | "none" }
  | { type: "tyre"; car: number; target: number; wheel: number; at: V3 };

export class Gunner {
  state: "idle" | "lean" | "fire" | "reload" = "idle";
  ammo = gunnerTuning.magazine;
  target = -1;
  /** 0–1 how far out of the window they are, for the view. */
  out = 0;
  events: GunnerEvent[] = [];
  private t = 0;
  private left = 0;

  private readonly world: World;
  private readonly cars: Car[];
  readonly index: number;
  private readonly random: () => number;

  constructor(world: World, cars: Car[], index: number, random: () => number) { this.world = world; this.cars = cars; this.index = index; this.random = random; }

  private get car() { return this.cars[this.index]; }
  /** The muzzle: just outside the right-hand window. */
  muzzle(): V3 { const c = this.car; return add(add(c.pos, scale(c.right, c.spec.width / 2 + 0.25)), add(scale(c.up, 0.5), scale(c.forward, 0.15))); }

  /** Ask for an attempt. Ignored while one is under way. */
  trigger() {
    if (this.state !== "idle") return;
    if (!this.ammo) { this.state = "reload"; this.t = gunnerTuning.reload; this.events.push({ type: "reload", car: this.index }); return; }
    this.target = this.pick();
    if (this.target < 0) { this.events.push({ type: "noTarget", car: this.index }); return; }
    this.state = "lean"; this.t = gunnerTuning.lean; this.left = Math.min(gunnerTuning.burst, this.ammo);
    this.events.push({ type: "lean", car: this.index });
  }

  /** Nearest rival in range that still has a tyre worth shooting. */
  private pick() {
    let best = -1, bestD = gunnerTuning.range;
    this.cars.forEach((other, i) => {
      const d = len(sub(other.pos, this.car.pos));
      if (i !== this.index && d < bestD && other.flats < 4) { best = i; bestD = d; }
    });
    return best;
  }

  /** The sim drains `events` after each tick, so a trigger between ticks is not lost. */
  step(dt: number) {
    this.out += ((this.state === "lean" || this.state === "fire" ? 1 : 0) - this.out) * Math.min(1, dt * 9);
    if (this.state === "idle") return;
    this.t -= dt;
    if (this.t > 0) return;
    if (this.state === "reload") { this.ammo = gunnerTuning.magazine; this.state = "idle"; return; }
    const target = this.cars[this.target];
    if (this.left <= 0 || !target || target.flats === 4 || len(sub(target.pos, this.car.pos)) > gunnerTuning.range * 1.2) {
      this.state = this.ammo ? "idle" : "reload";
      if (!this.ammo) { this.t = gunnerTuning.reload; this.events.push({ type: "reload", car: this.index }); }
      return;
    }
    this.state = "fire"; this.t = gunnerTuning.interval; this.left--; this.ammo--;
    this.fire(target);
  }

  private fire(target: Car) {
    const c = this.car, from = this.muzzle(), q = target.body.rotation();
    // Aim at the closest tyre that still holds air.
    let wheel = -1, centre = target.pos, near = Infinity;
    target.wheels.forEach((w, i) => {
      const at = add(target.pos, rotate(q, target.wheelLocal(w))), d = len(sub(at, from));
      if (!w.flat && d < near) { near = d; wheel = i; centre = at; }
    });
    const line = unit(sub(centre, from));
    // Their aim wanders with range, closing speed, their own car's cornering and shooting across the roof.
    const across = dot(sub(target.pos, c.pos), c.right) < 0 ? 1.8 : 1;
    const spread = (0.012 + near * 0.0006 + len(sub(target.vel, c.vel)) * 0.0012 + Math.abs(c.yawRate) * 0.03 + c.trauma * 0.05) * across * gunnerTuning.error;
    const a = unit(cross(line, { x: 0, y: 1, z: 0 })), b = cross(a, line);
    const wobble = () => (this.random() + this.random() + this.random() - 1.5) * spread * 1.4;
    const dir = unit(add(add(line, scale(a, wobble())), scale(b, wobble())));

    // The tyre is a sphere at the wheel. The shot reaches it unless the world or a body is in the way first.
    const rel = sub(centre, from), along = dot(rel, dir), miss = len(sub(rel, scale(dir, along)));
    const radius = target.wheelRadius(target.wheels[Math.max(0, wheel)]) + 0.02;
    const reach = wheel >= 0 && along > 0 && miss < radius ? along - Math.sqrt(radius * radius - miss * miss) : Infinity;
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(from, dir), 120, true, undefined, groups(BODY, GROUND | WALL | CAR | PROP | BODY), undefined, c.body);
    // A wheel sits partly under the bodywork, so the target's own shell only blocks a shot that hits it well short.
    const blockedAt = hit ? hit.timeOfImpact + (hit.collider.handle === target.collider.handle ? 0.6 : 0.05) : Infinity;
    if (reach < blockedAt) {
      target.puncture(wheel);
      // One tyre is the job. They duck back in.
      this.left = 0;
      const at = addScaled(from, dir, reach);
      this.events.push({ type: "shot", car: this.index, from, to: at, hit: "tyre" }, { type: "tyre", car: this.index, target: this.target, wheel, at });
      return;
    }
    if (!hit) { this.events.push({ type: "shot", car: this.index, from, to: addScaled(from, dir, 120), hit: "none" }); return; }
    const at = addScaled(from, dir, hit.timeOfImpact), struck = hit.collider.parent();
    // Loose things get a shove from the round.
    if (struck?.isDynamic()) struck.applyImpulseAtPoint(scale(dir, 60), at, true);
    this.events.push({ type: "shot", car: this.index, from, to: at, hit: this.cars.some(o => o.collider.handle === hit.collider.handle) ? "car" : "world" });
  }
}
