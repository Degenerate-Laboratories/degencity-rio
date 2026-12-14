import {localizeMarkup,setUiText,uiText} from "./ui-text";
import {qaActive,visitSave} from "./qa-console";
import {gameLocale} from "./locale";
import {readSaveSlot,type SaveStorage} from "./save-storage";
import {questGroups,questStage} from "../campaign/quest-outline";
import {readCampaign} from "../campaign/save";
import {readPrologue} from "../story/checkpoint";
import type {save} from "./money";
import "../campaign/menu.css";
import "./saves.css";

type Snapshot=ReturnType<typeof save.snapshot>;
type Slot={id:string;name:string;when:number;data:Snapshot;completed?:boolean;auto?:boolean};
type Kind="manual"|"checkpoint"|"autosave"|"completed";
const MAX=12,RECENT=6;
const names=new Map(questGroups.flatMap(g=>g.rows.map(([id,title])=>[id,title] as const)));
const key=(test:boolean,history=false)=>history?(test?"rio-test-checkpoints":"rio-checkpoints"):(test?"rio-test-saves":"rio-saves");

// Validate each entry independently. Keep the original payload for the regular
// loader, which restores extra fields such as the phone and the player's kit.
function usable(data:unknown):data is Snapshot{
  if(!data||typeof data!=="object")return false;
  const s=data as Partial<Snapshot>;
  return !!(readCampaign(s.campaign)||readPrologue(s.prologue));
}
function read(test=qaActive,history=false):Slot[]{
  try{
    const v:unknown=JSON.parse(localStorage.getItem(key(test,history))??"[]");
    return Array.isArray(v)?v.filter((s):s is Slot=>s&&typeof s.id==="string"&&typeof s.name==="string"&&
      Number.isFinite(s.when)&&Number.isFinite(new Date(s.when).getTime())&&usable(s.data)):[];
  }catch{return [];}
}
function write(slots:Slot[],test=qaActive,history=false){
  try{localStorage.setItem(key(test,history),JSON.stringify(slots));return true;}catch{return false;}
}

export function saveSlot(name:string,data:Snapshot){
  if(!usable(data))return false;
  const slots=read();
  return write([{id:Math.random().toString(36).slice(2,10),name,when:Date.now(),data},...slots.filter(s=>!s.completed&&!s.auto)].slice(0,MAX).concat(slots.filter(s=>s.completed||s.auto)));
}

export function lockCompletedSave(id:string,data:Snapshot){
  const slots=read();
  if(slots.some(slot=>slot.id===id&&slot.completed))return false;
  const locked=write([{id,name:"Completed campaign",when:Date.now(),data,completed:true},
    ...slots.filter(slot=>slot.data.campaign?.runId!==id)]);
  if(locked)write(read(qaActive,true).filter(slot=>slot.data.campaign?.runId!==id),qaActive,true);
  return locked;
}

export function completedSnapshot(data:object,test=qaActive){
  if((data as Snapshot).campaign?.flags?.returnedToRio)return data;
  const id=(data as Partial<Snapshot>)?.campaign?.runId;
  return id ? read(test).find(slot=>slot.completed&&slot.id===id)?.data??data : data;
}

function chapter(data:Snapshot){
  const c=data.campaign,p=data.prologue;
  if(c?.flags.copaBreakfast)return "With Nando at Farol do Lido";
  if(c?.flags.copaLeadChoice)return "Choose a lead at Farol do Lido";
  if(c?.flags.jetJob)return "Vidal’s jet";
  if(p?.scene==="0.01"&&p.opening==="tidy")return "Tidy the apartment";
  const id=questStage(c,data.cash,p?.scene);
  return names.get(id)??"Rio de Janeiro";
}

// The five-second position writes still update Continue. Only a change in
// story progress creates an additional restore point and a visible receipt.
let lastMark="";
export function resetCheckpoint(){lastMark="";}
export function checkpoint(data:Snapshot,storage:SaveStorage,reason?:string){
  const c=data.campaign,p=data.prologue;
  if(visitSave||(!c&&!p)||c?.ending)return;
  const stage=chapter(data);
  const mark=JSON.stringify([qaActive,c?.runId,stage,p?.cleaned.length,c?.clues.length,c?.steps.raidCheckpoint]);
  if(mark===lastMark&&!reason)return;
  lastMark=mark;
  if(storage==="memory")return "Save failed";
  if(storage==="tab"&&!qaActive)return "Saved in this tab";
  const name=reason??stage;
  const slots=read(qaActive,true);
  // Keep the latest cleanup state for a room, without pushing every other
  // scene out of the list. Manual saves use a separate budget.
  const latest={id:mark,name,when:Date.now(),data};
  const rest=slots.filter(s=>s.name!==name||(!qaActive&&s.data.campaign?.runId!==c?.runId));
  if(!write([latest,...rest].slice(0,RECENT),qaActive,true))
    return storage==="tab"?"Saved in this tab":"Autosaved · checkpoint list full";
  return qaActive?"Test checkpoint saved":"Checkpoint saved";
}

function autosave(test:boolean):Slot|undefined{
  try{
    const data=JSON.parse(readSaveSlot(test?"rio-qa-save":"rio-save",test)??"null");
    if(!usable(data))return;
    const c=readCampaign(data.campaign),p=readPrologue(data.prologue);
    return {id:"current",name:chapter({...data,campaign:c,prologue:p}),
      when:Number.isFinite(new Date(data.savedAt).getTime())?data.savedAt:0,data};
  }catch{return;}
}
function library(test:boolean){
  const slots=read(test),completed=slots.filter(s=>s.completed);
  const unlocked=(s:Slot)=>!completed.some(done=>done.id===s.data.campaign?.runId);
  const live=autosave(test);
  const entries:{slot:Slot;kind:Kind}[]=[];
  if(live&&(unlocked(live)||live.data.campaign?.flags?.returnedToRio))entries.push({slot:live,kind:"autosave"});
  for(const slot of slots)if(!slot.completed&&!slot.auto&&unlocked(slot))entries.push({slot,kind:"manual"});
  for(const slot of [...read(test,true),...slots.filter(s=>s.auto&&!s.completed)].slice(0,RECENT))if(unlocked(slot))entries.push({slot,kind:"checkpoint"});
  for(const slot of completed)entries.push({slot,kind:"completed"});
  return entries;
}

function details(slot:Slot){
  const data=slot.data,parts:string[]=[];
  if(data.campaign){
    const time=Math.floor((Number(data.campaign.minutes)||0)+372);
    parts.push(uiText("Day {0}",time>=1440?2:1)+" "+[Math.floor(time/60)%24,time%60].map(v=>String(v).padStart(2,"0")).join(":"));
  }else parts.push(uiText("Prologue"));
  if(Number.isFinite(data.cash))parts.push("R$ "+data.cash.toLocaleString("pt-BR"));
  if(slot.when)parts.push(new Date(slot.when).toLocaleString(gameLocale(),{dateStyle:"short",timeStyle:"short"}));
  return parts.join("  ·  ");
}
export function saveSummary(){
  const live=autosave(qaActive);
  return live?[uiText(qaActive?"Test autosave":"Autosave"),uiText(live.name),details(live)].join(" · "):"";
}

export function openSaves(hooks:{load(data:Snapshot,test:boolean):void;starts?:[string,string][];start?(id:string):void;closed():void}){
  const dialog=document.createElement("dialog");
  dialog.className="campaign-phone save-library";dialog.setAttribute("aria-label",uiText("Load game"));
  const close=document.createElement("button");setUiText(close,"Back");close.onclick=()=>dialog.close();
  let test=qaActive;
  function render(){
    dialog.replaceChildren();
    const heading=document.createElement("header"),title=document.createElement("h2");
    setUiText(title,"Load game");heading.append(title,close);dialog.append(heading);
    const normal=library(false),tests=library(true);
    if(tests.length||qaActive||test){
      const tabs=document.createElement("div");tabs.className="save-switch";
      for(const [isTest,label,count] of [[false,"Campaign",normal.length],[true,"Test saves",tests.length]] as const){
        const b=document.createElement("button");b.dataset.test=String(isTest);
        b.textContent=uiText(label)+" ("+count+")";b.setAttribute("aria-pressed",String(isTest===test));
        b.onclick=()=>{test=isTest;render();dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();};
        tabs.append(b);
      }
      dialog.append(tabs);
    }
    const entries=test?tests:normal;
    if(!entries.length){
      const p=document.createElement("p");
      setUiText(p,test?"No test saves yet.":"Your first checkpoint will appear here when you play.");
      dialog.append(p);
    }
    const labels={autosave:"Autosave",manual:"Manual saves",checkpoint:"Recent checkpoints",completed:"Completed campaigns"};
    const error=document.createElement("p");error.setAttribute("role","alert");error.hidden=true;dialog.append(error);
    let section:Kind|undefined;
    for(const {kind,slot} of entries){
      if(kind!==section){
        const h=document.createElement("h3");setUiText(h,labels[kind]);dialog.append(h);section=kind;
      }
      const row=document.createElement("div");row.className="save-slot";row.dataset.kind=kind;
      const load=document.createElement("button"),meta=document.createElement("small");
      load.className="save-load";setUiText(load,slot.name);meta.textContent=details(slot);load.append(meta);
      load.onclick=()=>{
        try{hooks.load(completedSnapshot(slot.data,test) as Snapshot,test);dialog.close();}
        catch(e){
          if(!(e instanceof DOMException))throw e;
          setUiText(error,"This browser refused the save");error.hidden=false;
        }
      };
      row.append(load);
      if(kind==="manual"){
        const drop=document.createElement("button");drop.className="save-delete";
        setUiText(drop,"Delete");drop.setAttribute("aria-label",uiText("Delete")+" "+uiText(slot.name));
        drop.onclick=()=>{
          if(!write(read(test).filter(s=>s.id!==slot.id),test)){
            setUiText(error,"This browser refused the save");error.hidden=false;return;
          }
          render();close.focus();
        };
        row.append(drop);
      }
      dialog.append(row);
    }
    if(import.meta.env.DEV&&hooks.starts&&hooks.start){
      const list=document.createElement("details"),summary=document.createElement("summary");
      list.className="test-starts";setUiText(summary,"Test starts");list.append(summary);
      for(const [id,label] of hooks.starts){
        const b=document.createElement("button");setUiText(b,label);b.onclick=()=>{dialog.close();hooks.start!(id);};list.append(b);
      }
      dialog.append(list);
    }
    localizeMarkup(dialog);
  }
  render();
  dialog.addEventListener("close",()=>{dialog.remove();hooks.closed();});
  document.body.append(dialog);dialog.showModal();
}
