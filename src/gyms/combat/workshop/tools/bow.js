// Workshop bow. The archive's studio/arrow-effects.js and studio/flesh.html
// informed aiming and frame-mounted arrows. Flight timing, response strength
// and tissue wear here are authored gameplay values for the fictional daemon.
import * as THREE from 'three';
import { GRAVITY } from '../physics.js';
import { projectileSweep } from './projectile-sweep.js';

const V3 = THREE.Vector3;
const Y = new V3(0, 1, 0);
const MAX_ARROWS = 32;
const FLIGHT_LIFE = 2;
const EMBED_LIFE = 24;

function createArrowMesh() {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x804d2a, roughness: .75 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xcbc9d7, roughness: .29, metalness: .55 });
  const feather = new THREE.MeshStandardMaterial({ color: 0xe9cf9b, emissive: 0x583316, roughness: .82 });
  const length = .64;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, length, 8), wood);
  shaft.position.y = -length / 2 - .055;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.023, .095, 5), metal);
  tip.position.y = -.0475;
  group.add(shaft, tip);
  // Splayed trailing vanes give a lodged arrow a feathered silhouette even
  // when the player is looking almost straight down its shaft.
  const vane = new THREE.Shape();
  vane.moveTo(.008, -.52);
  vane.lineTo(.043, -.55);
  vane.lineTo(.073, -.637);
  vane.lineTo(.061, -.668);
  vane.lineTo(.009, -.645);
  vane.closePath();
  const vanes = new THREE.ExtrudeGeometry(vane, {depth:.009, bevelEnabled:false});
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(vanes, feather);
    fin.rotation.y = i * Math.PI * 2 / 3;
    group.add(fin);
  }
  const nock = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .04, 8), feather);
  nock.position.y=-.682;
  group.add(nock);
  return group;
}
function poseArrow(mesh, tip, dir) {
  mesh.position.copy(tip);
  mesh.quaternion.setFromUnitVectors(Y, dir.clone().normalize());
}

export const BOW = {
  id: 'bow',
  name: 'Bow',
  icon: '🏹',
  arrows: [],
  onDown(e, game) {
    const offset = new V3(.22, -.24, 0).applyQuaternion(game.camera.quaternion);
    this.fire(game, game.toolPoint(e).point, game.camera.position.clone().add(offset));
  },
  fire(game, target, origin, knifeMesh = null) {
    if (this.arrows.length >= MAX_ARROWS) this.drop(this.arrows.shift());
    const scale = THREE.MathUtils.clamp(game.ragdoll.segs.get('torso').len, .9, 1.45);
    const travelRate = (knifeMesh ? 23 : 42) * scale;
    const duration = Math.max(.05, origin.distanceTo(target) / travelRate);
    const v = target.clone().sub(origin).divideScalar(duration);
    v.y -= .5 * GRAVITY * duration;
    v.clampLength(0, travelRate * 1.18);
    const mesh = knifeMesh ?? createArrowMesh();
    mesh.scale.setScalar(scale);
    poseArrow(mesh, origin, v);
    game.addToolMesh(mesh);
    const arrow = { mesh, tip: origin.clone(), v, scale, knife: !!knifeMesh, age: 0, stuck: null };
    this.arrows.push(arrow);
    return arrow;
  },
  volley(game, n = 6, random = Math.random) {
    const R = game.ragdoll, keys = [...R.segs.keys()];
    for (let i = 0; i < Math.min(MAX_ARROWS, n); i++) {
      const c = R.bodyCenter(keys[Math.floor(random() * keys.length)]);
      const out = new V3(random() - .5, 0, random() - .5).normalize();
      const target = R.pickPoint(c.clone().addScaledVector(out, 3), 10)?.point ?? c;
      this.fire(game, target, target.clone().addScaledVector(out, 4).add(new V3(0, .3, 0)));
    }
  },
  tick(dt, game) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.age += dt;
      if (a.age >= (a.stuck ? EMBED_LIFE : FLIGHT_LIFE) || (a.organ && !a.organ.mesh.parent)) {
        this.drop(a);
        this.arrows.splice(i, 1);
        continue;
      }
      if (a.stuck) continue;
      const step = a.v.clone().multiplyScalar(dt);
      step.y += .5 * GRAVITY * dt * dt;
      a.v.y += GRAVITY * dt;
      const distance = step.length();
      if (!distance) continue;
      const dir = step.divideScalar(distance);
      const hit = projectileSweep(game, a.tip, dir, distance);
      if (hit) this.embed(game, a, hit, dir);
      else {
        poseArrow(a.mesh, a.tip.addScaledVector(dir, distance), dir);
        if (a.knife) a.mesh.rotateX(a.age * 21);
      }
    }
  },
  embed(game, a, hit, dir) {
    a.stuck = hit.kind;
    a.age = 0;
    let entry = hit.point;
    if (hit.kind !== 'seg') {
      a.tip.copy(entry);
      poseArrow(a.mesh, a.tip, dir);
      if (hit.kind === 'organ') {
        game.gore.strikeOrgan(hit.organ, entry, dir.clone().negate(), 'puncture', 1.85);
        a.organ = hit.organ;
        a.organ.mesh.attach(a.mesh);
      }
      return;
    }
    const R = game.ragdoll, seg = hit.seg, s = R.segs.get(seg);
    if (a.knife) {
      const skin = R.meleeSurface(seg, entry, hit.normal);
      entry = skin.point;
      if (skin.covered) {
        a.tip.copy(entry);
        poseArrow(a.mesh, entry, dir);
        R.frames[seg].attach(a.mesh);
        a.mesh.userData.embeddedProjectile = true;
        R.hit(seg, dir.clone().multiplyScalar(R.bodies[seg].mass() * .4), entry);
        game.gore.sfx('thud', .35);
        return;
      }
    }
    // Limit the travel budget to part of the visible shaft; a lodged shot
    // remains legible from the normal workshop camera on every segment.
    const reach = Math.min(s.r * 2.55, a.scale * (a.knife ? .10 : .43));
    const power = THREE.MathUtils.clamp(a.v.length() / (42 * a.scale), .6, 1.3);
    const wound = game.gore.wound({
      seg,
      p: entry,
      n: hit.normal,
      direction: dir,
      kind: a.knife ? 'throwing knife' : 'puncture',
      deep: true,
      advance: 2,
      strength: 2.35 * power,
      size: s.r * .90,
      radius: s.r * .086,
      reach,
    });
    const start = wound?.exit ?? entry;
    const solid = wound?.contacts.find((c) => c.layer === 'bone' || c.layer === 'organ');
    // Record the first true internal contact as the stopping surface. A
    // capsule hit still provides a small visible embed when gore is disabled.
    const stop = solid
      ? THREE.MathUtils.clamp(solid.point.clone().sub(start).dot(dir), 0, reach)
      : wound
      ? reach
      : Math.min(reach, s.r * .26);
    a.tip.copy(start).addScaledVector(dir, stop);
    a.impact = {
      seg,
      layer: solid?.layer ?? 'skin',
      depth: stop,
      reach,
      stage: wound?.stage ?? 0,
      exitHole: false,
    };
    if (wound && !solid) {
      const far = R.interior.surface(seg, a.tip, dir);
      const along = far.clone().sub(start).dot(dir);
      if (
        along > s.r * .12 && along < stop - s.r * .06 &&
        far.distanceTo(start.clone().addScaledVector(dir, along)) < s.r * .04
      ) {
        game.gore.wound({ seg, p: far, n: dir, kind: 'cut', size: s.r * .55, reach: 0, advance: 1 });
        a.impact.exitHole = true;
      }
    }
    poseArrow(a.mesh, a.tip, dir);
    R.frames[seg].attach(a.mesh);
    a.mesh.userData.embeddedProjectile = true;
    const push = Math.min(R.totalMass * .42, R.bodies[seg].mass() * 3.1) * power;
    R.hit(seg, dir.clone().multiplyScalar(push), start);
    game.gore.sfx('thud', .8);
  },
  drop(a) {
    a.mesh.removeFromParent();
    const geometries = new Set(), materials = new Set();
    a.mesh.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material) materials.add(o.material);
    });
    for (const g of geometries) g.dispose();
    if (!a.knife) for (const m of materials) m.dispose();
  },
  clear() {
    for (const a of this.arrows) this.drop(a);
    this.arrows.length = 0;
  },
};
