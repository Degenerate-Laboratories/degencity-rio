import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { MToonMaterialLoaderPlugin, VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
// Both rendering backends use the standard glTF materials embedded in the VRM.
// The MToon node implementation in three-vrm 3.5 targets an earlier Three TSL API.
class GltfAvatarMaterials extends MToonMaterialLoaderPlugin {
  protected override _getMToonExtension() { return undefined; }
}

export async function loadCastMember(url: URL, signal: AbortSignal) {
  const response = await fetch(url,{signal});
  if (!response.ok) throw Error("The cast model could not load.");
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(parser=>new VRMLoaderPlugin(parser,{
    mtoonMaterialPlugin:new GltfAvatarMaterials(parser),
  }));
  const bytes = url.pathname.endsWith(".rioped") && response.body
    ? await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : await response.arrayBuffer();
  signal.throwIfAborted();
  const gltf = await loader.parseAsync(bytes,new URL(".",url).href);
  const vrm: VRM | undefined = gltf.userData.vrm;
  if (!vrm || signal.aborted) {
    VRMUtils.deepDispose(gltf.scene);
    signal.throwIfAborted();
    throw Error("Expected a VRM humanoid.");
  }
  VRMUtils.rotateVRM0(vrm);
  return {vrm, animations:gltf.animations, dispose() { vrm.scene.removeFromParent(); VRMUtils.deepDispose(vrm.scene); }};
}
