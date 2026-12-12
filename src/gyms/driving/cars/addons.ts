// Bolt-on accessories the garage sells for the detailed procedural cars (coachwork.ts and the Imperial): spoilers,
// side skirts or steps, a front splitter, a rear diffuser, a sport exhaust and a shark-fin antenna. Each is sized from
// the car's own station tables so it sits on that body, and each car says which shape it takes (a hatch gets a roof
// spoiler, a coupé a wing). Every one is off at the factory: a part shows only when the look switches its flag on.
// Same frame as the cars: metres, +Y up, nose at -Z, wheels on y = 0.
import * as THREE from "three/webgpu";
import type { PartFlags } from "../car-geometry";
import type { CarLook } from "../procedural-car";

/** What the parts need to know about a body: its stations, extents and materials, and a way to add a mesh. */
export interface AddOnFrame {
  add(geo: THREE.BufferGeometry, mat: THREE.Material, x?: number, y?: number, z?: number, rot?: [number, number, number]): THREE.Mesh;
  /** Half length, axle half-spacing, wheel-well radius (metres). */
  L: number; axleZ: number; wellR: number;
  /** Lower body at z: [halfWidth, rocker, shoulder, deck]. */
  body(z: number): number[];
  /** Glasshouse at z: [halfWidthAtBelt, halfWidthAtRoof, roofHeight]. */
  cabin(z: number): number[];
  /** The glasshouse's first and last station z. */
  cabinZ: [number, number];
  paint: THREE.Material; dark: THREE.Material; chrome: THREE.Material;
}

/** How one car wears its parts. A part the car does not list is never drawn, whatever the look says. */
export interface AddOnFit {
  /** Spoiler shape: on the roof's trailing edge, a lip on the boot lid, a wing on stalks, or a kicked-up ducktail. */
  spoiler?: "roof" | "boot" | "wing" | "ducktail";
  /** z of the roof spoiler's leading edge when the roof's trailing edge is not the cabin's last station. */
  spoilerZ?: number;
  /** Side skirts between the wheels, or a van's running steps. */
  skirts?: "skirt" | "step";
  splitter?: boolean;
  diffuser?: boolean;
  /** Sport exhaust: tips out of the tail at y, each x (replacing the car's stock tips), or side pipes along the sills. */
  exhaust?: { y: number; x: number[]; r?: number } | { side: true };
  /** Shark-fin antenna; `finZ` places its tail when the default (near the back of the flat roof) is taken. */
  fin?: boolean; finZ?: number;
}

/** Whether the look switches an accessory on. No look (stock traffic) means the factory build: everything off. */
export const partOn = (look: CarLook | undefined, flag: keyof PartFlags) => look?.parts?.[flag] === true;

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cylZ = (r: number, len: number, seg = 18) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);

/** A shark-fin antenna, its tail at the origin, rising toward the back and running 0.17 m forward (-Z). */
function finGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0.17, 0); s.lineTo(0, 0); s.lineTo(0.012, 0.06); s.quadraticCurveTo(0.04, 0.078, 0.17, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.036, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 6 })
    .translate(0, 0, -0.018).rotateY(Math.PI / 2);
}

/** Draw every part the look switches on and the fit allows. */
export function fitAddOns(f: AddOnFrame, look: CarLook | undefined, fit: AddOnFit): void {
  const { add, L, axleZ, wellR, paint, dark, chrome } = f;
  const on = (flag: keyof PartFlags) => partOn(look, flag);
  // Between the wheel wells, where skirts, steps and side pipes run.
  const a = -axleZ + wellR + 0.05, b = axleZ - wellR - 0.05, mid = (a + b) / 2, len = b - a;
  const [hwMid, rockMid] = f.body(mid);

  if (fit.spoiler && on("rearSpoiler")) {
    if (fit.spoiler === "roof") {
      const z = fit.spoilerZ ?? f.cabinZ[1] - 0.2, [, hr, ry] = f.cabin(z), w = hr * 1.92;
      add(box(w, 0.03, 0.26), paint, 0, ry + 0.03, z + 0.12, [0.12, 0, 0]);
      for (const s of [-1, 1]) add(box(0.025, 0.07, 0.24), paint, s * w / 2, ry + 0.015, z + 0.12);
      add(box(w * 0.94, 0.012, 0.02), dark, 0, ry + 0.012, z + 0.24);              // dark trailing edge
    } else if (fit.spoiler === "boot") {
      const z = L - 0.16, [hw, , , deck] = f.body(z);
      add(box(hw * 1.44, 0.032, 0.16), paint, 0, deck + 0.045, z, [-0.12, 0, 0]);
      for (const s of [-1, 1]) add(box(0.05, 0.035, 0.09), dark, s * hw * 0.62, deck + 0.018, z);
    } else if (fit.spoiler === "wing") {
      const z = L - 0.18, [hw, , , deck] = f.body(z);
      for (const s of [-1, 1]) {
        add(box(0.04, 0.16, 0.07), dark, s * hw * 0.5, deck + 0.07, z);            // stalks
        add(box(0.02, 0.13, 0.3), paint, s * hw * 0.84, deck + 0.16, z);           // endplates
      }
      add(box(hw * 1.66, 0.035, 0.28), paint, 0, deck + 0.155, z, [0.06, 0, 0]);    // blade
      add(box(hw * 1.6, 0.012, 0.03), dark, 0, deck + 0.17, z + 0.14);             // gurney flap
    } else {
      const z = L - 0.09, [hw, , , deck] = f.body(z);
      add(box(hw * 1.9, 0.03, 0.2), paint, 0, deck + 0.025, z, [0.08, 0, 0]);
    }
  }

  if (fit.skirts && on("sideSkirts")) for (const s of [-1, 1]) {
    if (fit.skirts === "skirt") {
      add(box(0.05, 0.11, len), paint, s * (hwMid + 0.008), rockMid + 0.09, mid);
      add(box(0.075, 0.025, len), dark, s * (hwMid + 0.014), rockMid + 0.025, mid);
    } else {
      add(box(0.15, 0.035, len), dark, s * (hwMid + 0.06), rockMid + 0.06, mid);
      add(box(0.13, 0.008, len - 0.04), chrome, s * (hwMid + 0.06), rockMid + 0.08, mid);
      for (const z of [a + 0.15, mid, b - 0.15]) add(box(0.09, 0.06, 0.05), dark, s * (hwMid + 0.03), rockMid + 0.07, z);
    }
  }

  if (fit.splitter && on("lowerGrille")) {
    const [hw, rock] = f.body(-L + 0.2);
    add(box(hw * 1.84, 0.025, 0.26), dark, 0, rock - 0.01, -L + 0.08);
    for (const s of [-1, 1]) add(box(0.02, 0.07, 0.2), dark, s * hw * 0.9, rock + 0.02, -L + 0.1);
  }

  if (fit.diffuser && on("rearDiffuser")) {
    const [hw, rock] = f.body(L - 0.25);
    add(box(hw * 1.32, 0.1, 0.16), dark, 0, rock + 0.03, L - 0.07);
    for (let i = -2; i <= 2; i++) add(box(0.015, 0.13, 0.22), dark, i * hw * 0.16, rock + 0.03, L - 0.05);
  }

  if (fit.exhaust && on("exhaust")) {
    const ex = fit.exhaust;
    if ("side" in ex) for (const s of [-1, 1]) {
      const x = s * (hwMid + 0.085), y = rockMid + 0.11, pipeLen = len * 0.9;
      add(cylZ(0.042, pipeLen), chrome, x, y, mid);
      add(box(0.03, 0.065, pipeLen * 0.6), dark, s * (hwMid + 0.13), y, mid);     // heat shield
      add(cylZ(0.03, 0.02, 14), dark, x, y, mid + pipeLen / 2 + 0.002);            // bore
      for (const z of [mid - pipeLen * 0.35, mid + pipeLen * 0.35]) add(box(0.09, 0.025, 0.04), dark, s * (hwMid + 0.04), y, z);
    } else for (const x of ex.x) {
      const r = ex.r ?? 0.042;
      add(cylZ(r, 0.2), chrome, x, ex.y, L - 0.02);
      add(cylZ(r * 0.74, 0.1, 14), dark, x, ex.y, L + 0.08);
    }
  }

  if (fit.fin && on("sharkFin")) {
    let z = fit.finZ;
    if (z === undefined) {
      // The tail sits a little ahead of where the flat roof ends, clear of a roof spoiler.
      const [z0, z1] = f.cabinZ, roofAt = (t: number) => f.cabin(t)[2];
      let top = 0, end = z0;
      for (let t = z0; t <= z1; t += 0.02) top = Math.max(top, roofAt(t));
      for (let t = z0; t <= z1; t += 0.02) if (roofAt(t) >= top - 0.03) end = t;
      z = end - 0.35;
    }
    add(finGeometry(), paint, 0, f.cabin(z)[2] - 0.004, z);
  }
}
