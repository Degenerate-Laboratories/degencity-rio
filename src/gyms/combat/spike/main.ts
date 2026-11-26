// TSL wound spike: Davi on WebGPURenderer with bind-space ragged apertures,
// rim tint, skin blood, shadow/prepass cutouts and an aperture-clipped interior.
// Debug handle: window.__spike. Query: ?ao=1 runs the court's GTAO prepass, ?view=normal shows that prepass.
import * as THREE from "three/webgpu";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { builtinAOContext, mrt, normalView, pass, screenUV, vec4 } from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { loadModel } from "../assets";
import { addBindAttribute, createWoundField } from "./wound";

const hud = document.getElementById("hud")!;
const query = new URLSearchParams(location.search);

const renderer = new THREE.WebGPURenderer({ antialias: true, trackTimestamp: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !query.get("noshadow");
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
await renderer.init();
const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean; createNodeBuilder: (...a: unknown[]) => unknown; createRenderPipeline: (...a: unknown[]) => unknown };
if (backend.isWebGPUBackend !== true) {
  hud.textContent = "FAIL: WebGL fallback backend";
  throw new Error("Spike requires the WebGPU backend");
}
// Count shader builds and pipeline creations so a recompile is visible.
const counters = { nodeBuilds: 0, pipelines: 0 };
const programs: { stage: string; name: string; code: string }[] = [];
const createProgram = (backend as unknown as { createProgram: (p: { stage: string; name: string; code: string }) => unknown });
const originalProgram = createProgram.createProgram.bind(backend);
createProgram.createProgram = p => { programs.push({ stage: p.stage, name: p.name, code: p.code }); return originalProgram(p); };
for (const [key, name] of [["createNodeBuilder", "nodeBuilds"], ["createRenderPipeline", "pipelines"]] as const) {
  const original = backend[key].bind(backend);
  backend[key] = (...args: unknown[]) => { counters[name]++; return original(...args); };
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3b3f46);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 50);
camera.position.set(0.2, 1.35, 2.3);
camera.lookAt(0, 1.15, 0);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x6a5a4a, 1.1));
const sun = new THREE.DirectionalLight(0xfff0dd, 3.2);
sun.position.set(-1.6, 4.2, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -1, near: 0.5, far: 10 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ color: 0xb8ada0, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Same loader as the court: GLTFLoader + MeshoptDecoder through assets.ts.
const gltf = await loadModel("davi");
const names = gltf.parser.json.extras?.humanoid as Record<string, string>;
const root = gltf.scene;
scene.add(root);
root.updateMatrixWorld(true);
const bounds = new THREE.Box3().setFromObject(root, true);
root.position.y -= bounds.min.y;
root.updateMatrixWorld(true);
const bone = (role: string) => root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(names[role])) as THREE.Bone;

const field = createWoundField({
  store: query.get("store") === "texture" ? "texture" : "uniform",
  cull: query.get("cull") === "none" ? "none" : "vertex",
});
const skins: THREE.SkinnedMesh[] = [];
const converted = new Map<THREE.Material, THREE.Material>();
const info: string[] = [];
root.traverse(node => {
  const mesh = node as THREE.SkinnedMesh;
  if (!mesh.isMesh) return;
  mesh.castShadow = mesh.receiveShadow = true;
  if (!mesh.isSkinnedMesh) return;
  mesh.frustumCulled = false;
  skins.push(mesh);
  addBindAttribute(mesh);
  const source = mesh.material as THREE.MeshStandardMaterial;
  if (!converted.has(source)) converted.set(source, field.skinMaterial(source));
  mesh.material = converted.get(source)!;
  if (query.get("front")) mesh.material.side = THREE.FrontSide;
  const p = mesh.geometry.getAttribute("position");
  info.push(`${mesh.name}: ${source.type} map=${!!source.map} normalMap=${!!source.normalMap} pos=${(p.array as ArrayLike<number>).constructor.name}${p.normalized ? "/normalized" : ""} verts=${p.count}`);
});
console.log("skins", info.join("\n"));
const body = skins.reduce((a, b) => (a.geometry.getAttribute("position").count > b.geometry.getAttribute("position").count ? a : b));

// Bind-space frame of a bone: inverse(boneInverse) maps bone-local to the dqBind space.
const bindOf = (b: THREE.Bone) => body.skeleton.boneInverses[body.skeleton.bones.indexOf(b)].clone().invert();

// --- Interior: a ribcage-ish set fitted to the chest cross-section in bind space, mounted on the chest bone.
const chest = bone("upperChest") ?? bone("chest");
const chestBind = bindOf(chest);
const chestCentre = new THREE.Vector3().setFromMatrixPosition(chestBind);
const bindPositions = body.geometry.getAttribute("dqBind");
const slab = new THREE.Box3(), v = new THREE.Vector3();
for (let i = 0; i < bindPositions.count; i++) {
  v.fromBufferAttribute(bindPositions, i);
  if (Math.abs(v.y - chestCentre.y) < 0.03 && Math.abs(v.x - chestCentre.x) < 0.2) slab.expandByPoint(v);
}
const torso = { cx: (slab.min.x + slab.max.x) / 2, cz: (slab.min.z + slab.max.z) / 2, rx: (slab.max.x - slab.min.x) / 2, rz: (slab.max.z - slab.min.z) / 2 };
const interior: THREE.Mesh[] = [];
function interiorPart(geometries: THREE.BufferGeometry[], material: THREE.Material) {
  const geometry = mergeGeometries(geometries.map(g => g.toNonIndexed()));
  geometry.setAttribute("dqBind", geometry.getAttribute("position").clone());
  geometry.applyMatrix4(chestBind.clone().invert()); // bind space -> chest-bone local
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = false; // interior hides only behind skin; let the shadow show the aperture
  mesh.receiveShadow = true; // the intact skin shades it; light only enters through the (shadow-masked) hole
  chest.add(mesh);
  interior.push(mesh);
  return mesh;
}
const ribs: THREE.BufferGeometry[] = [];
for (let k = 0; k < 7; k++) {
  const y = chestCentre.y + 0.1 - k * 0.042, shrink = 0.8 - Math.abs(k - 2.5) * 0.025;
  ribs.push(new THREE.TorusGeometry(1, 0.06, 6, 40).rotateX(Math.PI / 2)
    .scale(torso.rx * shrink, 0.2, torso.rz * shrink).translate(torso.cx, y, torso.cz));
}
ribs.push(new THREE.BoxGeometry(0.03, 0.26, 0.012).translate(torso.cx, chestCentre.y - 0.02, torso.cz + torso.rz * 0.8));
const organs = [
  new THREE.SphereGeometry(1, 20, 14).scale(torso.rx * 0.32, 0.11, torso.rz * 0.45).translate(torso.cx - 0.07, chestCentre.y - 0.02, torso.cz + 0.01),
  new THREE.SphereGeometry(1, 20, 14).scale(torso.rx * 0.32, 0.11, torso.rz * 0.45).translate(torso.cx + 0.07, chestCentre.y - 0.02, torso.cz + 0.01),
  new THREE.SphereGeometry(1, 20, 14).scale(0.05, 0.065, 0.045).translate(torso.cx + 0.02, chestCentre.y - 0.07, torso.cz + torso.rz * 0.25),
];
const lining = new THREE.SphereGeometry(1, 28, 20).scale(torso.rx * 0.9, 0.24, torso.rz * 0.9).translate(torso.cx, chestCentre.y - 0.04, torso.cz);
interiorPart(ribs, field.interiorMaterial(0xc9a883, 0.47));
interiorPart(organs, field.interiorMaterial(0x8a2f3a, 0.28));
interiorPart([lining], field.interiorMaterial(0x451a21, 0.65, THREE.BackSide));

// --- Pose away from bind: raise the left arm, bend and twist the spine, tilt the head.
const rest = new Map<THREE.Object3D, THREE.Quaternion>();
const parentQ = new THREE.Quaternion(), turn = new THREE.Quaternion();
function rotateWorld(b: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  if (!rest.has(b)) rest.set(b, b.quaternion.clone());
  b.parent!.getWorldQuaternion(parentQ);
  turn.setFromAxisAngle(axis, angle);
  b.quaternion.premultiply(parentQ.clone().invert().multiply(turn).multiply(parentQ));
  b.updateMatrixWorld(true);
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
let raise = 1;
function pose(amount = raise) {
  raise = amount;
  for (const [b, q] of rest) b.quaternion.copy(q);
  root.updateMatrixWorld(true);
  rotateWorld(bone("spine"), X, 0.28 * amount);
  rotateWorld(bone("chest"), Z, -0.22 * amount);
  rotateWorld(bone("chest"), Y, 0.3 * amount);
  rotateWorld(bone("leftUpperArm"), Z, 1.9 * amount);
  rotateWorld(bone("leftLowerArm"), X, -0.9 * amount);
  rotateWorld(bone("rightUpperArm"), X, -0.8 * amount);
  rotateWorld(bone("head"), Z, 0.25 * amount);
}
pose(1);

// --- Shots: CPU raycast on the posed skin, then everything is converted into the dqBind space.
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
const skinMatrix = (mesh: THREE.SkinnedMesh, index: number) => {
  const { skinIndex, skinWeight } = mesh.geometry.attributes, m = new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), t = new THREE.Matrix4();
  for (let k = 0; k < 4; k++) {
    const w = skinWeight.getComponent(index, k);
    if (!w) continue;
    const j = skinIndex.getComponent(index, k);
    t.multiplyMatrices(mesh.skeleton.bones[j].matrixWorld, mesh.skeleton.boneInverses[j]);
    for (let e = 0; e < 16; e++) m.elements[e] += t.elements[e] * w;
  }
  return m; // maps dqBind space -> posed world
};
let nextId = 1;
type ShotOptions = { deep?: boolean; length?: number; width?: number; reach?: number; blood?: boolean };
function shoot(x: number, y: number, options: ShotOptions = {}) {
  pointer.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(pointer, camera);
  return fire(options);
}
function shootRay(origin: number[], direction: number[], options: ShotOptions = {}) {
  ray.set(new THREE.Vector3().fromArray(origin), new THREE.Vector3().fromArray(direction).normalize());
  return fire(options);
}
function fire({ deep = true, length = 0.13, width = 0.075, reach = 0.28, blood = true }: ShotOptions) {
  const t0 = performance.now();
  const hit = ray.intersectObjects(skins, false)[0];
  const t1 = performance.now();
  if (!hit?.face || !hit.barycoord) return { hit: false, raycastMs: t1 - t0 };
  const mesh = hit.object as THREE.SkinnedMesh, { a, b, c } = hit.face, bind = mesh.geometry.getAttribute("dqBind");
  const A = new THREE.Vector3().fromBufferAttribute(bind, a), B = new THREE.Vector3().fromBufferAttribute(bind, b), C = new THREE.Vector3().fromBufferAttribute(bind, c);
  const p = A.clone().multiplyScalar(hit.barycoord.x).addScaledVector(B, hit.barycoord.y).addScaledVector(C, hit.barycoord.z);
  const toWorld = skinMatrix(mesh, a), toBind = toWorld.clone().invert();
  const n = new THREE.Triangle(A, B, C).getNormal(new THREE.Vector3());
  const incoming = ray.ray.direction.clone().transformDirection(toBind);
  if (n.dot(incoming) > 0) n.negate();
  const down = new THREE.Vector3(0, -1, 0).transformDirection(toBind);
  const tangent = down.clone().addScaledVector(n, -down.dot(n)).normalize();
  if (tangent.lengthSq() < 0.5) tangent.set(1, 0, 0).addScaledVector(n, -n.x).normalize();
  const extent = new THREE.Vector2(length, width);
  const t2 = performance.now();
  field.addTear({ p, n, t: tangent, extent, previous: extent.clone().multiply(new THREE.Vector2(0.56, 0.3)), reach, deep });
  if (blood) field.addBlood(nextId++, p, n, down, Math.max(length, width) * 0.9);
  const t3 = performance.now();
  return { hit: true, mesh: mesh.name, raycastMs: t1 - t0, uploadMs: t3 - t2, bind: p.toArray().map(n => +n.toFixed(3)) };
}
renderer.domElement.addEventListener("pointerdown", e => console.log("shot", shoot(e.clientX, e.clientY)));

// --- Render: plain, or the court's GTAO prepass (mrt normalView) for proof that the mask reaches it.
let pipeline: THREE.RenderPipeline | null = null;
if (query.get("ao") || query.get("view") === "normal") {
  pipeline = new THREE.RenderPipeline(renderer);
  const prePass = pass(scene, camera);
  prePass.setMRT(mrt({ output: normalView }));
  if (query.get("view") === "normal") pipeline.outputNode = vec4(prePass.getTextureNode().rgb.mul(0.5).add(0.5), 1);
  else {
    const occlusion = ao(prePass.getTextureNode("depth"), prePass.getTextureNode(), camera);
    occlusion.resolutionScale = 0.5;
    const scenePass = pass(scene, camera);
    scenePass.contextNode = builtinAOContext(occlusion.getTextureNode().sample(screenUV).r);
    pipeline.outputNode = scenePass.getTextureNode();
  }
}

const frames: number[] = [], gpu: number[] = [];
let gpuPending = false;
let last = performance.now(), wave = false, clock = 0, warmup = 3;
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1, (now - last) / 1000);
  frames.push(now - last);
  if (frames.length > 600) frames.shift();
  last = now;
  clock += dt;
  field.update(dt);
  // Like the workshop's build group: interior only draws while a deep opening exists (discard defeats early-z).
  // Warm-up: hidden meshes are never compiled, so draw the interior for the first frames (through every
  // pass of the active pipeline) or the first deep wound would compile 3 pipelines mid-fight.
  const showInterior = warmup-- > 0 || field.deep;
  for (const mesh of interior) mesh.visible = showInterior && !query.get("nointerior");
  if (wave) pose(0.55 + 0.45 * Math.sin(clock * 2.4));
  const sampleGpu = !gpuPending && renderer.hasFeature("timestamp-query");
  (backend as unknown as { trackTimestamp: boolean }).trackTimestamp = sampleGpu;
  if (pipeline) pipeline.render(); else renderer.render(scene, camera);
  if (sampleGpu) {
    gpuPending = true;
    void renderer.resolveTimestampsAsync().then(ms => { if (ms) { gpu.push(ms); if (gpu.length > 300) gpu.shift(); } })
      .catch(() => {}).finally(() => { gpuPending = false; });
  }
  hud.textContent = `WebGPU backend: ${backend.isWebGPUBackend}\nsites ${field.sites.length}  node builds ${counters.nodeBuilds}  pipelines ${counters.pipelines}`;
});
addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

Object.assign(window, {
  __spike: {
    THREE, renderer, scene, camera, root, skins, field, counters, programs, sun, shoot, shootRay, pose, info, torso, chestCentre,
    backend: backend.isWebGPUBackend ? "webgpu" : "webgl",
    setWave(on: boolean) { wave = on; },
    frames: () => frames.slice(),
    gpu: () => gpu.slice(),
    view(eye: number[], target: number[]) { camera.position.fromArray(eye); camera.lookAt(new THREE.Vector3().fromArray(target)); },
    project(p: number[]) {
      const s = new THREE.Vector3().fromArray(p).project(camera);
      return [(s.x + 1) / 2 * innerWidth, (1 - s.y) / 2 * innerHeight];
    },
  },
});
