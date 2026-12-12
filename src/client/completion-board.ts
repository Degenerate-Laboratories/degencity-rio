// A finished run goes to our own board (degencity.ai) under the name the player types, and to OpenGame's board
// when they are signed in there. Both wait in this browser until they get through.
import {og} from "@opengamehq/sdk";
import {setUiText,uiText} from "./ui-text";
import {runClock} from "../campaign/run-clock";
import {endingNames} from "../campaign/quest-outline";

const board = og.leaderboard("run_time");
const api = import.meta.env.DEV ? "/api/leaderboard" : "https://degencity.ai/api/leaderboard";
const prefix = "rio-completion-pending:", nameKey = "rio-runner-name";
type Run = {seconds:number; ending:string; cheated?:boolean; name?:string; sent?:boolean; scoreSent?:boolean; unlocked?:boolean; player?:string};
const pending = new Map<string, Run>();
let syncing = false;

function keep(id:string, run:Run){
  pending.set(id, run);
  try {localStorage.setItem(prefix+id, JSON.stringify(run));} catch { /* Keep the result in memory for this visit. */ }
}
function drop(id:string){
  pending.delete(id);
  try {localStorage.removeItem(prefix+id);} catch { /* Both boards ignore a repeat. */ }
}

export function queueCompletion(id:string, seconds:number, ending:string, cheated:boolean){
  const run:Run={seconds, ending, cheated, player:og.player.id??undefined};
  keep(id,run);
}

// The finish is saved before the credits. Only ask once Results owns the screen,
// including when a player closed the tab during the roll and came back later.
export function promptCompletion(id:string){
  const run=pending.get(id);
  if(!run||run.name||run.sent)return;
  const dialog=document.createElement("dialog");dialog.className="campaign-phone";
  const title=document.createElement("h2"),about=document.createElement("p"),form=document.createElement("form"),
    input=document.createElement("input"),send=document.createElement("button"),skip=document.createElement("button");
  title.textContent=runClock(run.seconds);
  setUiText(about,"Enter a username for the leaderboard. Your name, time and ending are public.");
  input.setAttribute("aria-label",uiText("Username"));
  input.autocomplete="off";
  input.required=true;input.minLength=2;input.maxLength=20;input.pattern="[\\p{L}\\p{N} _.\\-]+";
  try {input.value=localStorage.getItem(nameKey)??og.player.handle??"";} catch {input.value=og.player.handle??"";}
  input.addEventListener("keydown",e=>{if(e.key!=="Escape")e.stopPropagation();});
  setUiText(send,"Post my time");
  setUiText(skip,"Skip");skip.type="button";skip.onclick=()=>dialog.close();
  form.onsubmit=e=>{
    e.preventDefault();
    const name=input.value.trim();if(name.length<2)return;
    try {localStorage.setItem(nameKey,name);} catch { /* Asked again next time. */ }
    run.name=name;keep(id,run);dialog.close();
    void sync().then(openCompletionBoard);
  };
  form.append(input,send,skip);dialog.append(title,about,form);
  dialog.addEventListener("close",()=>{dialog.remove();if(!run.name){run.sent=true;keep(id,run);void sync();}},{once:true});
  document.body.append(dialog);dialog.showModal();
}

async function sync(){
  if(syncing||!navigator.onLine)return;
  syncing=true;
  try {
    for(const [id,run] of pending){
      if(!run.sent&&run.name){
        try {
          const response=await fetch(api,{method:"POST",body:JSON.stringify({runId:id,name:run.name,seconds:run.seconds,ending:run.ending,cheated:!!run.cheated}),signal:AbortSignal.timeout(5000)});
          // A refused run stays refused; only a busy or broken server is tried again.
          if(response.status<500&&response.status!==429){run.sent=true;keep(id,run);}
        } catch { /* Offline or blocked: try again later. */ }
      }
      const player=og.player.id;
      // OpenGame's board only sorts by time, so cheated runs stay off it.
      const hosted=og.capabilities.includes("leaderboards")&&!og.env.preview&&!run.cheated;
      if(hosted&&player&&(!run.player||run.player===player)){
        run.player=player;
        if(!run.scoreSent){
          const result=await board.submit(run.seconds,{mode:run.ending});
          if(result.ok&&result.value.state==="ok")run.scoreSent=true;
        }
        if(!run.unlocked)run.unlocked=(await og.achievements.unlock("campaign_complete")).ok;
        keep(id,run);
      }
      if(run.sent&&(og.env.embedded&&!run.cheated?run.scoreSent&&run.unlocked:true))drop(id);
    }
  } finally {syncing=false;}
}

export function watchCompletionBoard(){
  try {
    for(const key of Object.keys(localStorage)){
      if(key.startsWith(prefix))pending.set(key.slice(prefix.length),JSON.parse(localStorage.getItem(key)!));
    }
  } catch { /* Play works with storage disabled. */ }
  document.querySelectorAll<HTMLButtonElement>("[data-completion-board]").forEach(button=>{button.hidden=false;});
  void og.init().then(()=>{og.player.onChange(()=>void sync());void sync();});
  window.addEventListener("online",()=>void sync());
  window.setInterval(()=>{if(!document.hidden&&pending.size)void sync();},30_000);
}

export function openCompletionBoard(){
  const dialog=document.createElement("dialog");
  dialog.className="campaign-phone";
  const title=document.createElement("h2"),status=document.createElement("p"),list=document.createElement("ol"),close=document.createElement("button");
  setUiText(title,"Fastest runs");
  setUiText(status,"Loading…");
  setUiText(close,"Back");
  close.onclick=()=>dialog.close();
  dialog.append(title,status,list,close);
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
  void fetch(api,{signal:AbortSignal.timeout(5000)}).then(r=>r.json()).then((rows:{name:string;seconds:number;ending:keyof typeof endingNames;cheated:boolean}[])=>{
    setUiText(status,rows.length?"Real time from New game to the ending.":"No times yet.");
    for(const row of rows){
      const item=document.createElement("li");
      item.textContent=`${runClock(row.seconds)}${row.cheated?"*":""} · ${row.name} · ${uiText(endingNames[row.ending]??row.ending)}${row.cheated?" · * "+uiText("cheats used"):""}`;
      list.append(item);
    }
  }).catch(()=>setUiText(status,"Leaderboard unavailable."));
}
