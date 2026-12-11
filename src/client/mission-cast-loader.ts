import {missionCast} from "../campaign/mission-cast";
import type {CampaignState} from "../campaign/types";
import {castAttempts} from "./cast-person";
import {recordCastWait} from "./shot-cast";
import {retainMissionCast,warmMissionCast,type CastSkin} from "./street-actor";

export function createMissionCastLoader(){
  let active:ReturnType<typeof missionCast>|null=null;
  let controller:AbortController|undefined,cancelIdle:(()=>void)|undefined;
  let status:"loading"|"failed"|undefined,again:(()=>void)|undefined;
  function reset(){
    controller?.abort();controller=undefined;
    cancelIdle?.();cancelIdle=undefined;
    active=null;status=again=undefined;
  }
  function schedule(skins:readonly CastSkin[],signal:AbortSignal){
    let index=0;
    function next(){
      if(signal.aborted||index>=skins.length)return;
      if(typeof requestIdleCallback==="function"){
        const id=requestIdleCallback(download,{timeout:3000});
        cancelIdle=()=>cancelIdleCallback(id);
      }else{
        const id=setTimeout(download,750);
        cancelIdle=()=>clearTimeout(id);
      }
    }
    async function download(){
      cancelIdle=undefined;
      if(signal.aborted)return;
      try{await warmMissionCast([skins[index++]],signal);}
      catch{/* The live actor has its own retry when this optional fetch is needed. */}
      next();
    }
    next();
  }
  return {
    sync(state?:CampaignState){
      const plan=missionCast(state);
      if(active===plan)return;
      reset();
      active=plan;
      retainMissionCast(plan?.first,plan?.idle);
      if(!plan)return;
      const {label:phase,first,idle}=plan;
      let attempts=0;
      const start=performance.now();
      function load(){
        const attempt=controller=new AbortController();
        const pending=warmMissionCast(first,attempt.signal);
        if(!pending){status=undefined;schedule(idle,attempt.signal);return;}
        status="loading";
        void pending.then(()=>{
          if(attempt.signal.aborted)return;
          status=undefined;
          recordCastWait(phase+":preload",start);
          schedule(idle,attempt.signal);
        },error=>{
          if(attempt.signal.aborted)return;
          attempt.abort();
          console.warn("Mission cast download unavailable",phase,error);
          if(++attempts>=castAttempts){status="failed";return;}
          setTimeout(()=>{if(controller===attempt)load();},attempts*500);
        });
      }
      again=()=>{attempts=0;load();};
      load();
    },
    reset,
    dispose(){reset();retainMissionCast();},
    get status(){return status;},
    retry(){again?.();},
  };
}
