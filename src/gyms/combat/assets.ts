import * as THREE from "three/webgpu";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const files = import.meta.glob<string>("./assets/**/*.{glb,ogg,webp,bin}", { eager: true, query: "?url", import: "default" });
export const assetUrl = (path: string) => {
  const url = files[`./assets/${path}`];
  if (!url) throw new Error(`Missing gym asset ${path}`);
  return url;
};
export const assetPaths = (prefix: string) => Object.keys(files).map(key => key.slice(9)).filter(path => path.startsWith(prefix)).sort();

// The first-person rig names its arm textures as sibling files. Point those names at the bundled copies.
const manager = new THREE.LoadingManager();
manager.setURLModifier(url => files[`./assets/models/${url.split("/").pop()}`] ?? url);
const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
export const loadModel = (name: string): Promise<GLTF> => gltf.loadAsync(assetUrl(`models/${name}.glb`));

const textures = new THREE.TextureLoader();
export function loadTexture(path: string, color = false) {
  const texture = textures.load(assetUrl(path));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
