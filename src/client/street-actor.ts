import * as T from "three/webgpu";
import {assetUrl,loadModel} from "../gyms/combat/assets";
import {crowdClips} from "./crowd-clips";
import {isSeatedClip,seatedClip} from "./seated-clip";
import {downloadCast} from "./cast-download";

/** Transitions: each plays once from its start and holds its last frame until the next clip takes over. */
const once = new Set(["dive", "rise", "ducking", "hit2", "hit3", "jab", "cross", "hookL", "hookR", "upper", "upperL", "jabCross",
  "headL", "headR", "headS", "headBig", "gut", "gutBig", "body", "kidney", "blockHigh", "blockBody", "ko", "liver", "getUp"]);
// A fist: each finger's joints curled toward the palm (VRM normalized: about z), the thumb folded across.
const curl = [["Index", 75, 95, 60], ["Middle", 80, 95, 60], ["Ring", 85, 95, 60], ["Little", 90, 95, 60]] as const;
// Biel (gilvan-30) and Sorriso (faisca) play in the gang route's scenes, so they ship. Davi at 19 ships as his face rig.
const urls = import.meta.glob<string>(["./assets/crowd/*.rioped","!./assets/crowd/davi-19.rioped"], { eager: true, import: "default", query: "?url" });

export function hasFaceRig(id: string) {
  return !!urls[`./assets/crowd/${id}.face.rioped`];
}

// Keep packed models through a checkpoint retry. Each actor still owns its rig and textures.
const warmed=new Map<string,ArrayBuffer>();
const warmLimit=32;
export type CastSkin=string|readonly [id:string,face:boolean];
function shippedSkin(id:string,face=false) {
  const portrait=urls[`./assets/crowd/${id}.face.rioped`];
  return (face&&portrait)||urls[`./assets/crowd/${id}.rioped`]||portrait;
}

export function warmMissionCast(skins:readonly CastSkin[],signal:AbortSignal) {
  const queue=skins.filter(skin=>!warmed.has(typeof skin==="string"?shippedSkin(skin):shippedSkin(...skin)));
  if(!queue.length)return;
  const worker=async()=>{
    for(let skin=queue.shift();skin&&!signal.aborted;skin=queue.shift()){
      if(typeof skin==="string")await warmStreetSkin(skin,signal);
      else await warmStreetSkin(skin[0],signal,skin[1]);
    }
  };
  return Promise.all(Array.from({length:Math.min(3,queue.length)},worker));
}

async function warmStreetSkin(id:string,signal:AbortSignal,face=false){
  const path=shippedSkin(id,face);
  if(!path)throw Error("Unknown mission character "+id);
  const packed=warmed.get(path)??await downloadCast(new URL(path,document.baseURI),signal);
  signal.throwIfAborted();
  warmed.delete(path);warmed.set(path,packed);
  if(warmed.size>warmLimit)warmed.delete(warmed.keys().next().value!);
}

async function loadSkin(id: string, signal: AbortSignal, face = false) {
  if (id === "lia") {
    // The story passenger is the original approved Lia already shipped with the combat gym.
    const {VRMUtils} = await import("@pixiv/three-vrm");
    const bytes=await downloadCast(new URL(assetUrl("models/lia.glb"),document.baseURI),signal);
    const {scene:root, parser} = await loadModel("lia",bytes);
    const dispose = () => {root.removeFromParent(); VRMUtils.deepDispose(root);};
    if (signal.aborted) {dispose(); signal.throwIfAborted();}
    const names = parser.json.extras.humanoid as Record<string,string>;
    return {root, clips:[] as T.AnimationClip[], dispose, bone:(role:string) =>
      names[role] ? root.getObjectByName(T.PropertyBinding.sanitizeNodeName(names[role])) ?? null : null};
  }
  const base = `./assets/crowd/${id}.rioped`;
  const path = shippedSkin(id,face) || (import.meta.env.DEV ? (await import("./archived-cast")).archived[base] : undefined);
  if (!path) throw Error("Unknown street character " + id);
  const {loadCastMember}=await import("./cast");
  // A failed speaking model retries the same rig, so a scene never opens on a static face.
  const url=new URL(path,document.baseURI);
  const asset = await loadCastMember(url,signal,warmed.get(path)).catch(error=>{
    if(!signal.aborted)warmed.delete(path);
    throw error;
  });
  if (!["idle", "walk", "jog"].every(name => asset.animations.some(c => c.name === name))) {
    asset.dispose(); throw Error("Incomplete street animation for " + id);
  }
  const root = asset.vrm.scene;
  const clips = asset.animations;
  // The skin is still in its rest pose here, which the Mixamo retarget needs.
  const extra = await crowdClips(path, asset.vrm).catch(e => {console.warn("Crowd clips unavailable", e); return [];});
  if(signal.aborted){asset.dispose();signal.throwIfAborted();}
  mitten(asset.vrm);
  return {root, vrm:asset.vrm, clips:[...clips, ...extra], dispose:asset.dispose, fists:fists(asset.vrm), bone:(name:string)=>asset.vrm.humanoid.getRawBoneNode(name as import("@pixiv/three-vrm").VRMHumanBoneName)};
}

/**
 * Skins rigged with a middle finger only, the rest of each hand weighted to the wrist: all the skin past the knuckles
 * (however little of it the wrist held) goes onto the middle finger's joints, so the fingers close together as one into
 * a fist. The thumb, the hand's skin furthest out to one side well short of the knuckles, stays.
 */
function mitten(vrm: import("@pixiv/three-vrm").VRM) {
  const raw = (name: string) => vrm.humanoid.getRawBoneNode(name as import("@pixiv/three-vrm").VRMHumanBoneName);
  vrm.scene.traverse(node => {
    const mesh = node as T.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const {skeleton} = mesh, index = mesh.geometry.attributes.skinIndex, weight = mesh.geometry.attributes.skinWeight, position = mesh.geometry.attributes.position;
    for (const side of ["left", "right"]) {
      if (raw(side + "IndexProximal")) continue;
      const bones = ["Hand", "MiddleProximal", "MiddleIntermediate", "MiddleDistal"].map(n => skeleton.bones.indexOf(raw(side + n) as T.Bone));
      if (bones.some(i => i < 0)) continue;
      const at = bones.map(i => new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert()));
      const axis = at[1].clone().sub(at[0]), reach = axis.length(), along = at.map(p => p.clone().sub(at[0]).dot(axis) / reach / reach);
      // Each vertex on the hand: its slot, how far toward the knuckles (1 at the middle one) and its offset across.
      const skin: {i: number; k: number; t: number; off: T.Vector3}[] = [], thumb = new T.Vector3();
      for (let i = 0; i < position.count; i++) for (let k = 0; k < 4; k++) {
        if (index.getComponent(i, k) !== bones[0] || weight.getComponent(i, k) < .01) continue;
        const v = new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).sub(at[0]), t = v.dot(axis) / reach / reach;
        skin.push({i, k, t, off: v.addScaledVector(axis, -t).divideScalar(reach)});
        if (weight.getComponent(i, k) >= .5 && t > .6 && t < .95 && v.length() > .35) thumb.add(v);
      }
      thumb.normalize();
      for (const {i, k, t, off} of skin) {
        if (t < .92 || t < 1 && off.dot(thumb) > .45) continue;
        // Shared between the two bones either side of the nearest knuckle, where a slot is free, so no skin tears there.
        const j = t < (1 + along[2]) / 2 ? 1 : t < (along[2] + along[3]) / 2 ? 2 : 3, u = Math.min(1, Math.max(0, (t - along[j] + .08) / .16));
        const w = weight.getComponent(i, k), free = [0, 1, 2, 3].find(n => n !== k && weight.getComponent(i, n) === 0);
        if (free === undefined) index.setComponent(i, k, bones[u < .5 ? j - 1 : j]);
        else { index.setComponent(i, k, bones[j - 1]); weight.setComponent(i, k, w * (1 - u)); index.setComponent(i, free, bones[j]); weight.setComponent(i, free, w * u); }
      }
      // Skinning sums the bones in world space: weights short of 1 by a hair pull a vertex toward the world's origin,
      // kilometres off here, into a spike. Each one touched sums to 1 again.
      for (const i of new Set(skin.map(s => s.i))) {
        const sum = [0, 1, 2, 3].reduce((a, n) => a + weight.getComponent(i, n), 0);
        if (sum > 0) for (let n = 0; n < 4; n++) weight.setComponent(i, n, weight.getComponent(i, n) / sum);
      }
      index.needsUpdate = weight.needsUpdate = true;
    }
  });
}

/** Each finger bone the skin has, at rest and curled into a fist (the crowd clips carry no fingers). */
function fists(vrm: import("@pixiv/three-vrm").VRM) {
  // As crowd-clips.ts: raw = parentRest⁻¹ · normalized · parentRest · boneRest; VRM 0 skins are mirrored in x and z.
  const rig = (vrm.humanoid as unknown as {_normalizedHumanBones:{_parentWorldRotations:Record<string,T.Quaternion>;_boneRotations:Record<string,T.Quaternion>}})._normalizedHumanBones;
  const flip = vrm.meta?.metaVersion === "0" ? -1 : 1, out: {bone: T.Object3D; rest: T.Quaternion; fist: T.Quaternion}[] = [];
  const add = (name: string, axis: T.Vector3, deg: number) => {
    const bone = vrm.humanoid.getRawBoneNode(name as import("@pixiv/three-vrm").VRMHumanBoneName), parent = rig._parentWorldRotations[name];
    if (!bone || !parent) return;
    const q = new T.Quaternion().setFromAxisAngle(axis, deg * Math.PI / 180); q.x *= flip; q.z *= flip;
    out.push({bone, rest: bone.quaternion.clone(), fist: q.multiply(parent).premultiply(parent.clone().invert()).multiply(rig._boneRotations[name])});
  };
  for (const [side, s] of [["left", -1], ["right", 1]] as const) {
    // A mitten (no index finger, see mitten()) has its middle finger's joints a centimetre apart at the knuckle: curled
    // joint by joint the whole hand turns on that one point and spikes back over itself, so it folds there once. Its
    // fold runs the other way round z from a jointed finger's curl: measured on the skins, that one takes the tips into
    // the palm as the jointed fists do.
    const mitt = !vrm.humanoid.getRawBoneNode((side + "IndexProximal") as import("@pixiv/three-vrm").VRMHumanBoneName);
    for (const [finger, ...deg] of curl) ["Proximal", "Intermediate", "Distal"].forEach((j, i) => add(side + finger + j, new T.Vector3(0, 0, 1), s * (mitt ? [-130, 0, 0][i] : deg[i])));
    add(side + "ThumbProximal", new T.Vector3(0, 1, 0), -s * 35); add(side + "ThumbDistal", new T.Vector3(0, 1, 0), -s * 45);
  }
  return out;
}

/** `face` asks for the skin whose face moves, where the person has one. */
export async function loadStreetActor(id: string, signal: AbortSignal, face = false) {
  const {root, vrm, clips, dispose, bone, fists: fingers = []} = await loadSkin(id,signal,face);
  const mixer = new T.AnimationMixer(root);
  root.traverse(node => { if ((node as T.Mesh).isMesh) { node.castShadow = node.receiveShadow = true; node.frustumCulled = false; } });
  function findClip(name:string){
    let clip=clips.find(c=>c.name===name);
    if(!clip&&vrm&&isSeatedClip(name)){
      clip=seatedClip(vrm,name);
      clips.push(clip);
    }
    return clip;
  }
  let held: T.Object3D | undefined;
  const grip=new T.Vector3(), support=new T.Vector3(), up=new T.Vector3(), side=new T.Vector3(), basis=new T.Matrix4(), inv=new T.Quaternion();
  let gait: string | undefined, action: T.AnimationAction | undefined, playing: number | undefined, clenched = false;
  const twins = new Map<T.AnimationClip, T.AnimationClip>();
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
    /** The VRM behind the skin, for its expressions and eyes; the story passenger has none. */
    vrm,
    /** Whether the skin has a clip of this name. */
    has: (name: string) => !!findClip(name),
    /** Whether its hands close: a skin with no finger joints at all only opens them, and so does not box. */
    clenches: fingers.length > 0,
    /** Seated: hands on a wheel or handlebars, or (table) forearms resting on a table in front. */
    seat(table: boolean | "armchair" = false) {
      for(const side of ["left","right"]) {
        const out = side==="left" ? 1 : -1;
        point(side+"UpperLeg",side+"LowerLeg",0,-.2,1);
        point(side+"LowerLeg",side+"Foot",0,-1,-.3);
        if (table === "armchair") {
          point(side+"UpperArm",side+"LowerArm",out*.52,-.84,.16);
          point(side+"LowerArm",side+"Hand",-out*.2,-.14,1);
        } else if (table) {
          point(side+"UpperArm",side+"LowerArm",out*.1,-.9,.38);
          point(side+"LowerArm",side+"Hand",-out*.28,-.08,1);
        } else {
          point(side+"UpperArm",side+"LowerArm",out*.18,-.8,.6);
          point(side+"LowerArm",side+"Hand",0,.25,1);
        }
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
    /** Both wrists stay together. Léo can still hold his hands out to Luana. */
    cuffed(pose: "behind" | "front" | "reach") {
      const reaching = pose === "reach";
      for(const side of ["left","right"]){
        const out=side==="left"?1:-1;
        if(pose==="behind"){
          point(side+"UpperArm",side+"LowerArm",out*.08,-.86,-.50);
          point(side+"LowerArm",side+"Hand",-out*.80,-.45,-.10);
        }else{
          point(side+"UpperArm",side+"LowerArm",out*.1,reaching?-.48:-.95,reaching?.86:.2);
          point(side+"LowerArm",side+"Hand",-out*.52,reaching?.12:.37,.81);
        }
      }
    },
    /** A walker filming on its phone: the right arm raised over the texting clip. */
    film() {
      point("rightUpperArm","rightLowerArm",-.25,-.35,.9);
      point("rightLowerArm","rightHand",.35,.75,.55);
    },
    /** Fists clenched, after the mixer each frame (a gait clip fading out still moves fingers), or hands open again. */
    fist(on: boolean) {
      if (!on && !clenched) return;
      clenched = on;
      for (const f of fingers) f.bone.quaternion.copy(on ? f.fist : f.rest);
    },
    /** Play a baked gait or a Mixamo crowd clip by name; an unknown name plays idle. `phase` offsets a looping clip; a new `key` replays a one-shot. */
    play(name: string, speed: number, phase = 0, key?: number) {
      if (!clips.length) return;
      if (gait !== name || playing !== key) {
        playing = key;
        let clip = findClip(name) ?? findClip("idle")!;
        const single = once.has(name);
        // The same clip again (a second jab, a second blow to the gut) plays on its twin, which can fade in from it.
        if (action?.getClip() === clip) { if (!twins.has(clip)) twins.set(clip, Object.assign(clip.clone(), {name: clip.name + "B"})); clip = twins.get(clip)!; }
        const next = mixer.clipAction(clip).reset();
        next.setLoop(single ? T.LoopOnce : T.LoopRepeat, Infinity).clampWhenFinished = single;
        next.play().time = single ? 0 : phase % clip.duration;
        if (action && action !== next) next.crossFadeFrom(action, 0.18, false);
        action = next; gait = name;
      }
      action!.setEffectiveTimeScale(speed);
    },
    /** The clip playing, for checks. */
    get clip() { return gait; },
    /** Evaluate a film frame from its absolute time, including after scrubbing backwards. */
    poseAt(name: string, seconds: number) {
      const clip = findClip(name) ?? findClip("idle");
      if (!clip) return;
      if (action?.getClip() !== clip) {
        mixer.stopAllAction();
        action = mixer.clipAction(clip).reset().play();
        gait = clip.name;
      }
      action.time = ((seconds % clip.duration) + clip.duration) % clip.duration;
      mixer.update(0);
    },
    update(dt: number) { mixer.update(dt); },
    dispose() { held?.removeFromParent(); mixer.stopAllAction(); mixer.uncacheRoot(root); dispose(); },
  };
}

