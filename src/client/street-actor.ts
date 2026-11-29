import * as T from "three/webgpu";
import {loadModel} from "../gyms/combat/assets";
import {crowdClips} from "./crowd-clips";

/** Transitions: each plays once from its start and holds its last frame until the next clip takes over. */
const once = new Set(["dive", "rise", "ducking", "hit", "hit2", "hit3", "punch"]);
const urls = import.meta.glob<string>("./assets/crowd/*.rioped", { eager: true, import: "default", query: "?url" });

async function loadSkin(id: string, signal: AbortSignal) {
  if (id === "lia") {
    // The story passenger is the original approved Lia already shipped with the combat gym.
    const {VRMUtils} = await import("@pixiv/three-vrm");
    const {scene:root, parser} = await loadModel("lia");
    const dispose = () => {root.removeFromParent(); VRMUtils.deepDispose(root);};
    if (signal.aborted) {dispose(); signal.throwIfAborted();}
    const names = parser.json.extras.humanoid as Record<string,string>;
    return {root, clips:[] as T.AnimationClip[], dispose, bone:(role:string) =>
      names[role] ? root.getObjectByName(T.PropertyBinding.sanitizeNodeName(names[role])) ?? null : null};
  }
  const path = urls[`./assets/crowd/${id}.rioped`];
  if (!path) throw Error("Unknown street character " + id);
  const {loadCastMember}=await import("./cast");
  const asset = await loadCastMember(new URL(path, document.baseURI), signal);
  const root = asset.vrm.scene;
  const clips = asset.animations;
  if (!["idle", "walk", "jog"].every(name => clips.some(c => c.name === name))) {
    asset.dispose(); throw Error("Incomplete street animation for " + id);
  }
  // The skin is still in its rest pose here, which the Mixamo retarget needs.
  const extra = await crowdClips(id, asset.vrm).catch(e => {console.warn("Crowd clips unavailable", e); return [];});
  return {root, clips:[...clips, ...extra], dispose:asset.dispose, bone:(name:string)=>asset.vrm.humanoid.getRawBoneNode(name as import("@pixiv/three-vrm").VRMHumanBoneName)};
}

export async function loadStreetActor(id: string, signal: AbortSignal) {
  const {root, clips, dispose, bone} = await loadSkin(id,signal);
  const mixer = new T.AnimationMixer(root);
  root.traverse(node => { if ((node as T.Mesh).isMesh) { node.castShadow = node.receiveShadow = true; node.frustumCulled = false; } });
  let held: T.Object3D | undefined;
  const grip=new T.Vector3(), support=new T.Vector3(), up=new T.Vector3(), side=new T.Vector3(), basis=new T.Matrix4(), inv=new T.Quaternion();
  let gait: string | undefined, action: T.AnimationAction | undefined;
  const dir=new T.Vector3(), target=new T.Vector3(), rotation=new T.Quaternion(), parent=new T.Quaternion();
  function point(role:string,end:string,x:number,y:number,z:number) {
    const a=bone(role),b=bone(end);if(!a || !b)return;
    dir.copy(b.getWorldPosition(target)).sub(a.getWorldPosition(target)).normalize();
    target.set(x,y,z).normalize().applyQuaternion(root.getWorldQuaternion(parent));
    rotation.setFromUnitVectors(dir,target).multiply(a.getWorldQuaternion(parent));
    a.quaternion.copy(a.parent!.getWorldQuaternion(parent).invert().multiply(rotation));
    a.updateWorldMatrix(false,true);
  }
  return { root, id, bone,
    seat() {
      for(const side of ["left","right"]) {
        point(side+"UpperLeg",side+"LowerLeg",0,-.2,1);
        point(side+"LowerLeg",side+"Foot",0,-1,-.3);
        point(side+"UpperArm",side+"LowerArm",side==="left"?.18:-.18,-.8,.6);
        point(side+"LowerArm",side+"Hand",0,.25,1);
      }
    },
    /** Carry a rifle: kept in the right hand, its barrel toward the left (the Mixamo rifle clips hold it with both). */
    hold(model: T.Object3D) { held = model; root.add(model); },
    /** Put the held rifle in the hands after the pose is final; hidden once the carrier is down. */
    place(alive: boolean) {
      if (!held) return;
      const r = bone("rightHand"), l = bone("leftHand");
      held.visible = alive && !!r && !!l;
      if (!held.visible) return;
      r!.getWorldPosition(grip); l!.getWorldPosition(support);
      const z = support.sub(grip).normalize().negate();
      up.set(0, 1, 0).addScaledVector(z, -z.y).normalize(); side.crossVectors(up, z);
      held.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, z)).premultiply(root.getWorldQuaternion(inv).invert());
      held.position.copy(root.worldToLocal(grip));
    },
    /** A walker filming on its phone: the right arm raised over the texting clip. */
    film() {
      point("rightUpperArm","rightLowerArm",-.25,-.35,.9);
      point("rightLowerArm","rightHand",.35,.75,.55);
    },
    /** Play a baked gait or a Mixamo crowd clip by name; an unknown name plays idle. `phase` offsets a looping clip. */
    play(name: string, speed: number, phase = 0) {
      if (!clips.length) return;
      if (gait !== name) {
        const clip = clips.find(c => c.name === name) ?? clips.find(c => c.name === "idle")!, single = once.has(name);
        const next = mixer.clipAction(clip).reset();
        next.setLoop(single ? T.LoopOnce : T.LoopRepeat, Infinity).clampWhenFinished = single;
        next.play().time = single ? 0 : phase % clip.duration;
        if (action) next.crossFadeFrom(action, 0.18, false);
        action = next; gait = name;
      }
      action!.setEffectiveTimeScale(speed);
    },
    update(dt: number) { mixer.update(dt); },
    dispose() { mixer.stopAllAction(); mixer.uncacheRoot(root); dispose(); },
  };
}

