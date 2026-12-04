import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import doorUrl from "../../client/assets/batuque-door.glb?url";
import handUrl from "../../client/assets/batuque-hand.glb?url";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map<string, ReturnType<typeof loader.loadAsync>>();
export async function batuqueModel(mounted: boolean) {
  const url = mounted ? doorUrl : handUrl;
  const model = models.get(url) ?? loader.loadAsync(url);
  models.set(url, model);
  try { return (await model).scene.clone(); }
  catch (error) { models.delete(url); throw error; }
}
