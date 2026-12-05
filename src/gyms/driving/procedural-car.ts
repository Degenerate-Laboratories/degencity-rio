// The race-view (CarView) adapter for a code-modelled car: it wraps the framework-free arrays from car-geometry.ts in
// three/webgpu geometry and returns a CarKit, so CarView treats the Jaguar exactly like a car loaded from a GLB —
// recolouring `paint_*` to the driver's colour, darkening `glass_*`, and adding the lamps, under-glow and exhaust.
import * as THREE from "three/webgpu";
import type { CarSpec } from "../../drive/cars";
import type { CarKit } from "./carview";
import { JAGUAR, bikeModels, bodyMesh, bodyParts, designOf, detailMounts, glassMesh, lampMounts, proceduralModels, type CarDesign, type MeshData, type PartBox, type PartFlags } from "./car-geometry";

export { proceduralModels, bikeModels };

/** A wheel rim style the shop offers. */
export type WheelStyle = "star" | "stock";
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

/** One wheel: a dark tyre with a steel rim, centred on the origin and rolling about X. The rim is the chosen style —
 *  the deep-dish five-point star, or a plain lightened steel dish. */
function buildWheel(spec: CarSpec, style: WheelStyle = "star"): THREE.Object3D {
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
  } else {
    // Five-point star spokes, points reaching the rim lip.
    const star = new THREE.Shape(), outer = r * 0.82, inner = r * 0.3;
    for (let i = 0; i < 10; i++) {
      const ang = i * Math.PI / 5 - Math.PI / 2, rad = i % 2 === 0 ? outer : inner;
      const x = Math.cos(ang) * rad, y = Math.sin(ang) * rad;
      i === 0 ? star.moveTo(x, y) : star.lineTo(x, y);
    }
    star.closePath();
    const starMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, steps: 1 }).rotateY(Math.PI / 2), steel);
    starMesh.position.x = face - 0.05; wheel.add(starMesh);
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

/** Build the painted shell, the glazing and one wheel for a code-modelled car (the Jaguar today). */
export function buildProceduralCar(spec: CarSpec, look?: CarLook): CarKit {
  if (bikeModels.has(spec.model)) return buildProceduralBike(spec, look);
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
  return { chassis, wheel: buildWheel(spec, look?.wheel) };
}
