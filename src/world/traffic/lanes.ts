// The compiled lane graph (tools/world/compile-lanes.py): lanes per direction between junctions, connectors through
// intersections, stop lines, signal plans and conflict pairs, read straight into typed arrays. Not yet driven by
// the running traffic.
import lanesUrl from "../data/lanes.bin?url";
import { roadLevel } from "../street-plan";
import type { Region } from "../regional";

/** Tile size of the nearest-lane index, in metres. */
const TILE = 96;
/** A lane more than this far above or below the caller's height is on another level. */
const LEVEL_GAP = 2.5;

type Column = Float32Array | Float64Array | Uint32Array | Int32Array | Uint16Array | Uint8Array | Int8Array;
const kinds: Record<string, new (b: ArrayBuffer, o: number, n: number) => Column> = {
  f4: Float32Array, f8: Float64Array, u4: Uint32Array, i4: Int32Array, u2: Uint16Array, u1: Uint8Array, i1: Int8Array,
};
interface Header {
  version: number; counts: Record<string, unknown>; sources: Record<string, string>; roads: string[];
  sections: Record<string, Record<string, [string, number, number]>>;
  flags: Record<string, number>; connectorFlags: Record<string, number>; turns: Record<string, number>; controls: Record<string, number>;
  kinds: Record<string, number>; signalAs: Record<string, number>;
  timing: { amber: number; allRed: number; pedCycle: number; pedRed: number };
}
/** Height of a lane's surface at a point on it, given the road's distance along its own centre line. */
export type LaneHeight = (lane: number, x: number, z: number, along: number) => number;

export function parseLanes(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x454e414c) throw new Error("lanes.bin: bad magic");
  const size = view.getUint32(4, true), base = 8 + size;
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size))) as Header;
  const s: Record<string, Record<string, Column>> = {};
  for (const [name, cols] of Object.entries(header.sections)) {
    s[name] = {};
    for (const [col, [type, at, n]] of Object.entries(cols)) s[name][col] = new kinds[type](buffer, base + at, n);
  }
  return new LaneGraph(header, s);
}

export async function loadLanes(url = lanesUrl) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("lanes.bin " + response.status);
  return parseLanes(await response.arrayBuffer());
}

export class LaneGraph {
  readonly links; readonly lanes; readonly connectors; readonly intersections; readonly approaches;
  readonly plans; readonly signals; readonly pedestrian; readonly conflicts;
  /** Lane centre lines as x,z pairs; lane i owns points lanes.pointStart[i] up to lanes.pointStart[i+1]. */
  readonly points: Float32Array;
  /** Distance along its lane of every point. */
  readonly along: Float32Array;
  private tiles = new Map<number, number[]>();
  private ids: Uint32Array;
  /** Where each connector's floats start in connectors.curve. */
  readonly curveStart: Uint32Array;

  constructor(readonly header: Header, s: Record<string, Record<string, Column>>) {
    const f = (c: Column) => c as Float32Array, u = (c: Column) => c as Uint32Array, i = (c: Column) => c as Int32Array;
    const b = (c: Column) => c as Uint8Array;
    this.links = { road: s.links.road as Uint16Array, flags: b(s.links.flags), lanes: b(s.links.lanes), layer: s.links.layer as Int8Array,
      firstLane: u(s.links.firstLane), speed: f(s.links.speed), length: f(s.links.length), from: i(s.links.from), to: i(s.links.to) };
    this.lanes = { link: u(s.lanes.link), index: b(s.lanes.index), spawn: b(s.lanes.spawn), pointStart: u(s.lanes.pointStart),
      length: f(s.lanes.length), offset: f(s.lanes.offset), along: f(s.lanes.along), connStart: u(s.lanes.connStart) };
    this.points = f(s.points.xz);
    this.connectors = { from: u(s.connectors.from), to: u(s.connectors.to), inter: i(s.connectors.inter), turn: b(s.connectors.turn),
      flags: b(s.connectors.flags), length: f(s.connectors.length), via: b(s.connectors.via), curve: f(s.connectors.curve) };
    this.intersections = { xz: f(s.intersections.xz), size: f(s.intersections.size), kind: b(s.intersections.kind),
      nodes: s.intersections.nodes as Uint16Array, approachStart: u(s.intersections.approachStart), plan: i(s.intersections.plan) };
    this.approaches = { link: u(s.approaches.link), control: b(s.approaches.control), phase: b(s.approaches.phase), signals: b(s.approaches.signals) };
    this.plans = { inter: u(s.plans.inter), cycle: f(s.plans.cycle), offset: f(s.plans.offset), phaseStart: u(s.plans.phaseStart), green: f(s.plans.green) };
    this.signals = { osm: s.signals.osm as Float64Array, xz: f(s.signals.xz), kind: b(s.signals.kind), as: b(s.signals.as),
      inter: i(s.signals.inter), approach: i(s.signals.approach), dist: f(s.signals.dist) };
    this.pedestrian = { link: u(s.pedestrian.link), s: f(s.pedestrian.s), signal: u(s.pedestrian.signal) };
    this.conflicts = { a: u(s.conflicts.a), b: u(s.conflicts.b), s: s.conflicts.s as Uint16Array, kind: b(s.conflicts.kind) };
    this.ids = Uint32Array.from({ length: this.connectors.from.length }, (_, k) => k);
    this.curveStart = new Uint32Array(this.connectors.from.length + 1);
    for (let c = 0; c < this.connectors.from.length; c++) this.curveStart[c + 1] = this.curveStart[c] + 4 + 6 * this.connectors.via[c];
    // Cumulative distances, and every lane binned on the tiles its segments cross.
    const p = this.points, start = this.lanes.pointStart, n = start.length - 1;
    this.along = new Float32Array(p.length / 2);
    for (let lane = 0; lane < n; lane++) {
      let d = 0;
      for (let k = start[lane]; k < start[lane + 1]; k++) {
        if (k > start[lane]) d += Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]);
        this.along[k] = d;
        if (k === start[lane]) continue;
        const x0 = Math.floor(Math.min(p[k * 2], p[k * 2 - 2]) / TILE), x1 = Math.floor(Math.max(p[k * 2], p[k * 2 - 2]) / TILE);
        const z0 = Math.floor(Math.min(p[k * 2 + 1], p[k * 2 - 1]) / TILE), z1 = Math.floor(Math.max(p[k * 2 + 1], p[k * 2 - 1]) / TILE);
        for (let tx = x0; tx <= x1; tx++) for (let tz = z0; tz <= z1; tz++) {
          const key = (tx + 4096) * 8192 + tz + 4096, list = this.tiles.get(key);
          if (!list) this.tiles.set(key, [lane]); else if (list[list.length - 1] !== lane) list.push(lane);
        }
      }
    }
  }

  get count() { return this.lanes.link.length; }
  /** The OSM road id ("way/<id>/<part>") a lane runs along. */
  roadId(lane: number) { return this.header.roads[this.links.road[this.lanes.link[lane]]]; }
  /** Connectors that leave the end of a lane. They are stored sorted by lane, so this is a view, not a copy. */
  next(lane: number) { return this.ids.subarray(this.lanes.connStart[lane], this.lanes.connStart[lane + 1]); }
  /** Whether routing may take a connector: never into a parking aisle or driveway from a street. A connector of turn
   * "edge" joins a road the map boundary cuts off to one it cuts in; it is not driven, the car leaves the map there. */
  routable(c: number) { return (this.connectors.flags[c] & this.header.connectorFlags.access) === 0; }
  /** Distance along the road's own centre line at s metres along a lane. */
  roadAlong(lane: number, s: number) {
    const a = this.lanes.along, len = this.lanes.length[lane] || 1;
    return a[lane * 2] + (a[lane * 2 + 1] - a[lane * 2]) * Math.min(1, Math.max(0, s / len));
  }
  /** Position and unit heading s metres along a lane. */
  lanePoint(lane: number, s: number) {
    const p = this.points, d = this.along, start = this.lanes.pointStart[lane], end = this.lanes.pointStart[lane + 1] - 1;
    let lo = start, hi = end;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (d[mid] <= s) lo = mid; else hi = mid; }
    const span = d[hi] - d[lo] || 1, t = Math.min(1, Math.max(0, (s - d[lo]) / span));
    const dx = (p[hi * 2] - p[lo * 2]) / span, dz = (p[hi * 2 + 1] - p[lo * 2 + 1]) / span;
    return { x: p[lo * 2] + (p[hi * 2] - p[lo * 2]) * t, z: p[lo * 2 + 1] + (p[hi * 2 + 1] - p[lo * 2 + 1]) * t, dx, dz };
  }
  /** A long body aligned with one short segment swings its overhangs across
   * the kerb at the next vertex. Fit the chord between its ends instead. */
  longVehiclePose(lane:number,s:number,body:{length:number;width:number},roadWidth:number) {
    const p=this.lanePoint(lane,s),span=Math.min(body.length/2,s,this.lanes.length[lane]-s);
    if(span<.05)return p; // taper back to the lane tangent at the junction
    const a=this.lanePoint(lane,s-span),b=this.lanePoint(lane,s+span);
    const length=Math.hypot(b.x-a.x,b.z-a.z);
    if(length<span)return p;
    const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length;
    // Split the lateral error between the middle and both ends. Keep a kerb
    // margin where the road allows, and cap the correction on very tight bends.
    const bend=((a.z+b.z)*.5-p.z)*dx-((a.x+b.x)*.5-p.x)*dz;
    const offset=this.lanes.offset[lane],room=Math.max(Math.abs(offset),(roadWidth-body.width)*.5-.3);
    const left=-room-offset+Math.max(0,bend),right=room-offset+Math.min(0,bend);
    const shift=Math.max(-.8,Math.min(.8,Math.max(left,Math.min(right,bend/2))));
    return {x:p.x-dz*shift,z:p.z+dx*shift,dx,dz};
  }
  /** Position on a connector at s metres. A connector is a chain of cubic Beziers, one more than the roads it crosses
   * inside a merged box; s is spread over the segments by their chords, close to arc length on these short curves. */
  connectorPoint(c: number, s: number) {
    const p = this.points, k = this.curveStart[c], v = this.connectors.via[c], q = this.connectors.curve;
    const from = this.lanes.pointStart[this.connectors.from[c] + 1] - 1, to = this.lanes.pointStart[this.connectors.to[c]];
    const ends: number[] = [p[from * 2], p[from * 2 + 1]];
    for (let j = 0; j < v; j++) ends.push(q[k + j * 6 + 4], q[k + j * 6 + 5]);
    ends.push(p[to * 2], p[to * 2 + 1]);
    let total = 0;
    const chords: number[] = [];
    for (let j = 0; j <= v; j++) { chords.push(Math.hypot(ends[j * 2 + 2] - ends[j * 2], ends[j * 2 + 3] - ends[j * 2 + 1])); total += chords[j]; }
    let r = Math.min(1, Math.max(0, s / (this.connectors.length[c] || 1))) * total, j = 0;
    while (j < v && r > chords[j]) r -= chords[j++];
    const t = Math.min(1, r / (chords[j] || 1)), u = 1 - t, h = k + j * 6;
    const a = u * u * u, b = 3 * u * u * t, cc = 3 * u * t * t, e = t * t * t;
    return { x: a * ends[j * 2] + b * q[h] + cc * q[h + 2] + e * ends[j * 2 + 2],
      z: a * ends[j * 2 + 1] + b * q[h + 1] + cc * q[h + 3] + e * ends[j * 2 + 3] };
  }
  /** The lane nearest to (x, z) within `reach` metres. With `y` and a `height` function only lanes on the caller's
   * level count, so a car under a viaduct finds the street, not the deck. */
  nearest(x: number, z: number, reach = 12, y?: number, height?: LaneHeight) {
    const p = this.points, start = this.lanes.pointStart;
    let best = -1, bestS = 0, bestD = reach * reach;
    const seen = new Set<number>();
    for (let tx = Math.floor((x - reach) / TILE); tx <= Math.floor((x + reach) / TILE); tx++)
      for (let tz = Math.floor((z - reach) / TILE); tz <= Math.floor((z + reach) / TILE); tz++)
        for (const lane of this.tiles.get((tx + 4096) * 8192 + tz + 4096) ?? []) {
          if (seen.has(lane)) continue;
          seen.add(lane);
          for (let k = start[lane]; k < start[lane + 1] - 1; k++) {
            const ax = p[k * 2], az = p[k * 2 + 1], dx = p[k * 2 + 2] - ax, dz = p[k * 2 + 3] - az;
            const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
            const px = ax + dx * t, pz = az + dz * t, d2 = (x - px) ** 2 + (z - pz) ** 2;
            if (d2 >= bestD) continue;
            const s = this.along[k] + (this.along[k + 1] - this.along[k]) * t;
            if (y !== undefined && height && Math.abs(height(lane, px, pz, this.roadAlong(lane, s)) - y) > LEVEL_GAP) continue;
            best = lane; bestS = s; bestD = d2;
          }
        }
    return best < 0 ? undefined : { lane: best, s: bestS, distance: Math.sqrt(bestD) };
  }
}

/** Lane heights from the game's region: a bore or raised deck holds its own grade, everything else lies on the street. */
export function regionLaneHeight(region: Pick<Region, "roads" | "grade" | "streetHeight" | "terrainHeight">, graph: LaneGraph): LaneHeight {
  const byId = new Map(region.roads.map(r => [r.id, r]));
  const roads = graph.header.roads.map(id => byId.get(id));
  return (lane, x, z, along) => {
    const road = roads[graph.links.road[graph.lanes.link[lane]]];
    if (road && region.grade.has(road) && region.grade.piece(road, along).kind) return region.grade.height(road, along) + roadLevel;
    return region.streetHeight(x, z, "road") ?? region.terrainHeight(x, z);
  };
}
