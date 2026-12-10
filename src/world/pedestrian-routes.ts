import type { Point, Road } from "./geography";
import type { DrivingSurface } from "./driving";

export interface WalkPath {
  points: Point[];
  stations: number[];
  length: number;
}

export function pathFrom(points: Point[]): WalkPath {
  const stations = [0];
  for (let i = 1; i < points.length; i++) {
    stations.push(stations[i - 1] + distance(points[i - 1], points[i]));
  }
  return {points, stations, length: stations[stations.length - 1]};
}

function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function walkPosition(path: WalkPath, station: number) {
  const d = Math.max(0, Math.min(path.length, station));
  let lo = 0, hi = path.points.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (path.stations[mid] <= d) lo = mid;
    else hi = mid;
  }
  const a = path.points[lo], b = path.points[hi];
  const f = (d - path.stations[lo]) / (path.stations[hi] - path.stations[lo]);
  const dx = b[0] - a[0], dz = b[1] - a[1];
  return {x: a[0] + dx * f, z: a[1] + dz * f, yaw: Math.atan2(dx, dz)};
}

const sidewalks = new Set(["residential", "unclassified", "tertiary", "secondary", "primary"]);
const publicPaths = new Set(["footway", "pedestrian", "path", "steps", "living_street"]);

function offsetPath(points: Point[], offset: number): Point[] {
  const clean = points.filter((p, i) => i === 0 || distance(p, points[i - 1]) > .01);
  if (!offset || clean.length < 2) return clean;
  const normals = clean.slice(1).map((p, i) => {
    const q = clean[i], len = distance(p, q);
    return [(q[1] - p[1]) / len, (p[0] - q[0]) / len];
  });
  return clean.map(([x, z], i) => {
    const a = normals[Math.max(0, i - 1)], b = normals[Math.min(i, normals.length - 1)];
    const miter = offset / Math.max(.8, 1 + a[0] * b[0] + a[1] * b[1]);
    return [x + (a[0] + b[0]) * miter, z + (a[1] + b[1]) * miter];
  });
}

// Split at walls, cliffs and the district boundary. Keep straight sections as two vertices.
function collectWalks(line: Point[], surface: DrivingSurface, paths: WalkPath[]) {
  let points: Point[] = [], previousY = 0;
  function finish() {
    if (points.length > 1) {
      const path = pathFrom(points);
      if (path.length >= 9) paths.push(path);
    }
    points = [];
  }
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const steps = Math.max(1, Math.ceil(distance(a, b) / 1.4));
    let extend = false;
    for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
      const t = j / steps;
      const p: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (!surface.canMove(...p, .29, false)) { finish(); extend = false; continue; }
      const y = surface.groundHeight(...p);
      if (!Number.isFinite(y)) { finish(); extend = false; continue; }
      if (points.length && Math.abs(y - previousY) > .18 + .58 * distance(points[points.length - 1], p)) {
        finish(); extend = false;
      }
      if (extend && points.length >= 2) points[points.length - 1] = p;
      else points.push(p);
      extend = points.length >= 2;
      previousY = y;
    }
  }
  finish();
}

// A mapped path cut where it meets a carriageway, keeping only a crossing: a stretch on the road no longer than the
// road's width + 2 m, with path on both sides of it (width(x, z) is the carriageway's width there, 0 off it).
function crossingsOnly(line: Point[], width: (x: number, z: number) => number): Point[][] {
  const parts: Point[][] = [];
  let part: Point[] = [], run: Point[] = [], wide = 0, last: Point | undefined;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], steps = Math.max(1, Math.ceil(distance(a, b) / .7));
    for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
      const p: Point = [a[0] + (b[0] - a[0]) * j / steps, a[1] + (b[1] - a[1]) * j / steps], w = width(...p);
      if (w) {
        if (!run.length && last && part[part.length - 1] !== last) part.push(last);
        if (!run.length || j === steps) run.push(p);
        wide = Math.max(wide, w);
        continue;
      }
      if (run.length) {
        if (last && distance(run[0], p) <= wide + 2) part.push(...run);
        else { parts.push(part); part = []; }
        part.push(p);
      } else if (j === steps || !part.length) part.push(p);
      run = []; wide = 0; last = p;
    }
  }
  parts.push(part);
  return parts;
}

// The walking line within .8 m of p, split there, else undefined; a foot within 1.5 m of a line's end joins it as it is.
function footOn(pieces: WalkPath[], p: Point, split: boolean): Point | undefined {
  for (let k = 0; k < pieces.length; k++) {
    const {points} = pieces[k];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], dx = b[0] - a[0], dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      const at: Point = [a[0] + dx * t, a[1] + dz * t];
      if (distance(at, p) > .8) continue;
      const end = [points[0], points[points.length - 1]].find(e => distance(e, at) < 1.5);
      if (end) return end;
      if (split) pieces.splice(k, 1, pathFrom([...points.slice(0, i), at]), pathFrom([at, ...points.slice(i)]));
      return at;
    }
  }
}

// streets (the city between the districts): a sidewalk's walking line stops at the kerb of any carriageway it meets, so
// it keeps to its own block and turns the corner there. It crosses the street only on a painted crosswalk, each a track
// from one walking line to the other across the carriageway. A crosswalk whose two feet both meet a walking line and
// whose track is clear and even becomes a track of its own. A route reaching its foot takes it whenever the walking line
// beyond is still free, so walkers cross the street there and go on along the far side.
export function buildStreetWalks(roads: readonly Road[], surface: DrivingSurface, spawn: {x:number; z:number}, maxRoutes = 28,
  streets?: {crossings: readonly [Point, Point][]; carriageway(x: number, z: number): number}) {
  const pieces: WalkPath[] = [];
  const kerbed: DrivingSurface = streets ? {groundHeight: (x, z) => surface.groundHeight(x, z),
    canMove: (x, z, r, d) => surface.canMove(x, z, r, d) && !streets.carriageway(x, z)} : surface;
  for (const road of roads) {
    if (road.bridge || road.tunnel || road.layer) continue;
    const sides = publicPaths.has(road.kind) ? [0] : sidewalks.has(road.kind) ? [-1, 1] : [];
    for (const side of sides) {
      const line = offsetPath(road.points, side * (road.width / 2 + .55));
      if (side) collectWalks(line, kerbed, pieces);
      else for (const part of streets ? crossingsOnly(line, streets.carriageway) : [line]) collectWalks(part, surface, pieces);
    }
  }
  const zebras = new Set<WalkPath>();
  for (const [a, b] of streets?.crossings ?? []) {
    if (!footOn(pieces, a, false) || !footOn(pieces, b, false)) continue;
    const steps = Math.ceil(distance(a, b));
    let even = true;
    for (let j = 0; j <= steps && even; j++) {
      const p: Point = [a[0] + (b[0] - a[0]) * j / steps, a[1] + (b[1] - a[1]) * j / steps];
      even = surface.canMove(...p, .29, false) && Number.isFinite(surface.groundHeight(...p)) &&
        (!j || Math.abs(surface.groundHeight(...p) - surface.groundHeight(a[0] + (b[0] - a[0]) * (j - 1) / steps,
          a[1] + (b[1] - a[1]) * (j - 1) / steps)) <= .18 + .58 * distance(a, b) / steps);
    }
    if (!even) continue;
    const track = pathFrom([footOn(pieces, a, true)!, footOn(pieces, b, true)!]);
    zebras.add(track);
    pieces.push(track);
  }

  // Mapped ways often end at a change of name or paving. Join their walkable ends,
  // including corners, only when the small connecting segment is clear at foot height.
  type End = {path: WalkPath; reverse: boolean; at: Point};
  const bins = new Map<string, End[]>();
  const key = (x: number, z: number) => Math.floor(x / 4) + "/" + Math.floor(z / 4);
  for (const path of pieces) {
    for (const reverse of [false, true]) {
      const at = path.points[reverse ? path.points.length - 1 : 0];
      const k = key(...at);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k)!.push({path, reverse, at});
    }
  }

  const used = new Set<WalkPath>(), walks: WalkPath[] = [];
  const rank = (p: WalkPath) => Math.min(...p.points.map(([x,z]) => Math.hypot(x - spawn.x, z - spawn.z))) - Math.min(65, p.length) * .35;
  const ranked = pieces.map(path => ({path, score:rank(path)})).sort((a,b) => a.score - b.score);
  for (const {path} of ranked) {
    if (used.has(path)) continue;
    const points = path.points.slice();
    used.add(path);
    let length = path.length;
    for (let side = 0; side < 2; side++) {
      while (length < 170) {
        const end = points[points.length - 1], prev = points[points.length - 2];
        const incoming = distance(end, prev);
        let best: End | undefined, score = -Infinity;
        for (const x of [-4, 0, 4]) for (const z of [-4, 0, 4]) {
          for (const e of bins.get(key(end[0] + x, end[1] + z)) ?? []) {
            const gap = distance(end, e.at);
            if (used.has(e.path) || gap > 2.6) continue;
            const next = e.path.points[e.reverse ? e.path.points.length - 2 : 1];
            const alignment = ((end[0]-prev[0]) * (next[0]-e.at[0]) + (end[1]-prev[1]) * (next[1]-e.at[1])) / (incoming * distance(e.at,next));
            const weight = alignment - gap * .16 + (zebras.has(e.path) ? 2 : 0);
            if (alignment < -.35 || weight <= score) continue;
            const far = e.path.points[e.reverse ? 0 : 1];
            if (zebras.has(e.path) && !(bins.get(key(...far)) ?? []).some(o => !used.has(o.path) && o.path !== e.path && distance(o.at, far) < .01)) continue;
            const mid: Point = [(end[0]+e.at[0])/2,(end[1]+e.at[1])/2];
            const y = surface.groundHeight(...mid);
            if (!surface.canMove(...mid,.29,false) || Math.max(Math.abs(surface.groundHeight(...end)-y),
              Math.abs(surface.groundHeight(...e.at)-y)) > .16 + gap*.29) continue;
            best = e; score = weight;
          }
        }
        if (!best) break;
        const extension = best.reverse ? best.path.points.slice().reverse() : best.path.points;
        const gap = distance(end, best.at);
        points.push(...(gap < .01 ? extension.slice(1) : extension));
        length += gap + best.path.length;
        used.add(best.path);
      }
      points.reverse();
    }
    walks.push(pathFrom(points));
    if (walks.length === maxRoutes) break;
  }
  return walks;
}
