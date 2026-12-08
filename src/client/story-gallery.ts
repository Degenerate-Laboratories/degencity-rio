import {setUiText} from "./ui-text";
import {readSaveSlot} from "./save-storage";
import {unlockedStages, type GallerySave, type StoryStage} from "../campaign/story-stages";
import type {Ending} from "../campaign/types";

interface Piece {id:string; src:string; title:string; caption:string; stage:StoryStage; order:number}
const root=new URL("./",document.baseURI);
const manifest=new URL("art/story/manifest.json",root);
let catalogue: Promise<Piece[]> | undefined;

function pieces(){
  return catalogue??=fetch(manifest,{signal:AbortSignal.timeout(8000)}).then(async response=>{
    if(!response.ok)throw new Error("Story artwork unavailable");
    const data=await response.json();
    return (data.pieces as Piece[]).filter(p=>p && [p.id,p.src,p.title,p.caption,p.stage].every(s=>typeof s==="string") && Number.isFinite(p.order));
  }).catch(()=>{catalogue=undefined;return [];});
}

function shuffled<T>(group:T[]){
  for(let i=group.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [group[i],group[j]]=[group[j],group[i]];
  }
  return group;
}

// Catalogue paths may be relative to the manifest or rooted at the game's static mount.
function imageUrl(src:string){
  const file=src.replace(/^\/?(?:public\/)?(art\/)/,"$1");
  return new URL(file,file.startsWith("art/")?root:manifest).href;
}

export function playGallery(host:HTMLElement,save:GallerySave,ending?:Ending,onEnd?:()=>void){
  const stages=unlockedStages(save);
  let stopped=false, timer=0, decodeTimer=0, pending:HTMLImageElement|undefined;
  let queue:Piece[]=[],index=0,visible:HTMLElement|undefined;
  function stop(){
    stopped=true;clearTimeout(timer);clearTimeout(decodeTimer);
    pending?.removeAttribute("src");host.replaceChildren();
  }
  async function advance(){
    if(stopped)return;
    if(index>=queue.length){
      if(ending || !queue.length){onEnd?.();return;}
      index=0;
    }
    const piece=queue[index++];
    const img=new Image();
    img.alt="";img.decoding="async";img.fetchPriority="low";img.src=imageUrl(piece.src);
    pending=img;
    try{
      await Promise.race([img.decode(),new Promise<never>((_,reject)=>{decodeTimer=window.setTimeout(reject,8000);})]);
    }catch{
      if(stopped)return;
      queue.splice(--index,1);
      timer=window.setTimeout(advance,0);return;
    }finally{
      clearTimeout(decodeTimer);pending=undefined;
    }
    if(stopped)return;
    const slide=document.createElement("figure"),caption=document.createElement("figcaption");
    const title=document.createElement("strong"),line=document.createElement("span");
    slide.dataset.stage=piece.stage;slide.dataset.piece=piece.id;
    setUiText(title, piece.title);setUiText(line, piece.caption);
    caption.append(title,line);slide.append(img,caption);
    if(visible){visible.setAttribute("aria-hidden","true");visible.classList.remove("current");}
    // Keep just the outgoing picture behind the dissolve.
    if(visible)visible.previousElementSibling?.remove();
    host.append(slide);
    visible=slide;slide.classList.add("current");
    if(ending || queue.length>1)timer=window.setTimeout(advance,ending?Math.min(6500,102000/queue.length):5000);
  }
  void pieces().then(all=>{
    if(stopped)return;
    const unlocked=all.filter(p=>stages.includes(p.stage));
    const last="ending-"+ending;
    queue=ending?unlocked.sort((a,b)=>Number(a.stage===last)-Number(b.stage===last)||a.order-b.order)
      :stages.reverse().flatMap(stage=>shuffled(unlocked.filter(piece=>piece.stage===stage)));
    void advance();
  });
  return stop;
}

// The entry runs before the game bundle and its save migrations. Read only the active slot
// here, including a QA checkpoint which the next page is about to consume.
export function entryGallerySave():GallerySave {
  try {
    const pending=JSON.parse(sessionStorage.getItem("rio-qa-pending")??"null");
    if(pending && !pending.exit)return pending.save??{};
    if(!pending && sessionStorage.getItem("rio-qa-on")==="1")return JSON.parse(sessionStorage.getItem("rio-qa-save")??"{}")??{};
  } catch { /* Device storage can still be available. */ }
  try{return JSON.parse(readSaveSlot("rio-save",false)??"{}")??{};}catch{return {};}
}
