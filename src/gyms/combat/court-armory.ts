import * as THREE from "three/webgpu";
import { batuqueModel } from "./batuque-art";
import { gunzipSync } from "three/addons/libs/fflate.module.js";
import packed from "./court-armory.rio64?raw";
import regions from "./weapon-regions.json";
import { armorySurface, coatTint, finishUV, type Finish } from "./weapon-finishes";
import { fitPistolInlay } from "./weapon-inlays";
import { createHuntingOptic } from "./weapon-optic";
import { weapons, type WeaponId } from "./weapons";

const compressedBytes = () => Uint8Array.from(atob(packed.trim()), c => c.charCodeAt(0));
let cached: Map<WeaponId, THREE.Group> | undefined;
let pending: Promise<Map<WeaponId, THREE.Group>> | undefined;

/** The city and court warm this once during their existing asset load. Street actors and
 * immediate review previews can also request a model before the async warmup has finished. */
export function loadCourtArmory() {
  return pending ??= (async () => {
    if (!cached) {
      const stream = new Blob([compressedBytes()]).stream().pipeThrough(new DecompressionStream("gzip"));
      const bytes = await new Response(stream).arrayBuffer();
      cached ??= decodeArmory(new DataView(bytes));
    }
    try {
      const batuque = await batuqueModel(false);
      const muzzle = new THREE.Object3D();
      muzzle.name = "court-muzzle";
      muzzle.position.set(0, .075, -.705);
      batuque.add(muzzle);
      cached.set("minigun", batuque);
    } catch { /* The embedded court minigun covers an interrupted model load. */ }
    return cached;
  })().catch(error => { pending = undefined; throw error; });
}

export function packedWeapon(id: WeaponId) {
  // The door mount builds its procedural fallback before the armory starts loading.
  if (id === "minigun") return cached?.get(id)?.clone();
  if (!Object.hasOwn(regions, id)) return undefined;
  if (!cached) {
    const bytes = gunzipSync(compressedBytes());
    cached = decodeArmory(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  }
  return cached.get(id)?.clone();
}

function decodeArmory(data: DataView) {
  const text = new TextDecoder();
  let cursor = 0;
  const takeText = (n: number) => {
    const label = text.decode(new Uint8Array(data.buffer, data.byteOffset + cursor, n));
    cursor += n;
    return label;
  };
  if (takeText(4) !== "DCA1") throw new Error("Invalid court armory");
  const models = new Map<WeaponId, THREE.Group>();
  const modelCount = data.getUint8(cursor++);
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.48 });
  for (let i = 0; i < modelCount; i++) {
    const id = takeText(data.getUint8(cursor++)) as WeaponId;
    if (!Object.hasOwn(weapons, id) || models.has(id)) throw new Error(`Unknown or duplicate court model: ${id}`);
    const profile = weapons[id], model = new THREE.Group();
    model.name = profile.label;
    const bodyColor = new THREE.Color(profile.tint).lerp(new THREE.Color(0x59636b), 0.4);
    const trimColor = new THREE.Color(0x30383d);
    const count = data.getUint8(cursor++);
    const grade = regions[id as keyof typeof regions];
    let front = 0;
    for (let part = 0; part < count; part++) {
      const vertices = data.getUint16(cursor, true), indices = data.getUint32(cursor + 2, true);
      cursor += 6;
      const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3);
      const colors = new Float32Array(vertices * 3), faces = new Uint16Array(indices);
      for (let j = 0; j < vertices; j++, cursor += 10) {
        for (let axis = 0; axis < 3; axis++) {
          positions[j * 3 + axis] = data.getInt16(cursor + axis * 2, true) * profile.length / 16384;
          normals[j * 3 + axis] = data.getInt8(cursor + 6 + axis) / 127;
        }
        positions[j * 3 + 1] += 0.075;
        (data.getUint8(cursor + 9) ? trimColor : bodyColor).toArray(colors, j * 3);
      }
      for (let j = 0; j < indices; j++, cursor += 2) faces[j] = data.getUint16(cursor, true);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geometry.setIndex(new THREE.BufferAttribute(faces, 1));
      geometry.computeBoundingBox();
      front = Math.min(front, geometry.boundingBox!.min.z);
      if (grade) {
        const coat = coatTint(id), bounds = geometry.boundingBox!, uv = new Float32Array(vertices * 2);
        let role: Finish = "b", region = 0;
        for (let j = 0; j < vertices; j++) {
          if (j === grade.finish[region]) {
            role = grade.finish[region + 1] as Finish;
            region += 2;
          }
          const k = j * 3, x = positions[k], y = positions[k + 1], z = positions[k + 2];
          const nx = Math.abs(normals[k]), ny = Math.abs(normals[k + 1]), nz = Math.abs(normals[k + 2]);
          const end = nz > nx && nz > ny;
          const u = end ? 0.5 + x / (profile.width * 1.85) : (bounds.max.z - z) / profile.length;
          const v = !end && ny > nx ? 0.5 + x / (profile.width * 1.85) : (y - bounds.min.y) / Math.max(0.09, bounds.max.y - bounds.min.y);
          finishUV(role, u, v, uv, j * 2);
          // A small exposed crown takes the light. Recesses retain their finish under sky light.
          const wear = 0.92 + 0.15 * Math.max(0, normals[k + 1]) + 0.04 * Math.cos(z * 72 + x * 23);
          colors[k] = wear * (role === "p" ? coat.r : 1);
          colors[k + 1] = wear * (role === "p" ? coat.g : 1);
          colors[k + 2] = wear * (role === "p" ? coat.b : 1);
        }
        geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        const groups = new Map<string, number[]>([["body", []]]);
        let motion = "body", next = 0;
        for (let j = 0; j < indices; j += 3) {
          if (j / 3 === grade.motion[next]) {
            motion = String(grade.motion[next + 1]); next += 2;
            if (!groups.has(motion)) groups.set(motion, []);
          }
          groups.get(motion)!.push(faces[j], faces[j + 1], faces[j + 2]);
        }
        for (const [name, selected] of groups) {
          if (name === "optic") continue; // Replaced by the open lens barrel on this same mount.
          const section = new THREE.BufferGeometry();
          for (const [key, attribute] of Object.entries(geometry.attributes)) section.setAttribute(key, attribute);
          section.setIndex(selected);
          const mesh = new THREE.Mesh(section, armorySurface());
          mesh.name = name;
          mesh.castShadow = mesh.receiveShadow = true;
          model.add(mesh);
        }
      } else {
        const mesh = new THREE.Mesh(geometry, finish);
        mesh.castShadow = mesh.receiveShadow = true;
        if (part === 1) {
          mesh.name = "rotor";
          geometry.boundingBox!.getCenter(mesh.position);
          geometry.translate(-mesh.position.x, -mesh.position.y, -mesh.position.z);
        }
        model.add(mesh);
      }
    }
    if (grade) fitPistolInlay(model, id, profile.length);
    if (id === "marksman") model.add(createHuntingOptic(profile.length));
    const muzzle = new THREE.Object3D();
    muzzle.name = "court-muzzle";
    muzzle.position.set(0, 0.075, front);
    model.add(muzzle);
    models.set(id, model);
  }
  if (cursor !== data.byteLength) throw new Error("Unexpected court armory data");
  return models;
}
