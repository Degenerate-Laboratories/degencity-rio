let context:AudioContext|undefined,limiter:DynamicsCompressorNode|undefined;
// A cold launch can queue Play while the renderer is downloading.
// The page's one context: every city sound takes it, so the real Play gesture unlocks them all.
export function unlockAudio() {
  context??=new AudioContext();
  if(context.state==="suspended")void context.resume().catch(()=>{});
  return context;
}
/** A limiter in front of the speakers on the shared context, so voices that pile up do not clip. */
export function cityOutput() {
  const ctx=unlockAudio();
  if(!limiter){
    limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-6;limiter.knee.value=0;limiter.ratio.value=20;limiter.attack.value=.003;limiter.release.value=.25;
    limiter.connect(ctx.destination);
  }
  return limiter;
}
