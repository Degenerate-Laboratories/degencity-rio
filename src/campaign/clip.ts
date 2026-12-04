// An action insert in the campaign: a generated clip on black, or a short card. Space, Enter or Escape skips it.
// A missing or broken clip shows its written action for four seconds instead.
import "./ending-film.css";

export function playClip(src:string,text:string,options:{muted:boolean;onDone:()=>void}){
  const dialog=document.createElement("dialog");
  dialog.className="campaign-clip";dialog.setAttribute("aria-label",src?"Cutscene":text);
  const video=document.createElement("video"),card=document.createElement("p");
  video.playsInline=true;video.muted=options.muted;card.hidden=true;
  dialog.append(video,card);document.body.append(dialog);
  if(document.pointerLockElement)document.exitPointerLock();
  dialog.showModal();dialog.tabIndex=-1;dialog.focus();
  let closed=false,timer=0,showingCard=false;
  function done(){
    if(closed)return;closed=true;
    window.clearTimeout(timer);
    // Fade back through black to the game rather than a hard cut.
    video.pause();dialog.classList.add("out");
    window.setTimeout(()=>{window.removeEventListener("keydown",keys,true);video.removeAttribute("src");video.load();dialog.close();dialog.remove();options.onDone();},350);
  }
  function showCard(seconds:number){
    if(closed||showingCard)return;
    showingCard=true;window.clearTimeout(timer);video.pause();video.hidden=true;card.hidden=false;card.textContent=text;timer=window.setTimeout(done,seconds*1000);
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
  video.onplaying=armTimeout;video.ontimeupdate=armTimeout;armTimeout();
  video.onended=done;
  video.onerror=()=>{if(!closed)showCard(4);};
  void video.play().catch(()=>{if(!closed&&video.paused){video.muted=true;void video.play().catch(()=>showCard(4));}});
  return done;
}
