// Rapier setup: world, collision groups, collider tags, contact events, ray casts.
// Concept ported from ../wumpus-torture-simulator/src/physics.js (MIT ©
// 2026 winchxyz): same membership bits and group packing.
import RAPIER from '@dimforge/rapier3d-compat';

export const FIXED_DT = 1 / 120;
export const GRAVITY = -13;

// Collision membership bits.
export const G = {
  WORLD: 1,
  PROP: 2,
  HEAD: 4,
  TORSO: 8,
  PELVIS: 16,
  LIMB: 32, // arms and forearms
  LEG: 64,
  DEBRIS: 128,
};
const ALL = 0xffff;
export const FIXED_SUBSTEPS = 3; // solver substeps per FIXED_DT; keeps the jointed chain stable
export const groups = (member, filter) => (((member & 0xffff) << 16) | (filter & 0xffff)) >>> 0;

export async function initRapier() {
  await RAPIER.init();
  return RAPIER;
}

const _v = { x: 0, y: 0, z: 0 };

// Velocity of a body at a world point (linvel + angvel x r).
export function velocityAt(world, body, p) {
  const v = body.linvel();
  const w = body.angvel();
  const c = body.worldCom();
  const rx = p.x - c.x;
  const ry = p.y - c.y;
  const rz = p.z - c.z;
  return { x: v.x + w.y * rz - w.z * ry, y: v.y + w.z * rx - w.x * rz, z: v.z + w.x * ry - w.y * rx };
}

export function createPhysics() {
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = FIXED_DT / FIXED_SUBSTEPS; // substeps must add up to FIXED_DT, not 3x it
  // Rapier's default (4) lets jointed, overlapping collider stacks sink
  // through the floor; stiff character rigs need more solver work.
  world.numSolverIterations = 10;
  world.numAdditionalFrictionIterations = 4;
  const eventQueue = new RAPIER.EventQueue(true);

  const tags = new Map(); // collider handle -> info { kind, seg, ... }
  const tracked = new Map(); // body handle -> { body, v: {x,y,z} } pre-step snapshots
  const contactListeners = [];

  const physics = {
    RAPIER,
    world,
    G,
    groups,

    tag(collider, info) {
      // Rapier only emits collision events for colliders that opt in.
      collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
      tags.set(collider.handle, info);
      return collider;
    },
    track(body) {
      tracked.set(body.handle, { body, v: { x: 0, y: 0, z: 0 } });
    },
    untrack(body, collider) {
      tracked.delete(body.handle); tags.delete(collider.handle);
    },
    onContact(fn) {
      contactListeners.push(fn);
    },

    // beforeSubstep: per-substep controller hook (pose muscles)
    step(beforeSubstep, substeps = FIXED_SUBSTEPS) {
      for (let s = 0; s + 1 < substeps; s++) { beforeSubstep?.(); world.step(eventQueue); }
      // One step with full bookkeeping (snapshots + drained events) for the
      // contact layer; the earlier substeps only need the solver to run.
      for (const t of tracked.values()) {
        const v = t.body.linvel();
        t.v.x = v.x;
        t.v.y = v.y;
        t.v.z = v.z;
      }
      beforeSubstep?.();
      world.step(eventQueue);
      eventQueue.drainCollisionEvents((h1, h2, started) => {
        if (!started) return;
        const c1 = world.getCollider(h1);
        const c2 = world.getCollider(h2);
        if (!c1 || !c2) return;
        const t1 = tags.get(h1) || c1.userData || null;
        const t2 = tags.get(h2) || c2.userData || null;
        const b1 = c1.parent();
        const b2 = c2.parent();
        const a = b1 && tracked.get(b1.handle);
        const b = b2 && tracked.get(b2.handle);
        const va = a ? a.v : b1 ? b1.linvel() : _v;
        const vb = b ? b.v : b2 ? b2.linvel() : _v;
        const speed = Math.hypot(va.x - vb.x, va.y - vb.y, va.z - vb.z);
        if (speed < 0.6) return;
        let point = null;
        let normal = null;
        world.contactPair(c1, c2, (manifold) => {
          if (point || manifold.numSolverContacts() === 0) return;
          const p = manifold.solverContactPoint(0);
          point = { x: p.x, y: p.y, z: p.z };
          const n = manifold.normal();
          normal = { x: n.x, y: n.y, z: n.z };
        });
        if (!point) {
          const tr = (b1 || b2).translation();
          point = { x: tr.x, y: tr.y, z: tr.z };
        }
        for (const fn of contactListeners) fn({ a: t1, b: t2, ca: c1, cb: c2, speed, point, normal });
      });
    },

    // Ray cast against everything for which predicate(tagInfo, collider) is truthy.
    raycast(origin, dir, maxToi, accept) {
      const ray = new RAPIER.Ray(origin, dir);
      const hit = world.castRayAndGetNormal(ray, maxToi, true, undefined, undefined, undefined, undefined, (col) => {
        const t = tags.get(col.handle);
        return accept ? accept(t, col) : true;
      });
      if (!hit) return null;
      const toi = hit.timeOfImpact ?? hit.toi;
      return {
        collider: hit.collider,
        tag: tags.get(hit.collider.handle) || null,
        toi,
        point: { x: origin.x + dir.x * toi, y: origin.y + dir.y * toi, z: origin.z + dir.z * toi },
        normal: hit.normal,
      };
    },
  };

  return physics;
}