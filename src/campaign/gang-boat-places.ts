import {boatPoint,steerBoat,type BoatPose} from "../world/boat-motion";
import {garagePoint} from "../world/marina-garage-plan";
import {berthLocal,berthPoint} from "../world/marina-shore";
import {region} from "../world/regional";

export const sand={x:-982,z:7050,name:"Sorriso · Posto 5"};
export const surf={x:-939,z:7050,name:"Wait past the breakers",arrivalHeading:-Math.PI/2};
export const offshore={x:-915,z:7040,name:"Peixe’s speedboat"};
export const departure={x:-1004,z:7480,name:"Peixe’s speedboat · Posto 6"};
export const approach=[{x:-975,z:7420},{x:-920,z:7100},offshore];

const coastMarks=[
  {x:-932,z:7220,radius:26,name:"Race through the yachts · Shift to boost"},
  {x:-937,z:7453,radius:28,name:"Split the catamarans · take the gap"},
  {x:-852,z:7610,radius:28,name:"Hit the striped ramp at speed"},
  {x:-555,z:7714,radius:33,name:"Forte · stay outside the rocks"},
  {x:-383,z:7776,radius:30,name:"Round the Forte"},
  {x:-402,z:7917,radius:31,name:"Round the point · keep right of the rocks"},
  {x:-658,z:8008,radius:36,name:"Behind the Forte · lose the searchlight"},
];
export const signalSide={x:-602,z:7738};
export const fishingBoats=[
  {x:-949,z:7448,yaw:.4,hull:"fishing" as const},
  {x:-912,z:7445,yaw:.35,hull:"fishing" as const},
];
// Position each anchorage in the approach frame. Stagger the boats so the
// fairway is visible from the previous mark, including from the low chase camera.
function berthPair(leg:number,t:number,width:number,turn:number,first:"catamaran"|"yacht"="yacht"){
  const a=leg?coastMarks[leg-1]:offshore,b=coastMarks[leg],yaw=heading(a,b);
  const at={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw};
  return ([-1,1] as const).map(side=>({
    ...boatPoint(at,side*width,side*8),yaw:yaw+turn*side,leg,
    hull:side===-1||leg===1?first:first==="yacht"?"catamaran" as const:"yacht" as const,
  }));
}
export const flotilla=[
  ...berthPair(0,.62,20,.96),
  ...berthPair(1,.45,17,.51,"catamaran"),
  ...berthPair(1,.81,21,1.14,"catamaran"),
  ...berthPair(2,.53,22,.61),
  ...berthPair(3,.43,23,1.06,"catamaran"),
  ...berthPair(3,.79,18,.42),
  ...berthPair(4,.53,23,.67,"catamaran"),
];
// Give the helmsman a bearing immediately after landing. The original 315 m
// leg let a small steering error carry the boat into the next mooring.
export const seaCourse=[...coastMarks.slice(0,3),
  {x:-724,z:7655,radius:20,name:"Through the fleet · aim between the buoys"},
  ...coastMarks.slice(3)];
export const roundingLeg=seaCourse.indexOf(coastMarks[3])+1;
export const ramp=seaCourse[2];
export const speedboatTop=37;
export const boostTop=50;
export const patrolSpawns=[
  {x:offshore.x-11,z:offshore.z-51},
  {x:offshore.x+12,z:offshore.z+164},
];
export const patrolVolleyInterval=2.6;
export const patrolGrace=5;
export const gap=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
export function heading(from:{x:number;z:number},to:{x:number;z:number}){return Math.atan2(to.x-from.x,from.z-to.z);}

export function pointMasks(from:{x:number;z:number},to:{x:number;z:number},water:(x:number,z:number)=>boolean){
  const samples=Math.ceil(gap(from,to)/9);
  let bank=0;
  for(let i=1;i<samples;i++){
    const t=i/samples;
    const x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
    bank=water(x,z)?0:bank+1;
    if(bank>=3)return true;
  }
  return false;
}

export function patrolInput(patrol:BoatPose,player:BoatPose,lane:number,rounding:boolean,water:(x:number,z:number)=>boolean){
  const distance=gap(patrol,player);
  const goal=rounding?{x:signalSide.x+lane*33,z:signalSide.z-28}:
    lane===0?boatPoint(player,3,-14):{x:player.x+17,z:player.z+18};
  if(rounding&&gap(patrol,goal)<14)return {input:{throttle:0,steer:0},speed:11};
  const input=steerBoat(patrol,goal);
  const bow=boatPoint(patrol,0,Math.max(9,patrol.speed*.62));
  return {input,speed:!water(bow.x,bow.z)||distance<14?10:lane===0?41:32};
}
export function patrolVolleyDamage(distance:number){
  return distance<39?7:distance<105?4:0;
}

export const TRANSFER={harbour:0,quay:1,street:2,garage:3} as const;
const marina=region.offset("marina");
function berth(x:number,z:number,name:string){
  const at=berthPoint(x,z);
  return {x:marina.x+at.x,z:marina.z+at.z,name};
}
export const harbourStart={x:714,z:423,name:"Marina da Glória · harbour entrance"};
export const harbourChannel=[
  {x:731,z:440,radius:10,name:"Marina · inside the breakwater"},
  {x:739,z:457,radius:9,name:"Marina · keep the yacht to port"},
  {x:742,z:477,radius:7,name:"Marina · charter berth"},
];
export function charterBlocksBoat(x:number,z:number){
  const p=berthLocal(x-marina.x,z-marina.z);
  if(p.z> -12)return p.z<1.15&&Math.abs(p.x)<(p.z< -5.4?1.9:1.05);
  return p.z> -37.6&&Math.abs(p.x)<Math.min(3.9,Math.max(0,(-p.z-12)*.52+2.75),(p.z+37.6)*.46+.15);
}
export const marinaMoor=berth(-6.4,-3.4,"Tie up at the quay");
export const marinaFoot={...berth(-6.7,4.0,"Marina da Glória · quay"),yaw:-2.55};
export const marinaBike={x:741.7,z:507.1,yaw:-2.54,name:"Get on Peixe’s motorcycle"};
export const garageMouth={...garagePoint(0,-10.9),name:"Turn in at the Oficina"};
export const garageInside={...garagePoint(0,1.2),yaw:heading(garageMouth,garagePoint(0,0)),name:"Ride into the Oficina"};
export const streetCourse=[
  {x:710,z:549,radius:15,name:"Take the marina access road"},
  {x:686,z:569,radius:13,name:"Turn onto the marina exit"},
  {x:665,z:635,radius:19,name:"Avenida Infante Dom Henrique"},
  {x:688,z:685,radius:20,name:"Take the service lane"},
];

export function surfaceExposure(toBreakers:number,toSorriso:number,toWaterline:number){
  if(toSorriso<32&&toWaterline<20)return .32;
  return toBreakers<11?.11:0;
}
