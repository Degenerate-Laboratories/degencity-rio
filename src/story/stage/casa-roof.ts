import * as T from "three/webgpu";
import type { CastPerson } from "../../client/cast-person";
import { buildCasa, casaRoofY, disposeSet } from "../../campaign/gang-compound";
import { casaFrame, frameMark } from "../../campaign/gang-places";
import type { SceneContext, StoryWorld } from "../types";

type Mark = [x: number, y: number, z: number];
export const roofSpot = ([x, y, z]: Mark) => ({ ...frameMark(casaFrame, x, z, ""), y: casaRoofY() + y });

/** The vouch and the bucket share the campaign's roof. Direct story previews
 *  have no campaign streaming the Casa, so mount the same set for the take. */
export function roofStage(world: StoryWorld, name: string) {
  const preview = import.meta.env.DEV && !world.scene.getObjectByName("Casa do Neblina") ? buildCasa() : undefined;
  if (preview) world.scene.add(preview.group);
  const group = new T.Group();
  group.name = name;
  world.scene.add(group);
  // Diffuse bounce from the pool awning on the shaded side of the table.
  const fill = new T.PointLight(0xffefdf, 15, 7, 2), light = roofSpot([1.05, 2.25, .5]);
  fill.position.set(light.x, light.y, light.z);
  group.add(fill);

  const walks = new Map<CastPerson, () => void>();
  function walk(ctx: SceneContext, p: CastPerson, to: Mark[], seconds: number, face: number) {
    walks.get(p)?.();
    const points = [p.root.position.clone(), ...to.map(m => { const a = roofSpot(m); return new T.Vector3(a.x, a.y, a.z); })];
    const lengths = points.slice(1).map((q, i) => q.distanceTo(points[i])), total = lengths.reduce((a, b) => a + b, 0);
    let travelled = 0, segment = 0;
    p.pose = "walk"; p.gesture = undefined; p.speed = Math.max(.6, total / seconds / 1.4);
    const stop = ctx.eachFrame(dt => {
      travelled += total / seconds * dt;
      while (segment < lengths.length && travelled >= lengths[segment]) travelled -= lengths[segment++];
      const arrived = segment >= lengths.length;
      let toward = face;
      if (arrived) {
        p.root.position.copy(points[points.length - 1]);
        p.pose = "idle";
      } else {
        const a = points[segment], b = points[segment + 1];
        p.root.position.lerpVectors(a, b, travelled / lengths[segment]);
        toward = Math.atan2(b.x - a.x, b.z - a.z);
      }
      // Follow the short arc at corners, then finish turning on the last mark.
      const angle = toward - p.root.rotation.y, delta = Math.atan2(Math.sin(angle), Math.cos(angle));
      p.root.rotation.y += delta * (1 - Math.exp(-11 * dt));
      if (arrived && Math.abs(delta) < .01) { p.root.rotation.y = face; done(); }
    });
    function done() { stop(); walks.delete(p); p.pose = "idle"; }
    walks.set(p, done);
  }
  return { group, walk, release() {
    for (const stop of walks.values()) stop();
    group.removeFromParent();
    if (preview) disposeSet(preview);
  } };
}
