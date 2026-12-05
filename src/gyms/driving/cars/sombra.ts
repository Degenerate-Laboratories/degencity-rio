// The Sombra (id "sombra"): a brutal naked muscle cruiser. Matte dark bronze and gunmetal, low and muscular. A huge
// exposed V-twin with deep cooling fins and a big round clutch cover, twin steel headers crossing over the engine,
// fat tyres on machined multi-spoke alloy wheels, big discs with calipers, inverted forks, a bobbed tail over a flat
// bench seat and one round headlight. Form only — no marks, lettering or branding of any kind.
import * as THREE from "three/webgpu";
import type { CarSpec } from "../../../drive/cars";
import type { CarKit } from "../carview";
import type { CarLook } from "../procedural-car";
import { makeBikeKit, type V3 } from "./bike-kit";

// ---- Stance (metres) -------------------------------------------------------------------------------------------
/** Axle z positions: shorter than the Cavalaque, a compact muscle wheelbase (~1.9 m). */
const AXLE_F = -0.95, AXLE_R = 0.95;
/** Tyre radius / width: a fat 0.2 m front and a very fat 0.3 m rear. */
const TYRE_RF = 0.36, TYRE_WF = 0.2, TYRE_RR = 0.37, TYRE_WR = 0.31;
/** Bead radius as a fraction of tyre radius (rim size) and rim barrel width as a fraction of tyre width. */
const RIM_FRAC = 0.7, RIM_W = 0.62;
/** Alloy wheel: spoke count, spoke thickness (m), disc rotor radius as a fraction of tyre radius, rotor thickness (m). */
const SPOKES = 10, SPOKE_T = 0.022, ROTOR_FRAC = 0.78, ROTOR_T = 0.008;
/** Dark bronze default paint (the shop repaints "paint_body"). */
const DEFAULT_PAINT = 0x4a3d33;
/** Machined alloy and gunmetal colours (fixed). */
const ALLOY = 0x9a9ea6, GUNMETAL = 0x2b2d31, STEEL_PIPE = 0x6e7178;
/** V-twin: crank height/z, barrel length/radius, fin radius/count/thickness, half V-angle (rad from vertical). */
const CRANK_Y = 0.46, CRANK_Z = 0.02, BARREL_LEN = 0.38, BARREL_R = 0.085, FIN_R = 0.125, FIN_COUNT = 10, FIN_T = 0.012, HALF_V = 0.74;
/** Clutch/engine cover: radius, thickness (m), and the fin ring count on its face. */
const COVER_R = 0.17, COVER_T = 0.07, COVER_RINGS = 3;
/** Exhaust header and muffler radius (m). */
const PIPE_R = 0.03, MUFFLER_R = 0.05;
/** Tank centre (y, z) and radii (x, y, z): a muscular teardrop. */
const TANK = { y: 1.0, z: -0.18, rx: 0.2, ry: 0.15, rz: 0.36 };
/** Flat bench seat: y, z, size (w, h, d). */
const SEAT = { y: 0.76, z: 0.5, w: 0.3, h: 0.07, d: 0.8 };
/** Bobbed tail ellipsoid: y, z, radii (x, y, z). */
const TAIL = { y: 0.86, z: 1.08, rx: 0.14, ry: 0.09, rz: 0.24 };
/** Handlebar: height, half-width (m). */
const BAR_Y = 1.12, BAR_HALF = 0.4;
/** Round headlight radius (m). */
const HEAD_R = 0.11;

export function buildSombra(_spec: CarSpec, look?: CarLook): CarKit {
  const k = makeBikeKit(look, DEFAULT_PAINT);
  const { g, m, add, box, cylX, cylZ, tube, chain, pair, barrel, tyre, blob, guard } = k;
  const alloy = new THREE.MeshStandardMaterial({ color: ALLOY, roughness: 0.25, metalness: 0.95 });
  const gun = new THREE.MeshStandardMaterial({ color: GUNMETAL, roughness: 0.55, metalness: 0.7 });
  const pipe = new THREE.MeshStandardMaterial({ color: STEEL_PIPE, roughness: 0.3, metalness: 0.9 });

  // Wheels: exposed multi-spoke alloy inside a fat tyre, with a rotor each side (front gets calipers below).
  const wheel = (R: number, w: number, z: number) => {
    add(tyre(R, w, RIM_FRAC), m.tyre, 0, R, z);
    add(new THREE.CylinderGeometry(R * RIM_FRAC, R * RIM_FRAC, w * RIM_W, 40, 1, true).rotateZ(Math.PI / 2), alloy, 0, R, z);
    add(cylX(R * 0.14, w * 0.8, 20), alloy, 0, R, z);
    const spokeLen = R * RIM_FRAC;
    for (let i = 0; i < SPOKES; i++) {
      const a = i * Math.PI * 2 / SPOKES;
      add(box(w * 0.3, spokeLen, SPOKE_T), alloy, 0, R + Math.cos(a) * spokeLen / 2, z + Math.sin(a) * spokeLen / 2, [a, 0, 0]);
    }
    pair(s => add(cylX(R * ROTOR_FRAC * 0.62, ROTOR_T, 36), m.steel, s * w * 0.28, R, z));
  };
  wheel(TYRE_RF, TYRE_WF, AXLE_F);
  wheel(TYRE_RR, TYRE_WR, AXLE_R);
  add(guard(TYRE_RR + 0.04, TYRE_WR + 0.05, 0.8), m.paint, 0, TYRE_RR, AXLE_R + 0.1);
  add(guard(TYRE_RF + 0.04, TYRE_WF + 0.05, 0.7), m.paint, 0, TYRE_RF, AXLE_F - 0.02);

  // V-twin: crankcase, big round clutch cover with fin rings, two finned barrels with heads.
  add(box(0.34, 0.3, 0.52), gun, 0, CRANK_Y - 0.03, CRANK_Z);
  add(cylX(COVER_R, COVER_T, 40), gun, 0.2, CRANK_Y - 0.02, CRANK_Z + 0.05);
  for (let i = 1; i <= COVER_RINGS; i++) add(new THREE.TorusGeometry(COVER_R * i / (COVER_RINGS + 1) + 0.04, 0.008, 8, 36), alloy, 0.2 + COVER_T / 2, CRANK_Y - 0.02, CRANK_Z + 0.05, [0, Math.PI / 2, 0]);
  add(cylX(0.04, 0.02, 16), alloy, 0.2 + COVER_T / 2 + 0.01, CRANK_Y - 0.02, CRANK_Z + 0.05);
  const heads: V3[] = [];
  for (const dir of [-1, 1]) {
    const top: V3 = [0, CRANK_Y + Math.cos(HALF_V) * BARREL_LEN, CRANK_Z + dir * Math.sin(HALF_V) * BARREL_LEN];
    barrel([0, CRANK_Y, CRANK_Z], top, BARREL_R, FIN_R, FIN_COUNT, gun, m.steel, FIN_T);
    add(box(0.2, 0.08, 0.17), gun, 0, top[1] + 0.03, top[2]);
    heads.push(top);
  }

  // Twin steel headers crossing over the engine: each leaves its head, rises over the valley and drops to the far side.
  const [fh, rh] = heads;
  chain([[0.07, fh[1] + 0.02, fh[2] - 0.02], [0.03, fh[1] + 0.1, fh[2] + 0.1], [-0.15, 0.88, 0.0], [-0.27, 0.6, 0.05], [-0.28, 0.38, 0.25], [-0.27, 0.4, 1.0]], PIPE_R, pipe);
  chain([[-0.07, rh[1] + 0.02, rh[2] + 0.02], [-0.03, rh[1] + 0.08, rh[2] - 0.08], [0.15, 0.84, 0.12], [0.27, 0.6, 0.15], [0.28, 0.38, 0.35], [0.27, 0.4, 1.05]], PIPE_R, pipe);
  pair(s => add(new THREE.CylinderGeometry(MUFFLER_R, MUFFLER_R * 0.9, 0.55, 16).rotateX(Math.PI / 2), m.dark, s * 0.275, 0.4, 0.9));

  // Frame in matte graphite: head to swing-arm pivot around the engine, with a cradle underneath.
  const head: V3 = [0, 0.98, -0.5], pivot: V3 = [0, 0.36, 0.52];
  pair(s => {
    tube([s * 0.07, head[1], head[2]], [s * 0.16, 0.8, 0.2], 0.02, m.matte);
    tube([s * 0.16, 0.8, 0.2], [s * 0.17, pivot[1], pivot[2]], 0.02, m.matte);
    tube([s * 0.07, head[1] - 0.08, head[2]], [s * 0.17, 0.2, -0.3], 0.02, m.matte);
    tube([s * 0.17, 0.2, -0.3], [s * 0.17, 0.22, 0.4], 0.02, m.matte);
    tube([s * 0.17, 0.22, 0.4], [s * 0.17, pivot[1], pivot[2]], 0.02, m.matte);
    tube([s * 0.17, pivot[1], pivot[2]], [s * (TYRE_WR / 2 + 0.05), TYRE_RR, AXLE_R], 0.032, m.dark);
  });

  // Inverted forks: thick tubes on top, slim gold-less sliders down to the axle, discs' calipers on the right leg.
  pair(s => {
    const axleX = s * (TYRE_WF / 2 + 0.05);
    tube([s * 0.12, 1.02, head[2] - 0.08], [s * 0.14, 0.7, head[2] - 0.2], 0.038, m.chrome);
    tube([s * 0.14, 0.7, head[2] - 0.2], [axleX, TYRE_RF, AXLE_F], 0.026, m.steel);
    add(box(0.05, 0.1, 0.12), m.dark, s * (TYRE_WF * 0.28 + 0.04), TYRE_RF + 0.17, AXLE_F - 0.14);
  });
  add(box(0.32, 0.04, 0.05), m.dark, 0, 1.04, head[2] - 0.08);
  // Wide bars on risers with grips.
  pair(s => {
    tube([s * 0.1, 1.02, head[2] - 0.04], [s * 0.12, BAR_Y, head[2] + 0.02], 0.016, m.chrome);
    tube([s * 0.12, BAR_Y, head[2] + 0.02], [s * BAR_HALF, BAR_Y - 0.02, head[2] + 0.1], 0.016, m.chrome);
    add(box(0.14, 0.04, 0.04), m.matte, s * (BAR_HALF - 0.04), BAR_Y - 0.02, head[2] + 0.1);
  });

  // Round single headlight with a steel bezel.
  add(cylZ(HEAD_R + 0.02, 0.07), m.chrome, 0, 0.94, head[2] - 0.2);
  add(cylZ(HEAD_R, 0.075), m.head, 0, 0.94, head[2] - 0.205);

  // Muscular tank in the paint, flat bench seat, bobbed tail with a small lamp.
  add(blob(TANK.rx, TANK.ry, TANK.rz), m.paint, 0, TANK.y, TANK.z);
  add(box(SEAT.w, SEAT.h, SEAT.d), m.matte, 0, SEAT.y, SEAT.z);
  add(blob(TAIL.rx, TAIL.ry, TAIL.rz), m.paint, 0, TAIL.y, TAIL.z);
  add(box(0.14, 0.04, 0.03), m.lamp, 0, TAIL.y, TAIL.z + TAIL.rz);
  // Foot pegs.
  pair(s => add(box(0.12, 0.03, 0.04), m.dark, s * 0.24, 0.3, 0.45));

  return { chassis: g };
}
