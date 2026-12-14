import type {CampaignState,PhoneSave,PhoneText,Place} from "../../campaign/types";
import {dopaPoint} from "../../world/dopa-site";

const threadLimit=40;
const own=(record:object,key:string)=>Object.hasOwn(record,key);
export const emptyPhone=():PhoneSave=>({order:0,threads:Object.create(null),sources:Object.create(null)});
export const phoneSave=(s:CampaignState)=>(s.phone??=emptyPhone());
export function addPhoneText(s:CampaignState,who:string,text:Omit<PhoneText,"order">){
  const phone=phoneSave(s),thread=(phone.threads[who]??=[]);
  thread.push({...text,order:++phone.order});
  if(thread.length>threadLimit)thread.splice(0,thread.length-threadLimit);
}
export const metres=(from:Pick<Place,"x"|"z">,to:Place)=>Math.round(Math.hypot(from.x-to.x,from.z-to.z));
export function phoneTime(hour:number){
  const minute=Math.floor(hour*60+1e-6),pad=(n:number)=>String(n).padStart(2,"0");
  return pad(Math.floor(minute/60)%24)+":"+pad(minute%60);
}

export function collectStory(s:CampaignState,contactForNote:(title:string)=>string|undefined){
  const save=phoneSave(s);
  let changed=false;
  if(!s.flags.poolPhotoTaken&&(save.sources["Nando · Luana in August"]||save.sources["mission:baile"]||save.sources["Missed call · Nando · Luana in August"])){
    const old=new Set(["mission:baile","Nando · Luana in August","Missed call · Nando · Luana in August"]);
    if(save.threads.Nando)save.threads.Nando=save.threads.Nando.filter(m=>!m.source||!old.has(m.source));
    for(const key of old)delete save.sources[key];
    changed=true;
  }
  function collect(who:string,source:string,title:string,text:string,kind:PhoneText["kind"]){
    if(own(save.sources,source)&&save.sources[source]===text)return;
    save.sources[source]=text;changed=true;
    const thread=save.threads[who];
    // A saved note and its voicemail can contain the same line.
    if(thread?.some(m=>m.text===text&&m.kind!=="sent"&&kind!=="missed"))return;
    addPhoneText(s,who,{text,kind,title,source});
  }
  for(const [title,text] of Object.entries(s.notes??{})){
    const call=/^(Missed call|Last call) · (.+?)(?: · .+)?$/.exec(title);
    if(call){collect(call[2],title,title,text,call[1]==="Missed call"?"missed":"voice");continue;}
    const who=contactForNote(title);
    collect(who??"Field notes",title,title,text,who?"text":"note");
  }
  for(const [id,message] of Object.entries(s.messages??{}))
    collect(message.who,id,message.subject,message.lines.join("\n"),"voice");
  return changed;
}

export function readPhone(raw:unknown):PhoneSave|undefined{
  if(!raw||typeof raw!=="object")return;
  const data=raw as Partial<PhoneSave>,phone=emptyPhone();
  const entries=(v:unknown)=>Object.entries(v&&typeof v==="object"?v:{});
  for(const [who,lines] of entries(data.threads).slice(0,80)){
    if(!Array.isArray(lines)||who.length>80)continue;
    const clean=lines.slice(-threadLimit).filter((m):m is PhoneText=>
      m&&Number.isSafeInteger(m.order)&&m.order>0&&typeof m.text==="string"&&["sent","text","voice","missed","note"].includes(m.kind));
    phone.threads[who]=clean.map(({order,text,kind,title,source,read,reply})=>({
      order,text:text.slice(0,4000),kind,title:typeof title==="string"?title:undefined,source:typeof source==="string"?source:undefined,
      read:read===true,reply:kind==="sent"&&typeof reply?.text==="string"&&Number.isFinite(reply.at)?{text:reply.text.slice(0,500),at:reply.at}:undefined,
    }));
    for(const m of clean)phone.order=Math.max(phone.order,m.order);
  }
  for(const [id,value] of entries(data.sources).slice(0,500))if(typeof value==="string")phone.sources[id]=value;
  const at=data.waypoint;
  if(at&&Number.isFinite(at.x)&&Number.isFinite(at.z)&&typeof at.name==="string"){
    const {x,z}=at.x===-739&&at.z===6418.4?dopaPoint(0,6.4):at;
    phone.waypoint={x,z,name:at.name.slice(0,120)};
  }
  return phone;
}
