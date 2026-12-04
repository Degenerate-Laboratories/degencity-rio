import {logDecision} from "./save";
import type { CampaignContext, MissionAction, MissionRoute, Place } from "./types";
import { compoundObjective, terrace } from "./compound";
import { cell, interview, firstPost, marchLength, marchStart, policeStation, rally, secondPost, stationDesk, stationExit, supportVan } from "./police-places";
import { createPoliceWorld } from "./police-world";
import { raidMusterNote } from "./place-names";

export const policeMusterMinutes = 24*60 + 17*60 - (6*60+12);
export const enum Step { Report, Search, Cell, Deal, Truck, ListenOne, ListenTwo, Phone, Choice, ReportBack, Muster, Convoy, Assault, Flight, Party, Betrayal }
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
/** Ferraz asks Léo to spy on an invented march over beach-kiosk licence renewals. */
export function createPoliceRoute(): MissionRoute {
  const world=createPoliceWorld();
  function startDeparture(ctx:CampaignContext) {
    // ponytail: the flag keeps its old name; it now only marks that the finale has begun.
    ctx.state.flags.gondolaChase=true;
    ctx.finish("police");
  }
  // The station's dialogue scenes: a camera cut between lines, and the room given back at the end.
  const cut=(c:CampaignContext,name:string)=>c.cue?.(done=>{world.stationShot(c,name);done();});
  const release=(c:CampaignContext,then?:()=>void)=>c.cue?.(done=>{world.stationRelease(c);then?.();done();});
  // The ride up to Alto da Coruja in the bed of the squad pickup, behind the tank.
  function board(c:CampaignContext){
    c.state.flags.convoyRiding=true;
    c.say("Pinho","Sit on the bench, keep your head under the bar. Up there they shoot at anything with a light on it.");
    c.say("Léo","The tank goes first?");
    c.say("Pinho","The tank always goes first. Then us. Then everybody who wants a medal.");
  }
  // Lines on the way up, by distance: Ferraz on the radio halfway, Pinho as the gate comes into sight.
  function rideLines(c:CampaignContext){
    const f=c.state.flags,m=c.state.steps.policeConvoyDistance??0,gate=world.gateAt();
    if(m>gate*.45&&!f.convoyRadio){
      f.convoyRadio=true;
      c.say("Ferraz","All units, Alto da Coruja. Nobody fires before the gate is down. Tomé is mine.");
      c.say("Léo","And Luana?");
      c.say("Ferraz","You bring her out, Léo. That’s your job tonight.");
    }
    if(m>gate-140&&!f.convoyGate){f.convoyGate=true;c.say("Pinho","Gate coming up. Hold on to something.");}
  }
  function arrive(c:CampaignContext){
    c.state.flags.convoyRiding=false;c.endShot?.();
    c.state.flags.ridgeCommitted=true;c.state.flags.policeAssault=true;
    c.travel(world.behindTank(),0);
    c.arm?.();c.say("Pinho","Gate’s down! Léo, the terrace! I’ve got the yard.");
    advance(c,Step.Assault);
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
    ctx.say("Ferraz","Rua Gustavo Sampaio, in Leme. Seventeen hundred on day two. My column leaves on the minute.");
    ctx.say("Nando","Gustavo Sampaio is in Notes. Early is good. Late is alone.");
    (ctx.state.notes??={})["Raid muster"]=raidMusterNote;
    logDecision(ctx.state,"police:report","Convoy invitation");advance(ctx,Step.Muster);
  }
  function objective(ctx:CampaignContext):MissionAction|undefined {
    if(ctx.state.opening!=="routes"||ctx.state.track!=="police"||ctx.state.flags.policeClosed||ctx.state.ending)return;
    switch(step(ctx)) {
      case Step.Report: return action(stationDesk,ctx.state.flags.goldSold?"Show Ferraz the jeweller’s evidence":"Show Ferraz the gold at Posto 6",c=>{
        logDecision(c.state,"police","Brought evidence to Ferraz");if(!c.state.flags.goldSold)c.state.flags.goldGiven=true;
        cut(c,"desk-wide");
        c.say("Ferraz","Nando’s friend. The one with the motorcycle. You look like you slept in a ditch.");
        cut(c,"desk-leo");
        c.say("Léo","My girlfriend, my dog. Os Corujas took both last night. Tomé himself came to the door.");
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
        logDecision(c.state,"police:search","Gave a statement");c.state.minutes+=180;c.state.flags.policeDetained=true;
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
        release(c,()=>c.travel(cell,0));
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
        release(c,()=>{c.state.flags.policeDetained=false;c.travel(stationExit,0);});
        advance(c,Step.Truck);
      });
      case Step.Truck:return action(marchStart,"Meet the Marcha Maré Cheia at Posto 4",c=>{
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
        },3.2),holdSeconds:1.5};
      }
      case Step.Choice:return action(supportVan,"Leave Ferraz’s parcel in the support van",c=>{
        logDecision(c.state,"police:choice","Planted the parcel");c.state.flags.policeFramed=true;
        c.say("Léo","Pinho. Your parcel’s in the van. I did what you asked.");
        c.say("Teo","He came to talk about rent! Let him finish his speech. His menina is right here!");
        c.say("Pinho","Ícaro Salgueiro, come with us. Turn that music off.");
        advance(c,Step.ReportBack,5);
      },5);
      case Step.ReportBack:return action(rally,"Speak to Pinho beside the stage",handIn,6);
      case Step.Muster:return action(world.boardAt(),ctx.state.minutes<policeMusterMinutes ? "Join the raid column · wait here until 17:00 on Day 2" : "Climb into the squad pickup",c=>{
        if(c.state.minutes>policeMusterMinutes){closeFile(c);return;}
        c.state.minutes=policeMusterMinutes;
        logDecision(c.state,"police:convoy","Joined the convoy");c.cancelCall?.("convoy-warning");board(c);advance(c,Step.Convoy);
      },8);
      case Step.Convoy:
        if(ctx.state.flags.convoyRiding)return; // on the way: nothing to do but listen
        return action(world.boardAt(),"Climb into the squad pickup",c=>{board(c);c.save();},8);
      case Step.Assault:if(ctx.state.flags.gondolaChase||ctx.state.flags.gondolaDone)return;
        return ctx.state.flags.tomeYielded
        ?action(terrace,"Reach Luana on the terrace",startDeparture,7):compoundObjective(ctx);
      case Step.Betrayal:case Step.Flight:case Step.Party:return;
    }
  }
  function alternatives(ctx:CampaignContext):MissionAction[]{
    const main=objective(ctx);
    if(!main)return [];
    switch(step(ctx)){
      case Step.Search:return [action(stationExit,"Walk out before the search",c=>{
        logDecision(c.state,"police:search","Walked out");c.wanted?.(3);c.say("Pinho","Walking out? We’ll find you before you find her.");
        c.say("Nando","Then forget Ferraz. I’ve still got Aurélio’s number.");closeFile(c);
      })];
      case Step.Deal:return !ctx.state.flags.dealHeard?[]:[action(cell,"Refuse the chief’s deal · lose three more hours",c=>{
        logDecision(c.state,"police:deal","Refused the deal");c.state.minutes+=180;c.say("Léo","Keep the recorder. If this is your idea of help, open the door.");
        c.say("Pinho","Three hours later and still a comedian. Out.");closeFile(c);c.travel(stationExit);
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
    if(Math.abs(from.x-policeStation.x)<=5.6&&Math.abs(from.z-policeStation.z)<=5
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
    if(s===Step.Search&&Math.hypot(ctx.player.x-stationDesk.x,ctx.player.z-stationDesk.z)>12){
      logDecision(ctx.state,"police:search","Left before the search");ctx.wanted?.(3);ctx.say("Pinho","We still have your statement, Léo!");closeFile(ctx);return;
    }
    if(s===Step.Truck&&ctx.player.mode==="drive"&&!ctx.state.flags.policeRadio){
      ctx.state.flags.policeRadio=true;ctx.say("Nando","A drum truck and a kayak full of coconuts. Only Copa can make a traffic jam look like a holiday.");ctx.save();
    }
    if(s===Step.ReportBack&&ctx.state.flags.policeFramed&&!ctx.state.flags.policeVoicemail){
      ctx.state.flags.policeVoicemail=true;ctx.offerCall?.("icaro-voicemail","Ícaro’s voicemail","From the rally","Pai, I kept your red cap. Vó says they'll bring you home for dinner. Should I put out a plate?");ctx.save();
    }
    if(s===Step.Convoy&&ctx.state.flags.convoyRiding){if(world.convoyReady(ctx)){arrive(ctx);return;}rideLines(ctx);}
    if(s===Step.Muster&&!ctx.state.flags.convoyWarning && ctx.state.minutes>=policeMusterMinutes-60){ctx.state.flags.convoyWarning=true;ctx.offerCall?.("convoy-warning","Nando","Gustavo Sampaio","One hour until Ferraz pulls out. Decide now, Léo.");}
  }
  return {objective,actions:alternatives,update,fired,film:world.film,blocks:world.blocks,heightAt:world.heightAt,dispose:world.dispose};
}
