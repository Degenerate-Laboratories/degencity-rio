import { Box3, Group, LoadingManager, Vector3, type WebGPURenderer } from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import basisScript from "three/addons/libs/basis/basis_transcoder.js?url";
import basisWasm from "three/addons/libs/basis/basis_transcoder.wasm?url";

const maxModelBytes = 160 * 1024 * 1024;
const basisPath = "/review-local-basis/";

interface GltfDocument {
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  images?: { uri?: string }[];
  buffers?: { uri?: string }[];
}

function readEmbeddedManifest(bytes: ArrayBuffer): GltfDocument {
  const header = new DataView(bytes);
  if (bytes.byteLength < 20 || header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2
    || header.getUint32(8, true) !== bytes.byteLength || header.getUint32(16, true) !== 0x4e4f534a) {
    throw new Error("Choose a complete glTF 2.0 binary (.glb or .vrm).");
  }
  const length = header.getUint32(12, true);
  if (length < 2 || length > bytes.byteLength - 20) throw new Error("This file’s glTF manifest is incomplete.");
  const manifest = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length))) as GltfDocument;
  for (const resource of [...(manifest.images ?? []), ...(manifest.buffers ?? [])]) {
    if (resource.uri && !resource.uri.startsWith("data:")) {
      throw new Error("Export a self-contained GLB or VRM with its textures and geometry embedded.");
    }
  }
  if (manifest.extensionsRequired?.includes("KHR_draco_mesh_compression")) {
    throw new Error("For this viewer, export without Draco mesh compression.");
  }
  return manifest;
}

/** Opens an explicitly chosen local file. The model stays in browser memory. */
export async function loadLocalReviewModel(file: File, renderer: WebGPURenderer): Promise<Group> {
  if (file.size > maxModelBytes) throw new Error("Choose a model smaller than 160 MiB.");
  const bytes = await file.arrayBuffer();
  const manifest = readEmbeddedManifest(bytes);
  const manager = new LoadingManager();
  manager.setURLModifier((url) => {
    if (url === `${basisPath}basis_transcoder.js`) return basisScript;
    if (url === `${basisPath}basis_transcoder.wasm`) return basisWasm;
    if (/^(blob|data):/.test(url)) return url;
    throw new Error("A local model attempted to load an external resource.");
  });
  const loader = new GLTFLoader(manager);
  loader.setMeshoptDecoder(MeshoptDecoder);
  const ktx = manifest.extensionsUsed?.includes("KHR_texture_basisu")
    ? new KTX2Loader(manager).setTranscoderPath(basisPath).detectSupport(renderer)
    : undefined;
  if (ktx) loader.setKTX2Loader(ktx);
  try {
    const { scene: model } = await loader.parseAsync(bytes, "");
    model.updateMatrixWorld(true);
    const box = new Box3().setFromObject(model, true);
    if (box.isEmpty()) throw new Error("This file contains no visible mesh to inspect.");
    const center = box.getCenter(new Vector3());
    model.position.set(-center.x, -box.min.y, -center.z);
    const group = new Group();
    group.name = file.name;
    group.add(model);
    return group;
  } finally {
    await ktx?.dispose();
  }
}
