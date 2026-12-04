import {corujaSite,eastApproach} from "../world/coruja-site";
import {isEndingCut} from "./ending-film";
import type { CampaignState, Ending } from "./types";

export const dawn = {x:-1444.4,z:3429.18,yaw:.46,name:"Rua Oswaldo Seabra"};
export const posto = {x:-580,z:6262,name:"Posto 6"};
export const deadline = 2388;
export const freshCampaign = ():CampaignState => ({opening:"bike",flags:{},steps:{},clues:[],minutes:0,notes:{}});
export function readCampaign(raw:unknown):CampaignState|undefined {
  if(!raw||typeof raw!=="object")return;
  const v=raw as Partial<CampaignState>;
  if(!["bike","crash","briefing","routes"].includes(String(v.opening)))return;
  const s=freshCampaign();
  s.opening=v.opening!;
  if(v.track&&["police","rival","money"].includes(v.track))s.track=v.track;
  const savedEnding:unknown=v.ending;
  const previous:Record<string,Ending>={"Fetch":"ransom","The Yacht":"police","The Chair":"rival-kill","The Courier":"deadline"};
  if(isEndingCut(savedEnding))s.ending=savedEnding;
  else if(typeof savedEnding==="string" && Object.hasOwn(previous,savedEnding))s.ending=previous[savedEnding];
  s.minutes=Math.min(deadline,Math.max(0,Number.isFinite(v.minutes)?v.minutes!:0));
  const entries=(n:unknown)=>Object.entries(n&&typeof n==="object"?n:{});
  for(const [k,b] of entries(v.flags))if(typeof b==="boolean")s.flags[k]=b;
  for(const [k,b] of entries(v.steps))if(typeof b==="number"&&Number.isFinite(b))s.steps[k]=b;
  s.clues=Array.isArray(v.clues)?v.clues.filter(n=>typeof n==="string"):[];
  for(const [k,n] of entries(v.notes))if(typeof n==="string")s.notes![k]=n;
  for(const [id,label] of entries(v.decisions))if(typeof label==="string")(s.decisions??={})[id]=label;
  for(const [id,m] of entries(v.messages)){
    if(m&&typeof m.who==="string"&&typeof m.subject==="string"&&Array.isArray(m.lines)&&m.lines.length&&m.lines.every((line:unknown)=>typeof line==="string")){
      (s.messages??={})[id]={who:m.who,subject:m.subject,lines:m.lines};
    }
  }
  if(v.lastPlace&&[v.lastPlace.x,v.lastPlace.z,v.lastPlace.yaw].every(Number.isFinite))s.lastPlace={...v.lastPlace};
  if(v.bikePlace&&[v.bikePlace.x,v.bikePlace.z,v.bikePlace.yaw].every(Number.isFinite))s.bikePlace={...v.bikePlace};
  for(const p of [s.lastPlace,s.bikePlace]){
    if(!p)continue;
    if(s.flags.ridgeCommitted&&!s.flags.gondolaChase&&!s.flags.gondolaDone&&Math.abs(p.x+1830)<69&&Math.abs(p.z-3335)<48){
      p.x+=corujaSite.x+1830;p.z+=corujaSite.z-3335;
    }
    // The previous crew drop, clue and their parked bikes were inside a house.
    const x=p.x-corujaSite.x,z=p.z-corujaSite.z;
    const bike=p===s.bikePlace,dx=bike?-1.5:0,dz=bike?1.6:0;
    if(Math.hypot(x-56-dx,z-9-dz)<.6||Math.hypot(x-59-dx,z-14-dz)<.6){
      p.x=eastApproach.x;p.z=eastApproach.z;p.yaw=eastApproach.yaw;
      if(bike)p.x+=2.8;
    }
    if(p===s.lastPlace&&Math.hypot(x+17,z+19)<.4){p.x=corujaSite.x-18;p.z=corujaSite.z-18.25;}
  }
  return s;
}

export function logDecision(state:CampaignState,id:string,label:string){
  const choices=state.decisions??={};
  choices[id]=label;
}
