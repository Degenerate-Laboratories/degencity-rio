import {cityOutput} from "./audio-context";

// Bake the many tiny contacts into one playable buffer per material. A struck
// shard rings at two inharmonic frequencies. Blocks have a short, gritty knock.
function scatter(ctx:BaseAudioContext,glass:boolean){
  const rate=24000,buffer=ctx.createBuffer(1,rate,rate),samples=buffer.getChannelData(0);
  for(let i=0;i<(glass?32:68);i++){
    const pitch=glass?930+Math.random()*2180:110+Math.random()*460;
    const period=2*Math.PI*pitch/rate,decay=Math.exp(-1/(rate*(glass?.038:.015)));
    const start=Math.floor(rate*.8*Math.random()**1.32);
    let amp=(.18+Math.random()*.43)*(1-start/rate),grain=0;
    for(let j=start;j<samples.length&&amp>.001;j++){
      grain=.61*grain+.39*(2*Math.random()-1);
      const a=(j-start)*period;
      samples[j]+=amp*(glass?.61*Math.sin(a)+.32*Math.sin(a*1.69):.36*Math.sin(a)+grain);
      amp*=decay;
    }
  }
  return buffer;
}

export function collapseSound(){
  const sound=document.getElementById("sound"),map=document.getElementById("map");
  const muted=()=>document.hidden||map?.hasAttribute("open")||sound?.getAttribute("aria-pressed")==="false";
  if(!window.rioAudioContext||muted())return {update(_t:number){},dispose(){}};
  const output=cityOutput(),ctx=output.context,mix=ctx.createBiquadFilter(),master=ctx.createGain();
  mix.type="highpass";mix.frequency.value=30;mix.Q.value=.65;
  master.gain.value=.52;
  mix.connect(master).connect(output);
  // Two muffled street reflections, before the kill switch so Esc cuts the tail.
  for(const side of [-1,1]){
    const delay=ctx.createDelay(.3),wall=ctx.createBiquadFilter(),pan=ctx.createStereoPanner(),gain=ctx.createGain();
    delay.delayTime.value=side<0?.097:.182;wall.frequency.value=1100;
    pan.pan.value=side*.76;gain.gain.value=side<0?.21:.14;
    mix.connect(delay).connect(wall).connect(pan).connect(gain).connect(master);
  }

  const noise=ctx.createBuffer(1,48000,24000),data=noise.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  const glass=scatter(ctx,true),stone=scatter(ctx,false);
  const active=new Set<AudioScheduledSourceNode>();
  function voice(source:AudioScheduledSourceNode,node:AudioNode,side:number,level:number,attack:number,span:number){
    const pan=ctx.createStereoPanner(),gain=ctx.createGain(),now=ctx.currentTime;
    pan.pan.value=side;
    gain.gain.setValueAtTime(0,now).linearRampToValueAtTime(level,now+attack)
      .exponentialRampToValueAtTime(level*.25,now+attack+(span-attack)*.44)
      .exponentialRampToValueAtTime(.0001,now+span);
    node.connect(gain).connect(pan).connect(mix);
    active.add(source);
    source.onended=()=>{source.disconnect();pan.disconnect();active.delete(source);};
    if(source instanceof AudioBufferSourceNode&&source.loop)source.start(now,Math.random()*2);
    else source.start(now);
    source.stop(now+span);
  }
  function wash(side:number,hz:number,level:number,attack:number,span:number){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),now=ctx.currentTime;
    source.buffer=noise;source.loop=true;source.playbackRate.value=.71+Math.random()*.26;
    filter.frequency.setValueAtTime(hz,now).exponentialRampToValueAtTime(68,now+span);
    filter.Q.value=1.5;
    source.connect(filter);
    voice(source,filter,side,level,attack,span);
  }
  function debris(buffer:AudioBuffer,side:number,level:number,speed:number){
    const source=ctx.createBufferSource();
    source.buffer=buffer;source.playbackRate.value=speed;
    voice(source,source,side,level,.012,1/speed);
  }
  function hit(side:number,level:number,hz:number){
    // A low, short pitch drop supports the midrange crack and the slower roll.
    const bass=ctx.createOscillator(),now=ctx.currentTime;
    bass.frequency.setValueAtTime(hz,now).exponentialRampToValueAtTime(55,now+.15)
      .exponentialRampToValueAtTime(36,now+.86);
    voice(bass,bass,side*.36,.32*level,.026,.94);
    wash(side,hz*21,.41*level,.003,.32);
    wash(side,480,1.13*level,.065,1.58);
  }

  // Read the moving picture clock, including the slow-motion ramp. Each new
  // cue starts on its frame and uses the audio clock only for its own tail.
  const score:[number,()=>void][]=[
    [0,()=>{hit(0,1,145);debris(glass,.28,.16,.65);}],
    [.19,()=>{wash(-.35,275,.86,.27,2.3);debris(stone,-.46,.24,.57);}],
    [.56,()=>wash(.43,620,.38,.44,1.14)],
    [.9,()=>hit(-.39,.73,118)],
    [1.07,()=>wash(.12,1900,.34,.006,.38)],
    [1.28,()=>{hit(.48,.5,96);debris(glass,-.66,.12,.94);}],
    [1.8,()=>{hit(.34,.8,125);debris(stone,.66,.23,.72);}],
    [2.03,()=>wash(.08,1600,.38,.01,.43)],
    [2.26,()=>{hit(-.42,.56,104);wash(-.23,302,1.04,.7,2.3);}],
    [2.58,()=>debris(stone,-.52,.32,.91)],
    [2.85,()=>hit(-.32,.79,115)],
    [3.04,()=>{wash(.12,2150,.34,.006,.38);debris(glass,.58,.13,.76);}],
    [3.29,()=>hit(.41,.61,107)],
    [3.53,()=>{wash(.17,450,.98,.45,2.1);debris(stone,.57,.29,1.19);}],
    [3.9,()=>{hit(0,.95,86);debris(stone,-.46,.34,.72);}],
    [4.21,()=>wash(-.24,670,.61,.19,2.27)],
    [4.46,()=>debris(stone,.55,.21,.81)],
    [4.78,()=>debris(glass,-.39,.071,1.14)],
    [5.24,()=>debris(stone,-.55,.13,.96)],
  ];
  let next=0,done=false;
  function update(t:number){
    if(done)return;
    while(next<score.length&&t>=score[next][0]){
      const [at,play]=score[next++];
      if(t-at<.16)play();
    }
  }
  function dispose(){
    if(done)return;
    done=true;
    observer.disconnect();
    document.removeEventListener("visibilitychange",dispose);
    master.gain.setTargetAtTime(0,ctx.currentTime,.009);
    for(const source of active)source.stop(ctx.currentTime+.055);
  }
  const observer=new MutationObserver(()=>{if(muted())dispose();});
  if(sound)observer.observe(sound,{attributes:true,attributeFilter:["aria-pressed"]});
  if(map)observer.observe(map,{attributes:true,attributeFilter:["open"]});
  document.addEventListener("visibilitychange",dispose);
  return {update,dispose};
}
