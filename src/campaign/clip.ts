import {mixGain,onMix} from "../client/audio-mix";
import {subtitleText} from "../client/subtitles";
import {setUiText} from "../client/ui-text";
// An action insert in the campaign: a generated clip on black, or a short card. Space, Enter or Escape skips it.
// A missing or broken clip shows its written action for four seconds instead.
import "./ending-film.css";

type ClipCaption={from:number;to:number;text:string};

export function playClip(src:string,text:string,options:{muted:boolean;captions?:readonly ClipCaption[];onDone:()=>void}){
  const dialog=document.createElement("dialog");
  dialog.className="campaign-clip";dialog.setAttribute("aria-label",src?"Cutscene":text);
  const video=document.createElement("video"),card=document.createElement("p"),caption=document.createElement("div");
  caption.className="campaign-clip-caption";caption.hidden=true;
  video.playsInline=true;video.muted=options.muted;card.hidden=true;
  const releaseMix=onMix(()=>{video.volume=mixGain(options.captions?.length?"dialogue":"effects");});
  dialog.append(video,card,caption);document.body.append(dialog);
  if(document.pointerLockElement)document.exitPointerLock();
  dialog.showModal();dialog.tabIndex=-1;dialog.focus();
  let closed=false,timer=0,showingCard=false;
  function done(){
    if(closed)return;closed=true;releaseMix();
    window.clearTimeout(timer);
    // Fade back through black to the game rather than a hard cut.
    video.pause();caption.hidden=true;dialog.classList.add("out");
    window.setTimeout(()=>{window.removeEventListener("keydown",keys,true);video.removeAttribute("src");video.load();dialog.close();dialog.remove();options.onDone();},350);
  }
  function showCard(seconds:number){
    if(closed||showingCard)return;
    showingCard=true;window.clearTimeout(timer);video.pause();video.hidden=true;caption.hidden=true;card.hidden=false;setUiText(card, text);timer=window.setTimeout(done,seconds*1000);
  }
  function keys(e:KeyboardEvent){
    if(!["Space","Enter","Escape"].includes(e.code))return;
    e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)done();
  }
  window.addEventListener("keydown",keys,true);
  dialog.oncancel=e=>e.preventDefault();
  if(!src){showCard(2.4);return done;}
  video.src=new URL("./film/cutscenes/"+src,document.baseURI).href;
  function armTimeout(){if(!closed&&!showingCard){window.clearTimeout(timer);timer=window.setTimeout(()=>showCard(4),4000);}}
  function sync(){
    armTimeout();
    const line=options.captions?.find(cue=>video.currentTime>=cue.from&&video.currentTime<cue.to)?.text;
    caption.hidden=!line||showingCard||closed;
    if(line)caption.textContent=subtitleText(line);
  }
  video.onplaying=sync;video.ontimeupdate=sync;armTimeout();
  video.onended=done;
  video.onerror=()=>{if(!closed)showCard(4);};
  void video.play().catch(()=>{if(!closed&&video.paused){video.muted=true;void video.play().catch(()=>showCard(4));}});
  return done;
}
