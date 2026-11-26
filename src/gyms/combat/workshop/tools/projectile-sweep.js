// Nearest swept contact in workshop world space. Loose organ surfaces compete
// with scene colliders along the same interval of projectile travel.
import * as THREE from 'three';

const organRay = new THREE.Raycaster();
organRay.layers.enableAll();

export function projectileSweep(game, origin, direction, distance) {
  if (distance <= 0) return null;
  const organs = game.gore.organProps;
  // A loose organ's convex physics hull may extend beyond its rendered flesh.
  // Query its visible mesh separately, so the hull cannot hide its own contact.
  const blockers = organs.length
    ? (tag, collider) =>
      tag?.kind !== 'organ' &&
      !organs.some((o) => o.colliders?.some((c) => c.handle === collider.handle))
    : undefined;
  const hit = game.physics.raycast(origin, direction, distance, blockers);
  if (organs.length) {
    organRay.set(origin, direction);
    organRay.far = hit?.toi ?? distance;
    const loose = game.gore.pickOrgan(organRay);
    if (loose && !loose.organ.dead && loose.organ.mesh.parent && loose.distance < (hit?.toi ?? Infinity)) {
      return { ...loose, kind: 'organ' };
    }
  }
  if (!hit) return null;
  const p = hit.point, n = hit.normal;
  const normal = new THREE.Vector3(n?.x, n?.y, n?.z);
  if (normal.lengthSq() < .01) normal.copy(direction).negate();
  return {
    kind: hit.tag?.kind ?? 'solid',
    seg: hit.tag?.seg,
    point: new THREE.Vector3(p.x, p.y, p.z),
    normal: normal.normalize(),
    distance: hit.toi,
  };
}
