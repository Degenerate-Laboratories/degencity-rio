import {compoundGate,mark} from "./coruja-set";
import {helicopterDoor,policePad} from "./police-places";
import type {CampaignState} from "./types";

export const enum RaidStage { Boarded=1, Gate, Landed, Door, After }
export const landing={...policePad,x:policePad.x-2,yaw:Math.atan2(-7.6,-2)};
export const poolDoor=mark(-4.75,-24.1,"Tomé’s pool terrace door");
export const bedroomStair={...mark(-22.75,-3.55,"Tomé’s bedroom stair"),arrivalHeading:0};
export const bedroomEntry={...mark(-22.75,-14.15,"Tomé and Luana’s bedroom"),arrivalHeading:-.68};
export const bedroomMeet={...mark(-25.3,-16.15,"Tomé and Luana’s bedroom"),arrivalHeading:0};

export function raidRecovery(s:CampaignState|undefined){
  if(s?.track!=="police"||s.ending)return;
  switch(s.steps.raidCheckpoint){
    case RaidStage.Boarded:return {...helicopterDoor,yaw:0};
    case RaidStage.Gate:return {...compoundGate,yaw:0};
    case RaidStage.Landed:return landing;
    // These values used to resume at the pool. Keep the save keys and advance
    // the recovery marks to the matching beat of the bedroom scene.
    case RaidStage.Door:{
      if(s.flags.poolPhotoTaken)return {...bedroomMeet,yaw:0};
      const at=s.lastPlace;
      if(at&&at.x>bedroomEntry.x-12&&at.x<bedroomEntry.x+3&&at.z<bedroomEntry.z+1.3&&at.z>bedroomEntry.z-12)return at;
      return {...bedroomStair,yaw:0};
    }
    case RaidStage.After:return {...bedroomEntry,yaw:Math.PI};
  }
}
