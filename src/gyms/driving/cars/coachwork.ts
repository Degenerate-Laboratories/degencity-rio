// Shared coachwork for the detailed procedural cars (Copa, Rua, Garra, Barca, Perua), the same method as the Guará:
// a lofted lower shell and a lofted glasshouse from smooth-stepped station tables, wheel wells pressed into the flanks
// with dark liners, glass laid between the pillars, then each car's own `detail` hook adds its lamps, grille, bumpers,
// exhaust and trim. Metres, +Y up, nose at -Z, origin midway between the axles, wheels on y = 0.
// The tail lens material is named "lamp-tail", so CarView lights it under braking; `setBrake` does the same for the Zoo.
import * as THREE from "three/webgpu";
import type { CarSpec } from "../../../drive/cars";
import type { CarKit } from "../carview";
import { buildWheel, type CarLook, type WheelStyle } from "../procedural-car";
import type { PartFlags } from "../car-geometry";
import { fitAddOns, partOn, type AddOnFit } from "./addons";

export interface CoachKit extends CarKit { setBrake(on: boolean): void }

export type Row = number[];
export type P2 = [number, number];

export interface CoachDef {
  /** Overall length / width, axle half-spacing, tyre radius, half track (all metres). */
  length: number; width: number; axleZ: number; tyreR: number; halfTrack: number;
  /** Glass base height, roof height. */
  belt: number; roof: number;
  /** Lower body stations [z, halfWidth, rocker, shoulder, deck]. */
  body: Row[];
  /** Glasshouse stations [z, halfWidthAtBelt, halfWidthAtRoof, roofHeight]. */
  cabin: Row[];
  /** Side window z-spans (each side), windshield [z0, z1, inset] on the crown, optional backlight on the crown. */
  windows: [number, number][];
  windshield: [number, number, number];
  backlight?: [number, number, number];
  /** Roof crown: [shoulder fraction of roof half-width, drop below the roof line]. Boxier roof = smaller drop. */
  crown?: [number, number];
  paint: number; wheel: WheelStyle;
  /** Pressed-in depth of the wheel wells. */
  wellDepth?: number;
  /** Add the car's own lamps, grille, bumpers, exhaust, trim. Stock pieces an accessory replaces check `k.on`. */
  detail(k: Kit): void;
  /** The garage's bolt-on parts this body takes, and their shape (addons.ts). */
  addOns?: AddOnFit;
}

export interface Kit {
  def: CoachDef; spec: CarSpec; look?: CarLook; L: number; g: THREE.Group;
  m: { paint: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; chrome: THREE.MeshStandardMaterial;
       plate: THREE.MeshStandardMaterial; headLens: THREE.MeshStandardMaterial; tail: THREE.MeshStandardMaterial; reverse: THREE.MeshStandardMaterial;
       metal: THREE.MeshStandardMaterial };
  add(geo: THREE.BufferGeometry, mat: THREE.Material, x?: number, y?: number, z?: number, rot?: [number, number, number]): THREE.Mesh;
  box(w: number, h: number, d: number): THREE.BufferGeometry;
  cylZ(r: number, len: number, seg?: number): THREE.BufferGeometry;
  tube(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry;
  roundedBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry;
  V(x: number, y: number, z: number): THREE.Vector3;
  /** Whether the look fits this accessory (always false at the factory). */
  on(flag: keyof PartFlags): boolean;
  /** Glass on a vertical end face (z), between heights y0..y1 and x from xa to xb. */
  endGlass(z: number, y0: number, y1: number, xa: number, xb: number): void;
  /** A round lamp: dark housing and a lens on the nose (sign -1) or tail (+1) face. */
  roundLamp(sign: number, x: number, y: number, r: number, lens: THREE.Material): void;
  /** Flat number plate with a dark frame on the nose (-1) or tail (+1) face. */
  plate(sign: number, y: number, w?: number): void;
  /** A door mirror on each side at z, y. */
  mirrors(z: number, y: number, reach: number, mat?: THREE.Material): void;
  /** One chrome exhaust tip with a dark bore at x, y out of the tail. */
  tip(x: number, y: number, r?: number, z?: number): void;
}

const ease = (t: number) => t * t * (3 - 2 * t);
export function sample(rows: Row[], z: number): number[] {
  if (z <= rows[0][0]) return rows[0].slice(1);
  const last = rows[rows.length - 1];
  if (z >= last[0]) return last.slice(1);
  let i = 0;
  while (rows[i + 1][0] < z) i++;
  const a = rows[i], b = rows[i + 1], t = ease((z - a[0]) / (b[0] - a[0]));
  return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
}

/** Loft closed rings (counter-clockwise seen from +Z) along z into an end-capped solid. `open(i, z)` leaves out the
 *  band from ring point i to i + 1 between two stations whose middle is z (a window opening); `capEnd: false` leaves the
 *  last station open for a cap the caller builds. */
export function loft(zs: number[], ringAt: (z: number) => P2[], opts: { open?: (i: number, z: number) => boolean; capEnd?: boolean } = {}): THREE.BufferGeometry {
  const rings = zs.map(ringAt), n = rings[0].length, pos: number[] = [], idx: number[] = [];
  rings.forEach((ring, k) => ring.forEach(([x, y]) => pos.push(x, y, zs[k])));
  for (let k = 0; k < zs.length - 1; k++) for (let i = 0; i < n; i++) {
    if (opts.open?.(i, (zs[k] + zs[k + 1]) / 2)) continue;
    const a = k * n + i, b = k * n + (i + 1) % n, c = (k + 1) * n + i, d = (k + 1) * n + (i + 1) % n;
    idx.push(a, b, c, b, d, c);
  }
  for (const [k, sign] of [[0, -1], [zs.length - 1, 1]] as const) {
    if (sign > 0 && opts.capEnd === false) continue;
    const cy = rings[k].reduce((s, p) => s + p[1], 0) / n, c = pos.length / 3;
    pos.push(0, cy, zs[k]);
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

export const range = (a: number, b: number, step: number) => {
  const out: number[] = [];
  for (let z = a; z < b - 1e-6; z += step) out.push(z);
  out.push(b);
  return out;
};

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

/** Which bands of a glasshouse ring (the doubled-belt ring both builders use: 0 belt, 1 side, 2 roof edge, 3 crown
 *  shoulder, 4 inner crown, 5 roof centre, then mirrored) are glass at z: the sides within a side window's span, the
 *  crown from shoulder to shoulder within the windshield's or backlight's. */
export function windowOpenings(side: [number, number][], crown: [number, number][]) {
  const within = (z: number, spans: [number, number][]) => spans.some(([a, b]) => z > a && z < b);
  return (i: number, z: number) => ((i === 1 || i === 8) && within(z, side)) || (i >= 3 && i <= 6 && within(z, crown));
}

/** Glass for a crown opening: shoulder to shoulder (± hr × shoulder), following the crown's drop toward the edges so it
 *  meets the roof on both sides. */
export function crownPane(cabinAt: (z: number) => number[], a: number, b: number, shoulder: number, drop: number) {
  return patch(10, 8, (u, v) => {
    const z = a + (b - a) * v, [, hr, ry] = cabinAt(z), f = (u * 2 - 1) * shoulder, k = Math.max(0, (Math.abs(f) - 0.55) / (shoulder - 0.55));
    return new THREE.Vector3(f * hr, ry - drop * k + 0.004, z);
  });
}

/** Glass for a side opening: the whole side band, belt to roof edge, 4 mm proud. */
export function sidePane(cabinAt: (z: number) => number[], belt: number, s: number, a: number, b: number) {
  return patch(4, 14, (u, v) => {
    const z = a + (b - a) * u, [hb, hr, ry] = cabinAt(z);
    return new THREE.Vector3(s * (hb + (hr - hb) * v + 0.004), belt + (ry - 0.05 - belt) * v, z);
  });
}

/** What shows through the glass: a dark lining inside the glasshouse, a floor, a dash with a steering wheel (driver on
 *  the left, -X) and seats sized to the headroom. `ws` is the windshield's [base z, top z]. */
export function cabinInterior(g: THREE.Group, shellGeo: THREE.BufferGeometry, cabinAt: (z: number) => number[], belt: number,
  z0: number, z1: number, ws: [number, number]) {
  const lining = new THREE.MeshStandardMaterial({ name: "trim", color: 0x18191d, roughness: 0.85, metalness: 0.05, side: THREE.BackSide });
  const seat = new THREE.MeshStandardMaterial({ name: "trim", color: 0x2b2d32, roughness: 0.8, metalness: 0.05 });
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.rotation.x = rx; g.add(mesh);
  };
  put(shellGeo, lining, 0, 0, 0);
  const mid = (z0 + z1) / 2, hb = cabinAt(mid)[0];
  put(new THREE.BoxGeometry(hb * 1.9, 0.02, z1 - z0 - 0.12), seat, 0, belt + 0.01, mid);
  const dashZ = ws[0] + (ws[1] - ws[0]) * 0.5, [hbD] = cabinAt(dashZ);
  put(new THREE.BoxGeometry(hbD * 1.85, 0.1, 0.3), new THREE.MeshStandardMaterial({ name: "trim", color: 0x18191d, roughness: 0.7, metalness: 0.1 }), 0, belt + 0.05, dashZ);
  // The rim's top just clears the dash top (belt + 0.1), as a real wheel does seen through the side glass.
  put(new THREE.TorusGeometry(0.15, 0.018, 8, 24), seat, -0.36, belt - 0.02, dashZ + 0.22, -0.45);
  // A real cushion sits below the belt line, inside the body, so only the upper seat back and the headrest show
  // through the glass: the backs rise from the belt-level floor, the cushions are not drawn.
  const seats = (z: number, xs: number[], w: number) => {
    const head = cabinAt(z + 0.2)[2] - belt, back = Math.min(0.34, head * 0.5);
    if (back < 0.14 || z + 0.3 > z1) return;
    for (const x of xs) {
      put(new THREE.BoxGeometry(w, back, 0.1), seat, x, belt + back / 2, z + 0.22, -0.1);
      put(new THREE.BoxGeometry(Math.min(w, 0.26), 0.13, 0.08), seat, x, belt + back + 0.09, z + 0.24, -0.1);   // headrest
    }
  };
  const front = ws[1] + 0.35;
  seats(front, [-0.36, 0.36], 0.46);
  seats(front + 0.85, [-0.35, 0.35], 0.7);   // the rear bench as two halves that meet, one headrest each
}

export function buildCoach(spec: CarSpec, look: CarLook | undefined, def: CoachDef): CoachKit {
  const g = new THREE.Group(), L = def.length / 2;
  const wellR = def.tyreR + 0.05, depth = def.wellDepth ?? 0.16, crown = def.crown ?? [0.9, 0.012];
  const mat = (o: ConstructorParameters<typeof THREE.MeshStandardMaterial>[0]) => new THREE.MeshStandardMaterial(o);
  const m = {
    paint: mat({ name: "paint_body", color: look?.paint ?? def.paint, roughness: 0.32, metalness: 0.65 }),
    glass: mat({ name: "glass_cabin", color: 0x0c0f16, roughness: 0.05, metalness: 0.9, side: THREE.DoubleSide }),
    dark: mat({ name: "trim", color: 0x0e0f12, roughness: 0.55, metalness: 0.35 }),
    chrome: mat({ name: "pipe", color: 0xcfd2d8, roughness: 0.2, metalness: 0.95 }),
    plate: mat({ name: "plate", color: 0xdfe3e8, roughness: 0.6, metalness: 0.1 }),
    headLens: mat({ name: "lamp-head", color: 0xfff1d6, emissive: 0xfff1d6, emissiveIntensity: 1.1, roughness: 0.25 }),
    tail: mat({ name: "lamp-tail", color: 0x3a0a06, emissive: look?.lamp ?? 0xff2a14, emissiveIntensity: 0.55, roughness: 0.3 }),
    reverse: mat({ name: "lamp-reverse", color: 0xf4f6ff, emissive: 0xf4f6ff, emissiveIntensity: 0, roughness: 0.3 }),
    metal: mat({ name: "rack", color: 0x15171b, roughness: 0.45, metalness: 0.6 }),
  };
  const add: Kit["add"] = (geo, mt, x = 0, y = 0, z = 0, rot) => {
    const mesh = new THREE.Mesh(geo, mt); mesh.position.set(x, y, z); if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]); g.add(mesh); return mesh;
  };
  const box: Kit["box"] = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cylZ: Kit["cylZ"] = (r, len, seg = 20) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);
  const V: Kit["V"] = (x, y, z) => new THREE.Vector3(x, y, z);

  // --- Lower shell: crowned deck, tumbled shoulder, flat flank, wheel wells pressed in.
  const bodyRing = (z: number): P2[] => {
    const [hw, yb, ys, yd] = sample(def.body, z);
    const half: P2[] = [[0, yb], [hw * 0.78, yb], [hw * 0.94, yb + 0.03]];
    for (let i = 0; i <= 5; i++) half.push([hw, yb + 0.08 + (ys - yb - 0.08) * i / 5]);
    half.push([hw * 0.95, ys + (yd - ys) * 0.5], [hw * 0.66, yd - 0.01], [0, yd]);
    return [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P2)];
  };
  const shell = loft(range(-L, L, 0.055), bodyRing);
  const p = shell.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(x) < 0.55) continue;
    for (const wz of [-def.axleZ, def.axleZ]) {
      const d = Math.hypot(z - wz, y - def.tyreR);
      if (d >= wellR + 0.05) continue;
      const k = ease(Math.min(1, (wellR + 0.05 - d) / 0.05));
      p.setX(i, x - Math.sign(x) * Math.min(depth * k, Math.abs(x) - 0.5));
    }
  }
  shell.computeVertexNormals();
  add(shell, m.paint);

  // --- Glasshouse
  const cabinRing = (z: number): P2[] => {
    const [hb, hr, ry] = sample(def.cabin, z);
    // The belt corner twice (bottom face, then side) so the smooth normals keep a hard edge there. Unlike the shell's
    // ring this one does not start on the centre line, so the left half mirrors every point but the roof centre.
    const half: P2[] = [[hb, def.belt], [hb, def.belt], [hr, ry - 0.05], [hr * crown[0], ry - crown[1]], [hr * 0.55, ry], [0, ry]];
    return [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y] as P2)];
  };
  const z0 = def.cabin[0][0], z1 = def.cabin[def.cabin.length - 1][0];
  // Glass on the tail face (a hatch or barn doors) that `detail` lays with endGlass: the cabin's tail cap gets a hole
  // for each, so the cabin is built after `detail`.
  const tailPanes: [number, number, number, number][] = [];

  // --- Wheel-well liners and sills
  const hwWheel = sample(def.body, def.axleZ)[0];
  for (const s of [-1, 1]) for (const wz of [-def.axleZ, def.axleZ]) {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(wellR, 28).rotateY(s * Math.PI / 2), m.dark);
    floor.position.set(s * (hwWheel - depth + 0.004), def.tyreR, wz); g.add(floor);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(wellR, wellR, depth + 0.02, 28, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), m.dark);
    arch.position.set(s * (hwWheel - depth / 2), def.tyreR, wz); g.add(arch);
  }
  const sillLen = (def.axleZ - wellR - 0.04) * 2, mid = sample(def.body, 0);
  for (const s of [-1, 1]) add(box(0.045, 0.1, sillLen), m.dark, s * (mid[0] - 0.01), mid[1] + 0.07, 0);

  const kit: Kit = {
    def, spec, look, L, g, m, add, box, cylZ, tube, roundedBox, V,
    on: flag => partOn(look, flag),
    endGlass(z, y0, y1, xa, xb) {
      if (Math.abs(z - z1) < 0.06) tailPanes.push([y0, y1, xa, xb]);
      const o = Math.sign(z) * 0.004;
      add(patch(4, 8, (u, v) => V(xa + (xb - xa) * u, y0 + (y1 - y0) * v, z + o)), m.glass);
    },
    roundLamp(sign, x, y, r, lens) {
      add(cylZ(r * 1.3, 0.05), m.dark, x, y, sign * (L - 0.015));
      add(cylZ(r, 0.04), lens, x, y, sign * (L + 0.004));
    },
    plate(sign, y, w = 0.52) {
      add(box(w + 0.04, 0.16, 0.012), m.dark, 0, y, sign * (L + 0.002));
      add(box(w, 0.12, 0.012), m.plate, 0, y, sign * (L + 0.008));
    },
    mirrors(z, y, reach, mt = m.paint) {
      for (const s of [-1, 1]) {
        add(box(0.1, 0.04, 0.06), m.dark, s * (reach - 0.04), y - 0.03, z);
        add(box(0.07, 0.1, 0.16), mt, s * (reach + 0.04), y, z);
      }
    },
    tip(x, y, r = 0.042, z = L) {
      add(cylZ(r, 0.2, 18), m.chrome, x, y, z);
      add(cylZ(r * 0.74, 0.1, 14), m.dark, x, y, z + 0.1);
    },
  };
  def.detail(kit);

  // --- Glasshouse: open where the glass is, glazed, lined inside and furnished so the windows read as glass.
  const cabinAt = (z: number) => sample(def.cabin, z);
  const crownSpans = [def.windshield, ...(def.backlight ? [def.backlight] : [])].map(([a, b]) => [a, b] as [number, number]);
  const cabinGeo = loft(range(z0, z1, 0.05), cabinRing, { open: windowOpenings(def.windows, crownSpans), capEnd: !tailPanes.length });
  add(cabinGeo, m.paint);
  if (tailPanes.length) {
    // The tail cap as a flat face with a hole per pane, each kept inside the cap's outline.
    const [hbT, hrT, ryT] = cabinAt(z1), xMax = Math.min(hbT, hrT) * 0.95;
    const cap = new THREE.Shape(cabinRing(z1).map(([x, y]) => new THREE.Vector2(x, y)));
    for (const [y0, y1, xa, xb] of tailPanes) {
      const ya = Math.max(y0, def.belt + 0.02), yb = Math.min(y1, ryT - 0.06), x0 = Math.max(xa, -xMax), x1 = Math.min(xb, xMax);
      if (yb > ya && x1 > x0) cap.holes.push(new THREE.Path([new THREE.Vector2(x0, ya), new THREE.Vector2(x0, yb), new THREE.Vector2(x1, yb), new THREE.Vector2(x1, ya)]));
    }
    add(new THREE.ShapeGeometry(cap), m.paint, 0, 0, z1);
  }
  for (const s of [-1, 1]) for (const [a, b] of def.windows) add(sidePane(cabinAt, def.belt, s, a, b), m.glass);
  for (const [a, b] of crownSpans) add(crownPane(cabinAt, a, b, crown[0], crown[1]), m.glass);
  cabinInterior(g, cabinGeo, cabinAt, def.belt, z0, z1, [def.windshield[0], def.windshield[1]]);
  if (def.addOns) fitAddOns({
    add, L, axleZ: def.axleZ, wellR, body: z => sample(def.body, z), cabin: z => sample(def.cabin, z), cabinZ: [z0, z1],
    paint: m.paint, dark: m.dark, chrome: m.chrome,
  }, look, def.addOns);

  const setBrake = (on: boolean) => { m.tail.emissiveIntensity = on ? 3.4 : 0.55; };
  g.userData.setBrake = setBrake;
  // Every model leaves the factory on the steel hubcap; `def.wheel` is the design's own suggestion, unused at the factory.
  const wheelStyle: WheelStyle = look?.wheel ?? "stock";
  return { chassis: g, wheel: buildWheel(spec, wheelStyle), setBrake };
}
