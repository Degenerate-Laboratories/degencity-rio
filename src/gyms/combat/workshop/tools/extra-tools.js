// Workshop interaction families adapted from wumpus-torture-simulator/src/tools/
// hands.js, blunt.js, sharp.js and nasty.js (MIT © 2026 winchxyz).
import * as THREE from 'three';

import {createAcid} from './acid.js';
import {BOW} from './bow.js';
import {createRoomProps} from './room-props.js';
import {toolModel} from './workshop-models.js';

const strokes = [
  ['cutter', 'Cutter', 'Sharp', 'Draw the cutter across an exposed limb to cut it through.'],
  ['saw', 'Hand saw', 'Nasty', 'Saw back and forth across an exposed limb to separate it.'],
  ['chainsaw', 'Chainsaw', 'Sharp', 'Hold the running chain against a limb to cut it through.'],
  ['squeeze', 'Squeeze', 'Nasty', 'Hold the glove shut to compress the skin or squeeze a loose organ.'],
];
function heldTool(game, [id, name, group, hint]) {
  let mesh, held = false, pointer, age = 0, running = false;
  const melee = game.ragdoll.melee;
  function begin() {
    running = true;
    melee.begin(id, pointer);
    melee.pose(mesh);
  }
  return {
    id,
    name,
    group,
    hint,
    onDown(e) {
      if (!mesh) {
        mesh = toolModel(id);
        game.addToolMesh(mesh);
      }
      mesh.visible = held = true;
      pointer = e;
      age = 0;
      mesh.position.copy(game.toolPoint(e).point);
      if (id !== 'chainsaw') begin();
    },
    onMove(e) {
      if (held) {
        pointer = e;
        if (running) melee.move(e);
      }
    },
    onUp() {
      if (running) melee.end();
      held = running = false;
      if (mesh) mesh.visible = false;
    },
    update(dt) {
      if (!held) return;
      age += dt;
      if (!running && age >= .25) begin();
      if (running) {
        melee.tick(dt, mesh);
        if (id === 'squeeze') {
          const h = game.toolPoint(pointer).hit;
          if (h?.organ && !h.organ.contained) game.gore.squeeze(h.point, dt * 1.7);
          mesh.scale.x = .72 + .12 * Math.cos(age * 6);
        }
        if (id === 'chainsaw') {
          mesh.rotateZ(Math.sin(age * 76) * .035);
          game.audio?.play('rasp', {gain: .34, minGap: 160});
        }
        if (id === 'saw' && melee.last?.work > 0) game.audio?.play('rasp', {gain: .21, minGap: 290});
      }
    },
  };
}

// Delayed swings keep their own short animation after the pointer is released.
// Contact is resolved against the moving body at impact time.
const blows = [
  ['slap', 'Slap', 'Hands', 'Click for an open-handed side swipe.', .055, .95, 'slap'],
  ['poke', 'Poke', 'Hands', 'Click for a quick jab and flinch.', .035, .45, 'boing'],
  [
    'chicken', 'Rubber chicken', 'Blunt', 'Click to wind up a floppy, squeaking whack.', .15, 1.35, 'squeak'
  ],
  ['mallet', 'Mallet', 'Blunt', 'Click to swing down with a heavy mallet.', .25, 3.8, 'thud'],
  [
    'pan', 'Frying pan', 'Blunt', 'Click to swing the pan and send out a ringing shockwave.', .16, 2.1,
    'bonk'
  ],
  ['glove', 'Boxing glove', 'Blunt', 'Click to launch a spring punch.', .18, 5.6, 'boing'],
  [
    'cleaver', 'Cleaver', 'Sharp', 'Click exposed skin on an arm or leg to chop it off at the blade.', .24,
    2.4, 'slice'
  ],
];
function strikeTool(game, [id, name, group, hint, windup, force, sound]) {
  let mesh, ring, action, stamp;
  const prints = [];
  const cleaverEdge = new THREE.Vector3();
  function clearPrints() {
    for (const p of prints.splice(0))
      p.removeFromParent();
  }
  if (id === 'slap') {
    game.events.on('beforereset', clearPrints);
    game.events.on('settings', ({gore}) => {
      if (!gore) clearPrints();
    });
  }
  function palmPrint(skin) {
    if (!stamp) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const ink = canvas.getContext('2d');
      const dab = (x, y, w, h, tilt) => {
        ink.save();
        ink.translate(x, y);
        ink.rotate(tilt);
        ink.scale(w, h);
        const fade = ink.createRadialGradient(0, 0, .1, 0, 0, 1);
        fade.addColorStop(0, 'rgba(103,20,48,.73)');
        fade.addColorStop(.7, 'rgba(107,26,47,.52)');
        fade.addColorStop(1, 'rgba(111,22,43,0)');
        ink.fillStyle = fade;
        ink.fillRect(-1, -1, 2, 2);
        ink.restore();
      };
      dab(62, 83, 29, 33, -.12);
      dab(29, 70, 10, 26, -.64);
      for (let i = 0; i < 4; i++)
        dab(40 + 13 * i, 43 - (i === 1 ? 7 : 0), 7.5, 23 - Math.abs(i - 1) * 2, (i - 1.4) * .12);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      stamp = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }));
    }
    const print = stamp.clone(), scale = skin.radius * .88;
    print.position.copy(skin.point).addScaledVector(skin.normal, .005);
    print.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), skin.normal);
    print.scale.setScalar(scale);
    skin.frame.attach(print);
    prints.push(print);
    if (prints.length > 8) prints.shift().removeFromParent();
  }
  function finish() {
    action = null;
    if (mesh) mesh.visible = false;
    if (ring) ring.visible = false;
  }
  game.events.on('beforereset', finish);
  return {
    id,
    name,
    group,
    hint,
    onDown(e) {
      if (action && action.age < windup) return;
      if (!mesh) {
        mesh = toolModel(id);
        game.addToolMesh(mesh);
        if (id === 'cleaver') {
          const blade = mesh.children[0].geometry;
          blade.computeBoundingBox();
          blade.boundingBox.getCenter(cleaverEdge);
          cleaverEdge.x = blade.boundingBox.max.x;
        }
      }
      if (!ring && id === 'pan') {
        ring = new THREE.Mesh(
          new THREE.TorusGeometry(1, .035, 6, 40),
          new THREE.MeshBasicMaterial({color: 0xffd783, transparent: true, depthWrite: false}));
        game.addToolMesh(ring);
      }
      if (ring) ring.visible = false;
      const sample = game.toolPoint(e);
      action = {
        pointer: {clientX: e.clientX, clientY: e.clientY},
        age: 0,
        struck: false,
        target: sample.point.clone()
      };
      if (id === 'cleaver') {
        // Commit a click to the moving patch under the blade. During wind-up
        // an idle arm can move far enough to put the torso under the pointer.
        const hit = sample.hit;
        action.clicked = hit;
        if (hit) {
          action.frame = hit.organ ? hit.organ.mesh : game.ragdoll.frames[hit.seg];
          action.local = action.frame.worldToLocal(hit.point.clone());
          action.normal = hit.normal.clone().transformDirection(action.frame.matrixWorld.clone().invert());
        }
      }
      mesh.visible = true;
      mesh.position.copy(action.target);
      game.audio?.play('whoosh', {gain: .18});
    },
    tick(dt) {
      if (!action) return;
      const a = action;
      a.age += dt;
      if (!a.struck && a.age >= windup) {
        const rig = game.ragdoll;
        let hit;
        if (id === 'cleaver') {
          if (a.clicked && a.frame.parent) {
            a.target.copy(a.frame.localToWorld(a.local.clone()));
            hit = { ...a.clicked, point: a.target, normal: a.normal.clone().transformDirection(a.frame.matrixWorld) };
          }
        } else {
          const sample = game.toolPoint(a.pointer);
          a.target.copy(sample.point);
          hit = sample.hit;
        }
        a.struck = true;
        if (hit) {
          game.audio?.play(sound, {gain: .72});
          if (hit.organ)
            game.gore.strikeOrgan(hit.organ, hit.point, hit.normal, id, force * .6);
          else {
            const skin = rig.melee.surface(hit.seg, hit.point, hit.normal, hit);
            a.target.copy(skin.point);
            const dir = skin.normal.clone().negate();
            if (id === 'slap' || id === 'pan')
              dir.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(game.camera.quaternion), .75);
            if (id === 'glove') dir.y += .40;
            if (id === 'mallet') dir.y -= .75;
            const impulse = rig.bodies[skin.seg].mass() * force;
            rig.hit(skin.seg, dir.normalize().multiplyScalar(impulse), skin.point);
            rig.melee.indent(skin, id === 'poke' ? .155 : .09);
            if (!skin.covered) {
              const sharp = id === 'cleaver', heavy = id === 'mallet';
              const stroke = new THREE.Vector3(0, -1, 0).applyQuaternion(game.camera.quaternion);
              const result = game.gore.wound({
                seg: skin.seg,
                p: skin.point,
                n: skin.normal,
                kind: sharp ? 'cleaver' :
                  heavy     ? 'crush' :
                              'bruise',
                advance: sharp || heavy ? 1 : 0,
                stroke,
                size: skin.radius * (id === 'poke' ? .36 : 1.03),
                deep: sharp,
                strength: sharp ? 1.4 : Math.min(1.3, .4 + force * .14)
              });
              if (id === 'slap' && game.settings.gore) palmPrint(skin);
              if (sharp && result) {
                a.split = rig.severAtContact(skin.seg, skin.point, skin.normal, stroke, result.tearId);
                a.frame = a.split ? null : skin.frame;
                a.local = skin.local.clone();
              }
            }
          }
        }
      }
      const t = Math.min(a.age / windup, 1), after = Math.max(0, a.age - windup);
      const offset = Math.sin(t * Math.PI) * .19,
            target = a.frame ? a.frame.localToWorld(a.local.clone()) : a.target;
      mesh.quaternion.copy(game.camera.quaternion);
      if (id === 'glove' || id === 'poke')
        mesh.rotateX(-1.25 + .18 * Math.cos(t * Math.PI));
      else
        mesh.rotateZ((id === 'slap' ? .78 : -.82) * Math.cos(t * Math.PI) + .18);
      mesh.position.copy(target).addScaledVector(
        new THREE.Vector3(0, 0, 1).applyQuaternion(game.camera.quaternion),
        offset + Math.max(0, after - (id === 'cleaver' ? .32 : .08)) * .66 + .042);
      if (id === 'cleaver') {
        // Align the steel edge with the struck patch. Once it passes cleanly
        // through, the released piece falls away under its own physics.
        mesh.position.sub(cleaverEdge.clone().applyQuaternion(mesh.quaternion));
        mesh.position.addScaledVector(new THREE.Vector3(0,0,1).applyQuaternion(game.camera.quaternion),
          -.042 + (a.split ? .27 * Math.min(1, after/.24) : 0));
        if (a.split) {
          const recoil=Math.sin(Math.min(1,after/.26)*Math.PI*.5);
          mesh.position.add(new THREE.Vector3(.42*recoil,.17*recoil,0).applyQuaternion(game.camera.quaternion));
          mesh.rotateZ(.42*recoil);
        }
      }
      if (id === 'chicken') mesh.scale.set(1, 1 + .2 * Math.sin(after * 31) * Math.exp(-7 * after), 1);
      if (ring && a.struck) {
        ring.visible = true;
        ring.position.copy(target);
        ring.quaternion.copy(game.camera.quaternion);
        ring.scale.setScalar(.10 + after * 1.05);
        ring.material.opacity = Math.max(0, .6 - after * 1.6);
      }
      if (after > (id === 'cleaver' ? .58 : .38)) finish();
    },
  };
}

function handTools(game) {
  let grip, feather, pointer, tick = 0, travel = 0;
  const rig = game.ragdoll;
  const pull = {
    id: 'grip',
    name: 'Limb pull',
    group: 'Hands',
    hint: 'Drag a limb to stretch the grip. Release to let it spring back.',
    onDown(e) {
      const h = game.pickBody(e);
      if (!h || h.seg === 'torso' || h.seg === 'pelvis') return;
      const normal = game.camera.getWorldDirection(new THREE.Vector3());
      grip = {
        plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, h.point),
        from: h.point.clone(),
        seg: h.seg
      };
      rig.grab(h.seg, h.point);
      rig.react?.(h.seg, 'grab', .6, h.point);
    },
    onMove(e) {
      if (!grip) return;
      const p = game.ray(e).ray.intersectPlane(grip.plane, new THREE.Vector3());
      if (!p) return;
      const offset = p.sub(grip.from).clampLength(0, rig.segs.get(grip.seg).len * .85);
      grip.delta = offset.clone();
      rig.moveGrab(grip.from.clone().add(offset));
    },
    onUp() {
      if (!grip) return;
      rig.release();
      if (grip.delta) rig.applyImpulse(grip.seg, grip.delta.clone().multiplyScalar(-2.7));
      game.audio?.play('boing', {gain: .35});
      grip = null;
    },
  };
  const tickle = {
    id: 'tickle',
    name: 'Tickle feather',
    group: 'Hands',
    hint: 'Rub the feather back and forth to make the daemon squirm.',
    onDown(e) {
      if (!feather) {
        feather = toolModel('tickle');
        game.addToolMesh(feather);
      }
      feather.visible = true;
      pointer = e;
      tick = travel = 0;
    },
    onMove(e) {
      if (!pointer) return;
      travel += Math.min(20, Math.hypot(e.clientX - pointer.clientX, e.clientY - pointer.clientY));
      pointer = e;
    },
    onUp() {
      pointer = null;
      if (feather) feather.visible = false;
    },
    update(dt) {
      if (!pointer) return;
      const {hit, point} = game.toolPoint(pointer);
      feather.position.copy(point);
      feather.quaternion.copy(game.camera.quaternion);
      feather.rotateZ(.48 + .20 * Math.sin(game.time * 17));
      tick += dt;
      if (tick > .17 && travel > 3 && hit?.seg) {
        tick = travel = 0;
        rig.react?.(hit.seg, 'tickle', .78, point);
        rig.applyImpulse(hit.seg, hit.normal.clone().multiplyScalar(.43));
        game.audio?.play('laugh', {gain: .36, minGap: 300});
      }
    },
  };
  return [pull, tickle];
}
export function createExtraTools(game) {
  const throwing = {
    id: 'throwing-knife',
    name: 'Throwing knife',
    group: 'Sharp',
    hint: 'Click to throw a spinning blade. It lodges in the first surface it reaches.',
    onDown(e) {
      const mesh = toolModel('throwing-knife');
      // The shared swept-projectile path tracks the tip as the mesh origin.
      for (const p of mesh.children)
        p.position.y -= .215;
      const offset = new THREE.Vector3(.12, -.085, 0).applyQuaternion(game.camera.quaternion);
      BOW.fire(game, game.toolPoint(e).point, game.camera.position.clone().add(offset), mesh);
      game.audio?.play('whoosh', {gain: .44});
    },
  };
  return [
    ...handTools(game), ...blows.map(p => strikeTool(game, p)), ...strokes.map(p => heldTool(game, p)),
    throwing, ...createRoomProps(game), createAcid(game)
  ];
}
