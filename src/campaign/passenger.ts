import * as T from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import type {TrafficPose} from "../world/traffic-fleet";
import type {CampaignState} from "./types";
import type {ControllerState} from "../world/controller";
import type {Region} from "../world/regional";
import {openingStop} from "./ride-stop";
import {G5} from "./gang-boat";
import {TRANSFER} from "./gang-boat-places";
import {gangActive} from "./gang-places";
import {dressWound,wounds} from "./gang-wounds";
import type {BoatPose} from "../world/boat-motion";
import {aboard,boatChairs} from "../world/peixe-speedboat";

export function campaignPassenger(scene:T.Scene,region:Region){
  let rider:CastPerson|undefined;
  let stopRequested=false;
  const street=region.roads.find(r=>r.id==="way/74036540/0");
  // Travel the mapped eastbound lane; the last mark is where the bike pulls in by the visor.
  const curb=street?.points.findIndex(p=>p[0]>=openingStop.x)??-1;
  const path=curb>0?street!.points.slice(0,curb).map(([x,z],i)=>({x,z:z+(i?1:0)})):[];
  path.push({x:openingStop.x-1,z:openingStop.z-.9});
  const along=[0];
  for(let i=1;i<path.length;i++)along.push(along[i-1]+Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z));
  const total=along.at(-1)!;

  function follow(player:ControllerState){
    let closest=Infinity,progress=0;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],dx=path[i].x-a.x,dz=path[i].z-a.z,len=along[i]-along[i-1];
      const t=Math.min(1,Math.max(0,((player.x-a.x)*dx+(player.z-a.z)*dz)/(len*len)));
      const distance=Math.hypot(player.x-a.x-dx*t,player.z-a.z-dz*t);
      if(distance<closest){closest=distance;progress=along[i-1]+t*len;}
    }
    const speed=player.speedKmh/3.6;
    // A transferred save may have the motorcycle on a different street. Give Léo the bike there.
    if(closest>18 || stopRequested || total-progress<1.3){
      return {stopping:true,input:{throttle:0,brake:speed>.7?1:0,steer:0,handbrake:speed<.8?1:0,nos:0}};
    }
    const look=Math.min(total,progress+4+speed*.55);
    const end=Math.max(1,along.findIndex(s=>s>=look)),a=path[end-1],b=path[end];
    const t=(look-along[end-1])/(along[end]-along[end-1]);
    const yaw=Math.atan2(a.x+(b.x-a.x)*t-player.x,player.z-a.z-(b.z-a.z)*t);
    const turn=Math.atan2(Math.sin(yaw-player.heading),Math.cos(yaw-player.heading));
    const target=Math.min(6.2,Math.sqrt(3*(total-progress-1)));
    return {stopping:false,input:{throttle:Math.min(1,Math.max(0,(target-speed)*.53)),
      brake:speed>.7?Math.min(1,Math.max(0,(speed-target)*.55)):0,
      steer:Math.max(-1,Math.min(1,turn*2.7)),handbrake:0,nos:0}};
  }
  function clear(){rider?.dispose();rider=undefined;stopRequested=false;}
  return {clear,follow,askToStop(){stopRequested=true;},resetStop(){stopRequested=false;},
    update(state:CampaignState,bike:TrafficPose|undefined,mounted:boolean,ground:(x:number,z:number)=>number,boat?:BoatPose){
    if(state.ending||!bike){clear();return;}
    const beat=state.steps.gangEscape??TRANSFER.harbour;
    const marina=state.steps.gang===G5.transfer&&gangActive(state)&&!state.flags.gangPaused&&beat!==TRANSFER.garage;
    const atClue=!marina&&(state.opening==="briefing"||state.opening==="routes");
    if(atClue&&Math.hypot(bike.x-openingStop.x,bike.z-openingStop.z)>25){clear();return;}
    if(marina&&beat===TRANSFER.harbour&&!boat){clear();return;}
    const id=marina?"davi-19":"nando";
    if(rider?.id!==id){
      clear();
      rider=new CastPerson(id,"passenger",scene,marina?665:11);
      if(marina){
        rider.face=true;rider.damageable=false;
        dressWound(rider,"sling",()=>wounds.sling);
      }
    }
    // The same Neblina rig stays with Léo across the berth, dismounts and remounts.
    rider.forced=marina||mounted&&!atClue;
    rider.motorcycleClip=undefined;rider.chair=undefined;
    if(marina&&beat===TRANSFER.harbour&&boat){
      rider.pose="seat";rider.chair=boatChairs.guest;
      aboard(rider.root,boat,"guest");
    }else if(mounted&&!atClue){
      rider.pose="seat";
      rider.motorcycleClip=marina?"pillionLean":state.flags.nandoDrives?"motorcycle":"pillion";
      rider.root.position.set(bike.x,bike.y+.026,bike.z);
      rider.root.rotation.set(bike.pitch,Math.PI-bike.yaw,bike.roll,"YXZ");
    }else{
      // Leave the usual dismount side free for Léo at the marina.
      const side=marina ? .95 : -1.08;
      const x=atClue?openingStop.x+.7:bike.x+Math.cos(bike.yaw)*side;
      const z=atClue?openingStop.z+.6:bike.z+Math.sin(bike.yaw)*side;
      rider.pose="idle";rider.root.position.set(x,ground(x,z),z);
      rider.root.rotation.set(0,Math.atan2(bike.x-x,bike.z-z),0);
    }
  }};
}
