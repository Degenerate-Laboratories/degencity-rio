// The Rua: a small, upright city hatchback. Round headlamps with chrome rims, a slim grille, black plastic bumpers
// with a body-side moulding, a tall cabin with a near-vertical tailgate, a roof lip, tall corner tail-lamp clusters,
// a hatch window, roof antenna and a single small exhaust. Steel hubcap wheels. Built on coachwork.ts.
import type { CarSpec } from "../../../drive/cars";
import type { CarLook } from "../procedural-car";
import { buildCoach, type CoachKit } from "./coachwork";

export function buildRua(spec: CarSpec, look?: CarLook): CoachKit {
  return buildCoach(spec, look, {
    length: 4.15, width: 1.78, axleZ: 1.234, tyreR: 0.32, halfTrack: 0.75, belt: 0.84, roof: 1.46,
    body: [
      [-2.075, 0.70, 0.34, 0.60, 0.64], [-2.00, 0.82, 0.28, 0.68, 0.74], [-1.80, 0.875, 0.24, 0.76, 0.82], [-1.234, 0.89, 0.22, 0.82, 0.86],
      [-0.40, 0.885, 0.22, 0.82, 0.86], [0.60, 0.885, 0.22, 0.82, 0.87], [1.234, 0.89, 0.22, 0.83, 0.90], [1.85, 0.87, 0.25, 0.82, 0.92],
      [2.075, 0.82, 0.32, 0.80, 0.90],
    ],
    cabin: [
      [-0.95, 0.80, 0.76, 0.88], [-0.75, 0.80, 0.72, 1.10], [-0.45, 0.80, 0.70, 1.36], [-0.15, 0.80, 0.69, 1.45],
      [0.40, 0.80, 0.69, 1.46], [1.30, 0.80, 0.69, 1.45], [1.85, 0.79, 0.68, 1.42], [2.02, 0.78, 0.66, 1.38],
    ],
    windows: [[-0.50, 0.55], [0.70, 1.90]], windshield: [-0.92, -0.2, 0.84],
    crown: [0.9, 0.025], paint: 0xd0d4d8, wheel: "stock",
    addOns: { spoiler: "roof", skirts: "skirt", splitter: true, exhaust: { y: 0.3, x: [-0.5, 0.5], r: 0.038 }, fin: true },
    detail(k) {
      const { m, L, add, box, cylZ } = k;
      for (const s of [-1, 1]) {
        // Round headlamp: chrome rim, dark bowl, warm lens.
        add(cylZ(0.115, 0.05), m.chrome, s * 0.56, 0.58, -L + 0.02);
        add(cylZ(0.098, 0.055), m.dark, s * 0.56, 0.58, -L + 0.018);
        add(cylZ(0.082, 0.03), m.headLens, s * 0.56, 0.58, -L - 0.006);
        add(box(0.1, 0.045, 0.03), m.dark, s * 0.8, 0.48, -L + 0.12);         // indicator housing
        // Tall tail cluster on the corner pillar and a reverse lamp in the bumper.
        add(box(0.1, 0.3, 0.05), m.dark, s * 0.73, 1.08, 2.03);
        add(box(0.07, 0.25, 0.04), m.tail, s * 0.73, 1.08, 2.058);
        add(box(0.06, 0.05, 0.02), m.reverse, s * 0.62, 0.43, L + 0.034);
        add(box(0.012, 0.02, 1.7), m.dark, s * 0.892, 0.6, 0);                // body-side moulding, between the wells (±0.86)
        add(box(0.02, 0.025, 0.12), m.dark, s * 0.892, 0.84, 0.35);           // handle
        add(box(0.012, 0.5, 0.012), m.dark, s * 0.891, 0.6, -0.55);           // door shut line
      }
      add(box(0.62, 0.075, 0.04), m.dark, 0, 0.55, -L + 0.012);               // grille
      add(box(1.72, 0.16, 0.12), m.dark, 0, 0.4, -L + 0.045);                 // front bumper
      add(box(1.74, 0.16, 0.1), m.dark, 0, 0.42, L - 0.03);                   // rear bumper
      add(box(0.5, 0.06, 0.04), m.dark, 0, 0.36, -L + 0.0);                   // lower intake
      k.plate(-1, 0.4, 0.46); k.plate(1, 0.58, 0.5);
      k.endGlass(2.02, 0.98, 1.34, -0.6, 0.6);                                // hatch window
      if (!k.on("sharkFin")) add(k.tube(k.V(0.6, 1.455, -0.05), k.V(0.6, 1.72, -0.15), 0.006), m.metal);  // antenna
      if (!k.on("exhaust")) k.tip(0.55, 0.3, 0.032, L - 0.02);
      k.mirrors(-0.82, 0.98, 0.84, m.dark);
      add(box(1.22, 0.012, 0.012), m.dark, 0, 0.865, -0.95);                   // hood shut line
    },
  });
}
