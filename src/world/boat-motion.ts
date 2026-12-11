import type {WorldPose} from "./driving";

export type BoatInput={throttle:number;steer:number;boost?:boolean};
type Point={x:number;z:number};
export type BoatFootprint=Point&{yaw?:number;hull?:"speedboat"|"launch"|"fishing";radius?:number};
export type BoatPose=WorldPose&BoatFootprint&{y:number;speed:number;pitch:number;roll:number;name?:string;boost?:number;passenger?:boolean};
export interface BoatCoast {
  water(x:number,z:number):boolean;
  sand(x:number,z:number):boolean;
  ground(x:number,z:number):number;
}

const hulls={
  speedboat:[[-3.7,1.15],[-1.8,1.36],[0,1.33],[1.9,1.02],[3.8,.55]],
  launch:[[-3.9,1.63],[-1.9,1.86],[0,1.86],[2.2,1.61],[4,.95]],
  fishing:[[-2.15,1.12],[0,1.23],[2.1,.91]],
};
const sections=(hull:BoatFootprint)=>hull.hull?hulls[hull.hull]:[[0,hull.radius??2.4]];

export function boatPoint(pose:WorldPose,across:number,ahead:number){
  const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
  return {x:pose.x+s*ahead+c*across,z:pose.z-c*ahead+s*across};
}

export function hullClearance(a:BoatFootprint,b:BoatFootprint){
  if(Math.hypot(a.x-b.x,a.z-b.z)>18+(b.radius??0))return Infinity;
  const first={...a,yaw:a.yaw??0},second={...b,yaw:b.yaw??0};
  let distance=Infinity;
  for(const [ahead,r] of sections(a)){
    const p=boatPoint(first,0,ahead);
    for(const [other,s] of sections(b)){
      const q=boatPoint(second,0,other);
      distance=Math.min(distance,Math.hypot(p.x-q.x,p.z-q.z)-r-s);
    }
  }
  return distance;
}

export function stepBoat(pose:BoatPose,input:BoatInput,dt:number,coast:BoatCoast,swell:number,topSpeed=24,others:readonly BoatFootprint[]=[]){
  const {throttle,steer}=input,fast=pose.hull==="speedboat";
  const grounded=!coast.water(pose.x,pose.z)&&coast.ground(pose.x,pose.z)>.12;
  const target=throttle<0?(grounded?-5:-7):grounded?0:topSpeed*Math.min(1,throttle);
  const acceleration=grounded?3:throttle===0?1.35:fast?1.12:.75;
  pose.speed+=(target-pose.speed)*(1-Math.exp(-dt*acceleration));
  const turnRate=grounded?.72:fast?1.65-.52*Math.min(1,Math.abs(pose.speed)/35):1.07;
  const yaw=pose.yaw+steer*Math.min(1,(Math.abs(pose.speed)+2*Math.abs(throttle))/4)*Math.sign(pose.speed)*dt*turnRate;
  const x=pose.x+Math.sin(yaw)*pose.speed*dt,z=pose.z-Math.cos(yaw)*pose.speed*dt;
  const next={x,z,yaw,hull:pose.hull};
  const blocked=others.some(other=>{
    const clearance=hullClearance(next,other);
    return clearance<.18&&clearance<hullClearance(pose,other);
  });
  function ashore(p:Point){
    return !coast.water(p.x,p.z)&&(!coast.sand(p.x,p.z)||coast.ground(p.x,p.z)>.85);
  }
  // Allow a grounded bow to swing away or slide backwards into open water.
  const probes=pose.hull?sections(pose).flatMap(([ahead,r])=>[[0,ahead],[-r,ahead],[r,ahead]]):[[0,0]];
  const shore=probes.some(([across,ahead])=>ashore(boatPoint(next,across,ahead))&&!ashore(boatPoint(pose,across,ahead)));
  const impact=blocked||shore?Math.abs(pose.speed):0;
  if(blocked||shore){
    const turn={...pose,yaw};
    if(!others.some(other=>hullClearance(turn,other)<Math.min(.18,hullClearance(pose,other)))&&
      !probes.some(([across,ahead])=>ashore(boatPoint(turn,across,ahead))&&!ashore(boatPoint(pose,across,ahead))))pose.yaw=yaw;
    pose.speed=0;
  }else Object.assign(pose,{x,z,yaw});
  const plane=fast?Math.min(1,Math.max(0,(pose.speed-7)/22)):0;
  pose.y=coast.water(pose.x,pose.z)?swell+.25*plane:Math.max(swell,coast.ground(pose.x,pose.z)+.36);
  pose.pitch+=(.13*plane+Math.min(.055,Math.abs(pose.speed)*.003)-pose.pitch)*Math.min(1,dt*4);
  pose.roll+=(-steer*Math.min(fast?.31:.19,Math.abs(pose.speed)*.012)-pose.roll)*Math.min(1,dt*5);
  return impact;
}

export function steerBoat(pose:WorldPose,at:Point):BoatInput{
  const delta=Math.atan2(at.x-pose.x,pose.z-at.z)-pose.yaw;
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
  if(Math.abs(turn)>=1.65)return {steer:-Math.sign(turn),throttle:-1};
  return {steer:Math.max(-1,Math.min(1,turn*1.8)),throttle:Math.max(.4,1-.43*Math.abs(turn))};
}
