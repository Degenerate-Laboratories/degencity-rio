// Drop, bounce, pressure-trigger and stuck-fuse interactions from the tool
// families in wumpus-torture-simulator/src/tools/{blunt,explosive}.js
// (MIT, © 2026 winchxyz). The workshop uses its own props and Rapier bodies.
import * as THREE from 'three';

import {disposeToolModel, toolModel} from './workshop-models.js';

const drops = {
  ball: {name: 'Bowling ball', hint: 'Click to drop a bowling ball. It rolls on after impact.', mass: 35},
  anvil: {name: 'Anvil', hint: 'Click to drop an anvil above that spot.', mass: 110},
  piano: {name: 'Upright piano', hint: 'Drop a piano. Its case breaks apart on impact.', mass: 130},
};
const charges = {
  grenade: {name: 'Grenade', hint: 'Click to toss a bouncing pulse orb.'},
  mine:
    {name: 'Landmine', hint: 'Click the floor to arm a plate. Bring the daemon or a heavy prop over it.'},
  dynamite: {name: 'Dynamite', hint: 'Click to stick a timed charge to the moving surface.'},
};

export function createRoomProps(game) {
  const {world, RAPIER, G, groups} = game.physics;
  const props = [], scraps = [], waves = [], contacts = [];
  const byCollider = new Map(), up = new THREE.Vector3(0, 1, 0);
  const waveGeo = new THREE.IcosahedronGeometry(1, 1);
  const scrapGeo = new THREE.BoxGeometry(1, 1, 1), wood = new THREE.MeshStandardMaterial({color: 0x6c4142});
  const ringBase =
    new THREE.MeshBasicMaterial({color: 0xffb56d, wireframe: true, transparent: true, depthWrite: false});
  const shadowGeo = new THREE.CircleGeometry(1, 28);
  const shadowMat =
    new THREE.MeshBasicMaterial({color: 0x19131a, transparent: true, opacity: .29, depthWrite: false});
  function remove(prop) {
    if (prop.collider) byCollider.delete(prop.collider.handle);
    if (prop.body?.isValid()) world.removeRigidBody(prop.body);
    disposeToolModel(prop.mesh);
    prop.shadow?.removeFromParent();
    props.splice(props.indexOf(prop), 1);
  }
  function pulse(p) {
    const mesh = new THREE.Mesh(waveGeo, ringBase.clone());
    mesh.position.copy(p);
    mesh.scale.setScalar(.04);
    game.addToolMesh(mesh);
    waves.push({mesh, age: 0});
    game.audio?.play('boom', {gain: .82});
    game.gore.puff(p, {mode: game.gore.MODES.DUST, n: 3});
    const rig = game.ragdoll;
    for (const seg of rig.segs.keys()) {
      const center = rig.bodyCenter(seg), dir = center.clone().sub(p), dist = dir.length(), range = 1.52;
      if (dist >= range) continue;
      const force = 1 - dist / range;
      dir.y += .21;
      dir.normalize();
      const out = dir.clone().negate(),
            surface = rig.meleeSurface(seg, center.clone().addScaledVector(out, rig.segs.get(seg).r), out);
      rig.hit(seg, dir.multiplyScalar(rig.bodies[seg].mass() * force * 5.4), surface.point);
      if (!surface.covered)
        game.gore.wound({
          seg,
          p: surface.point,
          n: out,
          kind: force > .43 ? 'blast' : 'bruise',
          advance: force > .43 ? 1 : 0,
          strength: force * 1.7,
          size: surface.radius * .83
        });
    }
  }
  function breakCase(prop) {
    const p = prop.mesh.position;
    for (let i = 0; i < 12; i++) {
      if (scraps.length >= 48) scraps.shift().mesh.removeFromParent();
      const m = new THREE.Mesh(scrapGeo, wood), a = Math.random() * Math.PI * 2;
      m.position.copy(p);
      m.scale.set(.08 + .11 * Math.random(), .03, .035 + .06 * Math.random());
      game.addToolMesh(m);
      scraps.push({mesh: m, v: new THREE.Vector3(Math.sin(a), 1.2 + Math.random(), Math.cos(a)), age: 0});
    }
    game.audio?.play('crack', {gain: .87});
  }
  function spawn(id, e) {
    const rig = game.ragdoll;
    const {hit, point} = game.toolPoint(e);
    const mesh = toolModel(id);
    const prop = {mesh, id, age: 0, impacts: 0, lastImpact: -1};
    if (id === 'mine') {
      const floor = hit ? new THREE.Vector3(point.x, 0, point.z) : game.floorPoint(e);
      if (!floor) {
        disposeToolModel(mesh);
        return;
      }
      mesh.position.copy(floor);
      mesh.position.y = .029;
    } else if (id === 'dynamite') {
      mesh.position.copy(point);
      if (hit?.seg || hit?.organ) {
        mesh.position.addScaledVector(hit.normal, .044);
        const parent = hit.organ?.mesh ?? rig.frames[hit.seg];
        mesh.quaternion.setFromUnitVectors(up, hit.normal);
        parent.attach(mesh);
      }
    } else {
      let pos;
      if (id === 'grenade') {
        pos = game.camera.position.clone().lerp(point, .14);
      } else {
        pos = point.clone();
        pos.y = Math.min(game.room.H - .52, Math.max(.30, pos.y) + 2.5);
        const shadow = new THREE.Mesh(shadowGeo, shadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(pos.x, .003, pos.z);
        shadow.scale.setScalar(.09);
        game.addToolMesh(shadow);
        prop.shadow = shadow;
      }
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setCcdEnabled(true));
      const ball = id === 'ball' || id === 'grenade';
      const desc = ball ? RAPIER.ColliderDesc.ball(id === 'ball' ? .20 : .077) :
                          (id === 'anvil' ? RAPIER.ColliderDesc.cuboid(.28, .115, .10) :
                                            RAPIER.ColliderDesc.cuboid(.37, .21, .145));
      prop.body = body;
      prop.collider = world.createCollider(
        desc.setMass(drops[id]?.mass ?? 1)
          .setCollisionGroups(groups(G.PROP, 0xffff))
          .setRestitution(id === 'grenade' ? .60 : .20)
          .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
        body);
      if (id === 'grenade') {
        const travel = .57, v = point.clone().sub(pos).divideScalar(travel);
        v.y -= .5 * world.gravity.y * travel;
        body.setLinvel(v, true);
        body.setAngvel({x: 3, y: 2, z: 4}, true);
      } else if (id === 'ball') {
        body.setLinvel({x: .65, y: 0, z: 0}, true);
      }
      byCollider.set(prop.collider.handle, prop);
      mesh.position.copy(pos);
    }
    if (props.length >= 16) remove(props[0]);
    if (!mesh.parent) game.addToolMesh(mesh);
    props.push(prop);
    game.audio?.play(id === 'mine' ? 'ding' : 'whoosh', {gain: .26});
  }
  // Rapier bodies may only be added/removed after the collision queue drains.
  game.physics.onContact(({a, b, ca, cb, point, speed}) => {
    const l = byCollider.get(ca.handle), r = byCollider.get(cb.handle);
    if (l || r)
      contacts.push({prop: l ?? r, other: l ? b : a, point: new THREE.Vector3().copy(point), speed});
  });
  function step(dt) {
    // A heavy body can stop in the first solver substep. If the event callback
    // saw only its post-impact speed, inspect the still-touching manifold and
    // use the falling speed sampled on the previous display frame.
    for (const prop of props) {
      if (!drops[prop.id]) continue;
      if (prop.lastSpeed > .6 && prop.age - prop.lastImpact > .22) {
        world.contactPairsWith(prop.collider, other => {
          world.contactPair(prop.collider, other, manifold => {
            if (!manifold.numSolverContacts()) return;
            const entry = Object.entries(game.ragdoll.colliders).find(([, c]) => c.handle === other.handle);
            contacts.push({
              prop,
              other: entry ? {seg: entry[0]} : null,
              point: new THREE.Vector3().copy(manifold.solverContactPoint(0)),
              speed: prop.lastSpeed
            });
          });
        });
      }
      const v = prop.body.linvel();
      prop.lastSpeed = Math.hypot(v.x, v.y, v.z);
    }
    for (const hit of contacts.splice(0)) {
      const {prop, other, point, speed} = hit;
      if (!props.includes(prop) || !drops[prop.id] || speed < .6 || prop.age - prop.lastImpact < .22)
        continue;
      prop.lastImpact = prop.age;
      prop.impacts++;
      game.audio?.play(prop.id === 'anvil' ? 'bonk' : 'thud', {gain: .68});
      const seg = other?.seg;
      if (seg) {
        const rig = game.ragdoll, n = rig.segNormal(seg, point), c = rig.meleeSurface(seg, point, n);
        if (!c.covered)
          game.gore.wound({
            seg,
            p: c.point,
            n,
            kind: speed > 2 ? 'crush' : 'bruise',
            advance: speed > 2 ? 1 : 0,
            size: c.radius,
            strength: Math.min(1.6, .32 + speed * .18)
          });
      }
      if (prop.id === 'piano') {
        prop.mesh.position.copy(prop.body.translation());
        breakCase(prop);
        remove(prop);
      }
    }
    for (const p of [...props]) {
      p.age += dt;
      if (p.body) {
        p.mesh.position.copy(p.body.translation());
        p.mesh.quaternion.copy(p.body.rotation());
        if (p.shadow) {
          p.shadow.position.set(p.mesh.position.x, .003, p.mesh.position.z);
          p.shadow.scale.setScalar(.08 + .23 / (.45 + Math.max(.1, p.mesh.position.y)));
        }
      }
      if (charges[p.id]) {
        const pos = p.mesh.getWorldPosition(new THREE.Vector3());
        p.mesh.scale.setScalar(1 + .065 * Math.sin(p.age * (8 + 6 * p.age)));
        let ready = p.id === 'grenade' ? p.age >= 1.28 : p.id === 'dynamite' && p.age >= 1.72;
        if (p.id === 'mine' && p.age > .45) {
          ready = !!game.ragdoll.pickPoint(pos, .18) ||
            props.some(
              q => q !== p && q.body && q.mesh.position.distanceTo(pos) < (q.id === 'piano' ? .46 : .34));
        }
        if (ready) {
          pulse(pos);
          remove(p);
          continue;
        }
      }
      if (p.age > 26 || p.mesh.position.y < -2) remove(p);
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.age += dt;
      w.mesh.scale.setScalar(.08 + 5 * w.age);
      w.mesh.material.opacity = Math.max(0, .65 - w.age * 1.9);
      if (w.age > .35) {
        w.mesh.removeFromParent();
        w.mesh.material.dispose();
        waves.splice(i, 1);
      }
    }
    for (let i = scraps.length - 1; i >= 0; i--) {
      const s = scraps[i];
      s.age += dt;
      s.v.y += world.gravity.y * dt;
      s.mesh.position.addScaledVector(s.v, dt);
      s.mesh.rotation.x += dt * 3;
      if (s.mesh.position.y < .032) {
        s.mesh.position.y = .032;
        s.v.y = Math.abs(s.v.y) * .28;
        s.v.x *= .89;
        s.v.z *= .89;
      }
      if (s.age > 2.4) {
        s.mesh.removeFromParent();
        scraps.splice(i, 1);
      }
    }
  }
  game.events.on('beforereset', () => {
    for (const p of [...props])
      remove(p);
    for (const s of scraps)
      s.mesh.removeFromParent();
    for (const w of waves) {
      w.mesh.removeFromParent();
      w.mesh.material.dispose();
    }
    scraps.length = waves.length = contacts.length = 0;
  });
  const tools = Object.entries({...drops, ...charges}).map(([id, {name, hint}]) => ({
                                                             id,
                                                             name,
                                                             hint,
                                                             group: drops[id] ? 'Blunt' : 'Boom',
                                                             onDown: e => spawn(id, e),
                                                             get activeCount() {
                                                               return props.filter(p => p.id === id).length;
                                                             },
                                                           }));
  tools[0].tick = step;
  return tools;
}
