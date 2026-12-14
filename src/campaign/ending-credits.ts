import {localizeMarkup,setUiText,uiText} from "../client/ui-text";
import {createMusicBus} from "../client/music";
import {playGallery} from "../client/story-gallery";
import type {GallerySave} from "./story-stages";
import type {Ending} from "./types";
import {animateCreditsLogo} from "./credits-logo";
import {playTribute,rioTribute} from "./rio-tribute";

// The two routes share save IDs. Credit the cast and the cue from the film that actually played.
function supportingCast(ending:Ending,gang:boolean){
  if(gang)return "Neblina · Tiziu · Peixe · Bruna";
  if(ending==="police")return "Ferraz · Pinho · Coronel Bastos · Ícaro";
  if(ending==="rival-spare")return "Seu Aurélio · Valmir · Dani · Bruna";
  if(ending==="rival-kill")return "Seu Aurélio · Valmir";
  return "Dani · Seu Aurélio · Ferraz";
}

type CreditsOptions = {
  title:string; volume?:number; variant?:"gang"; onDone:()=>void;
  scoreId?:string; lastStep?:number;
};
export function playEndingCredits(ending:Ending,save:GallerySave,options:CreditsOptions){
  const {title,volume=1,onDone,lastStep=-Infinity}=options;
  // Results, early skips and a missing timeline all still know which film was chosen.
  const gang=options.variant==="gang";
  const scoreId=options.scoreId??"ending-"+(gang?ending.replace(/^rival-/,"gang-"):ending);
  const dialog=document.createElement("dialog");
  dialog.className="ending-credits";dialog.setAttribute("aria-label","End credits");
  dialog.innerHTML=`
    <div class="credits-window">
      <div class="credits-reel">
        <section class="credits-card credits-title">
          <p class="credits-label">DegenCity Rio</p>
          <h2></h2>
          <svg viewBox="0 0 184 20" aria-hidden="true">
            <path d="M2 7q15 -10 30 0t30 0t30 0t30 0t30 0t30 0M2 13q15 -10 30 0t30 0t30 0t30 0t30 0t30 0"/>
          </svg>
        </section>
        <div class="credits-roll">
          <section>
            <h3>Characters</h3>
            <p>Léo · Luana · Tomé · Nando</p>
            <p data-cast></p>
            <p class="credits-label">And, of course</p><p>Farofa</p>
          </section>
          <section>
            <h3>Story, direction and game design</h3><p>BitHighlander · Degen Labs</p>
            <p class="credits-label">Driving, collisions and vehicle audio</p><p>rferrari</p>
            <p class="credits-label">Development tools</p><p>Claude · Codex</p>
            <p class="credits-label">Game engine</p><p>Three.js · WebGPU · WebGL 2</p><p>TypeScript · Vite</p>
          </section>
          <section>
            <h3>Voices and music</h3>
            <p class="credits-label">Narrator</p><p>George · ElevenLabs</p>
            <p class="credits-label">Character voices</p><p>Pioneer · ElevenLabs</p>
            <div data-cue hidden><p class="credits-label">Ending theme</p><p lang="pt-BR"></p></div>
            ${ending==="rival-spare"?'<p class="credits-label">Bruna’s song</p><p lang="pt-BR">“Pluma Dourada”</p>':""}
            <p class="credits-label">Original score</p><p>ElevenLabs Music</p>
          </section>
          <section>
            <h3>Picture and sound</h3>
            <p class="credits-label">Character models and animation</p><p>Meshy · Blender · Adobe Mixamo</p>
            <p class="credits-label">Illustrations and film inserts</p><p>Beast · Qwen-Image · Sulphur-3</p>
            <p class="credits-label">Field recordings</p>
            <p>chris_dagorne · bruno.auzet · felix.blume</p><p>hdfreema · kyles · qubodup</p>
          </section>
          <section>
            <h3>Rio de Janeiro</h3>
            <p class="credits-label">Maps and terrain</p>
            <p lang="pt-BR">Instituto Pereira Passos</p><p lang="pt-BR">Prefeitura da Cidade do Rio de Janeiro</p>
            <p>© OpenStreetMap contributors</p>
            <p class="credits-label">Music over the credits</p>
            <p>“Morning pavement”</p><p>“The last light on the bay”</p>
          </section>
        </div>
        ${rioTribute}
        <section class="credits-card credits-end">
          <h2 lang="pt-BR">Fim</h2>
          <div class="credits-logo">
            <img alt="Degen Labs" src="./credits/degen-labs.png">
            <canvas aria-hidden="true"></canvas>
          </div>
          <p class="credits-label">© 2026 Degen Labs</p>
        </section>
      </div>
    </div>
    <div class="story-gallery" hidden></div>
    <footer><button type="button" data-pause>Pause credits</button><button type="button" data-skip>Skip credits</button></footer>`;
  localizeMarkup(dialog);
  const find=<T extends HTMLElement=HTMLElement>(selector:string)=>dialog.querySelector<T>(selector)!;
  const frame=find(".credits-window"),reel=find(".credits-reel"),gallery=find(".story-gallery");
  const button=find("button[data-skip]"),pause=find("button[data-pause]");
  setUiText(find("h2"),title);
  find("[data-cast]").textContent=supportingCast(ending,gang);
  const music=createMusicBus(volume);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const logo=reduced?undefined:animateCreditsLogo(find<HTMLCanvasElement>(".credits-logo canvas"));
  let stopGallery:(()=>void)|undefined,closed=false,paused=false,timer=0;
  let active:Animation|undefined,footage:ReturnType<typeof playTribute>|undefined;

  function visibility(){
    logo?.pause(document.hidden||paused);
    music.mute(document.hidden||paused);
    footage?.pause(document.hidden||paused);
    if(document.hidden||paused)active?.pause();else active?.play();
  }
  function dispose(){
    if(closed)return;
    logo?.dispose();
    closed=true;clearTimeout(timer);active?.cancel();stopGallery?.();footage?.dispose();music.dispose();
    window.removeEventListener("keydown",key,true);
    document.removeEventListener("visibilitychange",visibility);
    dialog.close();dialog.remove();
  }
  function done(){if(!closed){dispose();onDone();}}
  function key(e:KeyboardEvent){
    if(e.code!=="Space" && e.key!=="Escape")return;
    e.preventDefault();e.stopImmediatePropagation();
    // A second tap while stepping through the film's last line can skip the whole roll.
    if(e.code==="Space"&&performance.now()-lastStep<850)return;
    if(!e.repeat){
      if(e.code==="Space"&&document.activeElement===pause)pause.click();else done();
    }
  }
  function finishSlideshow(){
    if(closed)return;
    music.select(undefined);
    dialog.classList.add("closing");
    timer=window.setTimeout(done,800);
  }
  function slideshow(){
    pause.hidden=true;gallery.hidden=false;setUiText(button,"Skip slideshow");
    dialog.setAttribute("aria-label",uiText("Story artwork"));
    button.focus();
    music.select("end-credits");
    stopGallery=playGallery(gallery,save,ending,finishSlideshow);
  }

  // One uninterrupted crawl. The travel distance is proportional to the actual type
  // and picture layout, so phone screens and translated lines keep a readable pace.
  function runCredits(){
    footage=playTribute(frame,volume,live=>music.duck(live,live?0:1));
    const pages=reduced?Array.from(reel.querySelectorAll("section")):[reel];
    if(reduced)for(const page of pages)page.hidden=true;
    function advance(){
      if(closed)return;
      const node=pages.shift();
      if(!node){
        logo?.dispose();
        footage?.dispose();footage=undefined;
        frame.hidden=true;active=undefined;slideshow();return;
      }
      node.hidden=false;
      const duration=reduced?21000:Math.max(255000,21000*reel.offsetHeight/frame.clientHeight);
      const frames=reduced?[{opacity:1},{opacity:1}]:[{transform:"translateY(0)"},{transform:"translateY(-100%)"}];
      active=node.animate(frames,{duration,fill:"both"});
      active.onfinish=()=>{
        node.hidden=true;active?.cancel();
        advance();
      };
      visibility();
    }
    advance();
  }
  pause.onclick=()=>{
    paused=!paused;
    setUiText(pause,paused?"Resume credits":"Pause credits");
    visibility();
  };
  button.onclick=done;dialog.oncancel=e=>{e.preventDefault();done();};
  window.addEventListener("keydown",key,true);
  document.addEventListener("visibilitychange",visibility);
  document.body.append(dialog);dialog.showModal();button.focus();
  music.select("copa-day");
  void music.title(scoreId).then(name=>{
    if(!name||closed)return;
    find("[data-cue] p:last-child").textContent="“"+name+"”";
    find("[data-cue]").hidden=false;
  }).catch(()=>{/* A missing music catalogue must not block the credits. */});
  runCredits();
  return dispose;
}
