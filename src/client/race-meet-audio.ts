import {cityOutput} from "./audio-context";
import type {Race} from "../drive/race";
import type {RaceStart} from "../world/circuits";

const calls=["deck-cheer-1","deck-cheer-2","deck-cheer-3"] as const;
const samples=["quadra-court-crowd","deck-party-whoop",...calls] as const;
type Sample=typeof samples[number];

/** The forecourt and the cars have separate buses. The score deck carries
 * Sinal verde straight through the start, with no second music loop here. */
export function raceMeetAudio(ctx:AudioContext){
  const buffers=new Map<Sample,AudioBuffer>();
  for(const id of samples){
    const url=new URL("./sound/voice/"+id+".ogg",document.baseURI);
    void fetch(url).then(r=>r.arrayBuffer()).then(bytes=>ctx.decodeAudioData(bytes))
      .then(b=>buffers.set(id,b)).catch(()=>{});
  }
  const crowd=ctx.createGain(),engines=ctx.createGain(),pan=ctx.createStereoPanner();
  crowd.gain.value=engines.gain.value=0;
  crowd.connect(pan).connect(cityOutput("ambience"));
  engines.connect(cityOutput("effects"));
  // Uneven exhaust pulses through two banks of cylinders. Keep most of the
  // energy below 500 Hz and vary the peak so neighbouring cars answer each other.
  const exhaust=ctx.createPeriodicWave(new Float32Array(10),
    new Float32Array([0,.44,.31,.11,.85,.17,.12,.06,.29,.07]));
  function rev(launch:boolean,side:number){
    const now=ctx.currentTime,peak=40+Math.random()*11,hold=launch?.92:.44+Math.random()*.32;
    const throttle=ctx.createGain(),position=ctx.createStereoPanner();
    position.pan.value=side;
    throttle.connect(position).connect(engines);
    throttle.gain.setValueAtTime(0,now).linearRampToValueAtTime(.065,now+.05)
      .linearRampToValueAtTime(launch?.16:.12,now+hold)
      .exponentialRampToValueAtTime(.0001,now+hold+.92);
    for(const detune of [.985,1.015]){
      const osc=ctx.createOscillator();
      osc.setPeriodicWave(exhaust);
      osc.frequency.setValueAtTime(15*detune,now)
        .exponentialRampToValueAtTime(peak*detune,now+hold*.7)
        .linearRampToValueAtTime((launch?58:peak*.92)*detune,now+hold)
        .exponentialRampToValueAtTime((launch?37:16)*detune,now+hold+.65);
      osc.connect(throttle);osc.start(now);osc.stop(now+hold+.94);
    }
  }
  function play(id:Sample,level:number,loop=false){
    const buffer=buffers.get(id);if(!buffer)return;
    const source=ctx.createBufferSource(),volume=ctx.createGain();
    source.buffer=buffer;source.loop=loop;volume.gain.value=level;
    source.connect(volume).connect(crowd);
    source.start();return source;
  }
  let at:RaceStart|undefined,bed:AudioBufferSourceNode|undefined,held:Race|undefined;
  let call=0,nextShout=0,nextRev=0,bank=1,whoop=true;
  function silence(){
    if(!at)return;
    const now=ctx.currentTime;
    crowd.gain.setTargetAtTime(0,now,.025);
    engines.gain.setTargetAtTime(0,now,.025);
    bed?.stop(now+.12);bed=at=held=undefined;
  }
  function update(venue:RaceStart,race:Race|undefined,level:number,side:number,talking:boolean){
    const now=ctx.currentTime;
    if(at!==venue){
      at=venue;nextShout=now+.55;nextRev=now+.15;
    }
    bed??=play("quadra-court-crowd",.23,true);
    const gain=level*(talking?.24:1);
    crowd.gain.setTargetAtTime(gain,now,.12);
    engines.gain.setTargetAtTime(gain,now,.08);
    pan.pan.setTargetAtTime(side*.58,now,.1);
    const grid=race?.state==="countdown",go=!!race&&race===held&&race.state==="running";
    if(grid&&held!==race)nextRev=now;
    held=grid?race:undefined;
    // At most one new rev and one shout per tick even after a lengthy pause.
    if(go||now>=nextRev){
      bank*=-1;
      rev(go,grid||go?bank*.48:side*.48+bank*.25);
      nextRev=now+(grid?1.22:3.7+Math.random()*3);
    }
    if(!talking&&(go||now>=nextShout)){
      const group=go||whoop;
      if(play(group?"deck-party-whoop":calls[call%calls.length],group?.72:.53)){
        if(!group)call++;
        whoop=!group;nextShout=now+(go?1.4:5+Math.random()*4);
      }
    }
  }
  return {update,silence};
}
