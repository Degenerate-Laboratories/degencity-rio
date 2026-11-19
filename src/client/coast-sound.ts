import surf from "../world/assets/sound/surf_far.ogg?url";
import lap from "../world/assets/sound/pier_lap.ogg?url";
import wash from "../world/assets/sound/surf_wash.ogg?url";
import gull from "../world/assets/sound/gull.ogg?url";

const banks={surf,lap,wash,gull};
const calls=[[.08,1.001],[1.161,1.404],[2.645,.904],[3.629,1.114],[4.823,1.044],[5.947,.5267]];
const breaking=[[.08,1.404],[1.564,2.054],[3.698,1.504],[5.282,1.354],[6.716,1.904],[8.7,1.154]];
export function createCoastSound(context:AudioContext,output:AudioNode) {
  const abort=new AbortController(),loops=new Map<string,GainNode>(),buffers=new Map<string,AudioBuffer>();
  let nextGull=0,nextWave=0,turn=0;
  for(const [name,url] of Object.entries(banks)) {
    void fetch(url,{signal:abort.signal}).then(res=>res.arrayBuffer()).then(data=>context.decodeAudioData(data)).then(buffer=>{
      if(abort.signal.aborted)return;
      buffers.set(name,buffer);
      if(name==="surf"||name==="lap"){
        const source=context.createBufferSource(),level=context.createGain();
        source.buffer=buffer;source.loop=true;level.gain.value=0;
        source.connect(level).connect(output);source.start();loops.set(name,level);
      }
    }).catch(()=>{});
  }
  function oneShot(name:string,slices:number[][],gain:number){
    const buffer=buffers.get(name);if(!buffer)return;
    const [start,duration]=slices[turn++%slices.length],player=context.createBufferSource(),level=context.createGain();
    player.buffer=buffer;level.gain.value=gain;player.connect(level).connect(output);
    player.onended=()=>{player.disconnect();level.disconnect();};
    player.start(0,start,duration);
  }
  return {update(distance:number,harbor:boolean){
    const now=context.currentTime,amount=Math.exp(-Math.max(0,distance)/110);
    for(const [id,g] of loops)g.gain.setTargetAtTime(amount*(id==="lap"?(harbor?2.8:0):(harbor?.21:2.35)),now,.35);
    if(amount>.24&&now>=nextGull){oneShot("gull",calls,amount*.22);nextGull=now+12+8*Math.random();}
    if(!harbor&&amount>.35&&now>=nextWave){oneShot("wash",breaking,amount*.6);nextWave=now+6+Math.random()*4;}
  },dispose(){abort.abort();loops.forEach(g=>g.disconnect());buffers.clear();}};
}
