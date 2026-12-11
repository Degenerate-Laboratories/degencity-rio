// First-person arms and sidearm. The rig hangs off the camera at a fifth of its size, so it keeps its framing,
// takes the scene's light and can never reach into a wall. Every motion is a pose blend or a spring.
import * as THREE from "three/webgpu";
import { Spring } from "./spring";
import { createWeaponArt } from "./weapon-art";
import { weapons, type WeaponId } from "./weapons";

const scale = 0.2;
const hipFov = 52, aimFov = 42;
const deg = Math.PI / 180;
const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Piecewise value over normalised time: [time, value] pairs with eased segments. */
function key(t: number, keys: [number, number][]) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * smooth((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  }
  return keys[keys.length - 1][1];
}

export interface ViewState {
  /** Normalized hunting rifle bolt cycle, from seated through travel and back. */
  boltProgress?: number;
  dt: number; fov: number; aim: number; sprint: number; reduce: number;
  /** 0 to 1: the gun rested low and to the right, muzzle down (seated at a table, not aiming). */
  low?: number;
  bobX: number; bobY: number; bobRoll: number;
  lookX: number; lookY: number;
  reloading: boolean; reloadProgress: number; reloadEmpty: boolean; empty: boolean;
}

const v = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const e = new THREE.Euler();

export class ViewModel {
  readonly root = new THREE.Group();
  /** Fired once per reload when the support hand lets the spent magazine go. */
  onMagazineDrop: (() => void) | undefined;
  private readonly pose = new THREE.Group();
  private readonly slide: THREE.Object3D;
  private readonly magazine: THREE.Object3D;
  private readonly muzzle: THREE.Object3D;
  private readonly muzzleRest: THREE.Vector3;
  private readonly weaponParts: THREE.Object3D[];
  private readonly tools = new Map<WeaponId, THREE.Object3D>();
  private weapon: WeaponId = "sidearm";
  private artSlide?: THREE.Object3D;
  private artMagazine?: THREE.Object3D;
  private artBolt?: THREE.Object3D;
  private optic?: THREE.Object3D;
  private boltTime = 0;
  rotor?: THREE.Object3D;
  private slash = 0;
  private jab = 0;
  private side = 1;
  /** Right-hand finger joints: their grip on the pistol, and a closed fist. */
  private readonly fingers: { bone: THREE.Object3D; grip: THREE.Quaternion; fist: THREE.Quaternion }[] = [];
  private readonly port: THREE.Object3D;
  private readonly hand: THREE.Object3D;
  private readonly upper: THREE.Object3D;
  private readonly fore: THREE.Object3D;
  private readonly restUpper = new THREE.Quaternion();
  private readonly restFore = new THREE.Quaternion();
  private readonly slideRest: number;
  private readonly magRest = new THREE.Vector3();
  private readonly handRest = new THREE.Vector3();
  private readonly upperRest = new THREE.Vector3();
  private readonly sightY: number;
  private readonly reach: [number, number];
  private readonly flip = new Spring(420, 0.52, 2);
  private readonly push = new Spring(520, 0.6, 2);
  private readonly twist = new Spring(300, 0.5, 2);
  private readonly swayX = new Spring(100, 0.68, 2);
  private readonly swayY = new Spring(100, 0.68, 2);
  private slideT = 1;
  private locked = false;
  private dropped = false;
  private time = 0;
  private reload = 0;

  constructor(model: THREE.Object3D, private readonly armory?: ReadonlyMap<WeaponId, THREE.Group>) {
    const find = (name: string) => model.getObjectByName(name)!;
    this.slide = find("ChargingHandle");
    this.magazine = find("Magazine");
    this.muzzle = find("MuzzleSocket");
    this.muzzleRest = this.muzzle.position.clone();
    this.weaponParts = ["Body", "ChargingHandleGeometry", "MagazineGeometry"].map(find);
    this.port = find("EjectionPort");
    this.hand = find("IK_Hand_Cntrl_L");
    this.upper = find("UpArm_L");
    this.fore = find("Forearm_L");
    this.slideRest = this.slide.position.z;
    this.magRest.copy(this.magazine.position);
    this.handRest.copy(this.hand.position);
    this.upperRest.copy(this.upper.position);
    model.traverse(node => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
    });
    // The source rig is twice life size. The wrist pivots about the grip, so the grip sits at the pose origin.
    model.scale.setScalar(0.5);
    model.updateMatrixWorld(true);
    const grip = find("GripR").getWorldPosition(new THREE.Vector3());
    model.position.copy(grip).negate();
    model.updateMatrixWorld(true);
    this.sightY = new THREE.Box3().setFromObject(this.slide).max.y + 0.013;
    const elbow = this.fore.getWorldPosition(new THREE.Vector3());
    this.reach = [elbow.distanceTo(this.upper.getWorldPosition(v)), elbow.distanceTo(this.hand.getWorldPosition(v2))];
    this.pose.add(model);
    this.root.add(this.pose);
    this.restUpper.copy(this.upper.quaternion);
    this.restFore.copy(this.fore.quaternion);
    // Four fingers curl 80° at each knuckle and the thumb folds 60° across them.
    const curl = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -80 * deg), fold = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -60 * deg);
    for (const [n, fist] of [5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19, 21, 22].map(n => [n, n > 20 ? fold : curl] as const)) {
      const bone = model.getObjectByName("Bone_R0" + String(n).padStart(2, "0"));
      if (bone) this.fingers.push({ bone, grip: bone.quaternion.clone(), fist });
    }
  }

  /** Slide cycle and wrist kick for one round. The slide stays back on the last one. */
  fire(last: boolean, aim: number) {
    this.slideT = 0;
    this.locked = last;
    if (this.weapon === "marksman") this.boltTime = weapons.marksman.interval;
    const kick = (1 - 0.5 * aim) * (this.weapon === "marksman" ? 1.65 : 1);
    this.flip.v += 300 * deg * kick;
    this.push.v += 0.42 * kick;
    this.twist.v += (Math.random() - 0.5) * 3 * kick;
  }

  equip(id: WeaponId) {
    this.weapon = id;
    for (const f of this.fingers) f.bone.quaternion.copy(f.grip);
    this.rotor = this.artSlide = this.artMagazine = this.artBolt = this.optic = undefined;
    this.reset();
    const packed = this.armory?.get(id);
    const useRigGun = id === "sidearm" && !packed;
    for (const part of this.weaponParts) part.visible = useRigGun;
    for (const tool of this.tools.values()) tool.visible = false;
    this.muzzle.position.copy(this.muzzleRest);
    if (useRigGun) return;
    let tool = this.tools.get(id);
    if (!tool) {
      tool = packed?.clone() ?? createWeaponArt(id);
      if (weapons[id].blade) {
        // Lift and turn the blade out of the camera axis so the knife belly and
        // cleaver cheek are visible beside the gripping hand.
        tool.rotation.set(0.84, -0.54, 0.90, "YXZ");
        tool.position.set(0.009, 0.014, -0.016);
      }
      this.pose.add(tool);
      this.tools.set(id, tool);
    }
    tool.visible = true;
    this.rotor = tool.getObjectByName("rotor");
    this.artSlide = tool.getObjectByName("slide");
    this.artMagazine = tool.getObjectByName("magazine");
    this.artBolt = tool.getObjectByName("bolt");
    this.optic = tool.getObjectByName("hunting-scope");
    this.pose.updateMatrixWorld(true);
    const parent = this.muzzle.parent!;
    const socket = tool.getObjectByName("court-muzzle");
    if (socket) socket.getWorldPosition(v);
    else this.pose.localToWorld(v.set(0, 0.075, -weapons[id].length));
    this.muzzle.position.copy(parent.worldToLocal(v));
  }

  swing() { this.slash = 0.23; }

  /** Bare hands: no weapon shown, the arms framed as for the sidearm. */
  bare() {
    this.equip("sidearm");
    for (const part of this.weaponParts) part.visible = false;
    for (const tool of this.tools.values()) tool.visible = false;
    for (const f of this.fingers) f.bone.quaternion.copy(f.fist);
  }

  /** A straight jab, each one from the other side. */
  punch() { this.jab = 0.26; this.side = -this.side; }

  reset() {
    this.locked = this.dropped = false;
    this.slideT = 1; this.reload = 0;
    this.slash = this.jab = this.boltTime = 0;
    for (const spring of [this.flip, this.push, this.twist, this.swayX, this.swayY]) spring.x = spring.v = 0;
  }

  /** Where a point on the scaled rig would be at life size, for the light, tracer and casing. */
  private lifeSize(node: THREE.Object3D, out: THREE.Vector3) {
    const camera = this.root.parent!;
    camera.worldToLocal(node.getWorldPosition(out));
    out.multiplyScalar(1 / scale);
    out.x *= scale / this.root.scale.x; out.y *= scale / this.root.scale.y;
    return camera.localToWorld(out);
  }
  muzzleWorld(out: THREE.Vector3) { return this.lifeSize(this.muzzle, out); }
  portWorld(out: THREE.Vector3) { return this.lifeSize(this.port, out); }
  magazineWorld(out: THREE.Vector3) { return this.lifeSize(this.magazine, out); }
  get muzzleNode() { return this.muzzle; }

  update(s: ViewState) {
    const dt = Math.min(s.dt, 0.05);
    this.time += dt;
    this.slash = Math.max(0, this.slash - dt);
    const swing = Math.sin(this.slash / 0.23 * Math.PI);
    this.jab = Math.max(0, this.jab - dt);
    const jab = this.jab && key(1 - this.jab / 0.26, [[0, 0], [0.3, 1], [1, 0]]);
    // The rig keeps its own field of view while the world zooms and widens around it.
    const wide = Math.tan(s.fov * deg / 2) / Math.tan((hipFov + (aimFov - hipFov) * s.aim) * deg / 2);
    this.root.scale.set(scale * wide, scale * wide, scale);

    const aim = smooth(s.aim), sprint = smooth(s.sprint) * (1 - aim), low = smooth(s.low ?? 0) * (1 - aim);
    this.reload = damp(this.reload, s.reloading ? 1 : 0, s.reloading ? 14 : 9, dt);
    const r = this.reload, hip = 1 - aim;
    const breath = Math.sin(this.time * Math.PI * 0.5) * 0.0015 * s.reduce;
    const bob = (1 - 0.9 * aim) * s.reduce;
    const kick = this.flip.step(dt), back = this.push.step(dt), roll = this.twist.step(dt);
    const lagX = this.swayX.step(dt, THREE.MathUtils.clamp(-s.lookX * 0.0016, -0.09, 0.09) * (1 - 0.8 * aim));
    const lagY = this.swayY.step(dt, THREE.MathUtils.clamp(s.lookY * 0.0016, -0.09, 0.09) * (1 - 0.8 * aim));

    // Hip pose, sights on the eye line when aimed, a low carry at a sprint and a cant toward the support hand to reload.
    const longGun = weapons[this.weapon].length >= 0.39;
    const sightHeight = this.optic?.position.y ?? (this.weapon === "minigun" ? 0.15 : longGun ? 0.119 : this.sightY);
    const scopeApproach = this.optic ? aim * aim * 0.27 : 0;
    const separateHip = this.weapon !== "minigun" && longGun;
    this.boltTime = Math.max(0, this.boltTime - dt);
    const boltPhase = s.boltProgress ?? (this.boltTime ? 1 - this.boltTime / weapons.marksman.interval : 0);
    const boltOpen = this.artBolt ? key(boltPhase, [[0.12, 0], [0.37, 1], [0.54, 1], [0.86, 0]]) : 0;
    if (this.artBolt) {
      this.artBolt.position.z = boltOpen * 0.064;
      this.artBolt.position.y = 0.009 * Math.sin(Math.PI * boltPhase);
    }
    this.pose.position.set(
      (longGun ? 0.102 : 0.062) * hip + low * 0.045 + sprint * -0.015 + r * -0.065 + s.bobX * bob + lagX * 0.06 - jab * this.side * 0.03,
      (longGun ? -0.175 : -0.094) * hip - sightHeight * aim - low * 0.1 - sprint * 0.035 + r * 0.1 + s.bobY * bob + breath + lagY * 0.05 + jab * 0.03,
      (longGun ? -0.49 : -0.335) * hip - 0.48 * aim + scopeApproach + low * 0.06 + sprint * 0.05 + r * 0.03 + back - jab * 0.16,
    );
    e.set(
      (1.2 * hip - low * 32 - sprint * 16 + r * 30) * deg + kick + lagY * 0.6 + swing * 0.24 + jab * 0.12,
      ((separateHip ? 6.5 : 2.2) * hip + sprint * 34 + r * 10) * deg + lagX * 0.8 - swing * 0.75 + jab * this.side * 0.12,
      (-2 * hip + sprint * 16 - r * 36 - boltOpen * 9) * deg + roll * 0.05 + s.bobRoll * bob - lagX * 0.5 - swing * 0.4,
      "YXZ",
    );
    this.pose.quaternion.setFromEuler(e);

    // Slide: 33 ms back, 77 ms forward, 3.5 cm of travel, held back on an empty magazine until the reload releases it.
    this.slideT += dt / 0.11;
    if (s.reloading && s.reloadEmpty && s.reloadProgress > 0.86) this.locked = false;
    const cycle = this.slideT < 0.3 ? this.slideT / 0.3 : Math.max(0, 1 - (this.slideT - 0.3) / 0.7);
    const slideTravel = this.locked && this.slideT >= 0.3 ? 1 : cycle;
    this.slide.position.z = this.slideRest + 0.07 * slideTravel;
    if (this.artSlide) this.artSlide.position.z = 0.035 * slideTravel;

    // Reload: the support hand strips the magazine, drops it, brings a fresh one up and seats it.
    const p = s.reloading ? s.reloadProgress : 1;
    // Offsets are metres along the pistol's own axes, so the hand follows the grip however the gun is canted.
    const drop = key(p, [[0.06, 0], [0.18, -0.035], [0.32, -0.15], [0.44, -0.3], [0.5, -0.3], [0.62, -0.1], [0.68, -0.035], [0.74, -0.035], [0.88, 0]]);
    const pull = key(p, [[0.06, 0], [0.18, 0.01], [0.32, 0.035], [0.5, 0.08], [0.62, 0.025], [0.68, 0.01], [0.88, 0]]);
    // The left palm moves from the pistol clasp to the underside of the fore-end.
    // As the hand returns for a reload, blend the support shoulder to its authored pose.
    const support = separateHip ? 1 - r : 0;
    const forward = Math.min(0.22, weapons[this.weapon].length * 0.29) * support;
    this.frame(this.hand.parent!, q).invert();
    const palmLift = this.weapon === "launcher" ? 0.072 : 0.103;
    this.hand.position.copy(this.handRest).add(v.set(-0.002 * support, drop + palmLift * support, pull - forward).multiplyScalar(2).applyQuaternion(q));
    this.frame(this.upper.parent!, q).invert();
    this.upper.position.copy(this.upperRest).add(v.set(0.036 * support, 0, -forward * 0.68).multiplyScalar(2).applyQuaternion(q));
    const carried = p >= 0.18 && p < 0.68;
    this.magazine.position.copy(this.magRest);
    if (carried) { this.magazine.position.y += (drop + 0.035) * 2; this.magazine.position.z += (pull - 0.01) * 2; }
    if (!s.reloading) this.dropped = false;
    else if (!this.dropped && p > 0.34) { this.dropped = true; if (this.weapon === "sidearm") this.onMagazineDrop?.(); }
    this.magazine.visible = !(this.dropped && p < 0.46);
    if (this.artMagazine) {
      this.artMagazine.position.set(0, carried ? drop + 0.035 : 0, carried ? pull - 0.01 : 0);
      this.artMagazine.visible = this.magazine.visible;
    }
    // The arm starts each frame from its authored grip so the solve never accumulates twist.
    this.upper.quaternion.copy(this.restUpper);
    this.fore.quaternion.copy(this.restFore);
    this.root.updateMatrixWorld(true);
    if (s.reloading || support > 0) this.reachHand();
  }

  /** Two-bone solve that keeps the support arm attached to its hand wherever the reload takes it. */
  private reachHand() {
    // Solved in the pose's own space, which stays life size while the rig above it is squeezed toward the camera.
    const [a, b] = this.reach;
    const shoulder = this.place(this.upper, v), wrist = this.place(this.hand, v2);
    const line = v3.copy(wrist).sub(shoulder), far = Math.min(line.length(), (a + b) * 0.999);
    line.normalize();
    // The elbow hangs down and away from the body.
    const pole = new THREE.Vector3(-0.5, -1, 0.25).projectOnPlane(line).normalize();
    const along = (a * a - b * b + far * far) / (2 * far), out = Math.sqrt(Math.max(0, a * a - along * along));
    const elbow = shoulder.clone().addScaledVector(line, along).addScaledVector(pole, out);
    this.point(this.upper, elbow);
    this.point(this.fore, wrist.clone());
  }

  private place(node: THREE.Object3D, out: THREE.Vector3) { return this.pose.worldToLocal(node.getWorldPosition(out)); }

  private frame(node: THREE.Object3D, out: THREE.Quaternion) {
    out.identity();
    for (let at = node; at !== this.pose; at = at.parent!) out.premultiply(at.quaternion);
    return out;
  }

  /** Turns a bone so its length points at a target given in pose space. */
  private point(joint: THREE.Object3D, toward: THREE.Vector3) {
    const now = new THREE.Vector3(0, 1, 0).applyQuaternion(this.frame(joint, q));
    const want = toward.sub(this.place(joint, new THREE.Vector3())).normalize();
    this.frame(joint.parent!, q);
    joint.quaternion.premultiply(q2.copy(q).invert().multiply(new THREE.Quaternion().setFromUnitVectors(now, want)).multiply(q));
    joint.updateWorldMatrix(false, true);
  }
}
