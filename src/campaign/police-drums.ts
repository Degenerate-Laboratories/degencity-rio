import {cityOutput} from "../client/audio-context";

/** A two-bar surdo and agogô phrase on the moving truck. Each hit expires on
 * its own; opening a menu or leaving the avenue stops the beat immediately. */
export function marchaDrums(){
  let until=0,beat=0,master:GainNode|undefined;
  function stop(){
    if(master){master.disconnect();master=undefined;}
    until=0;beat=0;
  }
  return {stop,update(dt:number,distance:number,audible:boolean){
    if(!audible||distance>70){stop();return;}
    const output=cityOutput("music"),ctx=output.context;
    if(!master){master=ctx.createGain();master.connect(output);}
    const now=ctx.currentTime;
    master.gain.setTargetAtTime(.48/(1+(distance/13)**2),now,.05);
    if((until-=dt)>0)return;
    until=60/108/2;
    function hit(frequency:number,end:number,strength:number,duration:number,type:OscillatorType){
      const oscillator=ctx.createOscillator(),amplitude=ctx.createGain();
      oscillator.type=type;oscillator.frequency.setValueAtTime(frequency,now);
      oscillator.frequency.exponentialRampToValueAtTime(end,now+duration);
      amplitude.gain.setValueAtTime(.0001,now);amplitude.gain.exponentialRampToValueAtTime(strength,now+.006);
      amplitude.gain.exponentialRampToValueAtTime(.0001,now+duration);
      oscillator.connect(amplitude);amplitude.connect(master!);
      oscillator.start(now);oscillator.stop(now+duration+.004);
      oscillator.onended=()=>{oscillator.disconnect();amplitude.disconnect();};
    }
    const n=beat++%16;
    if(n%4===0)hit(112,62,.61,.22,"sine");
    else if(n%4===2)hit(92,51,.77,.29,"sine");
    if([0,3,5,8,11,14].includes(n))hit(n===5||n===14?830:625,n===5||n===14?802:604,.086,.085,"triangle");
  }};
}
