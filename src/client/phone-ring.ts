import {cityOutput} from "./audio-context";
// A phone buzzing on silent: two short bursts.
export function buzz() {
  const out = cityOutput(), ctx = out.context, t = ctx.currentTime, hum = ctx.createOscillator(), gain = ctx.createGain();
  hum.type = "square"; hum.frequency.value = 148;
  gain.gain.value = 0;
  for (const at of [0, .45]) { gain.gain.setTargetAtTime(.05, t + at, .01); gain.gain.setTargetAtTime(0, t + at + .3, .02); }
  hum.connect(gain).connect(out); hum.start(t); hum.stop(t + 1);
}
