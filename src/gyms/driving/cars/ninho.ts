// The Ninho: a small, boxy 1990s econobox supermini. Upright greenhouse with thin pillars, one long door a side and a
// small rear quarter window, flat slab flanks with a dark body-side rubbing strip, horizontal headlamps with amber
// corner indicators, a slim slatted grille, black plastic bumpers, wraparound tail clusters and a single exhaust.
// Plain steel hubcaps. Inspired by period city cars; original design, no marques. Built on coachwork.ts.
import * as THREE from "three/webgpu";
import type { CarSpec } from "../../../drive/cars";
import type { CarLook } from "../procedural-car";
import { buildCoach, type CoachKit } from "./coachwork";

export function buildNinho(spec: CarSpec, look?: CarLook): CoachKit {
  return buildCoach(spec, look, {
    length: 3.69, width: 1.55, axleZ: 1.18, tyreR: 0.28, halfTrack: 0.65, belt: 0.90, roof: 1.43,
    body: [
      [-1.845, 0.62, 0.30, 0.58, 0.62], [-1.78, 0.71, 0.25, 0.66, 0.70], [-1.60, 0.755, 0.21, 0.72, 0.76], [-1.18, 0.775, 0.20, 0.76, 0.80],
      [-0.40, 0.775, 0.20, 0.78, 0.82], [0.60, 0.775, 0.20, 0.78, 0.85], [1.18, 0.775, 0.20, 0.78, 0.88], [1.72, 0.765, 0.22, 0.78, 0.90],
      [1.845, 0.74, 0.30, 0.76, 0.88],
    ],
    cabin: [
      [-0.88, 0.70, 0.66, 0.90], [-0.68, 0.70, 0.64, 1.12], [-0.40, 0.70, 0.62, 1.37], [-0.18, 0.70, 0.62, 1.43],
      [0.40, 0.70, 0.62, 1.43], [1.40, 0.70, 0.62, 1.43], [1.72, 0.69, 0.61, 1.40], [1.82, 0.68, 0.60, 1.30],
    ],
    windows: [[-0.42, 0.58], [0.72, 1.52]], windshield: [-0.86, -0.16, 0.8],
    crown: [0.92, 0.02], paint: 0xc0211e, wheel: "stock",
    addOns: { spoiler: "roof", skirts: "skirt", splitter: true, exhaust: { y: 0.27, x: [-0.42, 0.42], r: 0.034 }, fin: true },
    detail(k) {
      const { m, L, add, box } = k;
      const amber = new THREE.MeshStandardMaterial({ name: "lamp-amber", color: 0xffa21a, emissive: 0xff8a00, emissiveIntensity: 0.6, roughness: 0.3 });
      for (const s of [-1, 1]) {
        // Horizontal rectangular headlamp and an amber indicator wrapping the corner.
        add(box(0.34, 0.14, 0.05), m.dark, s * 0.46, 0.62, -L + 0.012);
        add(box(0.3, 0.105, 0.03), m.headLens, s * 0.46, 0.62, -L - 0.004);
        add(box(0.12, 0.07, 0.04), amber, s * 0.69, 0.62, -L + 0.03);
        add(box(0.03, 0.07, 0.1), amber, s * 0.775, 0.62, -L + 0.12);
        // Tall wraparound tail cluster and a reverse lamp in the bumper.
        add(box(0.14, 0.32, 0.06), m.dark, s * 0.66, 0.9, L - 0.03);
        add(box(0.12, 0.28, 0.04), m.tail, s * 0.66, 0.9, L + 0.003);
        add(box(0.03, 0.26, 0.14), m.tail, s * 0.765, 0.9, L - 0.1);
        add(box(0.06, 0.05, 0.02), m.reverse, s * 0.52, 0.44, L + 0.03);
        // Body-side rubbing strip, door handle, shut lines.
        add(box(0.012, 0.07, 2.5), m.dark, s * 0.78, 0.62, -0.05);
        add(box(0.02, 0.025, 0.12), m.dark, s * 0.782, 0.86, 0.45);
        add(box(0.012, 0.52, 0.012), m.dark, s * 0.779, 0.62, -0.38);
        add(box(0.012, 0.52, 0.012), m.dark, s * 0.779, 0.62, 0.62);
      }
      add(box(0.5, 0.1, 0.04), m.dark, 0, 0.6, -L + 0.01);                     // grille surround
      for (let i = 0; i < 3; i++) add(box(0.46, 0.012, 0.012), m.metal, 0, 0.57 + i * 0.034, -L - 0.012); // slats
      add(box(1.52, 0.17, 0.12), m.dark, 0, 0.38, -L + 0.04);                  // front bumper
      add(box(0.9, 0.06, 0.1), m.dark, 0, 0.29, -L + 0.06);                    // lower valance
      add(box(1.54, 0.17, 0.1), m.dark, 0, 0.4, L - 0.03);                     // rear bumper
      k.plate(-1, 0.4, 0.44); k.plate(1, 0.54, 0.44);
      k.endGlass(1.805, 0.93, 1.27, -0.58, 0.58);                              // hatch window
      if (!k.on("rearSpoiler")) add(box(1.18, 0.025, 0.07), m.dark, 0, 1.43, 1.78);   // small tailgate lip
      if (!k.on("exhaust")) k.tip(0.5, 0.27, 0.028, L - 0.02);
      k.mirrors(-0.5, 0.98, 0.7, m.dark);
      add(box(1.1, 0.012, 0.012), m.dark, 0, 0.815, -0.88);                    // hood shut line
    },
  });
}
