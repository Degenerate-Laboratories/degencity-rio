// The gym's road fixture: one closed street circuit with the corners a Rio drive needs. A beachfront straight for
// top speed, a braking zone into a tight city corner, a fast sweeper, a crest that gets the car airborne, a
// chicane, a tight right and a narrow lane. Pure data, so the page and the headless check build the same street.
import { Course } from "../../drive/course";
import { rng, type Pose } from "../../drive/math";
import type { Gate } from "../../drive/race";
import type { DriveSim } from "../../drive/sim";
import type { MoverSpawn, PedSpawn, PropKind, PropSpawn } from "../../drive/street";

type Side = "city" | "beach" | "lane";
interface Leg { name: string; length?: number; turn?: number; radius?: number; half: number; left: Side; right: Side; free?: boolean }
const legs: Leg[] = [
  { name: "Orla", length: 260, half: 8, left: "beach", right: "city" },
  { name: "Posto 6", turn: 90, radius: 28, half: 7, left: "city", right: "city" },
  { name: "Rua Larga", length: 120, half: 6, left: "city", right: "city" },
  { name: "Curva Grande", turn: 90, radius: 120, half: 6, left: "city", right: "city" },
  { name: "Ladeira", length: 0, half: 6, left: "city", right: "city", free: true },
  { name: "Chicane", turn: -35, radius: 45, half: 6, left: "city", right: "city" },
  { name: "Chicane", turn: 70, radius: 45, half: 6, left: "city", right: "city" },
  { name: "Chicane", turn: -35, radius: 45, half: 6, left: "city", right: "city" },
  { name: "Descida", length: 60, half: 6, left: "city", right: "city" },
  { name: "Cotovelo", turn: 90, radius: 18, half: 5.5, left: "city", right: "city" },
  { name: "Beco", length: 0, half: 4, left: "lane", right: "lane", free: true },
  { name: "Retorno", turn: 90, radius: 45, half: 7, left: "city", right: "city" },
  { name: "Orla", length: 260, half: 8, left: "beach", right: "city" },
];
/** Hills as cosine bumps: distance into a leg, length and height in metres. The Ladeira crest launches a fast car. */
const bumps = [{ leg: "Curva Grande", at: 90, length: 380, height: 2.5 }, { leg: "Ladeira", at: 150, length: 90, height: 5 }];
const walkWidth: Record<Side, number> = { city: 3, beach: 9, lane: 1.4 };
const spacing = 3, curb = 0.14;

export interface Box { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; kind: "tower" | "house" | "seawall" | "palm"; tint: number }
export interface Ribbon { positions: Float32Array; uvs: Float32Array; indices: Uint32Array }
export interface Track {
  course: Course; road: Ribbon; walk: Ribbon; boxes: Box[]; gates: Gate[]; grid: Pose[];
  props: PropSpawn[]; peds: PedSpawn[]; movers: MoverSpawn[];
  /** Leg name at each station, for the HUD. */
  names: string[];
}

interface Raw { x: number; z: number; half: number; left: number; right: number; leg: number; sideL: Side; sideR: Side }

function trace(freeA: number, freeB: number) {
  const points: Raw[] = [], starts: number[] = [];
  let x = 0, z = 0, yaw = 0, free = 0;
  for (const [index, leg] of legs.entries()) {
    starts.push(points.length);
    const push = () => points.push({ x, z, half: leg.half, left: walkWidth[leg.left], right: walkWidth[leg.right], leg: index, sideL: leg.left, sideR: leg.right });
    if (leg.turn === undefined) {
      const length = leg.free ? (free++ ? freeB : freeA) : leg.length!, n = Math.max(0, Math.round(length / spacing)), step = n ? length / n : 0;
      for (let i = 0; i < n; i++) { push(); x += Math.sin(yaw) * step; z -= Math.cos(yaw) * step; }
    } else {
      const angle = leg.turn * Math.PI / 180, n = Math.max(2, Math.round(Math.abs(angle) * leg.radius! / spacing)), d = angle / n;
      const chord = 2 * leg.radius! * Math.sin(Math.abs(d) / 2);
      for (let i = 0; i < n; i++) { push(); yaw += d / 2; x += Math.sin(yaw) * chord; z -= Math.cos(yaw) * chord; yaw += d / 2; }
    }
  }
  return { points, starts, end: { x, z } };
}

export function buildTrack(): Track {
  // The two free straights run south and west. Their lengths close the loop.
  const open = trace(0, 0);
  const { points, starts, end } = trace(-open.end.z, open.end.x);
  if (Math.hypot(end.x, end.z) > 0.5) throw new Error("Gym circuit does not close");
  const n = points.length, wrap = (i: number) => ((i % n) + n) % n;

  // Blend widths where legs meet, then lay the hills over the flat plan.
  const blend = (get: (p: Raw) => number) => points.map((_, i) => { let sum = 0; for (let d = -5; d <= 5; d++) sum += get(points[wrap(i + d)]); return sum / 11; });
  const half = blend(p => p.half), left = blend(p => p.left), right = blend(p => p.right);
  const height = points.map((_, i) => bumps.reduce((y, bump) => {
    const t = ((i - starts[legs.findIndex(l => l.name === bump.leg)]) * spacing - bump.at) / bump.length + 0.5;
    return t > 0 && t < 1 ? y + bump.height * 0.5 * (1 - Math.cos(t * Math.PI * 2)) : y;
  }, 0));
  const course = new Course(points.map((p, i) => ({ x: p.x, y: height[i], z: p.z, half: half[i] })), true);
  const st = course.stations, random = rng(7);

  // Road and sidewalk ribbons. A sidewalk is the curb face plus the paving, on each side.
  const roadP: number[] = [], roadU: number[] = [], roadI: number[] = [], walkP: number[] = [], walkU: number[] = [], walkI: number[] = [];
  st.forEach((t, i) => {
    const rx = -t.fz, rz = t.fx, at = (o: number, y: number) => [t.x + rx * o, t.y + y, t.z + rz * o];
    roadP.push(...at(-half[i], 0), ...at(half[i], 0));
    roadU.push(0, t.s / 12, 1, t.s / 12);
    walkP.push(...at(-half[i], 0), ...at(-half[i], curb), ...at(-half[i] - left[i], curb), ...at(half[i], 0), ...at(half[i], curb), ...at(half[i] + right[i], curb));
    walkU.push(0, t.s / 3, 0.05, t.s / 3, 0.05 + left[i] / 3, t.s / 3, 0, t.s / 3, 0.05, t.s / 3, 0.05 + right[i] / 3, t.s / 3);
    const a = i, b = wrap(i + 1);
    roadI.push(a * 2, a * 2 + 1, b * 2, a * 2 + 1, b * 2 + 1, b * 2);
    const quad = (p: number, q: number, flip: boolean) => {
      const [a0, a1, b0, b1] = [a * 6 + p, a * 6 + q, b * 6 + p, b * 6 + q];
      walkI.push(...(flip ? [a0, b0, a1, a1, b0, b1] : [a0, a1, b0, a1, b1, b0]));
    };
    quad(1, 0, false); quad(2, 1, false); quad(3, 4, false); quad(4, 5, false);
  });
  const ribbon = (p: number[], u: number[], i: number[]): Ribbon => ({ positions: new Float32Array(p), uvs: new Float32Array(u), indices: new Uint32Array(i) });

  // Frontages. Towers face the wide streets, low houses crowd the lane and a seawall edges the promenade.
  const boxes: Box[] = [];
  for (const side of [-1, 1]) {
    let s = 0;
    while (s < course.length) {
      const i = Math.round(s / course.spacing) % n, t = st[i], kind = side < 0 ? points[i].sideL : points[i].sideR;
      const width = side < 0 ? left[i] : right[i], rx = -t.fz * side, rz = t.fx * side, yaw = Math.atan2(t.fx, -t.fz);
      if (kind === "beach") {
        boxes.push({ x: t.x + rx * (half[i] + width + 0.25), y: t.y + 0.4, z: t.z + rz * (half[i] + width + 0.25), hx: 0.25, hy: 0.45, hz: 3.2, yaw, kind: "seawall", tint: 0 });
        if (i % 12 === 0) boxes.push({ x: t.x + rx * (half[i] + 4.6), y: t.y + 3.6, z: t.z + rz * (half[i] + 4.6), hx: 0.2, hy: 3.6, hz: 0.2, yaw, kind: "palm", tint: 0 });
        s += 6;
        continue;
      }
      // Each frontage is centred on its own stretch of road and stretched on the outside of a bend, so the row has no gaps.
      const lane = kind === "lane", length = lane ? 6 + random() * 5 : 12 + random() * 12, depth = lane ? 7 : 12 + random() * 6;
      const m = st[Math.round((s + length / 2) / course.spacing) % n], offset = (side < 0 ? left : right)[st.indexOf(m)] + m.half + depth / 2 + 0.15;
      const at = course.pose(s + length / 2, side * offset), bend = Math.min(3, Math.max(0.35, 1 - side * m.k * offset));
      const tall = lane ? 4 + random() * 5 : legs[points[i].leg].name === "Orla" ? 30 + random() * 14 : 10 + random() * 22;
      boxes.push({
        x: at.x, y: (tall + m.y) / 2 - 1, z: at.z, hx: depth / 2, hy: (tall + m.y) / 2 + 1, hz: length * bend / 2 + 0.6, yaw: at.yaw,
        kind: lane ? "house" : "tower", tint: Math.floor(random() * 6),
      });
      s += length;
    }
  }

  // Checkpoints about every 125 m, the first one just ahead of the grid.
  const count = Math.round(course.length / 125);
  const gates: Gate[] = Array.from({ length: count }, (_, g) => {
    const t = course.at(Math.round((30 + g * course.length / count) / course.spacing));
    return { x: t.x, y: t.y, z: t.z, fx: t.fx, fz: t.fz, half: t.half };
  });
  // A staggered grid, so nobody starts with a car straight ahead.
  const grid = [[16, -4.5], [16, 1.5], [6, -1.5], [6, 4.5]].map(([s, o]) => course.pose(s, o));

  // Street furniture, people and traffic.
  const props: PropSpawn[] = [], peds: PedSpawn[] = [], movers: MoverSpawn[] = [];
  const put = (kind: PropKind, i: number, offset: number, turn = 0, raised = true) => {
    const t = course.at(i);
    props.push({ kind, x: t.x - t.fz * offset, y: t.y + (raised ? curb : 0), z: t.z + t.fx * offset, yaw: Math.atan2(t.fx, -t.fz) + turn });
  };
  for (let i = 0; i < n; i++) {
    const p = points[i], h = half[i], name = legs[p.leg].name;
    for (const side of [-1, 1]) {
      const kind = side < 0 ? p.sideL : p.sideR, width = side < 0 ? left[i] : right[i];
      if (kind === "lane") {
        // The lane trades on the road itself: stalls, crates and bar tables a fast car scatters.
        if ((i + (side > 0 ? 5 : 0)) % 9 === 0) { put("stall", i, side * (h - 0.75), Math.PI / 2, false); put("crate", i + 1, side * (h - 0.6), random() * 3, false); put("crate", i - 1, side * (h - 0.7), random() * 3, false); }
        if ((i + (side > 0 ? 0 : 4)) % 9 === 3) { put("table", i, side * (h - 0.7), 0, false); put("chair", i, side * (h - 1.5), 0, false); put("chair", i + 1, side * (h - 0.6), 0, false); }
        if (i % 14 === 7) put("lamp", i, side * (h + 0.5));
        continue;
      }
      if ((i + (side > 0 ? 6 : 0)) % 12 === 0) put("lamp", i, side * (h + 0.7));
      if (i % 17 === (side > 0 ? 3 : 11)) put("bin", i, side * (h + width - 0.6));
      if (side > 0 && i % 31 === 9) put("sign", i, side * (h + 1.1), Math.PI / 2);
      if (side > 0 && i % 67 === 20) put("hydrant", i, side * (h + 0.6));
      if (kind === "beach") {
        if (i % 14 === 5) put("bench", i, side * (h + 7.6), Math.PI / 2);
        if (i % 50 === 25) {
          put("kiosk", i, side * (h + 5.2));
          for (const [di, o] of [[-2, 3.4], [-2, 6.6], [2, 3.4], [2, 6.6]]) {
            put("table", i + di, side * (h + o)); put("umbrella", i + di, side * (h + o + 0.55));
            put("chair", i + di, side * (h + o - 0.75)); put("chair", i + di + (di < 0 ? -1 : 1), side * (h + o + 0.2));
          }
        }
      }
    }
    // Cones mark the chicane and plastic barriers narrow the approach to the tight right.
    if (name === "Chicane" && i % 2 === 0) put("cone", i, (p.leg === 6 ? -1 : 1) * (h - 0.5), 0, false);
    if (name === "Descida" && i % 3 === 0) put("barrier", i, -(h - 0.5), 0, false);
  }
  const walker = (i: number, j: number, offsetA: number, offsetB = offsetA) => {
    const a = course.pose(i * course.spacing, offsetA), b = course.pose(j * course.spacing, offsetB);
    peds.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, y: a.y + curb, speed: 1.1 + random() * 0.6, look: Math.floor(random() * 1000) });
  };
  for (let i = 4; i < n - 14; i += 11) {
    const p = points[i], h = half[i];
    if (p.sideL === "beach") { walker(i, i + 12, -(h + 2 + random() * 5)); walker(i + 5, i + 14, -(h + 2 + random() * 5)); }
    else if (p.sideL === "lane") { walker(i, i + 10, -(h - 0.6)); walker(i + 3, i + 12, h - 0.6); }
    else walker(i, i + 12, (random() < 0.5 ? -1 : 1) * (h + 1.4));
    // Now and then someone crosses the road.
    if (i % 6 === 4) walker(i + 6, i + 6, -(h + 1.2), h + 1.2);
  }
  for (let m = 0; m < 6; m++) movers.push({ kind: "car", s: 160 + m * course.length / 6.3, lane: 3.4, speed: 13 + random() * 5, reverse: false, look: m });
  for (let m = 0; m < 2; m++) movers.push({ kind: "car", s: 420 + m * course.length / 2, lane: 3.4, speed: 13 + random() * 4, reverse: true, look: m + 6 });
  for (let m = 0; m < 3; m++) movers.push({ kind: "bike", s: 90 + m * course.length / 3.1, lane: 1.4, speed: 19 + random() * 5, reverse: m === 2, look: m });

  return { course, road: ribbon(roadP, roadU, roadI), walk: ribbon(walkP, walkU, walkI), boxes, gates, grid, props, peds, movers, names: points.map(p => legs[p.leg].name) };
}

/** Build the fixture's colliders and street life into a sim. */
export function installTrack(sim: DriveSim, track: Track, life = true) {
  const { road, walk } = track, vertices = new Float32Array(road.positions.length + walk.positions.length);
  vertices.set(road.positions); vertices.set(walk.positions, road.positions.length);
  const indices = new Uint32Array(road.indices.length + walk.indices.length);
  indices.set(road.indices); indices.set(walk.indices.map(i => i + road.positions.length / 3), road.indices.length);
  sim.addGround(vertices, indices);
  // Sand and open ground under and around the street, so a car that leaves the road still has somewhere to land.
  sim.addBox({ x: 150, y: -1.03, z: -40 }, { x: 900, y: 1, z: 900 }, 0, true);
  for (const b of track.boxes) sim.addBox(b, { x: b.hx, y: b.hy, z: b.hz }, b.yaw);
  if (!life) return;
  track.props.forEach(p => sim.street.addProp(p));
  track.peds.forEach(p => sim.street.addPed(p));
  track.movers.forEach(m => sim.street.addMover(m));
}
