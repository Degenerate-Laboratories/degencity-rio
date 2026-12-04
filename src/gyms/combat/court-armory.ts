import * as THREE from "three/webgpu";
import { batuqueModel } from "./batuque-art";
import packed from "./court-armory.rio64?raw";
import { weapons, type WeaponId } from "./weapons";

/** Decode display geometry once. Each rig gets its own transforms and shares the GPU buffers. */
export async function loadCourtArmory() {
  const compressed = Uint8Array.from(atob(packed.trim()), c => c.charCodeAt(0));
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  const data = new DataView(await new Response(stream).arrayBuffer());
  const text = new TextDecoder();
  let cursor = 0;
  const takeText = (n: number) => {
    const label = text.decode(new Uint8Array(data.buffer, cursor, n));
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
      const mesh = new THREE.Mesh(geometry, finish);
      mesh.castShadow = mesh.receiveShadow = true;
      if (part === 1) {
        mesh.name = "rotor";
        geometry.boundingBox!.getCenter(mesh.position);
        geometry.translate(-mesh.position.x, -mesh.position.y, -mesh.position.z);
      }
      model.add(mesh);
    }
    const muzzle = new THREE.Object3D();
    muzzle.name = "court-muzzle";
    muzzle.position.set(0, 0.075, front);
    model.add(muzzle);
    models.set(id, model);
  }
  if (cursor !== data.byteLength) throw new Error("Unexpected court armory data");
  try {
    const batuque = await batuqueModel(false);
    const muzzle = new THREE.Object3D();
    muzzle.name = "court-muzzle";
    muzzle.position.set(0, .075, -.705);
    batuque.add(muzzle);
    models.set("minigun", batuque);
  } catch { /* The embedded court minigun covers an interrupted model load. */ }
  return models;
}
