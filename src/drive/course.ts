// A drivable line through the world: evenly spaced stations with heading, curvature and road half-width.
// Rivals follow it, traffic rides it and races hang their gates on it. Open (a city route) or closed (a circuit).
import { clamp, wrapAngle, type Pose } from "./math";

export interface Station {
  x: number; y: number; z: number;
  /** Unit tangent on the ground plane. */
  fx: number; fz: number;
  /** Curvature in 1/m. Positive turns right. */
  k: number;
  half: number;
  /** Metres from the first station. */
  s: number;
}

export class Course {
  readonly stations: Station[];
  readonly length: number;
  readonly spacing: number;

  readonly closed: boolean;

  constructor(points: readonly { x: number; y: number; z: number; half: number }[], closed: boolean) {
    this.closed = closed;
    const n = points.length, at = (i: number) => points[closed ? (i + n) % n : clamp(i, 0, n - 1)];
    let s = 0;
    this.stations = points.map((p, i) => {
      const a = at(i - 1), b = at(i + 1), d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      if (i) s += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
      return { x: p.x, y: p.y, z: p.z, fx: (b.x - a.x) / d, fz: (b.z - a.z) / d, k: 0, half: p.half, s };
    });
    this.length = s + (closed ? Math.hypot(points[0].x - points[n - 1].x, points[0].z - points[n - 1].z) : 0);
    this.spacing = this.length / (closed ? n : n - 1);
    const yaw = (i: number) => { const t = this.at(i); return Math.atan2(t.fx, -t.fz); };
    this.stations.forEach((t, i) => { t.k = wrapAngle(yaw(i + 1) - yaw(i - 1)) / (2 * this.spacing); });
  }

  index(i: number) { const n = this.stations.length; return this.closed ? ((i % n) + n) % n : clamp(i, 0, n - 1); }
  at(i: number) { return this.stations[this.index(i)]; }

  /** Nearest station to a point. A hint keeps the search local, so a car on an overlapping route stays on its leg. */
  nearest(x: number, z: number, hint?: number) {
    const n = this.stations.length;
    let best = 0, bestD = Infinity;
    const test = (i: number) => { const t = this.at(i), d = (t.x - x) ** 2 + (t.z - z) ** 2; if (d < bestD) { bestD = d; best = this.index(i); } };
    if (hint !== undefined) for (let i = hint - 8; i <= hint + 16; i++) test(i);
    if (bestD > 40 * 40) for (let i = 0; i < n; i++) test(i);
    return best;
  }

  /** Signed metres right of the centre line at a station. */
  lateral(x: number, z: number, i: number) { const t = this.at(i); return (x - t.x) * -t.fz + (z - t.z) * t.fx; }

  /** A pose on the road at a distance along the course, offset to the right. */
  pose(s: number, offset = 0, reverse = false): Pose {
    const f = s / this.spacing, i = Math.floor(f), u = f - i, a = this.at(i), b = this.at(i + 1);
    const fx = a.fx + (b.fx - a.fx) * u, fz = a.fz + (b.fz - a.fz) * u;
    return {
      x: a.x + (b.x - a.x) * u - fz * offset, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u + fx * offset,
      yaw: Math.atan2(fx, -fz) + (reverse ? Math.PI : 0),
    };
  }
}
