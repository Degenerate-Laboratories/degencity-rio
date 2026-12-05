// Shared construction kit for the code-modelled motorbikes (cavalaque.ts, sombra.ts). Metres, +Y up, nose at -Z, wheels
// on y = 0, origin midway between the axles — the same convention as car-geometry.ts. Every material the shop must
// repaint is named "paint_body" (the CarKit contract: carview and traffic-model look for the `paint_` prefix); the
// lamp materials are plain so traffic bakes them into trim exactly as it did for the first bike.
import * as THREE from "three/webgpu";
import type { CarLook } from "../procedural-car";

// ---- Kit-wide feel / quality constants -------------------------------------------------------------------------
/** Radial segments of a lathed tyre (count). 48 matches the car tyres so the rubber reads round up close. */
const TYRE_SEGMENTS = 48;
/** Radial segments of round steel parts such as tubes and hubs (count); low because they are thin. */
const TUBE_SEGMENTS = 8;
/** Resting brightness of a lit lens (fraction of its emissive colour) so the unlit lamp reads deep red, not black. */
const LAMP_REST = 0.4;
/** Emissive strength of the tail lamp and of the headlight (unitless, three.js emissiveIntensity). */
const LAMP_GLOW = 0.6;
/** The headlight is always this warm white; only the tail lamp takes the shop's lamp colour. */
const HEAD_COLOR = 0xfff1d6;
/** Default tail-lamp colour when the shop passes none. */
const DEFAULT_LAMP = 0xff2410;
/** Fixed (non-paintable) colours shared by both bikes. */
const COLOR = { dark: 0x15171c, matte: 0x0b0c0f, rubber: 0x0f1013, chrome: 0xd2d5db, steel: 0x8a8e96, white: 0xf2f4f8 } as const;

export type V3 = [number, number, number];

/** A dark resting colour for a lit lens: the emissive colour scaled by `f`. */
function dim(hex: number, f: number) {
  return (Math.round((hex >> 16 & 255) * f) << 16) | (Math.round((hex >> 8 & 255) * f) << 8) | Math.round((hex & 255) * f);
}

const UP = new THREE.Vector3(0, 1, 0);

export function makeBikeKit(look: CarLook | undefined, defaultPaint: number) {
  const g = new THREE.Group();
  const std = (color: number, roughness: number, metalness: number, name?: string) =>
    new THREE.MeshStandardMaterial({ name, color, roughness, metalness });
  const lampC = look?.lamp ?? DEFAULT_LAMP;
  const m = {
    paint: std(look?.paint ?? defaultPaint, 0.28, 0.5, "paint_body"),
    dark: std(COLOR.dark, 0.5, 0.5),
    matte: std(COLOR.matte, 0.85, 0.15),
    tyre: std(COLOR.rubber, 0.95, 0),
    chrome: std(COLOR.chrome, 0.15, 0.97),
    steel: std(COLOR.steel, 0.35, 0.9),
    white: std(COLOR.white, 0.35, 0.1),
    lamp: new THREE.MeshStandardMaterial({ color: dim(lampC, LAMP_REST), emissive: lampC, emissiveIntensity: LAMP_GLOW }),
    head: new THREE.MeshStandardMaterial({ color: HEAD_COLOR, emissive: HEAD_COLOR, emissiveIntensity: LAMP_GLOW }),
  };
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rot?: V3, parent: THREE.Object3D = g) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]); parent.add(mesh); return mesh;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  /** A cylinder whose axis is the bike's X (a wheel axis). */
  const cylX = (r: number, w: number, seg = 32) => new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2);
  /** A cylinder whose axis is the bike's Z (a lamp facing forward). */
  const cylZ = (r: number, d: number, seg = 24) => new THREE.CylinderGeometry(r, r, d, seg).rotateX(Math.PI / 2);
  /** A round tube between two points. */
  const tube = (a: V3, b: V3, r: number, mat: THREE.Material, seg = TUBE_SEGMENTS) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
    mesh.position.copy(A).addScaledVector(d, 0.5); mesh.quaternion.setFromUnitVectors(UP, d.normalize()); g.add(mesh);
  };
  /** A bent pipe: tubes between consecutive points with a ball at each bend so the corners are smooth. */
  const chain = (pts: V3[], r: number, mat: THREE.Material) => {
    for (let i = 0; i < pts.length - 1; i++) tube(pts[i], pts[i + 1], r, mat);
    for (let i = 1; i < pts.length - 1; i++) add(new THREE.SphereGeometry(r, TUBE_SEGMENTS, TUBE_SEGMENTS / 2), mat, ...pts[i]);
  };
  /** The same on both sides of the centreline. */
  const pair = (fn: (s: number) => void) => { fn(1); fn(-1); };
  /** A finned cylinder (an engine barrel) from `a` to `b`: a core with `count` cooling fins of radius `finR`. */
  const barrel = (a: V3, b: V3, r: number, finR: number, count: number, core: THREE.Material, fin: THREE.Material, finT: number) => {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length();
    const grp = new THREE.Group(); grp.position.copy(A); grp.quaternion.setFromUnitVectors(UP, d.normalize()); g.add(grp);
    add(new THREE.CylinderGeometry(r, r, len, 20), core, 0, len / 2, 0, undefined, grp);
    for (let i = 0; i < count; i++) add(new THREE.CylinderGeometry(finR, finR, finT, 24), fin, 0, len * (i + 0.5) / count, 0, undefined, grp);
  };
  /** A fat tyre: lathed section with rounded shoulders and a real sidewall, axis along X. No lettering. */
  const tyre = (R: number, w: number, rimFrac: number) => {
    const ri = R * rimFrac, mid = ri + (R - ri) * 0.55;
    const pts = [[ri, -w * 0.42], [mid, -w * 0.5], [R * 0.97, -w * 0.4], [R, -w * 0.2], [R, w * 0.2], [R * 0.97, w * 0.4], [mid, w * 0.5], [ri, w * 0.42]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts, TYRE_SEGMENTS).rotateZ(Math.PI / 2);
  };
  /** A scaled ellipsoid shell/blob: the workhorse for tanks, cowls and fairings. Angles follow SphereGeometry. */
  const blob = (rx: number, ry: number, rz: number, phiStart = 0, phiLen = Math.PI * 2, thetaStart = 0, thetaLen = Math.PI) =>
    new THREE.SphereGeometry(1, 32, 20, phiStart, phiLen, thetaStart, thetaLen).scale(rx, ry, rz);
  /** A half-cylinder wheel guard over a wheel of radius `r` and width `w`, centred over the top, spanning ±`arc` rad. */
  const guard = (r: number, w: number, arc: number) =>
    new THREE.CylinderGeometry(r, r, w, 28, 1, true, Math.PI / 2 - arc, arc * 2).rotateZ(Math.PI / 2);
  return { g, m, add, box, cylX, cylZ, tube, chain, pair, barrel, tyre, blob, guard };
}
export type BikeKit = ReturnType<typeof makeBikeKit>;
