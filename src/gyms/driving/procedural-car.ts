// The race-view (CarView) adapter for a code-modelled car: it wraps the framework-free arrays from car-geometry.ts in
// three/webgpu geometry and returns a CarKit, so CarView treats the Jaguar exactly like a car loaded from a GLB —
// recolouring `paint_*` to the driver's colour, darkening `glass_*`, and adding the lamps, under-glow and exhaust.
import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { CarSpec } from "../../drive/cars";
import type { CarKit } from "./carview";
import type { GlassTint, PaintFinish } from "./car-finish";
import { buildBrake } from "./brakes";
import { buildImperial } from "./cars/imperial";
import { buildCopa } from "./cars/copa";
import { buildRua } from "./cars/rua";
import { buildNinho } from "./cars/ninho";
import { buildGarra } from "./cars/garra";
import { buildBarca } from "./cars/barca";
import { buildPerua } from "./cars/perua";
import { buildCavalaque } from "./cars/cavalaque";
import { buildSombra } from "./cars/sombra";
import { JAGUAR, bikeModels, bodyMesh, bodyParts, designOf, detailMounts, glassMesh, lampMounts, proceduralModels, type CarDesign, type MeshData, type PartBox, type PartFlags } from "./car-geometry";

export { proceduralModels, bikeModels };

/** A wheel rim style the shop offers. */
export type WheelStyle = "star" | "stock" | "mesh" | "split" | "turbine";
/** A per-car look layered over a model's base CarDesign: which optional parts are on, the rim style, the tail-lamp
 *  colour and the body paint. The race view and the shop preview both build from this; traffic ignores it for now. */
export interface CarLook {
  parts?: Partial<PartFlags>; wheel?: WheelStyle; lamp?: number; paint?: number;
  /** Paint finish and window tint (car-finish.ts), applied by CarView and the garage preview alike. */
  finish?: PaintFinish; tint?: GlassTint;
  /** Engine stage id (car-shop-catalog ENGINES); the fleet scales the car's power from it when it spawns. */
  engine?: string;
  /** Brake stage id (brakes.ts / car-shop-catalog BRAKES) and caliper colour: the fitted disc and caliper, and the
   *  fleet scales the car's braking from the stage when it spawns. */
  brakes?: string; caliper?: number;
}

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

/** The "mesh" rim, now a Y-spoke: five spokes leave the hub and fork halfway into two slim branches that meet the lip,
 *  so ten openings show the brake behind. Bright machined faces on satin-silver spokes, a polished stepped lip. Rolling
 *  about X with its face toward +X (CarView mirrors it for the left side). */
function buildMeshWheel(spec: CarSpec): THREE.Object3D {
  const { g, R, rim, face, mats } = wheelBase(spec);
  const satin = new THREE.MeshStandardMaterial({ color: 0x9da3ab, roughness: 0.38, metalness: 0.88 });
  const cut = new THREE.MeshStandardMaterial({ color: 0xeef1f5, roughness: 0.12, metalness: 1 });
  const r0 = R * 0.14, fork = rim * 0.46, dish = 0.035, tip = rim * 0.95;
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5, arm = new THREE.Group(); arm.rotation.x = a;
    // Trunk: hub to the fork, dished back toward the brake.
    const trunk = new THREE.Mesh(taperSpoke(fork - r0, R * 0.13, R * 0.1, 0.034), satin);
    trunk.position.set(face - dish, r0, 0); trunk.rotation.z = -Math.atan2(dish * 0.5, fork - r0); arm.add(trunk);
    const trunkCut = new THREE.Mesh(taperSpoke((fork - r0) * 0.9, R * 0.05, R * 0.035, 0.038), cut);
    trunkCut.position.set(face - dish + 0.003, r0 + (fork - r0) * 0.05, 0); trunkCut.rotation.z = -Math.atan2(dish * 0.5, fork - r0); arm.add(trunkCut);
    // Branches: from the fork out to the lip at ±0.2 rad, each with its own machined line.
    for (const side of [-1, 1]) {
      const end = new THREE.Vector2(Math.sin(side * 0.2) * tip, Math.cos(side * 0.2) * tip), start = new THREE.Vector2(0, fork);
      const len = end.distanceTo(start), lean = Math.atan2(end.x - start.x, end.y - start.y);
      const branch = new THREE.Group(); branch.position.set(face - dish * 0.55, fork, 0); branch.rotation.x = -lean;
      const b = new THREE.Mesh(taperSpoke(len, R * 0.075, R * 0.05, 0.03), satin); b.rotation.z = -Math.atan2(dish * 0.5, len); branch.add(b);
      const bc = new THREE.Mesh(taperSpoke(len * 0.88, R * 0.025, R * 0.018, 0.034), cut); bc.position.y = len * 0.05; bc.rotation.z = -Math.atan2(dish * 0.5, len); branch.add(bc);
      arm.add(branch);
    }
    g.add(arm);
  }
  wheelHub(g, face - dish, R, satin, mats.chrome, mats.dark);
  return g;
}

/** Shared dished-alloy body for the 3D rims: a lathed tyre, an open barrel with a dark inner wall far behind the
 *  brake (so the disc and caliper read through the spokes while the car's body never shows through), a polished
 *  stepped lip with a machined face, and a valve stem. Same conventions as every rim: centred, rolling about X, face
 *  toward +X. Each style adds its spokes and hub; brakes come from brakes.ts. */
function wheelBase(spec: CarSpec, lipColor = 0xb9bec6) {
  const R = spec.wheelR, w = 0.235, h = w / 2, rim = R * 0.68, g = new THREE.Group();
  const m = (color: number, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mats = { rubber: m(0x111216, 0.93, 0), alloy: m(0xb9bec6, 0.28, 0.9), chrome: m(0xdfe3ea, 0.12, 1), dark: m(0x14161b, 0.6, 0.4), lip: m(lipColor, 0.2, 0.95) };
  const prof = [[rim, -h * 0.9], [R * 0.78, -h], [R * 0.93, -h * 0.97], [R * 0.995, -h * 0.72], [R, -h * 0.3], [R, h * 0.3], [R * 0.995, h * 0.72], [R * 0.93, h * 0.97], [R * 0.78, h], [rim, h * 0.9]];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 40).rotateZ(-Math.PI / 2), mats.rubber));
  // Open barrel (no end caps) seen from inside, and a dark wall at its back, well behind the disc.
  const well = m(0x1b1d22, 0.55, 0.6); well.side = THREE.DoubleSide;
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(rim, rim, w * 0.8, 36, 1, true).rotateZ(Math.PI / 2), well));
  const wall = new THREE.Mesh(new THREE.CircleGeometry(rim, 36).rotateY(Math.PI / 2), mats.dark);
  wall.position.x = -h * 0.78; g.add(wall);
  // Polished lip: a rolled bead, a flat machined step face, and a slimmer inner bead for the deep-dish edge.
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rim * 0.98, 0.013, 8, 48).rotateY(Math.PI / 2), mats.lip);
  lip.position.x = h * 0.92; g.add(lip);
  const stepFace = new THREE.Mesh(new THREE.RingGeometry(rim * 0.86, rim * 0.97, 48).rotateY(Math.PI / 2), mats.lip);
  stepFace.position.x = h * 0.86; g.add(stepFace);
  const step = new THREE.Mesh(new THREE.TorusGeometry(rim * 0.86, 0.007, 6, 44).rotateY(Math.PI / 2), mats.alloy);
  step.position.x = h * 0.84; g.add(step);
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.03, 8).rotateZ(Math.PI / 2), mats.dark);
  valve.position.set(h * 0.86, rim * 0.91, 0); valve.rotation.x = 0.4; g.add(valve);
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

/** A lugged hub: a stepped boss, a centre cap and five lug nuts around it. `badge` paints a ring on the cap. */
function wheelHub(g: THREE.Group, x: number, R: number, boss: THREE.Material, cap: THREE.Material, lugMat: THREE.Material, badge?: number) {
  const boss1 = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.2, R * 0.23, 0.05, 28).rotateZ(Math.PI / 2), boss);
  boss1.position.x = x; g.add(boss1);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.09, R * 0.1, 0.03, 20).rotateZ(Math.PI / 2), cap);
  c.position.x = x + 0.035; g.add(c);
  if (badge !== undefined) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 0.065, R * 0.012, 6, 24).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: badge, roughness: 0.3, metalness: 0.5 }));
    ring.position.x = x + 0.051; g.add(ring);
  }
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

/** The "split" rim: a three-piece forged wheel. Ten fine twin-spoke pairs in satin bronze float in an open centre,
 *  bolted to a polished outer hoop by a ring of thirty chrome assembly bolts, with a bronze-ringed centre cap. */
function buildSplitWheel(spec: CarSpec): THREE.Object3D {
  const bronze = 0xb07a3c;
  const { g, R, rim, face, mats } = wheelBase(spec, 0xe6e9ee);
  const gold = new THREE.MeshStandardMaterial({ color: bronze, roughness: 0.3, metalness: 0.92 });
  const r0 = R * 0.12, len = rim * 0.86 - r0, dish = 0.04, tilt = Math.atan2(dish, len);
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(i / 2) * Math.PI * 2 / 10 + (i % 2 ? 0.075 : -0.075);
    const arm = new THREE.Group(); arm.rotation.x = a;
    const spoke = new THREE.Mesh(taperSpoke(len, R * 0.045, R * 0.026, 0.024), gold);
    spoke.position.set(face - dish - 0.012, r0, 0); spoke.rotation.z = -tilt; arm.add(spoke);
    g.add(arm);
  }
  // The centre section's flange where the spokes meet the hoop, then the bolt circle on the step face.
  const flange = new THREE.Mesh(new THREE.TorusGeometry(rim * 0.86, 0.01, 6, 60).rotateY(Math.PI / 2), gold);
  flange.position.x = face - 0.012; g.add(flange);
  const bolts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * Math.PI * 2;
    bolts.push(new THREE.CylinderGeometry(0.0055, 0.0055, 0.01, 6).rotateZ(Math.PI / 2).translate(face + 0.03, Math.cos(a) * rim * 0.915, Math.sin(a) * rim * 0.915));
  }
  g.add(new THREE.Mesh(mergeGeometries(bolts)!, mats.chrome));
  bolts.forEach(b => b.dispose());
  wheelHub(g, face - dish, R, gold, mats.chrome, mats.chrome, bronze);
  return g;
}

/** The "turbine" rim: seven slim blades swept one way like a turbine, gunmetal with a bright diamond-cut line along each
 *  blade's face, tied at the tips by a chrome ring. Wide windows between the blades show the brake. */
function buildTurbineWheel(spec: CarSpec): THREE.Object3D {
  const { g, R, rim, face, mats } = wheelBase(spec, 0xe8ebf0);
  const gun = new THREE.MeshStandardMaterial({ color: 0x353940, roughness: 0.22, metalness: 0.95 });
  const cut = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.1, metalness: 1 });
  const dish = 0.04, n = 7, r0 = R * 0.13, r1 = rim * 0.93, swirl = 0.95;
  // One blade outline: the centre line sweeps `swirl` radians while the blade fans gently from hub to lip.
  const outline = (w0: number, w1: number) => {
    const left: THREE.Vector2[] = [], right: THREE.Vector2[] = [], steps = 12;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, rad = r0 + (r1 - r0) * t, th = swirl * t * t, half = (w0 + (w1 - w0) * t) / rad;
      left.push(new THREE.Vector2(Math.sin(th - half) * rad, Math.cos(th - half) * rad));
      right.push(new THREE.Vector2(Math.sin(th + half) * rad, Math.cos(th + half) * rad));
    }
    return new THREE.Shape([...left, ...right.reverse()]);
  };
  const blade = new THREE.ExtrudeGeometry(outline(R * 0.035, R * 0.05), { depth: 0.036, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2, steps: 1 })
    .translate(0, 0, -0.018).rotateY(Math.PI / 2);
  const line = new THREE.ExtrudeGeometry(outline(R * 0.009, R * 0.014), { depth: 0.004, bevelEnabled: false })
    .translate(0, 0, -0.002).rotateY(Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n;
    const b = new THREE.Mesh(blade, gun); b.rotation.x = a; b.position.x = face - dish; g.add(b);
    const l = new THREE.Mesh(line, cut); l.rotation.x = a; l.position.x = face - dish + 0.026; g.add(l);
  }
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(rim * 0.93, 0.012, 8, 56).rotateY(Math.PI / 2), mats.chrome);
  ringMesh.position.x = face - dish + 0.012; g.add(ringMesh);
  wheelHub(g, face - dish, R, gun, mats.chrome, mats.dark, 0xffc21a);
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

/** A code-modelled motorbike: dispatches to the bike's own builder (cars/cavalaque.ts, cars/sombra.ts). Both honour the
 *  shop's paint ("paint_body") and tail-lamp colour, and bake their two wheels into the chassis (no separate wheel). */
export function buildProceduralBike(spec: CarSpec, look?: CarLook): CarKit {
  return spec.model === "sombra" ? buildSombra(spec, look) : buildCavalaque(spec, look);
}

/** Models fitted with the 10-spoke mesh rim at the factory (any rim the garage fits wins). */
const MESH_WHEEL_MODELS = new Set(["copa", "jaguar", "garra"]);

/** Build a code-modelled car: its body, glazing and one wheel, plus (cars, not bikes) one brake — a disc for the hub and
 *  a caliper for the upright, at the look's brake stage and caliper colour. */
export function buildProceduralCar(spec: CarSpec, look?: CarLook): CarKit {
  const kit = buildBody(spec, look);
  if (kit.wheel && !bikeModels.has(spec.model)) kit.brake = buildBrake(spec, look?.brakes, look?.caliper);
  return kit;
}

function buildBody(spec: CarSpec, look?: CarLook): CarKit {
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
  return { chassis, wheel: buildWheel(spec, look?.wheel ?? (MESH_WHEEL_MODELS.has(spec.model) ? "mesh" : "star")) };
}
