import {setUiText} from "./ui-text";
import hashes from "./qa-console-hashes.json";
import {qaCheckpoint,qaScenes} from "../campaign/qa-checkpoints";
import {questEntry,resetQuestHistory,rewindEntries} from "./quest-replay";
const modeKey="rio-qa-tools";
type TestModes={travel?:boolean;replay?:boolean;playtest?:boolean;god?:boolean};
let modes:TestModes={};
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
export const visitSave=visitCheckpoint?()=>qaCheckpoint(visitCheckpoint):undefined;
export const QA_SAVE=visitSave?"rio-location-visit":"rio-qa-save";
const qaOn="rio-qa-on",qaScene="rio-qa-scene",qaPending="rio-qa-pending";
const session=(()=>{
  if(visitSave)return {active:true,scene:undefined};
  try{
    const pending=sessionStorage.getItem(qaPending);
    if(pending){
      sessionStorage.removeItem(qaPending);
      persist(JSON.parse(pending));
    }
    const active=sessionStorage.getItem(qaOn)==="1";
    if(active)modes=JSON.parse(sessionStorage.getItem(modeKey)??"{}")??{};
    return {active,scene:active?sessionStorage.getItem(qaScene)??undefined:undefined};
  }catch{return {active:false,scene:undefined};}
})();
// A code is written to the tab's session as if the page were loading with it.
function persist(next:{exit?:boolean;modes?:TestModes;keepHistory?:boolean;rewind?:string;scene?:string;save?:object}){
  if(next.exit){
    resetQuestHistory();
    for(const key of [qaOn,qaScene,QA_SAVE,modeKey])sessionStorage.removeItem(key);
    return;
  }
  if(next.modes)sessionStorage.setItem(modeKey,JSON.stringify(next.modes));
  if(!next.keepHistory)rewindEntries(next.rewind);
  sessionStorage.setItem(qaOn,"1");
  if(next.scene)sessionStorage.setItem(qaScene,next.scene);else sessionStorage.removeItem(qaScene);
  if(next.save)sessionStorage.setItem(QA_SAVE,JSON.stringify(next.save));else sessionStorage.removeItem(QA_SAVE);
}
export const qaActive=session.active,qaStart=session.scene;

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
/** Set by the game: puts a test campaign save in place now (undefined: only the modes changed). False sends the code through a reload. */
let applyNow:((save?:object)=>boolean)|undefined;
function reloadTest(next:object){
  sessionStorage.setItem(qaPending,JSON.stringify(next));
  // The test save alone decides where play starts: drop author links that would replay a scene over it.
  const url=new URL(location.href);for(const key of ["visit","story","outcome","gang","ending","shot","fromScene"])url.searchParams.delete(key);
  if(url.href!==location.href)location.replace(url.href);else location.reload();
}
/** The game again from dawn after the prologue (tested and accepted), in the test save. The checklist marks stay. */
export function restartPlaytest(){
  reloadTest({save:qaCheckpoint("dawn"),modes:{travel:true,replay:true,playtest:true}});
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
  ["dispatch","Money · Duda’s first parcel"],["money:last-run","Money · the fourth run"],["buyback","Money · choose with the full ransom"],
  ["money:meeting","Money · pay at the gate"],
  ["gang","Neblina · Pluma Dourada"],["gang:drive","Neblina · the drive with Thaís and Bruna"],["gang:boca","Neblina · the police to the boca"],
  ["gang:climb","Neblina · up the Ladeira to the quadra"],["gang:vouch","Neblina · walk up to Casa do Neblina"],["gang:bucket","Neblina · the bucket at 15:00"],
  ["gang:boat","Neblina · Sorriso at Posto 5"],["gang:escape","Neblina · the speedboat chase"],
  ["gang:harbour","Neblina · the marina approach"],["gang:motorcycle","Neblina · the motorcycle getaway"],["gang:garage","Neblina · inside the garage"],
  ["gang:roam","Neblina · roam the Tabajaras compound"],["gang:baile","Neblina · the paredão and the baile"],["gang:batismo","Neblina · the batismo at daybreak"],
  ["gang:hospital","Neblina · wake at Hospital do Leme"],["gang:convoy","Neblina · the column to Alto da Coruja"],["gang:gate","Neblina · the gate at Alto da Coruja"],["gang:assault","Neblina · take Alto da Coruja"],
  ["courier","Deadline · the last ten minutes"],
];
/** Starts a test save made in advance: at once in a test session, otherwise through a page load into one. */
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
  reloadTest({save,rewind:id});
}

const historyKey="rio-used-cheats";
function usedCodes():string[] {
  try {
    const saved:unknown=JSON.parse(localStorage.getItem(historyKey)??"[]");
    return Array.isArray(saved)?saved.filter((v):v is string=>typeof v==="string"):[];
  } catch {return [];}
}
function removeCode(code:string){
  try{localStorage.setItem(historyKey,JSON.stringify(usedCodes().filter(c=>c!==code)));}catch{}
}

async function command(code:string,fly:()=>Promise<boolean>,snapshot:()=>object,spawn?:(type:string)=>boolean,action?:(name:string)=>boolean) {
  const normalized=code.trim().toUpperCase().replace(/\s+/g," ").replace(/^([A-Z]+)[\s-]+(\d{1,2})$/, "$1$2");
  const bytes=new TextEncoder().encode(normalized);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  let id=(hashes as Record<string,string>)[digest];
  if(!id)return false;
  window.dispatchEvent(new Event("rio-cheat")); // any code in a ranked save unranks it
  if(id==="finale"){
    const track=(snapshot() as {campaign?:{track?:string}}).campaign?.track;
    const finale=({police:"police:convoy",rival:"assault",money:"money:meeting"} as Record<string,string>)[track??""];
    if(!finale)throw new Error("Press Play and choose a lead, then enter this code.");
    id=finale;
  }
  if(id==="helicopter"){
    if(!await fly())throw new Error("Press Play, then enter the helicopter code.");
    try {localStorage.setItem(historyKey,JSON.stringify([...new Set([normalized,...usedCodes()])]));} catch {}
    return true;
  }
  if(id.startsWith("spawn:")){
    // A fresh car or bike at Léo's position, and he is now driving it. No save change: it is a live in-world action.
    if(!spawn||!spawn(id.slice(6)))throw new Error("Press Play, then enter a spawn code.");
    try {localStorage.setItem(historyKey,JSON.stringify([...new Set([normalized,...usedCodes()])]));} catch {}
    return true;
  }
  if(id.startsWith("action:")||id.startsWith("weapon:")){
    if(!action?.(id.startsWith("action:")?id.slice(7):id))throw new Error("Press Play, then enter this code.");
    try {localStorage.setItem(historyKey,JSON.stringify([...new Set([normalized,...usedCodes()])]));} catch {}
    return true;
  }
  let pending:object;
  if(id==="playtest"){
    try {localStorage.setItem(historyKey,JSON.stringify([...new Set([normalized,...usedCodes()])]));} catch {}
    restartPlaytest();return true;
  }
  if(id==="travel-assist"||id==="quest-replay"||id==="god"){
    pending={save:snapshot(),modes:{...modes,[id==="travel-assist"?"travel":id==="god"?"god":"replay"]:true},keepHistory:qaActive&&!visitSave};
  }else if(id==="exit")pending={exit:true};
  else if(qaScenes.some(scene=>scene===id))pending={save:{prologue:{scene:id,cleaned:[]}}};
  else{
    const old=JSON.parse(sessionStorage.getItem(QA_SAVE)??"null")??undefined;
    const next=qaCheckpoint(id,old);if(!next)return false;
    pending={save:next,keepHistory:id==="cash"||id==="late"};
  }
  try {localStorage.setItem(historyKey,JSON.stringify([...new Set([normalized,...usedCodes()])]));} catch {}
  go(pending);
  return true;
}
function go(pending:object){
  // Inside a test session a campaign jump, a mode, cash or the clock happens at once. Entering the test
  // session, leaving it and prologue scenes still reload: the save slot and the screenplay are chosen at load.
  const next=pending as {exit?:boolean;modes?:TestModes;save?:{prologue?:unknown;campaign?:unknown}};
  if(qaActive&&!visitSave&&!next.exit&&!next.save?.prologue&&applyNow){
    const before=sessionStorage.getItem(QA_SAVE);
    persist(pending);
    if(next.modes){modes=next.modes;readModes();}
    if(applyNow(next.modes?undefined:next.save))return;
    if(before)sessionStorage.setItem(QA_SAVE,before);
  }
  reloadTest(pending);
}
/** Runs a code as if it were typed into the console. False when it is not a code. It may reload the page. */
export let runCode:(code:string)=>Promise<boolean>=async()=>false;
export function installQAConsole(open:()=>void,close:()=>void,fly:()=>Promise<boolean>,snapshot:()=>object,apply?:(save?:object)=>boolean,spawn?:(type:string)=>boolean,action?:(name:string)=>boolean){
  applyNow=apply;
  runCode=code=>command(code,fly,snapshot,spawn,action);
  // Dev review links: ?review=<test start id> (see testStarts / qaCheckpoint) opens that point in a playtest session.
  // ponytail: one reload into the test save; the param is dropped so a refresh keeps playing instead of restarting.
  const review=import.meta.env.DEV?new URLSearchParams(location.search).get("review"):null;
  if(review){
    const save=qaCheckpoint(review),url=new URL(location.href);url.searchParams.delete("review");
    if(save){sessionStorage.setItem(qaPending,JSON.stringify({save,modes:{travel:true,replay:true,playtest:true}}));location.replace(url.href);}
    else console.warn("Unknown review point",review);
  }
  const dialog=document.createElement("dialog");dialog.className="campaign-phone";dialog.setAttribute("aria-label","QA console");
  const form=document.createElement("form"),title=document.createElement("h2"),field=document.createElement("input"),result=document.createElement("p"),go=document.createElement("button");
  setUiText(title, "QA console");field.type="text";field.spellcheck=false;field.autocomplete="off";field.setAttribute("aria-label","Test code");
  result.setAttribute("role","status");setUiText(go, "Run code");go.className="primary-action";form.append(title,field,go,result);dialog.append(form);document.body.append(dialog);
  dialog.addEventListener("close",close);
  form.addEventListener("submit",async event=>{
    event.preventDefault();go.disabled=true;
    // A bare number runs that row of the numbered Used-codes list below.
    const raw=field.value.trim(),byNumber=/^\d+$/.test(raw);
    const pick=byNumber?usedCodes()[Number(raw)-1]:raw;
    try{
      if(byNumber&&!pick){setUiText(result, "No code #"+raw+" in the list.");return;}
      if(await command(pick,fly,snapshot,spawn,action)){dialog.close();return;}
      setUiText(result, "Code not recognized.");
    }
    catch(error){setUiText(result, error instanceof Error&&error.message.startsWith("Press Play")?error.message:"Local test codes require HTTPS or localhost and browser storage.");}
    finally{go.disabled=false;field.select();renderHistory();}
  });
  const history=document.createElement("section");history.className="qa-history";
  dialog.append(history);
  function renderHistory(){
    history.replaceChildren();
    const codes=usedCodes();
    if(!codes.length)return;
    const heading=document.createElement("h3");setUiText(heading, "Used codes");history.append(heading);
    const list=document.createElement("ol");list.className="qa-used";
    codes.forEach((code,i)=>{
      const row=document.createElement("li");
      const run=document.createElement("button");run.type="button";run.className="qa-run";
      const num=document.createElement("span");num.className="qa-num";num.textContent=String(i+1);
      const name=document.createElement("span");name.textContent=code;
      run.append(num,name);run.onclick=()=>{field.value=code;form.requestSubmit();};
      const del=document.createElement("button");del.type="button";del.className="qa-del";
      del.title="Remove";del.setAttribute("aria-label","Forget "+code);
      del.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>';
      del.onclick=()=>{removeCode(code);renderHistory();};
      row.append(run,del);list.append(row);
    });
    history.append(list);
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
