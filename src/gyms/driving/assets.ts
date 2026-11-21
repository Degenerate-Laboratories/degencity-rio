// Asset lookups for the gym.
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const models = import.meta.glob<string>("./assets/cars/*.glb", { eager: true, query: "?url", import: "default" });
const traffic = import.meta.glob<string>("../../world/traffic-assets/*.glb", { eager: true, query: "?url", import: "default" });
/** A prepared car body or its wheel, if that model has been built into assets/cars. */
export const carUrl = (name: string): string | undefined => models[`./assets/cars/${name}.glb`];

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const loadGlb = async (url: string) => (await gltf.loadAsync(url)).scene;
export const loadTraffic = (name: string) => loadGlb(traffic[`../../world/traffic-assets/${name}.glb`]);

/** A repeating texture painted on a canvas. */
export function paint(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void, repeat = true) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
