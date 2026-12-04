import {farofaBuffer,farofaSeconds} from "./call-foley";
import takes from "./voice-index.json";
import {cityOutput} from "../client/audio-context";
const clips:Record<string,[string,number]>=Object.fromEntries(Object.entries(takes).map(([key,[file,seconds]])=>[key,[String(file),Number(seconds)]]));
let playing:AudioBufferSourceNode|undefined,volume:GainNode|undefined,sequence=0,muted=false;
let speaker="",captionStart=0,captionDuration=0,audioStart=0;
export function campaignMouth(who:string){
  if(who!==speaker)return 0;
  const buffer=playing?.buffer;
  if(playing&&buffer){
    const sample=Math.floor((playing.context.currentTime-audioStart)*buffer.sampleRate);
    const pcm=buffer.getChannelData(0);
    let energy=0;
    for(let i=0;i<32;i++){
      const value=pcm[sample+i*8]??0;
      energy+=value*value;
    }
    return Math.min(.82,3.5*Math.sqrt(energy/32));
  }
  // Caption-only playback uses the line's duration, including when sound is disabled.
  const t=performance.now()/1000-captionStart;
  if(t>=captionDuration)return 0;
  return .48*Math.abs(Math.sin(t*9.1)*Math.cos(t*5.2));
}
export function muteCampaignVoice(on:boolean){muted=on;if(volume)volume.gain.value=on?0:.72;}
export function playCampaignVoice(who:string,text:string,sound:boolean) {
  const seq=++sequence;playing?.stop();playing=undefined;
  const take=clips[who+"|"+text];
  speaker=who;captionStart=performance.now()/1000;captionDuration=take?.[1]??(text?text.split(/\s+/).length*.35:0);
  if(!sound||(!take&&who!=="Farofa"))return 0;
  const out=cityOutput(),ctx=out.context as AudioContext;
  function start(buffer:AudioBuffer){
    if(seq!==sequence)return;
    const src=ctx.createBufferSource(),gain=ctx.createGain();gain.gain.value=muted?0:.72;volume=gain;
    src.buffer=buffer;src.connect(gain);gain.connect(out);playing=src;
    src.onended=()=>{if(playing===src){playing=undefined;volume=undefined;}src.disconnect();gain.disconnect();};audioStart=ctx.currentTime;src.start();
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
