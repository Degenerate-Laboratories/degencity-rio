// Street race rules in the old open-city style: a countdown, ordered checkpoints, position, wrong way and reset.
// Gates are world-space lines, so the same rules run on a gym circuit or a route through the city.
import type { Car } from "./car";
import { clamp, type Pose, type V3 } from "./math";

/** A checkpoint line across the road, crossed in the direction it faces. */
export interface Gate { x: number; y: number; z: number; fx: number; fz: number; half: number }
/** circuit: laps over every gate. sprint: first gate to last. checkpoint: beat the clock, each gate adds time. */
export type RaceMode = "circuit" | "sprint" | "checkpoint";
export type RaceState = "idle" | "countdown" | "running" | "finished";

export interface Entrant {
  car: Car; name: string; player: boolean;
  /** Index of the gate to cross next, laps started, gates crossed in total and a sortable progress number. */
  next: number; lap: number; passed: number; progress: number; place: number;
  finish?: number; splits: number[]; wrongWay: number; last: V3;
}

export type RaceEvent =
  | { type: "count"; n: number } | { type: "go" }
  | { type: "gate"; entrant: number; gate: number; time: number }
  | { type: "lap"; entrant: number; lap: number; time: number }
  | { type: "finish"; entrant: number; time: number; place: number }
  | { type: "timeout" };

export class Race {
  state: RaceState = "idle";
  /** Seconds to green during the countdown, then race time. */
  clock = 0;
  timeLeft = 0;
  readonly entrants: Entrant[] = [];
  events: RaceEvent[] = [];
  private finished = 0;

  readonly gates: readonly Gate[];
  readonly mode: RaceMode;
  readonly laps: number;

  constructor(gates: readonly Gate[], mode: RaceMode, laps = 2) { this.gates = gates; this.mode = mode; this.laps = laps; }

  add(car: Car, name: string, player = false) {
    this.entrants.push({ car, name, player, next: 0, lap: 0, passed: 0, progress: 0, place: this.entrants.length + 1, splits: [], wrongWay: 0, last: { ...car.pos } });
    return this.entrants.length - 1;
  }

  /** Hold every car and count down from three. The caller has already placed the cars on the grid. */
  start() {
    this.state = "countdown"; this.clock = 3; this.finished = 0;
    this.timeLeft = this.mode === "checkpoint" ? 14 + this.bonus(0) : 0;
    for (const e of this.entrants) {
      Object.assign(e, { next: 0, lap: 0, passed: 0, progress: 0, finish: undefined, splits: [], wrongWay: 0, last: { ...e.car.pos } });
      e.car.frozen = true;
    }
  }

  stop() { this.state = "idle"; for (const e of this.entrants) e.car.frozen = false; }

  /** Seconds a gate adds in checkpoint mode: the run to the gate after it at a brisk pace. */
  private bonus(gate: number) {
    const a = this.gates[gate], b = this.gates[(gate + 1) % this.gates.length];
    return Math.hypot(b.x - a.x, b.z - a.z) / 30 + 1;
  }

  private get lastGate() { return this.gates.length - 1; }

  step(dt: number) {
    this.events = [];
    if (this.state === "countdown") {
      const before = Math.ceil(this.clock);
      this.clock -= dt;
      if (this.clock <= 0) {
        this.state = "running"; this.clock = 0;
        for (const e of this.entrants) e.car.frozen = false;
        this.events.push({ type: "go" });
      } else if (Math.ceil(this.clock) !== before) this.events.push({ type: "count", n: Math.ceil(this.clock) });
      return;
    }
    if (this.state !== "running") return;
    this.clock += dt;
    this.entrants.forEach((e, index) => {
      const p = e.car.pos;
      if (e.finish === undefined) {
        const g = this.gates[e.next];
        const before = (e.last.x - g.x) * g.fx + (e.last.z - g.z) * g.fz, after = (p.x - g.x) * g.fx + (p.z - g.z) * g.fz;
        const across = Math.abs((p.x - g.x) * -g.fz + (p.z - g.z) * g.fx);
        if (before < 0 && after >= 0 && across <= g.half + 4 && Math.abs(p.y - g.y) < 12) this.cross(e, index);
        // Wrong way: travelling away from the next gate for a while.
        const to = this.gates[e.next], dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz) || 1;
        const closing = (e.car.vel.x * dx + e.car.vel.z * dz) / d;
        e.wrongWay = closing < -4 && e.car.speed > 6 ? e.wrongWay + dt : Math.max(0, e.wrongWay - dt * 2);
        const from = this.gates[(e.next + this.gates.length - 1) % this.gates.length];
        const leg = Math.hypot(to.x - from.x, to.z - from.z) || 1;
        e.progress = e.passed + clamp(1 - d / leg, 0, 0.999);
      }
      e.last = { ...p };
    });
    const order = [...this.entrants].sort((a, b) => (a.finish ?? Infinity) - (b.finish ?? Infinity) || b.progress - a.progress);
    order.forEach((e, i) => { e.place = i + 1; });
    if (this.mode === "checkpoint") {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0 && this.entrants.some(e => e.player && e.finish === undefined)) {
        this.timeLeft = 0; this.state = "finished"; this.events.push({ type: "timeout" });
      }
    }
    if (this.entrants.every(e => e.finish !== undefined)) this.state = "finished";
  }

  private cross(e: Entrant, index: number) {
    const gate = e.next, time = this.clock;
    e.passed++;
    e.splits.push(time);
    this.events.push({ type: "gate", entrant: index, gate, time });
    if (e.player && this.mode === "checkpoint") this.timeLeft += this.bonus(gate);
    let done = false;
    if (this.mode === "sprint") done = gate === this.lastGate;
    else if (gate === 0) {
      // The first crossing of the line starts lap one. Each later crossing completes a lap.
      if (e.lap >= 1) this.events.push({ type: "lap", entrant: index, lap: e.lap, time });
      done = e.lap >= (this.mode === "checkpoint" ? 1 : this.laps);
      e.lap++;
    }
    e.next = this.mode === "sprint" ? Math.min(gate + 1, this.lastGate) : (gate + 1) % this.gates.length;
    if (done) {
      e.finish = time; e.place = ++this.finished; e.progress = e.passed;
      this.events.push({ type: "finish", entrant: index, time, place: e.place });
      if (e.player) this.state = "finished";
    }
  }

  /** Where a car goes when it resets: on the last gate it crossed, facing down the road. */
  resetPose(e: Entrant): Pose {
    const g = this.gates[(e.next + this.gates.length - 1) % this.gates.length];
    return { x: g.x, y: g.y, z: g.z, yaw: Math.atan2(g.fx, -g.fz) };
  }
}
