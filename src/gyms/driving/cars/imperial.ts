// The Imperial: a retro-JDM shooting-brake / fastback coupe, modelled in code from the gameplay reference (rear three-
// quarter views, day and night): long flat greenhouse with a raked hatch, silver paint, a roof cargo basket, a full-
// width LED light bar across the tail flanked by round tail/fog lamps, quad round exhaust tips, a front chin splitter
// and multi-spoke wheels. Metres, +Y up, nose at -Z (the project's car convention, see car-geometry.ts), origin midway
// between the axles, wheels on y = 0.
//
// Built from primitives in the style of buildProceduralBike. The painted shell and the glasshouse are lofted from
// station tables (smooth-stepped between stations, so no overshoot), the wheel wells are pressed into the flanks, and
// the glazing is laid on the glasshouse between its pillars. The tail lamps use the material name "lamp-tail", which
// CarView already drives from the brake input, so braking lights the bar in the race view with no extra wiring.
import * as THREE from "three/webgpu";
import { fitAddOns } from "./addons";
import type { CarSpec } from "../../../drive/cars";
import type { CarKit } from "../carview";
import { buildWheel, type CarLook } from "../procedural-car";

/** The Imperial kit: a normal CarKit plus a brake toggle for the Zoo / any viewer without the race-view driver. */
export interface ImperialKit extends CarKit { setBrake(on: boolean): void }

/** Measured chassis, metres. */
export const IMPERIAL = {
  length: 4.45, width: 1.82, height: 1.31,
  axleZ: 1.31, tyreR: 0.34, tyreW: 0.235, halfTrack: 0.78,
  roof: 1.31, belt: 0.88,
};

const WELL_R = IMPERIAL.tyreR + 0.05;   // wheel-well radius
const WELL_DEPTH = 0.16;             // how far the flank is pressed in

type Row = number[];
const ease = (t: number) => t * t * (3 - 2 * t);
/** Smooth-stepped interpolation of a station table (column 0 is z) at z. */
function sample(rows: Row[], z: number): number[] {
  if (z <= rows[0][0]) return rows[0].slice(1);
  const last = rows[rows.length - 1];
  if (z >= last[0]) return last.slice(1);
  let i = 0;
  while (rows[i + 1][0] < z) i++;
  const a = rows[i], b = rows[i + 1], t = ease((z - a[0]) / (b[0] - a[0]));
  return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
}

/** Lower body stations: [z, halfWidth, rocker, shoulder, deck]. */
const BODY: Row[] = [
  [-2.225, 0.66, 0.30, 0.58, 0.62],
  [-2.15, 0.80, 0.25, 0.66, 0.70],
  [-1.95, 0.88, 0.22, 0.74, 0.79],
  [-1.60, 0.92, 0.21, 0.80, 0.85],
  [-1.00, 0.93, 0.21, 0.81, 0.86],
  [-0.30, 0.91, 0.21, 0.80, 0.85],
  [0.50, 0.91, 0.21, 0.80, 0.85],
  [1.10, 0.925, 0.21, 0.81, 0.88],
  [1.60, 0.93, 0.22, 0.82, 0.915],
  [2.00, 0.89, 0.26, 0.80, 0.92],
  [2.225, 0.82, 0.34, 0.78, 0.88],
];
/** Glasshouse stations: [z, halfWidthAtBelt, halfWidthAtRoof, roofHeight]. */
const CABIN: Row[] = [
  [-0.85, 0.83, 0.80, 0.90],
  [-0.65, 0.83, 0.74, 1.08],
  [-0.40, 0.83, 0.70, 1.22],
  [-0.10, 0.83, 0.68, 1.295],
  [0.30, 0.84, 0.68, 1.31],
  [1.20, 0.85, 0.67, 1.31],
  [1.60, 0.85, 0.66, 1.28],
  [1.85, 0.84, 0.62, 1.10],
  [2.02, 0.82, 0.58, 0.93],
];

type P2 = [number, number];

/** Loft closed rings (x, y per point, listed counter-clockwise seen from +Z) along z into an end-capped solid. */
function loft(zs: number[], ringAt: (z: number) => P2[]): THREE.BufferGeometry {
  const rings = zs.map(ringAt), n = rings[0].length, pos: number[] = [], idx: number[] = [];
  rings.forEach((ring, k) => ring.forEach(([x, y]) => pos.push(x, y, zs[k])));
  for (let k = 0; k < zs.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const a = k * n + i, b = k * n + (i + 1) % n, c = (k + 1) * n + i, d = (k + 1) * n + (i + 1) % n;
      idx.push(a, b, c, b, d, c);
    }
  }
  for (const [k, sign] of [[0, -1], [zs.length - 1, 1]] as const) {
    const cx = 0, cy = rings[k].reduce((s, p) => s + p[1], 0) / n, c = pos.length / 3;
    pos.push(cx, cy, zs[k]);
    // Each cap gets its own vertices so its flat normal does not blend into the sides.
    const base = pos.length / 3;
    rings[k].forEach(([x, y]) => pos.push(x, y, zs[k]));
    for (let i = 0; i < n; i++) {
      const p = base + i, q = base + (i + 1) % n;
      sign > 0 ? idx.push(c, p, q) : idx.push(c, q, p);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const range = (a: number, b: number, step: number) => {
  const out: number[] = [];
  for (let z = a; z < b - 1e-6; z += step) out.push(z);
  out.push(b);
  return out;
};

/** The painted lower shell: crowned deck, tumbled shoulder, flat flank with wheel wells pressed in. */
function bodyShell(): THREE.BufferGeometry {
  const ring = (z: number): P2[] => {
    const [hw, yb, ys, yd] = sample(BODY, z);
    const half: P2[] = [[0, yb], [hw * 0.78, yb], [hw * 0.94, yb + 0.03]];
    for (let i = 0; i <= 5; i++) half.push([hw, yb + 0.08 + (ys - yb - 0.08) * i / 5]);
    half.push([hw * 0.95, ys + (yd - ys) * 0.5], [hw * 0.66, yd - 0.01], [0, yd]);
    // Right half bottom-to-top, then the left half back down (skipping the two centre points already used).
    const left = half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P2);
    return [...half, ...left];
  };
  const geo = loft(range(-IMPERIAL.length / 2, IMPERIAL.length / 2, 0.055), ring);
  // Press a wheel well into each flank: vertices inside the well circle slide toward the centre line.
  const p = geo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(x) < 0.6) continue;
    for (const wz of [-IMPERIAL.axleZ, IMPERIAL.axleZ]) {
      const d = Math.hypot(z - wz, y - IMPERIAL.tyreR);
      if (d >= WELL_R + 0.05) continue;
      const k = ease(Math.min(1, (WELL_R + 0.05 - d) / 0.05));
      const shift = Math.min(WELL_DEPTH * k, Math.abs(x) - 0.55);
      p.setX(i, x - Math.sign(x) * shift);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function cabinRing(z: number): P2[] {
  const [hb, hr, ry] = sample(CABIN, z), belt = IMPERIAL.belt;
  // The belt corner twice (bottom face, then side) so the smooth normals keep a hard edge there; the left half mirrors
  // every point but the roof centre (this ring does not start on the centre line, unlike the shell's).
  const half: P2[] = [[hb, belt], [hb, belt], [hr, ry - 0.05], [hr * 0.9, ry - 0.012], [hr * 0.55, ry], [0, ry]];
  const left = half.slice(0, -1).reverse().map(([x, y]) => [-x, y] as P2);
  return [...half, ...left];
}

/** A grid of points -> two-sided surface patch (glass). */
function patch(rows: number, cols: number, at: (u: number, v: number) => THREE.Vector3): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const v = at(c / cols, r / rows); pos.push(v.x, v.y, v.z); }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1;
    idx.push(a, b, d, b, e, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Side glass on the glasshouse flank between z0..z1, clear of the pillars; side is +1 (right) or -1. */
function sideGlass(side: number, z0: number, z1: number): THREE.BufferGeometry {
  return patch(4, 14, (u, v) => {
    const z = z0 + (z1 - z0) * u, [hb, hr, ry] = sample(CABIN, z);
    // Taper the glass ends so the frame follows the raked pillars.
    const t0 = 0.09, t1 = 0.9, t = t0 + (t1 - t0) * v;
    return new THREE.Vector3(side * (hb + (hr - hb) * t + 0.004), IMPERIAL.belt + (ry - 0.05 - IMPERIAL.belt) * t, z);
  });
}

/** Windshield / hatch glass laid on the glasshouse crown between z0..z1. */
function crownGlass(z0: number, z1: number, inset: number): THREE.BufferGeometry {
  return patch(10, 8, (u, v) => {
    const z = z0 + (z1 - z0) * v, [, hr, ry] = sample(CABIN, z);
    return new THREE.Vector3((u * 2 - 1) * hr * inset, ry + 0.004, z);
  });
}

/** A cylinder between two points. */
function tube(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry {
  const dir = b.clone().sub(a), len = dir.length();
  const geo = new THREE.CylinderGeometry(r, r, len, 8);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return geo.translate(mid.x, mid.y, mid.z);
}

function roundedBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const bevel = Math.min(0.02, h * 0.25);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  return geo.rotateX(-Math.PI / 2).translate(0, bevel, 0);
}

/** Build the Imperial: shell, glasshouse, glazing, roof basket, lamps, quad exhaust and one wheel. */
export function buildImperial(spec: CarSpec, look?: CarLook): ImperialKit {
  const g = new THREE.Group();
  const L = IMPERIAL.length / 2;
  const bodyPaint = look?.paint ?? 0xaab0b8;
  const darkTone = new THREE.Color(bodyPaint).multiplyScalar(0.3);   // a dark tone of the body colour instead of flat black
  const paint = new THREE.MeshStandardMaterial({ name: "paint_body", color: bodyPaint, roughness: 0.32, metalness: 0.65 });
  const glass = new THREE.MeshStandardMaterial({ name: "glass_cabin", color: 0x0c0f16, roughness: 0.05, metalness: 0.9, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ name: "trim", color: darkTone, roughness: 0.55, metalness: 0.35 });
  const rack = new THREE.MeshStandardMaterial({ name: "rack", color: darkTone.clone().multiplyScalar(1.2), roughness: 0.45, metalness: 0.6 });
  const chrome = new THREE.MeshStandardMaterial({ name: "pipe", color: 0xcfd2d8, roughness: 0.2, metalness: 0.95 });
  const plateMat = new THREE.MeshStandardMaterial({ name: "plate", color: 0xdfe3e8, roughness: 0.6, metalness: 0.1 });
  const headLens = new THREE.MeshStandardMaterial({ name: "lamp-head", color: 0xfff1d6, emissive: 0xfff1d6, emissiveIntensity: 1.1, roughness: 0.25 });
  // The tail signature: one lens material named "lamp-tail" for the bar and every round lamp. CarView raises its
  // emissiveIntensity under braking; setBrake below does the same (and shifts the hue) for a plain viewer.
  const tail = new THREE.MeshStandardMaterial({ name: "lamp-tail", color: 0x3a0a06, emissive: 0xff4a14, emissiveIntensity: 0.55, roughness: 0.3 });
  const reverse = new THREE.MeshStandardMaterial({ name: "lamp-reverse", color: 0xf4f6ff, emissive: 0xf4f6ff, emissiveIntensity: 0, roughness: 0.3 });

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rot?: [number, number, number]) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); g.add(m); return m;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const cylZ = (r: number, len: number, seg = 20) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);

  // --- Shell and glasshouse
  add(bodyShell(), paint);
  add(loft(range(-0.85, 2.02, 0.05), cabinRing), paint);
  for (const s of [-1, 1]) {
    add(sideGlass(s, -0.5, 0.6), glass);   // door window, ahead of the B pillar
    add(sideGlass(s, 0.74, 1.5), glass);   // quarter window, behind it
  }
  add(crownGlass(-0.8, -0.14, 0.82), glass);   // raked windshield
  add(crownGlass(1.66, 1.98, 0.8), glass);     // hatch window

  // Wheel-well liners: a dark disc on the pressed-in flank and a dark arch over the tyre.
  for (const s of [-1, 1]) for (const wz of [-IMPERIAL.axleZ, IMPERIAL.axleZ]) {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(WELL_R, 28).rotateY(s * Math.PI / 2), dark);
    floor.position.set(s * (0.91 - WELL_DEPTH + 0.004), IMPERIAL.tyreR, wz); g.add(floor);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(WELL_R, WELL_R, WELL_DEPTH + 0.02, 28, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), dark);
    arch.position.set(s * (0.91 - WELL_DEPTH / 2), IMPERIAL.tyreR, wz); g.add(arch);
  }

  // --- Body detail: sills, shut lines, handles, mirrors, hatch lip
  for (const s of [-1, 1]) {
    add(box(0.045, 0.1, 1.72), dark, s * 0.915, 0.285, 0);
    add(box(0.012, 0.5, 0.012), dark, s * 0.913, 0.56, -0.56);       // door front shut line
    add(box(0.012, 0.5, 0.012), dark, s * 0.913, 0.56, 0.55);        // door rear shut line
    add(box(0.02, 0.025, 0.14), dark, s * 0.92, 0.80, 0.4);          // handle
    add(box(0.1, 0.045, 0.06), dark, s * 0.9, 0.97, -0.62);          // mirror stalk
    add(box(0.07, 0.1, 0.16), paint, s * 0.97, 1.0, -0.6);           // mirror head
  }
  add(box(1.55, 0.03, 0.14), paint, 0, 0.93, 2.1, [-0.05, 0, 0]);    // duck-tail lip at the hatch foot
  add(box(1.0, 0.012, 0.012), dark, 0, 0.855, -0.86);                // hood rear shut line

  // --- Front: round headlamps with fog lamps, grille, chin splitter
  for (const s of [-1, 1]) {
    add(cylZ(0.105, 0.06), dark, s * 0.56, 0.54, -L + 0.02);
    add(cylZ(0.082, 0.03), headLens, s * 0.56, 0.54, -L - 0.005);
    add(cylZ(0.04, 0.05), dark, s * 0.3, 0.38, -L + 0.04);
    add(cylZ(0.028, 0.02), headLens, s * 0.3, 0.38, -L + 0.005);
  }
  add(box(0.5, 0.11, 0.04), dark, 0, 0.5, -L + 0.012);               // grille
  add(box(1.28, 0.1, 0.05), dark, 0, 0.27, -L + 0.03);               // lower intake

  // --- Rear: tail face, light bar, round lamp clusters, plate, bumper valance
  const tz = L + 0.006;
  add(box(1.56, 0.1, 0.02), dark, 0, 0.665, tz);                     // black surround behind the bar
  add(box(1.46, 0.045, 0.03), tail, 0, 0.665, tz + 0.012);
  for (const s of [-1, 1]) for (const dx of [0.545, 0.665]) {
    add(cylZ(0.062, 0.03), dark, s * dx, 0.75, tz + 0.004);          // housing
    add(cylZ(0.046, 0.034), tail, s * dx, 0.75, tz + 0.01);          // round lens
  }
  // A lower pair of round lamps per side (fog / reverse) sits just below the bar ends.
  for (const s of [-1, 1]) {
    add(cylZ(0.04, 0.03), dark, s * 0.7, 0.585, tz + 0.004);
    add(cylZ(0.028, 0.034), reverse, s * 0.7, 0.585, tz + 0.01);
    add(cylZ(0.04, 0.03), dark, s * 0.6, 0.585, tz + 0.004);
    add(cylZ(0.028, 0.034), tail, s * 0.6, 0.585, tz + 0.01);
  }
  add(box(0.52, 0.12, 0.012), plateMat, 0, 0.49, tz + 0.004);        // number plate
  add(box(0.56, 0.16, 0.01), dark, 0, 0.49, tz - 0.004);             // plate frame
  add(box(1.78, 0.16, 0.08), dark, 0, 0.33, L - 0.07);               // bumper valance
  // Quad exhaust: a chrome tip with a dark bore, two per side, poking out under the bumper.
  for (const s of [-1, 1]) for (const dx of [0.5, 0.65]) {
    add(cylZ(0.030, 0.12, 18), chrome, s * dx, 0.27, L - 0.03);     // smaller tips, pulled flush with the rear
    add(cylZ(0.020, 0.08, 14), dark, s * dx, 0.27, L + 0.0);
  }

  // --- Roof basket: perimeter rails, slats, feet and a low cargo box
  const rx = 0.5, z0 = 0.05, z1 = 1.35, ry = IMPERIAL.roof + 0.075;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const corners = [V(-rx, ry, z0), V(rx, ry, z0), V(rx, ry, z1), V(-rx, ry, z1)];
  corners.forEach((c, i) => add(tube(c, corners[(i + 1) % 4], 0.012), rack));
  for (const c of corners) add(tube(V(c.x, IMPERIAL.roof - 0.01, c.z), c, 0.012), rack);   // corner posts down to the roof
  for (const s of [-1, 1]) for (const z of [z0 + 0.3, 0.7, z1 - 0.3]) {
    add(box(0.06, 0.03, 0.08), rack, s * rx, IMPERIAL.roof - 0.005, z);                      // feet
    add(tube(V(s * rx, IMPERIAL.roof, z), V(s * rx, ry, z), 0.01), rack);
  }
  for (let i = 0; i < 6; i++) add(tube(V(-rx, ry - 0.04, z0 + (z1 - z0) * i / 5), V(rx, ry - 0.04, z0 + (z1 - z0) * i / 5), 0.008), rack); // slats
  add(roundedBox(0.8, 0.14, 0.98, 0.07), new THREE.MeshStandardMaterial({ name: "cargo", color: darkTone.clone().multiplyScalar(1.3), roughness: 0.7, metalness: 0.2 }), 0, ry - 0.03, 0.7);

  // The garage's bolt-on parts (addons.ts): a spoiler on the roof's trailing edge, skirts, a splitter, a diffuser
  // and a shark fin ahead of the roof basket.
  fitAddOns({
    add, L, axleZ: IMPERIAL.axleZ, wellR: WELL_R, body: z => sample(BODY, z), cabin: z => sample(CABIN, z), cabinZ: [-0.85, 2.02],
    paint, dark, chrome,
  }, look, { spoiler: "roof", spoilerZ: 1.62, skirts: "skirt", splitter: true, diffuser: true, fin: true, finZ: -0.02 });

  // The brake toggle: bar + lamps share `tail`. Running = dim warm red-orange; braking = bright full red.
  const setBrake = (on: boolean) => {
    tail.emissive.set(on ? 0xff1208 : 0xff4a14);
    tail.emissiveIntensity = on ? 3.4 : 0.55;
  };
  g.userData.setBrake = setBrake;
  return { chassis: g, wheel: buildWheel(spec, look?.wheel ?? "stock"), setBrake };
}
