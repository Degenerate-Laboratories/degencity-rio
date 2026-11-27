import * as T from "three/webgpu";
import {loadModel} from "../gyms/combat/assets";

const urls = import.meta.glob<string>("./assets/crowd/*.rioped", { eager: true, import: "default", query: "?url" });
type Gait = "idle" | "walk" | "jog";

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
  return {root, clips, dispose:asset.dispose, bone:(name:string)=>asset.vrm.humanoid.getRawBoneNode(name as import("@pixiv/three-vrm").VRMHumanBoneName)};
}

export async function loadStreetActor(id: string, signal: AbortSignal) {
  const {root, clips, dispose, bone} = await loadSkin(id,signal);
  const mixer = new T.AnimationMixer(root);
  root.traverse(node => { if ((node as T.Mesh).isMesh) { node.castShadow = node.receiveShadow = true; node.frustumCulled = false; } });
  let gait: Gait | undefined, action: T.AnimationAction | undefined;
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
    /** A frightened walker, posed over its idle clip: crouched with its arms over its head, hands raised, or holding a phone up to film. */
    react(pose:"cower"|"handsUp"|"film") {
      if(pose==="cower"){
        root.position.y-=.42;root.updateWorldMatrix(true,true);
        const chest=bone("chest")??bone("spine");if(chest){chest.rotateX(.55);chest.updateWorldMatrix(false,true);}
        for(const [side,x] of [["left",1],["right",-1]] as const){
          point(side+"UpperLeg",side+"LowerLeg",x*.12,-1,.35);
          point(side+"LowerLeg",side+"Foot",0,-.15,-1);
          point(side+"UpperArm",side+"LowerArm",x*.35,.55,.75);
          point(side+"LowerArm",side+"Hand",-x*.8,.45,-.2);
        }
      } else if(pose==="handsUp"){
        for(const [side,x] of [["left",1],["right",-1]] as const){
          point(side+"UpperArm",side+"LowerArm",x*.9,.45,.1);
          point(side+"LowerArm",side+"Hand",x*.1,1,.05);
        }
      } else {
        point("rightUpperArm","rightLowerArm",-.25,-.35,.9);
        point("rightLowerArm","rightHand",.35,.75,.55);
      }
    },
    dance(time:number) {
      const hips=bone("hips"),chest=bone("chest");
      if(hips)hips.position.y+=Math.abs(Math.sin(time*2.1))*.032/(hips.parent!.getWorldScale(dir).y||1);
      if(chest)chest.rotateZ(.09*Math.sin(time*2.1));
    },
    play(name: Gait, speed: number, phase = 0) {
      if (!clips.length) return;
      if (gait !== name) {
        const clip = clips.find(c => c.name === name)!;
        const next = mixer.clipAction(clip).reset().play();
        next.time = phase % clip.duration;
        if (action) next.crossFadeFrom(action, 0.18, false);
        action = next; gait = name;
      }
      action!.setEffectiveTimeScale(speed);
    },
    update(dt: number) { mixer.update(dt); },
    dispose() { mixer.stopAllAction(); mixer.uncacheRoot(root); dispose(); },
  };
}

