import {localizeMarkup,setUiText} from "./ui-text";
import {qaActive} from "./qa-console";
import {gameLocale} from "./locale";
// Saves the player makes on demand, kept in this browser beside the running save (money.ts), and the Load menu.
// The running save is still written on its own as you play; a slot is a copy of it at the moment of saving.
import "../campaign/menu.css";
const KEY=qaActive?"rio-test-saves":"rio-saves",MAX=12,AUTO=5;
type Slot={id:string;name:string;when:number;data:object;completed?:boolean;auto?:boolean};
type CampaignSnapshot={campaign?:{runId?:string;ending?:string}};

function read():Slot[]{
  try{const v:unknown=JSON.parse(localStorage.getItem(KEY)??"[]");return Array.isArray(v)?v.filter((s):s is Slot=>!!s&&typeof s.id==="string"&&typeof s.data==="object"):[];}
  catch{return [];}
}
function write(slots:Slot[]){
  try{
    const json=JSON.stringify(slots);
    if(localStorage.getItem(KEY)!==json)localStorage.setItem(KEY,json);
    return true;
  }catch{return false;}
}

/** Copies the running save into a new slot, newest first; past twelve the oldest goes. False if storage refused it. */
export function saveSlot(name:string,data:object){
  const slots=read();
  const manual=slots.filter(s=>!s.completed&&!s.auto),rest=slots.filter(s=>s.completed||s.auto);
  return write([{id:Math.random().toString(36).slice(2,10),name,when:Date.now(),data},...manual].slice(0,MAX).concat(rest));
}

/** Before a decision: a slot labelled Auto, newest first, the last five kept, apart from the player's own twelve. */
export function autoSaveSlot(name:string,data:object){
  const slots=read(),label="Auto · "+name;
  const last=slots.find(slot=>slot.auto&&!slot.completed);
  if(last?.name===label&&JSON.stringify(last.data)===JSON.stringify(data))return true;
  const autos=slots.filter(s=>s.auto&&!s.completed).slice(0,AUTO-1);
  return write([{id:"auto-"+Math.random().toString(36).slice(2,10),name:label,when:Date.now(),data,auto:true},...autos,...slots.filter(s=>!s.auto||s.completed)]);
}

export function lockCompletedSave(id:string, data:object){
  const slots=read();
  if(slots.some(slot=>slot.id===id&&slot.completed))return false;
  return write([{id,name:"Completed campaign",when:Date.now(),data,completed:true},
    ...slots.filter(slot=>(slot.data as CampaignSnapshot).campaign?.runId!==id)]);
}

export function completedSnapshot(data:object){
  const id=(data as CampaignSnapshot).campaign?.runId;
  return id ? read().find(slot=>slot.completed&&slot.id===id)?.data??data : data;
}

/** The Load menu: the player's saves and, in dev only, saves made in advance at each mission. */
export function openSaves(hooks:{load(data:object):void;starts?:[string,string][];start?(id:string):void;closed():void}){
  const dialog=document.createElement("dialog");dialog.className="campaign-phone";dialog.setAttribute("aria-label","Load game");
  const close=document.createElement("button");setUiText(close, "Back");close.onclick=()=>dialog.close();
  function render(){
    dialog.replaceChildren();
    const title=document.createElement("h2");setUiText(title, "Load game");dialog.append(title);
    const slots=read();
    if(!slots.length){const p=document.createElement("p");setUiText(p, "No saves yet. Use Save game in the Saves tab to make one.");dialog.append(p);}
    for(const slot of slots){
      const row=document.createElement("div");row.className="save-slot";
      const load=document.createElement("button"),drop=document.createElement("button");
      setUiText(load, `${slot.name} · ${new Date(slot.when).toLocaleString(gameLocale(), {dateStyle:"short",timeStyle:"short"})}`);
      load.onclick=()=>{dialog.close();hooks.load(completedSnapshot(slot.data));};
      drop.disabled=!!slot.completed;
      setUiText(drop, "Delete");drop.setAttribute("aria-label","Delete "+slot.name);
      drop.onclick=()=>{write(read().filter(s=>s.id!==slot.id));render();dialog.querySelector("button")?.focus();};
      row.append(load,drop);dialog.append(row);
    }
    if(import.meta.env.DEV&&hooks.starts&&hooks.start){
      const h=document.createElement("h3");setUiText(h, "Test starts");dialog.append(h);
      for(const [id,label] of hooks.starts){
        const b=document.createElement("button");setUiText(b, label);b.onclick=()=>{dialog.close();hooks.start!(id);};dialog.append(b);
      }
    }
    dialog.append(close);
    localizeMarkup(dialog);
  }
  render();
  dialog.addEventListener("close",()=>{dialog.remove();hooks.closed();});
  document.body.append(dialog);dialog.showModal();
}
