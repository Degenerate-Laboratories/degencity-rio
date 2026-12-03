// Saves the player makes on demand, kept in this browser beside the running save (money.ts), and the Load menu.
// The running save is still written on its own as you play; a slot is a copy of it at the moment of saving.
import "../campaign/menu.css";
const KEY="rio-saves",MAX=12;
type Slot={id:string;name:string;when:number;data:object};

function read():Slot[]{
  try{const v:unknown=JSON.parse(localStorage.getItem(KEY)??"[]");return Array.isArray(v)?v.filter((s):s is Slot=>!!s&&typeof s.id==="string"&&typeof s.data==="object"):[];}
  catch{return [];}
}
function write(slots:Slot[]){try{localStorage.setItem(KEY,JSON.stringify(slots));return true;}catch{return false;}}

/** Copies the running save into a new slot, newest first; past twelve the oldest goes. False if storage refused it. */
export function saveSlot(name:string,data:object){
  return write([{id:Math.random().toString(36).slice(2,10),name,when:Date.now(),data},...read()].slice(0,MAX));
}

/** The Load menu: the player's saves, then (for testers) saves made in advance at each mission. */
export function openSaves(hooks:{load(data:object):void;starts?:[string,string][];start?(id:string):void;closed():void}){
  const dialog=document.createElement("dialog");dialog.className="campaign-phone";dialog.setAttribute("aria-label","Load game");
  const close=document.createElement("button");close.textContent="Back";close.onclick=()=>dialog.close();
  function render(){
    dialog.replaceChildren();
    const title=document.createElement("h2");title.textContent="Load game";dialog.append(title);
    const slots=read();
    if(!slots.length){const p=document.createElement("p");p.textContent="No saves yet. Save game on the map makes one.";dialog.append(p);}
    for(const slot of slots){
      const row=document.createElement("div");row.style.display="flex";row.style.gap=".4rem";
      const load=document.createElement("button"),drop=document.createElement("button");
      load.textContent=`${slot.name} · ${new Date(slot.when).toLocaleString([], {dateStyle:"short",timeStyle:"short"})}`;
      load.onclick=()=>{dialog.close();hooks.load(slot.data);};
      drop.textContent="Delete";drop.style.width="auto";drop.setAttribute("aria-label","Delete "+slot.name);
      drop.onclick=()=>{write(read().filter(s=>s.id!==slot.id));render();};
      row.append(load,drop);dialog.append(row);
    }
    if(hooks.starts&&hooks.start){
      const h=document.createElement("h3");h.textContent="Test starts";dialog.append(h);
      for(const [id,label] of hooks.starts){
        const b=document.createElement("button");b.textContent=label;b.onclick=()=>{dialog.close();hooks.start!(id);};dialog.append(b);
      }
    }
    dialog.append(close);
  }
  render();
  dialog.addEventListener("close",()=>{dialog.remove();hooks.closed();});
  document.body.append(dialog);dialog.showModal();
}
