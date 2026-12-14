import {standoffDirector} from "./standoff";
import {campaignPerformance} from "../story/performance";
import {syllable} from "./voice";
import {CastPerson} from "../client/cast-person";
import {bedroomEntry,bedroomStair,landing,RaidStage} from "./raid-checkpoint";
import {logDecision} from "./save";
import type { CampaignContext, MissionAction, MissionRoute, Place } from "./types";
import { compoundObjective, photoAction, yardSecured } from "./compound";
import { cell, interview, firstPost, marchStart, marchPosition, rally, secondPost, stationDesk, stationExit, supportVan, Step } from "./police-places";
import {dopaLocal} from "../world/dopa-site";
import { createPoliceWorld } from "./police-world";
import { raidMusterNote } from "./place-names";
import {kerbParking} from "./motorcycle-parking";

export const policeMusterMinutes = 24*60 + 17*60 - (6*60+12);
export {Step} from "./police-places";
const step = (ctx: CampaignContext) => ctx.state.steps.policeStep || Step.Report;
const trust = (ctx: CampaignContext) => ctx.state.steps.policeTrust || 0;

function advance(ctx: CampaignContext, next: Step, points=0) {
  ctx.state.steps.policeStep=next;
  ctx.state.steps.policeTrust=trust(ctx)+points;
  ctx.save();
}
function closeFile(ctx: CampaignContext) {
  ctx.cancelCall?.("convoy-warning");
  ctx.state.flags.policeClosed=true;ctx.state.flags.policeDetained=false;
  if(ctx.state.track==="police") ctx.state.track=undefined;
  ctx.save();
}
/** Bastos asks Léo to spy on an invented march over beach-kiosk licence renewals. */
export function createPoliceRoute(): MissionRoute {
  const world=createPoliceWorld(),bedroom=standoffDirector();
  let escort:CastPerson|undefined;
  function dismissEscort(){escort?.dispose();escort=undefined;}
  function escortShot(c:CampaignContext,at:Place,door:boolean){
    dismissEscort();
    const speaker=door?"Léo":"Pinho";
    escort=new CastPerson(door?"leo":"police-1","finale",c.scene);
    const x=at.x+(door?1.4:-1.55),z=at.z+.45,y=c.ground(x,z);
    escort.face=escort.forced=true;escort.gesture=door?"look":"idle";
    escort.root.position.set(x,y,z);escort.root.rotation.y=door?-.7:1.4;
    campaignPerformance([escort],escort,escort,()=>syllable(speaker));
    c.shot({x:x+(door?-2.2:1.8),y:y+1.58,z:z+1.35},{x,y:y+1.35,z},Infinity,
      ()=>escort?.actor?.root.visible?"ready":escort?.failedLoads?"failed":"loading",true);
  }
  function radioOnLanding(c:CampaignContext){
    escortShot(c,landing,false);
    c.say("Pinho","Boots down. I’ve got Farofa’s side. Go find Luana.","POLICE");
    c.cue?.(done=>{c.state.flags.heardOnPad=true;dismissEscort();c.endShot?.();c.save();done();});
  }
  function followEscort(c:CampaignContext){
    if(c.player.mode!=="foot"||c.scenePending||Math.hypot(c.player.x-bedroomStair.x,c.player.z-bedroomStair.z)>2.4)return;
    c.state.steps.raidCheckpoint=RaidStage.Door;c.save();
    escortShot(c,bedroomStair,true);
    c.say("Léo","Let me get a closer look on foot.");
    c.cue?.(done=>{dismissEscort();c.endShot?.();done();});
  }
  function startDeparture(ctx:CampaignContext) {
    // ponytail: the flag keeps its old name; it now only marks that the finale has begun.
    ctx.state.flags.gondolaChase=true;
    ctx.finish("police");
  }
  // The station's dialogue scenes: a camera cut between lines, and the room given back at the end.
  const cut=(c:CampaignContext,name:string)=>c.cue?.(done=>{world.stationShot(c,name);done();});
  const release=(c:CampaignContext,then?:()=>void)=>c.cue?.(done=>{world.stationRelease(c);then?.();done();});
  function board(c:CampaignContext){
    c.state.steps.raidCheckpoint=RaidStage.Boarded;
    c.state.flags.convoyRiding=true;c.state.flags.ridgeCommitted=true;
    if(c.player.mode==="drive")c.travel(world.boardAt());
    c.say("Pilot","Feet on the step, Léo. That empty seat by the door is yours.","POLICE");
    c.say("Pinho","I can see your shoes from the pickup, Léo. Tie that left one.","POLICE");
  }
  function rideLines(c:CampaignContext){
    const f=c.state.flags,m=c.state.steps.policeConvoyDistance??0,gate=world.gateAt();
    if(m>gate*.18&&!f.raidScanner){
      f.raidScanner=true;
      c.say("Léo","Nando’s scanner fits the march recorder. Hear that second voice? That’s their channel.","POLICE");
      c.say("Coruja lookout","Tomé, that blue pickup just turned off Gustavo Sampaio. There’s a bird over it.","CORUJAS");
    }
    if(m>gate*.45&&!f.convoyRadio){
      f.convoyRadio=true;
      c.say("Coronel Bastos","Column, this is Bastos. Guns free. Keep them off my tank until it opens that gate.","POLICE");
      c.say("Ferraz","I’ve got the window seat in the first van. Save me the walk up those stairs.","POLICE");
      c.say("Van driver","Both vans with you, Coronel. I’ve got Pinho in the mirror.","POLICE");
    }
    if(m>gate-140&&!f.convoyGate){
      f.convoyGate=true;
      c.say("Tomé","Get away from the gate. You’ll hear me better from the yard.","CORUJAS");
    }
  }
  function arrive(c:CampaignContext){
    const f=c.state.flags;f.convoyRiding=false;f.airRaid=false;c.raidTargets=undefined;world.disembark();c.endShot?.();
    c.state.steps.raidCheckpoint=RaidStage.Landed;
    c.travel(landing,landing.yaw);c.arm?.();
    advance(c,Step.Assault);
    radioOnLanding(c);
  }
  function action(at:Place,label:string,use:(ctx:CampaignContext)=>void,radius=3):MissionAction {
    return {at,label,use,radius};
  }
  function handIn(ctx:CampaignContext) {
    ctx.say("Léo","The organiser’s folder. Those figures in the margin, capitão. Why are they all Sundays?");
    if(trust(ctx)<5){
      logDecision(ctx.state,"police:report","Convoy refused");
      ctx.say("Ferraz","You heard a crowd singing. I asked for evidence. Find another way up that hill.");
      closeFile(ctx);return;
    }
    ctx.say("Ferraz","Rua Gustavo Sampaio, in Leme. Seventeen hundred on day two. Bastos leaves on the minute.");
    ctx.say("Nando","Gustavo Sampaio is in Notes. Early is good. Late is alone.");
    (ctx.state.notes??={})["Raid muster"]=raidMusterNote;
    logDecision(ctx.state,"police:report","Convoy invitation");advance(ctx,Step.Muster);
  }
  // Only the foot route points at the marchers. Keep this true when Léo
  // returns to a vehicle partway through the assignment or reloads a save.
  let parking:{stage:Step;block:number;at:Place}|undefined;
  function parkForMarch(ctx:CampaignContext,stage:Step):MissionAction {
    // Re-route only when the procession reaches the next stretch of street.
    const block=stage===Step.Phone?Math.round((ctx.state.steps.policeMarchDistance??36)/20):0;
    if(!parking||parking.stage!==stage||parking.block!==block){
      const stop=stage===Step.Truck?marchStart:stage===Step.ListenOne?firstPost:
        stage===Step.ListenTwo?secondPost:stage===Step.Phone?{...marchPosition(block*20),name:"Ícaro"}:stage===Step.Choice?supportVan:rally;
      const bay=kerbParking(stop);
      parking={stage,block,at:{name:"Atlântica · March parking",x:bay?.x??stop.x-18,z:bay?.z??stop.z-9}};
    }
    const prerequisite=ctx.player.speedKmh>3.9?"Stop at the curb · Join the march on foot":
      ctx.player.canExit===false?"Pull into a clear spot to get out":"E · Join the march on foot";
    return {at:parking.at,label:"Park on Atlântica · Join the march on foot",radius:32,prerequisite,use(){}};
  }
  function objective(ctx:CampaignContext):MissionAction|undefined {
    if(ctx.state.opening!=="routes"||ctx.state.track!=="police"||ctx.state.flags.policeClosed||ctx.state.ending)return;
    const stage=step(ctx);
    if(stage>=Step.Truck&&stage<=Step.ReportBack&&ctx.player.mode==="drive")return parkForMarch(ctx,stage);
    switch(stage) {
      case Step.Report: return action(stationDesk,ctx.state.flags.goldSold?"Show Ferraz the jeweller’s evidence":"Show Ferraz the gold at Posto 6",c=>{
        logDecision(c.state,"police","Brought evidence to Ferraz");if(!c.state.flags.goldSold)c.state.flags.goldGiven=true;
        cut(c,"desk-wide");
        c.say("Léo","Bom dia. I need to report something. Is there someone I can talk to?");
        cut(c,"desk-ferraz");
        c.say("Ferraz","Bom dia. It’s Sunday, so you get me. Capitão Ferraz. Sit if you want, the chairs don’t bite.");
        cut(c,"desk-leo");
        c.say("Léo","I’ll stand. Thank you.");
        cut(c,"desk-ferraz");
        c.say("Ferraz","Wait. I know you. Nando’s friend. The one with the motorcycle. You look like you slept in a ditch.");
        cut(c,"desk-leo");
        c.say("Léo","I didn’t sleep. My girlfriend, my dog. Os Corujas took both last night. Tomé himself came to the door.");
        cut(c,"desk-ferraz");
        c.say("Ferraz","Tomé doesn’t come to doors. Tomé sends boys.");
        cut(c,"desk-leo");
        c.say("Léo","He came to mine. Then this was in her bag.");
        cut(c,"desk-ferraz");
        c.say("Ferraz","Heavy. Who gives a girl from the morro a chain like this?");
        cut(c,"desk-leo");
        c.say("Léo","That’s what I want you to ask him.");
        cut(c,"desk-ferraz");
        c.say("Ferraz","We’ll ask. First a statement, so it’s on paper. Pinho, take him in the back. Get him some water.");
        c.say("Pinho","This way, irmão.");
        release(c);
        advance(c,Step.Search);
      });
      case Step.Search:return action(interview,"Give your statement to Pinho",c=>{
        delete c.state.flags.returnForStatement;
        logDecision(c.state,"police:search","Gave a statement");c.state.minutes+=360;c.state.flags.policeDetained=true;
        cut(c,"room-wide");
        c.say("Pinho","Name, address, what they took. Slowly. I type with two fingers.");
        cut(c,"room-leo");
        c.say("Léo","Santa Marta, the top row. Luana. And Farofa, my dog.");
        cut(c,"room-pinho");
        c.say("Pinho","The dog goes in the statement? Fine. The dog goes in the statement.");
        c.say("Pinho","Stand up. Arms out. Everybody gets searched. It’s not personal.");
        cut(c,"room-search");
        c.say("Léo","I came here to report a kidnapping.");
        c.clip?.("dopa-plant.mp4","Pinho pats Léo down. His hand goes into Léo’s back pocket and comes out with a taped packet.");
        cut(c,"room-caught");
        c.say("Pinho","Funny place to keep forty grams, irmão. Your back pocket.");
        c.say("Léo","Your hand was in that pocket before mine!");
        cut(c,"room-door");
        c.say("Ferraz","Trafficking. In my station. On a Sunday.");
        c.say("Léo","Capitão. You watched me walk in with nothing but that box.");
        c.say("Ferraz","I watched you walk in. Pinho, put him in the cell. Let him think about what he carries.");
        c.clip?.("","Three hours later");
        release(c,()=>c.travel(cell,cell.arrivalHeading));
        advance(c,Step.Cell);
      },1.0);
      case Step.Cell:return action(cell,"Read the evidence hook beside the bars",c=>{
        c.clue("C7","Tag 7714 · Cabo Jair. Released by Capitão Ferraz. The hook was empty.");
        c.say("Léo","Cabo Jair. Evidence 7714. Signed out by Ferraz. There's nothing on the hook.");
        c.say("Pinho","Chief wants to talk. Come to the bars.");
        advance(c,Step.Deal);
      });
      // ponytail: the pitch plays at the bars first; the take/refuse choice opens only after it (flag dealHeard).
      case Step.Deal:if(!ctx.state.flags.dealHeard)return action(cell,"Go to the bars · hear the chief out",c=>{
        c.state.flags.dealHeard=true;
        cut(c,"cell-chief");
        c.say("Coronel Bastos","Coronel Bastos. I run the raid, Léo. Ferraz says you can give me a reason to go up that hill.");
        c.say("Coronel Bastos","Forty grams. That’s eight years, Léo, if I write it down.");
        cut(c,"cell-leo");
        c.say("Léo","You won’t write it down. You want something.");
        cut(c,"cell-chief");
        c.say("Coronel Bastos","Tomorrow the kiosk owners march from Posto 4. The Marcha Maré Cheia. Forty people in red shirts behind a drum truck, shouting about licences.");
        c.say("Coronel Bastos","Their organiser, Ícaro Salgueiro, keeps a blue folder. Who paid, who collected, which Sundays. I want to know what’s in it before the newspapers do.");
        c.say("Coronel Bastos","Wear the shirt, walk with them, keep the recorder running. Bring me the folder and the packet goes back in the drawer. Then we go up that hill together.");
        cut(c,"cell-leo");
        c.say("Léo","And if I say no?");
        cut(c,"cell-chief");
        c.say("Coronel Bastos","Then you stay a man with forty grams in his pocket, and Tomé keeps the girl. Think it over.");
        release(c);
      });
      return action(cell,"Take the chief’s recorder and red shirt",c=>{
        logDecision(c.state,"police:deal","Accepted the recorder");
        cut(c,"cell-leo");
        c.say("Léo","Give me the shirt. You can have it back when I’m done. I want my family.");
        release(c,()=>{c.state.flags.policeDetained=false;c.travel(stationExit,stationExit.arrivalHeading);});
        advance(c,Step.Truck);
      });
      case Step.Truck:return action(marchStart,"Blend into the march at Posto 4 on foot",c=>{
        c.say("Teo","They make us renew a licence for the kiosk my mãe built with her own two hands. Today we all renew together. Bora!");
        c.say("Pinho","First stop, coconut cart. Keep the recorder running.");
        advance(c,Step.ListenOne);
      },7);
      case Step.ListenOne:return {...action(firstPost,"Record the kiosk owners at the coconut cart",c=>{
        c.say("Kiosk owner","My licence says paid. My neighbour’s says paid. The man who collected both? Never wore a city badge.");
        c.say("Léo","Two paid receipts, no licence. Got it.");
        advance(c,Step.ListenTwo,1);
      },6),holdSeconds:2};
      case Step.ListenTwo:return {...action(secondPost,"Record the delegates’ conversation",c=>{
        c.say("Teo","Ícaro’s got the original ledger. Sundays are circled. His folder goes to the stage with him.");
        c.say("Pinho","Find the blue folder. Ícaro kept a copy on his phone. Your last chance to bring it in.");
        advance(c,Step.Phone,1);
      },6),holdSeconds:2};
      case Step.Phone:{
        const leader=world.organiser(ctx);
        const ahead=(ctx.player.x-leader.x)*Math.sin(leader.yaw)+(ctx.player.z-leader.z)*Math.cos(leader.yaw);
        return {...action(leader,"Copy the folder from Ícaro’s phone",c=>{
          const lead=world.organiser(c);
          const dx=c.player.x-lead.x,dz=c.player.z-lead.z;
          if(step(c)!==Step.Phone||c.state.track!=="police")return;
          if(c.player.mode!=="foot"||Math.hypot(dx,dz)>3.2){c.say("Léo","Lost him in the crowd.");return;}
          if(dx*Math.sin(lead.yaw)+dz*Math.cos(lead.yaw)>.45){
            c.say("Ícaro","Looking for the press table? It’s by the drum truck, parceiro.");return;
          }
          c.say("Léo","I've got it. Half the entries say F. A boat at the marina. Ferraz wants his own accounts back.");
          c.say("Pinho","Blue van by the stage. Pick a side, Léo.");
          logDecision(c.state,"police:phone","Copied the folder");advance(c,Step.Choice,3);
        },3.2),prerequisite:ahead>.45?"Walk behind Ícaro to copy the folder":undefined,holdSeconds:1.5};
      }
      case Step.Choice:return action(supportVan,"Leave Ferraz’s parcel in the support van",c=>{
        logDecision(c.state,"police:choice","Planted the parcel");c.state.flags.policeFramed=true;
        c.say("Léo","Pinho. Your parcel’s in the van. I did what you asked.");
        c.say("Teo","He came to talk about rent! Let him finish his speech. His menina is right here!");
        c.say("Pinho","Ícaro Salgueiro, come with us. Turn that music off.");
        advance(c,Step.ReportBack,5);
      },5);
      case Step.ReportBack:return action(rally,"Speak to Pinho beside the stage",handIn,6);
      case Step.Muster:return action(world.boardAt(),ctx.state.minutes<policeMusterMinutes ? "Start the raid · board the helicopter (the convoy leaves at 17:00 on Day 2)" : "Take the helicopter door seat",c=>{
        if(c.state.minutes>policeMusterMinutes){closeFile(c);return;}
        c.state.minutes=policeMusterMinutes;
        logDecision(c.state,"police:convoy","Joined the convoy");c.cancelCall?.("convoy-warning");board(c);advance(c,Step.Convoy);
      },8);
      case Step.Convoy:
        if(ctx.state.flags.convoyRiding)return; // The door seat owns movement and input.
        return action(world.boardAt(),"Take the helicopter door seat",c=>{board(c);c.save();},8);
      case Step.Assault:if(ctx.state.flags.gondolaChase||ctx.state.flags.gondolaDone)return;
        if(ctx.state.steps.raidCheckpoint===RaidStage.Landed&&!ctx.state.flags.tomeYielded)
          return action(bedroomStair,"Follow Pinho to the bedroom stair",followEscort,2.4);
        if((ctx.state.flags.tomeYielded||yardSecured(ctx.state.steps))&&!ctx.state.flags.poolPhotoTaken)return photoAction;
        return ctx.state.flags.tomeYielded
        ?action(bedroomEntry,"Leave the bedroom with Pinho",startDeparture,2):yardSecured(ctx.state.steps)?bedroom.action:compoundObjective(ctx);
      case Step.Betrayal:case Step.Flight:case Step.Party:return;
    }
  }
  function alternatives(ctx:CampaignContext):MissionAction[]{
    const main=objective(ctx);
    if(!main||ctx.player.mode==="drive"&&step(ctx)>=Step.Truck&&step(ctx)<=Step.ReportBack)return [];
    switch(step(ctx)){
      case Step.Search:return [action(stationExit,"Walk out before the search",c=>{
        logDecision(c.state,"police:search","Walked out");c.wanted?.(3);c.say("Pinho","Walking out? We’ll find you before you find her.");
        c.say("Nando","Then forget Ferraz. I’ve still got Aurélio’s number.");closeFile(c);
      })];
      case Step.Deal:return !ctx.state.flags.dealHeard?[]:[action(cell,"Refuse the chief’s deal · lose six hours",c=>{
        logDecision(c.state,"police:deal","Refused the deal");c.state.minutes+=360;c.say("Léo","Keep the recorder. If this is your idea of help, open the door.");
        c.say("Pinho","Six hours later and still a comedian. Out.");closeFile(c);c.travel(stationExit);
      })];
      case Step.Phone:return [action(rally,"Leave the phone with Ícaro",c=>{
        logDecision(c.state,"police:phone","Left the phone");c.say("Léo","I’m leaving him his phone. There’s a kid watching.");
        c.say("Pinho","Then take our parcel to the blue van.");advance(c,Step.Choice);
      },8)];
      case Step.Choice:return [action(supportVan,"Warn Ícaro about the parcel",c=>{
        logDecision(c.state,"police:choice","Warned Ícaro");c.state.flags.policeWarned=true;c.say("Léo","Get your people out of that van, Ícaro. Whatever they find in it won't belong to you.");
        c.say("Ícaro","I saw you with the phone. You called me by my name anyway. Obrigado.");
        advance(c,Step.ReportBack);
      },6)];
      default:return [];
    }
  }
  function stationViolence(ctx:CampaignContext){
    if(ctx.state.opening!=="routes"||ctx.state.track!=="police"||ctx.state.ending||ctx.state.flags.policeClosed||step(ctx)>Step.Deal)return;
    if(ctx.state.flags.policeDetained)ctx.travel(stationExit);
    ctx.wanted?.(3);ctx.say("Pinho","We still have your statement, Léo!");closeFile(ctx);
  }
  function fired(ctx:CampaignContext,from:{x:number;y:number;z:number}){
    const p=dopaLocal(from.x,from.z);
    if(Math.abs(p.x)<=5.6&&Math.abs(p.z)<=5
      && Math.abs(from.y-ctx.ground(from.x,from.z))<4)stationViolence(ctx);
  }
  function update(ctx:CampaignContext,dt:number){
    const s=step(ctx), active=ctx.state.track==="police" && !ctx.state.ending && !ctx.state.flags.policeClosed;
    world.update(ctx,dt,s>=Step.Truck&&s<=Step.ReportBack, !!ctx.state.flags.policeDetained, s===Step.Convoy);
    if(ctx.state.flags.policeClosed || ctx.state.ending) return;
    if(s===Step.Muster && ctx.state.minutes>policeMusterMinutes){
      logDecision(ctx.state,"police:convoy","Missed the convoy");ctx.offerCall?.("convoy-left","Pinho","The convoy","The convoy left. You had the time and the place.");
      closeFile(ctx);return;
    }
    if(!active)return;
    if(s<=Step.Deal&&world.hurtStaff()){stationViolence(ctx);return;}
    // Saves from the cable-car version of this finale go straight to the ending.
    const f=ctx.state.flags;
    if(s>=Step.Flight||s===Step.Assault&&(f.gondolaDone||f.gondolaChase&&!f.cableVisit)){ctx.finish("police");return;}
    // Only walking out on an active interview counts as refusing the search.
    if(s===Step.Search&&f.returnForStatement&&Math.hypot(ctx.player.x-stationDesk.x,ctx.player.z-stationDesk.z)<8)delete f.returnForStatement;
    if(s===Step.Search&&!f.returnForStatement&&Math.hypot(ctx.player.x-stationDesk.x,ctx.player.z-stationDesk.z)>12){
      logDecision(ctx.state,"police:search","Left before the search");ctx.wanted?.(3);ctx.say("Pinho","We still have your statement, Léo!");closeFile(ctx);return;
    }
    if(s===Step.Truck&&ctx.player.mode==="drive"&&!ctx.state.flags.policeRadio){
      ctx.state.flags.policeRadio=true;ctx.say("Nando","A drum truck and a kayak full of coconuts. Only Copa can make a traffic jam look like a holiday.");ctx.save();
    }
    if(s===Step.ReportBack&&ctx.state.flags.policeFramed&&!ctx.state.flags.policeVoicemail){
      ctx.state.flags.policeVoicemail=true;ctx.offerCall?.("icaro-voicemail","Ícaro’s voicemail","From the rally","Pai, I kept your red cap. Vó says they'll bring you home for dinner. Should I put out a plate?");ctx.save();
    }
    if(s===Step.Convoy&&ctx.state.flags.convoyRiding){rideLines(ctx);
      if(world.convoyReady(ctx)&&!f.airRaid&&!ctx.scenePending){
        f.airRaid=true;f.policeAssault=true;f.ridgeCommitted=true;
        ctx.say("Coronel Bastos","Gate’s open. Léo, cover Pinho.","POLICE");
        ctx.say("Pilot","I’ll circle. Keep the yard in the door.","POLICE");ctx.save();
      }
      if(f.airYardClear&&!ctx.scenePending&&(ctx.state.steps.raidDescent??0)>=6)arrive(ctx);}
    if(s===Step.Assault&&!f.tomeYielded&&yardSecured(ctx.state.steps)){
      if(ctx.state.steps.raidCheckpoint===RaidStage.Landed){
        if(!f.heardOnPad&&!escort&&!ctx.scenePending)radioOnLanding(ctx);
      }else if(f.poolPhotoTaken)bedroom.approach(ctx);
    }
    if(s===Step.Muster&&!ctx.state.flags.convoyWarning && ctx.state.minutes>=policeMusterMinutes-60){ctx.state.flags.convoyWarning=true;ctx.offerCall?.("convoy-warning","Nando","Gustavo Sampaio","One hour until Ferraz pulls out. Decide now, Léo.");}
  }
  return {objective,actions:alternatives,update,fired,film:world.film,roadUsers:world.roadUsers,blocks:world.blocks,heightAt:world.heightAt,dispose(){dismissEscort();bedroom.dispose();world.dispose();}};
}
