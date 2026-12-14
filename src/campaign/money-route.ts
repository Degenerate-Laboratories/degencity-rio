import {ransomWorld} from "./ransom-world";
import {photoAction} from "./compound";
import {logDecision} from "./save";
import {compoundGate} from "./coruja-set";
import type {CampaignContext,MissionAction,MissionRoute} from "./types";

export const ransomPrice=100_000;
export const ransomAvailable=(c:CampaignContext)=>{
  const {opening,ending,flags}=c.state;
  return opening==="routes"&&!ending&&!flags.ridgeCommitted&&!flags.ransomPaid&&!flags.policeDetained&&!flags.policeCinematic&&!flags.courierRide;
};

export function bookRansom(c:CampaignContext){
  if(!ransomAvailable(c)||c.state.flags.paymentMeeting||c.cash()<ransomPrice)return;
  delete c.state.steps.trackedClue;
  delete c.state.flags.corujasPinned;
  delete c.state.phone?.waypoint;
  c.state.flags.paymentMeeting=true;
  c.state.flags.paymentVisit=false;
  c.state.track="money";
  const arrange=()=>c.say("Tomé","Rua Mário de Carvalho, in Leme. Ring the gate bell. I count.");
  if(c.makeCall)c.makeCall("Tomé",arrange);else arrange();
  (c.state.notes??={})["Tomé · payment"]="Bring R$ 100,000 to the gate on Rua Mário de Carvalho.";
  c.save();
}

export function cancelRansomMeeting(c:CampaignContext){
  if(!c.state.flags.paymentMeeting)return;
  logDecision(c.state,"money:meeting","Cancelled the meeting");
  c.state.flags.paymentMeeting=false;
  c.state.flags.paymentVisit=false;
  delete c.state.notes?.["Tomé · payment"];
}

export function moneyPhoneActions(c:CampaignContext,offerDirectCall=true){
  if(!ransomAvailable(c))return [];
  if(c.state.flags.paymentMeeting)return [{label:"Cancel the gate meeting · keep my money",use(){cancelRansomMeeting(c);c.say("Léo","Leave the envelope here. I’m keeping my options open.");c.save();}}];
  return offerDirectCall&&c.cash()>=ransomPrice?[{label:"Call Tomé · R$ 100,000 in cash",use:bookRansom}]:[];
}

function gateAction(c:CampaignContext):MissionAction{
  const {flags}=c.state;
  if(flags.paymentVisit&&!flags.poolPhotoTaken)return photoAction;
  return {
    at:compoundGate,radius:5,label:flags.poolPhotoTaken?"Pay Tomé · R$ 100,000":"Ring the bell · visit the upper bedroom",
    use(c){
      if(!ransomAvailable(c)||!c.state.flags.paymentMeeting)return;
      if(c.player.mode!=="foot"){c.say("Tomé","Leave your motor outside. Come to the bell.");return;}
      if(!c.state.flags.poolPhotoTaken&&c.cash()>=ransomPrice){
        c.state.flags.paymentVisit=true;
        c.notice("Take the exterior stair to the bedroom. Return to this bell to pay.");
        c.save();
        return;
      }
      if(!c.spend(ransomPrice)){
        c.state.flags.paymentMeeting=false;
        c.state.flags.paymentVisit=false;
        delete c.state.notes?.["Tomé · payment"];
        c.say("Tomé","Count it again. Ring me when you have the whole price.");
        c.save();
        return;
      }
      logDecision(c.state,"money:meeting","Paid after travelling independently");
      c.state.flags.ransomPaid=true;
      c.state.flags.paymentMeeting=false;
      c.state.track="money";
      c.finish("ransom");
    },
  };
}

export function createMoneyRoute():MissionRoute{
  return {
    film:ransomWorld,
    objective(c){
      if(!ransomAvailable(c)||c.state.track!=="money")return;
      if(c.state.flags.paymentMeeting)return gateAction(c);
      if(c.cash()>=ransomPrice)return {at:{...c.player,name:"Léo’s phone"},label:"Call Tomé · R$ 100,000 ready",use:bookRansom};
    },
    update(c){if(c.state.opening==="routes"&&c.state.flags.ransomPaid&&!c.state.ending)c.finish("ransom");},
  };
}
