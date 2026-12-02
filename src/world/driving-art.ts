import {
  Box3, BufferAttribute, BufferGeometry, Group, Material, Mesh, MeshPhysicalMaterial, Object3D, Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createVehicle } from "../content/models/vehicles";
import hatchbackUrl from "../content/realistic/assets/compact-hatchback.glb?url";
import { booted } from "./booted";
import type { CarMotion, DrivingSurface } from "./driving";

const wheelHardware = /alloy_five_spoke|center_cap|lug_\d|sculpted_tyre|valve_stem/i;
const tire = /sculpted_tyre/i;
let carTemplate: Promise<Group> | undefined;

// The model ships with 16-bit positions, normals and some UVs. Moving and merging the parts below needs floats.
function floats(geometry: BufferGeometry) {
  for (const [name, from] of Object.entries(geometry.attributes)) {
    if (from.array instanceof Float32Array) continue;
    const n = from.itemSize, to = new Float32Array(from.count * n);
    for (let i = 0; i < to.length; i++) to[i] = from.getComponent(i / n | 0, i % n);
    geometry.setAttribute(name, new BufferAttribute(to, n));
  }
  return geometry;
}

// The Innerscene CC0 hatchback's hardware is stored as individual meshes in
// model space. Batch by material and axle once, sharing buffers across visits.
async function buildTemplate() {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(hatchbackUrl);
  scene.rotation.y = Math.PI / 2;
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(scene, true);
  const origin = bounds.getCenter(new Vector3());
  origin.y = bounds.min.y;
  const body = new Group();
  body.name = "Hatchback";
  const nodes: Mesh<BufferGeometry, MeshPhysicalMaterial>[] = [];
  scene.traverse(node => { if ((node as Mesh).isMesh) nodes.push(node as typeof nodes[number]); });
  const center = (node: Object3D) => bounds.setFromObject(node, true).getCenter(new Vector3());
  const wheels = nodes.filter(node => tire.test(node.name)).map(node => {
    const position = center(node);
    const axle = new Group();
    axle.name = position.z > origin.z ? "front-axle" : "rear-axle";
    axle.position.copy(position).sub(origin);
    const rotor = new Group();
    rotor.name = "wheel-rotor";
    axle.add(rotor);
    body.add(axle);
    return {position, rotor};
  });

  const batches = new Map<Group, Map<Material, BufferGeometry[]>>();
  for (const node of nodes) {
    const partCenter = wheelHardware.test(node.name) ? center(node) : null;
    const wheel = partCenter && wheels.find(item => item.position.distanceToSquared(partCenter) < 0.22);
    const owner = wheel ? wheel.rotor : body;
    const pivot = wheel ? wheel.position : origin;
    const material = node.material;
    if (material.transmission > 0) {
      // A single small car should not trigger a full-scene transmission render.
      material.transmission = 0;
      material.transparent = true;
      material.opacity = material.name.startsWith("glass") ? 0.53 : 0.76;
      material.depthWrite = false;
    }
    const geometry = floats(node.geometry.clone()).applyMatrix4(node.matrixWorld);
    geometry.translate(-pivot.x, -pivot.y, -pivot.z);
    if (!batches.has(owner)) batches.set(owner, new Map());
    const materials = batches.get(owner)!;
    if (!materials.has(material)) materials.set(material, []);
    materials.get(material)!.push(geometry);
  }
  for (const [owner, materials] of batches) {
    for (const [material, geometries] of materials) {
      const combined = mergeGeometries(geometries);
      if (!combined) throw new Error("Hatchback mesh attributes do not match");
      const mesh = new Mesh(combined, material);
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      owner.add(mesh);
      geometries.forEach(geometry => geometry.dispose());
    }
  }
  new Set(nodes.map(node => node.geometry)).forEach(geometry => geometry.dispose());
  return body;
}

function disposeProxy(proxy: Group) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  proxy.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    geometries.add(mesh.geometry);
    for (const material of [mesh.material].flat()) materials.add(material);
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

export function createCarArt() {
  const group = new Group();
  const vehicle = new Group();
  group.add(vehicle);
  let alive = true;
  let proxy: Group | undefined = createVehicle("hatchback", 0);
  vehicle.add(proxy);
  let rotors: Object3D[] = [], steering: Object3D[] = [];
  function bindWheels(model: Group) {
    rotors = [];
    steering = [];
    model.traverse(node => {
      if (node.name === "wheel-rotor" || node.name === "tire-pivot") rotors.push(node);
      if (node.name === "front-axle" || node.name.startsWith("wheel-front-")) steering.push(node);
    });
  }
  bindWheels(proxy);
  carTemplate ??= booted.then(buildTemplate).catch(error => { carTemplate = undefined; throw error; });
  carTemplate.then(template => {
    if (!alive || !proxy) return;
    vehicle.remove(proxy);
    disposeProxy(proxy);
    proxy = undefined;
    const model = template.clone(true);
    vehicle.add(model);
    bindWheels(model);
  }).catch(() => { /* The local geometric hatchback is fully playable on asset failure. */ });

  return {
    group, cabin:vehicle,
    update(car: CarMotion, surface: DrivingSurface, dt: number) {
      const fx = Math.sin(car.yaw), fz = -Math.cos(car.yaw);
      const frontY = surface.groundHeight(car.x + fx, car.z + fz);
      const rearY = surface.groundHeight(car.x - fx, car.z - fz);
      const groundPitch = Math.atan2(rearY - frontY, 2);
      const weightPitch = Math.max(-0.045, Math.min(0.045, -car.longitudinalAcceleration * 0.004));
      const weightRoll = Math.max(-0.08, Math.min(0.08, -car.lateralAcceleration * 0.009));
      const follow = dt === 0 ? 1 : 1 - Math.exp(-8 * dt);
      group.position.set(car.x, (frontY + rearY) / 2 + 0.035, car.z);
      group.rotation.y = Math.PI - car.yaw;
      vehicle.rotation.x += (groundPitch + weightPitch - vehicle.rotation.x) * follow;
      vehicle.rotation.z += (weightRoll - vehicle.rotation.z) * follow;
      for (const rotor of rotors) rotor.rotation.x = car.distance / 0.31;
      for (const axle of steering) axle.rotation.y = -car.steerAngle;
    },
    dispose() {
      alive = false;
      group.removeFromParent();
      if (proxy) disposeProxy(proxy);
    },
  };
}
