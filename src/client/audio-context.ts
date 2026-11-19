let context:AudioContext|undefined;
// A cold launch can queue Play while the renderer is downloading.
export function unlockAudio() {
  context??=new AudioContext();
  if(context.state==="suspended")void context.resume().catch(()=>{});
  return context;
}
