import * as THREE from "three/webgpu";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

import {files} from "./combat-asset-files";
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
export function loadModel(name:string,bytes?:ArrayBuffer):Promise<GLTF>{
  const url=assetUrl(`models/${name}.glb`);
  return bytes?gltf.parseAsync(bytes,new URL(".",new URL(url,document.baseURI)).href):gltf.loadAsync(url);
}

const textures = new THREE.TextureLoader();
export function loadTexture(path: string, color = false) {
  const texture = textures.load(assetUrl(path));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
