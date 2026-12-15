// One race car: a Rapier rigid body on four suspension rays. The tyre curve, driveline, nitro, drift stabiliser
// and player arcade layer are ported from the Claude-for-speed reference (src/vehicle/Vehicle.js at ec093f2),
// applied here as forces at each wheel so the car also rams, jumps, lands and rolls like a body.
import RAPIER, { type Collider, type RigidBody, type World } from "@dimforge/rapier3d-compat";
import type { CarSpec } from "./cars";
import { BODY, CAR, GROUND, PROP, WALL, add, addScaled, clamp, cross, dot, groups, len, lerp, rotate, scale, sub, unit, yawQuat, type Pose, type V3 } from "./math";

export interface CarInput { throttle: number; brake: number; steer: number; handbrake: number; nos: number }

/** Knobs the gym panel exposes. Cars fall harder than the rest of the street. */
export const carTuning = {
  gravity: 2.2,
  /** Share of the height between the road and the centre of mass at which tyre forces act. 1 removes body roll. */
  rollFix: 0.55,
  /** A flat keeps this share of its grip and drags with this share of its load. */
  flatGrip: 0.45,
  flatDrag: 1.5,
  /** Seconds until a flat is driveable again. 0 leaves it flat until the car is reset. */
  flatSeconds: 25,
};

const gears = [3.9, 2.28, 1.68, 1.29, 1.02, 0.84];
const finalDrive = 3.55, reverseMax = 8;
const travel = 0.3, sag = 0.1, restHeight = 0.5;

export interface Wheel {
  /** Suspension anchor in the body frame. */
  local: V3; front: boolean; side: -1 | 1;
  flat: boolean; flatFor: number; contact: boolean;
  /** Metres the spring is compressed, effective load in newtons, roll angle and 0–1 slide for marks and smoke. */
  compression: number; load: number; spin: number; skid: number;
  point: V3; normal: V3;
}

export class Car {
  readonly body: RigidBody;
  readonly collider: Collider;
  readonly wheels: Wheel[];
  input: CarInput = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nos: 0 };
  /** The player's arcade layer. Rivals race on the raw model. */
  assist = false;
  /** Held on the grid: brakes on, engine free to rev. */
  frozen = false;

  pos: V3 = { x: 0, y: 0, z: 0 };
  forward: V3 = { x: 0, y: 0, z: -1 };
  right: V3 = { x: 1, y: 0, z: 0 };
  up: V3 = { x: 0, y: 1, z: 0 };
  vel: V3 = { x: 0, y: 0, z: 0 };
  speed = 0; vLong = 0; vLat = 0; yawRate = 0; beta = 0;
  rpm = 900; gear = 1; nos = 1; nosActive = false; backfire = 0;
  steer = 0; wheelSpin = 0; drift = 0; brakeLight = 0; grounded = 0; trauma = 0; tipped = 0;
  /** True on the half of each rev-limiter bounce where the fuel is cut (the audio stutters with it). */
  limiterCut = false;
  private steerSmoothed = 0;
  private shiftT = 0;
  /** One cruise upshift per climb: set when taken, cleared by any downshift (see driveline). */
  private cruised = false;
  /** Seconds spent flat out without gaining speed (drag has won), and the last tick's forward speed. */
  private plateau = 0;
  private lastVLong = 0;
  private coastT = 0;
  private limT = 0;
  private readonly yawInertia: number;

  private readonly world: World;
  readonly spec: CarSpec;
  /** The car-shop look (wheels, parts, lamp, paint) the detailed view should wear, when it was chosen there. */
  look?: import("../gyms/driving/procedural-car").CarLook;

  constructor(world: World, spec: CarSpec, pose: Pose) {
    this.world = world; this.spec = spec;
    const s = spec, m = s.mass;
    this.yawInertia = m * s.inertiaK;
    // The collider carries no mass. The body gets the spec mass with a low centre, so the car resists rolling over.
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setAdditionalMassProperties(m, { x: 0, y: -0.06, z: 0 }, { x: m * 1.9, y: this.yawInertia, z: m * 0.9 }, { x: 0, y: 0, z: 0, w: 1 })
      .setGravityScale(carTuning.gravity).setCanSleep(false).setCcdEnabled(true).setAngularDamping(0.25));
    this.collider = world.createCollider(RAPIER.ColliderDesc.cuboid(s.width / 2, 0.32, s.length / 2 - 0.05).setTranslation(0, 0.12, 0)
      .setDensity(0).setFriction(0.25).setRestitution(0.02)
      .setCollisionGroups(groups(CAR, GROUND | WALL | CAR | PROP | BODY))
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(m * 30), this.body);
    // A bumper wall at bumper height, so low-slung traffic like bikes is hit at its middle, not vaulted.
    // Kept low and short so it cannot act as a ramp that launches vehicles vertically on contact.
    world.createCollider(RAPIER.ColliderDesc.cuboid(s.width / 2 - 0.1, 0.22, s.length / 2 - 0.15).setTranslation(0, 0.28, 0)
      .setDensity(0).setFriction(0.1).setRestitution(0)
      .setCollisionGroups(groups(CAR, GROUND | WALL | CAR | PROP | BODY)), this.body);
    const a = s.wheelbase * (1 - s.weightFrontBias), b = s.wheelbase - a, y = travel - sag + s.wheelR - restHeight;
    const wheel = (side: -1 | 1, z: number, front: boolean): Wheel => ({
      local: { x: side * s.wheelTrack / 2, y, z }, front, side, flat: false, flatFor: 0, contact: false, compression: sag, load: m * 9.81 / 4, spin: 0, skid: 0,
      point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 },
    });
    this.wheels = [wheel(-1, -a, true), wheel(1, -a, true), wheel(-1, b, false), wheel(1, b, false)];
    this.reset(pose);
  }

  // The spring carries the car at the chosen gravity with the same sag, so the gravity knob can move while driving.
  private get spring() { return this.spec.mass * 9.81 * carTuning.gravity / (4 * sag); }
  private get damper() { return 2 * 0.75 * Math.sqrt(this.spring * this.spec.mass / 4); }
  get kmh() { return this.speed * 3.6; }
  get flats() { return this.wheels.reduce((n, w) => n + Number(w.flat), 0); }
  get yaw() { return Math.atan2(this.forward.x, -this.forward.z); }

  /** Put the car on its wheels at a pose, stopped. `full` also restores tyres and nitro for a new run. */
  reset(pose: Pose, full = true) {
    this.body.setTranslation({ x: pose.x, y: pose.y + restHeight, z: pose.z }, true);
    this.body.setRotation(yawQuat(pose.yaw), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.gear = 1; this.rpm = 900; this.steerSmoothed = 0; this.trauma = 0; this.tipped = 0; this.shiftT = 0; this.cruised = false; this.plateau = 0; this.coastT = 0; this.limT = 0;
    if (full) { this.nos = 1; for (const w of this.wheels) w.flat = false; }
    for (const w of this.wheels) { w.compression = sag; w.skid = 0; }
    this.read();
  }

  /** Shoot out a tyre. */
  puncture(wheel: number) { const w = this.wheels[wheel]; w.flat = true; w.flatFor = 0; }

  /** Wheel centre in the body frame, for the view. */
  wheelLocal(w: Wheel): V3 { return { x: w.local.x, y: w.local.y - (travel - w.compression), z: w.local.z }; }
  wheelRadius(w: Wheel) { return this.spec.wheelR - (w.flat ? 0.08 : 0); }

  private read() {
    const q = this.body.rotation();
    this.pos = this.body.translation();
    this.vel = this.body.linvel();
    this.forward = rotate(q, { x: 0, y: 0, z: -1 });
    this.right = rotate(q, { x: 1, y: 0, z: 0 });
    this.up = rotate(q, { x: 0, y: 1, z: 0 });
    this.vLong = dot(this.vel, this.forward);
    this.vLat = dot(this.vel, this.right);
    this.speed = len(this.vel);
    this.yawRate = -dot(this.body.angvel(), this.up);
  }

  private torqueAt(rpm: number) {
    const s = this.spec, x = clamp(rpm / s.redline, 0, 1.25);
    let torque = s.torque * (0.42 + 0.58 * Math.sin(Math.pow(clamp(x, 0, 1), 0.85) * Math.PI * 0.92));
    if (rpm > s.redline) torque *= Math.max(0, 1 - (rpm - s.redline) / 900);
    if (rpm < 900) torque *= rpm / 900;
    return torque;
  }

  /** Force at the driven contact patches from the gearbox, in newtons. */
  private driveline(dt: number) {
    const s = this.spec, I = this.input;
    if (this.frozen) {
      this.gear = 1; this.cruised = false; this.coastT = 0; this.limT = 0; this.limiterCut = false;
      this.rpm = lerp(this.rpm, 900 + I.throttle * (s.redline * 0.8 - 900), 1 - Math.exp(-7 * dt));
      return 0;
    }
    const fd = s.finalDrive ?? finalDrive;
    const ratios = s.gears ?? gears;
    const ratio = ratios[this.gear - 1] * fd;
    const wheelRpm = Math.abs(this.vLong) / (2 * Math.PI * s.wheelR) * 60 * ratio;
    const limited = this.gear === ratios.length && wheelRpm > s.redline * 1.01;
    if (limited) this.limT += dt; else this.limT = 0;
    const limBounce = limited ? s.redline * (1.005 + 0.015 * Math.sin(this.limT * 88)) : wheelRpm;
    const target = Math.max(850, limBounce);
    this.rpm = lerp(this.rpm, target, 1 - Math.exp(-9 * dt));
    if (I.throttle < 0.05 && this.speed < 2) this.rpm = lerp(this.rpm, 950, 1 - Math.exp(-6 * dt));
    this.shiftT -= dt;
    // Flat out at high revs but no longer gaining speed: drag has won before the redline (the Barca and the bikes settle
    // in 4th this way, short of both the redline upshift and their speed cap).
    const accel = dt > 0 ? (this.vLong - this.lastVLong) / dt : 0;
    this.lastVLong = this.vLong;
    this.plateau = I.throttle > 0.6 && this.rpm > s.redline * 0.7 && Math.abs(accel) < 0.5 ? this.plateau + dt : 0;
    if (this.assist && I.throttle < 0.08 && I.brake < 0.05 && this.vLong > 5) this.coastT += dt;
    else this.coastT = 0;
    if (this.shiftT <= 0) {
      // Cruise upshift: near the speed cap, or once drag stops it gaining speed for a second, a car never reaches the
      // 96.5 % redline upshift, so it would hold a low gear flat out at a scream (the street cars topped out in 4th at
      // 82-96 % of the redline; the Barca and the bikes ran out of power there). Also allow player part-throttle/coasting
      // upshifts so city cruising settles into higher gears without holding high RPM.
      const next = this.gear < ratios.length ? this.rpm * ratios[this.gear] / ratios[this.gear - 1] : 0;
      const nearCap = this.speed > s.topSpeed * (this.nosActive ? 1.11 : 1) * 0.9;
      const coasting = this.assist && this.coastT > 0.35;
      const cruising = I.throttle > 0.05 && (nearCap || this.plateau > 1) && next > s.redline * 0.5 && !this.cruised;
      const upFrac = !this.assist ? 0.965 : coasting ? 0.62 : I.throttle < 0.08 ? 0.965 : lerp(0.58, 0.965, Math.pow(clamp(I.throttle, 0, 1), 0.6));
      const downFrac = !this.assist ? 0.44 : lerp(0.28, 0.44, Math.pow(clamp(I.throttle, 0, 1), 1.3));
      if (this.rpm > s.redline * upFrac && this.gear < ratios.length) {
        this.gear++; this.shiftT = coasting ? 0.35 : 0.16;
        if (!coasting && I.throttle > 0.7) this.backfire = 1;
      }
      else if (cruising) { this.gear++; this.shiftT = 0.16; this.cruised = true; this.plateau = 0; }
      else if (this.rpm < s.redline * downFrac && this.gear > 1) { this.gear--; this.shiftT = 0.12; this.cruised = false; }
    }
    this.limiterCut = limited && Math.sin(this.limT * 88) < 0;
    const fuelCut = this.limiterCut ? 0.15 : 1;
    let torque = this.torqueAt(this.rpm) * ratio * I.throttle * (this.shiftT > 0 && !this.coastT ? 0 : 1) * 0.92 * fuelCut;
    if (this.nosActive) torque *= 1.62;
    // Engine braking for the player when off-pedals and rolling forward or backward in gear.
    if (this.assist && I.throttle < 0.05 && I.brake < 0.05) {
      if (this.vLong > 1.8) {
        const rpm01 = clamp((this.rpm - 900) / Math.max(1, s.redline - 900), 0, 1);
        const fade = clamp((this.vLong - 1.8) / 1.2, 0, 1);
        torque = -s.torque * ratio * (0.04 + 0.14 * rpm01) * fade;
      } else if (this.vLong < -1.8) {
        const rev01 = clamp((-this.vLong - 1.8) / 14, 0, 1);
        const fade = clamp((-this.vLong - 1.8) / 1.2, 0, 1);
        torque = s.torque * ratios[0] * fd * (0.08 + 0.14 * rev01) * fade;
      }
    }
    return torque / s.wheelR;
  }

  /** Apply this tick's forces. The world step that follows integrates them. */
  step(dt: number) {
    this.read();
    const s = this.spec, I = this.input, body = this.body, m = s.mass, g = carTuning.gravity;
    const { forward, right, up } = this;
    if (body.gravityScale() !== g) body.setGravityScale(g, true);
    const com = body.worldCom(), av = body.angvel();
    const flats = this.flats, hb = this.frozen ? 1 : I.handbrake, brake = this.frozen ? 1 : I.brake;

    // Steering: progressive by speed for the player (agile low-speed lock, calm high-speed turn-in, fast counter-steer).
    const spd01 = clamp(this.speed / s.topSpeed, 0, 1);
    const lowZone = this.assist ? clamp(1 - this.speed / 12, 0, 1) : 0;
    const highZone = this.assist ? clamp((this.speed - 14) / 42, 0, 1) : 0;
    let maxSteer = this.assist
      ? lerp(s.steerLock * 1.32, s.steerLock * 0.28, Math.pow(clamp((this.speed - 4) / (s.topSpeed - 4), 0, 1), 0.72)) * (1 + 0.08 * lowZone)
      : lerp(s.steerLock, s.steerLock * 0.45, Math.pow(spd01, 0.85));
    const slipNow = Math.abs(Math.atan2(this.vLat, Math.max(1, Math.abs(this.vLong))));
    if (slipNow > 0.28) maxSteer = Math.max(maxSteer, Math.min(s.steerLock * 0.9, slipNow * 0.95 + 0.06));
    const returning = Math.abs(I.steer) < 0.05 || I.steer * this.steerSmoothed < -0.05;
    const rate = this.assist
      ? (returning ? 20 : lerp(16, 4.2, highZone))
      : 5.2 + 4 * (1 - spd01);
    this.steerSmoothed += (I.steer - this.steerSmoothed) * clamp(rate * dt, 0, 1);
    // At high speed, soften small keyboard taps while still reaching full lock cleanly when held.
    const steerCurve = this.assist
      ? Math.sign(this.steerSmoothed) * Math.pow(Math.abs(this.steerSmoothed), lerp(1, 1.45, highZone))
      : this.steerSmoothed;
    let steer = steerCurve * maxSteer;
    // A flat thumps once a turn and tugs at the wheel.
    for (const w of this.wheels) {
      if (!w.flat) continue;
      steer += Math.sin(w.spin) * (w.front ? 0.035 : 0.02) * clamp(this.speed / 10, 0, 1);
      w.flatFor += dt;
      if (carTuning.flatSeconds && w.flatFor > carTuning.flatSeconds) w.flat = false;
    }
    this.steer = steer;

    // Suspension: one ray per wheel. The spring carries the car and its load sets that tyre's grip.
    const staticLoad = m * 9.81 * g / 4;
    const down = s.downforce * this.speed * this.speed;
    let grounded = 0;
    for (const w of this.wheels) {
      const anchor = add(this.pos, rotate(body.rotation(), w.local)), radius = this.wheelRadius(w);
      const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(anchor, scale(up, -1)), travel + radius, true, undefined, groups(CAR, GROUND | WALL), undefined, body);
      w.contact = !!hit;
      if (!hit) { w.compression = Math.max(0, w.compression - dt * 2); w.load = lerp(w.load, 0, clamp(dt * 20, 0, 1)); w.skid = 0; continue; }
      grounded++;
      const compression = clamp(travel + radius - hit.timeOfImpact, 0, travel + 0.05);
      const anchorVel = add(this.vel, cross(av, sub(anchor, com)));
      const force = clamp(this.spring * compression - this.damper * dot(anchorVel, up), 0, staticLoad * 6);
      w.compression = compression;
      w.normal = hit.normal.y > 0.6 ? hit.normal : up;
      w.point = addScaled(anchor, up, -hit.timeOfImpact);
      body.applyImpulseAtPoint(scale(w.normal, force * dt), anchor, true);
      // Grip is counted in real g, whatever the gravity knob says, plus aero load.
      w.load = lerp(w.load, force / g, clamp(dt * 20, 0, 1));
    }
    this.grounded = grounded;
    const load = (w: Wheel) => w.contact ? w.load + down * (w.front ? 0.23 : 0.27) : 0;
    const [fl, fr, rl, rr] = this.wheels;
    const FzF = load(fl) + load(fr), FzR = load(rl) + load(rr);

    // Grip per axle, with load sensitivity. The handbrake eases rear grip enough to rotate without turning the road to ice.
    const loadSens = (Fz: number) => Math.max(0.8, 1 - 0.000012 * Math.max(0, Fz - 4200));
    const muF = s.gripFront * loadSens(FzF), muR = s.gripRear * lerp(1, this.assist ? 0.45 : 0.42, hb) * loadSens(FzR);
    const mu = (w: Wheel) => (w.front ? muF : muR) * (w.flat ? carTuning.flatGrip : 1);
    const rearCap = mu(rl) * load(rl) + mu(rr) * load(rr);

    // Drive force with the reference's traction aid: trimmed toward the limit unless the driver is asking to slide.
    let drive = this.driveline(dt);
    const vmax = s.topSpeed * (this.nosActive ? 1.11 : 1) * Math.max(0.3, 1 - 0.2 * flats);
    if (drive > 0) drive *= clamp((vmax - this.vLong) / 3, 0, 1);
    // Launch wheelspin (the squeal and smoke it feeds into w.skid) belongs to the low gears: 1st and 2nd, or 1st alone
    // for a weak engine — a car capped under ~170 km/h (the hatches, sedans, vans, commuter bike and heavy rigs; a
    // Stage 2 engine lifts the Barca past it). From there up a real car would have hooked up. Grip is unaffected.
    const spinGears = s.topSpeed < 47 ? 1 : 2;
    this.wheelSpin = this.gear > spinGears ? 0 : clamp((Math.abs(drive) / Math.max(1, rearCap) - 0.9) / 0.6, 0, 1) * (I.throttle > 0.2 ? 1 : 0);
    const betaNow = Math.atan2(this.vLat, Math.max(1, Math.abs(this.vLong)));
    const slideIntent = clamp(Math.max(Math.abs(betaNow) / 0.26, Math.abs(I.steer) / 0.6, hb), 0, 1);
    const ceiling = rearCap * lerp(0.98, 1.42, slideIntent);
    if (drive > ceiling) drive = Math.max(rearCap * 0.72, ceiling - (drive - ceiling) * 0.06);
    let service = 0, reverse = 0;
    if (brake > 0.01) {
      if (this.vLong > 0.4 || this.frozen) service = brake * s.brakeForce * (s.brakeBoost ?? 1);
      // The player's car backs out of trouble briskly: more shove and a higher reverse speed.
      else if (this.vLong > -(this.assist ? 16 : reverseMax)) reverse = brake * s.brakeForce * (this.assist ? 0.5 : 0.18);
    }
    // The player's car holds itself off the pedals at walking pace instead of rolling away down a camber.
    else if (this.assist && I.throttle < 0.05 && Math.abs(this.vLong) < 2.5) service = 0.35 * s.brakeForce;
    this.brakeLight = clamp(brake * 1.2 + hb * 0.8, 0, 1);

    // Drift stabiliser on the rear axle: a saturating restore past the drift window, an always-on slip restore
    // and launch stability below about 50 km/h. At low city speeds the player gets less stiffness-induced understeer.
    const vAbs = Math.max(3.4, Math.abs(this.vLong));
    const beta = this.beta = Math.atan2(this.vLat, vAbs);
    const excess = Math.max(0, Math.abs(beta) - s.driftAngle), knee = 0.3;
    const lowBite = this.assist ? clamp(1 - this.speed / 22, 0, 1) : 0;
    const stabScale = this.assist ? lerp(1, 0.72, lowBite) : 1;
    const steeredHb = this.assist && hb > 0.3 && Math.abs(I.steer) > 0.1;
    const hbKeep = steeredHb ? 0.12 : 1 - hb * 0.53;
    let rearAid = 0;
    if (this.speed > 6) {
      rearAid -= Math.sign(beta) * knee * Math.tanh(excess / knee) * s.stability * stabScale * FzR * hbKeep;
      rearAid -= Math.sign(beta) * Math.min(Math.abs(beta), 0.1) * 3.4 * FzR * (steeredHb ? 0 : 1 - clamp(hb, 0, 1) * 0.92);
    }
    const lowSpd = clamp(1 - this.speed / 14, 0, 1);
    rearAid -= Math.sign(beta) * Math.abs(beta) * lowSpd * 2.2 * FzR * (steeredHb ? 0.1 : 1 - hb * 0.72);
    this.drift = clamp((Math.abs(beta) - 0.06) / 0.5, 0, 1) * clamp(this.speed / 12, 0, 1);

    // Tyres. Each wheel works in its own rolling frame on the surface it touches.
    const cs = s.corneringStiffness, quarter = m / 4 / dt * 0.9;
    const frontBal = this.assist
      ? lerp(s.steerBalance, Math.max(s.steerBalance, 1.06), lowBite) * (1 + 0.12 * brake)
      : s.steerBalance;
    let frontSide = 0, rearSide = 0;
    for (const w of this.wheels) {
      if (!w.contact) continue;
      const Fz = load(w), grip = mu(w), n = w.normal;
      const heading = w.front ? add(scale(forward, Math.cos(steer)), scale(right, Math.sin(steer))) : forward;
      const roll = unit(addScaled(heading, n, -dot(heading, n))), side = cross(roll, n);
      const at = add(this.vel, cross(av, sub(w.point, com)));
      const vl = dot(at, roll), vs = dot(at, side);
      const stiffness = cs * (w.front ? frontBal : 2 - s.steerBalance) * (w.flat ? 0.6 : 1);
      let Fy = -grip * Fz * Math.tanh(stiffness * Math.atan2(vs, Math.max(3.4, Math.abs(vl))) / Math.max(0.2, grip));
      // A tyre cannot push harder than it takes to stop its own sideways motion this tick.
      Fy = clamp(Fy, -Math.abs(vs) * quarter, Math.abs(vs) * quarter);
      let Fx = 0, used = 0;
      const stop = Math.abs(vl) * quarter, cap = Math.max(1, grip * Fz);
      // Only the service pedal gets extra bite. Even with both controls down, the
      // handbrake's share cannot exceed the tyre's original grip.
      const hbBrake = w.front ? 0 : Math.min(hb * s.brakeForce * 0.28, cap);
      const biteCap = brake > 0.01 && service > 0 ? cap * (s.brakeBite ?? 1) : cap;
      const braking = Math.min(service * (w.front ? 0.3 : 0.2) + hbBrake, biteCap, stop);
      const dragging = w.flat ? Math.min(carTuning.flatDrag * Fz, stop) : 0;
      Fx -= Math.sign(vl) * (braking + dragging);
      if (!w.front) {
        Fx += (drive - reverse) / 2;
        used = Math.min(1, Math.abs(drive / 2 + braking * 0.5) / cap);
        Fy = Fy * Math.sqrt(Math.max(0, 1 - used * used * 0.5)) + rearAid / 2;
        rearSide += Fy;
      } else {
        used = Math.min(1, braking * 0.5 / cap);
        Fy *= Math.sqrt(Math.max(0, 1 - used * used * 0.5));
        frontSide += Fy;
      }
      const lift = dot(sub(com, w.point), up) * carTuning.rollFix;
      body.applyImpulseAtPoint(scale(add(scale(roll, Fx), scale(side, Fy)), dt), addScaled(w.point, up, lift), true);
      w.spin += vl / this.wheelRadius(w) * dt;
      const sliding = clamp((Math.abs(Math.atan2(vs, Math.max(3.4, Math.abs(vl)))) - 0.14) / 0.3, 0, 1);
      w.skid = this.speed > 4 ? Math.max(sliding, w.front ? 0 : this.wheelSpin * 0.8, braking >= biteCap * 0.98 ? 0.6 : 0) : 0;
    }

    // Air and rolling resistance.
    const dragForce = scale(this.vel, -0.5 * 1.225 * s.cd * s.frontArea * this.speed);
    body.applyImpulse(scale(addScaled(dragForce, forward, grounded ? -this.vLong * 12 : 0), dt), true);

    // Yaw and slide shaping, as velocity edits on the body.
    let yawRate = this.yawRate, vLat = this.vLat;
    if (grounded >= 2) {
      if (this.speed > 6) {
        const headingRate = (frontSide * Math.cos(steer) + rearSide) / (m * Math.max(8, this.speed));
        const betaDot = headingRate - yawRate;
        const opening = clamp(betaDot * Math.sign(beta) / 0.6, 0, 1);
        yawRate += betaDot * clamp(s.driftDamp * Math.tanh(excess / knee) * (0.7 + 0.3 * opening) * hbKeep * dt, 0, 0.4);
      }
      yawRate *= Math.exp(-(steeredHb ? 0.45 : 1.4 + 3.2 * spd01 + 4 * lowSpd) * dt);
      if (Math.abs(this.steerSmoothed) <= 0.1 && hb <= 0.1 && this.speed > 8) yawRate *= Math.exp(-3.4 * spd01 * dt);
      // Player arcade layer: below drift conditions the car goes where its nose points and yaw follows the wheel,
      // capped by the grip budget. A handbrake turn, a big slide or a fresh impact hands the car back to the tyres.
      const bigSlide = hb > 0.3 || Math.abs(betaNow) > 0.45;
      if (this.assist && hb > 0.3 && Math.abs(I.steer) < 0.1 && this.speed > 2 && grounded >= 3 && this.trauma < 0.25) {
        vLat *= Math.exp(-5.5 * dt);
        yawRate *= Math.exp(-4.0 * dt);
      } else if (steeredHb && this.speed > 5 && grounded >= 3 && this.trauma < 0.25) {
        // Active handbrake flick: build enough yaw rotation to execute a 180° turn cleanly, then recover on release.
        const flickYaw = Math.sign(I.steer) * lerp(2.7, 3.0, clamp((this.speed - 5) / 18, 0, 1));
        yawRate = lerp(yawRate, flickYaw, 1 - Math.exp(-6.2 * dt));
      }
      if (this.assist && !bigSlide && this.speed > 3 && grounded >= 3 && this.trauma < 0.25) {
        vLat *= Math.exp(-lerp(6.2, 7.5, highZone) / (1 + flats) * dt);
        const gCap = (s.gripFront + s.gripRear) * 0.5 * (1 + s.downforce * 0.1) * 9.81 * (1 + 0.16 * lowBite) * (1 - 0.18 * flats);
        const yawCap = gCap / Math.max(this.speed, 4);
        let want = clamp(this.vLong * Math.sin(steer) / s.wheelbase, -yawCap, yawCap);
        // A flat pulls the car toward its own side.
        for (const w of this.wheels) if (w.flat) want += w.side * (w.front ? 0.16 : 0.09) * clamp(this.speed / 15, 0, 1);
        yawRate = lerp(yawRate, want, 1 - Math.exp(-lerp(13, 8.5, highZone) / (1 + flats * 0.6) * dt));
      }
    } else {
      // Airborne: keep the flight readable.
      body.setAngvel(scale(av, Math.exp(-1.2 * dt)), true);
    }
    if (yawRate !== this.yawRate) body.setAngvel(addScaled(body.angvel(), up, this.yawRate - yawRate), true);
    if (vLat !== this.vLat) body.setLinvel(addScaled(body.linvel(), right, vLat - this.vLat), true);

    // Nitro arms at 15% and runs down to 2%, so it cannot strobe.
    const held = I.nos > 0.5 && this.speed > 3 && !this.frozen;
    if (!held) this.nosActive = false;
    else this.nosActive = this.nos > (this.nosActive ? 0.02 : 0.15);
    this.nos = this.nosActive ? Math.max(0, this.nos - dt / s.nosDuration) : Math.min(1, this.nos + dt / 22);

    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.backfire = Math.max(0, this.backfire - dt * 5);
    this.tipped = up.y < 0.3 && this.speed < 4 ? this.tipped + dt : 0;
  }

  /** Called after the world step so telemetry matches the integrated body. */
  after() { this.read(); }

  /** A contact the solver reported, in newtons. Feeds camera shake and switches the arcade layer off briefly. */
  hit(force: number) { this.trauma = Math.min(1, this.trauma + clamp(force / (this.spec.mass * 260), 0, 0.8)); }

  remove() { this.world.removeRigidBody(this.body); }
}
