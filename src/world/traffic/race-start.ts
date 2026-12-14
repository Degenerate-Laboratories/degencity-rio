import type {Gate,Race} from "../../drive/race";
import type {TrafficCar} from "../traffic";
import {dimensions} from "../traffic-fleet";

// The start can straddle a junction and sit well beyond the meet's map pin.
// Keep traffic behind the grid and out of the first straight until the pack
// disperses. The rest of the course remains an open street.
export function createRaceStartClosure(cars:readonly TrafficCar[]){
  let gate:Gate|undefined;
  let forget:((car:TrafficCar)=>void)|undefined;

  // Distance to entry along the driver's heading. Project the whole vehicle
  // into the gate's frame so the nose of a turning bus stays clear too.
  function gap(car:TrafficCar){
    if(!gate||car.done||car.chase||Math.abs(car.y-gate.y)>3.5)return Infinity;
    const dx=car.x-gate.x,dz=car.z-gate.z;
    const along=dx*gate.fx+dz*gate.fz,across=dz*gate.fx-dx*gate.fz;
    const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw);
    const u=fx*gate.fx+fz*gate.fz,v=fz*gate.fx-fx*gate.fz;
    const body=dimensions[car.type];
    const length=(Math.abs(u)*body.length+Math.abs(v)*body.width)/2;
    const width=(Math.abs(v)*body.length+Math.abs(u)*body.width)/2+Math.max(6,gate.half+1.5);
    const rear=-35-length,front=65+length;
    let enter=0,exit=Infinity;
    if(Math.abs(u)<1e-6){
      if(along<rear||along>front)return Infinity;
    }else{
      enter=Math.max(enter,((u>0?rear:front)-along)/u);
      exit=((u>0?front:rear)-along)/u;
    }
    if(Math.abs(v)<1e-6){
      if(Math.abs(across)>width)return Infinity;
    }else{
      enter=Math.max(enter,((v>0?-width:width)-across)/v);
      exit=Math.min(exit,((v>0?width:-width)-across)/v);
    }
    return enter<=exit?enter:Infinity;
  }

  // Clear existing occupants at grid placement, then catch any fresh spawns
  // and cars too close to stop. Drop their physics before any driver steps.
  function clear(){
    if(!gate)return;
    for(const car of cars)if(gap(car)===0){
      car.done=true;
      forget?.(car);
    }
  }
  return {
    sync(race:Race|undefined,drop?:typeof forget){
      gate=race&&(race.state==="countdown"||race.state==="running"&&race.clock<4)?race.gates[0]:undefined;
      forget=drop;
      clear();
    },
    clear,gap,
  };
}
