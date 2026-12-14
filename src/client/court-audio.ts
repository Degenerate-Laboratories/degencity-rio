import {cityOutput} from "./audio-context";

const takes=["crowd","cry","rush","snap","thump","out"] as const;
type Take=typeof takes[number];
type Point={x:number;z:number};

/** Dawn on the quadra. Keep the crowd on Ambience and the action on Effects. */
export function courtAudio(listener:Point&{heading:number}){
  const ctx=typeof window!=="undefined"&&window.rioAudioContext;
  if(!ctx)return;
  const buffers=new Map<Take,AudioBuffer>(),live=new Set<AudioBufferSourceNode>(),abort=new AbortController();
  for(const id of takes){
    const url=new URL("./sound/voice/quadra-court-"+id+".ogg",document.baseURI);
    void fetch(url,{signal:abort.signal}).then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b))
      .then(b=>{if(!abort.signal.aborted)buffers.set(id,b);}).catch(()=>{});
  }
  let crowd:GainNode|undefined,next=0,hits=0;
  function play(id:Take,volume:number,at?:Point,delay=0){
    const buffer=buffers.get(id);
    if(!ctx||!buffer)return;
    const sound=ctx.createBufferSource(),gain=ctx.createGain();
    sound.buffer=buffer;
    gain.gain.value=volume;
    sound.connect(gain);
    if(id==="crowd"){
      sound.loop=true;
      gain.connect(cityOutput("ambience"));
    }else{
      if(at){
        const pan=ctx.createStereoPanner(),dx=at.x-listener.x,dz=at.z-listener.z;
        pan.pan.value=.66*(dx*Math.cos(listener.heading)+dz*Math.sin(listener.heading))/Math.max(1,Math.hypot(dx,dz));
        sound.playbackRate.value=.93+Math.random()*.14;
        gain.connect(pan).connect(cityOutput("effects"));
      }else gain.connect(cityOutput("effects"));
    }
    live.add(sound);sound.onended=()=>live.delete(sound);
    sound.start(ctx.currentTime+delay,id==="thump"?.085:0);
    return gain;
  }
  return {
    update(counting:boolean){
      // The game stops ticking in menus and hidden tabs. Fade the crowd if updates stop.
      const now=ctx.currentTime;
      if(now<next)return;
      next=now+.15;
      crowd??=play("crowd",0);
      if(!crowd)return;
      const g=crowd.gain;
      g.cancelAndHoldAtTime(now);
      g.setTargetAtTime(counting?.29:.13,now,.08);
      g.setTargetAtTime(0,now+.24,.04);
    },
    swing(at:Point,untilHit:number){play("rush",.31,at,Math.max(0,untilHit-.3));},
    hit(at:Point){
      play(++hits%2?"thump":"snap",.71,at);
      if(hits%5===2)play("cry",.36,at,.06);
    },
    out(){
      for(const sound of live)sound.stop();
      play("out",.83);
    },
    dispose(){
      abort.abort();
      for(const sound of live)sound.stop();
      live.clear();buffers.clear();
    },
  };
}
