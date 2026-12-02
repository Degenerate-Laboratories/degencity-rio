import * as T from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import type {TrafficPose} from "../world/traffic-fleet";
import type {CampaignState} from "./types";

export function openingPassenger(scene:T.Scene){
  let nando:CastPerson|undefined;
  function clear(){nando?.dispose();nando=undefined;}
  return {clear,update(state:CampaignState,bike:TrafficPose|undefined,aboard:boolean,ground:(x:number,z:number)=>number){
    if(state.ending||state.opening==="routes"||!bike){clear();return;}
    nando??=new CastPerson("nando","passenger",scene,11);
    const sin=Math.sin(bike.yaw),cos=Math.cos(bike.yaw);
    if(aboard){
      nando.pose="seat";
      nando.root.position.set(bike.x-sin*.57,bike.y-.07,bike.z+cos*.57);
      nando.root.rotation.set(-bike.pitch,Math.PI-bike.yaw,bike.roll,"YXZ");
    }else{
      const x=bike.x-cos*1.08,z=bike.z-sin*1.08;
      nando.pose="idle";nando.root.position.set(x,ground(x,z),z);
      nando.root.rotation.set(0,Math.atan2(bike.x-x,bike.z-z),0);
    }
  }};
}
