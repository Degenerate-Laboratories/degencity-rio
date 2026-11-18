import * as T from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { previewActions, rigUrl } from "../../content/animation-review/clips";
import type { GymSimulation } from "../../sim/gym";

const actions = ["idle", "walk", "sprint", "crouch", "crouch-walk"] as const;
type Action = typeof actions[number];

export async function loadCourtActors(scene: T.Scene) {
  const loader = new GLTFLoader();
  const clips = await Promise.all(actions.map(async name => {
    const clip = (await loader.loadAsync(previewActions[name].url)).animations[0];
    const pelvis = clip.tracks.find(track => track.name === "pelvis.position");
    if (pelvis) {
      for (let n = 0; n < pelvis.times.length; n++) {
        pelvis.values[n * 3] = pelvis.values[0];
        pelvis.values[n * 3 + 1] = pelvis.values[1];
      }
    }
    return clip;
  }));
  const template = (await loader.loadAsync(rigUrl)).scene;
  const size = new T.Box3().setFromObject(template);
  const scale = 1.76 / (size.max.y - size.min.y);
  const cast = [0x50bcbe, 0xfa8154, 0xd4a155].map((color, index) => {
    const rig = index ? clone(template) : template;
    const group = new T.Group();
    rig.scale.setScalar(scale);
    rig.position.y = -size.min.y * scale;
    group.add(rig);
    scene.add(group);
    const tint = new T.MeshStandardMaterial({ color, roughness: 0.7 });
    const original = new Set<T.Material>();
    rig.traverse(part => {
      if (part instanceof T.SkinnedMesh) {
        for (const material of [part.material].flat()) original.add(material);
        part.material = tint;
        part.castShadow = true;
        part.frustumCulled = false;
      }
    });
    const mixer = new T.AnimationMixer(rig);
    const motion = clips.map(clip => mixer.clipAction(clip));
    let previous = -1;
    const head = rig.getObjectByName("Head")!;
    const hand = rig.getObjectByName("hand_r")!;
    const elbow = rig.getObjectByName("lowerarm_r")!;
    const shoulder = rig.getObjectByName("upperarm_r")!;
    const gun = new T.Group();
    const alloy = new T.MeshStandardMaterial({ color: 0x253a46, metalness: 0.52, roughness: 0.36 });
    const top = new T.Mesh(new T.BoxGeometry(0.086, 0.083, 0.29), alloy);
    top.position.set(0, 0.055, -0.08);
    const grip = new T.Mesh(new T.BoxGeometry(0.068, 0.14, 0.08), alloy);
    const flash = new T.Mesh(new T.OctahedronGeometry(0.085), new T.MeshBasicMaterial({color: 0xffdc75}));
    gun.add(top, grip, flash);
    scene.add(gun);
    const a = new T.Vector3(), b = new T.Vector3(), local = new T.Vector3();
    const correction = new T.Quaternion(), parentRotation = new T.Quaternion();
    function pointBone(bone: T.Object3D, child: T.Object3D, direction: T.Vector3) {
      bone.getWorldPosition(a);
      child.getWorldPosition(b);
      bone.parent!.getWorldQuaternion(parentRotation).invert();
      b.sub(a).normalize().applyQuaternion(parentRotation);
      local.copy(direction).applyQuaternion(parentRotation);
      correction.setFromUnitVectors(b, local);
      bone.quaternion.premultiply(correction);
    }
    return { group, gun, mixer, rig, original,
      update(mode: Action, dt: number, yaw: number, pitch: number, fp: boolean, armed: boolean, long: boolean, fired: boolean, hit: boolean) {
        const next = actions.indexOf(mode);
        if (next !== previous) {
          if (previous >= 0) motion[previous].fadeOut(0.12);
          motion[next].reset().fadeIn(0.12).play();
          previous = next;
        }
        mixer.update(dt);
        group.rotation.y = yaw + Math.PI;
        head.scale.setScalar(fp ? 0.001 : 1);
        tint.emissive.setHex(hit ? 0xab441e : 0);
        gun.visible = group.visible && armed;
        if (!gun.visible) return;
        const direction = new T.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
        pointBone(shoulder, elbow, direction.clone().add(new T.Vector3(0, -0.52, 0)).normalize());
        pointBone(elbow, hand, direction.clone().add(new T.Vector3(0, 0.16, 0)).normalize());
        hand.getWorldPosition(gun.position);
        gun.rotation.set(pitch, yaw, 0, "YXZ");
        top.scale.z = long ? 2.15 : 1;
        top.position.z = long ? -0.2 : -0.08;
        flash.position.set(0, 0.055, long ? -0.55 : -0.25);
        flash.visible = fired;
      }
    };
  });
  const spark = new T.Mesh(new T.IcosahedronGeometry(0.085), new T.MeshBasicMaterial({ color: 0xffcf64 }));
  scene.add(spark);
  return {
    update(sim: GymSimulation, dt: number, yaw: number, pitch: number, fp: boolean) {
      const feet = sim.playerPoint;
      const player = cast[0];
      player.group.visible = !sim.driving;
      player.group.position.set(feet.x, feet.y, feet.z);
      const moving = sim.playerSpeed > 0.25;
      const pose = sim.isCrouched ? (moving ? "crouch-walk" : "crouch") : moving ? (sim.playerSpeed > 4.5 ? "sprint" : "walk") : "idle";
      player.update(pose, dt, yaw, pitch, fp, !sim.holstered, Boolean(sim.weapon), sim.flash > 0, sim.incoming > 0);
      for (const [i, enemy] of sim.enemies.entries()) {
        const actor = cast[i + 1];
        actor.group.position.set(enemy.x, 0, enemy.z);
        actor.group.rotation.z = enemy.flash ? 0.15 : 0;
        const facing = Math.atan2(enemy.x - feet.x, enemy.z - feet.z);
        actor.update(enemy.hp === 0 ? "crouch" : enemy.alert ? "walk" : "idle", dt, facing, -0.04, false, enemy.hp > 0, false, enemy.alert && enemy.delay > 2.58 && sim.incoming > 0, enemy.flash > 0);
      }
      spark.visible = Boolean(sim.impact && sim.flash > 0);
      if (sim.impact) spark.position.copy(sim.impact);
    },
    dispose() {
      for (const actor of cast) {
        actor.mixer.stopAllAction();
        actor.mixer.uncacheRoot(actor.rig);
        actor.rig.traverse(part => { if (part instanceof T.SkinnedMesh) part.skeleton.dispose(); });
      }
      for (const material of cast[0].original) {
        for (const value of Object.values(material)) if (value instanceof T.Texture) value.dispose();
        material.dispose();
      }
    }
  };
}
