import { Box3, type Group } from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import speedboat from "./assets/speedboat.glb?url";
import cruiser from "./assets/cabin-cruiser.glb?url";

const models = {
  speedboat: { url: speedboat, length: 6.2, draft: 0.43 },
  cruiser: { url: cruiser, length: 10.25, draft: 0.67 },
} as const;

export async function loadMarinaVessel(kind: keyof typeof models): Promise<Group> {
  const { url, length, draft } = models[kind];
  const { scene } = await new GLTFLoader().loadAsync(url);
  // Both original models have a +X bow. The marina controller uses -Z forward.
  scene.rotation.y = Math.PI / 2;
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(scene, true);
  const sourceLength = bounds.max.z - bounds.min.z;
  const scale = length / sourceLength;
  scene.scale.setScalar(scale);
  scene.position.set(
    -(bounds.min.x + bounds.max.x) * 0.5 * scale,
    -bounds.min.y * scale - draft,
    -(bounds.min.z + bounds.max.z) * 0.5 * scale,
  );
  return scene;
}
