// A single mipmapped colour/roughness/metalness atlas for the armory. Each row is an
// authored surface, shared by all weapons. UVs follow the stock and the metal's brushing.
import * as T from "three/webgpu";
import type { WeaponId } from "./weapons";

const surfaces = {
  b: { color: 0x424b52, rough: 0.45, metal: 0.64 }, // blued steel
  s: { color: 0x8d9392, rough: 0.38, metal: 0.78 }, // rubbed hardware
  p: { color: 0x798179, rough: 0.56, metal: 0.22 }, // enamel
  g: { color: 0x454647, rough: 0.74, metal: 0.02 }, // molded grip
  r: { color: 0x34383a, rough: 0.86, metal: 0.01 }, // ribbed pad
  w: { color: 0xaa7351, rough: 0.53, metal: 0.02 }, // oiled hardwood
  o: { color: 0x3d464d, rough: 0.42, metal: 0.55 }, // anodised optic
} as const;
export type Finish = keyof typeof surfaces;
const keys = Object.keys(surfaces) as Finish[];
const width = 512, rowHeight = 96;
const clamp = T.MathUtils.clamp;
let material: T.MeshStandardMaterial | undefined;

export function armorySurface() {
  if (material) return material;
  const height = rowHeight * keys.length;
  const colors = new Uint8Array(width * height * 4), orm = new Uint8Array(colors.length);
  let seed = 91726;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  keys.forEach((key, row) => {
    const surface = surfaces[key], base = surface.color;
    const red = base >> 16, green = base >> 8 & 255, blue = base & 255;
    for (let y = 0; y < rowHeight; y++) {
      const brushing = noise() - 0.5;
      for (let x = 0; x < width; x++) {
        const grain = noise() - 0.5;
        let brightness = 1 + grain * 0.06 + brushing * 0.05;
        if (key === "w") {
          const flow = y * 0.69 + Math.sin(x * 0.021 + y * 0.045) * 2.9 + 1.5 * Math.sin(x * 0.051 - y * 0.05);
          brightness += Math.sin(flow) * 0.13 - Math.pow(Math.max(0, Math.cos(flow * 0.46)), 8) * 0.22 + 0.08 * Math.sin(flow * 0.22);
        } else if (key === "g") {
          const check = Math.min((x + y + 96) % 9, (x - y + 99) % 9);
          brightness += check < 2 ? -0.19 : check === 2 ? 0.1 : 0;
        } else if (key === "r") {
          const rib = (x + Math.floor(y * 0.22)) % 14;
          brightness += rib < 3 ? -0.25 : rib < 5 ? 0.14 : 0;
        } else if (key === "o") {
          brightness -= x % 14 < 3 ? 0.12 : 0;
        }
        const i = ((row * rowHeight + y) * width + x) * 4;
        colors.set([red * brightness, green * brightness, blue * brightness, 255], i);
        orm.set([255, clamp(surface.rough + grain * 0.09, 0, 1) * 255, surface.metal * 255, 255], i);
      }
    }
    // Fine shallow scuffs break the longitudinal brush on finished metal. Polymer
    // and wood retain their own roughness and grain at the same texel footprint.
    if (["b", "s", "p", "o"].includes(key)) {
      for (let j = 0; j < 100; j++) {
        const start = Math.floor(noise() * (width - 28)), y = Math.floor(noise() * (rowHeight - 3)) + 1;
        const length = 2 + Math.floor(noise() ** 3 * 25), tilt = (noise() - 0.5) * 0.22;
        for (let x = 0; x < length; x++) {
          const yy = clamp(y + Math.round(x * tilt), 0, rowHeight - 1);
          const i = ((row * rowHeight + yy) * width + start + x) * 4;
          for (let c = 0; c < 3; c++) colors[i + c] += 7 + Math.sin(Math.PI * x / length) * 14;
          orm[i + 1] = 85; orm[i + 2] = 190;
        }
      }
    }
  });
  function map(data: Uint8Array) {
    const texture = new T.DataTexture(data, width, height);
    texture.generateMipmaps = true;
    texture.magFilter = T.LinearFilter;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.needsUpdate = true;
    return texture;
  }
  const albedo = map(colors), response = map(orm);
  albedo.colorSpace = T.SRGBColorSpace;
  material = new T.MeshStandardMaterial({ map: albedo, roughnessMap: response, metalnessMap: response, roughness: 1, metalness: 1, vertexColors: true });
  material.name = "Armory · graded workshop surfaces";
  return material;
}

export function finishUV(role: Finish, u: number, v: number, dest: Float32Array, offset: number) {
  dest[offset] = clamp(u, 0.003, 0.997);
  dest[offset + 1] = (keys.indexOf(role) + clamp(v, 0.045, 0.955)) / keys.length;
}

const paint: Partial<Record<WeaponId, number>> = {
  marksman: 0xaeba8b, support: 0xafb497, xm8: 0xc6b096, scar: 0xe4c493, g36: 0x9ba7a0,
  fn2000: 0xb2bc92, famas: 0x96a4a2, aa12: 0x8c9c94, vector: 0xd8cbaa, launcher: 0xc7be82,
  carbine: 0xa6b6aa, compact: 0xa5ada8, pump: 0xbbaca1, machine: 0xa7b5ae, m60: 0xa5aa91,
};
export function coatTint(id: WeaponId) { return new T.Color(paint[id] ?? 0xb6bdba); }
