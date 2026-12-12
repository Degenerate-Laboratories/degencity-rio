// The Garra: a wide, long-hooded muscle coupe. A hood scoop, quad round headlamps with chrome bezels, a chrome bumper
// and black air dam, a set-back fastback cabin with a flat roof, side stripes, a ducktail, quad round tail lamps, a
// chrome rear bumper and dual exhaust. Mesh wheels. Built on coachwork.ts.
import type { CarSpec } from "../../../drive/cars";
import type { CarLook } from "../procedural-car";
import { buildCoach, type CoachKit } from "./coachwork";

export function buildGarra(spec: CarSpec, look?: CarLook): CoachKit {
  return buildCoach(spec, look, {
    length: 4.78, width: 2.0, axleZ: 1.4215, tyreR: 0.35, halfTrack: 0.84, belt: 0.90, roof: 1.28,
    body: [
      [-2.39, 0.76, 0.30, 0.60, 0.64], [-2.30, 0.90, 0.25, 0.68, 0.76], [-2.05, 0.97, 0.22, 0.76, 0.88], [-1.42, 1.0, 0.21, 0.82, 0.92],
      [-0.60, 0.99, 0.21, 0.82, 0.92], [0.50, 0.99, 0.21, 0.82, 0.92], [1.42, 1.0, 0.21, 0.85, 0.96], [2.00, 0.97, 0.24, 0.84, 0.98],
      [2.30, 0.90, 0.30, 0.82, 0.96], [2.39, 0.85, 0.34, 0.80, 0.93],
    ],
    cabin: [
      [-0.15, 0.88, 0.84, 0.94], [0.05, 0.88, 0.78, 1.10], [0.30, 0.88, 0.74, 1.24], [0.65, 0.88, 0.72, 1.285],
      [1.20, 0.88, 0.71, 1.28], [1.65, 0.88, 0.68, 1.18], [2.00, 0.86, 0.62, 1.04], [2.20, 0.84, 0.58, 0.97],
    ],
    windows: [[0.12, 1.25], [1.36, 1.78]], windshield: [-0.13, 0.55, 0.8], backlight: [1.74, 2.12, 0.76],
    paint: 0x8c1622, wheel: "mesh",
    addOns: { spoiler: "ducktail", skirts: "skirt", splitter: true, exhaust: { side: true } },
    detail(k) {
      const { m, L, add, box, cylZ } = k;
      for (const s of [-1, 1]) {
        // Quad round headlamps: chrome bezel, dark bowl, lens.
        for (const dx of [0.5, 0.68]) {
          add(cylZ(0.085, 0.05), m.chrome, s * dx, 0.58, -L + 0.02);
          add(cylZ(0.072, 0.055), m.dark, s * dx, 0.58, -L + 0.018);
          add(cylZ(0.062, 0.03), m.headLens, s * dx, 0.58, -L - 0.006);
        }
        // Quad round tail lamps.
        for (const dx of [0.5, 0.7]) k.roundLamp(1, s * dx, 0.78, 0.07, m.tail);
        add(box(0.012, 0.07, 1.98), m.dark, s * 1.002, 0.7, 0);               // side stripe, between the wells (±1.02)
        add(box(0.02, 0.025, 0.14), m.dark, s * 1.0, 0.86, 0.75);             // handle
        add(box(0.012, 0.5, 0.012), m.dark, s * 0.997, 0.6, -0.1);            // door shut line
        add(box(0.07, 0.07, 0.014), m.reverse, s * 0.36, 0.56, L + 0.004);
      }
      add(box(0.9, 0.14, 0.04), m.dark, 0, 0.56, -L + 0.012);                // grille
      for (let i = -3; i <= 3; i++) add(box(0.008, 0.14, 0.012), m.chrome, i * 0.12, 0.56, -L - 0.01);
      add(box(1.8, 0.07, 0.07), m.chrome, 0, 0.37, -L + 0.02);               // chrome front bumper
      add(box(1.78, 0.1, 0.14), m.dark, 0, 0.25, -L + 0.07);                 // air dam
      add(box(1.9, 0.08, 0.08), m.chrome, 0, 0.42, L - 0.02);                // chrome rear bumper
      if (!k.on("exhaust")) for (const dx of [-0.42, 0.42]) k.tip(dx, 0.27, 0.05, L - 0.02);   // dual exhaust
      k.plate(1, 0.6, 0.52);
      // Hood scoop with an intake mouth, and hood pins.
      add(k.roundedBox(0.52, 0.09, 0.8, 0.14), m.paint, 0, 0.93, -1.25);
      add(box(0.4, 0.05, 0.02), m.dark, 0, 0.96, -1.64);
      for (const dx of [-0.45, 0.45]) add(box(0.025, 0.02, 0.025), m.chrome, dx, 0.935, -1.9);
      k.mirrors(-0.05, 1.0, 0.99, m.dark);
    },
  });
}
