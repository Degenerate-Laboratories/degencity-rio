import {localizeMarkup,setUiText,uiText} from "../client/ui-text";
import {createMusicBus, defaultMusicVolume} from "../client/music";
import {playGallery} from "../client/story-gallery";
import type {GallerySave} from "./story-stages";
import type {Ending} from "./types";

export function playEndingCredits(ending:Ending,save:GallerySave,volume:number,onDone:()=>void,title?:string){
  const dialog=document.createElement("dialog");
  dialog.className="ending-credits";dialog.setAttribute("aria-label","End credits");
  dialog.innerHTML=`<section class="credits-card"><img alt="Degen Labs">
    <h2>Made by Degen Labs with Claude</h2>
    <p>Three.js WebGPU · TypeScript · Vite<br>Meshy · ElevenLabs voices and music · Blender<br>Beast renderer with Qwen-Image and Sulphur-3</p>
    </section><div class="story-gallery" hidden></div><button type="button">Skip credits</button>`;
  localizeMarkup(dialog);
  dialog.querySelector("img")!.src=new URL("./credits/degen-labs.png",document.baseURI).href;
  const button=dialog.querySelector("button")!,card=dialog.querySelector("section")!;
  if(title){
    const heading=document.createElement("h2");
    setUiText(heading,title);card.prepend(heading);
  }
  const gallery=dialog.querySelector<HTMLElement>(".story-gallery")!;
  const music=createMusicBus(),slider=document.querySelector<HTMLInputElement>("#settings-music");
  music.setVolume(volume*(slider?.valueAsNumber??defaultMusicVolume));
  let stopGallery:(()=>void)|undefined,closed=false;

  function visibility(){music.mute(document.hidden);}
  function dispose(){
    if(closed)return;
    closed=true;clearTimeout(timer);stopGallery?.();music.dispose();
    window.removeEventListener("keydown",key,true);
    document.removeEventListener("visibilitychange",visibility);
    dialog.close();dialog.remove();
  }
  function done(){if(!closed){dispose();onDone();}}
  function key(e:KeyboardEvent){
    if(e.code!=="Space" && e.key!=="Escape")return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)done();
  }
  function finishSlideshow(){
    if(closed)return;
    music.select(undefined);
    dialog.classList.add("closing");
    timer=window.setTimeout(done,800);
  }
  function slideshow(){
    card.hidden=true;gallery.hidden=false;setUiText(button, "Skip slideshow");
    dialog.setAttribute("aria-label",uiText("Story artwork"));
    music.select("end-credits");visibility();
    stopGallery=playGallery(gallery,save,ending,finishSlideshow);
  }
  let timer=window.setTimeout(slideshow,8500);
  button.onclick=done;dialog.oncancel=e=>{e.preventDefault();done();};
  window.addEventListener("keydown",key,true);
  document.addEventListener("visibilitychange",visibility);
  document.body.append(dialog);dialog.showModal();button.focus();
  return dispose;
}
