import * as T from "three/webgpu";
import {campaignShotCast, people} from "./cast-person";

const view = new T.Frustum(), matrix = new T.Matrix4(), body = new T.Sphere(new T.Vector3(), 1.5);

/** A campaign tableau can be kilometres from the player. Check the people the shot actually frames. */
export function missingShotCast(scene: T.Scene, camera: T.PerspectiveCamera) {
  camera.updateWorldMatrix(true, false);
  view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  let missing = 0, failed = false;
  for (const person of people) {
    if (!campaignShotCast.has(person.kind) || person.hideBody || person.actor?.root.visible) continue;
    let parent: T.Object3D | null = person.root;
    while (parent && parent !== scene && parent.visible) parent = parent.parent;
    if (parent !== scene) continue;
    person.root.getWorldPosition(body.center);
    body.center.y += .85;
    if (body.center.distanceToSquared(camera.position) > 65 * 65 || !view.intersectsSphere(body)) continue;
    missing++;
    failed ||= person.failedLoads > 0;
  }
  return {missing, failed};
}
