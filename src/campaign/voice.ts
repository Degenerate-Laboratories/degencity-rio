import {farofaBuffer,farofaSeconds} from "./call-foley";
import takes from "./voice-index.json";
import {cityOutput} from "../client/audio-context";
const clips:Record<string,[string,number]>=Object.fromEntries(Object.entries(takes).map(([key,[file,seconds]])=>[key,[String(file),Number(seconds)]]));
let playing:AudioBufferSourceNode|undefined,volume:GainNode|undefined,sequence=0,muted=false;
export function muteCampaignVoice(on:boolean){muted=on;if(volume)volume.gain.value=on?0:.72;}
export function playCampaignVoice(who:string,text:string,sound:boolean) {
  const seq=++sequence;playing?.stop();playing=undefined;
  const take=clips[who+"|"+text];
  if(!sound||(!take&&who!=="Farofa"))return 0;
  const out=cityOutput(),ctx=out.context as AudioContext;
  function start(buffer:AudioBuffer){
    if(seq!==sequence)return;
    const src=ctx.createBufferSource(),gain=ctx.createGain();gain.gain.value=muted?0:.72;volume=gain;
    src.buffer=buffer;src.connect(gain);gain.connect(out);playing=src;
    src.onended=()=>{if(playing===src){playing=undefined;volume=undefined;}src.disconnect();gain.disconnect();};src.start();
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
