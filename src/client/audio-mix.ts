// Percentages use the previous shipped mix at first launch, including the original Music setting.
export const defaultVolumes={master:100,effects:100,dialogue:100,music:45,ambience:100};
export type Volumes=typeof defaultVolumes;
export type Channel=keyof Volumes;
const volumes={...defaultVolumes};
let muted=false;
type Listener=(levels:Readonly<Volumes>)=>void;
const listeners=new Set<Listener>();
function changed(){listeners.forEach(update=>update(volumes));}

export function isChannel(key:string):key is Channel{return Object.hasOwn(defaultVolumes,key);}
export function safeVolumes(saved:Partial<Volumes>){
  const result={...defaultVolumes};
  for(const key of Object.keys(result) as Channel[]){
    const value=saved[key];
    if(typeof value==="number"&&Number.isFinite(value))result[key]=Math.max(0,Math.min(100,Math.round(value)));
  }
  return result;
}
export function setVolumes(value:Volumes){
  const next=safeVolumes(value);
  if((Object.keys(next) as Channel[]).every(key=>volumes[key]===next[key]))return;
  Object.assign(volumes,next);
  changed();
}
export function setMixMuted(value:boolean){
  if(muted===value)return;
  muted=value;
  changed();
}
export function mixGain(channel:Channel="master"){
  return muted?0:volumes.master/100*(channel==="master"?1:volumes[channel]/100);
}
export function onMix(update:Listener){
  update(volumes);
  listeners.add(update);
  return ()=>{listeners.delete(update);};
}

// Set a new node before connecting it so a saved zero is silent even on the first frame.
export function bindMix(node:GainNode,channel:Channel){
  let live=false;
  return onMix(()=>{
    // In-world music shipped at unity. The score already has its own Music control and uses master.
    const gain=mixGain(channel)/(channel==="music"?defaultVolumes.music/100:1);
    if(live)node.gain.setTargetAtTime(gain,node.context.currentTime,.012);
    else node.gain.value=gain;
    live=true;
  });
}
