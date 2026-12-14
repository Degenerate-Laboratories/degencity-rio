import {baseAt} from "../world/base-zones";
import {policeJet} from "../world/aircraft-stands";
import {lunchKiosk,workplaceMark} from "../world/copa-workplaces";
import {exhibit,exhibitStreet} from "./evidence-art";
import type {CampaignContext,MissionAction} from "./types";
import type {MenuItem} from "./menu";

export const vidal=workplaceMark(lunchKiosk,-6,2.8,"Major Vidal");
const offer="I’ll pay you R$ 100,000 to steal the DOPA police jet at Base Coral. Two pilots will come after you the moment you lift off. Shake them and bring the jet to a full stop on my private strip at Ilha do Vento.";
const job="Steal the DOPA jet at Base Coral";
const cancel="Call off Vidal’s job";

export function jetJob(c:CampaignContext,canFly:()=>boolean,show:(title:string,items:MenuItem[],about:string)=>void,close:()=>void){
  const available=()=>canFly()&&!c.state.flags.jetPaid;
  const active=()=>available()&&c.state.flags.jetJob;
  const man=exhibitStreet([{at:vidal,show:available,build(){
    const e=exhibit(),major=e.actor("army-1",0,0,lunchKiosk.yaw);
    major.face=false;major.gesture="wait";
    return e;
  }}]);
  function drop(){
    delete c.state.flags.jetJob;
    c.save();
  }
  function talk(){
    const choice=active()?{label:cancel,pick(){close();drop();}}:{label:"Accept Vidal’s job",pick(){
      close();
      if(!available())return;
      c.state.flags.jetJob=true;
      delete c.state.phone?.waypoint;
      c.save();c.notice(job);
    }};
    show(vidal.name,[choice],offer);
  }
  function pay(){
    if(!active())return;
    c.state.flags.jetPaid=true;
    delete c.state.flags.jetJob;
    c.earn(100000);c.save();
  }
  const meet:MissionAction={label:"Talk to Major Vidal",at:vidal,radius:3.5,use:talk};
  const steal:MissionAction={get label(){return baseAt(c.player.x,c.player.z)?.kind==="coral"?job:"Ram the gate with a vehicle and steal the DOPA jet at Base Coral";},at:policeJet,radius:2.85,use(){c.notice("Approach the turquoise circle on foot and press F.");}};
  return {
    ...man,
    contact:()=>available()&&c.player.mode==="foot"?[meet]:[],
    objective:()=>active()?steal:undefined,
    cancel:()=>active()?[{label:cancel,at:vidal,select:drop}]:[],
    contract:()=>active()?pay:undefined,
  };
}
