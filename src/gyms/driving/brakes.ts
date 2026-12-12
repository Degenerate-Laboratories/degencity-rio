// Procedural brakes for the code-modelled cars: a disc that spins on the hub and a caliper that rides the upright.
// Built in the same frame as one right-hand wheel (centred on the axle, rolling about X, face toward +X), so CarView and
// the showroom mount them exactly where the rim sits: the disc goes on the spinning hub, the caliper on the steering
// pivot (it follows steering, never the wheel's spin). Each brake stage fits a bigger disc and caliper, and a different
// disc face: plain iron, slotted, drilled-and-slotted, carbon-ceramic.
import * as THREE from "three/webgpu";
import type { CarSpec } from "../../drive/cars";

export type BrakeStage = "stock" | "street" | "sport" | "race";
export interface BrakeKit { disc: THREE.Object3D; caliper: THREE.Object3D }

/** The factory caliper colour (the red the rims used to carry baked in). */
export const FACTORY_CALIPER = 0xa3141a;

/** Disc radius as a fraction of tyre radius, the caliper's size, and the face pattern. Sizes stay inside the rim barrel
 *  (R × 0.68) for every model: the caliper's outer edge reaches at most R × 0.64. */
const KITS: Record<BrakeStage, { disc: number; caliper: number; face: "plain" | "slotted" | "drilled" | "carbon"; bridge: boolean }> = {
  stock: { disc: 0.5, caliper: 1, face: "plain", bridge: false },
  street: { disc: 0.52, caliper: 1.05, face: "slotted", bridge: false },
  sport: { disc: 0.56, caliper: 1.14, face: "drilled", bridge: true },
  race: { disc: 0.58, caliper: 1.2, face: "carbon", bridge: true },
};

const faces = new Map<string, THREE.Texture>();
/** The disc's friction face, drawn once per pattern: iron or carbon, a dark top-hat in the middle, slots or holes. */
function faceTexture(face: string) {
  let t = faces.get(face);
  if (t) return t;
  const size = 256, c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d")!, mid = size / 2;
  const carbon = face === "carbon";
  const ring = g.createRadialGradient(mid, mid, mid * 0.4, mid, mid, mid);
  ring.addColorStop(0, carbon ? "#3a3b3f" : "#8e9298"); ring.addColorStop(0.7, carbon ? "#2b2c30" : "#a7abb1"); ring.addColorStop(1, carbon ? "#1f2023" : "#73777d");
  g.fillStyle = ring; g.beginPath(); g.arc(mid, mid, mid, 0, Math.PI * 2); g.fill();
  if (carbon) { // faint weave under a bronze-tinted friction band
    g.globalAlpha = 0.12; g.fillStyle = "#000";
    for (let i = 0; i < size; i += 8) for (let j = 0; j < size; j += 8) if (((i + j) / 8) % 2) g.fillRect(i, j, 8, 8);
    g.globalAlpha = 0.25; g.strokeStyle = "#8a6a3c"; g.lineWidth = size * 0.14; g.beginPath(); g.arc(mid, mid, mid * 0.74, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;
  }
  g.fillStyle = "#202226"; // slots and holes cut through the face
  if (face === "slotted" || face === "drilled") for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    g.save(); g.translate(mid, mid); g.rotate(a);
    g.beginPath(); g.ellipse(mid * 0.72, 0, mid * 0.2, mid * 0.025, 0.45, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  if (face === "drilled" || face === "carbon") for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2 + 0.13, r = mid * (i % 2 ? 0.62 : 0.84);
    g.beginPath(); g.arc(mid + Math.cos(a) * r, mid + Math.sin(a) * r, mid * 0.035, 0, Math.PI * 2); g.fill();
  }
  // The top-hat (the bell that bolts to the hub), with its five bolts.
  g.fillStyle = carbon ? "#c9a24a" : "#2d3035"; g.beginPath(); g.arc(mid, mid, mid * 0.42, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#15171a";
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.beginPath(); g.arc(mid + Math.cos(a) * mid * 0.3, mid + Math.sin(a) * mid * 0.3, mid * 0.04, 0, Math.PI * 2); g.fill(); }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  faces.set(face, t);
  return t;
}

/** One right-hand brake: a disc (for the spinning hub) and a caliper (for the steering pivot). */
export function buildBrake(spec: CarSpec, stage: string = "stock", caliperColor = FACTORY_CALIPER): BrakeKit {
  const kit = KITS[stage as BrakeStage] ?? KITS.stock, R = spec.wheelR, w = 0.235, h = w / 2, x = h - 0.09;
  const r = R * kit.disc, carbon = kit.face === "carbon";
  // Disc: the edge in plain metal, both friction faces drawn (cylinder groups: side, top cap, bottom cap).
  const edge = new THREE.MeshStandardMaterial({ color: carbon ? 0x2b2c30 : 0x6d7076, roughness: 0.5, metalness: carbon ? 0.3 : 0.8 });
  const face = new THREE.MeshStandardMaterial({ map: faceTexture(kit.face), roughness: carbon ? 0.6 : 0.42, metalness: carbon ? 0.25 : 0.75 });
  const discMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.026, 40).rotateZ(Math.PI / 2), [edge, face, face]);
  discMesh.position.x = x;
  const disc = new THREE.Group(); disc.name = "brake-disc"; disc.add(discMesh);

  // Caliper: a body straddling the disc's edge at the rear-top of the wheel, tangent to the disc, sized to the stage.
  const body = new THREE.MeshStandardMaterial({ name: "brake-caliper", color: caliperColor, roughness: 0.35, metalness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.5, metalness: 0.5 });
  const s = kit.caliper, ch = R * 0.29 * s, cd = R * 0.5 * s, ct = 0.05 * Math.min(1.15, s);
  const caliper = new THREE.Group();
  const angle = 0.55, rr = r * 0.8; // radians from the top toward the rear (+Z, the nose is −Z)
  caliper.position.set(x, rr * Math.cos(angle), rr * Math.sin(angle)); caliper.rotation.x = angle;
  const shell = new THREE.Mesh(new THREE.BoxGeometry(ct, ch, cd), body); caliper.add(shell);
  // The outer face carries a raised plate, and a bridge over the disc's rim on the bigger kits.
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.006, ch * 0.42, cd * 0.62), new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 }));
  plate.position.x = ct / 2 + 0.002; caliper.add(plate);
  if (kit.bridge) { const bridge = new THREE.Mesh(new THREE.BoxGeometry(ct * 1.1, ch * 0.18, cd * 0.9), body); bridge.position.y = ch * 0.48; caliper.add(bridge); }
  // Pad shadow line where the caliper meets the disc.
  const gap = new THREE.Mesh(new THREE.BoxGeometry(ct * 0.6, ch * 0.08, cd * 0.94), dark); gap.position.y = -ch * 0.46; caliper.add(gap);
  // Mounted at the axle centre, so mirroring the mount for a left wheel (scale.x = −1) also flips the caliper inboard.
  const mount = new THREE.Group(); mount.name = "brake-caliper-mount"; mount.add(caliper);
  return { disc, caliper: mount };
}
