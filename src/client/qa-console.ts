import hashes from "./qa-console-hashes.json";
import {qaCheckpoint,qaScenes} from "../campaign/qa-checkpoints";
export const QA_SAVE="rio-qa-save";
const qaOn="rio-qa-on",qaScene="rio-qa-scene",qaPending="rio-qa-pending";
const session=(()=>{
  try{
    const pending=sessionStorage.getItem(qaPending);
    if(pending){
      sessionStorage.removeItem(qaPending);
      const next=JSON.parse(pending);
      if(next.exit){
        for(const key of [qaOn,qaScene,QA_SAVE])sessionStorage.removeItem(key);
      }else{
        sessionStorage.setItem(qaOn,"1");
        if(next.scene)sessionStorage.setItem(qaScene,next.scene);else sessionStorage.removeItem(qaScene);
        if(next.save)sessionStorage.setItem(QA_SAVE,JSON.stringify(next.save));else sessionStorage.removeItem(QA_SAVE);
      }
    }
    const active=sessionStorage.getItem(qaOn)==="1";
    return {active,scene:active?sessionStorage.getItem(qaScene)??undefined:undefined};
  }catch{return {active:false,scene:undefined};}
})();
export const qaActive=session.active,qaStart=session.scene;

async function command(code:string) {
  const bytes=new TextEncoder().encode(code.trim().toUpperCase());
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  const id=(hashes as Record<string,string>)[digest];
  if(!id)return false;
  if(id==="exit")sessionStorage.setItem(qaPending,JSON.stringify({exit:true}));
  else if(qaScenes.includes(id as typeof qaScenes[number]))sessionStorage.setItem(qaPending,JSON.stringify({scene:id}));
  else{
    const old=JSON.parse(sessionStorage.getItem(QA_SAVE)??"null")??undefined;
    const next=qaCheckpoint(id,old);if(!next)return false;
    sessionStorage.setItem(qaPending,JSON.stringify({save:next}));
  }
  location.reload();
  return true;
}
export function installQAConsole(open:()=>void,close:()=>void){
  const dialog=document.createElement("dialog");dialog.className="campaign-phone";dialog.setAttribute("aria-label","QA console");
  const form=document.createElement("form"),title=document.createElement("h2"),field=document.createElement("input"),result=document.createElement("p"),go=document.createElement("button");
  title.textContent="QA console";field.type="password";field.autocomplete="off";field.setAttribute("aria-label","Test code");
  result.setAttribute("role","status");go.textContent="Run code";form.append(title,field,go,result);dialog.append(form);document.body.append(dialog);
  dialog.addEventListener("close",close);
  form.addEventListener("submit",async event=>{
    event.preventDefault();go.disabled=true;
    try{if(await command(field.value))return;result.textContent="Code not recognized.";}
    catch{result.textContent="Local test codes require HTTPS or localhost and browser storage.";}
    finally{go.disabled=false;field.select();}
  });
  let slashAt=-Infinity;
  window.addEventListener("keydown",event=>{
    if(dialog.open){event.stopImmediatePropagation();return;}
    if(event.repeat||event.metaKey||event.ctrlKey||event.altKey||event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement)return;
    if(event.code==="Slash"){slashAt=performance.now();event.preventDefault();return;}
    if(event.code!=="KeyX"||performance.now()-slashAt>1000)return;
    slashAt=-Infinity;event.preventDefault();event.stopImmediatePropagation();
    open();dialog.showModal();field.value="";result.textContent="";field.focus();
  },true);
}
