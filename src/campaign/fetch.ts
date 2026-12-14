import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import dogURL from "../client/assets/home/dog.glb?url";
import {inHouse} from "./clues";
import type {ShotAsset} from "./types";

export const fetchCorner=inHouse("Home · Farofa’s corner",.45,3.2);
let dogAsset:Promise<Awaited<ReturnType<GLTFLoader["loadAsync"]>>> | undefined;
export function fetchDog(){return dogAsset??=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(dogURL).catch(err=>{dogAsset=undefined;throw err;});}

/** While a shot is covered, a lost download can recover even though its story clock is stopped. */
export function waitForDog(load:()=>Promise<boolean>):ShotAsset{
  let state:ReturnType<ShotAsset>="loading",loading=false,retry=0;
  return ()=>{
    if(state!=="ready"&&!loading&&performance.now()>=retry){
      loading=true;
      void load().then(loaded=>{state=loaded?"ready":"failed";},()=>{state="failed";})
        .finally(()=>{loading=false;retry=performance.now()+2000;});
    }
    return state;
  };
}
