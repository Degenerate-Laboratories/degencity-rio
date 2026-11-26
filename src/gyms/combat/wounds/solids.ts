// Court solids for airborne blood: the boxes and cylinders of court.ts (the colliders the sim builds from the same
// data), binned once on a coarse floor grid so a parcel tests only the few solids near it. The floor slab is left to
// CombatSim.floorBelow; everything standing on it stops blood that flies into it.
import { props, solids } from "../court";

/** Grid cell (m) and the margin (m) a solid's footprint is grown by, more than a parcel moves in one step. */
const CELL = 0.5, MARGIN = 0.25;

interface Shape {
  /** Centre, half extents (a cylinder: radius in x and z), and the world-to-local rotation rows (yaw or tilt). */
  cx: number; cy: number; cz: number; hx: number; hy: number; hz: number;
  r: number[]; round: boolean;
}

/** Where a segment first enters a solid: the point, the outward normal of the face it crossed, and whether that face is
 * the top (blood lands there) or a side (blood strikes a wall). */
export interface SolidHit { x: number; y: number; z: number; nx: number; ny: number; nz: number; top: boolean }

const shapes: Shape[] = [];
for (const s of solids) {
  if (s.trim || s.at[1] + s.size[1] / 2 <= 0.001) continue;
  const c = Math.cos(s.tilt ?? 0), n = Math.sin(s.tilt ?? 0);
  shapes.push({ cx: s.at[0], cy: s.at[1], cz: s.at[2], hx: s.size[0] / 2, hy: s.size[1] / 2, hz: s.size[2] / 2,
    r: [1, 0, 0, 0, c, n, 0, -n, c], round: false });
}
for (const p of props) {
  if (!p.box && !p.cylinder) continue;
  const half = p.box ? p.box[1] : p.cylinder![1], c = Math.cos(p.yaw ?? 0), n = Math.sin(p.yaw ?? 0);
  shapes.push({ cx: p.at[0], cy: p.at[1] + half, cz: p.at[2], hx: p.box ? p.box[0] : p.cylinder![0], hy: half,
    hz: p.box ? p.box[2] : p.cylinder![0], r: [c, 0, -n, 0, 1, 0, n, 0, c], round: !p.box });
}
let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
const reach = (s: Shape) => Math.hypot(s.hx, s.hz) + MARGIN;
for (const s of shapes) { x0 = Math.min(x0, s.cx - reach(s)); x1 = Math.max(x1, s.cx + reach(s)); z0 = Math.min(z0, s.cz - reach(s)); z1 = Math.max(z1, s.cz + reach(s)); }
const columns = Math.ceil((x1 - x0) / CELL), rows = Math.ceil((z1 - z0) / CELL);
const cells: number[][] = Array.from({ length: columns * rows }, () => []);
shapes.forEach((s, i) => {
  // The rotated footprint's bounding square, grown by the margin.
  const ex = Math.abs(s.r[0]) * s.hx + Math.abs(s.r[6]) * s.hz + MARGIN, ez = Math.abs(s.r[2]) * s.hx + Math.abs(s.r[8]) * s.hz + MARGIN;
  for (let z = Math.floor((s.cz - ez - z0) / CELL); z <= Math.floor((s.cz + ez - z0) / CELL); z++)
    for (let x = Math.floor((s.cx - ex - x0) / CELL); x <= Math.floor((s.cx + ex - x0) / CELL); x++)
      if (x >= 0 && z >= 0 && x < columns && z < rows) cells[z * columns + x].push(i);
});

const a = [0, 0, 0], b = [0, 0, 0], h = [0, 0, 0];
const local = (s: Shape, x: number, y: number, z: number, out: number[]) => {
  x -= s.cx; y -= s.cy; z -= s.cz;
  out[0] = s.r[0] * x + s.r[1] * y + s.r[2] * z; out[1] = s.r[3] * x + s.r[4] * y + s.r[5] * z; out[2] = s.r[6] * x + s.r[7] * y + s.r[8] * z;
};

/** The first solid the segment from (fx, fy, fz) to (tx, ty, tz) enters, written to hit; false when it enters none. A
 * segment that starts inside a solid strikes the face nearest its start. Steps are short (a few cm), so the cell of the
 * end point holds every solid the segment can reach. */
export function strikeSolid(fx: number, fy: number, fz: number, tx: number, ty: number, tz: number, hit: SolidHit) {
  const cx = Math.floor((tx - x0) / CELL), cz = Math.floor((tz - z0) / CELL);
  if (cx < 0 || cz < 0 || cx >= columns || cz >= rows) return false;
  let best = Infinity;
  for (const i of cells[cz * columns + cx]) {
    const s = shapes[i];
    local(s, fx, fy, fz, a); local(s, tx, ty, tz, b);
    let t = 0, axis = -1, sign = 0;
    if (s.round) {
      // Upright cylinder: the end point inside it; entered through the top when the start lay above it.
      if (b[0] * b[0] + b[2] * b[2] > s.hx * s.hx || Math.abs(b[1]) > s.hy) continue;
      if (a[1] > s.hy) { t = (a[1] - s.hy) / Math.max(1e-9, a[1] - b[1]); axis = 1; sign = 1; }
      else { t = 1; axis = 0; sign = 0; }
    } else {
      // Slabs: the latest entry over the three axes, before the earliest exit.
      let enter = -Infinity, exit = Infinity;
      for (let k = 0; k < 3; k++) {
        const half = k === 0 ? s.hx : k === 1 ? s.hy : s.hz, d = b[k] - a[k];
        if (Math.abs(d) < 1e-12) { if (Math.abs(a[k]) > half) { exit = -1; break; } continue; }
        let near = (-half - a[k]) / d, far = (half - a[k]) / d, side = -1;
        if (near > far) { [near, far] = [far, near]; side = 1; }
        if (near > enter) { enter = near; axis = k; sign = side; }
        exit = Math.min(exit, far);
      }
      if (exit < 0 || enter > exit || enter > 1) continue;
      if (enter >= 0) t = enter;
      else {
        // Starts inside: leave through the nearest face.
        t = 0; let room = Infinity;
        for (let k = 0; k < 3; k++) {
          const half = k === 0 ? s.hx : k === 1 ? s.hy : s.hz, gap = half - Math.abs(a[k]);
          if (gap < room) { room = gap; axis = k; sign = a[k] < 0 ? -1 : 1; }
        }
      }
    }
    if (t >= best) continue;
    best = t;
    if (s.round && axis === 0) {
      // A cylinder's side: the radial direction at the end point.
      const l = Math.hypot(b[0], b[2]) || 1;
      h[0] = b[0] / l; h[1] = 0; h[2] = b[2] / l;
    } else { h[0] = h[1] = h[2] = 0; h[axis] = sign; }
    // Local normal back to world (the rotation's transpose).
    hit.nx = s.r[0] * h[0] + s.r[3] * h[1] + s.r[6] * h[2];
    hit.ny = s.r[1] * h[0] + s.r[4] * h[1] + s.r[7] * h[2];
    hit.nz = s.r[2] * h[0] + s.r[5] * h[1] + s.r[8] * h[2];
    hit.x = fx + (tx - fx) * t; hit.y = fy + (ty - fy) * t; hit.z = fz + (tz - fz) * t;
    hit.top = hit.ny > 0.5;
  }
  return best < Infinity;
}
