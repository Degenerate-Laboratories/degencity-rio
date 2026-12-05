// The Copa: a low, wide two-door sports coupe. A short nose with slim LED headlamps and a wide mouth, a hood bulge,
// side gills behind the front wheels, a long fastback glasshouse falling to a ducktail, a fixed GT wing on stalks, a
// diffuser with twin centre exhausts and paired round tail lamps joined by a thin red strip. Built on coachwork.ts.
import type { CarSpec } from "../../../drive/cars";
import type { CarLook } from "../procedural-car";
import { buildCoach, type CoachKit } from "./coachwork";

export function buildCopa(spec: CarSpec, look?: CarLook): CoachKit {
  return buildCoach(spec, look, {
    length: 4.40, width: 1.90, axleZ: 1.308, tyreR: 0.335, halfTrack: 0.80, belt: 0.80, roof: 1.20,
    body: [
      [-2.20, 0.68, 0.30, 0.56, 0.60], [-2.12, 0.82, 0.25, 0.62, 0.66], [-1.90, 0.90, 0.22, 0.72, 0.75], [-1.30, 0.95, 0.21, 0.80, 0.81],
      [-0.40, 0.94, 0.21, 0.79, 0.82], [0.60, 0.94, 0.21, 0.79, 0.83], [1.30, 0.95, 0.21, 0.82, 0.88], [1.85, 0.93, 0.24, 0.82, 0.90],
      [2.10, 0.90, 0.28, 0.80, 0.89], [2.20, 0.84, 0.33, 0.78, 0.86],
    ],
    cabin: [
      [-0.70, 0.82, 0.78, 0.84], [-0.50, 0.82, 0.72, 1.00], [-0.20, 0.82, 0.68, 1.14], [0.20, 0.83, 0.66, 1.20],
      [0.80, 0.83, 0.64, 1.19], [1.20, 0.82, 0.60, 1.10], [1.60, 0.80, 0.56, 0.96], [1.85, 0.78, 0.52, 0.86],
    ],
    windows: [[-0.40, 1.30]], windshield: [-0.68, -0.12, 0.82], backlight: [1.24, 1.82, 0.78],
    paint: 0x2a66c4, wheel: "mesh",
    detail(k) {
      const { m, L, add, box, cylZ } = k;
      for (const s of [-1, 1]) {
        // Slim LED headlamp: dark bezel, a thin light blade and a round projector.
        add(box(0.36, 0.075, 0.05), m.dark, s * 0.62, 0.6, -L + 0.03, [0, s * 0.12, 0]);
        add(box(0.3, 0.028, 0.03), m.headLens, s * 0.62, 0.625, -L + 0.0, [0, s * 0.12, 0]);
        add(cylZ(0.032, 0.03), m.headLens, s * 0.72, 0.585, -L + 0.0);
        // Side gill behind the front wheel.
        for (let i = 0; i < 3; i++) add(box(0.012, 0.035, 0.17), m.dark, s * 0.953, 0.6 - i * 0.06, -0.9);
        // Paired round tail lamps with dark housings.
        for (const dx of [0.55, 0.72]) k.roundLamp(1, s * dx, 0.72, 0.062, m.tail);
        add(box(0.07, 0.07, 0.014), m.reverse, s * 0.33, 0.5, L + 0.004);
        // GT wing stalks and endplates.
        add(box(0.04, 0.16, 0.07), m.dark, s * 0.45, 0.97, 2.02);
        add(box(0.02, 0.13, 0.3), m.paint, s * 0.77, 1.06, 2.02);
        add(box(0.02, 0.025, 0.14), m.dark, s * 0.955, 0.8, 0.5);          // door handle
        add(box(0.012, 0.42, 0.012), m.dark, s * 0.953, 0.58, -0.45);      // door shut lines
        add(box(0.012, 0.42, 0.012), m.dark, s * 0.953, 0.58, 0.95);
      }
      add(box(0.62, 0.02, 0.012), m.tail, 0, 0.72, L + 0.004);           // red link strip between the inner lamps
      add(box(1.5, 0.035, 0.28), m.paint, 0, 1.05, 2.02, [0.06, 0, 0]);   // wing blade
      add(box(0.95, 0.13, 0.04), m.dark, 0, 0.5, -L + 0.012);            // wide mouth
      add(box(1.7, 0.03, 0.32), m.dark, 0, 0.2, -L + 0.07);              // splitter blade
      add(box(1.4, 0.12, 0.1), m.dark, 0, 0.35, L - 0.04);               // diffuser
      for (const dx of [-0.34, 0.34]) k.tip(dx, 0.28, 0.048, L - 0.02);   // twin centre tips
      k.plate(1, 0.52, 0.5);
      add(k.roundedBox(0.5, 0.045, 1.0, 0.18), m.paint, 0, 0.805, -1.3);   // hood bulge
      k.mirrors(-0.58, 0.97, 0.9);
    },
  });
}
