// Validates the compiled lane graph, src/world/data/lanes.bin, offline and in the running game (dev server, default http://127.0.0.1:5173, or the base URL argument).
// Usage: node scripts/check-lanes.mjs [--images <dir> [--at x,z,r]...]
// Offline: file size; the share of spawn candidates in the largest strongly connected component of the routable graph
// (never into, out of or through a parking aisle or driveway, never by an edge connector; a lane change to the
// neighbouring lane counts as a link), at 0 m, EDGE and 150 m from the clipped map boundary, and for comparison with
// the edge connectors; that the spawn set holds no cul-de-sac, exitless, disconnected or access lane; that connectors
// into access lanes are flagged; lane lengths beside an intersection; restrictions; that every mapped signal is
// compiled; intersections to review. In the page: connector
// samples tested with the traffic's own details.surface.canMove(x, z, 0.56, true) on every street tile, split into
// curves that leave the deck's asphalt and real road the world refuses; lane centres against the baked deck's divider
// paint; lanes.ts load time; the level-aware lookup.
// --images writes lanes and connectors over the street map and the deck's paint for the Copacabana grid and the Lapa
// centre, with any refused connector sample ringed in red; each --at x,z,r adds a view of r metres round (x, z).
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const MAX_BYTES = 2 * 1024 * 1024;  // lanes.bin budget
const MIN_SCC = .92;                // share of spawn candidates EDGE from the map edge in the largest strongly connected component, without edge connectors; the clip cuts the rest off
const EDGE = 50;                    // m: lanes this near the map boundary are cut by the clip and are not spawn candidates
const MAX_OFFROAD = 0;              // connectors allowed to leave the deck's asphalt where canMove refuses them
const MIN_LANE = 2;                 // m: compile-lanes.py's shortest lane next to an intersection
const REVIEW_APPROACHES = 6, REVIEW_SIZE = 60;  // intersections listed for review: more approaches, or a larger hull (m)
const LOAD_MS = 50;                 // lanes.ts load budget in the browser
const PAINT_MEDIAN = .15, PAINT_P95 = .5;  // m: lane centre to the middle of its painted gap
const base = process.argv.slice(2).find(a => /^https?:/.test(a)) ?? "http://127.0.0.1:5173";
const images = process.argv.includes("--images") ? process.argv[process.argv.indexOf("--images") + 1] : undefined;
const failures = [];

// ---- Read the file the same way lanes.ts does.
const file = readFileSync(join(ROOT, "src/world/data/lanes.bin"));
const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const size = new DataView(buffer).getUint32(4, true), dataOffset = 8 + size;
const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size)));
const kinds = { f4: Float32Array, f8: Float64Array, u4: Uint32Array, i4: Int32Array, u2: Uint16Array, u1: Uint8Array, i1: Int8Array };
const S = {};
for (const [name, cols] of Object.entries(header.sections)) {
  S[name] = {};
  for (const [col, [type, at, n]] of Object.entries(cols)) S[name][col] = new kinds[type](buffer, dataOffset + at, n);
}
const { links, lanes, connectors: C, intersections: I, approaches: A, signals: G } = S;
const P = S.points.xz, nLanes = lanes.link.length, nConn = C.from.length;
const region = JSON.parse(readFileSync(join(ROOT, "src/world/data/regional.json"), "utf8"));
const controls = JSON.parse(readFileSync(join(ROOT, "src/world/data/traffic-controls.json"), "utf8"));
const roadsById = new Map(region.roads.map(r => [r.id, r]));
const lanePts = l => { const a = []; for (let k = lanes.pointStart[l]; k < lanes.pointStart[l + 1]; k++) a.push([P[k * 2], P[k * 2 + 1]]); return a; };
console.log(`lanes.bin ${file.length.toLocaleString()} bytes, version ${header.version}`);
console.log("counts", JSON.stringify(header.counts));
if (file.length > MAX_BYTES) failures.push(`lanes.bin is ${file.length} bytes, over ${MAX_BYTES}`);

// ---- Largest strongly connected component of the routable graph: connectors and lane changes, never into, out of or
// through a parking aisle or driveway (the access flag), never by an edge connector, where a car leaves the map
// (iterative Tarjan); also with the edge connectors, for comparison.
const access = l => (links.flags[lanes.link[l]] & header.flags.access) !== 0;
const outs = Array.from({ length: nLanes }, () => []), ins = new Uint32Array(nLanes);
for (let c = 0; c < nConn; c++) { outs[C.from[c]].push(c); if (C.from[c] !== C.to[c]) ins[C.to[c]]++; }
let edgeConnectors = 0; for (let c = 0; c < nConn; c++) if (C.turn[c] === header.turns.edge) edgeConnectors++;
function components(edges, viaAccess = false) {
  const next = Array.from({ length: nLanes }, () => []);
  for (let c = 0; c < nConn; c++) if ((viaAccess || !access(C.from[c]) && !access(C.to[c]) && !(C.flags[c] & header.connectorFlags.access)) && (edges || C.turn[c] !== header.turns.edge)) next[C.from[c]].push(C.to[c]);
  for (let l = 1; l < nLanes; l++) if (lanes.index[l] && (viaAccess || !access(l))) { next[l].push(l - 1); next[l - 1].push(l); }
  const comp = new Int32Array(nLanes).fill(-1);
  const index = new Int32Array(nLanes).fill(-1), low = new Int32Array(nLanes), on = new Uint8Array(nLanes), stack = [];
  let counter = 0, label = 0;
  for (let root = 0; root < nLanes; root++) {
    if (index[root] >= 0) continue;
    const work = [[root, 0]];
    while (work.length) {
      const top = work.pop(), v = top[0], i = top[1];
      if (i === 0) { index[v] = low[v] = counter++; stack.push(v); on[v] = 1; }
      if (i < next[v].length) {
        work.push([v, i + 1]);
        const w = next[v][i];
        if (index[w] < 0) work.push([w, 0]); else if (on[w]) low[v] = Math.min(low[v], index[w]);
        continue;
      }
      if (low[v] === index[v]) { let w; do { w = stack.pop(); on[w] = 0; comp[w] = label; } while (w !== v); label++; }
      if (work.length) { const u = work[work.length - 1][0]; low[u] = Math.min(low[u], low[v]); }
    }
  }
  return comp;
}
const comp = components(false), withEdge = components(true);
const sizes = new Map(); for (const c of comp) sizes.set(c, (sizes.get(c) ?? 0) + 1);
const biggest = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
// Lanes that only lead up a cul-de-sac: every connector is the dead-end U-turn, or a join onto such a lane.
const deadEnd = new Uint8Array(nLanes);
for (let changed = true; changed;) {
  changed = false;
  for (let l = 0; l < nLanes; l++) if (!deadEnd[l] && outs[l].length && outs[l].every(c => C.turn[c] === header.turns.dead || C.turn[c] === header.turns.join && deadEnd[C.to[c]])) deadEnd[l] = 1, changed = true;
}
// Distance to the boundary polygon's edges.
const B = region.boundary;
function edgeDistance(x, z) {
  let d = Infinity;
  for (let i = 0; i < B.length; i++) {
    const [ax, az] = B[i], [bx, bz] = B[(i + 1) % B.length], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return d;
}
const edgeOf = Float32Array.from({ length: nLanes }, (_, l) => Math.min(...lanePts(l).map(([x, z]) => edgeDistance(x, z))));
const pct = (a, b) => `${a}/${b} = ${(a / b * 100).toFixed(1)}%`;
let all = 0, allMain = 0, spawnFlagged = 0, spawnDead = 0, spawnNoExit = 0, spawnOutside = 0, spawnAccess = 0;
for (let l = 0; l < nLanes; l++) {
  if (lanes.spawn[l]) { spawnFlagged++; if (deadEnd[l]) spawnDead++; if (!outs[l].length) spawnNoExit++; if (comp[l] !== biggest) spawnOutside++; if (access(l)) spawnAccess++; }
  if (access(l)) continue;
  all++; if (comp[l] === biggest) allMain++;
}
// Spawn candidates: not an access lane, not a cul-de-sac lane, with a connector of its own, and at least `edge` metres
// from the clipped map boundary.
const candidates = (edge, labels = comp) => {
  const big = [...labels.reduce((m, c) => m.set(c, (m.get(c) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0][0];
  let n = 0, m = 0; for (let l = 0; l < nLanes; l++) if (!access(l) && !deadEnd[l] && outs[l].length && edgeOf[l] >= edge) { n++; if (labels[l] === big) m++; } return [m, n];
};
console.log(`SCC: ${sizes.size} components, largest ${sizes.get(biggest)} of ${nLanes} lanes. All non-access lanes in it: ${pct(allMain, all)}`);
for (const edge of [0, EDGE, 150]) console.log(`  spawn candidates (not access, not cul-de-sac, own exit, ${edge} m or more from the map edge) in it: ${pct(...candidates(edge))}${edge === EDGE ? " (gate)" : ""}`);
console.log(`  with the ${edgeConnectors} edge connectors (a road the boundary cuts off joined to one it cuts in; not driven, for comparison only): ${[0, EDGE, 150].map(e => `${e} m ${pct(...candidates(e, withEdge))}`).join(", ")}`);
const [gateIn, gateAll] = candidates(EDGE);
{
  // Why the candidates outside it are: joined only by an edge connector (the map boundary cuts them off), only
  // through a parking aisle or driveway, or neither (one-way dead ends, fragments, turn restrictions in the map data).
  const big = labels => [...labels.reduce((m, c) => m.set(c, (m.get(c) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0][0];
  const viaAccess = components(false, true), both = components(true, true), [bE, bA, bB] = [big(withEdge), big(viaAccess), big(both)];
  const why = { edge: 0, access: 0, "edge and access": 0, other: 0 };
  for (let l = 0; l < nLanes; l++) if (!access(l) && !deadEnd[l] && outs[l].length && edgeOf[l] >= EDGE && comp[l] !== biggest)
    why[withEdge[l] === bE ? "edge" : viaAccess[l] === bA ? "access" : both[l] === bB ? "edge and access" : "other"]++;
  console.log(`  the ${gateAll - gateIn} candidates ${EDGE} m from the edge outside it would join it by:`, JSON.stringify(why));
}
if (gateIn / gateAll < MIN_SCC) failures.push(`only ${(gateIn / gateAll * 100).toFixed(1)}% of spawn candidates ${EDGE} m from the edge are in the largest SCC without edge connectors, under ${MIN_SCC * 100}%`);
let deadCount = 0, noExit = 0; for (let l = 0; l < nLanes; l++) { deadCount += deadEnd[l]; if (!outs[l].length) noExit++; }
console.log(`spawn flag on ${spawnFlagged} lanes: ${spawnDead} only lead up a cul-de-sac (of ${deadCount}), ${spawnNoExit} have no exit (of ${noExit}), ${spawnOutside} outside the largest SCC, ${spawnAccess} access lanes`);
// Every spawn-flagged lane must lie in the main component without edge connectors.
if (spawnOutside) failures.push(`${spawnOutside} of ${spawnFlagged} spawn-flagged lanes lie outside the largest SCC without edge connectors`);
if (spawnDead || spawnNoExit || spawnAccess) failures.push("spawn set holds cul-de-sac, exitless or access lanes");
// Traps: lanes a route from the main component can enter but never leave (one-way dead ends, loops without an exit).
{
  const seen = new Uint8Array(nLanes), queue = [];
  for (let l = 0; l < nLanes; l++) if (comp[l] === biggest) { seen[l] = 1; queue.push(l); }
  while (queue.length) { const l = queue.pop(); for (const c of outs[l]) { const t = C.to[c]; if (!seen[t] && !access(t) && !access(l) && C.turn[c] !== header.turns.edge && !(C.flags[c] & header.connectorFlags.access)) { seen[t] = 1; queue.push(t); } } if (lanes.index[l] && !seen[l - 1]) { seen[l - 1] = 1; queue.push(l - 1); } if (l + 1 < nLanes && lanes.index[l + 1] && lanes.link[l + 1] === lanes.link[l] && !seen[l + 1]) { seen[l + 1] = 1; queue.push(l + 1); } }
  const traps = [];
  for (let l = 0; l < nLanes; l++) if (seen[l] && comp[l] !== biggest) { const [x, z] = lanePts(l)[0]; traps.push(`${header.roads[links.road[lanes.link[l]]]} at ${x.toFixed(0)},${z.toFixed(0)}`); }
  console.log(`trap lanes (entered from the main component, no way back): ${traps.length}`, traps.slice(0, 12).join("; "));
}
const isolated = [];
for (let l = 0; l < nLanes; l++) if (!ins[l] && !outs[l].some(c => C.to[c] !== l)) { const [x, z] = lanePts(l)[0]; isolated.push(`${header.roads[links.road[lanes.link[l]]]} at ${x.toFixed(0)},${z.toFixed(0)}`); }
console.log(`lanes with no connector to or from another lane: ${isolated.length}`, isolated.join("; "));
// Access: connectors from a street into a parking aisle or driveway carry the flag the runtime refuses.
let intoAccess = 0, unflagged = 0;
for (let c = 0; c < nConn; c++) if (!access(C.from[c]) && access(C.to[c])) { intoAccess++; if (!(C.flags[c] & header.connectorFlags.access)) unflagged++; }
console.log(`access: ${intoAccess} connectors enter a parking aisle or driveway from a street, ${unflagged} without the access flag; ${header.counts.throughAccess} street-to-street connectors flagged because their only path through the box crosses one`);
if (unflagged) failures.push(`${unflagged} connectors into access lanes are not flagged`);
// Short lanes: none next to an intersection under MIN_LANE.
let short = 0, shortBox = 0, under4 = 0, shortest = Infinity;
for (let l = 0; l < nLanes; l++) {
  const len = lanes.length[l]; shortest = Math.min(shortest, len); if (len < 4) under4++;
  if (len < MIN_LANE - .05) { short++; if (links.from[lanes.link[l]] >= 0 || links.to[lanes.link[l]] >= 0) shortBox++; }
}
console.log(`lane length: shortest ${shortest.toFixed(2)} m, ${under4} under 4 m, ${short} under ${MIN_LANE} m of which ${shortBox} next to an intersection`);
if (shortBox) failures.push(`${shortBox} lanes next to an intersection are shorter than ${MIN_LANE} m`);
const R = header.counts;
console.log(`restrictions: ${R.restrictions} relations; applied ${R.applied}; matched no movement ${Object.keys(R.noMatch).length}`, JSON.stringify(R.noMatch), `; skipped ${Object.keys(R.skipped).length}`, JSON.stringify(R.skipped), `; ${R.stubBans} movements into a short loop out of a box and back dropped as ways round a ban; ways closed because a ban forbids every way in: ${JSON.stringify(R.closed)}`);

// ---- Signals: every mapped one assigned to an approach or marked mid-block.
const asName = Object.fromEntries(Object.entries(header.signalAs).map(([k, v]) => [v, k]));
const mapped = controls.filter(c => c[3] === "traffic_signals").length, tally = {};
let compiled = 0;
for (let i = 0; i < G.kind.length; i++) if (G.kind[i] === 0) { compiled++; tally[asName[G.as[i]]] = (tally[asName[G.as[i]]] ?? 0) + 1; }
console.log(`signals: ${mapped} mapped, ${compiled} compiled:`, JSON.stringify(tally));
if (compiled !== mapped || tally.unmatched) failures.push(`signals: ${tally.unmatched ?? 0} unmatched of ${mapped}, ${compiled} compiled`);

// ---- Intersections to review.
const review = [];
for (let i = 0; i < I.size.length; i++) {
  const n = I.approachStart[i + 1] - I.approachStart[i];
  if (n > REVIEW_APPROACHES || I.size[i] > REVIEW_SIZE)
    review.push({ inter: i, at: [Math.round(I.xz[i * 2]), Math.round(I.xz[i * 2 + 1])], approaches: n, hull: +I.size[i].toFixed(0), nodes: I.nodes[i], kind: Object.keys(header.kinds).find(k => header.kinds[k] === I.kind[i]) });
}
console.log(`review: ${review.length} intersections with over ${REVIEW_APPROACHES} approaches or a hull over ${REVIEW_SIZE} m`);
for (const r of review) console.log("  ", JSON.stringify(r));

// Painted streets as the deck paints them: at grade, arterial or at least 7 m wide, two or more painted lanes.
const laneCount = (w, tagged) => Math.max(1, Math.min(tagged || Math.max(1, Math.round(w / 3.45)), Math.floor(w / 2.6)));
const painted = [];
for (let l = 0; l < nLanes; l++) {
  const road = roadsById.get(header.roads[links.road[lanes.link[l]]]);
  if (!road || road.bridge || road.tunnel || road.layer) continue;
  if (!(/^(tertiary|secondary|primary|trunk|motorway)$/.test(road.kind) || road.width >= 7)) continue;
  const n = laneCount(road.width, road.lanes);
  // Half a painted lane, oneway, the lane's distance to its left and right kerbs, and its road: only that road's paint counts.
  if (n >= 2) painted.push([l, road.width / n / 2, road.oneway ? 1 : 0, road.width / 2 + lanes.offset[l], road.width / 2 - lanes.offset[l], road.id]);
}

// ---- Connector samples at 1 m.
// A connector is a chain of cubic Beziers: 4 handle floats per segment and a waypoint between segments.
const curveStart = new Uint32Array(nConn + 1);
for (let c = 0; c < nConn; c++) curveStart[c + 1] = curveStart[c] + 4 + 6 * C.via[c];
function bezier(c, n) {
  const f = lanes.pointStart[C.from[c] + 1] - 1, t0 = lanes.pointStart[C.to[c]], q = C.curve, k = curveStart[c], v = C.via[c];
  const ends = [[P[f * 2], P[f * 2 + 1]]];
  for (let j = 0; j < v; j++) ends.push([q[k + j * 6 + 4], q[k + j * 6 + 5]]);
  ends.push([P[t0 * 2], P[t0 * 2 + 1]]);
  const out = [], per = Math.max(2, Math.ceil(n / (v + 1)));
  for (let j = 0; j <= v; j++) {
    const h = k + j * 6, p0 = ends[j], p1 = [q[h], q[h + 1]], p2 = [q[h + 2], q[h + 3]], p3 = ends[j + 1];
    for (let i = j ? 1 : 0; i < per; i++) {
      const t = i / (per - 1), u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
      out.push([a * p0[0] + b * p1[0] + d * p2[0] + e * p3[0], a * p0[1] + b * p1[1] + d * p2[1] + e * p3[1]]);
    }
  }
  return out;
}
const owners = [], flat = [];
// Edge connectors join a road the map boundary cuts off to one it cuts in; a car there leaves the map, so they are
// not driven and not tested.
for (let c = 0; c < nConn; c++) if (C.turn[c] !== header.turns.edge) for (const [x, z] of bezier(c, Math.max(2, Math.ceil(C.length[c]) + 1))) { flat.push(x, z); owners.push(c); }

// ---- In the running game.
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errorsInPage = [];
page.on("pageerror", e => errorsInPage.push(String(e)));
await page.goto(`${base}/`);
await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
await page.click("#play");
await page.waitForFunction(() => globalThis.__traffic && globalThis.__controller, null, { timeout: 60000 });
const views = {};
if (images) {
  const districts = JSON.parse(readFileSync(join(ROOT, "src/world/data/districts.json"), "utf8"));
  const [lon, lat] = districts.lapa.origin, east = 111320 * Math.cos(lat * Math.PI / 180);
  const at = id => [(districts[id].origin[0] - lon) * east, (lat - districts[id].origin[1]) * 110760];
  Object.assign(views, { copacabana: [at("copa"), 330], lapa: [[-60, -300], 300] });
  process.argv.forEach((a, i) => { if (a === "--at") { const [x, z, r] = process.argv[i + 1].split(",").map(Number); views[`at-${x}-${z}`] = [[x, z], r]; } });
}
const live = await page.evaluate(async ({ flat, radius, painted, views, tagSplit }) => {
  // Import the very module URLs the game loaded, so these are the game's instances, not second copies.
  const urls = performance.getEntriesByType("resource").map(e => e.name);
  const find = path => urls.find(u => new URL(u).pathname === path) ?? path;
  const { region } = await import(find("/src/world/regional.ts"));
  const { loadStreetDeck } = await import(find("/src/world/street-deck.ts"));
  const { StreetHeights } = await import(find("/src/world/street-plan.ts"));
  const { aqueductBlocks } = await import(find("/src/world/lapa-aqueduct.ts"));
  const { blocksBoulevardBed } = await import(find("/src/world/boulevard-plan.ts"));
  const { getDistrict } = await import(find("/src/world/geography.ts"));
  const { createDistrictScenes } = await import(find("/src/client/district-scenes.ts"));
  // The traffic's own test is details.surface.canMove(x, z, 0.56, true): the aqueduct, the venues of the detail
  // districts that are live, then region.canMove. main.ts keeps its instance private, so this builds another from
  // the same module and makes each detail district live before testing the samples that lie in it.
  const details = createDistrictScenes({ add() {} });
  const { isSurfaceStreet } = await import(find("/src/world/street-plan.ts"));
  // Which rule refused a sample: the aqueduct, a planted bed, a venue, a detail district's own ground, a bridge or
  // tunnel nearer than the street under it, or no street.
  const why = (x, z) => {
    if (aqueductBlocks(x, z, radius)) return "aqueduct";
    if (blocksBoulevardBed(x, z, radius)) return "bed";
    if (region.canMove(x, z, radius, true)) return "venue";
    const id = region.districtAt(x, z);
    if (id) { const o = region.offset(id), d = getDistrict(id); if (d.isReserved(x - o.x, z - o.z) || !d.canMove(x - o.x, z - o.z, radius, false, true)) return "district"; }
    const near = region.nearbyRoad(x, z, true);
    if (near.s && !isSurfaceStreet(near.s.road)) return "raised";
    return "street";
  };
  // Whether the baked deck has asphalt under a point: there the street is genuinely road, whatever refused it.
  const paved = (x, z) => region.streetHeights.get(Math.floor(x / region.cellSize) + "_" + Math.floor(z / region.cellSize))?.at(x, z, "road") !== undefined;
  // A road of the network that the deck does not pave at all where the sample is: no asphalt on its own centre line.
  const unpaved = (x, z) => {
    const near = region.nearbyRoad(x, z, true); if (!near.s) return false;
    const [ax, az] = near.s.a, [bx, bz] = near.s.b;
    return !paved(ax + (bx - ax) * near.t, az + (bz - az) * near.t);
  };
  const streamed = region.streetHeights.size;
  // Lay every street tile into the region for the test. Only the asphalt outline matters to canMove, not heights.
  const deck = await loadStreetDeck(), added = [];
  for (const [k, tile] of deck.tiles) if (!region.streetHeights.has(k)) {
    region.setStreetHeights(k, new StreetHeights(tile, deck.scale, deck.cell, new Float32Array(tile.xy.length / 2))); added.push(k);
  }
  const byDistrict = new Map();
  for (let i = 0; i < flat.length / 2; i++) { const id = region.districtAt(flat[i * 2], flat[i * 2 + 1]) ?? ""; (byDistrict.get(id) ?? byDistrict.set(id, []).get(id)).push(i); }
  const bad = [], reasons = [];
  let testMs = 0;
  for (const [id, list] of byDistrict) {
    if (id) { const o = region.offset(id); details.stream(o.x, o.z); }
    const t0 = performance.now();
    for (const i of list) {
      const x = flat[i * 2], z = flat[i * 2 + 1];
      if (!details.surface.canMove(x, z, radius, true)) { bad.push(i); reasons.push((paved(x, z) ? "deck:" : unpaved(x, z) ? "unpaved:" : "") + why(x, z)); }
    }
    testMs += performance.now() - t0;
  }
  details.dispose();
  // Load time of lanes.ts: the module import (on the dev server that includes compiling the TypeScript), then
  // loadLanes(): fetch and parse into typed arrays with the lookup tiles. Then the parse alone.
  const a = performance.now();
  const lanesModule = await import("/src/world/traffic/lanes.ts");
  const b = performance.now();
  const graph = await lanesModule.loadLanes();
  const importMs = b - a, loadMs = performance.now() - b;
  const buf = await (await fetch((await import("/src/world/data/lanes.bin?url")).default)).arrayBuffer();
  const parses = [];
  for (let i = 0; i < 5; i++) { const t = performance.now(); lanesModule.parseLanes(buf); parses.push(performance.now() - t); }
  parses.sort((p, q) => p - q);

  // Lane centres against the baked deck paint. The thin dashes of the dividers (white between lanes one way, yellow
  // between the two directions) are taken from the deck's paint triangles; crossings and stop bars are wider.
  const DASH = .2, ALONG = 6, ENDS = 6;
  const paint = new Map(), seen = [];
  const key = (x, z) => Math.floor(x / 8) * 65536 + Math.floor(z / 8);
  for (const tile of deck.tiles.values()) for (const [ids, yellow] of [[tile.white, 0], [tile.yellow, 1]]) for (let k = 0; k < ids.length; k += 3) {
    const v = [0, 1, 2].map(j => [tile.ix * deck.cell + tile.xy[ids[k + j] * 2] / deck.scale, tile.iz * deck.cell + tile.xy[ids[k + j] * 2 + 1] / deck.scale]);
    const e = [0, 1, 2].map(j => [v[(j + 1) % 3][0] - v[j][0], v[(j + 1) % 3][1] - v[j][1]]), len = e.map(d => Math.hypot(...d));
    const long = len.indexOf(Math.max(...len)), area = Math.abs(e[0][0] * e[1][1] - e[0][1] * e[1][0]) / 2;
    if (2 * area / len[long] > DASH || len[long] < .5) continue;
    // A dash belongs to the road whose centre line is nearest, so where two carriageways overlap at a fork the other
    // road's paint is not taken for this one's.
    const x = (v[0][0] + v[1][0] + v[2][0]) / 3, z = (v[0][1] + v[1][1] + v[2][1]) / 3;
    const dash = [x, z, e[long][0] / len[long], e[long][1] / len[long], yellow, region.nearbyRoad(x, z, true).s?.road.id];
    (paint.get(key(x, z)) ?? paint.set(key(x, z), []).get(key(x, z))).push(dash);
    seen.push([v, yellow]);
  }
  // Roads whose lanes:forward/backward split differs from the deck's, which paints only the total.
  const offsets = [], wrongSide = [], tagged = [], noPaint = [];
  let tested = 0;
  // Lateral offset of a point from the lane's own centre line, right of travel positive, at its nearest segment.
  const side = (lane, x, z) => {
    const p = graph.points, a = graph.lanes.pointStart[lane], b = graph.lanes.pointStart[lane + 1] - 1;
    let best = Infinity, lateral = 0;
    for (let k = a; k < b; k++) {
      const ax = p[k * 2], az = p[k * 2 + 1], dx = p[k * 2 + 2] - ax, dz = p[k * 2 + 3] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best) { best = d; lateral = ((x - ax) * -dz + (z - az) * dx) / Math.sqrt(l2); }
    }
    return lateral;
  };
  for (const [lane, half, oneway, toLeft, toRight, road] of painted) {
    const length = graph.lanes.length[lane];
    for (let s = ENDS; s < length - ENDS; s += 2) {
      const p = graph.lanePoint(lane, s), hx = p.dx, hz = p.dz, hl = Math.hypot(hx, hz) || 1;
      let nearest = Infinity, yellow = Infinity;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [x, z, dx, dz, y, owner] of paint.get(key(p.x + i * 8, p.z + j * 8)) ?? []) {
        if (owner !== road || Math.abs(dx * hx + dz * hz) / hl < .94) continue;  // this road's divider, running along the lane
        const along = ((x - p.x) * hx + (z - p.z) * hz) / hl, lateral = side(lane, x, z);
        if (Math.abs(along) > ALONG || lateral < -toLeft - .2 || lateral > toRight + .2) continue;
        if (Math.abs(lateral) < Math.abs(nearest)) nearest = lateral;
        if (y && Math.abs(lateral) < Math.abs(yellow)) yellow = lateral;
      }
      tested++;
      if (nearest === Infinity) { noPaint.push(lane); continue; }
      offsets.push(Math.abs(Math.abs(nearest) - half));
      // Traffic keeps right: the yellow line between the two directions lies to the left of the lane.
      if (!oneway && yellow !== Infinity && yellow > 0) (tagSplit.includes(road) ? tagged : wrongSide).push([lane, +p.x.toFixed(0), +p.z.toFixed(0)]);
    }
  }
  offsets.sort((p, q) => p - q);

  // Level-aware lookup. From each lane's own middle at its own height the nearest lane should be on that lane's link.
  // On bridges and in tunnels, at points where the deck stands over 4 m off the street below: the lookup at street
  // height counts only where it finds a lane, which must lie at street height; the lookup at deck height must find a
  // deck lane (a bridge, tunnel or layered link) at deck height. From the street lane found there, a lookup at deck
  // height must also return a deck lane (or none), never the street lane under it.
  const height = lanesModule.regionLaneHeight(region, graph);
  let tried = 0, same = 0, levels = 0, streetFound = 0, streetOk = 0, deckOk = 0, crossFound = 0, crossOk = 0;
  const raisedFlags = graph.header.flags.bridge | graph.header.flags.tunnel;
  const raisedLink = link => (graph.links.flags[link] & raisedFlags) !== 0 || graph.links.layer[link] !== 0;
  const at = r => { const q = graph.lanePoint(r.lane, r.s); return height(r.lane, q.x, q.z, graph.roadAlong(r.lane, r.s)); };
  for (let lane = 0; lane < graph.count; lane++) {
    const link = graph.lanes.link[lane];
    if (lane % 3 === 0) {
      const s = graph.lanes.length[lane] / 2, p = graph.lanePoint(lane, s), y = height(lane, p.x, p.z, graph.roadAlong(lane, s));
      const hit = graph.nearest(p.x, p.z, 4, y, height);
      tried++; if (hit && graph.lanes.link[hit.lane] === link) same++;
    }
    if (!raisedLink(link)) continue;
    for (let s = 1; s < graph.lanes.length[lane]; s += 2) {
      const p = graph.lanePoint(lane, s), deckY = height(lane, p.x, p.z, graph.roadAlong(lane, s));
      const street = region.streetHeight(p.x, p.z, "road") ?? region.terrainHeight(p.x, p.z);
      if (Math.abs(deckY - street) <= 4) continue;
      levels++;
      const low = graph.nearest(p.x, p.z, 4, street, height), high = graph.nearest(p.x, p.z, 4, deckY, height);
      if (low) {
        streetFound++;
        if (Math.abs(at(low) - street) <= 2.5) streetOk++;
        const q = graph.lanePoint(low.lane, low.s), up = graph.nearest(q.x, q.z, 4, deckY, height);
        if (up) { crossFound++; if (up.lane !== low.lane && raisedLink(graph.lanes.link[up.lane]) && Math.abs(at(up) - deckY) <= 2.5) crossOk++; }
      }
      if (high && raisedLink(graph.lanes.link[high.lane]) && Math.abs(at(high) - deckY) <= 2.5) deckOk++;
    }
  }
  let found = 0;
  const t = performance.now(); for (let i = 0; i < 1000; i++) if (graph.nearest(-1000 + (i % 40) * 6, 6700 + Math.floor(i / 40) * 6, 12)) found++;
  const nearestUs = (performance.now() - t);
  // The deck paint inside each debug view, for the images.
  const viewPaint = {};
  for (const [name, [[cx, cz], r]] of Object.entries(views))
    viewPaint[name] = seen.filter(([v]) => v.every(([x, z]) => Math.abs(x - cx) < r && Math.abs(z - cz) < r)).map(([v, y]) => [...v.flat().map(n => +n.toFixed(2)), y]);
  for (const k of added) region.setStreetHeights(k, null);
  return { streamed, added: added.length, bad, reasons, testMs, importMs, loadMs, parseMedian: parses[2], tried, same, levels, streetFound, streetOk, deckOk, crossFound, crossOk, nearestUs, found,
    paint: { tested, measured: offsets.length, median: offsets[offsets.length >> 1], p95: offsets[Math.floor(offsets.length * .95)], max: offsets.at(-1), wrongSide: wrongSide.length, wrongSideAt: wrongSide.slice(0, 8), tagged: tagged.length, taggedAt: tagged.slice(0, 3), noPaint: noPaint.length, dashes: seen.length }, viewPaint };
}, { flat, radius: .56, painted, views, tagSplit: header.counts.tagSplit });
// A refused sample off the deck's asphalt is a connector leaving the road. One on the asphalt is genuinely road that
// the world refuses (a district building or the aqueduct standing on the street, a viaduct nearer than the street
// under it), and so is one by a network road the deck leaves unpaved there: those are listed, for whoever owns that
// geometry, and not counted against the lane graph.
const offroad = new Map(), cause = new Map(), blocked = new Map();
live.bad.forEach((i, k) => {
  const c = owners[i], r = live.reasons[k], world = /^(deck|unpaved):/.test(r), into = world ? blocked : offroad;
  into.set(c, (into.get(c) ?? 0) + 1); if (!cause.has(c) || !world) cause.set(c, r);
});
console.log(`canMove: ${flat.length / 2} connector samples on ${nConn - edgeConnectors} driven connectors (game had ${live.streamed} street tiles streamed, ${live.added} added for the test) in ${live.testMs.toFixed(0)} ms`);
const turnName = Object.fromEntries(Object.entries(header.turns).map(([k, v]) => [v, k]));
const firstBad = new Map(); live.bad.forEach(i => { if (!firstBad.has(owners[i])) firstBad.set(owners[i], i); });
const describe = (c, n) => { const i = firstBad.get(c); return `   connector ${c} ${turnName[C.turn[c]]} inter ${C.inter[c]} at ${flat[i * 2].toFixed(1)},${flat[i * 2 + 1].toFixed(1)}: ${n} samples, ${cause.get(c)}, ${header.roads[links.road[lanes.link[C.from[c]]]]} -> ${header.roads[links.road[lanes.link[C.to[c]]]]}`; };
const causes = m => { const t = {}; for (const c of m.keys()) t[cause.get(c)] = (t[cause.get(c)] ?? 0) + 1; return JSON.stringify(t); };
console.log(`connectors leaving the road (a sample off the deck's asphalt that canMove refuses): ${offroad.size}`, causes(offroad));
for (const [c, n] of [...offroad].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(describe(c, n));
const onlyBlocked = [...blocked].filter(([c]) => !offroad.has(c));
console.log(`connectors on genuine road that the world refuses (not the lane graph's to fix): ${onlyBlocked.length}`, causes(new Map(onlyBlocked)));
for (const [c, n] of onlyBlocked.sort((a, b) => b[1] - a[1])) console.log(describe(c, n));
if (offroad.size > MAX_OFFROAD) failures.push(`${offroad.size} connectors leave the road (limit ${MAX_OFFROAD})`);
console.log(`lanes.ts: module import ${live.importMs.toFixed(1)} ms (dev server), loadLanes() fetch and parse ${live.loadMs.toFixed(1)} ms, parse alone median of 5 ${live.parseMedian.toFixed(1)} ms; 1000 nearest() round Copacabana ${live.nearestUs.toFixed(1)} ms, ${live.found} found a lane within 12 m`);
if (live.loadMs > LOAD_MS) failures.push(`loadLanes() took ${live.loadMs.toFixed(1)} ms, over ${LOAD_MS} ms`);
console.log(`nearest(): own link from ${live.same}/${live.tried} lane midpoints. At ${live.levels} deck and tunnel points over 4 m off the street: the street-height lookup found a lane at ${live.streetFound}, at street height at ${live.streetOk}; the deck-height lookup found a deck lane at deck height at ${live.deckOk}; from the street lane, a deck-height lookup found a lane at ${live.crossFound}, the deck lane at ${live.crossOk}`);
if (!live.streetFound || live.streetOk < live.streetFound || live.deckOk < live.levels || live.crossOk < live.crossFound) failures.push("level-aware nearest() picked the wrong level");
const L = live.paint;
console.log(`lane centre to the deck's divider paint (${L.dashes} dash triangles): ${L.measured} of ${L.tested} points on painted streets measured (${L.noPaint} with no divider within ${6} m along), |distance to the nearest divider| - half the painted lane: median ${L.median.toFixed(2)} m, p95 ${L.p95.toFixed(2)} m, max ${L.max.toFixed(2)} m; yellow centre line right of a two-way lane at ${L.wrongSide}`, JSON.stringify(L.wrongSideAt), `and at ${L.tagged} on roads whose tagged lanes:forward/backward split the deck's paint ignores (${header.counts.tagSplit.join(", ")})`, JSON.stringify(L.taggedAt));
if (L.median > PAINT_MEDIAN || L.p95 > PAINT_P95 || L.wrongSide) failures.push(`lanes off the deck paint: median ${L.median.toFixed(2)} m, p95 ${L.p95.toFixed(2)} m, ${L.wrongSide} on the wrong side of the yellow line`);
if (errorsInPage.length) failures.push("page errors: " + errorsInPage.slice(0, 3).join(" | "));

// ---- Debug images: lanes and connectors over the street map.
if (images) {
  mkdirSync(images, { recursive: true });
  const laneColour = n => ["#3b82f6", "#16a34a", "#f59e0b", "#dc2626"][Math.min(n, 4) - 1];
  const kindColour = { 0: "#64748b", 1: "#e11d48", 2: "#9333ea", 3: "#ea580c", 4: "#0d9488" };
  const controlColour = { 1: "#e11d48", 2: "#ea580c", 3: "#facc15", 4: "#111827", 5: "#0d9488" };
  for (const [name, [[cx, cz], r]] of Object.entries(views)) {
    const px = 1400 / (2 * r), X = x => ((x - cx + r) * px).toFixed(1), Z = z => ((z - cz + r) * px).toFixed(1);
    const near = pts => pts.some(([x, z]) => Math.abs(x - cx) < r + 60 && Math.abs(z - cz) < r + 60);
    const path = (pts, attrs) => `<polyline points="${pts.map(([x, z]) => X(x) + "," + Z(z)).join(" ")}" fill="none" ${attrs}/>`;
    const out = [];
    for (const road of region.roads) if (near(road.points) && /residential|living_street|service|tertiary|secondary|primary|trunk|motorway|unclassified/.test(road.kind) && road.width >= 2.9)
      out.push(path(road.points, `stroke="#d4d4d8" stroke-width="${(road.width * px).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"`));
    // The baked deck's divider dashes: white between lanes one way, yellow between the two directions.
    for (const [ax, az, bx, bz, cx_, cz_, yellow] of live.viewPaint[name])
      out.push(`<polygon points="${X(ax)},${Z(az)} ${X(bx)},${Z(bz)} ${X(cx_)},${Z(cz_)}" fill="${yellow ? "#eab308" : "#ffffff"}" stroke="${yellow ? "#eab308" : "#ffffff"}" stroke-width=".6"/>`);
    for (let l = 0; l < nLanes; l++) {
      const pts = lanePts(l); if (!near(pts)) continue;
      out.push(path(pts, `stroke="${laneColour(links.lanes[lanes.link[l]])}" stroke-width="1.6" marker-end="url(#a)"`));
    }
    for (let c = 0; c < nConn; c++) {
      const pts = bezier(c, Math.max(9, Math.ceil(C.length[c]))); if (!near(pts)) continue;
      const colour = C.inter[c] < 0 ? "#a3a3a3" : kindColour[I.kind[C.inter[c]]];
      out.push(path(pts, `stroke="${colour}" stroke-width="1" opacity=".8"`));
    }
    // Stop lines at the ends of approach lanes, coloured by the approach's control.
    for (let a = 0; a < A.link.length; a++) {
      const link = A.link[a];
      for (let l = links.firstLane[link]; l < links.firstLane[link] + links.lanes[link]; l++) {
        const pts = lanePts(l), [x, z] = pts.at(-1), [x0, z0] = pts.at(-2); if (!near([[x, z]])) continue;
        const dx = x - x0, dz = z - z0, len = Math.hypot(dx, dz) || 1, w = 1.4;
        out.push(`<line x1="${X(x + dz / len * w)}" y1="${Z(z - dx / len * w)}" x2="${X(x - dz / len * w)}" y2="${Z(z + dx / len * w)}" stroke="${controlColour[A.control[a]] ?? "#000"}" stroke-width="3"/>`);
      }
    }
    for (let i = 0; i < G.kind.length; i++) {
      const x = G.xz[i * 2], z = G.xz[i * 2 + 1]; if (!near([[x, z]])) continue;
      out.push(`<circle cx="${X(x)}" cy="${Z(z)}" r="4" fill="${["#e11d48", "#ea580c", "#facc15"][G.kind[i]]}" stroke="${G.as[i] === header.signalAs.midblock ? "#000" : "#fff"}" stroke-width="1.5"/>`);
    }
    for (const i of live.bad) {
      const x = flat[i * 2], z = flat[i * 2 + 1]; if (!near([[x, z]])) continue;
      out.push(`<circle cx="${X(x)}" cy="${Z(z)}" r="${Math.max(2, .56 * px).toFixed(1)}" fill="none" stroke="#ff0000" stroke-width="1"/>`);
    }
    const legend = `<g font-family="sans-serif" font-size="14"><rect x="8" y="8" width="430" height="92" fill="#fff" opacity=".85"/>
      <text x="16" y="28">${name}: lanes per direction 1 blue, 2 green, 3 amber, 4+ red</text>
      <text x="16" y="48">connectors: signal crimson, stop/give-way orange, roundabout purple,</text>
      <text x="16" y="68">class priority slate, priority from the right teal, joins grey</text>
      <text x="16" y="88">stop lines by approach control; dots: signals (black ring mid-block); red rings off-road</text></g>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1400" style="background:#f8fafc">
      <defs><marker id="a" viewBox="0 0 6 6" refX="6" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0L6,3L0,6z" fill="#334155"/></marker></defs>
      ${out.join("\n")}${legend}</svg>`;
    await page.setViewportSize({ width: 1400, height: 1400 });
    await page.setContent(svg);
    await page.screenshot({ path: join(images, `lanes-${name}.png`) });
    writeFileSync(join(images, `lanes-${name}.svg`), svg);
    console.log("image", join(images, `lanes-${name}.png`));
  }
}
await browser.close();

if (failures.length) { console.log("FAIL\n  " + failures.join("\n  ")); process.exit(1); }
console.log("PASS");
