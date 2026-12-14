import {bindMix,type Channel} from "./audio-mix";

declare global {
  interface Window {
    rioAudioContext?: AudioContext;
  }
}

const buses=new Map<Channel,GainNode>();
let limiter:DynamicsCompressorNode|undefined;
// Reuse the context the entry document may have unlocked on the original Play gesture.
export function unlockAudio() {
  const context = window.rioAudioContext ??= new AudioContext();
  if(context.state==="suspended")void context.resume().catch(()=>{});
  return context;
}
/** A limiter in front of the speakers on the shared context, so voices that pile up do not clip. */
export function cityOutput(channel:Channel="effects") {
  const ctx=unlockAudio();
  if(!limiter){
    limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-6;limiter.knee.value=0;limiter.ratio.value=20;limiter.attack.value=.003;limiter.release.value=.25;
    limiter.connect(ctx.destination);
  }
  let bus=buses.get(channel);
  if(!bus){
    bus=ctx.createGain();
    bindMix(bus,channel);
    bus.connect(limiter);
    buses.set(channel,bus);
  }
  return bus;
}
