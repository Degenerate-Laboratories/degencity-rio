// Paint finishes and window tints: one restyle the garage preview and the car on the road both run, so a build looks the
// same in the showroom as on the street. CarView used to do this inline (clearcoat paint, dark half-clear glass); that
// default is the "metallic" finish and the "factory" tint below, so a car with no garage look renders as it always did.
import * as THREE from "three/webgpu";

export type PaintFinish = "metallic" | "gloss" | "satin" | "pearl" | "liquid";
export type GlassTint = "factory" | "light" | "smoke" | "limo" | "blue" | "gold";

type FinishParams = { metalness: number; roughness: number; clearcoat: number; clearcoatRoughness: number; iridescence?: number };
/** A solid colour is a coloured base under a clearcoat lobe; metallic adds flake (metalness); satin spreads the
 *  highlight; pearl shifts hue at grazing angles (thin-film iridescence); liquid metal is a near-mirror. */
export const FINISH_PARAMS: Record<PaintFinish, FinishParams> = {
  metallic: { metalness: 0.85, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03 },
  gloss: { metalness: 0.12, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02 },
  satin: { metalness: 0.4, roughness: 0.58, clearcoat: 0.2, clearcoatRoughness: 0.55 },
  pearl: { metalness: 0.45, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 1 },
  liquid: { metalness: 1, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.01 },
};

type TintParams = { color: number; opacity: number; metalness: number };
export const TINT_PARAMS: Record<GlassTint, TintParams> = {
  factory: { color: 0x0c0f16, opacity: 0.5, metalness: 0.9 },
  // Darker film reflects less, so it reads dark under a bright showroom as well as under the sky.
  light: { color: 0x1c2228, opacity: 0.3, metalness: 0.7 },
  smoke: { color: 0x07080a, opacity: 0.74, metalness: 0.5 },
  limo: { color: 0x010102, opacity: 0.95, metalness: 0.25 },
  blue: { color: 0x0b2244, opacity: 0.64, metalness: 0.5 },
  gold: { color: 0x7a5612, opacity: 0.86, metalness: 1 },
};

/** Show-car paint in the chosen finish. `color` replaces a baked texture's colour; leave it out to keep the texture. */
export function coatPaint(source: THREE.MeshStandardMaterial, color?: number, finish: PaintFinish = "metallic") {
  const material = (source as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial ? source.clone() as THREE.MeshPhysicalMaterial : new THREE.MeshPhysicalMaterial({
    color: source.color, map: source.map, normalMap: source.normalMap, roughnessMap: source.roughnessMap, metalnessMap: source.metalnessMap,
    emissive: source.emissive, emissiveMap: source.emissiveMap, emissiveIntensity: source.emissiveIntensity, roughness: source.roughness, metalness: source.metalness,
  });
  material.name = source.name;
  const f = FINISH_PARAMS[finish] ?? FINISH_PARAMS.metallic;
  if (color !== undefined) { material.color.set(color); material.map = null; Object.assign(material, { metalness: f.metalness, roughness: f.roughness }); }
  Object.assign(material, { clearcoat: f.clearcoat, clearcoatRoughness: f.clearcoatRoughness, envMapIntensity: 2.2 });
  // Set every time (0 when off), so a physical source that was pearl does not keep its colour shift in another finish.
  Object.assign(material, { iridescence: f.iridescence ?? 0, iridescenceIOR: 1.8, iridescenceThicknessMinimum: 250, iridescenceThicknessMaximum: 650 });
  return material;
}

/** Window glass at the chosen tint. Mutates a material the caller already cloned. */
export function tintGlass(material: THREE.MeshStandardMaterial, tint: GlassTint = "factory") {
  const t = TINT_PARAMS[tint] ?? TINT_PARAMS.factory;
  // The coachwork lays its glass a few millimetres proud of the painted cabin; a depth offset keeps it from losing the
  // depth test to the paint underneath (which made every tint read as dark paint).
  Object.assign(material, { transparent: true, opacity: t.opacity, roughness: 0.02, metalness: t.metalness, envMapIntensity: 2.4, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  material.color.set(t.color);
  return material;
}

/** The restyle for one material of a car body, by the name the builders give it: paint takes the colour and finish,
 *  glass takes the tint, everything else is cloned so the car owns it. `baked` = one textured material over the body. */
export function restyleMaterial(source: THREE.Material, paintColor: number, look?: { finish?: PaintFinish; tint?: GlassTint }, baked = false): THREE.Material {
  if (source.name.startsWith("paint_")) return coatPaint(source as THREE.MeshStandardMaterial, paintColor, look?.finish);
  if (baked) return coatPaint(source as THREE.MeshStandardMaterial);
  const material = source.clone() as THREE.MeshStandardMaterial;
  if (source.name.startsWith("glass_")) tintGlass(material, look?.tint);
  else material.envMapIntensity = 1.4;
  return material;
}
