// A fictional shard spell. Its authored rays, colors and knockback are local
// workshop effects. Each chip sweeps its own flight segment through the room.
import * as THREE from 'three';
import { GRAVITY } from '../physics.js';
import { projectileSweep } from './projectile-sweep.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const CHIPS = 24;
const LIMIT = 2 * CHIPS;
const CHIP_LIFE = 0.9;
const flightDirection = new V3();

export const EXPLOSIVE = {
  id: 'explosive',
  name: 'Shard burst',
  icon: '💥',
  _armed: false,
  _time: 0,
  _waveAge: Infinity,
  chips: [],
  lastBurst: null,

  prepare(game) {
    if (this._orb) return;
    const core = new THREE.OctahedronGeometry(.11);
    const light = new THREE.MeshStandardMaterial({
      color: 0xbda2f2,
      emissive: 0x653ab6,
      emissiveIntensity: .8,
      roughness: .28,
    });
    this._orb = new THREE.Mesh(core, light);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(.15, .009, 6, 36),
      new THREE.MeshBasicMaterial({ color: 0xd6bcff }),
    );
    halo.rotation.x = .6;
    this._orb.add(halo);
    game.addToolMesh(this._orb);
    this._wave = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: 0xc5b4ff,
        wireframe: true,
        transparent: true,
        opacity: .5,
        depthWrite: false,
      }),
    );
    game.addToolMesh(this._wave);
    const chip = new THREE.OctahedronGeometry(1);
    this._batch = new THREE.InstancedMesh(
      chip,
      new THREE.MeshStandardMaterial({
        color: 0xd6b9ff,
        emissive: 0x7144b4,
        emissiveIntensity: .9,
        roughness: .30,
        metalness: .19,
      }),
      LIMIT,
    );
    this._batch.frustumCulled = false;
    this._batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    game.addToolMesh(this._batch);
    this._pose = new THREE.Object3D();
    this.clear();
    game.events.on('reset', () => this.clear());
  },

  clear() {
    this.chips.length = 0;
    this._placing = this._armed = false;
    this._waveAge = Infinity;
    this.lastBurst = null;
    if (this._orb) this._orb.visible = this._wave.visible = false;
    if (this._batch) this._batch.count = 0;
  },

  place(game, e) {
    let { point, hit } = game.toolPoint(e);
    const ray = game.ray(e).ray;
    const first = projectileSweep(game, ray.origin, ray.direction, point.distanceTo(ray.origin) + .001);
    if (first) {
      hit = first;
      point = first.point;
    }
    const outward = hit?.normal.clone() ?? new V3(0, 1, 0);
    // Move the crystal outside its host surface so outgoing rays can miss it.
    const spacing = hit?.seg ? game.ragdoll.segs.get(hit.seg).r * .9 : .16;
    this._orb.position.copy(point).addScaledVector(outward, spacing);
    this._aim = outward.negate();
  },
  onDown(e, game) {
    this.prepare(game);
    if (this._armed) return;
    this.place(game, e);
    this._orb.visible = this._placing = this._armed = true;
    this._time = 0;
  },
  onMove(e, game) {
    if (this._placing) this.place(game, e);
  },
  onUp() {
    this._placing = false;
  },

  burst(game) {
    game.blastCount++;
    const origin = this._orb.position;
    this._orb.visible = this._placing = this._armed = false;
    this._wave.position.copy(origin);
    this._wave.visible = true;
    this._waveAge = 0;
    const toAim = new THREE.Quaternion().setFromUnitVectors(UP, this._aim);
    const scale = game.ragdoll.segs.get('torso').len;
    this.lastBurst = { emitted: CHIPS, bodyHits: 0, organHits: 0, blocked: 0, expired: 0 };
    // One short pulse pushes what is immediately in front of the crystal.
    const front = projectileSweep(game, origin, this._aim, scale * 1.15);
    if (front?.kind === 'seg') {
      const force = game.ragdoll.totalMass * THREE.MathUtils.clamp(1.55 - front.distance / scale, .18, 1.2);
      game.ragdoll.hit(front.seg, this._aim.clone().multiplyScalar(force), front.point);
    }
    for (let i = 0; i < CHIPS; i++) {
      const axial = 1 - 2 * i / CHIPS;
      const spread = Math.sqrt(1 - axial * axial);
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const dir = new V3(spread * Math.cos(angle), axial, spread * Math.sin(angle)).applyQuaternion(toAim);
      if (this.chips.length >= LIMIT) this.chips.shift();
      this.chips.push({
        p: origin.clone(),
        v: dir.multiplyScalar(scale * (5.5 + 2.4 * (i % 4) / 3)),
        t: 0,
        size: scale * (.015 + .004 * (i % 3)),
        result: this.lastBurst,
      });
    }
    game.gore.puff(origin, { mode: game.gore.MODES.DUST, n: 4 });
    game.gore.sfx('boom', .85);
    game.hitstop = .065;
  },

  land(game, chip, hit, dir) {
    if (hit.kind === 'seg') {
      const s = game.ragdoll.segs.get(hit.seg);
      const velocityChange = Math.min(1.2, chip.v.length() * .105);
      game.ragdoll.hit(
        hit.seg,
        dir.clone().multiplyScalar(game.ragdoll.bodies[hit.seg].mass() * velocityChange),
        hit.point,
      );
      const response = game.gore.wound({
        seg: hit.seg,
        p: hit.point,
        n: hit.normal,
        direction: dir,
        kind: 'fragment',
        strength: 1.15,
        advance: 1,
        reach: s.r * 1.05,
        size: s.r * .58,
      });
      chip.result.bodyHits++;
      if (response) chip.result.lastLayers = ['skin', ...response.contacts.map((c) => c.layer)];
    } else if (hit.kind === 'organ') {
      game.gore.strikeOrgan(hit.organ, hit.point, dir.clone().negate(), 'fragment', 1.2);
      chip.result.organHits++;
    } else {
      chip.result.blocked++;
    }
  },

  // A set charge and its chips continue after a tool change. Reset cancels both.
  tick(dt, game) {
    if (!this._orb || (!this._armed && !this._wave.visible && !this.chips.length)) return;
    if (this._armed) {
      this._time += dt;
      this._orb.rotation.y += dt * 7;
      this._orb.scale.setScalar(1 + .12 * Math.sin(this._time * 16));
      if (this._time >= .55) this.burst(game);
    }
    if (this._wave.visible) {
      this._waveAge += dt;
      const progress = Math.min(1, this._waveAge / .23);
      this._wave.scale.setScalar(.12 + game.ragdoll.segs.get('torso').len * progress);
      this._wave.material.opacity = (1 - progress) * .46;
      this._wave.visible = progress < 1;
    }
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const c = this.chips[i];
      c.t += dt;
      if (c.t >= CHIP_LIFE) {
        c.result.expired++;
        this.chips.splice(i, 1);
        continue;
      }
      c.v.y += GRAVITY * .48 * dt;
      const speed = c.v.length(), dir = flightDirection.copy(c.v).divideScalar(speed);
      const hit = projectileSweep(game, c.p, dir, speed * dt);
      if (hit) {
        this.land(game, c, hit, dir);
        this.chips.splice(i, 1);
        continue;
      }
      c.p.addScaledVector(c.v, dt);
    }
    this._batch.count = this.chips.length;
    for (let i = 0; i < this.chips.length; i++) {
      const c = this.chips[i], pose = this._pose;
      pose.position.copy(c.p);
      pose.quaternion.setFromUnitVectors(UP, flightDirection.copy(c.v).normalize());
      pose.scale.set(c.size * .8, c.size * 3.3, c.size);
      pose.updateMatrix();
      this._batch.setMatrixAt(i, pose.matrix);
    }
    this._batch.instanceMatrix.needsUpdate = true;
  },
};
