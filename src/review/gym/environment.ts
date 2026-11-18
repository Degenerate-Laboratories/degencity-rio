import * as THREE from "three/webgpu";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import asphaltColor from "./surfaces/asphalt-albedo.jpg";
import asphaltNormal from "./surfaces/asphalt-normal.jpg";
import asphaltRoughness from "./surfaces/asphalt-roughness.jpg";
import concreteColor from "./surfaces/concrete-albedo.jpg";
import concreteNormal from "./surfaces/concrete-normal.jpg";
import concreteRoughness from "./surfaces/concrete-roughness.jpg";
import skyFile from "./surfaces/sky-light.hdr?url";
import { gymBuildings } from "../../sim/gym-layout";

export type RioLight = "day" | "dusk" | "night";

const dayCycle = {
  day: { fog: 0xb6c9d2, color: 0xfff0d8, sun: 2.5, sky: 1.1, ibl: 0.58, practical: 0 },
  dusk: { fog: 0x858d9e, color: 0xffae75, sun: 1.65, sky: 0.69, ibl: 0.28, practical: 31 },
  night: { fog: 0x283952, color: 0x9db6ee, sun: 0.32, sky: 0.39, ibl: 0.12, practical: 48 },
};

type Box = readonly [x: number, y: number, z: number, w: number, h: number, d: number, color: number];

function instanceBoxes(group: THREE.Object3D, cubes: Box[], material: THREE.MeshStandardMaterial) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, cubes.length);
  const transform = new THREE.Object3D();
  const tint = new THREE.Color();
  for (const [index, [x, y, z, w, h, d, color]] of cubes.entries()) {
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
    mesh.setColorAt(index, tint.setHex(color));
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function skyGradient(colors: [string, string, string]) {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, colors[0]);
  g.addColorStop(0.34, colors[1]);
  g.addColorStop(0.50, colors[2]);
  g.addColorStop(1, colors[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function mosaic() {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 768;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#77746e";
  ctx.fillRect(0, 0, 768, 768);
  let seed = 1103;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const tile = 12;
  for (let y = 0; y < 768; y += tile) {
    for (let x = 0; x < 768; x += tile) {
      const wave = (y / 768 * 2 + Math.sin(x / 768 * Math.PI * 4) * 0.39 + 4) % 1;
      const level = Math.round((wave < 0.42 ? 50 : 206) + random() * 25);
      ctx.fillStyle = `rgb(${level + 5},${level + 2},${level})`;
      ctx.fillRect(x + 1, y + 1, tile - 1 - random() * 1.8, tile - 1 - random() * 1.8);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 14);
  texture.anisotropy = 4;
  return texture;
}

function streetscape(parent: THREE.Scene, wall: THREE.MeshStandardMaterial) {
  const group = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.20 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.52, roughness: 0.46 });
  const facade: Box[] = [];
  const glazing: Box[] = [];
  const trim: Box[] = [];
  const body: Box[] = [];
  for (let index = 0; index < 11; index++) {
    const x = -50 + index * 9.5;
    const z = -32 - (index % 4) * 1.2;
    const floors = [6, 7, 6, 9, 7, 5, 8, 7, 6, 9, 5][index];
    const w = 7.1 + (index % 3) * 0.65;
    const h = floors * 2.85;
    const color = [0xb8a991, 0xa9b9b7, 0xd0bfab, 0xbab0a2][index % 4];
    body.push([x, h / 2, z, w, h, 7.8, color]);
    trim.push([x, h + 0.26, z, w + 0.17, 0.52, 8, 0xafa89c]);
    for (let floor = 0; floor < floors; floor++) {
      const y = floor * 2.85 + 1.75;
      for (let col = -1; col <= 1; col++) {
        const bay = x + col * w * 0.29;
        const windowShade = [0x77939f, 0x53656e, 0x998d76, 0x677f86][(index + floor * 3 + col + 1) % 4];
        glazing.push([bay, y, z + 3.915, 1.63, 1.22, 0.065, windowShade]);
        facade.push([bay, y - 0.67, z + 4.02, 1.8, 0.11, 0.29, 0xc9bba6]);
        trim.push([bay, y + 0.66, z + 4, 1.78, 0.08, 0.19, 0x69625b]);
        trim.push([bay, y, z + 3.98, 0.048, 1.27, 0.19, 0x69625b]);
      }
      if (index % 3 !== 1) {
        facade.push([x, y - 0.90, z + 4.43, w * 0.89, 0.18, 1.12, color]);
        trim.push([x, y - 0.44, z + 4.95, w * 0.89, 0.055, 0.05, 0x58686a]);
        for (let rail = -2; rail <= 2; rail++) trim.push([x + rail * w * .17, y - .62, z + 4.95, 0.035, 0.43, 0.04, 0x58686a]);
      }
    }
  }

  const outlines: Record<string, [number, number, number]> = {
    "oficina-sol": [8, 4.2, 5.6], "radio-horizonte": [8.5, 9.4, 6.5],
    "mare-alta": [9.8, 4.8, 6.2], "posto-azul": [4.7, 3, 3.8],
  };
  for (const { id, x, z } of gymBuildings) {
    if (id === "radio-horizonte") continue;
    const [w, h, d] = outlines[id];
    const facing = z + d / 2;
    const color = id === "posto-azul" ? 0x9aaca4 : 0xd7cbc0;
    body.push([x, h / 2, z, w, h, d, color]);
    trim.push([x, h - .22, z, w + .26, .17, d + .24, 0x8a8179]);
    facade.push([x, 2.78, facing + .46, w * .94, .16, 1.18, 0x877e72]);
    if (id === "oficina-sol") {
      trim.push([x, 1.27, facing + .061, 4.67, 2.5, .15, 0x535957]);
      for (let i = 1; i < 17; i++) trim.push([x, i * .14, facing + .15, 4.67, .019, .043, 0x343d40]);
    } else {
      for (let col = -1; col <= 1; col++) {
        const bx = x + col * w * .277;
        glazing.push([bx, 1.46, facing + .015, w * .238, 2.1, .115, 0x56676b]);
        trim.push([bx, 1.45, facing + .081, .046, 2.14, .151, 0x787d77]);
      }
    }
    for (let floor = 1; floor < Math.floor(h / 2.8); floor++) {
      for (let col = -1; col <= 1; col++) {
        const bx = x + col * w * .28;
        glazing.push([bx, floor * 2.75 + 1.32, facing + .016, w * .20, 1.17, .08, 0x58717f]);
        facade.push([bx, floor * 2.75 + .69, facing + .09, w * .225, .10, .28, 0xb6a89b]);
      }
    }
  }

  instanceBoxes(group, body, wall);
  instanceBoxes(group, facade, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.71 }));
  instanceBoxes(group, trim, metal);
  instanceBoxes(group, glazing, glass);
  parent.add(group);
}

function palm(scene: THREE.Scene, x: number, z: number, height: number, index: number) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 0, z),
    new THREE.Vector3(x + .13, height * .31, z + .05),
    new THREE.Vector3(x + .41, height * .71, z + .22),
    new THREE.Vector3(x + .60, height, z + .33),
  ]);
  const bark = new THREE.MeshStandardMaterial({ color: 0x817363, roughness: .92 });
  const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 17, .13, 9, false), bark);
  stem.castShadow = true;
  stem.receiveShadow = true;
  scene.add(stem);
  const crown = curve.getPoint(1);
  const fronds = new THREE.MeshStandardMaterial({ color: 0x41543b, side: THREE.DoubleSide, roughness: .85 });
  const leaves: number[] = [];
  const frondCount = 10;
  for (let frond = 0; frond < frondCount; frond++) {
    const direction = frond * Math.PI * 2 / frondCount + index * .51;
    const length = 1.38 + .84 * (.5 + .5 * Math.sin(frond * 8.1 + index));
    const acrossX = -Math.sin(direction);
    const acrossZ = Math.cos(direction);
    for (let segment = 1; segment < 13; segment++) {
      const a = segment / 13;
      const b = (segment + .8) / 13;
      const point = (t: number, width: number) => [
        crown.x + Math.cos(direction) * length * t + acrossX * width,
        crown.y + Math.sin(t * Math.PI) * .49 - t * t * (1.16 + frond % 3 * .06),
        crown.z + Math.sin(direction) * length * t + acrossZ * width,
      ];
      const spread = .26 * Math.sin(a * Math.PI) * (1 - a * .22);
      leaves.push(...point(a, 0), ...point(b, spread), ...point(b, 0));
      leaves.push(...point(a, 0), ...point(b, 0), ...point(b, -spread));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(leaves, 3));
  geometry.computeVertexNormals();
  const leavesMesh = new THREE.Mesh(geometry, fronds);
  leavesMesh.castShadow = true;
  scene.add(leavesMesh);
}

export function addModernEnvironment(scene: THREE.Scene) {
  const stored = new Set<THREE.Texture>();
  const textureLoader = new THREE.TextureLoader();
  function tex(url: string, width: number, height: number, color = false) {
    const map = textureLoader.load(url);
    map.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(width, height);
    map.anisotropy = 4;
    stored.add(map);
    return map;
  }
  function groundMaterial(urls: [string, string, string], w: number, h: number, color: number, wet: boolean) {
    return new THREE.MeshPhysicalMaterial({
      color,
      map: tex(urls[0], w, h, true),
      normalMap: tex(urls[1], w, h),
      roughnessMap: tex(urls[2], w, h),
      normalScale: new THREE.Vector2(.54, .54),
      roughness: wet ? .78 : 1,
      clearcoat: wet ? .22 : .02,
      clearcoatRoughness: .31,
    });
  }
  function patch(x: number, width: number, depth: number, y: number, material: THREE.Material) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, 0);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const concrete = [concreteColor, concreteNormal, concreteRoughness] as [string, string, string];
  const paving = mosaic();
  stored.add(paving);
  patch(-9, 9, 55, .012, groundMaterial([asphaltColor, asphaltNormal, asphaltRoughness], 4.3, 26, 0xacb2b4, true));
  patch(7.7, 24.4, 55, .01, groundMaterial(concrete, 12, 27, 0xa7aeb1, false));
  patch(24.1, 8.4, 55, .013, groundMaterial(concrete, 4, 27, 0xc4b6a7, false));
  const promenade = new THREE.MeshStandardMaterial({ map: paving, roughness: .76, color: 0xe2ded4 });
  patch(-2.05, 4.8, 55, .015, promenade);
  patch(31.1, 5.6, 55, .014, promenade);
  const curb = new THREE.MeshStandardMaterial({ color: 0x899093, roughness: .84 });
  instanceBoxes(scene, [
    [-4.42, .048, 0, .20, .096, 54.7, 0xffffff],
    [-13.57, .048, 0, .20, .096, 54.7, 0xffffff],
  ], curb);
  patch(38, 8, 130, .011, new THREE.MeshStandardMaterial({ color: 0xbaa58a, roughness: .92 }));
  patch(69, 58, 180, .017, new THREE.MeshStandardMaterial({ color: 0x326678, roughness: .26, metalness: .12 }));
  patch(44.2, 3.8, 130, .021, new THREE.MeshStandardMaterial({ color: 0x4f7980, roughness: .31, metalness: .06 }));
  patch(42.5, .27, 124, .029, new THREE.MeshStandardMaterial({ color: 0xafc5bf, roughness: .66 }));

  streetscape(scene, new THREE.MeshStandardMaterial({
    color: 0xffffff, map: tex(concreteColor, 2.2, 2.2, true),
    normalMap: tex(concreteNormal, 2.2, 2.2), normalScale: new THREE.Vector2(.24, .24), roughness: .86,
  }));

  for (const [index, [x, z, height]] of [[25, 12, 5.5], [31, 4, 6.4], [23, -6, 6.8], [31.5, -16, 5.6], [-21, -13, 7.3]].entries()) {
    palm(scene, x, z, height, index);
  }

  const white = new THREE.MeshStandardMaterial({ color: 0xd4c8ad, roughness: .75 });
  instanceBoxes(scene, [-12.1, -11.35, -10.6, -9.85, -9.1, -8.35, -7.6, -6.85, -6.1].map((x): Box => [x,.021,-17.5,.42,.008,2.55,0xffffff]), white);
  const poles = new THREE.MeshStandardMaterial({ color: 0x5b6361, metalness: .55, roughness: .60 });
  const bulbs = new THREE.MeshStandardMaterial({
    color: 0xfce1a6, emissive: 0xffb768, emissiveIntensity: .2, roughness: .35,
  });
  const lamps: THREE.PointLight[] = [];
  for (const z of [-20, -5, 10, 23]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.051, .088, 5.65, 10), poles);
    pole.position.set(-13.85, 2.825, z);
    scene.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(.64, .11, .27), bulbs);
    head.position.set(-13.54, 5.64, z);
    scene.add(head);
    const light = new THREE.PointLight(0xffb765, 0, 13, 2);
    light.position.set(-13.54, 5.47, z);
    scene.add(light);
    lamps.push(light);
  }

  const sky = new THREE.HemisphereLight(0xddeeff, 0xa89078, 1);
  const sun = new THREE.DirectionalLight(0xffecd2, 2.5);
  sun.position.set(-24, 38, 19);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -29;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 75;
  sun.shadow.normalBias = .045;
  sun.shadow.bias = -.0006;
  scene.add(sky, sun);
  const day = skyGradient(["#76a3c7", "#a8c6df", "#ced9db"]);
  const dusk = skyGradient(["#31465d", "#6b859f", "#bd8e84"]);
  const night = skyGradient(["#132035", "#2e455e", "#475769"]);
  for (const look of [day, dusk, night]) stored.add(look);
  let skyMap: THREE.DataTexture | undefined;
  let current: RioLight = "dusk";
  let stopped = false;
  const setLight = (name: RioLight) => {
    current = name;
    const preset = dayCycle[name];
    scene.background = name === "night" ? night : name === "dusk" ? dusk : skyMap ?? day;
    scene.backgroundIntensity = name === "day" && skyMap ? .82 : 1;
    scene.fog = new THREE.FogExp2(preset.fog, name === "night" ? .018 : .0108);
    scene.environmentIntensity = preset.ibl;
    sky.intensity = preset.sky;
    sun.intensity = preset.sun;
    sun.color.setHex(preset.color);
    bulbs.emissiveIntensity = name === "day" ? .18 : 2.2;
    for (const light of lamps) light.intensity = preset.practical;
  };
  setLight(current);
  void new HDRLoader().loadAsync(skyFile).then((data) => {
    if (stopped) {
      data.dispose();
      return;
    }
    data.mapping = THREE.EquirectangularReflectionMapping;
    stored.add(data);
    skyMap = data;
    scene.environment = data;
    setLight(current);
  }).catch((error: unknown) => console.warn("Rio sky environment unavailable", error));
  return {
    setLight,
    destroy() {
      stopped = true;
      for (const texture of stored) texture.dispose();
      sun.shadow.dispose();
    },
  };
}
