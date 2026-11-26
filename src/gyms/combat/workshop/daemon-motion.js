// Reaction timing and the return-to-calm gesture follow the ideas in
// ../wumpus-torture-simulator/src/game.js and src/wumpus.js (MIT © 2026
// winchxyz). The poses, facial controls and joint targets use the daemon rig.
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

const clamp = MathUtils.clamp;
const profiles = {
  bruise: { beat: 'flinch', duration: .72, priority: 1 },
  cut: { beat: 'guard', duration: 1.8, priority: 2 },
  grab: { beat: 'struggle', duration: .65, priority: 2 },
  acid: { beat: 'shake', duration: 2.1, priority: 3 },
  shock: { beat: 'jolt', duration: 1.35, priority: 3 },
  blast: { beat: 'dazed', duration: 2.3, priority: 4 },
  sever: { beat: 'recoil', duration: 2.45, priority: 5 },
  tickle: { beat: 'squirm', duration: 1, priority: 2 },
};
const byKind = { burn: 'acid', fire: 'acid', melt: 'acid', electric: 'shock',
  zap: 'shock', taser: 'shock', explosion: 'blast', blunt: 'bruise', impact: 'bruise' };

export function createDaemonMotion(stance) {
  // Author in donor-facing axes (+Z forward, +X left). Convert each angular
  // offset to its segment's rest axes before handing it to the joint motor.
  const keys = ['head', 'torso', 'armL', 'armR'];
  const inverse = Object.fromEntries(keys.map(key => [key, stance[key].q.clone().invert()]));
  const offsets = Object.fromEntries(keys.map(key => [key, new Quaternion()]));
  const elbow = { foreL: 0, foreR: 0 };
  const face = { blink: 0, jaw: 0, brow: 0 };
  const euler = new Euler(), rotation = new Quaternion();
  let t = 0, since = 0, hit = null, sequence = 0, lastHit = -Infinity;
  let status = 'idle', nextBlink = 2.2, blinkStart = -1, blinkCount = 0;

  function pose(key, pitch, yaw, roll) {
    rotation.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ'));
    offsets[key].copy(inverse[key]).multiply(rotation).multiply(stance[key].q);
  }
  function react(seg, kind, strength, localX) {
    const profile = profiles[byKind[kind] ?? kind] ?? profiles.cut;
    lastHit = t;
    if (hit && since < hit.profile.duration && profile.priority < hit.profile.priority) return;
    const sign = seg.endsWith('L') ? 1 : seg.endsWith('R') ? -1 : Math.sign(localX) || (sequence % 2 ? 1 : -1);
    const force = clamp(strength || .4, .24, 1.35);
    if (hit?.profile === profile && since < .3) {
      hit.force = Math.max(force, hit.force);
      return;
    }
    hit = { profile, sign, force, seg };
    since = 0;
    sequence++;
    return true;
  }

  function step(h, phase, grabbed, lost) {
    const headLost = lost('head');
    t += h;
    since += h;
    if (hit && since >= hit.profile.duration) hit = null;
    if (grabbed && !hit) react(grabbed, 'grab', .7, 0);
    if (t >= nextBlink) {
      blinkStart = t;
      nextBlink = t + 2.6 + .8 * Math.sin(++blinkCount * 2.4);
    }
    const blink = clamp((t - blinkStart) / .18, 0, 1);
    const breath = Math.sin(t * 1.85), watch = Math.sin(t * .85);
    let headPitch = -.06 + .065 * breath, headYaw = .34 * watch + .095 * Math.sin(t * 2.0);
    let headRoll = .06 * Math.sin(t * 1.14), tuck = .035 * breath, lean = .015 * watch;
    let recoil = 0, guard = 0, shiver = 0, wobble = 0, twist = 0;
    const side = hit?.sign ?? 1;
    status = hit?.profile.beat ?? 'idle';
    face.blink = Math.sin(blink * Math.PI) ** 2;
    face.jaw = .035 + .025 * breath;
    face.brow = -.16 + .12 * watch;
    if (hit) {
      // A fast attack, then a longer held response. The clock continues across
      // gentle touches while a stronger response is playing.
      const end = 1 - MathUtils.smoothstep(since, hit.profile.duration * .52, hit.profile.duration);
      const tone = end * hit.force * MathUtils.smoothstep(since, 0, .09);
      recoil = tone * Math.exp(-since * 3.4);
      guard = tone * (status === 'flinch' ? .45 : 1);
      if (status === 'shake' || status === 'struggle' || status === 'squirm') shiver = tone * Math.sin(since * 14);
      if (status === 'jolt') shiver = tone * Math.sin(since * 31);
      if (status === 'dazed') wobble = tone * Math.sin(since * 6);
      twist = guard * side;
      headPitch += -.34 * recoil + .16 * guard + .13 * wobble;
      headYaw = headYaw * (1 - Math.min(1, guard)) - side * recoil * .52 + .44 * shiver + .28 * wobble;
      headRoll += side * .24 * guard + .13 * shiver;
      tuck += .10 * guard - .16 * recoil;
      lean += side * .06 * guard;
      face.jaw += .31 * recoil + .11 * guard + .10 * Math.abs(shiver);
      face.brow += 1.7 * recoil - .85 * guard;
      face.blink = Math.max(face.blink, Math.min(.8, .84 * recoil));
    }
    // When things quiet down, lift a hand, look at it and let it drop. Alternate
    // hands on successive cycles. Give fresh contacts immediate control.
    const calm = t - lastHit;
    const clock = Number.isFinite(calm) ? calm + 3 : t + 1;
    const cycle = clock % 9;
    let gestureSide = Math.floor(clock / 9) % 2 ? -1 : 1;
    if (lost(gestureSide === 1 ? 'foreL' : 'foreR')) gestureSide *= -1;
    const gesture = !hit && calm > 2 && phase === 'stand' && !lost(gestureSide === 1 ? 'foreL' : 'foreR')
      ? MathUtils.smoothstep(cycle, 5, 5.7) * (1 - MathUtils.smoothstep(cycle, 6.8, 8)) : 0;
    if (gesture) {
      status = 'inspect';
      headPitch += gesture * .23;
      headYaw += gesture * .33 * gestureSide;
    }
    pose('head', headPitch, headYaw, headRoll);
    pose('torso', tuck, -.12 * twist, lean);
    for (const [suffix, sign] of [['L', 1], ['R', -1]]) {
      const moving = gestureSide === sign ? gesture : 0;
      // The opposite arm comes up to guard while the struck arm draws back.
      const holdingContact = hit && /^(arm|fore)/.test(hit.seg) && side === sign;
      const guardArm = side === sign ? .19 : .78;
      const swing = Math.sin(t * 1.55 + sign);
      pose('arm' + suffix, -.055 - .075 * swing - moving * .48 - guardArm * guard * .56,
        .07 * swing, sign * (.07 + .04 * breath + .24 * recoil + .12 * guard + .12 * shiver));
      elbow['fore' + suffix] = .035 + .035 * (1 + swing) + moving * 1.1 +
        guardArm * guard * 1.12 + .10 * shiver * sign;
      if (holdingContact) {
        // Brace the contacted limb against the tool. The free arm and head
        // carry the reaction, so continued strokes can still reach the wound.
        offsets['arm' + suffix].identity();
        elbow['fore' + suffix] = 0;
      }
    }
    if (headLost) {
      face.blink = .65;
      face.jaw = .13;
      face.brow = 0;
    }
    // Ground-contact search owns both forearms while rising. During a fall
    // leave the joint chain to the existing ragdoll and recovery controller.
    if (phase !== 'stand' || headLost) {
      for (const key of keys) offsets[key].identity();
      elbow.foreL = elbow.foreR = 0;
    }
  }
  return { step, react, offsets, elbow, face,
    get state() { return status; },
    get quietTime() { return t - lastHit; },
    reset() {
      t = since = sequence = blinkCount = 0;
      hit = null; status = 'idle'; lastHit = -Infinity; nextBlink = 2.2; blinkStart = -1;
      face.jaw = face.brow = face.blink = 0;
    },
  };
}

// Face control bones have independent world matrices in this rig. Rotate all
// descendants of the jaw about its measured pivot, and each lid about the eye.
export function createDaemonFace(entries, bindFrame, landmarks, roles) {
  const headInv = bindFrame.clone().invert();
  const pivot = name => landmarks.get(name).clone().applyMatrix4(headInv);
  const axis = new Vector3(1, 0, 0).transformDirection(headInv);
  const vertical = new Vector3(0, 1, 0).transformDirection(headInv);
  const leftEye = roles?.leftEye ?? 'lEye';
  const rightEye = roles?.rightEye ?? 'rEye';
  const jawName = roles?.jaw ?? 'lowerJaw';
  // These cast skins have no separate eyes or jaw controls.
  if (![leftEye, rightEye, jawName].every(name => landmarks.has(name))) return () => {};
  const eyeSpan = landmarks.get(leftEye).distanceTo(landmarks.get(rightEye));
  const brow = new Matrix4();
  const controls = [];
  function rotationAt(origin, field, amplitude) {
    const transform = new Matrix4();
    const to = new Matrix4().makeTranslation(origin.x, origin.y, origin.z);
    const from = new Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z);
    controls.push({ transform, to, from, field, amplitude });
    return transform;
  }
  const jaw = rotationAt(pivot(jawName), 'jaw', 1);
  const lids = {};
  for (const side of ['l','r']) {
    const center = pivot(side === 'l' ? leftEye : rightEye);
    lids[side + 'Upper'] = rotationAt(center, 'blink', .36);
    lids[side + 'Lower'] = rotationAt(center, 'blink', -.12);
  }
  for (const entry of entries) {
    const { bone, seg } = entry;
    if (seg !== 'head') continue;
    const lid = /^([lr])Eyelid(Upper|Lower)/.exec(bone.name);
    if (lid) entry.facePose = lids[lid[1] + lid[2]];
    else if (bone.name.includes('Brow')) entry.facePose = brow;
    else for (let parent = bone; parent; parent = parent.parent) {
      if (parent.name === jawName || parent.userData.name === jawName) { entry.facePose = jaw; break; }
    }
  }
  return function updateFace(face) {
    for (const c of controls) {
      c.transform.makeRotationAxis(axis, face[c.field] * c.amplitude).premultiply(c.to).multiply(c.from);
    }
    const offset = eyeSpan * .12 * face.brow;
    brow.makeTranslation(vertical.x * offset, vertical.y * offset, vertical.z * offset);
  };
}
