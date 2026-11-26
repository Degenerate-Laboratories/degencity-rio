// One skinned adult used for the opponent and for the player's own body.
// Locomotion is phase-locked to ground speed, the spine carries aim and flinch, and death hands the bones to physics.
import * as THREE from "three/webgpu";
import { positionWorld, uniform } from "three/tsl";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { loadModel } from "./assets";
import { attachCostume, type loadCostume } from "./costume";
import { DestructibleBody } from "./destruction";
import { createWeaponArt } from "./weapon-art";
import { weapons, type WeaponId } from "./weapons";
import type { CombatSim, Segment, V3, Zone } from "./sim";

const bone = (name: string) => `mixamorig${name}`;
const upperTrack = /Spine|Neck|Head|Shoulder|Arm|Hand/;
const gaits = ["idle", "walk", "run", "sprint", "crouch_idle", "crouch_walk"] as const;
type Gait = typeof gaits[number];
const overlayWeight = 40;

/** Bones that own a hit zone, in the order the simulation links them. */
const zones: { zone: Zone; bone: string; child: string; parent: number; shape: Segment["shape"]; radius: number; extend?: number; box?: [number, number]; hinge?: Segment["hinge"] }[] = [
  { zone: "pelvis", bone: "Hips", child: "Spine1", parent: -1, shape: "box", radius: 0.15, box: [0.17, 0.12] },
  { zone: "chest", bone: "Spine1", child: "Neck", parent: 0, shape: "box", radius: 0.17, box: [0.19, 0.13], hinge: "spine" },
  { zone: "head", bone: "Head", child: "HeadTop_End", parent: 1, shape: "ball", radius: 0.125, hinge: "neck" },
  { zone: "arm", bone: "LeftArm", child: "LeftForeArm", parent: 1, shape: "capsule", radius: 0.055 },
  { zone: "arm", bone: "LeftForeArm", child: "LeftHand", parent: 3, shape: "capsule", radius: 0.045, extend: 0.1, hinge: "elbow" },
  { zone: "arm", bone: "RightArm", child: "RightForeArm", parent: 1, shape: "capsule", radius: 0.055 },
  { zone: "arm", bone: "RightForeArm", child: "RightHand", parent: 5, shape: "capsule", radius: 0.045, extend: 0.1, hinge: "elbow" },
  { zone: "leg", bone: "LeftUpLeg", child: "LeftLeg", parent: 0, shape: "capsule", radius: 0.09, hinge: "hip" },
  { zone: "leg", bone: "LeftLeg", child: "LeftFoot", parent: 7, shape: "capsule", radius: 0.065, extend: 0.07, hinge: "knee" },
  { zone: "leg", bone: "RightUpLeg", child: "RightLeg", parent: 0, shape: "capsule", radius: 0.09, hinge: "hip" },
  { zone: "leg", bone: "RightLeg", child: "RightFoot", parent: 9, shape: "capsule", radius: 0.065, extend: 0.07, hinge: "knee" },
];

export interface ActorView {
  x: number; y: number; z: number; yaw: number; pitch: number;
  vx: number; vz: number;
  crouched: boolean; aim: boolean;
}

interface Kit {
  scene: THREE.Object3D; clips: Map<string, THREE.AnimationClip>; scale: number; segments: Segment[];
  speed: Record<Gait, number>; gun: THREE.Object3D;
  /** Where the pistol sits in the right hand bone's own frame. */
  seat: { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number };
}

const v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const m = new THREE.Matrix4(), m2 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
const a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), c3 = new THREE.Vector3(), d3 = new THREE.Vector3(), e3 = new THREE.Vector3(), f3 = new THREE.Vector3();
/** The grip's centre on the pistol model, in metres at life size. The model's barrel points along -Z. */
const grip = new THREE.Vector3(0, -0.02, 0.095);
const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ramp = (x: number, lo: number, hi: number) => Math.max(0, Math.min(1, (x - lo) / (hi - lo)));

/** Applies a world-space rotation to a bone, whatever its parents are doing. */
function spin(target: THREE.Object3D, world: THREE.Quaternion) {
  target.parent!.getWorldQuaternion(q);
  target.quaternion.premultiply(q2.copy(q).invert().multiply(world).multiply(q));
}
function turn(target: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  if (angle) spin(target, q3.setFromAxisAngle(axis, angle));
}
const arc = new THREE.Quaternion(), still = new THREE.Quaternion();
/** Two-bone reach: bends a shoulder and elbow so the wrist lands on a target, with the elbow toward a pole. */
function reach(upper: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3, weight: number) {
  const a = upper.getWorldPosition(a3), b = fore.getWorldPosition(b3), c = hand.getWorldPosition(c3);
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c), line = d3.copy(target).sub(a);
  const far = Math.min(line.length(), (l1 + l2) * 0.995);
  line.normalize();
  const along = (l1 * l1 - l2 * l2 + far * far) / (2 * far), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const elbow = e3.copy(pole).projectOnPlane(line).normalize().multiplyScalar(out).addScaledVector(line, along).add(a);
  spin(upper, still.identity().slerp(arc.setFromUnitVectors(b.sub(a).normalize(), elbow.sub(a).normalize()), weight));
  fore.getWorldPosition(b3); hand.getWorldPosition(c3);
  const wrist = f3.copy(a).addScaledVector(line, far);
  spin(fore, still.identity().slerp(arc.setFromUnitVectors(c3.sub(b3).normalize(), wrist.sub(b3).normalize()), weight));
}

export async function loadCharacterKit(): Promise<Kit> {
  const [motion, pistol] = await Promise.all([loadModel("motion-rig"), loadModel("p226-world")]);
  const scene = motion.scene;
  const clips = new Map(motion.animations.map(clip => [clip.name, clip]));
  scene.traverse(node => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  });

  // Pose the idle frame to measure the model: its height, each hit zone and each gait's ground speed.
  const mixer = new THREE.AnimationMixer(scene);
  const pose = (clip: string, time: number) => {
    mixer.stopAllAction();
    mixer.clipAction(clips.get(clip)!).play();
    mixer.setTime(time);
    scene.updateMatrixWorld(true);
  };
  const find = (name: string) => scene.getObjectByName(bone(name))!;
  pose("idle", 0);
  const scale = 1.8 / (find("HeadTop_End").getWorldPosition(v).y + 0.03);
  scene.scale.setScalar(scale);
  pose("idle", 0);
  const segments = zones.map((zone): Segment => {
    const from = find(zone.bone), at = from.getWorldPosition(new THREE.Vector3());
    const dir = find(zone.child).getWorldPosition(new THREE.Vector3()).sub(at);
    const length = dir.length() + (zone.extend ?? 0);
    dir.normalize().applyQuaternion(from.getWorldQuaternion(q).invert());
    return {
      zone: zone.zone, parent: zone.parent, shape: zone.shape, radius: zone.radius, length, hinge: zone.hinge,
      dir: { x: dir.x, y: dir.y, z: dir.z }, box: zone.box && [zone.box[0], length / 2, zone.box[1]],
    };
  });
  // ponytail: ground speed each in-place clip was authored for, set by eye. Measuring it from the feet gave unstable
  // numbers on the run and sprint. Replace with per-clip root-motion data when the production rig brings it.
  const speed: Record<Gait, number> = { idle: 0, walk: 1.4, run: 3.6, sprint: 6, crouch_idle: 0, crouch_walk: 1 };
  // Seat the pistol from the hand's own shape: barrel along the knuckles, top toward the thumb, grip in the palm.
  // The knuckle joints are fixed in the hand, so any posed frame gives the same seat.
  pose("idle", 0);
  const hand = find("RightHand"), wrist = hand.getWorldPosition(new THREE.Vector3());
  const knuckles = find("RightHandMiddle1").getWorldPosition(new THREE.Vector3()).sub(wrist).normalize();
  const thumb = find("RightHandThumb1").getWorldPosition(new THREE.Vector3()).sub(wrist);
  const top = thumb.addScaledVector(knuckles, -thumb.dot(knuckles)).normalize();
  const tilt = 0.3, barrel = knuckles.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(top, Math.sin(tilt));
  const above = top.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(knuckles, -Math.sin(tilt));
  barrel.negate();
  const held = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(above, barrel), above, barrel));
  const palm = wrist.clone().addScaledVector(knuckles, 0.075).addScaledVector(new THREE.Vector3().crossVectors(knuckles, top), 0.0);
  const origin = palm.sub(grip.clone().applyQuaternion(held));
  const handScale = hand.getWorldScale(new THREE.Vector3()).x;
  const seat = {
    position: hand.worldToLocal(origin), scale: 0.5 / handScale,
    quaternion: hand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(held),
  };
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
  scene.scale.setScalar(1);

  const gun = pistol.scene;
  gun.traverse(node => { (node as THREE.Mesh).castShadow = true; });
  return { scene, clips, scale, segments, speed, gun, seat };
}

export class Character {
  readonly root = new THREE.Group();
  readonly destruction?: DestructibleBody;
  get castId() { return this.costume?.id; }
  readonly muzzle = new THREE.Object3D();
  private readonly model: THREE.Object3D;
  private readonly costume?: ReturnType<typeof attachCostume>;
  private readonly mixer: THREE.AnimationMixer;
  private readonly base = new Map<string, THREE.AnimationAction>();
  private readonly reloadAction: THREE.AnimationAction;
  private readonly hitAction: THREE.AnimationAction;
  private readonly deathAction: THREE.AnimationAction;
  private readonly bones: THREE.Object3D[];
  private readonly spine: THREE.Object3D[];
  private readonly neck: THREE.Object3D;
  private readonly arms: THREE.Object3D[][];
  private kick = 0;
  /** World height above which the player's own body is not drawn. Its shadow stays whole. */
  readonly cut = uniform(1000);
  private readonly boneScale: THREE.Vector3[] = [];
  private readonly flinchAxis = new THREE.Vector3(1, 0, 0);
  private phase = 0;
  private aim = 0;
  private crouch = 0;
  private legs = 0;
  private reverse = false;
  private overlay = 0;
  private overlayHold = 0;
  private jerk = 0;
  private flinchSize = 0;
  private headJerk = 0;
  private dead = false;
  private limp = false;
  readonly gun: THREE.Object3D;
  rotor?: THREE.Object3D;
  private readonly gunMeshes: THREE.Object3D[] = [];
  private readonly gunArt = new Map<WeaponId, THREE.Object3D>();

  constructor(private readonly kit: Kit, own = false, costume?: Awaited<ReturnType<typeof loadCostume>>,
    private readonly armory?: ReadonlyMap<WeaponId, THREE.Group>) {
    const model = this.model = clone(kit.scene);
    model.scale.setScalar(kit.scale);
    this.root.add(model);
    const find = (name: string) => model.getObjectByName(bone(name))!;
    this.bones = zones.map(zone => find(zone.bone));
    this.spine = [find("Spine"), find("Spine1"), find("Spine2")];
    this.neck = find("Neck");
    // The pistol rides the right hand bone. The source model is twice life size and the rig is in centimetres.
    const gun = this.gun = clone(kit.gun);
    gun.traverse(node => { if ((node as THREE.Mesh).isMesh) this.gunMeshes.push(node); });
    gun.getObjectByName("SpareMagazine")!.visible = false;
    gun.scale.setScalar(kit.seat.scale);
    gun.quaternion.copy(kit.seat.quaternion);
    gun.position.copy(kit.seat.position);
    this.muzzle.position.set(0, 0.09, -0.1);
    gun.add(this.muzzle);
    find("RightHand").add(gun);
    this.arms = (["Right", "Left"] as const).map(side => [find(`${side}Arm`), find(`${side}ForeArm`), find(`${side}Hand`)]);
    if (costume) {
      this.costume = attachCostume(costume, model, this.root);
      if (!own) this.destruction = new DestructibleBody(this.costume);
      model.traverse(node => { if ((node as THREE.SkinnedMesh).isSkinnedMesh) node.visible = false; });
    }
    if (own) (this.costume?.root ?? model).traverse(node => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      const swap = (source: THREE.Material) => {
        const from = source as THREE.MeshStandardMaterial, material = new THREE.MeshStandardNodeMaterial();
        material.color.copy(from.color); material.roughness = from.roughness; material.metalness = from.metalness; material.map = from.map;
        material.normalMap = from.normalMap; material.roughnessMap = from.roughnessMap; material.metalnessMap = from.metalnessMap;
        material.alphaTest = from.alphaTest; material.side = from.side; material.transparent = from.transparent;
        material.maskNode = positionWorld.y.lessThan(this.cut);
        // The shadow pass keeps the whole body. A constant mask drops the shadow, so this is a test that always passes.
        material.maskShadowNode = positionWorld.y.lessThan(1e6);
        return material;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });

    const mixer = this.mixer = new THREE.AnimationMixer(model);
    for (const set of ["", "aim_"]) for (const gait of gaits) {
      const action = mixer.clipAction(kit.clips.get(set + gait)!);
      action.setEffectiveWeight(0).play();
      action.timeScale = gait.endsWith("idle") ? 1 : 0;
      this.base.set(set + gait, action);
    }
    const masked = (name: string) => {
      const clip = kit.clips.get(name)!.clone();
      clip.tracks = clip.tracks.filter(track => upperTrack.test(track.name) && !track.name.endsWith(".scale"));
      return clip;
    };
    const once = (clip: THREE.AnimationClip) => {
      const action = mixer.clipAction(clip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      return action;
    };
    this.reloadAction = once(masked("reload"));
    const hit = THREE.AnimationUtils.makeClipAdditive(masked("hit"), 10);
    this.hitAction = once(hit);
    this.hitAction.blendMode = THREE.AdditiveAnimationBlendMode;
    this.deathAction = once(kit.clips.get("death")!);
  }

  /** Restores a living actor after a retry. */
  revive() {
    this.destruction?.reset();
    this.dead = this.limp = false;
    this.overlay = this.overlayHold = this.jerk = this.headJerk = 0;
    for (const action of [this.deathAction, this.reloadAction, this.hitAction]) action.stop();
    this.mixer.setTime(0);
    this.phase = 0;
    this.aim = this.crouch = this.legs = 0;
  }

  shoot() { if (!this.dead) this.kick = 1; }

  equip(id: WeaponId) {
    this.rotor = undefined;
    const packed = this.armory?.get(id);
    const useRigGun = id === "sidearm" && !packed;
    for (const mesh of this.gunMeshes) mesh.visible = useRigGun;
    for (const art of this.gunArt.values()) art.visible = false;
    this.muzzle.position.set(0, id === "sidearm" ? 0.09 : 0.15, id === "sidearm" ? -0.1 : -2 * weapons[id].length);
    if (useRigGun) return;
    let art = this.gunArt.get(id);
    if (!art) {
      art = packed?.clone() ?? createWeaponArt(id);
      art.scale.setScalar(2);
      art.position.copy(grip).multiplyScalar(2);
      this.gun.add(art);
      this.gunArt.set(id, art);
    }
    art.visible = true;
    this.rotor = art.getObjectByName("rotor");
    const socket = art.getObjectByName("court-muzzle");
    if (socket) this.muzzle.position.copy(socket.position).multiplyScalar(2).add(art.position);
  }

  reload(duration: number) {
    if (this.dead) return;
    this.reloadAction.reset().setEffectiveWeight(overlayWeight).play();
    this.reloadAction.timeScale = this.reloadAction.getClip().duration / duration;
    this.overlay = 1; this.overlayHold = duration - 0.2;
  }

  /** A hit pushes the chest along the round's path and plays the short authored recoil on top. */
  flinch(zone: Zone, dir: V3) {
    this.flinchAxis.set(dir.z, 0, -dir.x).normalize();
    this.flinchSize = { head: 0.05, chest: 0.16, pelvis: 0.16, arm: 0.08, leg: 0.06 }[zone];
    this.headJerk = zone === "head" ? 0.45 : 0.12;
    this.jerk = Math.min(1.3, this.jerk + 0.9);
    this.hitAction.reset().setEffectiveWeight(0.8).play();
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.reloadAction.stop();
    this.deathAction.reset().setEffectiveWeight(overlayWeight * 4).fadeIn(0.08).play();
    // A defeat mid-stride keeps a little of the body's motion in the first frames of the fall.
    this.deathAction.timeScale = 1.15;
  }

  update(dt: number, view: ActorView) {
    const { kit, base } = this;
    if (!this.limp) {
      // Legs turn toward travel and the spine twists back, so strafing and backing up keep the aim on target.
      const speed = Math.hypot(view.vx, view.vz), sin = Math.sin(view.yaw), cos = Math.cos(view.yaw);
      const forward = -view.vx * sin - view.vz * cos, right = view.vx * cos - view.vz * sin;
      let offset = speed > 0.3 ? Math.atan2(-right, forward) : 0;
      if (speed > 0.3) {
        if (Math.abs(offset) > (this.reverse ? 1.3 : 1.85)) { this.reverse = true; offset = wrap(offset + Math.PI); } else this.reverse = false;
      }
      this.legs = this.dead ? this.legs : damp(this.legs, offset, 10, dt);
      this.aim = damp(this.aim, view.aim ? 1 : 0, 9, dt);
      this.crouch = damp(this.crouch, view.crouched ? 1 : 0, 9, dt);

      // Idle gives way to the gait whose authored ground speed brackets the actor's speed.
      const moving = ramp(speed, 0.15, 0.7), s = kit.speed;
      const jog = ramp(speed, s.walk, s.run), dash = ramp(speed, s.run * 1.15, s.sprint);
      const stand = { idle: 1 - moving, walk: moving * (1 - jog), run: moving * jog * (1 - dash), sprint: moving * jog * dash };
      const low = { crouch_idle: 1 - moving, crouch_walk: moving };
      const weights = {} as Record<Gait, number>;
      let stride = 0, total = 0;
      for (const gait of gaits) {
        const weight = weights[gait] = (gait in stand ? stand[gait as keyof typeof stand] * (1 - this.crouch) : low[gait as keyof typeof low] * this.crouch);
        if (s[gait]) { stride += weight * s[gait] * kit.clips.get(gait)!.duration; total += weight; }
      }
      // One phase advances by distance over stride, so feet hold the ground at any speed.
      if (total > 0.001) this.phase = (this.phase + Math.min(2.6 * dt, speed * dt / (stride / total)) * (this.reverse ? -1 : 1) + 1) % 1;
      for (const set of ["", "aim_"]) for (const gait of gaits) {
        const action = base.get(set + gait)!;
        action.setEffectiveWeight(this.dead ? 0 : weights[gait] * (set ? this.aim : 1 - this.aim));
        if (s[gait]) action.time = this.phase * action.getClip().duration;
      }
      if (!this.dead) {
        this.overlayHold -= dt;
        if (this.overlayHold <= 0) this.overlay = Math.max(0, this.overlay - dt / 0.25);
        this.reloadAction.setEffectiveWeight(this.reloadAction.isRunning() || this.reloadAction.paused ? overlayWeight * this.overlay : 0);
      }

      this.root.position.set(view.x, view.y, view.z);
      this.root.rotation.y = view.yaw + Math.PI + (this.dead ? 0 : this.legs);
      this.mixer.update(dt);

      if (!this.dead) {
        const twist = -this.legs / 3, lift = view.pitch * this.aim * 0.45 / 3;
        const side = v.set(Math.cos(view.yaw), 0, -Math.sin(view.yaw));
        for (const part of this.spine) { turn(part, up, twist); turn(part, side, lift); }
        this.kick *= Math.exp(-11 * dt);
        const weight = this.aim * (1 - this.overlay);
        if (weight > 0.01) this.present(view, weight);
      }
      this.jerk = Math.max(0, this.jerk - 4.5 * dt);
      if (this.jerk > 0.01) {
        const push = this.flinchSize * this.jerk;
        turn(this.spine[1], this.flinchAxis, push * 0.5);
        turn(this.spine[2], this.flinchAxis, push * 0.5);
        turn(this.neck, this.flinchAxis, this.headJerk * this.jerk);
      }
    }
    this.root.updateMatrixWorld(true);
    this.updateCostume();
  }

  private updateCostume() {
    this.costume?.update();
    this.destruction?.followCuts();
    const wrist = this.costume?.rightHand;
    if (wrist) {
      this.gun.parent!.worldToLocal(wrist.getWorldPosition(v));
      this.gun.position.copy(this.kit.seat.position).add(v);
    }
  }

  /** Brings the pistol up to the eye line along the aim, both hands on it. The authored clips only carry it at the chest. */
  private present(view: ActorView, weight: number) {
    const [right, left] = this.arms, cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    const pitch = view.pitch + this.kick * 0.22, cp = Math.cos(pitch);
    const line = new THREE.Vector3(-sy * cp, Math.sin(pitch), -cy * cp), side = new THREE.Vector3(cy, 0, -sy);
    const over = new THREE.Vector3().crossVectors(side, line);
    const held = new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(side, over, line.clone().negate()));
    const eye = this.neck.getWorldPosition(new THREE.Vector3());
    const hold = eye.addScaledVector(up, 0.07).addScaledVector(line, 0.47 - this.kick * 0.05).addScaledVector(side, 0.03);
    // The wrist sits where the seated pistol puts its grip on the hold point.
    const turnTo = held.clone().multiply(q.copy(this.kit.seat.quaternion).invert());
    const hand = right[2], reachScale = hand.getWorldScale(v2).x;
    const wrist = hold.clone().sub(grip.clone().applyQuaternion(held)).sub(v.copy(this.kit.seat.position).multiplyScalar(reachScale).applyQuaternion(turnTo));
    reach(right[0], right[1], hand, wrist, new THREE.Vector3(0, -1, 0).addScaledVector(side, 0.55), weight);
    hand.parent!.getWorldQuaternion(q);
    hand.quaternion.slerp(q.invert().multiply(turnTo), weight);
    const support = hold.clone().addScaledVector(side, -0.055).addScaledVector(over, -0.05).addScaledVector(line, -0.085);
    reach(left[0], left[1], left[2], support, new THREE.Vector3(0, -1, 0).addScaledVector(side, -0.7), weight);
  }

  /** Sends the animated hit-zone bones to the simulation. */
  writePose(sim: CombatSim, actor = 0) {
    for (const [i, part] of this.bones.entries()) {
      part.matrixWorld.decompose(v, q, v2);
      if (!this.boneScale[i]) this.boneScale[i] = v2.clone();
      sim.poseLink(i, v.x, v.y, v.z, q.x, q.y, q.z, q.w, actor);
    }
  }

  /** Takes the bones from the settling ragdoll. Bones between links keep their last animated pose. */
  readRagdoll(sim: CombatSim, alpha: number, actor = 0) {
    this.limp = true;
    const { previous: a, current: b } = sim.rigAt(actor);
    for (const [i, part] of this.bones.entries()) {
      const o = i * 7;
      v.set(a[o], a[o + 1], a[o + 2]).lerp(v2.set(b[o], b[o + 1], b[o + 2]), alpha);
      q.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6]).slerp(q2.set(b[o + 3], b[o + 4], b[o + 5], b[o + 6]), alpha);
      part.parent!.updateWorldMatrix(true, false);
      m.compose(v, q, this.boneScale[i] ?? one).premultiply(m2.copy(part.parent!.matrixWorld).invert());
      m.decompose(part.position, part.quaternion, v2);
    }
    this.root.updateMatrixWorld(true);
    this.updateCostume();
  }
}
