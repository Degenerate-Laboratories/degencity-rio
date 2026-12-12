import {localizeMarkup,setUiText,uiText} from "../client/ui-text";
import {createMusicBus, defaultMusicVolume} from "../client/music";
import {playGallery} from "../client/story-gallery";
import type {GallerySave} from "./story-stages";
import type {Ending} from "./types";

// The two routes share save IDs. Credit the cast and the cue from the film that actually played.
function supportingCast(ending:Ending,gang:boolean){
  if(gang)return "Neblina · Tiziu · Peixe · Bruna";
  if(ending==="police")return "Ferraz · Pinho · Coronel Bastos · Ícaro";
  if(ending==="rival-spare")return "Seu Aurélio · Valmir · Dani · Bruna";
  if(ending==="rival-kill")return "Seu Aurélio · Valmir";
  return "Dani · Seu Aurélio · Ferraz";
}

export function playEndingCredits(ending:Ending,save:GallerySave,volume:number,onDone:()=>void,title:string,scoreId?:string){
  const dialog=document.createElement("dialog");
  dialog.className="ending-credits";dialog.setAttribute("aria-label","End credits");
  dialog.innerHTML=`
    <section class="credits-card credits-title">
      <p class="credits-label">DegenCity Rio</p>
      <h2></h2>
      <svg viewBox="0 0 184 20" aria-hidden="true">
        <path d="M2 7q15 -10 30 0t30 0t30 0t30 0t30 0t30 0M2 13q15 -10 30 0t30 0t30 0t30 0t30 0t30 0"/>
      </svg>
    </section>
    <section class="credits-card credits-letter" hidden>
      <h2 lang="pt-BR">Ao povo brasileiro</h2>
      <p>My travels in Brazil inspired this game.</p>
      <p>To everyone who made room for me, thank you. Every time someone pulls up another chair at Léo’s table, I’m thinking of you.</p>
      <em lang="pt-BR">Com carinho e gratidão.</em>
    </section>
    <div class="credits-window" hidden>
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
    </div>
    <section class="credits-card credits-end" hidden>
      <h2 lang="pt-BR">Fim</h2>
      <img alt="Degen Labs" src="./credits/degen-labs.png">
      <p class="credits-label">© 2026 Degen Labs</p>
    </section>
    <div class="story-gallery" hidden></div>
    <footer><button type="button" data-pause>Pause credits</button><button type="button" data-skip>Skip credits</button></footer>`;
  localizeMarkup(dialog);
  const find=<T extends HTMLElement=HTMLElement>(selector:string)=>dialog.querySelector<T>(selector)!;
  const opening=find(".credits-title"),letter=find(".credits-letter"),end=find(".credits-end");
  const frame=find(".credits-window"),roll=find(".credits-roll"),gallery=find(".story-gallery");
  const button=find("button[data-skip]"),pause=find("button[data-pause]");
  setUiText(find("h2"),title);
  find("[data-cast]").textContent=supportingCast(ending,!!scoreId?.startsWith("ending-gang-"));
  const music=createMusicBus(),slider=document.querySelector<HTMLInputElement>("#settings-music");
  music.setVolume(volume*(slider?.valueAsNumber??defaultMusicVolume));
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let stopGallery:(()=>void)|undefined,closed=false,paused=false,timer=0;
  let active:Animation|undefined;

  function visibility(){
    music.mute(document.hidden||paused);
    if(document.hidden||paused)active?.pause();else active?.play();
  }
  function dispose(){
    if(closed)return;
    closed=true;clearTimeout(timer);active?.cancel();stopGallery?.();music.dispose();
    window.removeEventListener("keydown",key,true);
    document.removeEventListener("visibilitychange",visibility);
    dialog.close();dialog.remove();
  }
  function done(){if(!closed){dispose();onDone();}}
  function key(e:KeyboardEvent){
    if(e.code!=="Space" && e.key!=="Escape")return;
    e.preventDefault();e.stopImmediatePropagation();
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

  // Only animate the currently visible page. Skip or replay can cancel the whole sequence at any point.
  function show(node:HTMLElement,ms:number,next:()=>void,scroll=false){
    node.hidden=false;
    const frames=scroll?[{transform:"translateY(100vh)"},{transform:"translateY(-100%)"}]
      :reduced?[{opacity:1},{opacity:1}]
      :[{opacity:0},{opacity:1,offset:700/ms},{opacity:1,offset:1-700/ms},{opacity:0}];
    active=node.animate(frames,{duration:ms,fill:"both"});
    active.onfinish=()=>{
      if(closed)return;
      node.hidden=true;
      active?.cancel();active=undefined;
      next();
    };
    visibility();
  }
  function runRoll(){
    frame.hidden=false;
    const finish=()=>{frame.hidden=true;show(end,5500,slideshow);};
    if(!reduced){show(roll,42000,finish,true);return;}
    const pages=Array.from(roll.querySelectorAll("section"));
    for(const page of pages)page.hidden=true;
    function advance(){
      const page=pages.shift();
      if(page)show(page,8400,advance);else finish();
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
  if(scoreId)void music.title(scoreId).then(name=>{
    if(!name||closed)return;
    find("[data-cue] p:last-child").textContent="“"+name+"”";
    find("[data-cue]").hidden=false;
  }).catch(()=>{/* A missing music catalogue must not block the credits. */});
  show(opening,4800,()=>show(letter,13500,runRoll));
  return dispose;
}
