import type {AnimationClip} from "three";
import type {VRM} from "@pixiv/three-vrm";
import url from "./assets/crowd/clips.riomo?url";
import {unpackBytes} from "./unpack";
import {downloadCast} from "./cast-download";
import {decodeCrowdMotion,retargetCrowdMotion} from "./crowd-motion";

/** Shared motion baked in VRM-normalized form by `make bake-crowd-clips`. */
let baked:Promise<ReturnType<typeof decodeCrowdMotion>>|undefined;
const cache=new Map<string,Promise<AnimationClip[]>>();

/** Call on a freshly loaded skin, still in its rest pose. Clips are shared by every instance of one skin. */
export function crowdClips(asset:string,vrm:VRM){
  let hit=cache.get(asset);
  if(hit)return hit;
  const retarget=retargetCrowdMotion(vrm);
  baked??=downloadCast(url).then(unpackBytes).then(decodeCrowdMotion).catch(error=>{baked=undefined;throw error;});
  hit=baked.then(b=>b.clips.map((c,k)=>retarget(b,c,k))).catch(error=>{cache.delete(asset);throw error;});
  cache.set(asset,hit);
  return hit;
}
