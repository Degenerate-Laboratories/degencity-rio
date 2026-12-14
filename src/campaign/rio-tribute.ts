import {cityOutput,unlockAudio} from "../client/audio-context";
import {defaultVolumes} from "../client/audio-mix";

function photo(name:string){
  return `<img alt="" decoding="async" src="./credits/rio/${name}.webp">`;
}
function clip(name:string){
  return `<video ${name==="nicole"?'data-live':'muted'} loop playsinline preload="none"
    poster="./credits/rio/${name}.webp" src="./credits/rio/${name}.mp4"></video>`;
}

// The headings and captions stay in the roll even if a particular movie cannot be decoded.
export const rioTribute=`
  <div class="credits-tribute">
    <section class="rio-music">
      <h2 lang="pt-BR">A música do Rio</h2>
      <div class="rio-performance">
        ${clip("nicole")}
        <div class="rio-artist"><span>Singer</span><span>Instagram</span> @eusounicolec</div>
      </div>
      <div class="rio-row">${clip("stage")}${clip("night-market")}${clip("carnival")}</div>
    </section>
    <section>
      <h2 lang="pt-BR">Do mar à baía</h2>
      <div class="rio-row">${photo("promenade")}${clip("coast")}${photo("skyline")}</div>
      <div class="rio-row">${clip("bay")}${photo("sail")}${clip("dusk")}</div>
    </section>
    <section>
      <h2 lang="pt-BR">Obrigado, Rio</h2>
      <div class="rio-row">${photo("sunset")}${photo("boat")}${photo("friends")}</div>
      <div class="rio-row">${photo("welcome")}${photo("table")}</div>
    </section>
    <section class="credits-letter">
      <h2 lang="pt-BR">Ao povo brasileiro</h2>
      <p>To the people I met in Rio, thank you for the music, the long lunches and the room at your table.</p>
      <div class="rio-row">${photo("supper")}${photo("dinner")}</div>
      <div class="rio-signature"><span>gamedev</span> @bithighlander</div>
    </section>
  </div>`;

// Warm up in advance, then loop from the first visible edge until the last one leaves.
// Observe the actual videos so a caption alone cannot keep the live music playing.
export function playTribute(frame:HTMLElement,volume:number,setLive:(live:boolean)=>void){
  const clips=Array.from(frame.querySelectorAll("video"));
  const singer=frame.querySelector<HTMLVideoElement>("[data-live]")!;
  const inView=new Set<HTMLVideoElement>();
  let paused=true,disposed=false,source:MediaElementAudioSourceNode|undefined,gain:GainNode|undefined;
  let leaving=false;
  const level=defaultVolumes.music/100*Math.min(1,Math.max(0,volume));
  function sync(video:HTMLVideoElement){
    if(paused||!inView.has(video)){video.pause();return;}
    if(!video.paused||video.error)return;
    if(video===singer&&!source){
      try{
        const ctx=unlockAudio();
        source=ctx.createMediaElementSource(video);
        gain=ctx.createGain();
        gain.gain.value=0;
        source.connect(gain).connect(cityOutput("music"));
      }catch{video.muted=true;}
    }
    void video.play().catch(()=>{
      // Keep the poster and score if playback is blocked. Resume can retry.
      if(video===singer&&!disposed)setLive(false);
    });
  }
  function mixPerformance(){
    if(!gain||disposed||singer.muted||singer.paused)return;
    gain.gain.setTargetAtTime(leaving?0:level,gain.context.currentTime,leaving ? .28 : .1);
    setLive(!leaving);
  }
  singer.onplaying=mixPerformance;
  singer.onwaiting=singer.onended=singer.onpause=singer.onerror=()=>setLive(false);
  const preload=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting&&!disposed){
      (entry.target as HTMLVideoElement).preload="auto";
      preload.unobserve(entry.target);
    }
  },{root:frame,rootMargin:"600px 0px"});
  const observer=new IntersectionObserver(entries=>{
    if(disposed)return;
    for(const entry of entries){
      const video=entry.target as HTMLVideoElement;
      if(video===singer){
        // Bring the score back during the last sliver, before the video is paused.
        leaving=entry.boundingClientRect.top<0&&entry.intersectionRatio<.11;
        mixPerformance();
      }
      if(entry.isIntersecting)inView.add(video);
      else inView.delete(video);
      sync(video);
    }
  },{root:frame,threshold:[0,.11]});
  for(const video of clips){preload.observe(video);observer.observe(video);}
  return {
    pause(value:boolean){paused=value;for(const video of clips)sync(video);},
    dispose(){
      disposed=true;preload.disconnect();observer.disconnect();
      singer.onplaying=singer.onwaiting=singer.onended=singer.onpause=singer.onerror=null;
      for(const video of clips){video.pause();video.removeAttribute("src");video.load();}
      source?.disconnect();gain?.disconnect();setLive(false);
    }
  };
}
