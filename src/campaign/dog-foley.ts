import {cityOutput} from "../client/audio-context";

// Farofa's happy sounds, bundled in public/sound/home (see CREDITS.txt there). They play over the running line.
export type DogSound="barks"|"yips"|"pant"|"play"|"woof"|"content";
const loaded=new Map<DogSound,Promise<AudioBuffer>>();
export function farofa(sound:DogSound,gain=.7){
  const out=cityOutput(),ctx=out.context as AudioContext;
  let buffer=loaded.get(sound);
  if(!buffer){
    buffer=fetch(new URL(`./sound/home/farofa-${sound}.ogg`,document.baseURI))
      .then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(bytes=>ctx.decodeAudioData(bytes));
    loaded.set(sound,buffer);buffer.catch(()=>loaded.delete(sound));
  }
  void buffer.then(clip=>{
    const voice=ctx.createBufferSource(),level=ctx.createGain();
    voice.buffer=clip;level.gain.value=gain;voice.connect(level).connect(out);voice.start();
  },()=>{});
}
