// Render scene for the court: one warm afternoon sun, sky light, grounded materials and a short post stack.
import * as THREE from "three/webgpu";
import { builtinAOContext, float, mix, mrt, normalView, pass, screenUV, smoothstep, uniform, vec3, vec4 } from "three/tsl";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import skyFile from "./assets/sky/bambanani_sunset_2k.hdr?url";
import { loadModel, loadTexture } from "./assets";
import { props, solids, type Paint } from "./court";

const paints: Record<Paint, { set: string; tile: number; tint: number; rough?: number }> = {
  paving: { set: "PavingStones138", tile: 2.4, tint: 0xd8d2c6 },
  tile: { set: "Tiles139", tile: 1.6, tint: 0xe6ddd0 },
  concrete: { set: "Concrete034", tile: 2.6, tint: 0xcfcac2 },
  ochre: { set: "PaintedPlaster015", tile: 4.6, tint: 0xe2a94a },
  teal: { set: "PaintedPlaster015", tile: 4.6, tint: 0x4f9c98 },
  coral: { set: "PaintedPlaster015", tile: 4.6, tint: 0xdc7860 },
  white: { set: "PaintedPlaster015", tile: 4.6, tint: 0xece5d6 },
  dado: { set: "PaintedPlaster015", tile: 4.6, tint: 0x5e6f86 },
  wood: { set: "Wood051", tile: 1.4, tint: 0xb89a78 },
  metal: { set: "Metal046B", tile: 1, tint: 0x9a9a98, rough: 0.5 },
};

/** A box whose texture repeats by its size in metres, so every surface shares one texel density. */
function texturedBox(w: number, h: number, d: number, tile: number) {
  const geometry = new THREE.BoxGeometry(w, h, d), uv = geometry.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = faces[Math.floor(i / 4)];
    uv.setXY(i, uv.getX(i) * u / tile, uv.getY(i) * v / tile);
  }
  return geometry;
}

export type GraphicsQuality = "standard" | "balanced" | "low";

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  render(now: number): void;
  resize(width: number, height: number): void;
  setQuality(quality: GraphicsQuality): void;
  setBarrelSpent(id: number): void;
  restoreProps(): void;
  /** 0–1 pulses read by the grade: damage flash and how close the player is to being downed. */
  hurt: { value: number };
  fade: { value: number };
  flash: THREE.PointLight[];
  dispose(): void;
}

export async function buildStage(renderer: THREE.WebGPURenderer): Promise<Stage> {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(74, 1, 0.03, 220);
  scene.add(camera);

  const sky = await new HDRLoader().loadAsync(skyFile);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = scene.background = sky;
  scene.environmentIntensity = 0.7;
  scene.backgroundBlurriness = 0.18;
  scene.backgroundIntensity = 0.9;
  scene.fog = new THREE.Fog(0xd9c7b2, 30, 160);

  const sun = new THREE.DirectionalLight(0xffd9a8, 4.4);
  sun.position.set(-17, 17, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 4, far: 60 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 1.5;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0xa9825e, 0.4));
  const lamp = new THREE.PointLight(0xffb36b, 9, 8, 1.6);
  lamp.position.set(-9.8, 2.6, 6.8);
  scene.add(lamp);
  // The muzzle lights always exist. Changing the light count would recompile every material mid-fight.
  const flash = [0, 1].map(() => {
    const light = new THREE.PointLight(0xffc27a, 0, 9, 1.8);
    scene.add(light);
    return light;
  });

  const materials = new Map<Paint, THREE.MeshStandardMaterial>();
  const groups = new Map<Paint, THREE.BufferGeometry[]>();
  for (const solid of solids) {
    const paint = paints[solid.paint];
    const geometry = texturedBox(solid.size[0], solid.size[1], solid.size[2], paint.tile);
    if (solid.tilt) geometry.rotateX(solid.tilt);
    geometry.translate(...solid.at);
    groups.set(solid.paint, [...(groups.get(solid.paint) ?? []), geometry]);
  }
  for (const [name, geometries] of groups) {
    const paint = paints[name];
    const material = new THREE.MeshStandardMaterial({
      map: loadTexture(`textures/${paint.set}/Color.webp`, true), normalMap: loadTexture(`textures/${paint.set}/NormalGL.webp`),
      roughnessMap: loadTexture(`textures/${paint.set}/Roughness.webp`), color: paint.tint, roughness: 1, metalness: name === "metal" ? 0.85 : 0,
    });
    materials.set(name, material);
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }

  const models = new Map(await Promise.all([...new Set(props.map(prop => prop.model))].map(async name => [name, (await loadModel(name)).scene] as const)));
  const barrels = new Map<number, THREE.Object3D>();
  for (const [index, prop] of props.entries()) {
    const model = models.get(prop.model)!.clone();
    model.position.set(...prop.at);
    model.rotation.set(prop.flat ? Math.PI / 2 : 0, prop.yaw ?? 0, 0, "YXZ");
    model.traverse(node => { node.castShadow = node.receiveShadow = true; });
    if (prop.model === "Barrel_01") barrels.set(index, model);
    scene.add(model);
  }

  // Ambient occlusion grounds the cover and props, bloom carries the muzzle flash, and one grade finishes the frame.
  const pipeline = new THREE.RenderPipeline(renderer);
  const fastPipeline = new THREE.RenderPipeline(renderer);
  const standardPixelRatio = renderer.getPixelRatio();
  let quality: GraphicsQuality = "balanced", nextShadowUpdate = 0;
  const prePass = pass(scene, camera);
  prePass.setMRT(mrt({ output: normalView }));
  const occlusion = ao(prePass.getTextureNode("depth"), prePass.getTextureNode(), camera);
  occlusion.resolutionScale = 0.5;
  occlusion.radius.value = 0.5;
  const scenePass = pass(scene, camera);
  scenePass.contextNode = builtinAOContext(occlusion.getTextureNode().sample(screenUV).r);
  const color = scenePass.getTextureNode();
  const hurt = uniform(0), fade = uniform(0);
  const lit = color.add(bloom(color, 0.22, 0.35, 1.4));
  const edge = smoothstep(0.38, 0.95, screenUV.sub(0.5).length().mul(1.35));
  function grade(image: typeof lit) {
    const grey = image.rgb.dot(vec3(0.2126, 0.7152, 0.0722));
    const graded = mix(image.rgb, vec3(grey), fade.mul(0.85)).mul(float(1).sub(edge.mul(float(0.32).add(fade.mul(0.5)))));
    return vec4(mix(graded, vec3(0.55, 0.03, 0.02), edge.mul(hurt).mul(0.7)), 1);
  }
  pipeline.outputNode = grade(lit);
  fastPipeline.outputNode = grade(pass(scene, camera, { samples: 0 }).getTextureNode());

  return {
    scene, camera, hurt, fade, flash,
    render(now) {
      if (quality === "balanced" && now >= nextShadowUpdate) {
        sun.shadow.needsUpdate = true;
        nextShadowUpdate = now + 33;
      }
      (quality === "standard" ? pipeline : fastPipeline).render();
    },
    setQuality(next) {
      quality = next;
      renderer.shadowMap.enabled = quality !== "low";
      sun.shadow.autoUpdate = quality === "standard";
      sun.shadow.needsUpdate = true;
      nextShadowUpdate = 0;
      const shadowSize = quality === "standard" ? 4096 : 1024;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
    },
    setBarrelSpent(id) {
      const barrel = barrels.get(id);
      if (barrel) barrel.visible = false;
      sun.shadow.needsUpdate = true;
    },
    restoreProps() {
      for (const barrel of barrels.values()) barrel.visible = true;
      sun.shadow.needsUpdate = true;
    },
    resize(width, height) {
      const ratio = quality === "standard" ? standardPixelRatio : Math.min(
        standardPixelRatio,
        quality === "balanced" ? 1 : 0.75,
        Math.sqrt((quality === "balanced" ? 1_500_000 : 1_000_000) / (width * height)),
      );
      renderer.setDrawingBufferSize(width, height, ratio);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    dispose() {
      pipeline.dispose();
      fastPipeline.dispose();
      sky.dispose();
      for (const material of materials.values()) material.dispose();
    },
  };
}
