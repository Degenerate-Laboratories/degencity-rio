import {mountainSpan as span,setBondinhoProgress} from "../world/bondinho";
import type {CampaignContext,MissionAction} from "./types";

const board={...span.cabin(0),name:"Morro da Urca · Bondinho"};
export function gondolaActive(c:CampaignContext){
  return import.meta.env.DEV && !!c.state.flags.cableVisit && !c.state.ending;
}
export function gondolaFinale(){
  let atStation=false,progress=0,depart=0;
  let destination:0|1=0;
  const visit=(c:CampaignContext)=>import.meta.env.DEV && c.state.flags.cableVisit;
  function dispose(){
    if(atStation)setBondinhoProgress(undefined);
    atStation=false;
  }
  function update(c:CampaignContext,dt:number){
    if(!gondolaActive(c))return;
    if(atStation){
      if(visit(c) && progress!==destination){
        depart=Math.min(1,depart+dt/33);
        const ease=depart*depart*(3-2*depart);
        progress=destination===1?ease:1-ease;
        setBondinhoProgress(progress);
        c.carryPassenger?.(span.cabin(progress),c.player.heading);
      }
      return;
    }
    atStation=true;setBondinhoProgress(0);
    const saved=c.state.lastPlace,start={...board,x:board.x-span.ux*7.4,z:board.z-span.uz*7.4};
    const resume=saved && Math.hypot(saved.x-start.x,saved.z-start.z)<18 && span.stationDeck(saved.x,saved.z)!==undefined;
    const arrival=resume?saved:start,yaw=resume?saved.yaw:span.heading;
    c.travel(arrival,yaw);c.state.lastPlace={...arrival,yaw};c.save();
  }
  function objective(c:CampaignContext):MissionAction|undefined{
    if(!gondolaActive(c))return;
    if(visit(c)){
      if(progress!==destination)return;
      const at={...span.cabin(progress),name:progress===0?"Morro da Urca":"Pão de Açúcar"};
      return {at,label:progress===0?"Ride to Pão de Açúcar":"Ride to Morro da Urca",radius:9,use(){
        destination=progress===0?1:0;depart=0;
        // Advance away from the station on the next game frame.
      }};
    }
  }
  return {update,objective,dispose,get sightseeing(){return atStation;},
    canWalk:(x:number,z:number,r:number)=>atStation && span.stationDeck(x,z,r)!==undefined,
    heightAt(x:number,z:number){
      if(!atStation)return;
      // Controller ground queries run again when the passenger is placed. Supply the moving floor.
      const car=span.cabin(progress);
      if(Math.abs(x-car.x)<.1 && Math.abs(z-car.z)<.1)return car.y;
      return span.stationDeck(x,z);
    }};
}
