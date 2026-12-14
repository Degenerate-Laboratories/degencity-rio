import {onMix} from "./audio-mix";
import {cityOutput, unlockAudio} from "./audio-context";

// Loop masters are cut to the loop boundaries before encoding. Native media looping
// then uses the entire file without timer-driven seeks or a decoded minute of PCM.
interface Track {id:string; title:string; file:string; loopPoints:[number,number]|null}
interface Deck {audio:HTMLAudioElement; source:MediaElementAudioSourceNode; gain:GainNode}
const fadeSeconds=.8;

export function createMusicBus(trim=1){
  const base=new URL("./music/",document.baseURI);
  let tracks:Promise<Track[]>|undefined, output:GainNode|undefined;
  let current:Deck|undefined, incoming:Deck|undefined, outgoing:Deck|undefined;
  let retireTimer=0, wanted:string|undefined, revision=0, retryAt=0;
  let volume=0, level=1, ducked=false, muted=false, lastGain=-1;
  const releaseMix=onMix(({music})=>{volume=music/100*Math.min(1,Math.max(0,trim));mix();});

  function release(deck?:Deck){
    if(!deck)return;
    deck.audio.onerror=null;
    deck.audio.pause();deck.audio.removeAttribute("src");deck.audio.load();
    deck.source.disconnect();deck.gain.disconnect();
  }
  function fadeOut(){
    if(!current)return;
    clearTimeout(retireTimer);release(outgoing);
    outgoing=current;current=undefined;
    const now=outgoing.gain.context.currentTime, param=outgoing.gain.gain;
    // Anchor the outgoing ramp at the switch, even after a long steady verse.
    const level=param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(level,now).linearRampToValueAtTime(0,now+fadeSeconds);
    retireTimer=window.setTimeout(()=>{release(outgoing);outgoing=undefined;},fadeSeconds*1000);
  }
  function mix(){
    if(!output)return;
    const gain=muted?0:volume*level*(ducked ? .24 : 1);
    if(gain===lastGain)return;
    output.gain.setTargetAtTime(gain,output.context.currentTime,gain < lastGain ? .025 : .18);
    lastGain=gain;
  }
  function catalogue(){
    return tracks??=fetch(new URL("tracks.json",base)).then(async response=>{
      if(!response.ok)throw Error("Music manifest "+response.status);
      return await response.json() as Track[];
    }).catch(error=>{tracks=undefined;throw error;});
  }
  function select(id?:string){
    if(id===wanted && (!retryAt||performance.now()<retryAt))return;
    wanted=id;retryAt=0;
    const ticket=++revision;
    release(incoming);incoming=undefined;
    if(!id){fadeOut();return;}
    async function start(){
      const track=(await catalogue()).find(track=>track.id===id);
      if(ticket!==revision)return;
      if(!track){fadeOut();return;}
      const ctx=unlockAudio();
      if(!output){output=ctx.createGain();output.gain.value=0;output.connect(cityOutput("master"));mix();}
      const audio=new Audio(new URL(track.file,base).href);
      audio.loop=!!track.loopPoints;
      const gain=ctx.createGain(), source=ctx.createMediaElementSource(audio);
      gain.gain.value=0;source.connect(gain).connect(output);
      const deck={audio,source,gain};incoming=deck;
      audio.onerror=()=>{
        if(ticket!==revision)return;
        if(current===deck){release(current);current=undefined;}
        if(incoming===deck){release(incoming);incoming=undefined;}
        retryAt=performance.now()+10000;
      };
      await audio.play();
      if(ticket!==revision||incoming!==deck)return;
      fadeOut();current=deck;incoming=undefined;
      gain.gain.setValueAtTime(0,ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1,ctx.currentTime+fadeSeconds);
    }
    void start().catch(()=>{
      if(ticket!==revision)return;
      release(incoming);incoming=undefined;fadeOut();
      retryAt=performance.now()+10000;
    });
  }
  return {select,
    async title(id:string){return (await catalogue()).find(track=>track.id===id)?.title;},
    mute(active:boolean){muted=active;mix();},
    duck(active:boolean,trim=1){ducked=active;level=trim;mix();},
    dispose(){releaseMix();++revision;clearTimeout(retireTimer);release(incoming);release(current);release(outgoing);output?.disconnect();}
  };
}
