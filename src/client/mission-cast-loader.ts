import {missionCast} from "../campaign/mission-cast";
import type {CampaignState} from "../campaign/types";
import {castAttempts} from "./cast-person";
import {recordCastWait} from "./shot-cast";
import {warmMissionCast} from "./street-actor";

export function createMissionCastLoader(){
  let label:string|undefined, controller:AbortController|undefined;
  let status:"loading"|"failed"|undefined, again:(()=>void)|undefined;
  function reset(){
    controller?.abort();
    controller=undefined;
    label=status=again=undefined;
  }
  return {
    sync(state?:CampaignState){
      const plan=missionCast(state);
      if(label===plan?.label)return;
      reset();
      if(!plan)return;
      const {label:phase,skins}=plan;
      label=phase;
      let attempts=0;
      const start=performance.now();
      function load(){
        const attempt=controller=new AbortController();
        const pending=warmMissionCast(skins,attempt.signal);
        if(!pending){status=undefined;return;}
        status="loading";
        void pending.then(()=>{
          if(attempt.signal.aborted)return;
          status=undefined;
          recordCastWait(phase+":preload",start);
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
    get status(){return status;},
    retry(){again?.();},
  };
}
