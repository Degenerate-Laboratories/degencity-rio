import type {AnimationClip} from "three";
import type {VRM} from "@pixiv/three-vrm";
import url from "./assets/crowd/clips.riomo?url";
import {unpackBytes} from "./unpack";
import {downloadCast} from "./cast-download";
import {decodeCrowdMotion,retargetCrowdMotion} from "./crowd-motion";

/** Shared motion baked in VRM-normalized form by `make bake-crowd-clips`. */
let baked:Promise<ReturnType<typeof decodeCrowdMotion>>|undefined;
const cache=new Map<string,Map<string,AnimationClip>>();

/** Warm the shared motion pack independently of any particular skin. */
export function warmCrowdClips(){
  return baked??=downloadCast(url).then(unpackBytes).then(decodeCrowdMotion).catch(error=>{baked=undefined;throw error;});
}

/** Capture the rest pose at load. Only convert motions this skin actually plays.
 * Share finished clips across instances, never the closure holding the model. */
export async function crowdClips(asset:string,vrm:VRM,id:string){
  const retarget=retargetCrowdMotion(vrm);
  const b=await warmCrowdClips();
  const clips=cache.get(asset)??new Map<string,AnimationClip>();
  cache.set(asset,clips);
  return (name:string)=>{
    const k=b.clips.findIndex(c=>c.name===name&&(!c.actors||c.actors.includes(id)));
    if(k<0)return;
    let clip=clips.get(name);
    if(!clip){clip=retarget(b,b.clips[k],k);clips.set(name,clip);}
    return clip;
  };
}
