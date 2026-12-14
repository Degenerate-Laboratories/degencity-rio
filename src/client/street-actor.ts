import * as T from "three/webgpu";
import {clone as cloneSkeleton} from "three/addons/utils/SkeletonUtils.js";
import type {VRM,VRMHumanBoneName,VRMHumanBones} from "@pixiv/three-vrm";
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

// Keep only the active mission's unused packed models through a checkpoint retry.
const warmed=new Map<string,ArrayBuffer>();
const warming=new Map<string,{signal:AbortSignal;job:Promise<ArrayBuffer>}>();
export type CastSkin=string|readonly [id:string,face:boolean];
function shippedSkin(id:string,face=false) {
  const portrait=urls[`./assets/crowd/${id}.face.rioped`];
  return (face&&portrait)||urls[`./assets/crowd/${id}.rioped`]||portrait;
}

const skinPath=(skin:CastSkin)=>typeof skin==="string"?shippedSkin(skin):shippedSkin(...skin);
export function retainMissionCast(first:readonly CastSkin[]=[],idle:readonly CastSkin[]=[]){
  const keep=new Set([...first,...idle].map(skinPath));
  for(const path of warmed.keys())if(!keep.has(path))warmed.delete(path);
}

export function warmMissionCast(skins:readonly CastSkin[],signal:AbortSignal) {
  if(skins.length===0)return;
  const queue=[...new Set(skins.map(skinPath))].filter(path=>!warmed.has(path)&&!sharedSkins.has(path));
  if(queue.length===0)return;
  const worker=async()=>{
    while(queue.length&&!signal.aborted){
      const path=queue.shift();
      if(!path)throw Error("Unknown mission character");
      await warmStreetSkin(path,signal);
    }
  };
  return Promise.all(Array.from({length:Math.min(2,queue.length)},worker));
}

async function warmStreetSkin(path:string,signal:AbortSignal){
  const job=downloadCast(new URL(path,document.baseURI),signal),entry={job,signal};
  warming.set(path,entry);
  try{
    const packed=await job;
    signal.throwIfAborted();
    if(!sharedSkins.has(path))warmed.set(path,packed);
  }finally{
    if(warming.get(path)===entry)warming.delete(path);
  }
}

// Both Bruna skins put Head 12 cm behind the neck. Use the existing headfront
// marker at the base of her skull as the pivot. Keep every child and the skin
// in place at rest, so the same captured turns work in dance and dialogue.
function fitBruna(vrm:VRM){
  const head=vrm.humanoid.getRawBoneNode("head"),pivot=head?.children.find(n=>n.name==="headfront");
  if(!head||!pivot)return;
  const offset=pivot.position.clone();
  head.position.add(offset.clone().applyQuaternion(head.quaternion));
  for(const child of head.children)child.position.sub(offset);
  vrm.lookAt?.offsetFromHeadBone.sub(offset);
  const shift=new T.Matrix4().makeTranslation(offset.negate()),updated=new Set<T.Matrix4>();
  vrm.scene.traverse(node=>{
    const mesh=node as T.SkinnedMesh;
    if(!mesh.isSkinnedMesh)return;
    const {skeleton,geometry}=mesh,slot=skeleton.bones.indexOf(head as T.Bone);
    if(slot<0)return;
    const inverse=skeleton.boneInverses[slot];
    if(!updated.has(inverse)){inverse.premultiply(shift);updated.add(inverse);}
    // Her teeth follow Head alone, but the skin over them also follows the
    // shoulders. Fade those weights out below the jaw, keeping her lip shapes.
    const {position,skinIndex,skinWeight}=geometry.attributes;
    for(let i=0;i<position.count;i++){
      const y=position.getY(i);
      if(y<1.37||Math.abs(position.getX(i))>.11||position.getZ(i)<(y>1.48?-.012:.01))continue;
      const blend=T.MathUtils.smoothstep(y,1.37,1.42);
      for(let j=0;j<4;j++){
        if(skinIndex.getComponent(i,j)!==slot||!skinWeight.getComponent(i,j))continue;
        for(let k=0;k<4;k++)skinWeight.setComponent(i,k,T.MathUtils.lerp(skinWeight.getComponent(i,k),k===j?1:0,blend));
        break;
      }
    }
  });
}

async function parseSkin(id:string,path:string,signal:AbortSignal) {
  const {loadCastMember}=await import("./cast");
  const url=new URL(path,document.baseURI);
  const pending=warming.get(path);
  const packed=warmed.get(path)??(pending&&!pending.signal.aborted?await pending.job.catch(()=>undefined):undefined);
  warmed.delete(path);
  signal.throwIfAborted();
  const asset=await loadCastMember(url,signal,packed);
  if(!["idle","walk","jog"].every(name=>asset.animations.some(clip=>clip.name===name))){
    asset.dispose();throw Error("Incomplete street animation for "+id);
  }
  const extra=await crowdClips(path,asset.vrm,id).catch(error=>{console.warn("Crowd clips unavailable",error);return undefined;});
  if(signal.aborted){asset.dispose();signal.throwIfAborted();}
  if(id==="passista-gold")fitBruna(asset.vrm);
  mitten(asset.vrm);
  const clips=[...asset.animations];
  const loadClip=(name:string)=>{
    const clip=extra?.(name)??(isSeatedClip(name)?seatedClip(asset.vrm,name):undefined);
    if(clip)clips.push(clip);
    return clip;
  };
  return {...asset,clips,loadClip,fingers:fists(asset.vrm)};
}

type SkinTemplate=Awaited<ReturnType<typeof parseSkin>>;
type SkinInstance={
  root:T.Object3D;clips:T.AnimationClip[];dispose():void;bone(name:string):T.Object3D|null;
  vrm?:Pick<VRM,"expressionManager"|"lookAt">;
  loadClip?:SkinTemplate["loadClip"];
  fists?:SkinTemplate["fingers"];
};
type SharedSkin={job:Promise<SkinTemplate>;abort:AbortController;users:number;expiry?:ReturnType<typeof setTimeout>};
const sharedSkins=new Map<string,SharedSkin>();

async function cloneSkin(template:SkinTemplate,release:()=>void):Promise<SkinInstance|undefined>{
  const {VRMExpression,VRMExpressionManager,VRMExpressionMorphTargetBind,VRMHumanoid,
    VRMLookAt,VRMLookAtBoneApplier,VRMLookAtExpressionApplier}=await import("@pixiv/three-vrm");
  const source=template.vrm,expressions=source.expressionManager,eyes=source.lookAt;
  // These bindings write into materials. Keep their existing independent load path.
  if(expressions?.expressions.some(expression=>expression.binds.some(bind=>!(bind instanceof VRMExpressionMorphTargetBind))))return;
  if(eyes&&!(eyes.applier instanceof VRMLookAtBoneApplier||eyes.applier instanceof VRMLookAtExpressionApplier))return;
  const root=cloneSkeleton(source.scene);
  const nodes=new Map<T.Object3D,T.Object3D>();
  function pair(original:T.Object3D,copy:T.Object3D){
    nodes.set(original,copy);
    for(let i=0;i<original.children.length;i++)pair(original.children[i],copy.children[i]);
  }
  pair(source.scene,root);
  const bone=(name:string)=>{
    const original=source.humanoid.getRawBoneNode(name as VRMHumanBoneName);
    return original?nodes.get(original)??null:null;
  };
  let expressionManager:VRM["expressionManager"],lookAt:VRM["lookAt"];
  if(expressions){
    expressionManager=new VRMExpressionManager();
    expressionManager.blinkExpressionNames=expressions.blinkExpressionNames;
    expressionManager.lookAtExpressionNames=expressions.lookAtExpressionNames;
    expressionManager.mouthExpressionNames=expressions.mouthExpressionNames;
    for(const original of expressions.expressions){
      const expression=new VRMExpression(original.expressionName);
      expression.name=original.name;expression.isBinary=original.isBinary;
      expression.overrideBlink=original.overrideBlink;expression.overrideLookAt=original.overrideLookAt;expression.overrideMouth=original.overrideMouth;
      for(const item of original.binds){
        const bind=item as InstanceType<typeof VRMExpressionMorphTargetBind>;
        expression.addBind(new VRMExpressionMorphTargetBind({primitives:bind.primitives.map(mesh=>nodes.get(mesh) as T.Mesh),index:bind.index,weight:bind.weight}));
      }
      nodes.get(original)?.removeFromParent();root.add(expression);expressionManager.registerExpression(expression);
    }
  }
  if(eyes){
    const bones:VRMHumanBones={...source.humanoid.humanBones};
    for(const name of Object.keys(bones) as VRMHumanBoneName[])bones[name]={node:bone(name)!};
    const humanoid=new VRMHumanoid(bones);
    const applier=eyes.applier as InstanceType<typeof VRMLookAtBoneApplier>|InstanceType<typeof VRMLookAtExpressionApplier>;
    const {rangeMapHorizontalInner,rangeMapHorizontalOuter,rangeMapVerticalDown,rangeMapVerticalUp}=applier;
    const ranges=[rangeMapHorizontalInner,rangeMapHorizontalOuter,rangeMapVerticalDown,rangeMapVerticalUp] as const;
    const copy=applier instanceof VRMLookAtBoneApplier?new VRMLookAtBoneApplier(humanoid,...ranges)
      :new VRMLookAtExpressionApplier(expressionManager!,...ranges);
    lookAt=new VRMLookAt(humanoid,copy);lookAt.offsetFromHeadBone.copy(eyes.offsetFromHeadBone);lookAt.faceFront.copy(eyes.faceFront);
    lookAt.autoUpdate=eyes.autoUpdate;
  }
  const fingers=template.fingers.map(finger=>({...finger,bone:nodes.get(finger.bone)!}));
  return {root,bone,clips:template.clips,loadClip:template.loadClip,fists:fingers,vrm:{expressionManager,lookAt},
    dispose(){
      root.removeFromParent();
      root.traverse(node=>(node as T.SkinnedMesh).skeleton?.dispose());
      release();
    }};
}

async function sharedSkin(id:string,path:string,signal:AbortSignal){
  let existing=sharedSkins.get(path);
  if(!existing){
    const abort=new AbortController();
    const job=parseSkin(id,path,abort.signal).catch(error=>{
      if(sharedSkins.get(path)?.abort===abort)sharedSkins.delete(path);
      throw error;
    });
    existing={job,abort,users:0};
    sharedSkins.set(path,existing);
  }
  const entry=existing;
  clearTimeout(entry.expiry);
  entry.users++;
  let released=false;
  const release=()=>{
    if(released)return;
    released=true;
    signal.removeEventListener("abort",release);
    if(--entry.users)return;
    // Keep a skin across momentary LOD changes and successive scene cuts.
    entry.expiry=setTimeout(()=>{
      if(sharedSkins.get(path)===entry)sharedSkins.delete(path);
      entry.abort.abort();
      void entry.job.then(template=>template.dispose(),()=>{});
    },1500);
  };
  signal.addEventListener("abort",release,{once:true});
  try{
    const template=await entry.job;
    signal.throwIfAborted();
    const instance=await cloneSkin(template,release);
    if(!instance){release();return;}
    signal.removeEventListener("abort",release);
    if(signal.aborted){instance.dispose();signal.throwIfAborted();}
    return instance;
  }catch(error){
    release();
    throw error;
  }
}

async function loadSkin(id: string, signal: AbortSignal, face: boolean, share: boolean):Promise<SkinInstance> {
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
  if(share){
    const instance=await sharedSkin(id,path,signal);
    if(instance)return instance;
  }
  const asset=await parseSkin(id,path,signal);
  return {root:asset.vrm.scene,vrm:asset.vrm,clips:asset.clips,dispose:asset.dispose,loadClip:asset.loadClip,
    fists:asset.fingers,bone:name=>asset.vrm.humanoid.getRawBoneNode(name as VRMHumanBoneName)};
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
export async function loadStreetActor(id: string, signal: AbortSignal, face = false, share = false) {
  const {root, vrm, clips, dispose, bone, loadClip, fists: fingers = []} = await loadSkin(id,signal,face,share);
  const mixer = new T.AnimationMixer(root);
  const meshes:T.Mesh[]=[],owned:(()=>void)[]=[];
  root.updateMatrixWorld(true);
  const meshScale=new T.Vector3();
  root.traverse(node => {
    const mesh=node as T.SkinnedMesh;
    if(!mesh.isMesh)return;
    mesh.castShadow=!share;mesh.receiveShadow=true;mesh.frustumCulled=true;meshes.push(mesh);
    if(!mesh.isSkinnedMesh)return;
    if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();
    mesh.boundingSphere=mesh.geometry.boundingSphere!.clone();
    mesh.getWorldScale(meshScale);
    // A fixed loose bound covers gait, extended arms and the seated or fallen poses.
    mesh.boundingSphere.radius+=1.1/Math.max(1e-6,Math.min(Math.abs(meshScale.x),Math.abs(meshScale.y),Math.abs(meshScale.z)));
  });
  let shadow=!share;
  function findClip(name:string){
    return clips.find(c=>c.name===name)??loadClip?.(name);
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
    setShadows(on:boolean){
      if(shadow===on)return;
      shadow=on;
      for(const mesh of meshes)mesh.castShadow=on;
    },
    onDispose(cleanup:()=>void){owned.push(cleanup);},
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
    poseAt(name: string, seconds: number, hold=false) {
      const clip = findClip(name) ?? findClip("idle");
      if (!clip) return;
      if (action?.getClip() !== clip) {
        const previous=action;
        action = mixer.clipAction(clip).reset();
        // A cut directly to the final pose must never fade through a standing frame.
        if(hold && previous && seconds<.14)action.crossFadeFrom(previous,.14,false);
        else mixer.stopAllAction();
        action.play();
        gait = clip.name;
      }
      if(hold){
        // Cross-fade over the first 140 ms of the film clock, then freeze the mixer.
        const next=Math.min(seconds,clip.duration-.0001);
        const delta=Math.max(0,Math.min(next,.14)-Math.min(action.time,.14));
        action.time=next-delta;
        mixer.update(delta);
      }else{
        action.time = ((seconds % clip.duration) + clip.duration) % clip.duration;
        mixer.update(0);
      }
    },
    update(dt: number) { mixer.update(dt); },
    dispose() {
      held?.removeFromParent();mixer.stopAllAction();mixer.uncacheRoot(root);
      for(const cleanup of owned.splice(0))cleanup();
      dispose();
    },
  };
}

