import {farofaBuffer,farofaSeconds} from "./call-foley";
import cellMouth from "./cell-mouth.json";
import takes from "./voice-index.json";
import {cityOutput} from "../client/audio-context";
const clips:Record<string,[string,number]>=Object.fromEntries(Object.entries(takes).map(([key,[file,seconds]])=>[key,[String(file),Number(seconds)]]));
let playing:AudioBufferSourceNode|undefined,volume:GainNode|undefined,sequence=0,muted=false;
let activeSpeaker="",startTime=0;
/** Read the current syllable from the bundled recording, including runs with the output muted. */
export function syllable(who:string){
  const buffer=playing?.buffer;
  if(!playing||!buffer||activeSpeaker!==who)return 0;
  const samples=buffer.getChannelData(0),n=Math.floor((playing.context.currentTime-startTime)*buffer.sampleRate);
  let energy=0;
  for(let i=0;i<256;i++)energy+=(samples[n+i]??0)**2;
  return Math.min(1,Math.sqrt(energy/256)*5);
}
// One hex amplitude sample per 40 ms of the original cell take. Keep the same
// performance with sound disabled, and follow the audio clock once playback starts.
const cellCurves:Record<string,string>=cellMouth;
let line:{who:string;curve?:string;duration:number;time:()=>number}|undefined;
export function cellMouthOpening(who:string){
  if(line?.who!==who||!line.curve)return 0;
  const {curve,time}=line;
  const at=time()*25,frame=Math.floor(at);
  if(frame<0||frame>=curve.length)return 0;
  const start=parseInt(curve[frame],16),end=parseInt(curve[frame+1]??"0",16);
  return (start+(end-start)*(at-frame))/15;
}
export function campaignMouth(who:string){
  if(line?.who!==who)return 0;
  const buffer=playing?.buffer;
  if(playing&&buffer){
    const sample=Math.floor(line.time()*buffer.sampleRate);
    const pcm=buffer.getChannelData(0);
    let energy=0;
    for(let i=0;i<32;i++){
      const value=pcm[sample+i*8]??0;
      energy+=value*value;
    }
    return Math.min(.82,3.5*Math.sqrt(energy/32));
  }
  // Caption-only playback uses the line's duration, including when sound is disabled.
  const t=line.time();
  if(t>=line.duration)return 0;
  return .48*Math.abs(Math.sin(t*9.1)*Math.cos(t*5.2));
}
export function muteCampaignVoice(on:boolean){muted=on;if(volume)volume.gain.value=on?0:1;}
export function playCampaignVoice(who:string,text:string,sound:boolean) {
  const seq=++sequence;playing?.stop();playing=undefined;
  const take=clips[who+"|"+text];
  const curve=take&&cellCurves[take[0]],captionAt=performance.now();
  line=text?{who,curve,duration:take?.[1]??text.split(/\s+/).length*.35,time:()=>(performance.now()-captionAt)/1000}:undefined;
  if(!take&&who!=="Farofa")return 0;
  muted=!sound;
  const out=cityOutput(who==="Farofa"?"effects":"dialogue"),ctx=out.context as AudioContext;
  function start(buffer:AudioBuffer){
    if(seq!==sequence)return;
    const src=ctx.createBufferSource(),gain=ctx.createGain();gain.gain.value=muted?0:1;volume=gain;
    activeSpeaker=who;startTime=ctx.currentTime;src.buffer=buffer;src.connect(gain);gain.connect(out);playing=src;
    src.onended=()=>{if(playing===src){playing=undefined;volume=undefined;}src.disconnect();gain.disconnect();};src.start();
    if(line)line.time=()=>ctx.currentTime-startTime;
  }
  if(who==="Farofa"){
    void farofaBuffer(ctx).then(start).catch(()=>{});
    return farofaSeconds+.25;
  }
  if(who==="Tomé")void farofaBuffer(ctx).catch(()=>{});
  void fetch(new URL("./sound/campaign/"+take[0],document.baseURI)).then(async r=>{
    if(r.ok&&seq===sequence)start(await ctx.decodeAudioData(await r.arrayBuffer()));
  }).catch(()=>{});
  return take[1]+.25;
}
