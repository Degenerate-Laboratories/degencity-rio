import * as THREE from "three/webgpu";
import { packedWeapon } from "./court-armory";
import { workshopProp } from "./workshop-props";
import { weapons, type WeaponId } from "./weapons";

const box = new THREE.BoxGeometry();
const edges = new THREE.CylinderGeometry(1, 1, 1, 10);
const grip = new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.8 });
const sight = new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.55 });
const metal = new THREE.MeshStandardMaterial({ color: 0x353a3e, metalness: 0.65, roughness: 0.41 });

export function createWeaponArt(id: WeaponId) {
  if (id === "knife" || id === "cleaver" || id === "launcher") return workshopProp(id);
  const packed = packedWeapon(id);
  if (packed) return packed;
  return fallbackArt(id);
}

function fallbackArt(id: WeaponId) {
  const profile = weapons[id];
  const { length, width } = profile;
  const body = new THREE.MeshStandardMaterial({ color: profile.tint, metalness: 0.34, roughness: 0.62 });
  const model = new THREE.Group();
  const part = (material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const mesh = new THREE.Mesh(box, material);
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = true;
    model.add(mesh);
    return mesh;
  };
  if (profile.blade) {
    part(grip, 0, 0, 0.025, width * 0.68, 0.032, 0.105);
    part(metal, 0, 0, -0.035, width * 1.08, 0.043, 0.024);
    const blade = part(body, 0, 0.012, -(length - 0.05) / 2 - 0.025, 0.009, width, length - 0.1);
    blade.rotation.x = id === "knife" ? -0.055 : 0;
    return model;
  }

  const long = length >= 0.39;
  const tube = id === "launcher";
  const barrel = new THREE.Mesh(edges, metal);
  barrel.position.set(0, 0.075, -length * 0.62);
  barrel.scale.set(width * (tube ? 0.38 : 0.18), length * 0.74, width * (tube ? 0.38 : 0.18));
  barrel.rotation.x = Math.PI / 2;
  barrel.castShadow = barrel.receiveShadow = true;
  if (id === "minigun") {
    const rotor = new THREE.Group();
    rotor.name = "rotor";
    rotor.position.copy(barrel.position);
    model.add(rotor);
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      const tube = barrel.clone();
      tube.position.set(0.046 * Math.cos(angle), 0.046 * Math.sin(angle), 0);
      tube.scale.set(0.016, barrel.scale.y, 0.016);
      rotor.add(tube);
    }
    for (const z of [length * 0.34, -length * 0.24]) {
      const band = new THREE.Mesh(edges, body);
      band.position.z = z;
      band.rotation.x = Math.PI / 2;
      band.scale.set(0.065, 0.035, 0.065);
      rotor.add(band);
    }
    part(body, 0, 0.01, -0.12, 0.16, 0.15, 0.19);
  } else model.add(barrel);
  part(body, 0, 0.062, -length * 0.26, width, tube ? 0.09 : 0.054, length * 0.6);
  part(grip, 0, -0.005, 0.003, width * 0.68, 0.105, 0.054).rotation.x = -0.2;
  if (long) {
    part(grip, 0, 0.05, 0.085, width * 0.72, 0.052, 0.22);
    if (!tube) part(grip, 0, -0.012, -length * 0.30, width * 0.6, id === "support" ? 0.095 : 0.075, id === "support" ? 0.15 : 0.072);
    part(body, 0, 0.043, -length * 0.55, width * 0.91, 0.043, length * 0.24);
  } else part(metal, 0, 0.088, -length * 0.34, width * 0.92, 0.034, length * 0.56);
  part(sight, 0, 0.105, -length * 0.75, width * 0.26, 0.018, 0.021);
  if (id === "marksman") part(sight, 0, 0.123, -length * 0.28, 0.043, 0.04, 0.21);
  if (id === "pump") {
    for (let i = 0; i < 5; i++) part(grip, 0, 0.042, -length * 0.47 - i * 0.026, width, 0.05, 0.009);
  }
  return model;
}
