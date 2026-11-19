import * as T from "three/webgpu";
import {GLTFLoader,type GLTF} from "three/addons/loaders/GLTFLoader.js";
import {clone} from "three/addons/utils/SkeletonUtils.js";
import actorURL from "./assets/people/promenade.glb?url";

type Gait = "Walk_Relaxed" | "Jog" | "Idle_Standing";
type Look = {shirt:number; scale:number; phase:number};

function releaseSource(asset:GLTF) {
  const geometry=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
  const maps=new Set<T.Texture>(),rigs=new Set<T.Skeleton>();
  asset.scene.traverse(node=>{
    const mesh=node as T.SkinnedMesh;
    if(!mesh.isMesh)return;
    geometry.add(mesh.geometry);
    if(mesh.isSkinnedMesh)rigs.add(mesh.skeleton);
    for(const m of [mesh.material].flat()){
      materials.add(m);
      for(const value of Object.values(m))if(value?.isTexture)maps.add(value);
    }
  });
  geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());rigs.forEach(s=>s.dispose());
  maps.forEach(t=>{t.dispose();(t.source.data as ImageBitmap|undefined)?.close?.();});
}

type SharedSource = {ready:Promise<GLTF>; users:number; asset?:GLTF};
let shared:SharedSource|undefined;

// Both the streamed neighbourhood and the waterfront use the same GPU resources.
// A district can leave while its fetch or the embedded image decode is in flight.
export function acquirePedestrianSource() {
  if(!shared){
    const entry:SharedSource={ready:new GLTFLoader().loadAsync(actorURL),users:0};
    entry.ready=entry.ready.then(asset=>{
      if(entry.users)entry.asset=asset;else releaseSource(asset);
      return asset;
    }).catch(error=>{if(shared===entry)shared=undefined;throw error;});
    shared=entry;
  }
  const entry=shared;entry.users++;
  let held=true;
  return {ready:entry.ready,release(){
    if(!held)return;held=false;
    if(--entry.users===0){
      if(shared===entry)shared=undefined;
      if(entry.asset)releaseSource(entry.asset);
    }
  }};
}

export function createPedestrian(gltf:GLTF,look:Look,initial:Gait) {
  const model=clone(gltf.scene),rigs=new Set<T.Skeleton>();
  const shirts=new Map<T.Material,T.Material>();
  model.traverse(node=>{
    const mesh=node as T.SkinnedMesh;if(!mesh.isMesh)return;
    mesh.castShadow=true;mesh.receiveShadow=true;
    if(mesh.isSkinnedMesh)rigs.add(mesh.skeleton);
    const tint=(material:T.Material)=>{
      if(!material.name.includes("Shirt"))return material;
      let clothing=shirts.get(material);
      if(!clothing){
        const ink=(material as T.MeshStandardMaterial).clone();ink.color.setHex(look.shirt);
        clothing=ink;shirts.set(material,clothing);
      }
      return clothing;
    };
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(tint):tint(mesh.material);
  });
  model.scale.setScalar(look.scale);
  const mixer=new T.AnimationMixer(model);
  let gait:Gait|undefined, action:T.AnimationAction|undefined;
  function play(name:Gait,speed=1) {
    if(gait!==name){
      const clip=T.AnimationClip.findByName(gltf.animations,name);
      if(!clip)return;
      const next=mixer.clipAction(clip).reset().play();
      next.time=look.phase*clip.duration;
      if(action)next.crossFadeFrom(action,.18,false);
      else next.setEffectiveWeight(1);
      action=next;gait=name;
    }
    action?.setEffectiveTimeScale(speed);
  }
  play(initial);
  return {model,mixer,play,dispose(){
    mixer.stopAllAction();mixer.uncacheRoot(model);
    rigs.forEach(s=>s.dispose());shirts.forEach(m=>m.dispose());
    model.traverse(n=>{if((n as T.Mesh).isMesh)n.dispose();});model.removeFromParent();
  }};
}
