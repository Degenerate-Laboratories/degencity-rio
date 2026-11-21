// Right of way through an intersection on the compiled lane graph. lanes.bin stores, for each pair of connectors of
// one intersection that cross or merge, the stretch of each where they come within 2 m. A car reserves those zones on
// its connector before its stop line and goes only when every car holding a conflicting zone is out of it before it
// arrives, or arrives after it has left. This file holds the zones by connector, the time windows and who yields.
import type { LaneGraph } from "./lanes";

/** Seconds kept between one car leaving a conflict zone and another entering it. */
export const MARGIN = 1;
/** Critical gap, s: a car that yields enters only when every car with priority is at least this far from its zone. */
export const CRITICAL_GAP = 5.5;
/** Share of its acceleration and top speed a car holding a zone is assumed to use when working out when it leaves. */
const SLOW = .6;

/** Conflict zones by connector: for zone k of connector c (start[c] <= k < start[c+1]), the connector it conflicts
 * with, the stretch of c (s0 to s1, metres from its start) and of the other (o0 to o1), and whether they merge. */
export type Zones = ReturnType<typeof createZones>;

export function createZones(graph: LaneGraph) {
  const C = graph.connectors, X = graph.conflicts, n = C.from.length, m = X.a.length;
  const start = new Uint32Array(n + 1);
  for (let k = 0; k < m; k++) { start[X.a[k] + 1]++; start[X.b[k] + 1]++; }
  for (let c = 0; c < n; c++) start[c + 1] += start[c];
  const fill = start.slice(0, n), other = new Uint32Array(2 * m), merge = new Uint8Array(2 * m);
  const s0 = new Float32Array(2 * m), s1 = new Float32Array(2 * m), o0 = new Float32Array(2 * m), o1 = new Float32Array(2 * m);
  const put = (c: number, o: number, a0: number, a1: number, b0: number, b1: number, kind: number) => {
    const k = fill[c]++;
    other[k] = o; s0[k] = a0; s1[k] = a1; o0[k] = b0; o1[k] = b1; merge[k] = kind;
  };
  for (let k = 0; k < m; k++) {
    // Stored in decimetres: the stretch on a, then on b.
    const q = X.s, a0 = q[k * 4] / 10, a1 = q[k * 4 + 1] / 10, b0 = q[k * 4 + 2] / 10, b1 = q[k * 4 + 3] / 10;
    put(X.a[k], X.b[k], a0, a1, b0, b1, X.kind[k]);
    put(X.b[k], X.a[k], b0, b1, a0, a1, X.kind[k]);
  }
  return { start, other, s0, s1, o0, o1, merge };
}

/** Seconds to cover d metres from speed v, accelerating at a up to vmax. */
export function travel(d: number, v: number, vmax: number, a: number) {
  if (d <= 0) return 0;
  vmax = Math.max(.5, vmax); v = Math.min(Math.max(0, v), vmax);
  const t1 = (vmax - v) / a, d1 = (v + vmax) * .5 * t1;
  return d <= d1 ? (Math.sqrt(v * v + 2 * a * d) - v) / a : t1 + (d - d1) / vmax;
}

/** A car on its way through a connector: its middle `at` metres past the connector's start (negative before it). */
export interface Mover { at: number; half: number; v: number; vmax: number; a: number;
  /** Standing and held there: nobody can say when it moves on, so it keeps the zones it is in. */
  stuck: boolean }

/**
 * When a car is in the zone from s0 to s1 of its connector: [entry, exit] in seconds from now, or undefined once its
 * tail is past. Entry is the soonest it can get there; exit, unless `soon`, is a late estimate at a slower pace.
 */
export function window(m: Mover, s0: number, s1: number, soon = false): [number, number] | undefined {
  const dIn = s0 - (m.at + m.half), dOut = s1 - (m.at - m.half);
  if (dOut <= 0) return;
  const tIn = travel(dIn, m.v, m.vmax, m.a);
  if (m.stuck) return [tIn, Infinity];
  return [tIn, soon ? travel(dOut, m.v, m.vmax, m.a) : travel(dOut, m.v * SLOW, m.vmax * SLOW, m.a * SLOW)];
}

/** Whether two cars' windows in a pair of conflicting zones keep MARGIN apart. */
export const apart = (a: [number, number], b: [number, number]) => a[1] + MARGIN <= b[0] || b[1] + MARGIN <= a[0];

/**
 * Rank of an approach for right of way, highest first: a responder on a call, then a green light or the major road,
 * then roads of equal standing (priority from the right), then give way, then stop. A left or U turn ranks half a
 * step below going straight on or right from the same approach, so it waits for oncoming traffic.
 */
export function rank(control: number, controls: Record<string, number>, turn: number, turns: Record<string, number>, chase: boolean) {
  if (chase) return 10;
  const base = control === controls.signal || control === controls.major ? 3 : control === controls.yield ? 1 : control === controls.stop ? 0 : 2;
  return base - (turn === turns.left || turn === turns.u ? .5 : 0);
}

/** Whether a car heading (bx, bz) comes from the right of one heading (ax, az): Brazilian roads of equal standing
 * give way to the right (CTB art. 29, III). The right of a heading (fx, fz) is (-fz, fx). */
export const fromRight = (ax: number, az: number, bx: number, bz: number) => bx * -az + bz * ax < -.3;
