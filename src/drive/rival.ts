// Rival driver, ported from the Claude-for-speed reference (src/ai/Driver.js at ec093f2). It writes the same
// input struct a player does and runs the same car. Everything it gains comes from knowing the course.
import type { Car } from "./car";
import type { Course } from "./course";
import type { Entrant, Race } from "./race";
import { clamp, dot, sub, type Pose, type V3 } from "./math";

export interface Obstacle { pos: V3; vel?: V3 }
type StreetGrid = { race: Race; entrant: Entrant; pose: Pose };

export class Rival {
  station = 0;
  private stuck = 0;
  private nosWait = 0;
  private readonly lineNoise: number;
  private readonly aggression: number;
  private lastRecovery = 0;

  readonly car: Car;
  readonly course: Course;
  readonly skill: number;

  private readonly street?: StreetGrid;
  constructor(car: Car, course: Course, skill = 0.8, seed = 1, street?: StreetGrid) {
    this.street = street;
    this.car = car; this.course = course; this.skill = skill;
    this.lineNoise = seed * 12.9898 % 100;
    this.aggression = 0.35 + skill * 0.6;
    this.station = course.nearest(car.pos.x, car.pos.z);
  }

  /** Ideal offset right of the centre line at a station: wide on entry and exit, apex into the corner. */
  lineOffset(i: number) {
    // A city line is already smoothed through each intersection. Cutting farther in can miss the next ramp.
    if (this.street) return 0;
    const c = this.course, edge = Math.max(0, c.at(i).half - 2.2);
    let k = 0, sum = 0;
    for (let d = -10; d <= 22; d++) {
      const w = 1 - Math.abs(d - 6) / 20;
      if (w <= 0) continue;
      k += c.at(i + d).k * w; sum += w;
    }
    const apex = clamp(c.at(i).k * 90, -1, 1), wide = clamp(k / sum * 90, -1, 1);
    const off = (apex * 0.95 - wide * 0.42) * edge + Math.sin(i * 0.09 + this.lineNoise) * 1.1 * (1 - this.skill * 0.6);
    return clamp(off, -edge, edge);
  }

  /** Fastest speed the car can carry through a station. */
  cornerSpeed(i: number) {
    const s = this.car.spec, station = this.course.at(i), k = Math.abs(station.k);
    let top = s.topSpeed;
    if (this.street) {
      // A sharp vertical bend can launch a car even on a straight tunnel approach.
      // Compare successive rises along the evenly sampled line, in metres.
      const kink = Math.abs(2 * station.y - this.course.at(i - 1).y - this.course.at(i + 1).y);
      if (kink > 0.28) top = 20;
      else if (station.half < 2.5) top = 32;
    }
    if (k < 1e-4) return top;
    const grip = (s.gripFront + s.gripRear) * 0.5 * 9.81 * 0.72;
    // The smoothed racing line understates the sharpness of short street corners.
    const margin = clamp(1.25 - k * 16, 0.56, 1);
    // On a curved single-lane ramp there is little space to recover from
    // a bounce. Include that constraint in the lookahead before the bend.
    const limit = station.half < 2.35 && k > 0.012 ? 10 : s.topSpeed;
    return Math.min(top, limit, Math.sqrt(Math.max(1, grip / k)) * margin * (0.84 + this.skill * 0.14));
  }

  /** A car knocked off the street mesh has no underlay. Return to the last earned gate at a stop. */
  private recover(others: readonly Obstacle[]) {
    const { race, entrant, pose } = this.street!;
    const at = entrant.passed ? race.resetPose(entrant) : pose;
    if (others.some(o => o !== this.car && Math.hypot(o.pos.x - at.x, o.pos.z - at.z) < 6)) return;
    this.car.reset(at, false);
    entrant.last = { ...this.car.pos };
    this.station = this.course.nearest(at.x, at.z);
    this.stuck = 0;
    this.lastRecovery = race.clock;
  }

  /**
   * @param others everything on the road worth steering around
   * @param gap metres this car is ahead of the player along the race, for a light rubber band
   */
  update(dt: number, others: readonly Obstacle[], gap = 0, racing = true) {
    const v = this.car, c = this.course, I = v.input, ds = c.spacing;
    const i = this.station = c.nearest(v.pos.x, v.pos.z, this.station);
    const lateral = c.lateral(v.pos.x, v.pos.z, i);
    if (this.street) {
      const { race, entrant } = this.street;
      // Clear the finish before braking, especially on a narrow circuit shared with the next finisher.
      if (entrant.finish !== undefined && (!c.closed || race.clock - entrant.finish > 4)) {
        I.throttle = I.nos = I.steer = 0; I.brake = v.vLong > 1 ? 1 : 0; I.handbrake = 1;
        return;
      }
      const sinceGate = race.clock - Math.max(this.lastRecovery, entrant.splits.at(-1) ?? 0);
      if (racing && (v.pos.y < c.at(i).y - 3 || sinceGate > 22)) {
        this.recover(others);
        return;
      }
    }

    // Aim point: a time-based lookahead on the racing line, nudged around whatever is in the way.
    // Look one station ahead at city speeds. A longer minimum cuts across
    // the inside kerb of a right-angle turn before reaching the intersection.
    const ahead = Math.max(1, Math.round(clamp(4 + v.speed * 0.58, 7, 75) / ds));
    const ti = i + ahead, target = c.at(ti);
    let offset = this.lineOffset(ti), blocked = 0, nudge = 0;
    const edge = Math.max(0, target.half - 2);
    const queue = this.street && (edge < 2.5 || Math.abs(target.k) > 0.012 || Math.abs(c.at(i).k) > 0.012);
    let follow = Infinity;
    for (const o of others) {
      if (o === v) continue;
      const rel = sub(o.pos, v.pos), fwd = dot(rel, v.forward), side = dot(rel, v.right);
      if (fwd > 0.5 && fwd < 28 && Math.abs(side) < 3.2) {
        // Follow through a bottleneck. Resume passing as soon as the road opens up.
        if (queue && o.vel && Math.abs(side) < 2.3) {
          follow = Math.min(follow, Math.max(0, dot(o.vel, v.forward) + (fwd - 6) * 0.85));
          continue;
        }
        const urgency = 1 - fwd / 28;
        blocked = Math.max(blocked, urgency);
        const theirs = c.lateral(o.pos.x, o.pos.z, c.nearest(o.pos.x, o.pos.z, i));
        nudge += (theirs <= 0 ? 1 : -1) * 4.2 * urgency;
      } else if (Math.abs(fwd) < 4.5 && Math.abs(side) < 3) nudge -= Math.sign(side || 1) * 2.2 * this.aggression;
    }
    offset = queue ? 0 : clamp(offset + clamp(nudge, -5.5, 5.5), -edge, edge);
    const aim = { x: target.x - target.fz * offset, y: v.pos.y, z: target.z + target.fx * offset };

    // Steer on where the car is going and feed the corner's curvature forward.
    const to = sub(aim, v.pos), slip = Math.atan2(v.vLat, Math.max(1, Math.abs(v.vLong)));
    const error = Math.atan2(dot(to, v.right), Math.max(0.1, dot(to, v.forward))) - slip;
    I.steer = clamp(2.2 * error + 0.35 * (v.speed * target.k - v.yawRate), -1, 1);

    // Speed: the slowest corner it still has room to brake for.
    let want = this.cornerSpeed(i);
    const brakeA = v.spec.brakeForce / v.spec.mass, reach = Math.round(184 / ds);
    for (let n = 1; n < reach; n++) {
      const corner = this.cornerSpeed(i + n);
      // Reserve grip for turning and allow for already being partway to
      // the next station. Keep the speed cap through the apex itself.
      want = Math.min(want, Math.sqrt(corner * corner + 2 * brakeA * 0.45 * (n - 0.75) * ds));
    }
    want *= 0.72 + this.skill * 0.12;
    want = Math.min(want * (1 + clamp(-gap / 240, -0.1, 0.22)), v.spec.topSpeed, follow);
    const over = want - v.speed;
    if (over > 1.2) { I.throttle = clamp(over / 6, 0.3, 1); I.brake = 0; }
    else if (over < -2.2) { I.throttle = 0; I.brake = clamp(-over / 9, 0.15, 1); }
    else { I.throttle = clamp(0.42 + over * 0.2, 0, 0.85); I.brake = 0; }
    if (blocked > 0.88 && v.speed > 22) I.brake = Math.max(I.brake, 0.18);
    if (blocked > 0.3 && v.speed < 30 && (!this.street || over > 1)) { I.throttle = Math.max(I.throttle, 0.75); I.brake = 0; }

    I.handbrake = Math.abs(c.at(i + Math.round(24 / ds)).k) > 0.036 && v.speed > 26 && this.skill > 0.5 && Math.abs(slip) < 0.2 ? 1 : 0;
    this.nosWait -= dt;
    const straight = Math.abs(c.at(i + Math.round(56 / ds)).k) < 0.004;
    I.nos = straight && over > 2 && v.speed > v.spec.topSpeed * 0.45 && v.nos > 0.3 && this.nosWait < 0 ? 1 : 0;
    if (I.nos && v.nos < 0.05) this.nosWait = 6;

    // Unstick: steer off a wall first, and only as a last resort return to the line where the road is clear.
    const onWall = Math.abs(lateral) > c.at(i).half - 1.2;
    if (racing && !v.frozen && (v.speed < 5 || (onWall && v.speed < 14))) {
      this.stuck += dt;
      if (onWall) I.steer = clamp(I.steer - Math.sign(lateral) * 0.7, -1, 1);
      // Back out for a moment before anything else.
      if (this.stuck > 1 && this.stuck < 2.2) { I.throttle = 0; I.brake = 1; I.handbrake = 0; I.steer = -I.steer; }
      if (this.stuck > 3) {
        if (this.street) { this.recover(others); return; }
        this.stuck = 2;
        for (const ahead of [0, 4, 8, 12]) {
          const t = c.at(i + ahead), off = this.lineOffset(i + ahead), x = t.x - t.fz * off, z = t.z + t.fx * off;
          if (!others.every(o => o === v || Math.hypot(o.pos.x - x, o.pos.z - z) > 7)) continue;
          v.reset({ x, y: t.y, z, yaw: Math.atan2(t.fx, -t.fz) }, false);
          this.stuck = 0;
          break;
        }
      }
    } else this.stuck = 0;
  }
}
