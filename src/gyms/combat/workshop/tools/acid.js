// The flask, pour, progressive melt and bubbling contact follow the interaction
// in wumpus-torture-simulator/src/tools/nasty.js (MIT, © 2026 winchxyz).
// The local donor-space corrosion field and stream geometry are workshop art.
import * as THREE from 'three';

import {toolModel} from './workshop-models.js';

export function createAcid(game) {
  const flask = toolModel('acid');
  const foam = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({color: 0xc8ef70, emissive: 0x466a17, roughness: .22}), 30);
  const stream = new THREE.Mesh(
    new THREE.CylinderGeometry(.010, .016, 1, 9),
    new THREE.MeshStandardMaterial({color: 0xb9ea54, emissive: 0x405f10, roughness: .16}));
  for (const mesh of [flask, foam, stream]) {
    mesh.visible = false;
    game.addToolMesh(mesh);
  }
  foam.frustumCulled = false;
  const pose = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  let pointer, held = 0, timer = 0, sites = [];
  const tool = {
    id: 'acid',
    name: 'Acid flask',
    group: 'Nasty',
    hint: 'Hold to pour. Stay on one spot to blister, etch and open the skin.',
    get exposure() {
      return sites.reduce((highest, s) => Math.max(highest, s.dose), 0);
    },
    onDown(e) {
      pointer = e;
      held = timer = 0;
    },
    onMove(e) {
      if (pointer) pointer = e;
    },
    onUp() {
      pointer = null;
      flask.visible = foam.visible = stream.visible = false;
    },
    update(dt) {
      if (!pointer) return;
      held += dt;
      timer += dt;
      const {point, hit} = game.toolPoint(pointer), rig = game.ragdoll;
      const skin = hit?.seg && !hit.organ ? rig.melee.surface(hit.seg, point, hit.normal, hit) : null;
      const target = skin?.point ?? point;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(game.camera.quaternion);
      const spout = target.clone().addScaledVector(up, .30).addScaledVector(right, .13);
      spout.lerp(game.camera.position, .014);
      flask.visible = true;
      flask.quaternion.copy(game.camera.quaternion);
      flask.rotateZ(1.1 + .98 * Math.min(1, held * 5));
      flask.position.copy(spout).sub(new THREE.Vector3(0, .146, 0).applyQuaternion(flask.quaternion));
      if (held < .14) return;
      stream.visible = true;
      const delta = spout.clone().sub(target);
      stream.position.copy(target).addScaledVector(delta, .5);
      stream.scale.set(1 + .10 * Math.sin(held * 45), delta.length(), 1);
      stream.quaternion.setFromUnitVectors(up, delta.normalize());
      foam.visible = game.settings.gore;
      if (foam.visible)
        for (let i = 0; i < foam.count; i++) {
          const phase = (held * (1.1 + (i % 3) * .15) + i * .618) % 1, a = i * 2.40;
          pose.position.copy(target).addScaledVector(right, Math.cos(a) * (.011 + .065 * phase));
          pose.position.y += phase * .15;
          pose.position.z += Math.sin(a) * (.018 + .06 * phase);
          pose.scale.setScalar((.005 + .014 * (i % 4) / 3) * Math.sin(phase * Math.PI));
          pose.updateMatrix();
          foam.setMatrixAt(i, pose.matrix);
        }
      foam.instanceMatrix.needsUpdate = true;
      if (timer < .09) return;
      const elapsed = timer;
      timer = 0;
      game.audio?.play('sizzle', {gain: .29, minGap: 180});
      if (!game.settings.gore || skin?.covered) return;
      game.gore.dropAt(target, {
        mode: game.gore.MODES.ACID,
        size: 16,
        v: new THREE.Vector3(Math.sin(held * 12) * .29, .49, Math.cos(held * 11) * .30)
      });
      if (hit?.organ) {
        game.gore.strikeOrgan(hit.organ, target, hit.normal, 'acid', elapsed * .9);
        return;
      }
      if (!skin) return;
      const r = skin.radius;
      let site = sites.find(s => s.seg === skin.seg && s.local.distanceTo(skin.local) < r * .72);
      if (!site) {
        if (sites.length === 24) sites.shift();
        site = {seg: skin.seg, local: skin.local.clone(), dose: 0, steps: 0, separated: false};
        sites.push(site);
      }
      site.dose += elapsed;
      rig.melee.corrode(skin.seg, target, r * .92, elapsed * .52);
      if (site.dose >= .42 + site.steps * .85) {
        site.steps++;
        game.gore.wound({
          seg: skin.seg,
          p: target,
          n: skin.normal,
          kind: 'acid',
          size: r,
          advance: 1,
          deep: site.steps > 2,
          reach: r * Math.min(1.5, site.steps * .35),
          strength: .78 + Math.min(3, site.steps) * .12
        });
        rig.hit(skin.seg, skin.normal.clone().multiplyScalar(-rig.bodies[skin.seg].mass() * .54), target);
        if (site.steps >= 6 && !site.separated) {
          const cut = rig.melee.nearestCut(skin.seg, target, true);
          if (cut && rig.sever(cut)) {
            site.separated = true;
            game.gore.makeStump(cut);
          }
        }
      }
    },
  };
  function clear() {
    tool.onUp();
    sites = [];
  }
  game.events.on('beforereset', clear);
  game.events.on('settings', ({gore}) => {
    if (!gore) clear();
  });
  return tool;
}
