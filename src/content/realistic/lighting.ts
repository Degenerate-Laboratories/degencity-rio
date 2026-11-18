import { EquirectangularReflectionMapping } from "three/webgpu";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import alley from "./assets/street-light.hdr?url";

export async function loadReviewEnvironment() {
  const texture = await new HDRLoader().loadAsync(alley);
  texture.mapping = EquirectangularReflectionMapping;
  return texture;
}
