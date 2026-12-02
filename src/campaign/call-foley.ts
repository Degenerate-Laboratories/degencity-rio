import {cityOutput} from "../client/audio-context";

const bark=new URL("./sound/home/bark-2.ogg",document.baseURI);

export function playScuffle(){
  const out=cityOutput(), audio=out.context as AudioContext, start=audio.currentTime;
  const phone=audio.createBiquadFilter();phone.type="bandpass";phone.frequency.value=1300;phone.Q.value=.55;phone.connect(out);
  const level=audio.createGain();level.gain.value=.1;level.connect(phone);
  const rustle=audio.createBuffer(1,Math.floor(audio.sampleRate*.55),audio.sampleRate),samples=rustle.getChannelData(0);
  let prev=0;
  for(let i=0;i<samples.length;i++){
    prev=.72*prev+.28*(Math.random()*2-1);
    samples[i]=prev*Math.sin(Math.PI*i/samples.length);
  }
  const scuff=audio.createBufferSource();scuff.buffer=rustle;scuff.connect(level);scuff.start(start);
  const whine=audio.createOscillator(),breath=audio.createGain();
  whine.type="triangle";whine.frequency.setValueAtTime(620,start+.9);whine.frequency.linearRampToValueAtTime(475,start+1.48);
  breath.gain.setValueAtTime(.001,start+.9);breath.gain.linearRampToValueAtTime(.10,start+1.05);breath.gain.exponentialRampToValueAtTime(.001,start+1.48);
  whine.connect(breath).connect(phone);whine.start(start+.9);whine.stop(start+1.5);
  void fetch(bark).then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(bytes=>audio.decodeAudioData(bytes)).then(buffer=>{
    if(audio.currentTime>start+1)return;
    const src=audio.createBufferSource(),gain=audio.createGain();gain.gain.value=.36;src.buffer=buffer;src.connect(gain).connect(phone);
    src.onended=()=>{src.disconnect();gain.disconnect();};src.start(Math.max(audio.currentTime,start+.2));
  }).catch(()=>{});
  setTimeout(()=>phone.disconnect(),2300);
  return 2.1;
}
