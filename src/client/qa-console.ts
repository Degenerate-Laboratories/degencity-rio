import {setUiText,uiText} from "./ui-text";
import {readSaveSlot,writeSaveSlot} from "./save-storage";
import hashes from "./qa-console-hashes.json";
import {qaCheckpoint,qaScenes} from "../campaign/qa-checkpoints";
import {questEntry,resetQuestHistory,rewindEntries} from "./quest-replay";
const modeKey="rio-qa-tools";
const savedModeKey="rio-saved-cheat-modes";
export const modeNames={travel:"Fast travel",replay:"Quest replay",playtest:"Playtest",god:"God mode"};
type TestModes=Partial<Record<keyof typeof modeNames,boolean>>;
let modes:TestModes={};
// Tool preferences survive closing the browser. Reading them never puts
// a regular campaign in test mode or runs a saved jump or item code.
export function rememberedModes():TestModes{
  try{
    const value=JSON.parse(readSaveSlot(savedModeKey,false)??"null");
    const saved:TestModes={};
    for(const key of Object.keys(modeNames) as (keyof TestModes)[])if(value?.[key]===true)saved[key]=true;
    return saved;
  }catch{return {};}
}
export function forgetModes(){
  try{localStorage.removeItem(savedModeKey);}catch{/* The tab may still allow writes. */}
  try{sessionStorage.removeItem(savedModeKey);}catch{/* Storage blocked. */}
}
const visit=import.meta.env.DEV?new URLSearchParams(location.search).get("visit"):null;
const visitId=visit && ({babilonia:"visit:babilonia",corujas:"visit:corujas",suite:"visit:suite",portao:"visit:portao",bondinho:"visit:bondinho",delegacia:"police",equipe:"police:convoy"} as Record<string,string>)[visit];
const endingPreview=new URLSearchParams(location.search).get("ending");
const endingCheckpoints:Record<string,string>={
  deadline:"ending:courier",ransom:"money:departure",police:"film:police",
  "rival-kill":"film:rival-kill","rival-spare":"film:rival-spare",
  "gang-kill":"gang:ending-kill","gang-spare":"gang:ending-spare",
};
// ?gang=<step> (dev): opens a gang-route test start directly, e.g. ?gang=gate or ?gang=assault. Ids as in the Load game Test starts.
const gangStart=import.meta.env.DEV?new URLSearchParams(location.search).get("gang"):null;
const visitCheckpoint=gangStart?"gang:"+gangStart:endingPreview && Object.hasOwn(endingCheckpoints,endingPreview)?endingCheckpoints[endingPreview]:visitId;
export let visitSave=visitCheckpoint?()=>qaCheckpoint(visitCheckpoint):undefined;
export let QA_SAVE=visitSave?"rio-location-visit":"rio-qa-save";
const qaOn="rio-qa-on",qaScene="rio-qa-scene",qaPending="rio-qa-pending";
const session=(()=>{
  if(visitSave)return {active:true,scene:undefined};
  try{
    const pending=sessionStorage.getItem(qaPending);
    if(pending){
      sessionStorage.removeItem(qaPending);
      persist(JSON.parse(pending));
    }
    // A dev review URL can select its slot before the first save read.
    // Remove the parameter so refreshing resumes the review in progress.
    if(import.meta.env.DEV){
      const url=new URL(location.href),review=url.searchParams.get("review");
      if(review){
        const save=qaCheckpoint(review);
        if(save){
          persist({save,modes:{travel:true,replay:true,playtest:true}});
          url.searchParams.delete("review");
          history.replaceState(history.state,"",url.href);
        }else console.warn("Unknown review point",review);
      }
    }
    const active=sessionStorage.getItem(qaOn)==="1";
    if(active)modes=JSON.parse(sessionStorage.getItem(modeKey)??"{}")??{};
    return {active,scene:active?sessionStorage.getItem(qaScene)??undefined:undefined};
  }catch{return {active:false,scene:undefined};}
})();
// Keep the selected slot and tools for an explicit refresh.
type Change={tools?:boolean;exit?:boolean;modes?:TestModes;keepHistory?:boolean;rewind?:string;scene?:string;save?:object};
function persist(next:Change){
  if(next.exit){
    resetQuestHistory();
    try{for(const key of [qaOn,qaScene,QA_SAVE,modeKey])sessionStorage.removeItem(key);}
    catch{/* Losing tab storage must not prevent returning to a device save. */}
    return;
  }
  // Commit the largest value first. A quota error must not activate a
  // test slot without the matching snapshot.
  if(next.save)sessionStorage.setItem(QA_SAVE,JSON.stringify(next.save));else sessionStorage.removeItem(QA_SAVE);
  if(next.modes)sessionStorage.setItem(modeKey,JSON.stringify(next.modes));
  if(!next.keepHistory)rewindEntries(next.rewind);
  if(next.scene)sessionStorage.setItem(qaScene,next.scene);else sessionStorage.removeItem(qaScene);
  sessionStorage.setItem(qaOn,"1");
}
export let qaActive=session.active;
export const qaStart=session.scene;

// Live bindings: a code entered in a test session changes them without a reload.
export let travelAssist=false,replayEnabled=false,playtest=false,godMode=false;
function readModes(){
  travelAssist=qaActive&&!!modes.travel;replayEnabled=qaActive&&!!modes.replay;
  /** Playtest: Space does the marked step, V and Z mark it on the checklist. */
  playtest=qaActive&&!!modes.playtest;
  /** God mode: Léo takes no damage, carries every weapon, and his rounds never run out. */
  godMode=qaActive&&!!modes.god;
}
readModes();
// Flush the old save before switching slots. Keep the live scene intact
// until the browser has accepted the new slot.
type Apply=(kind:"tools"|"jump"|"exit",commit:()=>void,regularSave?:object)=>void;
let applyNow:Apply;
export function loadTestSave(data:object){
  go({save:data});
}
export function loadRegularSave(data:object){
  go({exit:true,save:data});
}
/** The game again from dawn after the prologue (tested and accepted), in the test save. The checklist marks stay. */
export function restartPlaytest(){
  go({save:qaCheckpoint("dawn"),modes:{travel:true,replay:true,playtest:true}});
}
/** Saves made in advance at each mission, past the prologue, for the Load menu. They play in the test save. */
export const testStarts:[string,string][]=[
  ["dawn","Dawn · Nando rings the house"],["crash","The visor at the first bend"],["leads","Choose a lead"],["ridge","Scout Alto da Coruja"],
  ["police","Police · Ferraz at DOPA Posto 6"],["police:cell","Police · the holding cell"],["march","Police · the march"],
  ["police:choice","Police · Ferraz’s parcel"],["police:convoy","Police · helicopter muster"],["police:morro","Police · door gun up the morro"],["police:raid","Police · door gun at the gate"],["police:yard","Police · helipad landing"],
  ["police:suite","Police · bedroom entry and August photo"],["police:boss","Police · bedroom confrontation"],
  ["rival","Rival · Aurélio’s Tabajaras bar"],["rival:envelope","Rival · Luz at Farol do Lido"],
  ["rival:radio","Rival · Rádios Sabiá on Nossa Senhora"],["rival:return","Rival · Farol delivery kerb"],
  ["rival:tickets","Rival · Bete’s print shop on Aires Saldanha"],["rival:suv","Rival · the stalled SUV"],["rival:ledger","Rival · the blue ledger"],
  ["rival:vans","Rival · the vans at Bete’s loading bay"],["assault","Rival · the east gate"],
  ["money","Money · independent free roam"],["buyback","Money · call Tomé"],
  ["money:meeting","Money · pay at the gate"],["courier","Deadline · the last ten minutes"],
  ["gang","Neblina · Pluma Dourada"],["gang:drive","Neblina · the drive with Thaís and Bruna"],["gang:boca","Neblina · the police to the boca"],
  ["gang:climb","Neblina · up the Ladeira to the quadra"],["gang:vouch","Neblina · walk up to Casa do Neblina"],["gang:bucket","Neblina · the bucket at 15:00"],
  ["gang:boat","Neblina · Sorriso at Posto 5"],["gang:escape","Neblina · the speedboat chase"],
  ["gang:harbour","Neblina · the marina approach"],["gang:motorcycle","Neblina · the motorcycle getaway"],["gang:garage","Neblina · inside the garage"],
  ["gang:roam","Neblina · roam the Tabajaras compound"],["gang:baile","Neblina · the paredão and the baile"],["gang:batismo","Neblina · the batismo at daybreak"],
  ["gang:hospital","Neblina · wake at Hospital do Leme"],["gang:convoy","Neblina · the column to Alto da Coruja"],["gang:gate","Neblina · the gate at Alto da Coruja"],["gang:assault","Neblina · take Alto da Coruja"],
];
/** Starts a test save made in advance: in the current world. */
export function startAt(id:string){
  const save=qaCheckpoint(id);
  if(save)go({save,keepHistory:qaActive&&!visitSave});
}
export function replayQuest(id:string){
  if(!replayEnabled)return;
  const checkpoint=questEntry(id);
  const save=checkpoint??(qaScenes.some(scene=>scene===id)?{prologue:{scene:id,cleaned:[]}}:qaCheckpoint(id));
  if(!save)return;
  if(id.startsWith("film:")&&save.campaign)save.campaign.flags.endingWatched=false;
  go({save,rewind:id});
}

const historyKey="rio-used-cheats";
function usedCodes():string[] {
  try {
    const saved:unknown=JSON.parse(readSaveSlot(historyKey,false)??"[]");
    return Array.isArray(saved)?[...new Set(saved.filter((v):v is string=>typeof v==="string"&&!!v.trim()))]:[];
  } catch {return [];}
}
export function renderCodeHistory(history:HTMLElement,use:(code:string)=>void){
  history.replaceChildren();
  const codes=usedCodes();
  history.hidden=!codes.length;
  if(!codes.length)return;
  const heading=document.createElement("h3");setUiText(heading,"Used codes");history.append(heading);
  const list=document.createElement("ol");list.className="qa-used";
  codes.forEach((code,i)=>{
    const row=document.createElement("li");
    const run=document.createElement("button");run.type="button";run.className="qa-run";
    const num=document.createElement("span");num.className="qa-num";num.textContent=String(i+1);num.ariaHidden="true";
    const name=document.createElement("span");name.textContent=code;name.dataset.languageNeutral="";
    run.append(num,name);run.onclick=()=>use(code);
    const del=document.createElement("button");del.type="button";del.className="qa-del";
    del.title=uiText("Forget {0}",code);del.setAttribute("aria-label",del.title);
    del.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>';
    del.onclick=()=>{
      writeSaveSlot(historyKey,JSON.stringify(usedCodes().filter(c=>c!==code)),false);
      renderCodeHistory(history,use);
      const remaining=history.querySelectorAll<HTMLButtonElement>(".qa-del");
      (remaining[Math.min(i,remaining.length-1)]??history.parentElement?.querySelector("input"))?.focus();
    };
    row.append(run,del);list.append(row);
  });
  history.append(list);
}

async function command(normalized:string,fly:()=>Promise<boolean>,snapshot:()=>object,spawn?:(type:string)=>boolean,action?:(name:string)=>boolean) {
  const bytes=new TextEncoder().encode(normalized);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  let id=(hashes as Record<string,string>)[digest];
  if(!id)return false;
  if(id!=="exit")window.dispatchEvent(new Event("rio-cheat")); // any code in a ranked save unranks it
  if(id==="finale"){
    const track=(snapshot() as {campaign?:{track?:string}}).campaign?.track;
    const finale=({police:"police:convoy",rival:"assault",money:"money:meeting",gang:"gang:convoy"} as Record<string,string>)[track??""];
    if(!finale)throw new Error("Press Play and choose a lead, then enter this code.");
    id=finale;
  }
  if(id==="helicopter"){
    if(!await fly())throw new Error("Press Play, then enter the helicopter code.");
    return true;
  }
  if(id.startsWith("spawn:")){
    // A fresh car or bike at Léo's position, and he is now driving it. No save change: it is a live in-world action.
    if(!spawn||!spawn(id.slice(6)))throw new Error("Press Play, then enter a spawn code.");
    return true;
  }
  if(id.startsWith("action:")||id.startsWith("weapon:")){
    if(!action?.(id.startsWith("action:")?id.slice(7):id))throw new Error("Press Play, then enter this code.");
    return true;
  }
  let pending:Change;
  if(id==="playtest"){
    restartPlaytest();return true;
  }
  if(id==="travel-assist"||id==="quest-replay"||id==="god"){
    const tool=id==="travel-assist"?"travel":id==="god"?"god":"replay";
    pending={tools:true,save:snapshot(),modes:{...(qaActive?modes:rememberedModes()),[tool]:true},keepHistory:qaActive&&!visitSave};
  }else if(id==="exit")pending={exit:true};
  else if(qaScenes.some(scene=>scene===id))pending={save:{prologue:{scene:id,cleaned:[]}}};
  else{
    const old=qaActive?JSON.parse(sessionStorage.getItem(QA_SAVE)??"null")??undefined:undefined;
    const next=qaCheckpoint(id,old);if(!next)return false;
    pending={save:next,keepHistory:id==="cash"||id==="late"};
  }
  go(pending);
  return true;
}
function go(next:Change){
  const kind=next.exit?"exit":next.tools?"tools":"jump";
  if(!qaActive&&!next.exit)next.modes??=rememberedModes();
  const clearTools=next.exit&&(qaActive||!next.save);
  applyNow(kind,()=>{
    // An author preview must not override the new session on a later refresh.
    const url=new URL(location.href);
    for(const key of ["visit","story","outcome","ending","review","gang","shot","fromScene"])url.searchParams.delete(key);
    if(url.href!==location.href)history.replaceState(history.state,"",url.href);
    visitSave=undefined;
    QA_SAVE="rio-qa-save";
    if(!next.exit||qaActive)persist(next);
    qaActive=!next.exit;
    modes=next.exit?{}:next.modes??modes;
    if(clearTools)forgetModes();
    else if(next.modes&&Object.keys(modes).length)writeSaveSlot(savedModeKey,JSON.stringify(modes),false);
    readModes();
  },next.exit?next.save:undefined);
}
/** Runs the same handler for the console, menu and phone. */
export let runCode:(code:string)=>Promise<boolean>=async()=>false;
export let resumeSavedCheats:()=>boolean=()=>false;
export function installQAConsole(open:()=>void,close:()=>void,fly:()=>Promise<boolean>,snapshot:()=>object,apply:Apply,spawn?:(type:string)=>boolean,action?:(name:string)=>boolean){
  applyNow=apply;
  resumeSavedCheats=()=>{
    const saved=rememberedModes();
    if(qaActive||!Object.keys(saved).length)return false;
    window.dispatchEvent(new Event("rio-cheat"));
    go({tools:true,save:snapshot(),modes:saved});
    return true;
  };
  runCode=async code=>{
    const normalized=code.trim().toUpperCase().replace(/\s+/g," ").replace(/^([A-Z]+)[\s-]+(\d{1,2})$/, "$1$2");
    if(!await command(normalized,fly,snapshot,spawn,action))return false;
    writeSaveSlot(historyKey,JSON.stringify([...new Set([normalized,...usedCodes()])]),false);
    return true;
  };
  const dialog=document.createElement("dialog");dialog.className="campaign-phone";dialog.setAttribute("aria-label","QA console");
  const form=document.createElement("form"),title=document.createElement("h2"),field=document.createElement("input"),result=document.createElement("p"),submit=document.createElement("button");
  setUiText(title, "QA console");field.type="text";field.spellcheck=false;field.autocomplete="off";field.setAttribute("aria-label","Test code");
  result.setAttribute("role","status");setUiText(submit, "Run code");submit.className="primary-action";form.append(title,field,submit,result);dialog.append(form);document.body.append(dialog);
  dialog.addEventListener("close",close);
  form.addEventListener("submit",async event=>{
    event.preventDefault();submit.disabled=true;
    // A bare number runs that row of the numbered Used-codes list below.
    const raw=field.value.trim(),byNumber=/^\d+$/.test(raw);
    const pick=byNumber?usedCodes()[Number(raw)-1]:raw;
    try{
      if(byNumber&&!pick){setUiText(result, "No code #"+raw+" in the list.");return;}
      if(await runCode(pick)){dialog.close();return;}
      setUiText(result, "Code not recognized.");
    }
    catch(error){setUiText(result, error instanceof Error&&error.message.startsWith("Press Play")?error.message:"Local test codes require HTTPS or localhost and browser storage.");}
    finally{submit.disabled=false;field.select();renderHistory();}
  });
  const history=document.createElement("section");history.className="qa-history";
  dialog.append(history);
  function renderHistory(){
    renderCodeHistory(history,code=>{field.value=code;form.requestSubmit();});
  }
  function show(){
    open();dialog.showModal();field.value="";result.textContent="";renderHistory();field.focus();
  }
  let slashAt=-Infinity;
  window.addEventListener("keydown",event=>{
    if(dialog.open){event.stopImmediatePropagation();return;}
    if(event.repeat||event.metaKey||event.ctrlKey||event.altKey||event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement)return;
    if(event.code==="Slash"){slashAt=performance.now();event.preventDefault();return;}
    if(event.code!=="KeyX"||performance.now()-slashAt>1000)return;
    slashAt=-Infinity;event.preventDefault();event.stopImmediatePropagation();
    show();
  },true);
  return show;
}
