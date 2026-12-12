// The Perua: a tall, boxy one-box van / wagon. A cab-forward windshield over a very short nose, big rectangular
// headlamps and a black plastic bumper, a high flat roof with roof rails and crossbars, a sliding-door line along the
// flank, a barn-door tailgate with two windows, tall vertical tail clusters and a step bumper. Hubcap wheels.
// Built on coachwork.ts.
import type { CarSpec } from "../../../drive/cars";
import type { CarLook } from "../procedural-car";
import { buildCoach, type CoachKit } from "./coachwork";

export function buildPerua(spec: CarSpec, look?: CarLook): CoachKit {
  return buildCoach(spec, look, {
    length: 4.92, width: 1.93, axleZ: 1.48, tyreR: 0.34, halfTrack: 0.82, belt: 0.90, roof: 1.72,
    body: [
      [-2.46, 0.80, 0.34, 0.66, 0.70], [-2.38, 0.90, 0.28, 0.74, 0.84], [-2.15, 0.95, 0.25, 0.82, 0.92], [-1.48, 0.965, 0.24, 0.86, 0.96],
      [-0.50, 0.965, 0.24, 0.88, 0.97], [0.60, 0.965, 0.24, 0.88, 0.97], [1.48, 0.965, 0.24, 0.88, 0.97], [2.20, 0.95, 0.26, 0.88, 0.97],
      [2.38, 0.92, 0.30, 0.86, 0.95], [2.46, 0.90, 0.32, 0.84, 0.93],
    ],
    cabin: [
      [-1.20, 0.88, 0.84, 0.97], [-1.00, 0.90, 0.84, 1.20], [-0.70, 0.91, 0.84, 1.50], [-0.40, 0.91, 0.84, 1.66],
      [-0.20, 0.91, 0.84, 1.72], [1.80, 0.91, 0.84, 1.72], [2.30, 0.90, 0.83, 1.72], [2.42, 0.90, 0.83, 1.72],
    ],
    windows: [[-0.85, -0.12], [0.36, 1.05], [1.2, 2.28]], windshield: [-1.17, -0.45, 0.86],
    crown: [0.95, 0.03], paint: 0xd0d4d8, wheel: "stock",
    addOns: { spoiler: "roof", skirts: "step", fin: true },
    detail(k) {
      const { m, L, add, box } = k;
      for (const s of [-1, 1]) {
        add(box(0.44, 0.2, 0.05), m.dark, s * 0.62, 0.62, -L + 0.02);          // big rectangular headlamp
        add(box(0.38, 0.15, 0.03), m.headLens, s * 0.62, 0.62, -L - 0.004);
        // Tall vertical tail cluster, reverse lamp lower.
        add(box(0.14, 0.5, 0.05), m.dark, s * 0.86, 0.72, 2.44);
        add(box(0.1, 0.42, 0.03), m.tail, s * 0.86, 0.72, 2.47);
        add(box(0.1, 0.06, 0.03), m.reverse, s * 0.86, 0.46, 2.49);
        // Sliding-door seams and rail along the flank, and the cab door seam.
        add(box(0.012, 0.74, 0.012), m.dark, s * 0.967, 0.62, 0.30);
        add(box(0.012, 0.74, 0.012), m.dark, s * 0.967, 0.62, 1.36);
        add(box(0.014, 0.025, 1.06), m.dark, s * 0.967, 0.4, 0.83);
        add(box(0.012, 0.74, 0.012), m.dark, s * 0.967, 0.62, -0.62);
        add(box(0.02, 0.03, 0.14), m.dark, s * 0.97, 0.74, 0.5);               // handle
        // Roof rails.
        add(k.tube(k.V(s * 0.74, 1.78, -0.1), k.V(s * 0.74, 1.78, 2.3), 0.016), m.metal);
        for (const z of [0.0, 1.1, 2.2]) add(box(0.05, 0.05, 0.08), m.metal, s * 0.74, 1.745, z);
      }
      for (const z of [0.3, 1.2]) add(k.tube(k.V(-0.74, 1.8, z), k.V(0.74, 1.8, z), 0.014), m.metal); // crossbars
      add(box(1.0, 0.13, 0.04), m.dark, 0, 0.52, -L + 0.012);                // grille
      for (let i = 0; i < 3; i++) add(box(1.0, 0.012, 0.012), m.chrome, 0, 0.47 + i * 0.05, -L + 0.0);
      add(box(1.92, 0.2, 0.14), m.dark, 0, 0.4, -L + 0.05);                  // front bumper
      add(box(1.94, 0.2, 0.12), m.dark, 0, 0.4, L - 0.04);                   // rear bumper with step
      k.plate(-1, 0.4, 0.5); k.plate(1, 0.62, 0.52);
      k.endGlass(2.42, 1.02, 1.58, -0.72, -0.04);                             // barn-door windows
      k.endGlass(2.42, 1.02, 1.58, 0.04, 0.72);
      add(box(0.012, 0.9, 0.014), m.dark, 0, 1.05, 2.43);                    // barn-door seam
      k.tip(0.6, 0.27, 0.036, L - 0.02);
      k.mirrors(-1.05, 1.08, 0.93, m.dark);
      add(box(1.0, 0.012, 0.012), m.dark, 0, 0.975, -1.2);                   // hood shut line
    },
  });
}
