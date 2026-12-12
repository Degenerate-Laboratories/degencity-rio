// One measured definition of a code-modelled car, shared by the race view (CarView, three/webgpu) and the city
// traffic/QA-spawn renderer (traffic-model, three) exactly as the model-procedural-3d-cars skill asks: the player
// vehicle and traffic draw from the same chassis. This module imports no 3D framework — it returns raw position /
// normal / index arrays so each renderer wraps them in its own BufferGeometry. Convention matches tools/cars: metres,
// nose at -Z, wheels on y = 0, origin midway between the axles.

/** Models built from this table rather than loaded from a GLB. The Jaguar is the template (every optional part on);
 *  the others simplify it. The car shop offers these and toggles each model's available parts. */
export const proceduralModels = new Set<string>(["jaguar", "copa", "rua", "ninho", "garra", "cavalaque", "perua", "barca", "imperial", "sombra"]);
/** Of the procedural models, the ones that are motorbikes (a different builder: two baked wheels, a frame, no cabin). */
export const bikeModels = new Set<string>(["cavalaque", "sombra"]);

type BodyRow = [station: number, halfWidth: number, deck: number, shoulder: number, rocker: number];
/**
 * Optional exterior parts, each drawn ONLY when its flag is on. The template (JAGUAR) turns every flag on — the most
 * accessorised car we can build — and a new model simplifies by leaving flags off: an omitted flag means "don't draw
 * it" (no rear door, no antenna). The structural shell, glass, four wheels, head/tail lamps, bumpers and plates are
 * not flags: every car has them.
 */
export interface PartFlags {
  shutLines?: boolean;    // hood, trunk and door panel seams
  doorHandles?: boolean;
  wipers?: boolean;
  frontGrille?: boolean;
  lowerGrille?: boolean;  // front splitter intake
  mirrors?: boolean;      // door mirrors
  exhaust?: boolean;      // tailpipe tips
  roofPanel?: boolean;    // painted roof over the glass canopy
  sideSkirts?: boolean;   // rocker panels
  rearDiffuser?: boolean;
  rearSpoiler?: boolean;
  sharkFin?: boolean;     // roof antenna
  roofRack?: boolean;     // roof basket with a cargo box (the Imperial's)
}
export interface CarDesign {
  length: number;
  width: number;
  /** [z, tyreRadius, tyreWidth, halfTrack] per axle, metres. Only z and radius shape the arches. */
  axles: [number, number, number, number][];
  body: BodyRow[];
  arch: number;
  cabin: { back: number; front: number; rearTop: number; frontTop: number; roof: number; half: number; belt: number };
  parts: PartFlags;
}

// The Jaguar: a grand tourer in the Onça's class but a lower, longer-nosed fastback — the paint comes last.
export const JAGUAR: CarDesign = {
  length: 4.64,
  width: 1.95,
  axles: [[-1.38, 0.345, 0.235, 0.82], [1.38, 0.345, 0.235, 0.82]],
  arch: 0.05,
  body: [
    [-1.00, 0.78, 0.80, 0.73, 0.30],
    [-0.93, 0.89, 0.86, 0.80, 0.26],
    [-0.80, 0.955, 0.895, 0.835, 0.235],
    [-0.55, 0.975, 0.90, 0.835, 0.23],
    [-0.30, 0.965, 0.885, 0.815, 0.225],
    [0.10, 0.95, 0.865, 0.795, 0.225],
    [0.40, 0.965, 0.835, 0.785, 0.23],
    [0.58, 0.96, 0.80, 0.765, 0.235],
    [0.78, 0.915, 0.715, 0.645, 0.235],
    [0.93, 0.82, 0.63, 0.555, 0.255],
    [1.00, 0.74, 0.565, 0.50, 0.30],
  ],
  cabin: { back: -1.0, front: 0.45, rearTop: -0.55, frontTop: -0.05, roof: 1.205, half: 0.60, belt: 0.86 },
  // The template: every optional part on. Other cars copy this and switch parts off to simplify.
  parts: {
    shutLines: true, doorHandles: true, wipers: true, frontGrille: true, lowerGrille: true,
    mirrors: true, exhaust: true, roofPanel: true, sideSkirts: true, rearDiffuser: true, rearSpoiler: true, sharkFin: true,
  },
};

/**
 * A simplified model from the template: the same fastback profile scaled to a new length/width, with its own set of
 * parts turned on. Only widths (halfWidth, track, cabin half, lamp mounts via width) and axle positions scale; the
 * profile heights stay, so the loft never inverts. A new model is this plus a reduced `parts` set.
 */
function variant(base: CarDesign, over: { length?: number; width?: number; parts: PartFlags }): CarDesign {
  const ls = (over.length ?? base.length) / base.length, ws = (over.width ?? base.width) / base.width;
  return {
    length: over.length ?? base.length,
    width: over.width ?? base.width,
    arch: base.arch,
    axles: base.axles.map(([z, r, w, t]) => [z * ls, r, w, t * ws]) as CarDesign["axles"],
    body: base.body.map(([st, hw, dk, sh, rk]) => [st, hw * ws, dk, sh, rk]) as BodyRow[],
    cabin: { ...base.cabin, half: base.cabin.half * ws },
    parts: over.parts,
  };
}

// Coupe: a shorter, sporty two-door — aero kit minus the full splitter/skirts.
export const COPA: CarDesign = variant(JAGUAR, {
  length: 4.40, width: 1.90,
  parts: { shutLines: true, doorHandles: true, frontGrille: true, lowerGrille: true, mirrors: true, exhaust: true, roofPanel: true, rearSpoiler: true, sharkFin: true },
});
// Street: a compact everyday car — the plain loadout, no aero.
export const RUA: CarDesign = variant(JAGUAR, {
  length: 4.15, width: 1.78,
  parts: { shutLines: true, doorHandles: true, wipers: true, frontGrille: true, mirrors: true, roofPanel: true },
});
// Ninho: a tiny, upright 1990s econobox (measured: 3.69 m long, 1.55 m wide, 13" wheels). Bespoke builder cars/ninho.ts.
export const NINHO: CarDesign = {
  ...variant(JAGUAR, { length: 3.69, width: 1.55, parts: { shutLines: true, doorHandles: true, frontGrille: true, mirrors: true, roofPanel: true } }),
  axles: [[-1.18, 0.28, 0.17, 0.65], [1.18, 0.28, 0.17, 0.65]],
};
// Muscle: a wider, longer bruiser — full ground-effects kit, no wipers/fin by default.
export const GARRA: CarDesign = variant(JAGUAR, {
  length: 4.78, width: 2.00,
  parts: { shutLines: true, doorHandles: true, frontGrille: true, lowerGrille: true, exhaust: true, mirrors: true, roofPanel: true, sideSkirts: true, rearDiffuser: true, rearSpoiler: true },
});

// Barca: a three-box sedan — a distinct body table (not a scaled fastback), so the beltline stays flat and the trunk
// deck holds its height at the tail (a notchback) instead of tapering away. Upright greenhouse over a long cabin.
export const BARCA: CarDesign = {
  length: 4.72, width: 1.86,
  axles: [[-1.41, 0.33, 0.225, 0.80], [1.41, 0.33, 0.225, 0.80]],
  arch: 0.05,
  body: [
    [-1.00, 0.80, 0.82, 0.74, 0.30],
    [-0.90, 0.90, 0.875, 0.80, 0.27],
    [-0.78, 0.95, 0.915, 0.84, 0.25],
    [-0.52, 0.965, 0.925, 0.845, 0.24],
    [-0.26, 0.965, 0.925, 0.84, 0.235],
    [0.08, 0.965, 0.92, 0.835, 0.235],
    [0.38, 0.96, 0.91, 0.83, 0.235],
    [0.60, 0.945, 0.90, 0.82, 0.24],
    [0.80, 0.90, 0.88, 0.79, 0.25],
    [0.92, 0.84, 0.86, 0.74, 0.27],
    [1.00, 0.77, 0.83, 0.70, 0.30],
  ],
  // A wide, flat, fairly long roof (half near the belt width) so the greenhouse reads as an upright three-box cabin,
  // not a peaked sports roof. belt sits high; the roof plateau runs most of the cabin.
  cabin: { back: -0.80, front: 0.54, rearTop: -0.46, frontTop: 0.06, roof: 1.40, half: 0.78, belt: 0.89 },
  parts: { shutLines: true, doorHandles: true, wipers: true, frontGrille: true, mirrors: true, roofPanel: true, exhaust: true },
};
// Perua: a tall boxy van/MPV — a short hood, a high flat body deck and a long upright greenhouse carried well back.
// Its own table: deck sits far higher than any car and barely tapers, so the silhouette reads as a one-box van.
export const PERUA: CarDesign = {
  length: 4.92, width: 1.93,
  axles: [[-1.48, 0.34, 0.24, 0.82], [1.48, 0.34, 0.24, 0.82]],
  arch: 0.05,
  body: [
    [-1.00, 0.84, 0.86, 0.80, 0.30],
    [-0.88, 0.94, 0.90, 0.85, 0.27],
    [-0.74, 0.98, 0.92, 0.87, 0.25],
    [-0.45, 0.99, 0.93, 0.88, 0.24],
    [-0.15, 0.99, 0.93, 0.88, 0.235],
    [0.20, 0.99, 0.93, 0.88, 0.235],
    [0.50, 0.985, 0.925, 0.875, 0.24],
    [0.70, 0.975, 0.92, 0.865, 0.25],
    [0.86, 0.95, 0.905, 0.84, 0.26],
    [0.95, 0.90, 0.885, 0.80, 0.28],
    [1.00, 0.85, 0.86, 0.76, 0.30],
  ],
  // A true one-box greenhouse: belt low, roof high and WIDE (half ≈ belt width → near-vertical sides, flat wide roof),
  // the flat plateau carried right out to the tail (short rear window) with only a short raked windshield up front.
  // Roof panel and glass run almost the whole length — that tall boxy, nearly full-length glasshouse reads as a van.
  cabin: { back: -2.05, front: 1.40, rearTop: -1.95, frontTop: 0.70, roof: 1.68, half: 0.90, belt: 0.88 },
  parts: { shutLines: true, doorHandles: true, wipers: true, frontGrille: true, mirrors: true, roofPanel: true },
};

// Imperial: the retro-JDM shooting brake. Its dedicated builder (cars/imperial.ts) draws the race/Zoo model; this measured
// table (length, width, axles, tyre) is the shared chassis the traffic renderer falls back to.
export const IMPERIAL: CarDesign = {
  ...variant(JAGUAR, { length: 4.45, width: 1.82, parts: { shutLines: true, doorHandles: true, frontGrille: true, lowerGrille: true, mirrors: true, exhaust: true, roofPanel: true } }),
  axles: [[-1.31, 0.34, 0.235, 0.78], [1.31, 0.34, 0.235, 0.78]],
};

const designs: Record<string, CarDesign> = { imperial: IMPERIAL, jaguar: JAGUAR, copa: COPA, rua: RUA, ninho: NINHO, garra: GARRA, barca: BARCA, perua: PERUA };
export const designOf = (model: string): CarDesign | undefined => designs[model];

/** Where the recessed lamps sit, metres, nose at −Z. A procedural car carries its own, like the GLB cars do. */
export function lampMounts(d: CarDesign) {
  // The nose and tail are flat end-cap faces at ±(length/2 − 0.02); the lens sits flush on the face, proud enough to read.
  const halfL = d.length / 2, hw = d.width / 2;
  return {
    head: [-1, 1].map(s => ({ x: s * hw * 0.58, y: 0.48, z: -halfL + 0.03 })),
    tail: [-1, 1].map(s => ({ x: s * hw * 0.56, y: 0.60, z: halfL - 0.03 })),
  };
}

/**
 * The trim that makes it read as a built car: a painted roof panel over the glass canopy (so it is windows + roof,
 * not a bubble), door mirrors, and exhaust tips. Positions in metres, nose at −Z. The cabin's skill-space +Z stations
 * are negated here so rearTop/frontTop land behind/ahead correctly.
 */
export function detailMounts(d: CarDesign) {
  const halfL = d.length / 2, hw = d.width / 2, c = d.cabin, p = d.parts;
  const roofBack = -c.rearTop, roofFront = -c.frontTop; // skill +Z → nose-at-−Z metres
  return {
    mirror: p.mirrors ? [-1, 1].map(s => ({ x: s * (hw - 0.02), y: c.belt + 0.07, z: -c.front + 0.06, side: s })) : [],
    exhaust: p.exhaust ? [-1, 1].map(s => ({ x: s * hw * 0.42, y: 0.24, z: halfL - 0.03 })) : [],
    roof: p.roofPanel ? { w: c.half * 1.68, d: roofBack - roofFront + 0.06, y: c.roof - 0.02, z: (roofBack + roofFront) / 2 } : undefined,
  };
}

/** One box part: [width, height, depth, x, y, z] metres, nose at −Z. */
export type PartBox = [number, number, number, number, number, number];
/**
 * The exterior parts list, keyed off the design so every car inherits the same catalogue and only its CarDesign
 * numbers tweak them: hood/trunk/door shut lines, grille, bumpers, plates, door handles and wipers. The Jaguar is the
 * template; a new car is a new CarDesign and gets these for free. Grouped by material: panel gaps + trim, bright
 * chrome, light-coloured plates.
 */
export function bodyParts(d: CarDesign): { dark: PartBox[]; chrome: PartBox[]; plate: PartBox[]; body: PartBox[] } {
  const halfL = d.length / 2, hw = d.width / 2, c = d.cabin, belt = c.belt, p = d.parts;
  const winZ = -c.front, backZ = -c.back;           // windshield base (toward nose), backlight base (toward tail)
  const doorF = winZ + 0.1, doorR = backZ - 0.25;   // door front/rear edges, between the wheel arches
  const dark: PartBox[] = [], chrome: PartBox[] = [], plate: PartBox[] = [], body: PartBox[] = [];
  // Panel seams: hood shut line + creases to the nose, trunk shut line, and a door seam each side (drawn as one set).
  if (p.shutLines) {
    dark.push([hw * 1.46, 0.02, 0.025, 0, belt - 0.02, winZ]);
    // Hood creases: short segments that ride the deck curve down toward the nose, not one straight bar that lifts off
    // the sloping hood (section() is sampled in station space, which is the negative of the nose-at-−Z geometry z).
    const section = sectionsOf(d), segs = 5, z0 = winZ - 0.2, z1 = -halfL + 0.5, step = (z1 - z0) / segs;
    for (const s of [-1, 1]) for (let i = 0; i < segs; i++) {
      const z = z0 + step * (i + 0.5), sec = section(-z);
      dark.push([0.02, 0.025, Math.abs(step) + 0.01, s * sec.halfWidth * 0.52, sec.deck - 0.02, z]);
    }
    dark.push([hw * 1.46, 0.02, 0.025, 0, belt - 0.02, backZ]);
    for (const s of [-1, 1]) for (const z of [doorF, doorR]) dark.push([0.025, belt - 0.26, 0.02, s * hw, (belt + 0.26) / 2, z]);
  }
  // Door handles (chrome), mid-door at the belt line.
  if (p.doorHandles) for (const s of [-1, 1]) chrome.push([0.15, 0.035, 0.05, s * hw, belt - 0.07, (doorF + doorR) / 2]);
  // Bumpers (front + rear, lower) — structural, always on.
  dark.push([hw * 1.7, 0.14, 0.12, 0, 0.3, -halfL + 0.05]);
  dark.push([hw * 1.7, 0.14, 0.12, 0, 0.3, halfL - 0.05]);
  // Front grille across the nose and a lower intake under it.
  if (p.frontGrille) dark.push([hw * 0.9, 0.14, 0.05, 0, 0.44, -halfL + 0.02]);
  if (p.lowerGrille) dark.push([hw * 1.3, 0.08, 0.04, 0, 0.26, -halfL + 0.03]);
  // Number plates (light), front and rear — structural, always on.
  plate.push([0.3, 0.1, 0.02, 0, 0.37, -halfL - 0.01]);
  plate.push([0.3, 0.1, 0.02, 0, 0.46, halfL + 0.01]);
  // Windscreen wipers, two thin blades at the base of the windshield.
  if (p.wipers) for (const s of [-1, 1]) dark.push([0.28, 0.02, 0.02, s * hw * 0.26, belt + 0.05, winZ - 0.05]);
  // Side skirts: a slim rocker panel each side between the wheels.
  if (p.sideSkirts) for (const s of [-1, 1]) dark.push([0.05, 0.1, doorR - doorF, s * hw * 0.99, 0.25, (doorF + doorR) / 2]);
  // Rear diffuser: a dark block under the tail with three vertical fins.
  if (p.rearDiffuser) {
    dark.push([hw * 1.3, 0.12, 0.26, 0, 0.2, halfL - 0.14]);
    for (const x of [-0.5, 0, 0.5]) dark.push([0.03, 0.12, 0.28, x * hw, 0.2, halfL - 0.13]);
  }
  // Rear spoiler: a painted lip on the rear deck (body colour, so it takes the driver's paint).
  if (p.rearSpoiler) body.push([hw * 1.3, 0.04, 0.18, 0, belt, backZ + 0.12]);
  // Shark-fin antenna on the rear of the roof.
  if (p.sharkFin) dark.push([0.03, 0.1, 0.16, 0, c.roof + 0.05, 0.48]);
  return { dark, chrome, plate, body };
}

/** Traffic dimensions (length, width, tyre radius, wheelbase, track, roof height, knock-loose mass) for a design. */
export function trafficBody(d: CarDesign) {
  return { length: d.length, width: d.width, radius: d.axles[0][1], axles: Math.abs(d.axles[1][0] - d.axles[0][0]), track: d.axles[0][3] * 2, height: d.cabin.roof + 0.03, mass: 460 };
}

/** Shape-preserving cubic through the station rows (ported from the skill's body-sections.mjs). */
function stationCurve(rows: BodyRow[], column: number): (z: number) => number {
  const slopes = rows.slice(1).map((row, i) => (row[column] - rows[i][column]) / (row[0] - rows[i][0]));
  const tangents = rows.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === slopes.length) return slopes[i - 1];
    const a = slopes[i - 1], b = slopes[i];
    return a * b <= 0 ? 0 : 2 / (1 / a + 1 / b);
  });
  return (z: number) => {
    if (z <= rows[0][0]) return rows[0][column];
    if (z >= rows[rows.length - 1][0]) return rows[rows.length - 1][column];
    const right = rows.findIndex(row => row[0] > z), left = right - 1;
    const span = rows[right][0] - rows[left][0], t = (z - rows[left][0]) / span, s = 1 - t;
    return s * s * (1 + 2 * t) * rows[left][column] + t * t * (3 - 2 * t) * rows[right][column]
      + span * (s * s * t * tangents[left] - s * t * t * tangents[right]);
  };
}

interface Section { halfWidth: number; deck: number; shoulder: number; rocker: number; wheelOpening: number }
function sectionsOf(design: CarDesign): (zMetres: number) => Section {
  const [width, deck, shoulder, rocker] = [1, 2, 3, 4].map(i => stationCurve(design.body, i));
  return (z: number) => {
    const t = 2 * z / design.length;
    let cut = rocker(t);
    for (const [axleZ, radius] of design.axles) {
      const r = radius + design.arch, dz = z - axleZ;
      if (Math.abs(dz) < r) cut = Math.max(cut, 0.979 * radius + Math.sqrt(r * r - dz * dz));
    }
    return { halfWidth: width(t), deck: deck(t), shoulder: shoulder(t), rocker: rocker(t), wheelOpening: cut };
  };
}

export interface MeshData { positions: Float32Array; normals: Float32Array; index: Uint32Array }
type Ring = { z: number; half: [number, number][] };

function computeNormals(pos: Float32Array, index: Uint32Array): Float32Array {
  const normals = new Float32Array(pos.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ex1 = pos[b] - pos[a], ey1 = pos[b + 1] - pos[a + 1], ez1 = pos[b + 2] - pos[a + 2];
    const ex2 = pos[c] - pos[a], ey2 = pos[c + 1] - pos[a + 1], ez2 = pos[c + 2] - pos[a + 2];
    const nx = ey1 * ez2 - ez1 * ey2, ny = ez1 * ex2 - ex1 * ez2, nz = ex1 * ey2 - ey1 * ex2; // area-weighted
    for (const v of [a, b, c]) { normals[v] += nx; normals[v + 1] += ny; normals[v + 2] += nz; }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l;
  }
  return normals;
}

/**
 * Loft a tube through rings. Each ring is a right-half outline from bottom-centre to top-centre; it is mirrored to a
 * full perimeter and joined to the next ring by quads. Z is negated so the nose (built at +Z, skill convention) ends
 * at −Z. If the highest vertex ends up facing down the whole loft is inside-out, so every triangle is reversed.
 */
function loft(rings: Ring[], cap = false): MeshData {
  const n = rings[0].half.length, ringLen = 2 * n - 2;
  const posList: number[] = [];
  for (const ring of rings) {
    for (let i = 0; i < n; i++) posList.push(ring.half[i][0], ring.half[i][1], -ring.z);
    for (let i = n - 2; i >= 1; i--) posList.push(-ring.half[i][0], ring.half[i][1], -ring.z);
  }
  const index: number[] = [];
  for (let r = 0; r < rings.length - 1; r++) {
    const a0 = r * ringLen, b0 = (r + 1) * ringLen;
    for (let v = 0; v < ringLen; v++) {
      const vn = (v + 1) % ringLen;
      index.push(a0 + v, a0 + vn, b0 + vn, a0 + v, b0 + vn, b0 + v);
    }
  }
  // Flat end-caps: a centroid fan over the first and last ring, so the nose and tail close cleanly with no centre seam.
  const caps: { tri0: number; tri1: number; outZ: number }[] = [];
  if (cap) for (const r of [0, rings.length - 1]) {
    const base = r * ringLen;
    let cx = 0, cy = 0, cz = 0;
    for (let v = 0; v < ringLen; v++) { cx += posList[(base + v) * 3]; cy += posList[(base + v) * 3 + 1]; cz += posList[(base + v) * 3 + 2]; }
    const ci = posList.length / 3; posList.push(cx / ringLen, cy / ringLen, cz / ringLen);
    const tri0 = index.length;
    for (let v = 0; v < ringLen; v++) index.push(ci, base + v, base + ((v + 1) % ringLen));
    caps.push({ tri0, tri1: index.length, outZ: cz / ringLen });
  }
  const positions = new Float32Array(posList);
  let idx = new Uint32Array(index);
  const flip = (s: number, e: number) => { for (let t = s; t < e; t += 3) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; } };
  let normals = computeNormals(positions, idx);
  let top = 0;
  for (let i = 1; i < positions.length / 3; i++) if (positions[i * 3 + 1] > positions[top * 3 + 1]) top = i;
  if (normals[top * 3 + 1] < 0) flip(0, idx.length);
  // Each cap must face outward along the car's long axis; reverse it on its own if the fan came out inward.
  for (const c of caps) {
    const a = idx[c.tri0] * 3, b = idx[c.tri0 + 1] * 3, d = idx[c.tri0 + 2] * 3;
    const nz = (positions[b] - positions[a]) * (positions[d + 1] - positions[a + 1]) - (positions[b + 1] - positions[a + 1]) * (positions[d] - positions[a]);
    if (Math.sign(nz) !== Math.sign(c.outZ)) flip(c.tri0, c.tri1);
  }
  normals = computeNormals(positions, idx);
  return { positions, normals, index: idx };
}

/** The outer sheet metal, nose to tail, with the wheel arches cut into its lower edge. */
export function bodyMesh(design: CarDesign): MeshData {
  const section = sectionsOf(design), half = design.length / 2, floor = 0.14, rings: Ring[] = [], steps = 30;
  // The nose and tail pull in slightly so the flat end-caps are small faces, not the full cross-section.
  for (let i = 0; i <= steps; i++) {
    const z = -half + 0.02 + (2 * half - 0.04) * i / steps, s = section(z);
    const lift = Math.max(s.rocker, s.wheelOpening), hw = s.halfWidth;
    rings.push({ z, half: [[0, floor + 0.04], [hw * 0.72, floor], [hw * 0.99, lift], [hw, s.shoulder], [hw * 0.74, s.deck], [0, s.deck]] });
  }
  return loft(rings, true);
}

/** The glass house over the cabin: windshield, side glass and backlight as one canopy seated on the belt line. */
export function glassMesh(design: CarDesign): MeshData {
  const c = design.cabin, section = sectionsOf(design), rings: Ring[] = [], steps = 16;
  const smooth = (x: number) => x * x * (3 - 2 * x);
  for (let i = 0; i <= steps; i++) {
    const z = c.back + (c.front - c.back) * i / steps;
    let roofY = c.roof;
    if (z < c.rearTop) roofY = c.belt + (c.roof - c.belt) * smooth((z - c.back) / (c.rearTop - c.back));
    else if (z > c.frontTop) roofY = c.belt + (c.roof - c.belt) * smooth((c.front - z) / (c.front - c.frontTop));
    const rise = (roofY - c.belt) / (c.roof - c.belt);
    const hwBelt = section(z).halfWidth * 0.9, hwTop = 0.12 + (c.half - 0.12) * rise;
    rings.push({ z, half: [[0, c.belt], [hwBelt, c.belt], [hwTop, roofY], [0, roofY + 0.02]] });
  }
  return loft(rings);
}
