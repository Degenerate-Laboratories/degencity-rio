// Camera for both views. First person sits at the eye with layered, bounded motion: stride bob, landing dip,
// strafe roll, a recoil spring and trauma shake. The shoulder view is a spring arm swept through the physics scene.
import * as THREE from "three/webgpu";
import { heading, tuning, type CombatSim, type V3 } from "./sim";

const deg = Math.PI / 180;
const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const e = new THREE.Euler(0, 0, 0, "YXZ"), pivot = new THREE.Vector3(), want = new THREE.Vector3(), off = new THREE.Vector3();

class Spring {
  x = 0; v = 0;
  constructor(private readonly k: number, private readonly ratio: number) {}
  step(dt: number, target = 0) {
    this.v += (-this.k * (this.x - target) - 2 * this.ratio * Math.sqrt(this.k) * this.v) * dt;
    return this.x += this.v * dt;
  }
}

export type View = "first" | "shoulder";

export class CameraRig {
  yaw = 0; pitch = 0;
  view: View = "first";
  /** 1 is full camera motion. Reduced motion keeps aim recoil and trims everything decorative. */
  motion = 1;
  sensitivity = 1.6;
  trauma = 0;
  bobX = 0; bobY = 0; bobRoll = 0;
  sprint = 0;
  aimOrigin: V3 = { x: 0, y: 0, z: 0 };
  aimSkip = 0;
  private fov = 68;
  private readonly eye = new Spring(220, 1);
  private readonly dip = new Spring(120, 0.6);
  private readonly kick = new Spring(300, 0.55);
  private readonly kickRoll = new Spring(300, 0.55);
  private phase = 0; private bob = 0; private roll = 0; private rise = 0; private arm = 1; private down = 0; private time = 0;

  reset(yaw: number) {
    this.yaw = yaw; this.pitch = 0; this.trauma = 0; this.down = 0; this.rise = 0; this.bob = 0;
    for (const spring of [this.dip, this.kick, this.kickRoll]) spring.x = spring.v = 0;
    this.eye.x = 1.65; this.eye.v = 0;
  }

  /** Mouse counts to aim. Sensitivity follows the zoom so a sight picture turns as far on screen as the hip view. */
  look(dx: number, dy: number, base: number) {
    const scale = this.sensitivity * 0.022 * deg * Math.tan(this.fov * deg / 2) / Math.tan(base * deg / 2);
    this.yaw -= dx * scale;
    this.pitch = clamp(this.pitch - dy * scale, -89 * deg, 89 * deg);
  }

  shot(aim: number) {
    this.kick.v += 0.04 * 60 * (1 - 0.4 * aim) * this.motion ** 0.5;
    this.kickRoll.v += (Math.random() - 0.5) * 0.8 * this.motion;
    this.trauma = Math.min(1, this.trauma + 0.035);
  }
  land(speed: number) {
    this.dip.v -= Math.min(speed * 0.05, 0.7) * 22;
    if (speed > 6) this.trauma = Math.min(1, this.trauma + Math.min(0.4, (speed - 6) * 0.08));
  }
  hurt(amount: number) { this.trauma = Math.min(1, this.trauma + Math.min(0.35, amount / 100)); }
  kill() { this.trauma = Math.min(1, this.trauma + 0.07); }

  update(dt: number, sim: CombatSim, alpha: number, camera: THREE.PerspectiveCamera) {
    const p = sim.player, speed = sim.playerSpeed, motion = this.motion;
    this.time += dt;
    const x = p.prev.x + (p.pos.x - p.prev.x) * alpha, y = p.prev.y + (p.pos.y - p.prev.y) * alpha, z = p.prev.z + (p.pos.z - p.prev.z) * alpha;
    const f = heading(this.yaw), lateral = p.vel.x * -f.z + p.vel.z * f.x;
    this.sprint = damp(this.sprint, p.sprinting ? 1 : 0, 10, dt);
    this.down = p.down ? Math.min(1, this.down + dt / 0.9) : 0;

    // Stride bob shares its distance with the footsteps, and fades as the sights come up.
    const stride = p.crouched ? 1.1 : p.sprinting ? 2 : 1.6;
    if (p.grounded) this.phase += speed / stride * Math.PI * dt;
    this.bob = damp(this.bob, p.grounded ? clamp(speed / tuning.walk, 0, 1.6) * (1 - 0.85 * p.aim) : 0, 8, dt);
    const gait = this.bob * (1 + this.sprint);
    this.bobY = (Math.abs(Math.sin(this.phase)) * 0.022 - 0.01) * gait;
    this.bobX = Math.cos(this.phase) * 0.012 * gait;
    this.bobRoll = Math.cos(this.phase) * 0.004 * gait;
    this.roll = damp(this.roll, -clamp(lateral / 6, -1, 1) * 0.6 * deg, 9, dt);
    // A stair rise is taken out of the eye at once and eased back, so the view glides up the treads.
    this.rise = damp(this.rise, 0, 16, dt);
    const eye = this.eye.step(dt, sim.eyeHeight) - this.rise + this.dip.step(dt) * 0.1 * motion ** 0.5;
    const recoil = p.recoil, kick = this.kick.step(dt), kickRoll = this.kickRoll.step(dt);
    this.trauma = Math.max(0, this.trauma - 1.5 * dt);
    const shake = this.trauma ** 2 * 2.5 * deg * (0.4 + 0.6 * motion), t = this.time * 22;
    const noise = (seed: number) => Math.sin(t * 1.3 + seed) * 0.6 + Math.sin(t * 2.9 + seed * 1.7) * 0.4;

    const yaw = this.yaw + recoil.yaw, pitch = this.pitch + recoil.pitch;
    const fall = this.down * this.down * (3 - 2 * this.down), tip = this.view === "first" ? fall : 0;
    e.set(pitch + kick * (1 - fall) + shake * noise(1) - tip * 0.35, yaw + shake * noise(2), this.roll + (this.bobRoll + kickRoll * 0.02) * motion + shake * noise(3) + tip * 0.9);
    camera.quaternion.setFromEuler(e);

    // 100 degrees across at the hip, five more at a sprint, 1.15x through the sights.
    const across = 100 + 5 * this.sprint * motion, zoom = 1 + 0.15 * p.aim;
    const tall = 2 * Math.atan(Math.tan(across * deg / 2) / camera.aspect / zoom) / deg;
    this.fov = damp(this.fov, this.view === "first" ? tall : tall * 0.86, 18, dt);
    camera.fov = this.fov;
    camera.updateProjectionMatrix();

    const head = y + eye * (1 - fall) + 0.32 * fall;
    if (this.view === "first") {
      camera.position.set(x + this.bobX * motion * -f.z, head + this.bobY * motion, z + this.bobX * motion * f.x);
      this.aimSkip = 0;
    } else {
      // Over the right shoulder. A ball swept from the head keeps the camera out of walls and the doorway.
      // A downed player is watched from a little higher and further back, so the fall stays in frame.
      pivot.set(x, head - 0.06 + 0.5 * fall, z);
      off.set(0.55 + 0.05 * p.aim - 0.3 * fall, 0.2 + 0.7 * fall, 2.5 - 0.9 * p.aim + 0.5 * fall).applyQuaternion(camera.quaternion);
      want.copy(pivot).add(off);
      const free = sim.sweepCamera(pivot, want);
      this.arm = free < this.arm ? free : damp(this.arm, free, 6, dt);
      camera.position.copy(pivot).addScaledVector(off, Math.max(0.08, this.arm - 0.04));
      this.aimSkip = Math.max(0, off.length() * this.arm - 0.2);
    }
    this.aimOrigin = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
    return this.fov;
  }

  /** Called once per simulation step with that step's stair rise. */
  step(rise: number) { this.rise += rise; }
}
