// The gym's street: beachfront, towers, lane houses, sand and sea, lit by one late-afternoon sun.
import * as THREE from "three/webgpu";
import { float, mix, pass, screenUV, smoothstep, uniform, vec3, vec4 } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import skyFile from "../combat/assets/sky/bambanani_sunset_2k.hdr?url";
import { paint } from "./assets";
import type { Box, Ribbon, Track } from "./track";

const towerTints = [0xf2ead8, 0xe9dcc3, 0xf0cfae, 0xe6b89c, 0xd9c79a, 0xf4f0e6];
const houseTints = [0xe8703a, 0x3aa6a0, 0xf2c14e, 0xd94f6b, 0x5b8fd9, 0x7dbb5a];

function ribbonMesh(ribbon: Ribbon, material: THREE.Material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(ribbon.positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(ribbon.uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(ribbon.indices, 1));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Boxes merged into one mesh. Each face repeats its texture by its size in metres and carries the box's tint. */
function boxMesh(boxes: Box[], tile: [number, number], tint: (b: Box) => number, material: THREE.MeshStandardMaterial) {
  const color = new THREE.Color();
  const geometries = boxes.map(b => {
    const w = b.hx * 2, h = b.hy * 2, d = b.hz * 2, geometry = new THREE.BoxGeometry(w, h, d), uv = geometry.attributes.uv;
    const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < uv.count; i++) { const [u, v] = faces[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * u / tile[0], uv.getY(i) * v / tile[1]); }
    color.set(tint(b));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(uv.count * 3).map((_, i) => color.toArray()[i % 3]), 3));
    geometry.rotateY(-b.yaw);
    geometry.translate(b.x, b.y, b.z);
    return geometry;
  });
  material.vertexColors = true;
  const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
  // Walls cast onto the street but take no shadow themselves: a low sun grazing them only produces acne.
  mesh.castShadow = true;
  for (const geometry of geometries) geometry.dispose();
  return mesh;
}

export interface Stage {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  /** 0–1 sense of speed and impact for the grade. */
  rush: { value: number }; hurt: { value: number };
  follow(x: number, y: number, z: number): void;
  render(): void;
  resize(width: number, height: number): void;
}

export async function buildStage(renderer: THREE.WebGPURenderer, track: Track): Promise<Stage> {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1400);
  scene.add(camera);
  const sky = await new HDRLoader().loadAsync(skyFile);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = scene.background = sky;
  scene.environmentIntensity = 0.75;
  scene.backgroundIntensity = 0.95;
  scene.fog = new THREE.Fog(0xe2c9ac, 180, 1100);

  const sun = new THREE.DirectionalLight(0xffdcb0, 4.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 320 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe0ff, 0xa9825e, 0.45));

  // Asphalt with a broken centre line and solid edges. The texture spans the road once across and 12 m along.
  const asphalt = paint(512, (ctx, s) => {
    ctx.fillStyle = "#3a3b3d"; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) { const v = 40 + Math.random() * 45; ctx.fillStyle = `rgba(${v},${v},${v + 3},0.35)`; ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
    ctx.fillStyle = "#d9d4c4"; ctx.fillRect(s * 0.03, 0, 5, s); ctx.fillRect(s * 0.97 - 5, 0, 5, s);
    ctx.fillStyle = "#e0b93a"; ctx.fillRect(s / 2 - 3, 0, 6, s * 0.45);
    ctx.fillStyle = "#d9d4c4"; ctx.fillRect(s * 0.27, s * 0.5, 4, s * 0.3); ctx.fillRect(s * 0.73, s * 0.5, 4, s * 0.3);
  });
  scene.add(ribbonMesh(track.road, new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.82, metalness: 0 })));
  // Portuguese paving in black and white waves, the Copacabana promenade pattern.
  const paving = paint(256, (ctx, s) => {
    ctx.fillStyle = "#e8e3d6"; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#2c2c2e";
    for (let band = 0; band < 2; band++) {
      ctx.beginPath();
      for (let x = 0; x <= s; x += 4) ctx.lineTo(x, s * (0.25 + band * 0.5) + Math.sin(x / s * Math.PI * 2) * s * 0.11);
      for (let x = s; x >= 0; x -= 4) ctx.lineTo(x, s * (0.5 + band * 0.5) + Math.sin(x / s * Math.PI * 2) * s * 0.11);
      ctx.fill();
    }
    ctx.fillStyle = "#8d8a82"; ctx.fillRect(0, 0, s * 0.05, s);
  });
  paving.rotation = Math.PI / 2;
  scene.add(ribbonMesh(track.walk, new THREE.MeshStandardMaterial({ map: paving, roughness: 0.9, side: THREE.DoubleSide })));

  // Frontages: a window grid repeated by storey, tinted per building.
  const facade = paint(256, (ctx, s) => {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#cfc8ba"; ctx.fillRect(0, s * 0.94, s, s * 0.06);
    for (const x of [0.12, 0.56]) { ctx.fillStyle = "#33434f"; ctx.fillRect(s * x, s * 0.22, s * 0.32, s * 0.5); ctx.fillStyle = "#7f97a6"; ctx.fillRect(s * x, s * 0.22, s * 0.32, s * 0.16); }
  });
  const built = (kind: Box["kind"]) => track.boxes.filter(b => b.kind === kind);
  scene.add(boxMesh(built("tower"), [4.2, 3.1], b => towerTints[b.tint], new THREE.MeshStandardMaterial({ map: facade, roughness: 0.85 })));
  scene.add(boxMesh(built("house"), [3.4, 2.9], b => houseTints[b.tint], new THREE.MeshStandardMaterial({ map: facade, roughness: 0.9 })));
  scene.add(boxMesh(built("seawall"), [2, 2], () => 0xd8d0c0, new THREE.MeshStandardMaterial({ roughness: 0.95 })));
  // Palms on the promenade: a trunk and a crown of fronds.
  const palms = built("palm"), fronds = Array.from({ length: 9 }, (_, i) => {
    const frond = new THREE.ConeGeometry(0.45, 3.4, 4, 1).rotateZ(Math.PI / 2 - 0.35).translate(1.6, -0.35, 0).rotateY(i / 9 * Math.PI * 2);
    return frond;
  });
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.2, 7.2, 7), new THREE.MeshStandardMaterial({ color: 0x8a7458, roughness: 1 }), palms.length);
  const crown = new THREE.InstancedMesh(mergeGeometries(fronds), new THREE.MeshStandardMaterial({ color: 0x3f7d3a, roughness: 0.9, flatShading: true }), palms.length);
  const matrix = new THREE.Matrix4();
  palms.forEach((p, i) => { trunk.setMatrixAt(i, matrix.makeTranslation(p.x, p.y, p.z)); crown.setMatrixAt(i, matrix.makeTranslation(p.x, p.y + 3.7, p.z)); });
  trunk.castShadow = crown.castShadow = true;
  scene.add(trunk, crown);

  // Ground: pavement under the city, sand west of the promenade and the sea beyond it.
  const plane = (color: number, x: number, width: number, y: number, rough = 1, metal = 0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, 1800).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
    mesh.position.set(x, y, -40);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  plane(0x6f6a62, 882.5, 1800, -0.03);
  plane(0xe6d3a8, -57.5, 80, -0.03);
  plane(0x2f7f93, -897.5, 1600, -0.5, 0.18, 0.2);

  // Bloom for lamps, flashes and sparks, then one grade that tightens and streaks with speed.
  const pipeline = new THREE.RenderPipeline(renderer), scenePass = pass(scene, camera), color = scenePass.getTextureNode();
  const rush = uniform(0), hurt = uniform(0);
  const lit = color.add(bloom(color, 0.28, 0.4, 1.2));
  const edge = smoothstep(0.3, 0.95, screenUV.sub(0.5).length().mul(1.35));
  const graded = lit.rgb.mul(float(1).sub(edge.mul(float(0.22).add(rush.mul(0.3)))));
  pipeline.outputNode = vec4(mix(graded, vec3(0.6, 0.05, 0.02), edge.mul(hurt).mul(0.55)), 1);

  return {
    scene, camera, rush, hurt,
    follow(x, y, z) { sun.target.position.set(x, y, z); sun.position.set(x - 90, y + 120, z + 60); },
    render: () => pipeline.render(),
    resize(width, height) { renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); },
  };
}
