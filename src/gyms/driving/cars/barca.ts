// The Barca: a classic three-box four-door sedan. Rectangular headlamps in chrome frames, a chrome slatted grille and
// bumpers, an upright long greenhouse with a separate trunk, a chrome side strip, wraparound tail lamps joined by a
// chrome bar, plate on the trunk lid and a single exhaust. Star wheels. Built on coachwork.ts.
import type { CarSpec } from "../../../drive/cars";
import type { CarLook } from "../procedural-car";
import { buildCoach, type CoachKit } from "./coachwork";

export function buildBarca(spec: CarSpec, look?: CarLook): CoachKit {
  return buildCoach(spec, look, {
    length: 4.72, width: 1.86, axleZ: 1.41, tyreR: 0.33, halfTrack: 0.80, belt: 0.88, roof: 1.42,
    body: [
      [-2.36, 0.76, 0.32, 0.66, 0.70], [-2.28, 0.86, 0.27, 0.74, 0.80], [-2.05, 0.915, 0.24, 0.80, 0.88], [-1.41, 0.93, 0.22, 0.82, 0.92],
      [-0.60, 0.93, 0.22, 0.82, 0.93], [0.50, 0.93, 0.22, 0.82, 0.93], [1.41, 0.93, 0.22, 0.82, 0.94], [2.00, 0.91, 0.24, 0.82, 0.95],
      [2.28, 0.86, 0.28, 0.80, 0.93], [2.36, 0.82, 0.32, 0.78, 0.90],
    ],
    cabin: [
      [-0.95, 0.82, 0.78, 0.92], [-0.78, 0.82, 0.74, 1.12], [-0.50, 0.82, 0.70, 1.30], [-0.22, 0.82, 0.68, 1.40],
      [0.50, 0.82, 0.68, 1.42], [0.95, 0.82, 0.67, 1.40], [1.18, 0.82, 0.65, 1.30], [1.42, 0.82, 0.62, 1.12], [1.58, 0.82, 0.60, 0.95],
    ],
    windows: [[-0.62, 0.34], [0.50, 1.22]], windshield: [-0.93, -0.3, 0.84], backlight: [1.0, 1.55, 0.8],
    crown: [0.9, 0.02], paint: 0x1b2a3a, wheel: "star",
    addOns: { spoiler: "boot", skirts: "skirt", splitter: true, exhaust: { y: 0.27, x: [-0.55, 0.55], r: 0.04 }, fin: true },
    detail(k) {
      const { m, L, add, box } = k;
      for (const s of [-1, 1]) {
        // Rectangular headlamp in a chrome frame.
        add(box(0.38, 0.16, 0.05), m.chrome, s * 0.6, 0.66, -L + 0.02);
        add(box(0.34, 0.12, 0.05), m.dark, s * 0.6, 0.66, -L + 0.018);
        add(box(0.3, 0.09, 0.03), m.headLens, s * 0.6, 0.66, -L - 0.006);
        // Wraparound tail lamp.
        add(box(0.4, 0.13, 0.05), m.dark, s * 0.66, 0.82, L - 0.015);
        add(box(0.36, 0.1, 0.03), m.tail, s * 0.66, 0.82, L + 0.008);
        add(box(0.05, 0.1, 0.3), m.tail, s * 0.86, 0.82, L - 0.2);
        add(box(0.1, 0.045, 0.02), m.reverse, s * 0.33, 0.58, L + 0.006);
        add(box(0.012, 0.02, 2.0), m.chrome, s * 0.932, 0.64, 0);              // chrome side strip
        add(box(0.02, 0.03, 0.13), m.chrome, s * 0.932, 0.84, 0.0);            // handles
        add(box(0.02, 0.03, 0.13), m.chrome, s * 0.932, 0.84, 0.95);
        add(box(0.012, 0.5, 0.012), m.dark, s * 0.931, 0.6, 0.42);             // door shut lines
        add(box(0.012, 0.5, 0.012), m.dark, s * 0.931, 0.6, -0.62);
      }
      add(box(0.5, 0.15, 0.04), m.chrome, 0, 0.66, -L + 0.012);               // grille surround
      for (let i = -3; i <= 3; i++) add(box(0.012, 0.13, 0.03), m.dark, i * 0.065, 0.66, -L - 0.005);
      add(box(0.12, 0.04, 0.04), m.chrome, 0, 0.77, -L + 0.0);                // badge bar
      add(box(1.8, 0.09, 0.08), m.chrome, 0, 0.4, -L + 0.0);                  // front bumper
      add(box(1.82, 0.09, 0.08), m.chrome, 0, 0.42, L - 0.0);                 // rear bumper
      add(box(1.26, 0.04, 0.02), m.chrome, 0, 0.82, L + 0.004);               // tail chrome bar
      k.plate(1, 0.62, 0.5); k.plate(-1, 0.4, 0.46);
      add(box(1.1, 0.02, 0.04), m.dark, 0, 0.93, 1.6);                        // trunk shut line
      if (!k.on("exhaust")) k.tip(-0.55, 0.27, 0.04, L - 0.02);
      if (!k.on("sharkFin")) add(k.tube(k.V(0.86, 0.94, 1.7), k.V(0.86, 1.4, 1.74), 0.005), m.metal); // fender antenna
      k.mirrors(-0.64, 0.98, 0.84, m.chrome);
      add(box(1.0, 0.012, 0.012), m.dark, 0, 0.935, -0.97);                    // hood shut line
    },
  });
}
