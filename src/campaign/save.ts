import type { CampaignState } from "./types";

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
  if(v.ending&&["Fetch","The Yacht","The Chair","The Courier"].includes(v.ending))s.ending=v.ending;
  s.minutes=Math.min(deadline,Math.max(0,Number.isFinite(v.minutes)?v.minutes!:0));
  const entries=(n:unknown)=>Object.entries(n&&typeof n==="object"?n:{});
  for(const [k,b] of entries(v.flags))if(typeof b==="boolean")s.flags[k]=b;
  for(const [k,b] of entries(v.steps))if(typeof b==="number"&&Number.isFinite(b))s.steps[k]=b;
  s.clues=Array.isArray(v.clues)?v.clues.filter(n=>typeof n==="string"):[];
  for(const [k,n] of entries(v.notes))if(typeof n==="string")s.notes![k]=n;
  for(const [id,m] of entries(v.messages)){
    if(m&&typeof m.who==="string"&&typeof m.subject==="string"&&Array.isArray(m.lines)&&m.lines.length&&m.lines.every((line:unknown)=>typeof line==="string")){
      (s.messages??={})[id]={who:m.who,subject:m.subject,lines:m.lines};
    }
  }
  if(v.lastPlace&&[v.lastPlace.x,v.lastPlace.z,v.lastPlace.yaw].every(Number.isFinite))s.lastPlace={...v.lastPlace};
  if(v.bikePlace&&[v.bikePlace.x,v.bikePlace.z,v.bikePlace.yaw].every(Number.isFinite))s.bikePlace={...v.bikePlace};
  return s;
}
