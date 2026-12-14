import {cityOutput,unlockAudio} from "./audio-context";

type Insert="dive"|"rise";
type Cue="party-whoop"|"party-impact"|"party-plunge"|"party-rise"|"cheer-1"|"cheer-2"|"cheer-3"|"heckle-1"|"heckle-2"|"heckle-3";

/** Local G5 media only. No blocking waits, networking at boot or separate sound settings. */
export function createSurfMedia(enabled:()=>boolean){
  const clips=new Map<Insert,HTMLVideoElement>(),buffers=new Map<Cue,AudioBuffer>();
  const sources=new Set<AudioBufferSourceNode>(),abort=new AbortController();
  let timer=0;
  function warm(id:Insert){
    if(typeof window==="undefined"||clips.has(id)||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const el=document.createElement("video");
    el.muted=el.playsInline=true;el.preload="auto";el.disablePictureInPicture=true;
    el.src=new URL("./film/cutscenes/g5-"+id+".mp4",document.baseURI).href;
    el.className="surf-insert";el.setAttribute("aria-hidden","true");
    clips.set(id,el);
  }
  function warmAudio(chase:boolean){
    if(typeof window==="undefined"||!window.rioAudioContext)return;
    const ctx=window.rioAudioContext;
    const cues:Cue[]=chase?["party-plunge","party-rise","party-whoop","party-impact","cheer-1","cheer-2","cheer-3","heckle-1","heckle-2","heckle-3"]:["party-plunge"];
    for(const id of cues){
      if(buffers.has(id))continue;
      const url=new URL("./sound/voice/deck-"+id+".ogg",document.baseURI);
      void fetch(url,{signal:abort.signal}).then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b))
        .then(b=>{if(!abort.signal.aborted)buffers.set(id,b);}).catch(()=>{});
    }
  }
  function play(id:Cue,volume:number,side=0){
    const buffer=buffers.get(id);
    if(!buffer||!enabled())return;
    const ctx=unlockAudio(),src=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    src.buffer=buffer;gain.gain.value=volume;pan.pan.value=side;
    src.connect(gain).connect(pan).connect(cityOutput(id.startsWith("party-")?"effects":"dialogue"));
    sources.add(src);
    src.onended=()=>{sources.delete(src);src.disconnect();gain.disconnect();pan.disconnect();};
    src.start();
  }
  function show(id:Insert){
    const el=clips.get(id);
    play(id==="dive"?"party-plunge":"party-rise",.95);
    if(!el||el.readyState<2)return;
    // Keep the actual HUD, camera and held inputs live through the wipe.
    const hide=()=>{el.pause();el.remove();};
    el.onended=hide;el.onerror=hide;
    document.getElementById("view")?.after(el);
    timer=window.setTimeout(hide,1800);
    void el.play().then(()=>{
      el.animate([{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.52},{opacity:0}],el.duration*1000);
    }).catch(hide);
  }
  return {warm,warmAudio,play,show,dispose(){
    abort.abort();clearTimeout(timer);
    for(const el of clips.values()){el.pause();el.remove();el.removeAttribute("src");el.load();}
    for(const src of sources)src.stop();
    buffers.clear();clips.clear();
  }};
}
