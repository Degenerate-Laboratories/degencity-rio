// Daemon ragdoll: the v54 creator-runtime daemon-male body (source
// studio/assets/character-v2/daemon-male/pilot-v01/model.vrm, roster
// e73641d4…) plus its v54 coverage mesh, skinned onto a Rapier capsule chain.
//
// Concept ported from ../wumpus-torture-simulator/src/ragdoll.js (MIT © 2026
// winchxyz): segment frames carried by physics bodies, ball-joint chain,
// frames drive the skin through bind matrices, severing splits the chain.
// Powered joints follow the archive's hit-body.js method on Rapier.
// Grounded stance and recovery supply their load through physical supports.
//
// Segment endpoints, capsule radii, crown and body volume are measured from
// the donor's bind pose when it loads.
import * as THREE from 'three';
import { createDaemonInterior } from './daemon-interior.js';
import { createMeleeContact } from './tools/melee-contact.js';
import { createContactSever } from './contact-sever.js';
import { createSeverSections } from './sever-section.js';
import { G, groups, velocityAt } from './physics.js';
import { createDaemonFace, createDaemonMotion } from './daemon-motion.js';
import { createGroundedStance } from './grounded-stance.js';

// [segment, start bone, end bone ('crown' = top of head-owned skin), parent]
const SEGMENTS = [
  ['pelvis', 'hip', 'chestLower', null],
  ['torso', 'chestLower', 'neckUpper', 'pelvis'],
  ['head', 'neckUpper', 'crown', 'torso'],
  ...['L', 'R'].flatMap((S) => [
    ['arm' + S, S.toLowerCase() + 'ShldrBend', S.toLowerCase() + 'ForearmBend', 'torso'],
    ['fore' + S, S.toLowerCase() + 'ForearmBend', S.toLowerCase() + 'Mid3', 'arm' + S],
    ['leg' + S, S.toLowerCase() + 'ThighBend', S.toLowerCase() + 'Shin', 'pelvis'],
    ['shin' + S, S.toLowerCase() + 'Shin', S.toLowerCase() + 'Foot', 'leg' + S],
    ['foot' + S, S.toLowerCase() + 'Foot', S.toLowerCase() + 'Toe', 'shin' + S],
  ]),
];
// The workshop uses one physical chain. Each player supplies its own pivots,
// skin palette, bind transforms and surface measurements.
function segmentsFromRoles(roles) {
  return [
    ['pelvis', roles.hips, roles.chest, null],
    ['torso', roles.chest, roles.neck, 'pelvis'],
    ['head', roles.neck, 'crown', 'torso'],
    ...['left','right'].flatMap(side => {
      const s = side === 'left' ? 'L' : 'R';
      const at = role => roles[side + role];
      return [
        ['arm' + s, at('UpperArm'), at('LowerArm'), 'torso'],
        ['fore' + s, at('LowerArm'), at('MiddleDistal'), 'arm' + s],
        ['leg' + s, at('UpperLeg'), at('LowerLeg'), 'pelvis'],
        ['shin' + s, at('LowerLeg'), at('Foot'), 'leg' + s],
        ['foot' + s, at('Foot'), at('Toes'), 'shin' + s],
      ];
    }),
  ];
}
const ARM_DROP = THREE.MathUtils.degToRad(72); // relaxed stance instead of the bind T-pose
const RADIUS_PERCENTILE = 0.6; // of skin-vertex distance to the segment axis
const MAX_DV = 25; // m/s, clamp on tool impulses
// hit-body.js defaults: muscle 5 Hz (hinges ×1.4) and limbSpeed 2.5 m/s.
const MUSCLE_HZ = 5, LIMB_SPEED = 2.5;
const FALL_TONE = 0.35; // muscle left when knocked down: falls as a body, not a pile
const KNOCK_DV = 1.05; // whole-body Δv (m/s) that knocks it off its feet
const DOWN_S = 1.35; // earliest a settled fall can begin recovery
// hinge joints: axis on frame +x; flex = world direction the child bends toward
const AXIS_X = new THREE.Vector3(1, 0, 0), AXIS_Y = new THREE.Vector3(0, 1, 0);
// ball-joint cones (hit-body.js SEGS, degrees): past these the muscle goes to
// full strength, standing in for the cone limits Rapier's ball joints lack
const CONES = { torso: 40, head: 45, arm: 85, leg: 60 };
const HINGES = {
  fore: { flex: new THREE.Vector3(0, 0, 1), range: 2.4, back: 0.1 },
  shin: { flex: new THREE.Vector3(0, 0, -1), range: 2.2, back: 0.1 },
  foot: { flex: new THREE.Vector3(0, 0, 1), range: 0.7, back: 0.7 },
};

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const X90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

function inverseInertia(body, out) {
  // Rapier 0.21 exposes the inverse tensor directly (not its square root).
  const m = body.effectiveWorldInvInertia();
  return out.set(m.m11, m.m12, m.m13, m.m21, m.m22, m.m23, m.m31, m.m32, m.m33);
}

// These donor primitives form one closed shell after welding GLTF seams.
// Horns, eyes, teeth and separate coverage are outside the mass measurement.
const SHELL = new Set(['Demon-Face', 'Demon-Torso', 'Demon-Legs', 'Demon-Arms',
  'Mouth-1', 'EyeSocket-1', 'Fingernails-1', 'Toenails-1']);
const TISSUE_DENSITY = 1000; // kg/m³, archive LEDGER.md F18

function measureBodyVolume(body) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const found = new Set();
  let sixVolume = 0;
  body.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !SHELL.has(mesh.material.name)) return;
    found.add(mesh.material.name);
    const { index, attributes: { position } } = mesh.geometry;
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i)).applyMatrix4(mesh.bindMatrix);
      b.fromBufferAttribute(position, index.getX(i + 1)).applyMatrix4(mesh.bindMatrix);
      c.fromBufferAttribute(position, index.getX(i + 2)).applyMatrix4(mesh.bindMatrix);
      sixVolume += a.dot(b.cross(c));
    }
  });
  if (found.size !== SHELL.size || !Number.isFinite(sixVolume) || sixVolume <= 0) {
    throw new Error('Cannot measure the daemon body shell');
  }
  return sixVolume / 6;
}

// bind-pose world matrix of every bone, from the skins' inverse bind matrices
function bindWorlds(scene, scale) {
  const out = new Map();
  const resize = new THREE.Matrix4().makeScale(scale, scale, scale);
  const undo = resize.clone().invert();
  const skeletons = new Set();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.bones.forEach((b, i) => {
      if (!out.has(b)) out.set(b, resize.clone().multiply(o.bindMatrix).multiply(o.skeleton.boneInverses[i].clone().invert()));
    });
    if (scale !== 1) {
      o.bindMatrix.premultiply(resize);
      skeletons.add(o.skeleton);
    }
  });
  // GPU skinning and CPU section sampling both use actor-space bind metres.
  // Each shared skeleton is converted once, after collecting the original binds.
  for (const skeleton of skeletons) {
    skeleton.boneInverses = skeleton.boneInverses.map(inverse => inverse.clone().multiply(undo));
  }
  if (scale !== 1) {
    scene.scale.multiplyScalar(scale);
    scene.updateMatrixWorld(true);
  }
  return out;
}

// donors: [bodyScene, coverageScene?] from GLTFLoader, unmodified files
export function createDaemon({ game, donors, player }) {
  const { RAPIER, world } = game.physics;
  const root = new THREE.Group();
  const [body] = donors;

  // ---------------------------------------------------------------- measure
  const referenceDaemon = !player || player.baseId === 'daemon-male';
  const scale = referenceDaemon ? 1 : player.sourceScale;
  if (!(scale > 0 && Number.isFinite(scale))) throw new Error('Invalid chamber player scale');
  const headHair = donors.find(scene => scene.userData.chamberHair && player?.hairHeadMatrix);
  const contactDonors = donors.filter(scene => !scene.userData.chamberHair);
  const donorBinds = new Map(donors.filter(scene => scene !== headHair)
    .map(scene => [scene, bindWorlds(scene, scale)]));
  const bind = donorBinds.get(body);
  const boneByName = new Map();
  for (const bone of bind.keys()) {
    boneByName.set(bone.name, bone);
    if (bone.userData.name) boneByName.set(bone.userData.name, bone);
  }
  const pos = name => {
    const bone = boneByName.get(name) ?? boneByName.get(THREE.PropertyBinding.sanitizeNodeName(name));
    if (!bone) throw new Error('Missing player rig binding for ' + name);
    return new THREE.Vector3().setFromMatrixPosition(bind.get(bone));
  };
  const definitions = referenceDaemon ? SEGMENTS : segmentsFromRoles(player.roles);
  const startOf = new Map(definitions.map(([key, start]) => [start, key]));
  // a bone belongs to the segment whose start bone is its nearest ancestor-or-self
  const segOfBone = (bone) => {
    for (let n = bone; n; n = n.parent) {
      const key = startOf.get(n.userData.name) ?? startOf.get(n.name);
      if (key) return key;
    }
    return 'pelvis';
  };

  const segs = new Map();
  for (const [key, s, e, parent] of definitions) {
    segs.set(key, {key, parent, startBone:s, a:pos(s), b:e === 'crown' ? null : pos(e)});
  }

  // skin vertices → owning segment (dominant weight), distance to that axis
  const vtx = new THREE.Vector3();
  body.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (!referenceDaemon && !o.userData.chamberSkin && !o.userData.chamberHead) return;
    const P = o.geometry.attributes.position, I = o.geometry.attributes.skinIndex, W = o.geometry.attributes.skinWeight;
    const crownSeg = segs.get('head');
    for (let i = 0; i < P.count; i++) {
      let best = 0;
      for (let j = 1; j < 4; j++) if (W.getComponent(i, j) > W.getComponent(i, best)) best = j;
      const seg = segs.get(segOfBone(o.skeleton.bones[I.getComponent(i, best)]));
      vtx.fromBufferAttribute(P, i).applyMatrix4(o.bindMatrix);
      if (seg === crownSeg) crownSeg.top = Math.max(crownSeg.top ?? -Infinity, vtx.y);
      seg.verts = seg.verts || [];
      seg.verts.push(vtx.x, vtx.y, vtx.z);
    }
  });
  const head = segs.get('head');
  head.b = new THREE.Vector3(head.a.x, head.top, head.a.z);
  const line = new THREE.Line3();
  for (const s of segs.values()) {
    if (!s.verts?.length || !s.b || !Number.isFinite(s.b.y) || s.a.distanceTo(s.b) < .0001) {
      throw new Error(`Unmeasured ${player?.baseId ?? 'daemon-male'} segment ${s.key}`);
    }
    line.set(s.a, s.b);
    const d = [];
    for (let i = 0; i < s.verts.length; i += 3) {
      vtx.set(s.verts[i], s.verts[i + 1], s.verts[i + 2]);
      d.push(line.closestPointToPoint(vtx, true, _v).distanceTo(vtx));
    }
    d.sort((x, y) => x - y);
    s.len = s.a.distanceTo(s.b);
    const surfaceRadius = d[Math.floor(d.length * RADIUS_PERCENTILE)];
    // A short hips-to-chest rig span can still own a wide pelvic shell.
    // Preserve that breadth and its inertia on a stocky or short-spine player.
    s.r = !referenceDaemon && s.key === 'pelvis' ? surfaceRadius : Math.min(surfaceRadius, s.len * .6);
    s.half = Math.max(0.01, s.len / 2 - s.r);
    s.volume = Math.PI * s.r ** 2 * (2 * s.half + 4 * s.r / 3);
    delete s.verts; delete s.top;
  }

  // ---------------------------------------------------------------- frames (bind pose)
  // Frame origin at the segment midpoint, +z down the segment (wumpus
  // convention). Limb frames put +x on the hinge axis (world Y for arms, X for
  // legs), so elbows, knees and ankles hinge about frame x in both bodies.
  const frames = {};
  const bindFrame = {};
  for (const s of segs.values()) {
    const f = new THREE.Object3D();
    _z.copy(s.b).sub(s.a).normalize();
    const axis = /^(arm|fore)/.test(s.key) ? AXIS_Y : /^(leg|shin|foot)/.test(s.key) ? AXIS_X : null;
    if (axis) {
      _x.copy(axis).addScaledVector(_z, -axis.dot(_z)).normalize();
      f.matrix.makeBasis(_x, _y.crossVectors(_z, _x), _z);
    } else {
      f.matrix.lookAt(s.b, s.a, Math.abs(_z.y) > 0.7 ? new THREE.Vector3(0, 0, 1) : AXIS_Y);
    }
    f.matrix.setPosition(_v.copy(s.a).add(s.b).multiplyScalar(0.5));
    f.matrixAutoUpdate = false;
    bindFrame[s.key] = f.matrix.clone();
    frames[s.key] = f;
    root.add(f);
  }
  // belly mount on the front (+z faces forward, eyes are at +z) of the lower torso
  const torso = segs.get('torso');
  const belly = new THREE.Object3D();
  belly.position.set(0, torso.r * 0.9, -torso.len * 0.3); // torso frame: +y is world forward
  frames.torso.add(belly);
  frames.belly = belly;

  // ---------------------------------------------------------------- stance
  // Rest stance: arms rotated down about the shoulder; everything else bind.
  const stance = {};
  for (const s of segs.values()) {
    const m = bindFrame[s.key].clone();
    const side = s.key.endsWith('L') ? 1 : -1;
    if (/^(arm|fore)/.test(s.key)) {
      const pivot = segs.get('arm' + s.key.slice(-1)).a;
      const upper = segs.get('arm' + s.key.slice(-1));
      const axis = upper.b.clone().sub(upper.a);
      const bindDrop = referenceDaemon ? 0 : Math.atan2(-axis.y, side * axis.x);
      const rot = new THREE.Matrix4().makeRotationZ(-side * (ARM_DROP - bindDrop));
      m.premultiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z))
        .premultiply(rot).premultiply(new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z));
    }
    stance[s.key] = { p: new THREE.Vector3().setFromMatrixPosition(m), q: new THREE.Quaternion().setFromRotationMatrix(m) };
  }
  // lift so the lowest capsule point rests just above the floor
  let low = Infinity;
  for (const s of segs.values()) {
    const { p, q } = stance[s.key];
    for (const z of [-s.half, s.half]) low = Math.min(low, _v.set(0, 0, z).applyQuaternion(q).add(p).y - s.r);
  }
  for (const k in stance) stance[k].p.y += 0.005 - low;

  // ---------------------------------------------------------------- physics
  const bodies = {};
  const colliders = {};
  const proxyVolume = [...segs.values()].reduce((sum, s) => sum + s.volume, 0);
  const bodyVolume = referenceDaemon ? measureBodyVolume(body) : proxyVolume;
  const proxyDensity = bodyVolume * TISSUE_DENSITY / proxyVolume;
  player?.applyCoverage?.();
  for (const s of segs.values()) {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setLinearDamping(0.1).setAngularDamping(0.6).setCcdEnabled(true).setCanSleep(false));
    const c = world.createCollider(RAPIER.ColliderDesc.capsule(s.half, s.r)
      .setRotation(X90) // capsule axis +y → frame +z
      .setDensity(proxyDensity).setFriction(0.9).setRestitution(0.1)
      // no self-collision: limbs only hit the room and props
      .setCollisionGroups(groups(G.TORSO, G.WORLD | G.PROP | G.DEBRIS)), b);
    game.physics.tag(c, { kind: 'seg', seg: s.key });
    game.physics.track(b);
    bodies[s.key] = b;
    colliders[s.key] = c;
  }
  const totalMass = Object.values(bodies).reduce((m, b) => m + b.mass(), 0);
  const inertia = (k) => { const s = segs.get(k); return bodies[k].mass() * (s.len * s.len / 12 + s.r * s.r / 4); };

  // Joints at each child's start point, expressed in both bind frames. Hinges
  // hold their stance angle with a motor; ball joints get a muscle in drive().
  const jointAt = {}; // child seg → parent-local anchor
  const rest = {}; // child seg → stance rotation relative to parent (+ hinge angle/limits)
  const joints = {};
  for (const s of segs.values()) {
    if (!s.parent) continue;
    jointAt[s.key] = s.a.clone().applyMatrix4(_m.copy(bindFrame[s.parent]).invert());
    const rel = stance[s.parent].q.clone().invert().multiply(stance[s.key].q);
    const hinge = HINGES[s.key.slice(0, -1)];
    rest[s.key] = { rel, hinge };
    if (!hinge) continue;
    const twist = 2 * Math.atan2(rel.x, rel.w);
    // q and -q encode the same bind orientation. Rapier's revolute joint
    // measures its angle on the short branch. A 2π-offset limit kicks a
    // mirrored forearm violently on the first solver step.
    const angle = Math.atan2(Math.sin(twist), Math.cos(twist));
    const xw = _x.set(1, 0, 0).applyQuaternion(stance[s.parent].q);
    const dir = _z.set(0, 0, 1).applyQuaternion(stance[s.key].q);
    const sign = Math.sign(_y.crossVectors(xw, dir).dot(hinge.flex)) || 1; // +x rotation bends toward flex?
    rest[s.key].angle = angle;
    rest[s.key].flexSign = sign;
    rest[s.key].limits = sign > 0 ? [angle - hinge.back, angle + hinge.range] : [angle - hinge.range, angle + hinge.back];
  }
  let contactCuts;
  const parentOf = key => contactCuts ? contactCuts.parentOf(key) : segs.get(key).parent;
  function join(key) {
    const s = segs.get(key), r = rest[key], a = jointAt[key], b = { x: 0, y: 0, z: -s.len / 2 };
    const data = r.hinge ? RAPIER.JointData.revolute(a, b, AXIS_X) : RAPIER.JointData.spherical(a, b);
    const j = world.createImpulseJoint(data, bodies[parentOf(key)], bodies[key], true);
    j.setContactsEnabled(false);
    if (r.hinge) {
      j.setLimits(...r.limits);
      j.configureMotorModel(RAPIER.MotorModel.AccelerationBased);
    }
    joints[key] = j;
  }

  // ---------------------------------------------------------------- skin
  // Skin influences on each side of a cut follow their own physics frames.
  // All attached and detached surfaces share each donor's original skeleton.
  const bindLandmarks = new Map([...boneByName.keys()].map((name) => [name, pos(name)]));
  for (const [role, name] of Object.entries(player?.roles ?? {})) bindLandmarks.set(role, pos(name));
  const interior = createDaemonInterior({ body, segs, frames, bindFrame, bindLandmarks,
    scene: game.scene, player, segOfBone });
  const sections = createSeverSections({ donors: contactDonors, bindFrame, frames, segs, segOfBone, interior });
  const drivenBones = [];
  for (const scene of donors) {
    if (scene === headHair) {
      const headBone = boneByName.get(player.roles.head);
      const local = bindFrame.head.clone().invert().multiply(bind.get(headBone))
        .multiply(new THREE.Matrix4().fromArray(player.hairHeadMatrix));
      scene.applyMatrix4(local);
      frames.head.add(scene);
      scene.traverse(mesh => { if (mesh.isMesh) mesh.frustumCulled = false; });
      continue;
    }
    for (const [bone, matrix] of donorBinds.get(scene)) {
      const seg = segOfBone(bone);
      const local = bindFrame[seg].clone().invert().multiply(matrix);
      drivenBones.push({ bone, seg, local });
      bone.matrixWorldAutoUpdate = false;
    }
    scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); // posed bounds go stale
    root.add(scene);
  }
  const severed = new Set();
  const detachedRoot = (k) => { for (let n = k; n; n = parentOf(n)) if (severed.has(n)) return n; return null; };
  // ---------------------------------------------------------------- ragdoll
  // Keep every limb dynamic. The stance controller can only push the pelvis
  // against grounded support bodies, and releases those supports in a fall.
  let phase = 'stand', phaseT = 0;
  const crippled = () => [...severed].some((k) => /^(leg|shin|foot|head|torso)/.test(k));
  const grabReach = (segs.get('legL').len + segs.get('shinL').len) * 0.46;
  const motion = createDaemonMotion(stance);
  const updateFace = createDaemonFace(drivenBones, bindFrame.head, bindLandmarks, player?.roles);
  const balance = createGroundedStance({ game, bodies, segs, stance, jointAt, detachedRoot,
    donorInertia: !referenceDaemon });
  const setPhase = (p) => {
    phase = p;
    phaseT = 0;
    if (p === 'fall') balance.release();
    if (p === 'rise') balance.beginRecovery();
  };
  contactCuts = createContactSever({game, root, segs, frames, bindFrame, bodies, colliders, joints, sections, join,
    releaseSupport(key) {
      severed.add(key);
      if (crippled()) setPhase('fall');
      else balance.releaseDetached();
    }
  });
  // world-space rotation error target·current⁻¹ as axis·angle, into out
  const rotErr = (target, r, out) => {
    _q.copy(target).multiply(_q2.set(r.x, r.y, r.z, r.w).invert());
    if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
    const sin = Math.sqrt(Math.max(1e-12, 1 - _q.w * _q.w));
    return out.set(_q.x, _q.y, _q.z).multiplyScalar(2 * Math.atan2(sin, _q.w) / sin);
  };
  const _t = new THREE.Quaternion(), _e = new THREE.Vector3(), _w = new THREE.Vector3();
  const childInertia = new THREE.Matrix3(), parentInertia = new THREE.Matrix3();

  function driveGrab(grab, dt) {
    const b = bodies[grab.seg];
    const point = grab.local.clone().applyQuaternion(b.rotation()).add(b.translation());
    const error = grab.target.clone().sub(point);
    const overextended = phase !== 'fall' && !detachedRoot(grab.seg) && error.length() > grabReach;
    grab.strainTime = overextended ? grab.strainTime + dt : 0;
    if (grab.strainTime > 0.14) setPhase('fall');
    const impulse = error.multiplyScalar(75).addScaledVector(velocityAt(world, b, point), -14)
      .clampLength(0, -3 * world.gravity.y).multiplyScalar(b.mass() * dt);
    b.applyImpulseAtPoint(impulse, point, true);
  }

  const ragdoll = {
    root, frames, bodies, colliders, segs, joints, interior, sections,
    bodyVolume, totalMass, motion, parentOf, baseId: player?.baseId ?? 'daemon-male',
    massMethod: referenceDaemon ? 'closed donor shell' : 'estimated from donor-fitted capsules',
    severAtContact(seg,point,normal,stroke,tearId) {
      const cut=contactCuts.cut(ragdoll,seg,point,normal,stroke);
      if(cut && tearId!=null) interior.finishCut(seg,tearId,point);
      return cut;
    },
    get lastContactCut() { return contactCuts.last; },
    react(seg, kind, strength, point) {
      if (!segs.has(seg) || detachedRoot(seg) || detachedRoot('head')) return;
      const accepted = motion.react(seg, kind, strength, point ? ragdoll.toBind(seg, point).x : 0);
      if (accepted) {
        const sound = kind === 'tickle' ? 'laugh' : kind === 'grab' || kind === 'bruise' ? 'whimper' : 'ouch';
        game.audio?.play(sound, { gain: .46, minGap: 650 });
      }
    },
    toBind(seg, worldPoint) {
      return frames[seg].worldToLocal(worldPoint.clone()).applyMatrix4(bindFrame[seg]);
    },
    meleeSurface(seg, worldPoint, normal) {
      return ragdoll.melee.surface(seg, worldPoint, normal);
    },
    anchor: bodies.pelvis,
    get standing() { return phase === 'stand'; },
    get phase() { return phase; },
    get support() { return balance.status(); },

    // Update the ground supports and powered joints before every solver step.
    drive() {
      const h = world.timestep;
      phaseT += h;
      ragdoll.melee.spring(h);
      if (ragdoll._grab) driveGrab(ragdoll._grab, h);
      const pv = bodies.pelvis.linvel();
      if (phase === 'fall' && phaseT > DOWN_S && !ragdoll._grab && !crippled()
          && Math.hypot(pv.x, pv.y, pv.z) < 0.6 && balance.hasGroundContact()) setPhase('rise');
      motion.step(h, phase, ragdoll._grab && !detachedRoot(ragdoll._grab.seg) ? ragdoll._grab.seg : null, detachedRoot);
      if (phase !== 'fall') {
        const ready = balance.drive(phase, phaseT, h, !ragdoll._grab && motion.quietTime > 5);
        if (phase === 'rise' && ready) setPhase('stand');
        else if (phase === 'stand' && balance.lostSupport()) setPhase('fall');
      }
      const live = phase === 'fall' ? FALL_TONE : 1;

      for (const key in joints) {
        const r = rest[key], detached = detachedRoot(key);
        const lv = detached ? FALL_TONE : live;
        const target = phase !== 'fall' && !detached ? balance.targets[key] : null;
        if (r.hinge) {
          const w = 2 * Math.PI * MUSCLE_HZ * 1.4 * Math.sqrt(lv);
          let angle = r.angle;
          if (!detached && motion.elbow[key]) angle = THREE.MathUtils.clamp(angle + r.flexSign * motion.elbow[key], ...r.limits);
          if (target) {
            const delta = 2 * Math.atan2(target.x, target.w) - r.angle;
            angle = THREE.MathUtils.clamp(r.angle + Math.atan2(Math.sin(delta), Math.cos(delta)), ...r.limits);
          }
          joints[key].configureMotorPosition(angle, w * w, 2 * w);
          continue;
        }
        // ball muscle: equal and opposite torque impulse toward the stance relative rotation
        const P = bodies[parentOf(key)], C = bodies[key], pr = P.rotation();
        _t.set(pr.x, pr.y, pr.z, pr.w).multiply(target ?? r.rel);
        if (!detached && motion.offsets[key]) _t.multiply(motion.offsets[key]);
        rotErr(_t, C.rotation(), _e);
        const cone = THREE.MathUtils.degToRad(CONES[key.replace(/[LR]$/, '')]);
        const w = 2 * Math.PI * MUSCLE_HZ * Math.sqrt(_e.length() > cone ? 1 : lv);
        const wc = C.angvel(), wp = P.angvel();
        _w.set(wc.x - wp.x, wc.y - wp.y, wc.z - wp.z);
        _e.multiplyScalar(w * w).addScaledVector(_w, -2 * w).multiplyScalar(h);
        if (referenceDaemon) {
          const Ic = inertia(key), Ip = inertia(parentOf(key));
          _e.multiplyScalar(Ic * Ip / (Ic + Ip));
        } else {
          // Torque about a slim limb's shaft acts on much less inertia than a
          // transverse swing. Solve for the impulse on both moving parents.
          inverseInertia(C, childInertia);
          inverseInertia(P, parentInertia);
          for (let i = 0; i < 9; i++) childInertia.elements[i] += parentInertia.elements[i];
          _e.applyMatrix3(childInertia.invert());
        }
        C.applyTorqueImpulse(_e, true);
        P.applyTorqueImpulse(_e.negate(), true);
      }
    },

    update() {
      for (const s of segs.values()) {
        const b = bodies[s.key];
        const t = b.translation(), r = b.rotation();
        frames[s.key].matrix.compose(_v.set(t.x, t.y, t.z), _q.set(r.x, r.y, r.z, r.w), _v2.set(1, 1, 1));
      }
      root.updateMatrixWorld(true);
      updateFace(motion.face);
      for (const { bone, seg, local, facePose } of drivenBones) {
        bone.matrixWorld.copy(frames[seg].matrixWorld);
        if (facePose) bone.matrixWorld.multiply(facePose);
        bone.matrixWorld.multiply(local);
      }
    },

    // closest segment within `radius` of p's skin; point snapped to the capsule surface
    pickPoint(p, radius = 0) {
      let best = null;
      for (const s of segs.values()) {
        const m = frames[s.key].matrixWorld;
        const [lo,hi] = contactCuts.interval(s.key);
        line.set(_v.set(0, 0, lo).applyMatrix4(m), _v2.set(0, 0, hi).applyMatrix4(m));
        const on = line.closestPointToPoint(p, true, new THREE.Vector3());
        const gap = on.distanceTo(p) - s.r;
        if (gap < radius && (!best || gap < best.gap)) best = { seg: s.key, on, gap, r: s.r };
      }
      if (!best) return null;
      const out = p.clone().sub(best.on);
      if (out.lengthSq() < 1e-10) out.set(0, 0, 1);
      return { seg: best.seg, point: best.on.addScaledVector(out.normalize(), best.r) };
    },
    segNormal(seg, point) {
      const s = segs.get(seg), m = frames[seg].matrixWorld;
      const [lo,hi] = contactCuts.interval(seg);
      line.set(_v.set(0, 0, lo).applyMatrix4(m), _v2.set(0, 0, hi).applyMatrix4(m));
      return point.clone().sub(line.closestPointToPoint(point, true, new THREE.Vector3())).normalize();
    },
    bodyCenter(seg = 'pelvis') {
      const t = bodies[seg].worldCom();
      return new THREE.Vector3(t.x, t.y, t.z);
    },
    // impulse J (N·s) at a world point. Standing, the body is braced (hit-body.js
    // reaction/limbSpeed); a blow worth KNOCK_DV for the whole body drops it.
    hit(seg, J, point) {
      const b = bodies[seg];
      if (!b) return;
      const j = _v.set(J.x, J.y, J.z), loose = !!detachedRoot(seg);
      const demand = loose ? 0 : j.length() / balance.attachedMass();
      if (demand > .13) ragdoll.react(seg, 'impact', Math.min(1, demand), point);
      if (!loose && phase !== 'fall' && demand > KNOCK_DV) setPhase('fall');
      const braced = !loose && phase !== 'fall'; // severed pieces take the full blow
      if (braced) {
        // Small loads are resisted by the planted body. A large external shove
        // can still force a catch step or break the stance altogether.
        j.multiplyScalar(.26 + .74 * THREE.MathUtils.smoothstep(demand, .18, .74));
      }
      j.clampLength(0, b.mass() * (braced ? LIMB_SPEED : MAX_DV));
      if (point) b.applyImpulseAtPoint(j, point, true);
      else b.applyImpulse(j, true);
    },
    // v is a velocity change (m/s) for that segment
    applyImpulse(seg, v) {
      const m = bodies[seg]?.mass();
      if (m) ragdoll.hit(seg, { x: v.x * m, y: v.y * m, z: v.z * m });
    },

    // A spring at the picked point lets gravity, local mass and foot support
    // resist the hand. A sustained pull can overwhelm the planted stance.
    grab(seg, p) {
      const b = bodies[seg], t = b.translation(), r = b.rotation();
      const local = p.clone().sub(_v.set(t.x, t.y, t.z)).applyQuaternion(_q.set(r.x, r.y, r.z, r.w).invert());
      ragdoll.react(seg, 'grab', .75, p);
      ragdoll._grab = { seg, local, target: p.clone(), strainTime: 0 };
    },
    moveGrab(p) { ragdoll._grab?.target.copy(p); },
    release() { ragdoll._grab = null; },

    isSevered: (seg) => !!detachedRoot(seg),
    canSever: (seg) => Object.hasOwn(joints, seg),
    // Cut the joint above seg and split the remaining skin at that boundary.
    sever(seg) {
      if (!ragdoll.canSever(seg)) return false;
      ragdoll.react(seg, 'sever', 1);
      world.removeImpulseJoint(joints[seg], true);
      delete joints[seg];
      severed.add(seg);
      if (crippled()) setPhase('fall'); else balance.releaseDetached();
      sections.split(seg);
      return true;
    },
    // where gore mounts the stump cap: parent side of the cut, and the piece's end
    stumpMount(seg) {
      return { frame: frames[parentOf(seg)], local: jointAt[seg].clone(),
        pieceFrame: frames[seg], pieceLocal: new THREE.Vector3(0, 0, -segs.get(seg).len / 2) };
    },

    reset() {
      motion.reset();
      ragdoll.melee.reset();
      interior.clear();
      sections.reset();
      contactCuts.reset();
      ragdoll.release();
      balance.release();
      severed.clear();
      for (const s of segs.values()) {
        const b = bodies[s.key], { p, q } = stance[s.key];
        b.setTranslation(p, false);
        b.setRotation(q, false);
        b.setLinvel({ x: 0, y: 0, z: 0 }, false);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      for (const s of segs.values()) if (s.parent && !joints[s.key]) join(s.key);
      setPhase('stand');
      balance.reset();
      ragdoll.update();
    },
  };
  ragdoll.melee = createMeleeContact(game, ragdoll, bindFrame, contactDonors, segOfBone);
  ragdoll.reset();
  return ragdoll;
}
