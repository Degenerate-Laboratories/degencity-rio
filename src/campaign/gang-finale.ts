import {assaultTuning} from "./coruja-crew";
import {compoundObjective} from "./compound";
import {logDecision} from "./save";
import {saveRivalRecovery} from "./rival-climb";
import {standoffDirector} from "./standoff";
import type {CampaignContext,CampaignState,MissionAction} from "./types";

export const G9={assault:24} as const;

export function prepareGangFinale(s:CampaignState){
  for(const key of ["rivalClimbing","rivalAlarm","ridgeCaptured","ridgeEast","ridgeFront","ridgeSafe","ridgeNoiseOff","luanaFree","farofaFree","tomeKey","poolScene","gondolaChase","gondolaDone"])
    delete s.flags[key];
  for(const key of Object.keys(s.steps))if(/^(ridge-|rival|safeSeconds|poolOutcome)/.test(key))delete s.steps[key];
  delete s.rivalPeople;delete s.rivalGuards;delete s.rivalRecovery;
  Object.assign(s.steps,{gang:G9.assault,rival:9,rivalResidents:0,rivalCorujas:assaultTuning(s).crew});
  Object.assign(s.flags,{gangConvoy:true,ridgeCommitted:true,rivalAssault:true});
}

export function createGangFinale(){
  const bedroom=standoffDirector();
  function ready(c:CampaignContext){
    return c.state.steps.gang===G9.assault&&!compoundObjective(c);
  }
  return {
    entry(at:MissionAction["at"]):MissionAction{
      return {at,label:"Take Alto da Coruja · go around the wall to the side gate",radius:18,use(c){
        if(c.player.mode!=="foot"||Math.hypot(c.player.x-at.x,c.player.z-at.z)>18)return;
        prepareGangFinale(c.state);
        c.notice("Front gate locked · follow the gold arrows around the wall");
        const here={x:c.player.x,z:c.player.z,yaw:c.player.heading,name:"Alto da Coruja · convoy arrival"};
        c.state.lastPlace=here;
        saveRivalRecovery(c.state,c.armory?.kit()??[],c.cash(),here,true);
        logDecision(c.state,"gang:assault","The Marimbondos went in on foot.");
        c.save();
      }};
    },
    objective(c:CampaignContext){return compoundObjective(c)??bedroom.action;},
    update(c:CampaignContext){if(ready(c))bedroom.approach(c);},
    dispose:bedroom.dispose,
  };
}
