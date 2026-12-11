import {warRoute} from "./war-route";
import {copaErrandNote,vanMusterNote} from "../world/copa-workplaces";
import {barCounter,barHeading,barParking,rivalLead} from "./rival-places";
import {corujaSite,eastApproach} from "../world/coruja-site";
import {savedEnding} from "./ending-cuts";
import {compoundClueNote,compoundLocationNote,raidMusterNote} from "./place-names";
import type { CampaignState, ResidentState, RivalGuardState } from "./types";
import {weapons} from "../gyms/combat/weapons";

export const dawn = {x:-1444.4,z:3429.18,yaw:.46,name:"Rua Oswaldo Seabra"};
// Where the campaign opens: Léo’s living room at the top of Santa Marta (client/casa.ts, house frame 0.6, 3.3), turned to
// the front door. The car stays where the prologue parks it, down the hill.
export const home = {x:-1576.81,z:3401.42,yaw:0.730,name:"Casa do Léo"};
export const homeCar = {x:-1431.6,z:3862.5,yaw:2.746};
export const posto = {x:-580,z:6262,name:"Posto 6"};
export const deadline = 2388;
export const freshCampaign = ():CampaignState => ({opening:"bike",flags:{},steps:{},clues:[],minutes:0,notes:{}});
export function readCampaign(raw:unknown,nested=false):CampaignState|undefined {
  if(!raw||typeof raw!=="object")return;
  const v=raw as Partial<CampaignState>;
  if(!["bike","crash","briefing","routes"].includes(String(v.opening)))return;
  const s=freshCampaign();
  s.opening=v.opening!;
  if(typeof v.runId==="string" && /^[a-z0-9-]{1,64}$/.test(v.runId))s.runId=v.runId;
  if(v.track&&["police","rival","money","gang"].includes(v.track))s.track=v.track;
  const ending=savedEnding(v.ending);
  if(ending)s.ending=ending;
  s.minutes=Math.min(deadline,Math.max(0,Number.isFinite(v.minutes)?v.minutes!:0));
  const entries=(n:unknown)=>Object.entries(n&&typeof n==="object"?n:{});
  for(const [k,b] of entries(v.flags))if(typeof b==="boolean")s.flags[k]=b;
  for(const [k,b] of entries(v.steps))if(typeof b==="number"&&Number.isFinite(b))s.steps[k]=b;
  if(warRoute(s)&&s.flags.rivalAssault){
    const people=(p:ResidentState[]|undefined)=>Array.isArray(p)?p.slice(0,31).filter(r=>r&&[r.x,r.z,r.yaw,r.health].every(Number.isFinite))
      .map(r=>({x:r.x,z:r.z,yaw:r.yaw,health:Math.max(0,Math.min(100,r.health)),sheltered:!!r.sheltered})):[];
    s.rivalPeople=people(v.rivalPeople);
    // Older compound saves counted wounds. Start the shared kill count at zero for those saves.
    if(s.steps.rivalResidentHits!==undefined)delete s.steps.rivalResidents;
    delete s.steps.rivalResidentHits;delete s.flags.rivalAssaultFailed;
  }
  if(warRoute(s)&&(s.flags.rivalAssault||s.flags.rivalClimbing)&&Array.isArray(v.rivalGuards))
    s.rivalGuards=v.rivalGuards.slice(0,18).filter((g:RivalGuardState)=>
      g&&typeof g.key==="string"&&[g.x,g.y,g.z,g.yaw,g.health].every(Number.isFinite)&&g.health>0)
      .map(({key,x,y,z,yaw,health})=>({key,x,y,z,yaw,health:Math.min(100,health)}));
  if(s.track==="police"&&s.flags.convoyRiding&&Array.isArray(v.raidRadio)){
    s.raidRadio=v.raidRadio.filter(line=>line&&typeof line.who==="string"&&typeof line.text==="string"&&
      (line.channel==="POLICE"||line.channel==="CORUJAS"));
  }
  s.clues=Array.isArray(v.clues)?v.clues.filter(n=>typeof n==="string"):[];
  for(const [k,n] of entries(v.notes))if(typeof n==="string")s.notes![k]=n;
  for(const [id,label] of entries(v.decisions))if(typeof label==="string"){
    (s.decisions??={})[id]=id.startsWith("call · ")&&label==="Ask about the ridge"?"Ask about Alto da Coruja":label;
  }
  for(const [id,m] of entries(v.messages)){
    if(m&&typeof m.who==="string"&&typeof m.subject==="string"&&Array.isArray(m.lines)&&m.lines.length&&m.lines.every((line:unknown)=>typeof line==="string")){
      (s.messages??={})[id]={who:m.who,subject:m.subject,lines:m.lines};
    }
  }
  // Update the generated directions in saves from before the bar moved to the top of the Ladeira dos Tabajaras.
  const notes=s.notes!;
  if(notes["Three leads"])notes["Three leads"]=notes["Three leads"].replace(/Aurélio on (the Tabajaras road|Rua Jupira in Santa Marta)/,"Aurélio at the top of the Ladeira dos Tabajaras");
  if(/^Find Seu Aurélio at his bar on (the Tabajaras road|Rua Jupira in Santa Marta)\.$/.test(notes.Lead??""))notes.Lead=rivalLead;
  if(s.track==="rival"&&s.steps.rival>=1)notes["Aurélio’s Copa errands"]=copaErrandNote;
  if(s.track==="rival"&&s.steps.rival>=8)notes["Van muster"]=vanMusterNote;
  if(notes.C1)notes.C1=compoundClueNote;
  if(notes.C11==="On Maré Branca, Luana and Tomé on this same deck in September. His arm is around her.")
    notes.C11="On Maré Branca in August, Tomé has his arm around Luana.";
  if(notes["Alto da Coruja"])notes["Alto da Coruja"]=compoundLocationNote;
  if(s.decisions?.["police:report"]==="Convoy invitation")notes["Raid muster"]=raidMusterNote;
  for(const [who,from,to] of [["Dani","The ridge","Alto da Coruja"],["Nando","Paineiras","Gustavo Sampaio"]]){
    const key="Missed call · "+who+" · "+from;
    if(notes[key]===("Return call · "+from)){
      notes["Missed call · "+who+" · "+to]="Return call · "+to;
      delete notes[key];
    }
  }
  const convoyWarning=s.messages?.["mission:convoy-warning"];
  if(convoyWarning?.subject==="Paineiras")convoyWarning.subject="Gustavo Sampaio";
  if(v.lastPlace&&[v.lastPlace.x,v.lastPlace.z,v.lastPlace.yaw].every(Number.isFinite))s.lastPlace={...v.lastPlace};
  if(v.bikePlace&&[v.bikePlace.x,v.bikePlace.z,v.bikePlace.yaw].every(Number.isFinite))s.bikePlace={...v.bikePlace};
  if(!nested&&warRoute(s)&&!s.ending){
    const checkpoint=(snap:NonNullable<CampaignState["rivalRecovery"]>["foot"]|undefined)=>{
      if(!snap||!Number.isFinite(snap.cash)||!Array.isArray(snap.kit))return;
      const campaign=readCampaign(snap.campaign,true);
      if(!campaign||campaign.track!==s.track||!campaign.lastPlace)return;
      const kit=snap.kit.filter(k=>k&&Object.hasOwn(weapons,k.id)&&Number.isFinite(k.ammo)&&Number.isFinite(k.reserve));
      return {campaign,cash:snap.cash,kit};
    };
    const foot=checkpoint(v.rivalRecovery?.foot),last=checkpoint(v.rivalRecovery?.last);
    if(foot&&last)s.rivalRecovery={foot,last};
  }
  for(const p of [s.lastPlace,s.bikePlace]){
    if(!p)continue;
    // A rival checkpoint saved at an earlier bar: the first Tabajaras loading bay or Rua Jupira in Santa Marta.
    if(s.track==="rival"&&(Math.abs(p.x+1172.9)<7&&Math.abs(p.z-5190.79)<7||Math.abs(p.x+1483.86)<9&&Math.abs(p.z-3741.59)<9)){
      Object.assign(p,p===s.bikePlace?barParking:{...barCounter,yaw:barHeading(Math.PI)});
    }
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
