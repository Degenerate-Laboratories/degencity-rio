import type {WorldPose} from "./driving";

export type BoatInput={throttle:number;steer:number};
export type BoatPose=WorldPose&{y:number;speed:number;pitch:number;roll:number};
export interface BoatCoast {
  water(x:number,z:number):boolean;
  sand(x:number,z:number):boolean;
  ground(x:number,z:number):number;
}

type Point={x:number;z:number};
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);

export function hullBlocked(from:Point,to:Point,others:readonly Point[]){
  return others.some(other=>distance(to,other)<10&&distance(to,other)<distance(from,other));
}

export function stepBoat(pose:BoatPose,input:BoatInput,dt:number,coast:BoatCoast,swell:number,topSpeed=24,others:readonly Point[]=[]){
  const {throttle,steer}=input;
  const grounded=!coast.water(pose.x,pose.z)&&coast.ground(pose.x,pose.z)>.12;
  const limit=grounded?0:throttle<0?-6:topSpeed*Math.min(1,throttle);
  // Reverse frees the stern when the bow is grounded.
  const target=grounded&&throttle<0?-5:throttle===0?0:limit;
  pose.speed+=(target-pose.speed)*(1-Math.exp(-dt*(grounded?3:throttle===0?1.1:.64)));
  pose.yaw+=steer*Math.min(1,Math.abs(pose.speed)/4)*Math.sign(pose.speed)*dt*(grounded?.65:1.25);
  const x=pose.x+Math.sin(pose.yaw)*pose.speed*dt;
  const z=pose.z-Math.cos(pose.yaw)*pose.speed*dt;
  if(hullBlocked(pose,{x,z},others)||!coast.water(x,z)&&((!coast.sand(x,z)&&coast.ground(x,z)>.12)||coast.ground(x,z)>.85)){
    pose.speed=0;
  }else{
    pose.x=x;pose.z=z;
  }
  pose.y=Math.max(swell,coast.ground(pose.x,pose.z)+.36);
  pose.pitch+=(Math.min(.09,Math.abs(pose.speed)*.003)-pose.pitch)*Math.min(1,dt*5);
  pose.roll+=(-steer*Math.min(.22,Math.abs(pose.speed)*.01)-pose.roll)*Math.min(1,dt*5);
}
export function steerBoat(pose:BoatPose,at:{x:number;z:number}):BoatInput{
  const delta=Math.atan2(at.x-pose.x,pose.z-at.z)-pose.yaw;
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
  return {steer:Math.max(-1,Math.min(1,turn*1.6)),throttle:Math.abs(turn)<1.45?1:-1};
}
