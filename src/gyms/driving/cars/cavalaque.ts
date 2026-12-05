// The Cavalaque (id "cavalaque"): an Akira-style power cruiser. Very long, low and wide; huge low-profile tyres hidden behind
// solid disc covers; a matte-black wraparound front cowl and screen; candy-red bodywork with white accents over a
// graphite belly pan; an exposed red trellis frame around a finned V-twin; upswept polished headers; and a laid-back
// bucket seat with a red roll-cage behind it. Form only — no marks, lettering or branding of any kind.
import * as THREE from "three/webgpu";
import type { CarSpec } from "../../../drive/cars";
import type { CarKit } from "../carview";
import type { CarLook } from "../procedural-car";
import { makeBikeKit, type V3 } from "./bike-kit";

// ---- Stance (metres) -------------------------------------------------------------------------------------------
/** Axle z positions: nose is -Z; a long wheelbase (~2.1 m) gives the stretched cruiser stance. */
const AXLE_F = -1.1, AXLE_R = 1.05;
/** Tyre outer radius / width at front and rear: fat and low-profile, the rear fatter. */
const TYRE_RF = 0.44, TYRE_WF = 0.26, TYRE_RR = 0.46, TYRE_WR = 0.36;
/** Bead radius as a fraction of the tyre radius: high = low-profile sidewall. */
const RIM_FRAC = 0.62;
/** Disc cover radius as a fraction of tyre radius (just over the bead so it seals the wheel), and its standoff from the wheel centreline as a fraction of tyre width. */
const COVER_FRAC = 0.66, COVER_X = 0.45;
/** Candy red default paint (the shop repaints "paint_body"). */
const DEFAULT_PAINT = 0xc01822;
/** Frame tube radius and the roll-cage tube radius (m). */
const FRAME_R = 0.017, CAGE_R = 0.016;
/** V-twin: crank height, cylinder length / radius / fin radius / fin count, and the half V-angle (rad from vertical). */
const CRANK_Y = 0.42, CRANK_Z = 0.0, BARREL_LEN = 0.34, BARREL_R = 0.075, FIN_R = 0.105, FIN_COUNT = 9, FIN_T = 0.012, HALF_V = 0.62;
/** Front cowl: ellipsoid centre (y, z) and radii (x, y, z), and how far down the shell sweeps (rad of polar angle). */
const COWL = { y: 0.8, z: -0.72, rx: 0.44, ry: 0.42, rz: 0.66, sweep: Math.PI * 0.58 };
/** Windscreen sits proud of the cowl: scale-up factor on the cowl radii and how far up it reaches (rad). */
const SCREEN_SCALE = 1.04, SCREEN_SWEEP = Math.PI * 0.3, SCREEN_LIFT = 0.1;
/** Tank: centre (y, z) and radii (x, y, z). */
const TANK = { y: 0.78, z: -0.18, rx: 0.2, ry: 0.15, rz: 0.4 };
/** Seat centre (y, z) and the bucket's radii (x, y, z). */
const SEAT = { y: 0.6, z: 0.52, rx: 0.19, ry: 0.07, rz: 0.34 };
/** Racing stripe: width as a fraction of the tank's, and how far it stands off the tank skin (fraction). */
const STRIPE_W = 0.18, STRIPE_OVER = 1.02;

export function buildCavalaque(_spec: CarSpec, look?: CarLook): CarKit {
  const k = makeBikeKit(look, DEFAULT_PAINT);
  const { g, m, add, box, cylX, cylZ, tube, chain, pair, barrel, tyre, blob, guard } = k;
  const cowlMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide });
  const screenMat = new THREE.MeshStandardMaterial({ name: "glass_screen", color: 0x10161d, roughness: 0.05, metalness: 0.8, transparent: true, opacity: 0.6, side: THREE.DoubleSide });

  // Wheels: fat tyre, solid dark core, a dished disc cover each side with a white ring and a polished hub.
  const wheel = (R: number, w: number, z: number) => {
    add(tyre(R, w, RIM_FRAC), m.tyre, 0, R, z);
    add(cylX(R * RIM_FRAC, w * 0.8), m.dark, 0, R, z);
    pair(s => {
      add(cylX(R * COVER_FRAC, 0.03), m.dark, s * w * COVER_X, R, z);
      add(new THREE.TorusGeometry(R * COVER_FRAC * 0.86, 0.012, 8, 40), m.white, s * (w * COVER_X + 0.018), R, z, [0, Math.PI / 2, 0]);
      add(cylX(R * 0.14, 0.05), m.chrome, s * (w * COVER_X + 0.02), R, z);
    });
  };
  wheel(TYRE_RF, TYRE_WF, AXLE_F);
  wheel(TYRE_RR, TYRE_WR, AXLE_R);
  // Rear guard over the fat tyre, red; the front is covered by the cowl.
  add(guard(TYRE_RR + 0.045, TYRE_WR + 0.07, 1.0), m.paint, 0, TYRE_RR, AXLE_R);

  // V-twin on a graphite crankcase: finned barrels, heads and a round clutch cover.
  add(box(0.3, 0.26, 0.5), m.dark, 0, CRANK_Y - 0.04, CRANK_Z);
  add(cylX(0.11, 0.06), m.steel, 0.17, CRANK_Y - 0.02, CRANK_Z + 0.04);
  for (const dir of [-1, 1]) {
    const top: V3 = [0, CRANK_Y + Math.cos(HALF_V) * BARREL_LEN, CRANK_Z + dir * Math.sin(HALF_V) * BARREL_LEN];
    barrel([0, CRANK_Y, CRANK_Z], top, BARREL_R, FIN_R, FIN_COUNT, m.dark, m.steel, FIN_T);
    add(box(0.17, 0.07, 0.15), m.dark, 0, top[1] + 0.03, top[2]);
  }

  // Trellis frame (red): steering head to swing-arm pivot in a triangulated lattice over the engine, plus rear loop.
  const head: V3 = [0, 0.96, -0.62], pivot: V3 = [0, 0.34, 0.5], mid: V3 = [0, 0.86, 0.08];
  pair(s => {
    const hs: V3 = [s * 0.07, head[1], head[2]], ms: V3 = [s * 0.16, mid[1], mid[2]], ps: V3 = [s * 0.17, pivot[1], pivot[2]];
    const low: V3 = [s * 0.16, 0.24, -0.3], low2: V3 = [s * 0.17, 0.26, 0.2];
    tube(hs, ms, FRAME_R, m.paint); tube(ms, ps, FRAME_R, m.paint);
    tube(hs, low, FRAME_R, m.paint); tube(low, low2, FRAME_R, m.paint); tube(low2, ps, FRAME_R, m.paint);
    tube(ms, low, FRAME_R, m.paint); tube(ms, low2, FRAME_R, m.paint); tube(hs, [s * 0.16, 0.6, -0.15], FRAME_R, m.paint);
    // Swing-arm to the rear axle, graphite.
    tube(ps, [s * (TYRE_WR / 2 + 0.05), TYRE_RR, AXLE_R], 0.03, m.dark);
  });
  add(box(0.14, 0.12, 0.12), m.dark, 0, head[1], head[2]);

  // Upright-free front end: polished forks from the triple clamp to the front axle, clip-on bars inside the cowl.
  pair(s => {
    tube([s * 0.11, 1.0, -0.66], [s * (TYRE_WF / 2 + 0.05), TYRE_RF, AXLE_F], 0.028, m.chrome);
    add(box(0.07, 0.04, 0.2), m.dark, s * 0.26, 0.98, -0.66);
  });
  add(box(0.52, 0.04, 0.05), m.dark, 0, 0.99, -0.64);

  // Matte-black wraparound cowl (open to the rear, sweeping up) with a tinted screen over it and twin lamps.
  add(blob(COWL.rx, COWL.ry, COWL.rz, Math.PI, Math.PI, 0, COWL.sweep), cowlMat, 0, COWL.y, COWL.z);
  add(blob(COWL.rx * SCREEN_SCALE, COWL.ry * SCREEN_SCALE, COWL.rz * SCREEN_SCALE, Math.PI, Math.PI, 0, SCREEN_SWEEP), screenMat, 0, COWL.y + SCREEN_LIFT, COWL.z + 0.04);
  pair(s => {
    add(cylZ(0.075, 0.05), m.chrome, s * 0.14, 0.78, COWL.z - COWL.rz + 0.06);
    add(cylZ(0.062, 0.055), m.head, s * 0.14, 0.78, COWL.z - COWL.rz + 0.045);
  });
  // Red chin fairing and graphite belly pan close to the road.
  add(blob(0.22, 0.14, 0.42), m.paint, 0, 0.3, -0.72);
  add(box(0.42, 0.07, 1.35), m.dark, 0, 0.17, 0.05);

  // Tank in candy red with a white racing stripe along the top and graphite side panels.
  add(blob(TANK.rx, TANK.ry, TANK.rz), m.paint, 0, TANK.y, TANK.z);
  add(blob(TANK.rx * STRIPE_W, TANK.ry * STRIPE_OVER, TANK.rz * STRIPE_OVER), m.white, 0, TANK.y, TANK.z);
  pair(s => add(box(0.012, 0.12, 0.6), m.dark, s * (TANK.rx + 0.005), TANK.y - 0.06, TANK.z + 0.05));

  // Laid-back bucket seat, backrest, and the red roll-cage / grab structure behind the rider.
  add(blob(SEAT.rx, SEAT.ry, SEAT.rz), m.dark, 0, SEAT.y, SEAT.z);
  add(box(0.34, 0.26, 0.07), m.dark, 0, SEAT.y + 0.15, SEAT.z + 0.32, [-0.45, 0, 0]);
  const cageTop = 1.14, cageZ = 1.0;
  pair(s => {
    tube([s * 0.19, SEAT.y, SEAT.z + 0.1], [s * 0.2, cageTop, cageZ - 0.12], CAGE_R, m.paint);
    tube([s * 0.2, cageTop, cageZ - 0.12], [s * 0.17, 0.62, cageZ + 0.18], CAGE_R, m.paint);
  });
  tube([-0.2, cageTop, cageZ - 0.12], [0.2, cageTop, cageZ - 0.12], CAGE_R, m.paint);
  add(box(0.22, 0.045, 0.04), m.lamp, 0, 0.74, cageZ + 0.2);

  // Upswept polished headers: low out of each barrel, along the flank, kicking up to a short pipe.
  pair(s => chain([
    [s * 0.07, CRANK_Y + 0.28, CRANK_Z - 0.2], [s * 0.2, 0.34, -0.3], [s * 0.26, 0.3, 0.1], [s * 0.27, 0.3, 0.7], [s * 0.26, 0.48, 1.15],
  ], 0.035, m.chrome));
  pair(s => add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16).rotateX(Math.PI / 2), m.dark, s * 0.26, 0.5, 1.2));

  return { chassis: g };
}
