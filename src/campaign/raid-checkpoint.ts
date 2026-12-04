import {compoundGate,mark,terrace} from "./coruja-set";
import {helicopterDoor,policePad} from "./police-places";
import type {CampaignState} from "./types";

export const enum RaidStage { Boarded=1, Gate, Landed, Door, After }
export const landing={...policePad,x:policePad.x-2,yaw:Math.atan2(-7.6,-2)};
export const poolDoor=mark(-4.75,-24.1,"Tomé’s pool terrace door");

export function raidRecovery(s:CampaignState|undefined){
  if(s?.track!=="police"||s.ending)return;
  switch(s.steps.raidCheckpoint){
    case RaidStage.Boarded:return {...helicopterDoor,yaw:0};
    case RaidStage.Gate:return {...compoundGate,yaw:0};
    case RaidStage.Landed:return landing;
    case RaidStage.Door:return {...poolDoor,yaw:Math.PI};
    case RaidStage.After:return {...terrace,yaw:Math.PI};
  }
}
