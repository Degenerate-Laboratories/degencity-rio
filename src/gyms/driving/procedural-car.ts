// The race-view (CarView) adapter for a code-modelled car: it wraps the framework-free arrays from car-geometry.ts in
// three/webgpu geometry and returns a CarKit, so CarView treats the Jaguar exactly like a car loaded from a GLB —
// recolouring `paint_*` to the driver's colour, darkening `glass_*`, and adding the lamps, under-glow and exhaust.
import * as THREE from "three/webgpu";
import type { CarSpec } from "../../drive/cars";
import type { CarKit } from "./carview";
import { buildImperial } from "./cars/imperial";
import { buildCopa } from "./cars/copa";
import { buildRua } from "./cars/rua";
import { buildNinho } from "./cars/ninho";
import { buildGarra } from "./cars/garra";
import { buildBarca } from "./cars/barca";
import { buildPerua } from "./cars/perua";
import { JAGUAR, bikeModels, bodyMesh, bodyParts, designOf, detailMounts, glassMesh, lampMounts, proceduralModels, type CarDesign, type MeshData, type PartBox, type PartFlags } from "./car-geometry";

export { proceduralModels, bikeModels };

/** A wheel rim style the shop offers. */
export type WheelStyle = "star" | "stock" | "mesh" | "split" | "turbine";
/** A per-car look layered over a model's base CarDesign: which optional parts are on, the rim style, the tail-lamp
 *  colour and the body paint. The race view and the shop preview both build from this; traffic ignores it for now. */
export interface CarLook { parts?: Partial<PartFlags>; wheel?: WheelStyle; lamp?: number; paint?: number }

/** A dark resting colour for a lit lens: the emissive colour scaled down so the unlit lamp reads as deep, not black. */
function dim(hex: number, f = 0.28) {
  return (Math.round((hex >> 16 & 255) * f) << 16) | (Math.round((hex >> 8 & 255) * f) << 8) | Math.round((hex & 255) * f);
}

function geometry(data: MeshData): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(data.normals, 3));
  geo.setIndex(new THREE.BufferAttribute(data.index, 1));
  return geo;
}

/** The "mesh" rim: one multi-spoke wheel (the Imperial's) rolling about X with its face toward +X (CarView mirrors it for the left side). */
function buildMeshWheel(spec: CarSpec): THREE.Object3D {
  const R = spec.wheelR, w = 0.235, g = new THREE.Group();
  const rubber = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.93 });
  const alloy = new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.28, metalness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.6, metalness: 0.4 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x6d7076, roughness: 0.5, metalness: 0.8 });
  // Tyre: a lathed profile with a round shoulder (x = radius, y = axial), then laid along X.
  const rim = R * 0.68, h = w / 2;
  const prof = [[rim, -h * 0.9], [R * 0.78, -h], [R * 0.93, -h * 0.97], [R * 0.995, -h * 0.72], [R, -h * 0.3], [R, h * 0.3], [R * 0.995, h * 0.72], [R * 0.93, h * 0.97], [R * 0.78, h], [rim, h * 0.9]];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 32).rotateZ(-Math.PI / 2), rubber));
  // Rim barrel (dark well) and outer lip.
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(rim, rim, w * 0.8, 32).rotateZ(Math.PI / 2), dark));
  const face = h - 0.035;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rim * 0.98, 0.011, 8, 40).rotateY(Math.PI / 2), alloy);
  lip.position.x = h * 0.92; g.add(lip);
  // Brake disc and caliper behind the spokes.
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.5, R * 0.5, 0.022, 28).rotateZ(Math.PI / 2), iron);
  disc.position.x = h - 0.09; g.add(disc);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.17), new THREE.MeshStandardMaterial({ color: 0xa3141a, roughness: 0.4, metalness: 0.4 }));
  caliper.position.set(h - 0.085, R * 0.4, 0.0); g.add(caliper);
  // Ten slim spokes in five twin pairs, slightly dished; hub cap with five lugs.
  const spokeLen = rim * 0.88 - R * 0.1;
  for (let i = 0; i < 10; i++) {
    const pair = Math.floor(i / 2), a = pair * Math.PI * 2 / 5 + (i % 2 ? 0.17 : -0.17);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.022, spokeLen, 0.036), alloy);
    const rad = R * 0.1 + spokeLen / 2;
    spoke.position.set(face - 0.01 - (i % 2) * 0.004, Math.cos(a) * rad, Math.sin(a) * rad);
    spoke.rotation.x = a; g.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.17, R * 0.17, 0.05, 24).rotateZ(Math.PI / 2), alloy);
  hub.position.x = face; g.add(hub);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6).rotateZ(Math.PI / 2), dark);
    lug.position.set(face + 0.027, Math.cos(a) * R * 0.11, Math.sin(a) * R * 0.11); g.add(lug);
  }
  return g;
}

/** Shared dished-alloy body for the 3D rims: lathed tyre, dark barrel well, outer lip, brake disc and red caliper.
 *  Same conventions as buildMeshWheel: centred, rolling about X, face toward +X. Each style adds its spokes and hub. */
function wheelBase(spec: CarSpec, lipColor = 0xb9bec6) {
  const R = spec.wheelR, w = 0.235, h = w / 2, rim = R * 0.68, g = new THREE.Group();
  const m = (color: number, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mats = { rubber: m(0x111216, 0.93, 0), alloy: m(0xb9bec6, 0.28, 0.9), chrome: m(0xdfe3ea, 0.12, 1), dark: m(0x14161b, 0.6, 0.4), iron: m(0x6d7076, 0.5, 0.8), lip: m(lipColor, 0.2, 0.95) };
  const prof = [[rim, -h * 0.9], [R * 0.78, -h], [R * 0.93, -h * 0.97], [R * 0.995, -h * 0.72], [R, -h * 0.3], [R, h * 0.3], [R * 0.995, h * 0.72], [R * 0.93, h * 0.97], [R * 0.78, h], [rim, h * 0.9]];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 40).rotateZ(-Math.PI / 2), mats.rubber));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(rim, rim, w * 0.8, 36).rotateZ(Math.PI / 2), mats.dark));
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rim * 0.98, 0.013, 8, 44).rotateY(Math.PI / 2), mats.lip);
  lip.position.x = h * 0.92; g.add(lip);
  // A second, slimmer bead just inside the lip gives the barrel its stepped deep-dish edge.
  const step = new THREE.Mesh(new THREE.TorusGeometry(rim * 0.9, 0.008, 6, 40).rotateY(Math.PI / 2), mats.alloy);
  step.position.x = h * 0.7; g.add(step);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.5, R * 0.5, 0.022, 32).rotateZ(Math.PI / 2), mats.iron);
  disc.position.x = h - 0.09; g.add(disc);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.17), m(0xa3141a, 0.4, 0.4));
  caliper.position.set(h - 0.085, R * 0.4, 0); g.add(caliper);
  return { g, R, h, rim, face: h - 0.035, mats };
}

/** A flat-sided tapered spoke blank (3D, bevelled): runs along +Y from the origin, `w0` wide at the hub end and `w1` at
 *  the rim end, `depth` thick along X. */
function taperSpoke(len: number, w0: number, w1: number, depth: number): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(-w0 / 2, 0); sh.lineTo(w0 / 2, 0); sh.lineTo(w1 / 2, len); sh.lineTo(-w1 / 2, len); sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, steps: 1 })
    .translate(0, 0, -depth / 2).rotateY(Math.PI / 2);
}

/** A lugged hub: a stepped boss, a centre cap and five lug nuts around it. */
function wheelHub(g: THREE.Group, x: number, R: number, boss: THREE.Material, cap: THREE.Material, lugMat: THREE.Material) {
  const boss1 = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.2, R * 0.23, 0.05, 28).rotateZ(Math.PI / 2), boss);
  boss1.position.x = x; g.add(boss1);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.09, R * 0.1, 0.03, 20).rotateZ(Math.PI / 2), cap);
  c.position.x = x + 0.035; g.add(c);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 + Math.PI / 5;
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.024, 6).rotateZ(Math.PI / 2), lugMat);
    lug.position.set(x + 0.03, Math.cos(a) * R * 0.15, Math.sin(a) * R * 0.15); g.add(lug);
  }
}

/** The "star" rim: five chunky tapered 3D spokes that widen toward the lip, each with a dark inlay groove and dished
 *  from a recessed hub out to the barrel: a muscle-car deep-dish alloy. */
function buildStarWheel(spec: CarSpec): THREE.Object3D {
  const { g, R, rim, face, mats } = wheelBase(spec);
  const r0 = R * 0.13, len = rim * 0.93 - r0, dish = 0.055;
  const tilt = Math.atan2(dish, len);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const arm = new THREE.Group(); arm.rotation.x = a;
    const spoke = new THREE.Mesh(taperSpoke(len, R * 0.11, R * 0.2, 0.04), mats.alloy);
    spoke.position.set(face - dish - 0.005, r0, 0); spoke.rotation.z = -tilt; arm.add(spoke);
    const groove = new THREE.Mesh(taperSpoke(len * 0.78, R * 0.035, R * 0.07, 0.046), mats.dark);
    groove.position.set(face - dish + 0.002, r0 + len * 0.1, 0); groove.rotation.z = -tilt; arm.add(groove);
    g.add(arm);
  }
  wheelHub(g, face - dish, R, mats.alloy, mats.chrome, mats.dark);
  return g;
}

/** The "split" rim: a fine web of ten twin-spoke pairs in satin bronze, tied by a mid-ring, with a chrome lip. */
function buildSplitWheel(spec: CarSpec): THREE.Object3D {
  const bronze = 0xb07a3c;
  const { g, R, rim, face, mats } = wheelBase(spec, 0xdfe3ea);
  const gold = new THREE.MeshStandardMaterial({ color: bronze, roughness: 0.3, metalness: 0.92 });
  const r0 = R * 0.12, len = rim * 0.92 - r0, dish = 0.03, tilt = Math.atan2(dish, len);
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(i / 2) * Math.PI * 2 / 10 + (i % 2 ? 0.1 : -0.1);
    const arm = new THREE.Group(); arm.rotation.x = a;
    const spoke = new THREE.Mesh(taperSpoke(len, R * 0.05, R * 0.03, 0.022), gold);
    spoke.position.set(face - dish - 0.012, r0, 0); spoke.rotation.z = -tilt; arm.add(spoke);
    g.add(arm);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(rim * 0.55, 0.012, 8, 48).rotateY(Math.PI / 2), gold);
  ring.position.x = face - dish * 0.5 - 0.012; g.add(ring);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.22, R * 0.22, 0.03, 28).rotateZ(Math.PI / 2), mats.dark);
  inner.position.x = face - dish - 0.025; g.add(inner);
  wheelHub(g, face - dish, R, gold, mats.chrome, mats.chrome);
  return g;
}

/** The "turbine" rim: nine curved blade spokes swept in one direction like a turbine, in gunmetal with a chrome lip,
 *  over a dark dished back-plate so the blades read against depth. */
function buildTurbineWheel(spec: CarSpec): THREE.Object3D {
  const { g, R, rim, face, mats } = wheelBase(spec, 0xe8ebf0);
  const gun = new THREE.MeshStandardMaterial({ color: 0x3a3e46, roughness: 0.25, metalness: 0.95 });
  const dish = 0.04, n = 9, r0 = R * 0.12, r1 = rim * 0.94, swirl = 0.85;
  const back = new THREE.Mesh(new THREE.CylinderGeometry(rim * 0.95, R * 0.2, 0.02, 36).rotateZ(Math.PI / 2), mats.dark);
  back.position.x = face - dish - 0.03; g.add(back);
  // One blade outline: centre line sweeps `swirl` radians while the blade fans from slim at the hub to wide at the lip.
  const left: THREE.Vector2[] = [], right: THREE.Vector2[] = [], steps = 10;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps, rad = r0 + (r1 - r0) * t, th = swirl * t * t + 0.0, half = (R * 0.025 + R * 0.05 * t) / rad;
    left.push(new THREE.Vector2(Math.sin(th - half) * rad, Math.cos(th - half) * rad));
    right.push(new THREE.Vector2(Math.sin(th + half) * rad, Math.cos(th + half) * rad));
  }
  const sh = new THREE.Shape([...left, ...right.reverse()]);
  const blade = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1, steps: 1 })
    .translate(0, 0, -0.02).rotateY(Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(blade, gun);
    m.rotation.x = i * Math.PI * 2 / n; m.position.x = face - dish; g.add(m);
  }
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(rim * 0.94, 0.012, 8, 48).rotateY(Math.PI / 2), mats.chrome);
  ringMesh.position.x = face - dish + 0.012; g.add(ringMesh);
  wheelHub(g, face - dish, R, gun, mats.chrome, mats.dark);
  return g;
}

/** One wheel: a dark tyre with a steel rim, centred on the origin and rolling about X. The rim is the chosen style —
 *  a dished five-spoke star, a fine twin-spoke bronze web, a swirled turbine, the multi-spoke mesh, or a plain steel dish. */
export function buildWheel(spec: CarSpec, style: WheelStyle = "star"): THREE.Object3D {
  if (style === "mesh") return buildMeshWheel(spec);
  if (style === "star") return buildStarWheel(spec);
  if (style === "split") return buildSplitWheel(spec);
  if (style === "turbine") return buildTurbineWheel(spec);
  const r = spec.wheelR, w = 0.235, wheel = new THREE.Group();
  const rubber = new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.92, metalness: 0.0 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0ab, roughness: 0.3, metalness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171d, roughness: 0.6, metalness: 0.4 });
  const half = w / 2;
  // Tyre: a lathed cross-section with rounded tread shoulders and a real sidewall, revolved 48 ways — not a
  // hard-edged 24-sided cylinder — so it reads as rubber under close zoo inspection instead of a faceted drum.
  const tyre = [
    new THREE.Vector2(r * 0.66, -half), new THREE.Vector2(r * 0.92, -half),
    new THREE.Vector2(r, -half * 0.66), new THREE.Vector2(r, half * 0.66),
    new THREE.Vector2(r * 0.92, half), new THREE.Vector2(r * 0.66, half),
  ];
  wheel.add(new THREE.Mesh(new THREE.LatheGeometry(tyre, 48).rotateZ(Math.PI / 2), rubber));
  // A steel rim barrel inside the tyre gives the wheel a real lip and depth instead of a flat face.
  wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.82, w * 0.74, 48, 1, true).rotateZ(Math.PI / 2), steel));
  const face = half + 0.001;
  // A dark dished face set back behind the rim so the spokes read against depth.
  const back = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.82, 0.02, 48).rotateZ(Math.PI / 2), dark);
  back.position.x = face - 0.08; wheel.add(back);
  if (style === "stock") {
    // A plain steel dish with five dark lightening holes — reads as a hubcap. Sat proud of the tyre cap (x≈face+0.015
    // outer) so the tyre's own end face does not hide it; the holes punch through its front.
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.78, 0.04, 48).rotateZ(Math.PI / 2), steel);
    dish.position.x = face + 0.005; wheel.add(dish);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.13, r * 0.13, 0.05, 20).rotateZ(Math.PI / 2), dark);
      hole.position.set(face + 0.02, Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46); wheel.add(hole);
    }
  }
  // Centre cap with five lug screws.
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.03, 24).rotateZ(Math.PI / 2), steel);
  cap.position.x = face + 0.05; wheel.add(cap);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 6).rotateZ(Math.PI / 2), steel);
    lug.position.set(face + 0.04, Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24); wheel.add(lug);
  }
  // Bolt-hole ring on the rim lip.
  for (let i = 0; i < 18; i++) {
    const a = i * Math.PI * 2 / 18;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.045, 6).rotateZ(Math.PI / 2), dark);
    bolt.position.set(face + 0.005, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); wheel.add(bolt);
  }
  return wheel;
}

/**
 * A low cyberpunk street bike (the Braba), code-modelled like the cars so the shop can show and paint it: one big
 * enclosed front wheel, a smaller rear under a cowl, an angular painted fairing/tank, a stepped seat with a raised
 * back, fork, bars and lamps. The two wheels are baked into the chassis (no separate steered wheel), so the preview
 * renders it as one group. The painted parts take the "paint_body" material, so the shop's paint applies as on a car.
 */
export function buildProceduralBike(_spec: CarSpec, look?: CarLook): CarKit {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ name: "paint_body", color: look?.paint ?? 0xc62828, roughness: 0.3, metalness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x17191f, roughness: 0.5, metalness: 0.5 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.95 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.2, metalness: 0.95 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xedc75a, roughness: 0.4 });
  const lampC = look?.lamp ?? 0xff2410;
  const lamp = new THREE.MeshStandardMaterial({ color: dim(lampC, 0.4), emissive: lampC, emissiveIntensity: 0.6 });
  // The headlight is always a warm white; only the tail light takes the shop's tail-lamp colour.
  const head = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xfff1d6, emissiveIntensity: 0.6 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rot?: [number, number, number]) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); g.add(m);
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const wheel = (r: number, w: number) => new THREE.CylinderGeometry(r, r, w, 24).rotateZ(Math.PI / 2);
  const disc = (r: number, w: number) => new THREE.CylinderGeometry(r, r, w, 16).rotateZ(Math.PI / 2);

  // Long, low stance: a big front wheel set well ahead, a small rear tucked behind.
  const Rf = 0.55, fz = -0.92, Rr = 0.33, rz = 0.92;

  // Front wheel: tyre, dark inner, chrome hub + rim ring, a clean painted half-fender over the top, "07" plate.
  add(wheel(Rf, 0.14), tyre, 0, Rf, fz);
  add(disc(Rf * 0.58, 0.15), dark, 0, Rf, fz);
  add(disc(Rf * 0.2, 0.19), chrome, 0, Rf, fz);
  add(new THREE.TorusGeometry(Rf * 0.86, 0.028, 8, 30), chrome, 0.075, Rf, fz, [0, Math.PI / 2, 0]);
  add(new THREE.TorusGeometry(Rf + 0.05, 0.09, 10, 26, Math.PI * 1.05), paint, 0, Rf, fz, [0, Math.PI / 2, -0.25]);
  add(box(0.012, 0.22, 0.15), accent, 0.08, Rf + 0.04, fz);

  // Rear wheel: tyre, dark inner, chrome hub.
  add(wheel(Rr, 0.15), tyre, 0, Rr, rz);
  add(disc(Rr * 0.58, 0.16), dark, 0, Rr, rz);
  add(disc(Rr * 0.2, 0.18), chrome, 0, Rr, rz);

  // Body: one long low spine down the middle, a tank hump, a front fairing wedge to the fork, a rear cowl, a hazard.
  add(box(0.24, 0.16, 1.7), paint, 0, 0.46, 0.0, [-0.03, 0, 0]);
  add(box(0.28, 0.17, 0.72), paint, 0, 0.58, -0.08);
  add(box(0.26, 0.6, 0.5), paint, 0, 0.42, -0.5, [0.55, 0, 0]);
  add(box(0.26, 0.4, 0.78), paint, 0, Rr + 0.2, rz - 0.02);
  add(new THREE.CircleGeometry(0.065, 3), accent, 0, 0.67, -0.2, [-Math.PI / 2 + 0.25, Math.PI, 0]);

  // Fork stanchions, handlebar + grips, headlight.
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.028, 0.028, 0.82, 10), chrome, s * 0.09, 0.5, -0.62, [0.62, 0, 0]);
  add(box(0.52, 0.05, 0.06), dark, 0, 0.74, -0.52);
  for (const s of [-1, 1]) add(box(0.06, 0.05, 0.18), dark, s * 0.25, 0.72, -0.6);
  add(box(0.16, 0.1, 0.06), head, 0, 0.56, -1.12);

  // Low seat + a tall angled backrest (the bike's signature), tail light, a low exhaust on the right.
  add(box(0.26, 0.08, 0.5), dark, 0, 0.5, 0.42);
  add(box(0.3, 0.5, 0.11), paint, 0, 0.78, 0.8, [-0.18, 0, 0]);
  add(box(0.16, 0.06, 0.05), lamp, 0, 0.5, 1.26);
  add(new THREE.CylinderGeometry(0.038, 0.042, 0.7, 12), chrome, 0.16, 0.44, 0.35, [Math.PI / 2 - 0.08, 0, 0]);

  return { chassis: g };
}

/** Models fitted with the 10-spoke mesh rim (a shop "stock" choice still wins). */
const MESH_WHEEL_MODELS = new Set(["copa", "jaguar", "garra"]);

/** Build the painted shell, the glazing and one wheel for a code-modelled car (the Jaguar today). */
export function buildProceduralCar(spec: CarSpec, look?: CarLook): CarKit {
  if (bikeModels.has(spec.model)) return buildProceduralBike(spec, look);
  if (spec.model === "imperial") return buildImperial(spec, look);
  if (spec.model === "ninho") return buildNinho(spec, look);
  // The bespoke high-detail bodies (cars/*.ts); the generic CarDesign path below stays for the Jaguar.
  const detailed = { copa: buildCopa, rua: buildRua, garra: buildGarra, barca: buildBarca, perua: buildPerua }[spec.model as "copa"];
  if (detailed) return detailed(spec, look);
  const base: CarDesign = designOf(spec.model) ?? JAGUAR;
  // Layer the chosen parts over the model's defaults (the shop toggles them); leave the base untouched when no look.
  const design: CarDesign = look?.parts ? { ...base, parts: { ...base.parts, ...look.parts } } : base;
  const chassis = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ name: "paint_body", color: look?.paint ?? 0x1c2026, roughness: 0.35, metalness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ name: "glass_cabin", color: 0x0c0f16, roughness: 0.05, metalness: 0.9 });
  const trim = new THREE.MeshStandardMaterial({ name: "trim", color: 0x0d0e11, roughness: 0.5, metalness: 0.4 });
  const plateMat = new THREE.MeshStandardMaterial({ name: "plate", color: 0xdfe3e8, roughness: 0.6, metalness: 0.1 });
  const chromeMat = new THREE.MeshStandardMaterial({ name: "pipe", color: 0xc9ccd2, roughness: 0.25, metalness: 0.95 });
  chassis.add(new THREE.Mesh(geometry(bodyMesh(design)), paint));
  chassis.add(new THREE.Mesh(geometry(glassMesh(design)), glass));
  // The exterior parts catalogue, each group on its own material. `body` takes the driver's paint; the rest are trim,
  // chrome and the light number plates. A part is present only if the design turned its flag on.
  const addBox = (b: PartBox, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b[0], b[1], b[2]), mat); m.position.set(b[3], b[4], b[5]); chassis.add(m);
  };
  const parts = bodyParts(design);
  for (const b of parts.dark) addBox(b, trim);
  for (const b of parts.chrome) addBox(b, chromeMat);
  for (const b of parts.plate) addBox(b, plateMat);
  for (const b of parts.body) addBox(b, paint);
  // Recessed lamps the car carries itself: a dark housing with a lit lens. CarView adds the glow flares over them.
  const headLens = new THREE.MeshStandardMaterial({ name: "lamp-head", color: 0xfff1d6, emissive: 0xfff1d6, emissiveIntensity: 1.1, roughness: 0.25 });
  // Base is a dark resting tail (dim red); CarView drives emissiveIntensity up under braking so the bar visibly glows.
  const tailColor = look?.lamp ?? 0xff2410;
  const tailLens = new THREE.MeshStandardMaterial({ name: "lamp-tail", color: dim(tailColor), emissive: tailColor, emissiveIntensity: 0.18, roughness: 0.3 });
  const mounts = lampMounts(design);
  for (const m of mounts.head) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.06), trim); housing.position.set(m.x, m.y, m.z); chassis.add(housing);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.03), headLens); lens.position.set(m.x, m.y, m.z - 0.05); chassis.add(lens);
  }
  // A continuous tail light-bar across the rear, like the skill's reference car.
  const bar = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.74, 0.09, 0.04), tailLens);
  bar.position.set(0, mounts.tail[0].y, mounts.tail[0].z + 0.04); chassis.add(bar);
  for (const m of mounts.tail) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.05), trim); housing.position.set(m.x, m.y, m.z); chassis.add(housing);
  }
  // White reverse lamps inboard under the tail bar; CarView lights them only in reverse (named for that drive).
  const reverseLens = new THREE.MeshStandardMaterial({ name: "lamp-reverse", color: 0xf4f6ff, emissive: 0xf4f6ff, emissiveIntensity: 0, roughness: 0.3 });
  for (const s of [-1, 1]) {
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.035), reverseLens);
    rl.position.set(s * spec.width * 0.2, mounts.tail[0].y - 0.11, mounts.tail[0].z + 0.04); chassis.add(rl);
  }
  // Detail trim: a painted roof over the glass (windows + roof, not a bubble), door mirrors, and exhaust tips —
  // each present only if the design's flag is on (detailMounts returns empty / undefined when it is off).
  const dm = detailMounts(design);
  if (dm.roof) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(dm.roof.w, 0.06, dm.roof.d), paint); roof.position.set(0, dm.roof.y, dm.roof.z); chassis.add(roof);
  }
  for (const m of dm.mirror) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.08), trim); stalk.position.set(m.x + m.side * 0.05, m.y, m.z); chassis.add(stalk);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.14), trim); head.position.set(m.x + m.side * 0.11, m.y + 0.03, m.z); chassis.add(head);
  }
  for (const m of dm.exhaust) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12).rotateX(Math.PI / 2), chromeMat);
    pipe.position.set(m.x, m.y, m.z + 0.04); chassis.add(pipe);
  }
  return { chassis, wheel: buildWheel(spec, MESH_WHEEL_MODELS.has(spec.model) && look?.wheel !== "stock" ? "mesh" : look?.wheel) };
}
