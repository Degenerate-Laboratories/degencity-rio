import { MathUtils, Quaternion, Vector3 } from 'three';

// Measured stance, foot planting and support transfer follow the archive's
// studio/hit-body.js and LEDGER.md F37, using dynamic bodies in the flat room.
const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);
const STEP_TIME = 0.32;
const MAX_SWING_TIME = 1;
const TRANSFER_TIME = 0.24;
const CONTACT_TOLERANCE = 0.045; // metres above the floor for compliant planting
const MAX_PELVIS_TILT = MathUtils.degToRad(25);

// Analytic two-bone IK. The pole fixes which side of the hip–ankle line the
// knee bends toward. Stay inside the measured reach at full extension.
function solveKnee(hip, ankle, upper, lower) {
  const line = ankle.clone().sub(hip);
  const distance = MathUtils.clamp(line.length(), Math.abs(upper - lower) + 0.001, upper + lower - 0.001);
  line.normalize();
  if (!line.lengthSq()) line.copy(UP).negate();
  const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance);
  const pole = Math.abs(FORWARD.dot(line)) < 0.999 ? FORWARD : UP;
  const forward = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
  return hip.clone().addScaledVector(line, along).addScaledVector(forward, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)));
}

function rotationAlong(rest, direction) {
  const axis = new Vector3(0, 0, 1).applyQuaternion(rest);
  return new Quaternion().setFromUnitVectors(axis, direction.normalize()).multiply(rest);
}

export function createGroundedStance({ game, bodies, segs, stance, jointAt, detachedRoot, donorInertia = false }) {
  const { RAPIER, world } = game.physics;
  const floor = game.room.floorCollider;
  const floorBody = floor.parent();
  const floorY = floor.translation().y + floor.halfExtents().y;
  const pelvis = bodies.pelvis;
  const pelvisPose = stance.pelvis;
  const bodyPosition = (body) => new Vector3().copy(body.translation());
  const bodyRotation = (body) => new Quaternion().copy(body.rotation());
  const targets = {};
  const reach = segs.get('legL').len + segs.get('shinL').len;
  const height = pelvisPose.p.y - reach * 0.04;
  const recoveryCenter = new Vector3();
  const supportCenter = new Vector3();
  let stepCount = 0;
  let weightShift = 0, kneeDip = 0;
  let armSupportSeen = false;
  let feetSupportSeen = false;
  let footTransfer = 0;
  let supportedTime = 0;
  let recoveryStep = null;

  function lowestPoint(key, q = bodyRotation(bodies[key])) {
    const s = segs.get(key);
    const axis = new Vector3(0, 0, 1).applyQuaternion(q);
    return axis.multiplyScalar(axis.y > 0 ? -s.half : s.half).addScaledVector(UP, -s.r);
  }

  const legs = ['L', 'R'].map((side) => {
    const key = 'foot' + side;
    const soleOffset = lowestPoint(key, stance[key].q);
    const sole = stance[key].p.clone().add(soleOffset);
    sole.y = floorY;
    return {
      key, upper: 'leg' + side, lower: 'shin' + side, body: bodies[key],
      soleOffset, ankleOffset: new Vector3(0, 0, -segs.get(key).len / 2).applyQuaternion(stance[key].q),
      home: sole, goal: sole.clone(), plant: null, swing: null,
    };
  });
  const arms = ['foreL', 'foreR'].map((key) => ({ key, body: bodies[key], plant: null }));
  const supports = [...legs, ...arms];
  const stanceOffset = legs[0].home.clone().add(legs[1].home).multiplyScalar(0.5).negate().add(pelvisPose.p);
  const nativeKeys = Object.keys(bodies);
  const braceIntegral = {pelvis:new Vector3(), torso:new Vector3()};
  // A fixed foot and the floor share a rigid contact. Apply the reaction to
  // that assembly's static body. Accelerating the unloaded foot first injects
  // a large pre-solver velocity on rigs with very light ankles.
  const supportBody = limb => donorInertia && limb.plant.fixed ? floorBody : limb.body;
  // Stabilizing a small wrist or ankle using the full leg length as its
  // moment arm can inject more angular momentum than the solver can absorb.
  const inertias = new Map(Object.values(bodies).map(body => {
    const moments = body.principalInertia();
    return [body, Math.min(moments.x, moments.y, moments.z)];
  }));
  function supportInertia(body, factor, damping, dt) {
    const loaded = body.mass() * reach ** 2 * factor;
    // Keep a single damping impulse below half the body's angular momentum
    // even on its smallest principal axis. Larger assemblies can still brace
    // using their measured leg span and load.
    return donorInertia ? Math.min(loaded, inertias.get(body) / (2 * damping * dt)) : loaded;
  }

  function attachedMass() {
    let mass = 0;
    for (const key of nativeKeys) if (!detachedRoot(key)) mass += bodies[key].mass();
    return mass;
  }

  const soleAt = (limb) => bodyPosition(limb.body).add(lowestPoint(limb.key));

  function putOnFloor(point) {
    const edge = game.room.HALF - segs.get('footL').r;
    point.x = MathUtils.clamp(point.x, -edge, edge);
    point.z = MathUtils.clamp(point.z, -edge, edge);
    point.y = floorY;
    return point;
  }

  function plant(limb, fixed) {
    const at = soleAt(limb);
    const point = putOnFloor(at.clone());
    if (at.distanceTo(point) > CONTACT_TOLERANCE) return false;
    const inverse = bodyRotation(limb.body).invert();
    const local = at.sub(bodyPosition(limb.body)).applyQuaternion(inverse);
    const constraint = fixed
      ? RAPIER.JointData.fixed(point, bodyRotation(limb.body), local, new Quaternion())
      : RAPIER.JointData.spherical(point, local);
    limb.plant = { point, local, fixed, joint: world.createImpulseJoint(constraint, floorBody, limb.body, true) };
    limb.goal?.copy(point);
    return true;
  }

  function unplant(limb) {
    if (!limb.plant) return;
    world.removeImpulseJoint(limb.plant.joint, true);
    limb.plant = null;
  }

  function release() {
    for (const limb of supports) unplant(limb);
    for (const leg of legs) leg.swing = null;
    recoveryStep = null;
    for (const integral of Object.values(braceIntegral)) integral.set(0,0,0);
    supportedTime = 0;
  }

  function useLegIK(leg, position, rotation) {
    const hip = jointAt[leg.upper].clone().applyQuaternion(rotation).add(position);
    const currentFoot = bodyRotation(leg.body);
    const foot = leg.plant?.fixed ? currentFoot : stance[leg.key].q;
    const ankle = leg.plant
      ? new Vector3(0, 0, -segs.get(leg.key).len / 2).applyQuaternion(currentFoot).add(bodyPosition(leg.body))
      : leg.goal.clone().sub(leg.soleOffset).add(leg.ankleOffset);
    // Keep the anatomical forward pole through recovery even when the pelvis
    // is facing the ceiling or floor. Both sides use the same flexion branch.
    const knee = solveKnee(hip, ankle, segs.get(leg.upper).len, segs.get(leg.lower).len);
    const upper = rotationAlong(stance[leg.upper].q, knee.clone().sub(hip));
    const lower = rotationAlong(stance[leg.lower].q, ankle.sub(knee));
    targets[leg.upper] = rotation.clone().invert().multiply(upper);
    targets[leg.lower] = upper.invert().multiply(lower);
    targets[leg.key] = lower.invert().multiply(foot);
  }

  // Swing and reach are internal impulses. They can move a limb about the body
  // in midair but cannot create a net lift without a grounded constraint.
  function driveLimb(limb, receiver, goal, dt, speed) {
    const p = bodyPosition(limb.body);
    const request = goal.clone().sub(p).multiplyScalar(14).clampLength(0, speed);
    const impulse = request.sub(limb.body.linvel()).multiplyScalar(16 * limb.body.mass() * dt);
    limb.body.applyImpulse(impulse, true);
    receiver.applyImpulse(impulse.negate(), true);
  }

  function turnLimb(body, receiver, target, dt, strength) {
    const error = target.clone().multiply(bodyRotation(body).invert());
    const sign = error.w < 0 ? -1 : 1;
    const torque = new Vector3(error.x, error.y, error.z).multiplyScalar(strength * sign)
      .addScaledVector(body.angvel(), -Math.sqrt(strength))
      .multiplyScalar(supportInertia(body, .25, Math.sqrt(strength), dt) * dt);
    body.applyTorqueImpulse(torque, true);
    receiver.applyTorqueImpulse(torque.negate(), true);
  }

  function flattenFoot(leg, dt) {
    // A toe planted after a fall must lower its heel against the supported
    // body load. A motor sized for the unloaded foot stalls on this task.
    const foot = leg.body;
    const shin = bodies[leg.lower];
    const desired = stance[leg.key].q.clone().multiply(bodyRotation(foot).invert());
    const axis = new Vector3(desired.x, desired.y, desired.z);
    const sine = axis.length();
    if (sine < 1e-6) return;
    axis.multiplyScalar((desired.w < 0 ? -1 : 1) / sine);
    const angle = 2 * Math.atan2(sine, Math.abs(desired.w));
    const load = attachedMass() / Math.max(1, legs.filter(item => item.plant).length);
    const lever = segs.get(leg.key).len;
    const stiffness = load * -world.gravity.y * lever;
    const moment = inertias.get(foot) + foot.mass() * leg.plant.local.lengthSq();
    const damping = 2 * Math.sqrt(stiffness * moment);
    const impulse = axis.multiplyScalar(stiffness * angle).addScaledVector(foot.angvel(), -damping)
      .multiplyScalar(dt / (1 + dt * (damping + dt * stiffness) / moment));
    foot.applyTorqueImpulse(impulse, true);
    shin.applyTorqueImpulse(impulse.negate(), true);
  }

  function braceRotation(key, strength, active, dt) {
    const body = bodies[key];
    const error = stance[key].q.clone().multiply(bodyRotation(body).invert());
    const sign = error.w < 0 ? -1 : 1;
    const torque = new Vector3(error.x, error.y, error.z).multiplyScalar(sign);
    if (donorInertia) {
      // Counter the sustained gravitational moment of an offset head, torso
      // or planted leg. Flush the accumulated load when support releases.
      braceIntegral[key].addScaledVector(torque, dt).clampLength(0, .36);
      torque.add(braceIntegral[key]);
    }
    torque.multiplyScalar(strength)
      .addScaledVector(body.angvel(), -Math.sqrt(strength) * 1.4)
      .multiplyScalar(supportInertia(body, .24, Math.sqrt(strength) * 1.4, dt) * dt);
    body.applyTorqueImpulse(torque, true);
    torque.multiplyScalar(-1 / active.length);
    for (const limb of active) supportBody(limb).applyTorqueImpulse(torque, true);
  }

  function catchStep(position, velocity, time, dt) {
    let swing = legs.find((leg) => leg.swing);
    if (!swing && time > 0.55 && legs.every((leg) => leg.plant)) {
      const center = legs[0].goal.clone().add(legs[1].goal).multiplyScalar(0.5);
      const displacement = position.clone().addScaledVector(velocity, 0.26).sub(center).sub(stanceOffset);
      displacement.y = 0;
      if (displacement.length() > reach * 0.16) {
        swing = legs.reduce((a, b) => a.goal.dot(displacement) > b.goal.dot(displacement) ? a : b);
        const end = putOnFloor(swing.goal.clone().add(displacement.multiplyScalar(1.6).clampLength(0, reach * 0.47)));
        if (end.distanceTo(swing.goal) < 0.035) return;
        swing.swing = { from: swing.goal.clone(), end, time: 0 };
        unplant(swing);
      }
    }
    if (!swing) return;
    swing.swing.time += dt;
    const t = Math.min(1, swing.swing.time / STEP_TIME);
    swing.goal.lerpVectors(swing.swing.from, swing.swing.end, t * t * (3 - 2 * t));
    swing.goal.y += Math.sin(t * Math.PI) * reach * 0.105;
    if (t === 1 && plant(swing, true)) {
      if (swing.swing.from.distanceTo(swing.plant.point) > reach * 0.035) stepCount++;
      swing.swing = null;
    }
  }

  function findRecoverySupports(time, dt) {
    if (legs.some((leg) => leg.plant)) footTransfer += dt;
    for (const arm of arms) {
      if (detachedRoot(arm.key) || footTransfer > TRANSFER_TIME) {
        unplant(arm);
        continue;
      }
      if (arm.plant || plant(arm, false)) {
        armSupportSeen = true;
      } else {
        const upper = segs.get(arm.key).parent;
        const shoulder = jointAt[upper].clone().applyQuaternion(bodyRotation(bodies.torso)).add(bodyPosition(bodies.torso));
        const goal = putOnFloor(shoulder.addScaledVector(FORWARD, reach * 0.16));
        goal.y = floorY + segs.get(arm.key).r;
        driveLimb(arm, bodies.torso, goal, dt, reach * 1.9);
      }
    }
    // The first ground contact after a fall can be the tip or outside of the
    // foot. Once weight can transfer, take a short corrective step onto the
    // measured standing footprint instead of holding that awkward contact.
    if (!recoveryStep && feetSupportSeen && legs.every(leg => leg.plant) && bodyPosition(pelvis).y > height * .8) {
      const tilt = leg => bodyRotation(leg.body).angleTo(stance[leg.key].q);
      const leg = legs.filter(leg => !leg.plant.fixed).sort((a,b) => tilt(b) - tilt(a))[0];
      if (leg && tilt(leg) > .34) {
        const other = legs.find(other => other !== leg);
        const goal = putOnFloor(leg.home.clone().sub(other.home).add(other.plant.point));
        recoveryStep = {leg, start:soleAt(leg), goal, elapsed:0, lowering:0};
        unplant(leg);
      }
    }
    for (const leg of legs) {
      if (leg === recoveryStep?.leg) {
        const step = recoveryStep;
        step.elapsed += dt;
        const t = Math.min(1, step.elapsed / STEP_TIME);
        const angularError = bodyRotation(leg.body).angleTo(stance[leg.key].q);
        // Turn the foot while it clears the floor. A foot landing on its
        // outside edge can otherwise stay there under contact friction.
        if (t === 1 && (angularError < .34 || step.lowering > 0)) {
          step.lowering = Math.min(1, step.lowering + dt / (STEP_TIME * .5));
        }
        leg.goal.lerpVectors(step.start, step.goal, t * t * (3 - 2 * t));
        leg.goal.y += reach * .11 * Math.sin(Math.PI * .5 * t) * (1 - step.lowering);
        if (step.lowering === 1 && angularError < .34 && plant(leg, true)) {
          recoveryStep = null;
        }
        continue;
      }
      if (leg.plant) {
        if (!leg.plant.fixed && bodyRotation(leg.body).angleTo(stance[leg.key].q) < 0.34) {
          unplant(leg);
          plant(leg, true);
        }
        continue;
      }
      leg.goal.copy(leg.home).sub(pelvisPose.p).add(recoveryCenter);
      putOnFloor(leg.goal);
      const groundedDuringTransfer = donorInertia && armSupportSeen && !feetSupportSeen;
      const footAtTarget = time > TRANSFER_TIME && soleAt(leg).distanceTo(leg.goal) < reach * .28;
      if ((groundedDuringTransfer || footAtTarget) && plant(leg, false)
          && legs.filter((other) => other.plant).length === 1) {
        recoveryCenter.copy(leg.plant.point).sub(leg.home).add(pelvisPose.p);
      }
    }
    feetSupportSeen ||= legs.every((leg) => leg.plant);
  }
  function tiltFromStance(key) {
    const rotation = bodyRotation(bodies[key]).multiply(stance[key].q.clone().invert());
    return Math.acos(MathUtils.clamp(new Vector3(0, 1, 0).applyQuaternion(rotation).y, -1, 1));
  }

  function pushAgainstGround(position, velocity, active, rising, dt) {
    if (!active.length) return;
    const feet = active.filter((limb) => limb.goal);
    const base = feet.length ? feet : active;
    supportCenter.set(0, 0, 0);
    for (const limb of base) supportCenter.add(limb.plant.point);
    supportCenter.divideScalar(base.length);
    if (rising && feet.length === 0) {
      supportCenter.x = recoveryCenter.x;
      supportCenter.z = recoveryCenter.z;
    } else {
      const swing = legs.find((leg) => leg.swing);
      if (swing) supportCenter.lerp(swing.goal, Math.min(.5, swing.swing.time / STEP_TIME));
      if (recoveryStep) supportCenter.lerp(recoveryStep.goal, Math.min(.5, recoveryStep.elapsed / STEP_TIME));
      supportCenter.x += stanceOffset.x;
      supportCenter.z += stanceOffset.z;
    }
    supportCenter.x += weightShift;
    const targetHeight = (rising && feet.length === 0 ? height * .64 : height)
      - kneeDip - (recoveryStep ? reach * .08 : 0);
    const gravity = -world.gravity.y;
    const mass = attachedMass();
    const normal = MathUtils.clamp(gravity + (targetHeight - position.y) * 43 - velocity.y * 12, 0, gravity * 2.6);
    // Resolve a supported balance error within one catch step. Longer, splayed
    // legs otherwise keep catching themselves during an ordinary quiet stance.
    const rate = 3 / STEP_TIME;
    const impulse = new Vector3(supportCenter.x - position.x, 0, supportCenter.z - position.z)
      .multiplyScalar(donorInertia ? rate * rate : 35)
      .addScaledVector(new Vector3(velocity.x, 0, velocity.z), donorInertia ? -2 * rate : -12)
      .clampLength(0, normal * 0.8);
    impulse.y = normal;
    impulse.multiplyScalar(mass * dt);
    pelvis.applyImpulse(impulse, true);
    impulse.multiplyScalar(-1 / active.length);

    for (const limb of active) supportBody(limb).applyImpulseAtPoint(impulse, limb.plant.point, true);
    braceRotation('pelvis', 920, active, dt);
    braceRotation('torso', 510, active, dt);
  }

  return {
    targets, attachedMass, release,
    releaseDetached() { for (const limb of supports) if (detachedRoot(limb.key)) unplant(limb); },
    hasGroundContact() {
      return nativeKeys.some(key => !detachedRoot(key)
        && lowestPoint(key).y + bodies[key].translation().y < floorY + CONTACT_TOLERANCE);
    },
    lostSupport() {
      return !legs.some((leg) => leg.plant) || legs.some((leg) => leg.swing?.time > MAX_SWING_TIME);
    },
    reset() {
      stepCount = weightShift = kneeDip = 0;
      armSupportSeen = false;
      feetSupportSeen = false;
      for (const leg of legs) {
        leg.goal.copy(leg.home);
        plant(leg, true);
      }
    },
    beginRecovery() {
      supportedTime = 0;
      footTransfer = 0;
      armSupportSeen = false;
      feetSupportSeen = false;
      recoveryCenter.copy(bodyPosition(pelvis));
      putOnFloor(recoveryCenter);
    },
    drive(phase, time, dt, calm) {
      const position = bodyPosition(pelvis), rotation = bodyRotation(pelvis), velocity = pelvis.linvel();
      const rising = phase === 'rise';
      // Rock from heel to heel, bending both knees at the transfer. Shift the
      // supported load itself so the pelvis, IK legs and skin move together.
      const quiet = !rising && calm && legs.every(leg => leg.plant) ? MathUtils.smoothstep(time, 5, 6.5) : 0;
      const pulse = Math.sin(time * 1.5);
      weightShift = MathUtils.damp(weightShift, quiet * reach * .075 * pulse, 5, dt);
      kneeDip = MathUtils.damp(kneeDip, quiet * reach * .043 * (1 - pulse * pulse), 5, dt);
      if (rising) findRecoverySupports(time, dt);
      else catchStep(position, velocity, time, dt);
      for (const leg of legs) {
        useLegIK(leg, position, rotation);
        if (!leg.plant) {
          driveLimb(leg, pelvis, leg.goal.clone().sub(leg.soleOffset), dt, reach * 2.6);
        }
        if (!leg.plant?.fixed) {
          if (donorInertia && leg.plant) flattenFoot(leg, dt);
          else turnLimb(leg.body, pelvis, stance[leg.key].q, dt, 96);
        }
      }
      const active = supports.filter((limb) => limb.plant);
      pushAgainstGround(position, velocity, active, rising, dt);
      const stable = rising && feetSupportSeen && active.length === 2 && legs.every((leg) => leg.plant)
        && position.y > height * 0.85 && tiltFromStance('pelvis') < MAX_PELVIS_TILT
        && tiltFromStance('torso') < 0.30
        && Math.hypot(velocity.x, velocity.y, velocity.z) < 0.45;
      supportedTime = stable ? supportedTime + dt : 0;
      return supportedTime > 0.18;
    },
    status() {
      const feet = legs.filter((leg) => leg.plant);
      return {
        feet: feet.length, fixedFeet: feet.filter((leg) => leg.plant.fixed).length,
        arms: arms.filter((arm) => arm.plant).length, steps: stepCount,
        swingHeight: Math.max(0, ...legs.filter((leg) => leg.swing).map((leg) => soleAt(leg).y - floorY)),
        footSlip: Math.max(0, ...feet.map((leg) => leg.plant.local.clone().applyQuaternion(bodyRotation(leg.body))
          .add(bodyPosition(leg.body)).distanceTo(leg.plant.point))),
        armSupportSeen, feetSupportSeen,
      };
    },
  };
}
