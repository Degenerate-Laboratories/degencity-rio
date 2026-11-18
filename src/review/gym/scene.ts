import * as THREE from "three/webgpu";
import { createReviewModel, setReviewModelDamage } from "../../content/review-models";
import { gymAimTarget, gymBounds, gymBuildings, gymCover, gymObserver, gymSolids, type GymSolid } from "../../sim/gym-layout";
import type { GymSimulation } from "../../sim/gym";

const solidColors: Record<GymSolid["surface"], number> = {
  wall: 0xbdc4ad,
  cover: 0xc1774b,
  impact: 0x354e50,
  step: 0xa5b39f,
  gate: 0x566e63,
  building: 0xc2bba3,
};

function material(color: number) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.86 });
}

function flatMesh(geometry: THREE.BufferGeometry, color: number) {
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
}

function floorLine(scene: THREE.Scene, x: number, z: number, width: number, depth: number, color: number) {
  const line = flatMesh(new THREE.PlaneGeometry(width, depth), color);
  line.rotation.x = -Math.PI / 2;
  line.position.set(x, 0.014, z);
  scene.add(line);
  return line;
}

function label(scene: THREE.Scene, title: string, note: string, x: number, z: number, y: number, width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 224;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#152e32";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#edb678";
  ctx.fillRect(0, 0, 16, canvas.height);
  ctx.fillStyle = "#fff3d7";
  ctx.font = "700 58px system-ui";
  ctx.fillText(title, 48, 92, canvas.width - 96);
  ctx.fillStyle = "#cbd4bf";
  ctx.font = "38px system-ui";
  ctx.fillText(note, 48, 160, canvas.width - 96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width * canvas.height / canvas.width),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  sign.position.set(x, y, z);
  scene.add(sign);
}

function badge(scene: THREE.Scene, color: number, x: number, z: number) {
  const ring = flatMesh(new THREE.RingGeometry(0.36, 0.48, 32), color);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.026, z);
  scene.add(ring);
}

export function makeGymScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#a4bfc0");
  scene.fog = new THREE.Fog("#a4bfc0", 43, 100);
  scene.add(new THREE.HemisphereLight(0xebf7ff, 0xb6a17d, 2.4));
  const sun = new THREE.DirectionalLight(0xffe0b8, 2);
  sun.position.set(8, 16, 8);
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), material(0x647b78));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  floorLine(scene, 13.5, 0, 37.5, 54.6, 0xaca98f);
  floorLine(scene, -9, 0, 9, 54.8, 0x455551);
  floorLine(scene, -13.48, 0, 0.12, 54.8, 0xdad4ad);
  floorLine(scene, -4.52, 0, 0.12, 54.8, 0xdad4ad);
  for (let z = -24; z <= 24; z += 4) floorLine(scene, -9, z, 0.095, 1.63, 0xd8c48e);

  const grid = new THREE.GridHelper(70, 35, 0xbec2a9, 0xc9cab2);
  grid.position.y = 0.018;
  grid.material.transparent = true;
  grid.material.opacity = 0.16;
  scene.add(grid);

  for (const solid of gymSolids) {
    if (solid.surface === "building") continue;
    const { center, size, surface } = solid;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), material(solidColors[surface]));
    mesh.position.set(center.x, center.y, center.z);
    scene.add(mesh);
    if (surface === "cover" || surface === "impact" || surface === "gate") {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(size.x + 0.02, 0.075, size.z + 0.02),
        material(surface === "cover" ? 0xefa665 : 0xdab375),
      );
      trim.position.set(center.x, center.y + size.y / 2 - 0.08, center.z);
      scene.add(trim);
    }
  }

  for (const building of gymBuildings) {
    const model = createReviewModel(building.id);
    model.position.set(building.x, 0, building.z);
    scene.add(model);
  }

  const skyline = [5.1, 8.2, 10.6, 7.5, 4.3, 10.1, 7.3, 5.4, 9.2, 6.3, 7.5, 10.1, 5.4];
  const skylineMaterial = material(0x748882);
  for (const [index, height] of skyline.entries()) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.9, height, 3.4), skylineMaterial);
    tower.position.set((index - 6) * 5, height / 2, -33 - index % 3);
    scene.add(tower);
  }

  const shadow = flatMesh(new THREE.CircleGeometry(1, 40), 0x333f3b);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.1, 2.15, 1);
  scene.add(shadow);
  const car = createReviewModel("hatchback");
  scene.add(car);
  const tires: THREE.Object3D[] = [];
  car.traverse((part) => { if (part.name === "tire-pivot") tires.push(part); });

  const target = new THREE.Mesh(new THREE.BoxGeometry(1.07, 1.07, 0.09), material(0x264e50));
  target.position.set(gymAimTarget.x, gymAimTarget.y, gymAimTarget.z);
  scene.add(target);
  const targetStand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.02, 0.13), material(0x526961));
  targetStand.position.set(gymAimTarget.x, 0.5, gymAimTarget.z);
  scene.add(targetStand);
  const rings = [[0.5, 0xf6cc83], [0.38, 0x315e61], [0.27, 0xf6cc83], [0.14, 0xb95943]];
  for (const [index, [radius, color]] of rings.entries()) {
    const ring = flatMesh(new THREE.CircleGeometry(radius, 30), color);
    ring.position.set(gymAimTarget.x, gymAimTarget.y, gymAimTarget.z + 0.047 + index * 0.002);
    scene.add(ring);
  }

  const observer = flatMesh(new THREE.OctahedronGeometry(0.34), 0xf5db88);
  observer.position.set(gymObserver.x, gymObserver.y, gymObserver.z);
  scene.add(observer);
  const observerStand = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.19, gymObserver.y, 6), material(0x2b5f5e));
  observerStand.position.set(gymObserver.x, gymObserver.y / 2 - 0.1, gymObserver.z);
  scene.add(observerStand);

  const searchMarker = flatMesh(new THREE.RingGeometry(0.975, 1, 64), 0xffbb67);
  searchMarker.rotation.x = -Math.PI / 2;
  scene.add(searchMarker);

  label(scene, "COVER WALL", "Q · strafe to the edge", 0, 5.55, 0.90, 3.25);
  label(scene, "CROUCH GATE", "Hold C", 9, 16.79, 1.43, 2.52);
  label(scene, "THREE-STEP TEST", "Walk up the steps", 9, 1.9, 1.25, 2.35);
  label(scene, "HURDLE", "Space to jump", 14, 10.23, 0.30, 1.55);
  label(scene, "IMPACT BUMPER", "Drive into this barrier", -8, -11.63, 0.60, 3.75);
  label(scene, "AIM PROBE", "Center reticle · click", gymAimTarget.x, gymAimTarget.z, 2.26, 1.58);
  label(scene, "DISPATCH BEACON", "H · simulate a report", 0, -10.05, 2.08, 3.3);
  label(scene, "HATCHBACK", "E · board beside a door", -8, 9.8, 1.15, 2.65);
  badge(scene, 0xe9a864, 0, gymCover.z + 0.27);
  badge(scene, 0xe4dbab, 9, 17.25);
  badge(scene, 0xe4dbab, 14, 11);
  badge(scene, 0xe4dbab, 9, 6.5);
  badge(scene, 0xe9a864, -8, 14);

  let lastIntegrity = 100;
  let lastUpdate = 0;
  return {
    scene,
    update(sim: GymSimulation, seconds: number) {
      const pose = sim.carPose;
      car.position.set(pose.x, pose.y, pose.z);
      car.rotation.y = pose.yaw + Math.PI;
      if (lastUpdate) {
        const spin = sim.carSpeed * Math.min(0.05, seconds - lastUpdate) / 0.29;
        for (const tire of tires) tire.rotation.x += spin;
      }
      lastUpdate = seconds;
      shadow.position.set(pose.x, 0.03, pose.z);
      shadow.rotation.z = -pose.yaw;
      if (sim.integrity !== lastIntegrity) {
        setReviewModelDamage(car, 1 - sim.integrity / 100);
        lastIntegrity = sim.integrity;
      }
      observer.rotation.y = seconds * 0.65;
      observer.material.color.setHex(sim.heatStars ? 0xff8e60 : 0xf5db88);
      searchMarker.visible = sim.heatStars > 0 && sim.heatPhase !== "Pursuit";
      if (searchMarker.visible) {
        searchMarker.position.set(sim.lastSeen.x, 0.025, sim.lastSeen.z);
        searchMarker.scale.setScalar(sim.searchRadius);
      }
    },
    destroy() {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const maps = new Set<THREE.Texture>();
      scene.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
      if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.LineSegments)) return;
        geometries.add(object.geometry);
        const list = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of list) materials.add(material);
      });
      for (const material of materials) {
        if ("map" in material && material.map instanceof THREE.Texture) maps.add(material.map);
        material.dispose();
      }
      for (const map of maps) map.dispose();
      for (const geometry of geometries) geometry.dispose();
    },
  };
}

export function paintGymMap(canvas: HTMLCanvasElement, sim: GymSimulation, yaw: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  const scale = Math.min((width - 18) / (gymBounds.halfWidth * 2), (height - 18) / (gymBounds.halfDepth * 2));
  const x = (value: number) => value * scale + width / 2;
  const z = (value: number) => value * scale + height / 2;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#173235";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#415651";
  ctx.fillRect(x(-13.5), z(-28), 9 * scale, 56 * scale);
  for (const solid of gymSolids) {
    const { center, size, surface } = solid;
    ctx.fillStyle = `#${solidColors[surface].toString(16)}`;
    ctx.fillRect(x(center.x - size.x / 2), z(center.z - size.z / 2), size.x * scale, size.z * scale);
  }

  if (sim.heatStars) {
    ctx.beginPath();
    ctx.arc(x(sim.lastSeen.x), z(sim.lastSeen.z), sim.searchRadius * scale, 0, Math.PI * 2);
    ctx.fillStyle = "#fa986e2f";
    ctx.fill();
    ctx.strokeStyle = "#fa986e";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.fillStyle = "#eaa875";
  ctx.beginPath();
  ctx.arc(x(gymAimTarget.x), z(gymAimTarget.z), 2.4, 0, Math.PI * 2);
  ctx.fill();

  const car = sim.carPose;
  ctx.save();
  ctx.translate(x(car.x), z(car.z));
  ctx.rotate(-car.yaw);
  ctx.fillStyle = "#efd78f";
  ctx.fillRect(-0.85 * scale, -1.75 * scale, 1.7 * scale, 3.5 * scale);
  ctx.restore();

  const point = sim.playerPoint;
  ctx.save();
  ctx.translate(x(point.x), z(point.z));
  ctx.rotate(-(sim.driving ? car.yaw : yaw));
  ctx.fillStyle = "#ebfbec";
  ctx.beginPath();
  ctx.moveTo(0, -5.3);
  ctx.lineTo(4, 3.8);
  ctx.lineTo(0, 2.1);
  ctx.lineTo(-4, 3.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#d9dfcc";
  ctx.font = "11px system-ui";
  ctx.fillText("N", width - 14, 15);
}
