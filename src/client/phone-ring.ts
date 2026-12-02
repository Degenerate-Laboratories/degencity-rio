import {cityOutput} from "./audio-context";
// A phone buzzing on silent: two short bursts.
export function buzz() {
  const out = cityOutput(), ctx = out.context, t = ctx.currentTime, hum = ctx.createOscillator(), gain = ctx.createGain();
  hum.type = "square"; hum.frequency.value = 148;
  gain.gain.value = 0;
  for (const at of [0, .45]) { gain.gain.setTargetAtTime(.05, t + at, .01); gain.gain.setTargetAtTime(0, t + at + .3, .02); }
  hum.connect(gain).connect(out); hum.start(t); hum.stop(t + 1);
}

/** A handset double-ring. Pickup or decline silences the remainder of this pulse. */
export function ringtone() {
  const out=cityOutput(),ctx=out.context,t=ctx.currentTime,gain=ctx.createGain();
  gain.gain.value=0;
  for(const at of [0,.48]){
    gain.gain.setTargetAtTime(.065,t+at,.014);
    gain.gain.setTargetAtTime(0,t+at+.29,.025);
  }
  gain.connect(out);
  const tones=[659.25,880].map(hz=>{
    const tone=ctx.createOscillator();tone.type="sine";tone.frequency.value=hz;
    tone.connect(gain);tone.start(t);tone.stop(t+.96);
    tone.onended=()=>tone.disconnect();return tone;
  });
  tones[1].onended=()=>{tones[1].disconnect();gain.disconnect();};
  return ()=>gain.disconnect();
}
