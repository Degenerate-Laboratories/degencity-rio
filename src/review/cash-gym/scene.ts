import * as T from "three/webgpu";
import { loadReviewEnvironment } from "../../content/realistic/lighting";
import { loadRealisticReviewModel, spinRealisticVehicleWheels } from "../../content/realistic/models";
import { cashSet, type CashGymSimulation } from "../../sim/cash-gym";
import asphalt from "../gym/surfaces/asphalt-albedo.jpg";
import asphaltNormal from "../gym/surfaces/asphalt-normal.jpg";
import asphaltRough from "../gym/surfaces/asphalt-roughness.jpg";
import concrete from "../gym/surfaces/concrete-albedo.jpg";
import concreteNormal from "../gym/surfaces/concrete-normal.jpg";

function randomFrom(seed: number) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  };
}

function texturedCanvas(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas textures unavailable");
  draw(ctx, width, height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 6;
  return texture;
}

function wornTiles() {
  return texturedCanvas(512, 512, (ctx) => {
    const rand = randomFrom(558);
    ctx.fillStyle = "#736b55";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        const shade = 142 + Math.round(rand() * 34);
        ctx.fillStyle = `rgb(${shade + 12},${shade + 6},${shade - 10})`;
        ctx.fillRect(x + 1, y + 1, 61, 61);
        ctx.strokeStyle = "#c8b59866";
        ctx.strokeRect(x + 1.5, y + 1.5, 59, 59);
        for (let i = 0; i < 25; i++) {
          const diameter = 1 + rand() * 5;
          ctx.fillStyle = rand() > .75 ? "#58432f34" : "#52422c15";
          ctx.fillRect(x + rand() * 58, y + rand() * 58, diameter, diameter * .67);
        }
        if (rand() > .69) {
          ctx.fillStyle = "#6354459e";
          ctx.beginPath();
          ctx.moveTo(x + 61, y + 61);
          ctx.lineTo(x + 38 + rand() * 13, y + 61);
          ctx.lineTo(x + 47, y + 56);
          ctx.lineTo(x + 60, y + 34 + rand() * 15);
          ctx.fill();
        }
      }
    }
  });
}

function reflectionTexture(color: string, seed: number) {
  return texturedCanvas(128, 288, (ctx, w, h) => {
    const rng = randomFrom(seed);
    for (let i = 0; i < 2400; i++) {
      const y = rng();
      const pool = .1 + Math.abs(Math.sin(y * 38 + seed)) ** 1.8 * .68;
      const width = (.2 + y * .76) * pool;
      const x = .47 + Math.sin(y * 12) * .12 + (rng() - .5) * width;
      const decay = 1 - y * .9;
      ctx.globalAlpha = rng() * decay * pool * .56;
      ctx.fillStyle = color;
      ctx.fillRect(x * w, y * h, .5 + rng() * 5.8, .42 + rng() * 1.35);
    }
  });
}

function disposeObject(root: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>();
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  root.traverse((child) => {
    if (!(child instanceof T.Mesh)) return;
    geometries.add(child.geometry);
    const parts = Array.isArray(child.material) ? child.material : [child.material];
    for (const part of parts) materials.add(part);
  });
  for (const mat of materials) {
    for (const val of Object.values(mat)) if (val instanceof T.Texture) textures.add(val);
    mat.dispose();
  }
  for (const geo of geometries) geo.dispose();
  for (const tex of textures) tex.dispose();
}

export function makeCashScene() {
  const scene = new T.Scene();
  scene.background = new T.Color(0x172c47);
  scene.fog = new T.FogExp2(0x24354b, .034);
  scene.add(new T.HemisphereLight(0xa9b9d3, 0x574b3b, .94));
  const sky = new T.DirectionalLight(0xa0bded, .82);
  sky.position.set(2, 10, 7);
  scene.add(sky);

  const texLoader = new T.TextureLoader();
  function load(src: string, x: number, y: number, color = false) {
    const map = texLoader.load(src);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(x, y);
    map.anisotropy = 6;
    if (color) map.colorSpace = T.SRGBColorSpace;
    return map;
  }

  function matte(color: number, roughness = .7, metalness = 0) {
    return new T.MeshStandardMaterial({ color, roughness, metalness });
  }

  function box(w: number, h: number, d: number, mat: T.Material, x: number, y: number, z: number, parent: T.Object3D = scene) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const groundTexture = load(asphalt, 3, 7, true);
  const pavement = new T.MeshPhysicalMaterial({
    color: 0xb9b3a9,
    map: groundTexture,
    normalMap: load(asphaltNormal, 3, 7),
    normalScale: new T.Vector2(.34, .34),
    roughnessMap: load(asphaltRough, 3, 7),
    roughness: .59,
    clearcoat: .35,
    clearcoatRoughness: .43,
    metalness: .07,
  });
  const floor = new T.Mesh(new T.PlaneGeometry(10.1, 20.7), pavement);
  floor.rotateX(-Math.PI / 2);
  floor.position.z = -1.1;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallNormal = load(concreteNormal, 2, 4);
  const wall = new T.MeshStandardMaterial({
    color: 0x8c8b83, roughness: .87, map: load(concrete, 2, 4, true), normalMap: wallNormal,
    normalScale: new T.Vector2(.24, .24),
  });
  const warmPlaster = wall.clone();
  warmPlaster.color.setHex(0xb7a995);
  const darkPlaster = wall.clone();
  darkPlaster.color.setHex(0x5c625a);
  const tileMap = wornTiles();
  const tiled = new T.MeshStandardMaterial({ map: tileMap, normalMap: wallNormal, roughness: .63, normalScale: new T.Vector2(.14, .14) });
  const dark = matte(0x263038, .61, .37);
  const pipes = matte(0x273f3b, .53, .45);
  const steel = matte(0x4d443a, .54, .57);
  const rubber = matte(0x171a16, .86);
  const shelfMat = matte(0x815237, .71);
  const green = matte(0x16443a, .59, .3);

  box(.32, 6.6, 18.8, wall, -4.49, 3.3, -.5);
  box(.37, 3.4, 18.85, darkPlaster, 4.55, 1.7, -.5);
  box(.12, .19, 18.6, warmPlaster, 4.34, 3.45, -.5);
  box(.16, .14, 16.3, darkPlaster, -4.25, .075, -.16);
  box(.16, .14, 16.3, wall, 4.29, .075, -.16);

  // Roller shutter and stained counter at the near left edge.
  const shutter = new T.Group();
  shutter.position.set(-4.245, 0, 2.66);
  shutter.rotation.y = Math.PI / 2;
  scene.add(shutter);
  box(3.7, 3.23, .07, dark, 0, 1.74, -.05, shutter);
  for (let row = 0; row < 33; row++) {
    const weather = row % 8 === 3 ? steel : row % 3 === 0 ? dark : pipes;
    box(3.62, .064, .041, weather, 0, .145 + row * .097, .018, shutter);
  }
  box(.095, 3.28, .11, steel, -1.86, 1.76, .045, shutter);
  box(.095, 3.28, .11, steel, 1.86, 1.76, .045, shutter);
  box(3.8, .16, .15, steel, 0, 3.37, .05, shutter);
  box(.92, .15, 3.12, warmPlaster, -3.94, .87, 3.28);
  box(.77, .82, .42, wall, -3.99, .4, 4.57);
  box(.77, .82, .42, wall, -3.99, .4, 1.98);
  const crate = matte(0x767668, .82);
  const crateBacking = matte(0x3b4034, .9);
  box(.53, .32, .68, crateBacking, -3.88, 1.1, 4.66);
  for (let i = 0; i < 12; i++) {
    box(.033, .31, .018, crate, -4.125 + i * .045, 1.1, 5.009);
    box(.018, .31, .026, crate, -3.604, 1.1, 4.36 + i * .053);
  }
  box(.57, .035, .73, crate, -3.88, 1.282, 4.66);

  // An open recess presents the single fictional game interact.
  const bayX = -2.83;
  const bayZ = -1.39;
  box(2.98, 3.68, .18, tiled, bayX, 1.84, -3.16);
  box(.20, 3.34, 2.1, tiled, -4.2, 1.67, -2.20);
  box(.20, 3.34, 2.1, tiled, -1.39, 1.67, -2.20);
  box(3.38, .4, 2.56, warmPlaster, -2.81, 3.47, -2.06);
  box(2.92, .06, 1.94, tiled, bayX, .024, -2.14);
  box(.67, 3.25, .19, tiled, -3.88, 1.625, bayZ);
  box(.64, 3.25, .19, tiled, -1.70, 1.625, bayZ);
  box(3.03, .64, .18, tiled, bayX, 2.97, bayZ);
  box(1.88, .12, .12, steel, bayX, 2.67, bayZ + .12);
  box(.085, 2.64, .12, steel, -3.74, 1.32, bayZ + .12);
  box(.085, 2.64, .12, steel, -1.92, 1.32, bayZ + .12);

  const roomDoor = new T.Group();
  roomDoor.position.set(-1.91, .02, bayZ + .11);
  roomDoor.rotation.y = 2.13;
  scene.add(roomDoor);
  box(.99, 2.59, .045, steel, -.5, 1.3, 0, roomDoor);
  box(.058, .19, .065, dark, -.84, 1.06, .035, roomDoor);
  box(.16, .028, .071, steel, -.76, 1.08, .04, roomDoor);
  for (let row = 0; row < 6; row++) box(.65, .027, .019, dark, -.5, .31 + .045 * row, .03, roomDoor);

  const lettering = texturedCanvas(512, 114, (ctx, w, h) => {
    ctx.font = "900 86px Impact, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#36251c";
    ctx.fillText("CAIXA", 17, h * .53, w - 30);
  });
  const sign = new T.Mesh(new T.PlaneGeometry(1.19, .269), new T.MeshBasicMaterial({ map: lettering, transparent: true, depthWrite: false }));
  sign.position.set(-3.07, 2.977, bayZ + .113);
  scene.add(sign);

  box(.9, .77, .44, dark, -3.49, 1.74, -2.84);
  box(.99, .065, .51, shelfMat, -3.49, 2.05, -2.80);
  box(.99, .065, .51, shelfMat, -3.49, 1.62, -2.80);
  box(.28, .18, .28, shelfMat, -3.57, 1.75, -2.64);
  box(.4, .15, .28, steel, -3.45, 2.16, -2.64);
  box(1.04, 1.31, .64, steel, -2.73, .71, -1.88);
  box(1.089, .11, .66, dark, -2.73, 1.37, -1.88);
  const drawer = new T.Group();
  drawer.position.set(-2.73, 1.23, -1.52);
  scene.add(drawer);
  box(1.11, .066, .57, dark, 0, 0, .15, drawer);
  box(1.11, .111, .046, steel, 0, .021, .437, drawer);
  box(.052, .127, .58, steel, -.54, .035, .152, drawer);
  box(.052, .127, .58, steel, .54, .035, .152, drawer);
  box(.14, .031, .032, rubber, 0, .026, .473, drawer);
  const money = new T.Group();
  drawer.add(money);
  const bills = matte(0xd6c095, .88);
  const billsEdge = matte(0x7b7850, .8);
  const paperBand = matte(0xf2dba2, .75);
  for (let i = 0; i < 5; i++) {
    const stack = new T.Group();
    const frontRow = i < 3;
    stack.position.set((i % 3 - 1) * .296, frontRow ? .065 : .078, frontRow ? .276 : .045);
    stack.rotation.set(.36, .08 * (i % 3 - 1), 0);
    money.add(stack);
    const height = .11 + .024 * (i % 2);
    box(.226, height, .171, bills, 0, height / 2, 0, stack);
    for (let edge = 1; edge < 6; edge++) box(.227, .003, .172, billsEdge, 0, height * edge / 6, 0, stack);
    box(.072, height + .008, .18, paperBand, 0, height / 2, 0, stack);
  }

  // The rest of the lane and its barred teal exit.
  box(2.29, 3.1, .25, darkPlaster, -3.35, 1.55, -7.9);
  box(2.04, 3.1, .25, wall, 3.55, 1.55, -7.9);
  const gate = new T.Group();
  gate.position.set(-1.94, .02, cashSet.gate.z);
  scene.add(gate);
  box(4.84, 2.73, .087, green, 2.42, 1.38, 0, gate);
  for (let row = 0; row < 19; row++) {
    box(.019, 2.66, .025, pipes, row * .263 + .05, 1.38, .06, gate);
  }
  box(4.89, .106, .101, pipes, 2.42, 2.753, 0, gate);
  box(4.89, .108, .101, pipes, 2.42, .77, .022, gate);
  box(.063, 2.764, .116, pipes, 2.42, 1.38, .056, gate);
  box(.095, .051, .033, steel, 2.67, 1.12, .087, gate);
  box(9.31, .10, .31, warmPlaster, 0, .052, -8.06);

  for (const x of [-4.1, -1.3]) {
    const pipe = new T.Mesh(new T.CylinderGeometry(.044, .044, 4.57, 10), pipes);
    pipe.position.set(x, 2.47, -1.4);
    scene.add(pipe);
  }
  box(.3, .59, .11, dark, -1.27, 1.7, bayZ + .01);
  box(.03, .031, .028, paperBand, -1.21, 1.89, bayZ + .074);
  for (let y = 0; y < 3; y++) box(3.7, .04, .047, pipes, -2.7, 3.64 + y * .12, bayZ + .065);
  const curb = box(.41, .11, 5.45, warmPlaster, -4.08, .055, 1.31);
  curb.rotation.y = -.018;
  const barrel = new T.Mesh(new T.CylinderGeometry(.245, .218, .66, 20), green);
  barrel.position.set(-3.91, .36, -.65);
  scene.add(barrel);
  const lid = new T.Mesh(new T.CylinderGeometry(.25, .25, .048, 20), rubber);
  lid.position.set(-3.91, .699, -.65);
  scene.add(lid);
  for (let i = 0; i < 3; i++) {
    const pipe = new T.Mesh(new T.CylinderGeometry(.024, .024, 5.29, 8), pipes);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(-4.235 + i * .073, 3.63, 1.31);
    scene.add(pipe);
  }

  function practical(x: number, y: number, z: number, hex: number, strength: number, range: number) {
    const glow = new T.MeshBasicMaterial({ color: hex });
    const lamp = new T.Mesh(new T.CylinderGeometry(.117, .117, .214, 14), glow);
    lamp.position.set(x, y, z);
    scene.add(lamp);
    for (const height of [-.092, .078]) {
      const frame = new T.Mesh(new T.CylinderGeometry(.133, .133, .026, 14), dark);
      frame.position.set(x, y + height, z);
      scene.add(frame);
    }
    for (let i = 0; i < 6; i++) {
      const frame = new T.Mesh(new T.CylinderGeometry(.008, .008, .19, 6), dark);
      frame.position.set(x + Math.cos(i * Math.PI / 3) * .128, y, z + Math.sin(i * Math.PI / 3) * .128);
      scene.add(frame);
    }
    const light = new T.PointLight(hex, strength, range, 2);
    light.position.set(x, y - .09, z + .032);
    scene.add(light);
  }

  practical(-2.72, 3.13, -1.0, 0xffac4d, 6.3, 4.8);
  practical(-1.93, 2.99, cashSet.gate.z + .17, 0x9eed94, 12, 7);
  practical(3.67, 2.92, -5.4, 0xe4bb76, 6.5, 5.4);
  const downlight = new T.SpotLight(0xffad58, 14, 5.8, .81, .66, 2);
  downlight.position.set(-2.72, 2.98, -.99);
  downlight.target.position.set(-2.72, 1.22, -1.54);
  scene.add(downlight, downlight.target);
  const roomFill = new T.PointLight(0xe38945, 4.2, 4.6);
  roomFill.position.set(-3.38, 2.2, -2.34);
  scene.add(roomFill);

  function reflection(x: number, z: number, width: number, depth: number, color: string, seed: number) {
    const material = new T.MeshBasicMaterial({
      map: reflectionTexture(color, seed), transparent: true, depthWrite: false, opacity: .66,
      blending: T.AdditiveBlending,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(width, depth), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, .012, z + depth / 2);
    scene.add(mesh);
  }
  reflection(-2.00, -.74, 3.19, 5.5, "#d59958", 317);
  reflection(-.57, -7.64, 2.72, 7.5, "#86ae86", 558);

  const haze = wall.clone();
  haze.color.setHex(0x858f99);
  const windows = matte(0x273445, .45, .26);
  const windowLight = new T.MeshBasicMaterial({ color: 0xb78d62 });
  const silhouette = matte(0x333d4c);
  for (let i = 0; i < 5; i++) {
    const x = -9.4 + i * 4.72;
    const z = -14 - (i % 3) * 2.2;
    const floors = 3 + i % 3;
    box(4.09, 2.55 * floors, 3.65, haze, x, floors * 1.275, z);
    box(4.18, .16, 3.75, darkPlaster, x, floors * 2.55, z);
    for (let level = 0; level < floors; level++) {
      const y = 1.4 + level * 2.55;
      for (let col = 0; col < 3; col++) {
        const wx = x + (col - 1) * 1.2;
        const lit = col === 1 && (i + level) % 3 === 1 ? windowLight : windows;
        box(.82, .88, .045, lit, wx, y, z + 1.835);
        box(.04, .9, .06, silhouette, wx, y, z + 1.871);
      }
      box(3.89, .13, .66, haze, x, y - .65, z + 2.08);
      box(3.84, .055, .065, silhouette, x, y -.13, z + 2.37);
      for (let r = 0; r < 14; r++) {
        box(.02, .51, .045, silhouette, x - 1.80 + r * .277, y - .39, z + 2.38);
      }
    }
  }

  const palms = new T.Group();
  const greenLeaves = matte(0x203328, .84);
  greenLeaves.side = T.DoubleSide;
  const trunk = new T.Mesh(new T.CylinderGeometry(.13, .22, 6.6, 10), steel);
  trunk.position.set(5.58, 3.26, -3.84);
  trunk.rotation.z = .10;
  palms.add(trunk);
  for (let leaf = 0; leaf < 11; leaf++) {
    const theta = leaf * Math.PI * 2 / 11;
    const length = 2.02 + .8 * Math.sin(leaf * 2.6) ** 2;
    const p = (s: number, w: number) => [
      Math.cos(theta) * s * length + Math.sin(theta) * w,
      Math.sin(Math.PI * s) * (.27 + .028 * leaf) - s * s * 1.46,
      Math.sin(theta) * s * length - Math.cos(theta) * w,
    ];
    const vertices: number[] = [];
    for (let strip = 0; strip < 22; strip++) {
      const start = strip / 22;
      const end = (strip + 1) / 22;
      const width = .28 * Math.sin(start * Math.PI) ** .78;
      const spineWidth = .022 * (1 - start);
      const a = p(start, -spineWidth);
      const b = p(start, spineWidth);
      const c = p(end, -spineWidth * .95);
      const d = p(end, spineWidth * .95);
      vertices.push(...a, ...b, ...c, ...b, ...d, ...c);
      vertices.push(...a, ...p(Math.min(1, end + .093), -width), ...c);
      vertices.push(...b, ...d, ...p(Math.min(1, end + .103), width));
    }
    const geo = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, greenLeaves);
    mesh.position.set(5.32, 6.44, -3.81);
    palms.add(mesh);
  }
  scene.add(palms);

  const car = new T.Group();
  car.position.set(cashSet.car.x, 0, cashSet.car.z);
  car.rotation.y = -.14;
  scene.add(car);
  const carMarker = box(1.7, 1.03, 3.78, matte(0xa59a82, .72), 0, .62, 0, car);
  carMarker.visible = false;
  let carModel: T.Group | undefined;
  const originalPaintMaps = new Set<T.Texture>();
  let disposed = false;
  const ready = Promise.allSettled([
    loadRealisticReviewModel("hatchback").then((model) => {
      if (!model) throw new Error("Missing review hatchback");
      if (disposed) {
        disposeObject(model);
        return;
      }
      const size = new T.Box3().setFromObject(model, true).getSize(new T.Vector3());
      model.scale.setScalar(Math.min(1.94 / size.x, 4.03 / size.z));
      model.traverse((child) => {
        if (!(child instanceof T.Mesh)) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          if (!(material instanceof T.MeshStandardMaterial) || material.name !== "paint") continue;
          if (material.map) originalPaintMaps.add(material.map);
          material.map = null;
          material.color.setHex(0xdecaa1);
          material.roughness = .31;
          material.metalness = .16;
        }
      });
      car.add(model);
      carModel = model;
    }).catch(() => { carMarker.visible = true; }),
    loadReviewEnvironment().then((environment) => {
      if (disposed) {
        environment.dispose();
        return;
      }
      scene.environment = environment;
      scene.environmentIntensity = .24;
    }),
  ]);

  let slide = 0;
  let gateAngle = 0;
  let pullAway = 0;
  function update(sim: CashGymSimulation, dt: number) {
    const factor = 1 - Math.exp(-dt * 12);
    slide = T.MathUtils.lerp(slide, sim.phase === "approach" ? .11 : .43, factor);
    drawer.position.z = -1.52 + slide;
    money.visible = sim.phase === "approach";
    gateAngle = T.MathUtils.lerp(gateAngle, sim.gateOpen ? 1.55 : 0, factor);
    gate.rotation.y = gateAngle;
    pullAway = T.MathUtils.lerp(pullAway, sim.escape === "car" ? 11.0 : 0, factor * .19);
    car.position.z = cashSet.car.z + pullAway;
    if (carModel) spinRealisticVehicleWheels(carModel, pullAway / .27);
  }

  return {
    scene, ready, update,
    dispose() {
      disposed = true;
      scene.environment?.dispose();
      disposeObject(scene);
      for (const map of originalPaintMaps) map.dispose();
    },
  };
}
