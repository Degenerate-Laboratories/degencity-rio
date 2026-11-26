// Give the workshop the same fictional firearm profiles as the combat court.
import * as THREE from 'three';
import { courtWeaponNames, weaponChoices } from '../weapons';
import { EXPLOSIVE } from './tools/explosive.js';
import { projectileSweep } from './tools/projectile-sweep.js';

const aim = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
const vertical = new THREE.Vector3(0, 1, 0);

export function firearmTools() {
  const damageByGame = new WeakMap();
  return weaponChoices.filter(([, profile]) => !profile.blade).map(([id, profile]) => ({
    id, name: courtWeaponNames[id] ?? profile.label, group: 'Firearms',
    hint: 'Click to fire at the chamber target.',
    last: -Infinity,
    onDown(event, game) {
      if (game.time - this.last < profile.interval) return;
      this.last = game.time;
      let damage = damageByGame.get(game);
      if (!damage) {
        damage = new Map(); damageByGame.set(game,damage);
        game.events.on('reset', () => {
          damage.clear();
          for (const tool of game.tools) if (tool.group === 'Firearms') tool.last = -Infinity;
        });
      }
      if (profile.blast) {
        EXPLOSIVE.prepare(game);
        EXPLOSIVE.place(game, event);
        EXPLOSIVE.burst(game);
        return;
      }
      const ray = game.ray(event).ray;
      side.crossVectors(ray.direction, vertical).normalize();
      up.crossVectors(side, ray.direction).normalize();
      for (let i = 0; i < profile.pellets; i++) {
        const cone = Math.random() * profile.spread * 0.01, angle = Math.random() * Math.PI * 2;
        aim.copy(ray.direction).addScaledVector(side, cone * Math.cos(angle)).addScaledVector(up, cone * Math.sin(angle)).normalize();
        let hit = projectileSweep(game, ray.origin, aim, profile.reach);
        // A capsule can extend beyond a sleeve or cross another limb. Resolve
        // the actual posed shell before opening a wound, while room geometry
        // and loose organs still block the shot at their nearest contact.
        const surface = game.ragdoll.sections.pick(new THREE.Raycaster(ray.origin, aim, 0, profile.reach));
        if (surface && (!hit || hit.kind === 'seg' || surface.distance < hit.distance))
          hit = { ...surface, kind: surface.organ ? 'organ' : 'seg', exactSurface: true };
        else if (hit?.kind === 'seg') continue;
        this.lastContact = hit && {kind:hit.kind,seg:hit.seg};
        if (!hit) continue;
        if (hit.kind === 'seg') {
          const r = game.ragdoll, part = r.segs.get(hit.seg), point = hit.point;
          if (!part) continue;
          r.hit(hit.seg, aim.clone().multiplyScalar(r.bodies[hit.seg].mass() * 0.8), point);
          const contact = hit.exactSurface ? hit : r.meleeSurface(hit.seg, point, hit.normal);
          this.lastContact.covered = contact.covered;
          if (!contact.covered) this.lastContact.stage = game.gore.wound({
            seg: hit.seg, p: contact.point, n: hit.normal, direction: aim.clone(), kind: 'impact',
            deep: true, advance: 2, size: part.r * 0.44, reach: part.r * 2.1, triangle: hit.triangle,
          })?.stage;
          if (game.settings.gore && !contact.covered) {
            const total = (damage.get(hit.seg) ?? 0) + profile.damage;
            damage.set(hit.seg,total);
            if (total >= (hit.seg === 'torso' ? 180 : 100) && r.sever(hit.seg)) game.gore.makeStump(hit.seg);
          }
        } else if (hit.kind === 'organ') {
          game.gore.strikeOrgan(hit.organ, hit.point, aim.clone().negate(), 'impact', 1.2);
        }
      }
      game.gore.sfx('crack', 0.62);
    },
  }));
}
