import type { CampaignContext, MissionAction, MissionRoute, Place, ShotAsset } from "./types";
import { compoundGate, compoundObjective, terrace } from "./compound";
import { cell, firstPost, marchLength, marchStart, muster, policePad, policeStation, rally, secondPost, stationDesk, stationExit, supportVan } from "./police-places";
import { createPoliceWorld, yachtQuay, yachtShot } from "./police-world";

const MUSTER = 24*60 + 17*60 - (6*60+12);
const enum Step { Report, Search, Cell, Deal, Truck, ListenOne, ListenTwo, Phone, Choice, ReportBack, Muster, Convoy, Assault, Flight, Party, Betrayal }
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
function endingView(ctx:CampaignContext, at:Place, dx:number,dy:number,dz:number, focusY:number, seconds:number, asset:ShotAsset) {
  const y=ctx.ground(at.x,at.z);
  ctx.shot({x:at.x+dx,y:y+dy,z:at.z+dz},{x:at.x,y:y+focusY,z:at.z},seconds,asset);
}

/** Ferraz asks Léo to spy on an invented march over beach-kiosk licence renewals. */
export function createPoliceRoute(): MissionRoute {
  const world=createPoliceWorld();
  let timer=0, cinematicStep=-1;
  function startDeparture(ctx:CampaignContext) {
    ctx.state.flags.policeCinematic=true;ctx.say("Ferraz","Pinho, take our friend’s keys. He’s earned a ride with us.");
    ctx.say("Luana","You still think the necklace came out of a car, Léo?");
    ctx.say("Tomé","You worked. Good.");
    advance(ctx,Step.Betrayal);
  }
  function action(at:Place,label:string,use:(ctx:CampaignContext)=>void,radius=3):MissionAction {
    return {at,label,use,radius};
  }
  function handIn(ctx:CampaignContext) {
    ctx.say("Léo","The organiser’s folder. Those figures in the margin, capitão. Why are they all Sundays?");
    if(trust(ctx)<5){
      ctx.say("Ferraz","You heard a crowd singing. I asked for evidence. Find another way up that hill.");
      closeFile(ctx);return;
    }
    ctx.say("Ferraz","Paineiras. Seventeen hundred on day two. My convoy leaves on the minute.");
    ctx.say("Nando","Paineiras is in Notes. Early is good. Late is alone.");
    advance(ctx,Step.Muster);
  }
  function objective(ctx:CampaignContext):MissionAction|undefined {
    if(ctx.state.opening!=="routes"||ctx.state.track!=="police"||ctx.state.flags.policeClosed||ctx.state.ending)return;
    switch(step(ctx)) {
      case Step.Report: return action(stationDesk,ctx.state.flags.goldSold?"Show Ferraz the jeweller’s evidence":"Show Ferraz the gold at Posto 6",c=>{
        if(!c.state.flags.goldSold)c.state.flags.goldGiven=true;
        c.say("Ferraz","Sit down, Léo. You carried that box all the way here? Put it on my desk. Pinho, get him some water.");
        c.say("Léo","My girlfriend, my dog. Os Corujas took both last night. The gold came out of her bag.");
        advance(c,Step.Search);
      });
      case Step.Search:return action(stationDesk,"Give your statement to Pinho",c=>{
        c.say("Pinho","Funny place to keep forty grams, irmão. Inside a jacket you just told me was empty.");
        c.say("Léo","Your hand was in that pocket before mine!");
        c.state.minutes+=180;c.state.flags.policeDetained=true;
        advance(c,Step.Cell);c.travel(cell,0);
      });
      case Step.Cell:return action(cell,"Read the evidence hook beside the bars",c=>{
        c.clue("C7","Tag 7714 · Cabo Jair. Released by Capitão Ferraz. The hook was empty.");
        c.say("Léo","Cabo Jair. Evidence 7714. Signed out by Ferraz. There's nothing on the hook.");
        c.say("Pinho","Chief wants to talk. Come to the bars.");
        advance(c,Step.Deal);
      });
      case Step.Deal:return action(cell,"Take Ferraz’s recorder and red shirt",c=>{
        c.say("Ferraz","Beach-kiosk licences. Forty people with red shirts and a drum truck. Ícaro keeps a folder. I want to know what’s in it.");
        c.say("Léo","You can keep the shirt when I’m done. I want my family.");
        c.state.flags.policeDetained=false;advance(c,Step.Truck);c.travel(stationExit,0);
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
          advance(c,Step.Choice,3);
        },3.2),holdSeconds:1.5};
      }
      case Step.Choice:return action(supportVan,"Leave Ferraz’s parcel in the support van",c=>{
        c.state.flags.policeFramed=true;
        c.say("Léo","Pinho. Your parcel’s in the van. I did what you asked.");
        c.say("Teo","He came to talk about rent! Let him finish his speech. His menina is right here!");
        c.say("Pinho","Ícaro Salgueiro, come with us. Turn that music off.");
        advance(c,Step.ReportBack,5);
      },5);
      case Step.ReportBack:return action(rally,"Speak to Pinho beside the stage",handIn,6);
      case Step.Muster:return action(muster,ctx.state.minutes<MUSTER ? "Join the convoy · wait here until 17:00 on Day 2" : "Check in with the convoy",c=>{
        if(c.state.minutes>MUSTER){closeFile(c);return;}
        c.state.minutes=MUSTER;
        c.say("Pinho","Keys in. Follow the blue stripe up Estrada Mirante. Stay close enough to see the brake lights.");
        c.say("Léo","Tell your driver I’m coming. Luana’s up there.");
        c.cancelCall?.("convoy-warning");advance(c,Step.Convoy);
      },12);
      case Step.Convoy:return action(compoundGate,"Follow the convoy to Alto da Coruja",c=>{
        if(!world.convoyReady(c)){c.say("Pinho","Give the driver a second. Those headlights are ours.");return;}
        c.state.flags.ridgeCommitted=true;c.state.flags.policeAssault=true;
        c.arm?.();c.say("Pinho","Gate’s open. Léo, the terrace! I’ve got the yard.");
        advance(c,Step.Assault);
      },17);
      case Step.Assault:return ctx.state.flags.tomeYielded
        ?action(terrace,"Reach Luana on the terrace",startDeparture,7):compoundObjective(ctx);
      case Step.Betrayal:case Step.Flight:case Step.Party:return;
    }
  }
  function alternatives(ctx:CampaignContext):MissionAction[]{
    const main=objective(ctx);
    if(!main)return [];
    switch(step(ctx)){
      case Step.Search:return [action(stationExit,"Walk out before the search",c=>{
        c.wanted?.(3);c.say("Pinho","Walking out? We’ll find you before you find her.");
        c.say("Nando","Then forget Ferraz. I’ve still got Aurélio’s number.");closeFile(c);
      })];
      case Step.Deal:return [action(cell,"Refuse the deal · lose three more hours",c=>{
        c.state.minutes+=180;c.say("Léo","Keep the recorder. If this is your idea of help, open the door.");
        c.say("Pinho","Three hours later and still a comedian. Out.");closeFile(c);c.travel(stationExit);
      })];
      case Step.Phone:return [action(rally,"Leave the phone with Ícaro",c=>{
        c.say("Léo","I’m leaving him his phone. There’s a kid watching.");
        c.say("Pinho","Then take our parcel to the blue van.");advance(c,Step.Choice);
      },8)];
      case Step.Choice:return [action(supportVan,"Warn Ícaro about the parcel",c=>{
        c.state.flags.policeWarned=true;c.say("Léo","Get your people out of that van, Ícaro. Whatever they find in it won't belong to you.");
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
    world.update(ctx,dt,s>=Step.Truck&&s<=Step.ReportBack, s===Step.Cell||s===Step.Deal, s===Step.Convoy);
    if(ctx.state.flags.policeClosed || ctx.state.ending) return;
    if(s===Step.Muster && ctx.state.minutes>MUSTER){
      ctx.offerCall?.("convoy-left","Pinho","The convoy","The convoy left. You had the time and the place.");
      closeFile(ctx);return;
    }
    if(!active)return;
    if(s<=Step.Deal&&world.hurtStaff()){stationViolence(ctx);return;}
    if(s===Step.Assault&&Math.hypot(ctx.player.x-policePad.x,ctx.player.z-policePad.z)<90)world.prepareDeparture(ctx);
    if(s===Step.Search&&Math.hypot(ctx.player.x-stationDesk.x,ctx.player.z-stationDesk.z)>12){
      ctx.wanted?.(3);ctx.say("Pinho","We still have your statement, Léo!");closeFile(ctx);return;
    }
    if(s===Step.Truck&&ctx.player.mode==="drive"&&!ctx.state.flags.policeRadio){
      ctx.state.flags.policeRadio=true;ctx.say("Nando","A drum truck and a kayak full of coconuts. Only Copa can make a traffic jam look like a holiday.");ctx.save();
    }
    if(s===Step.ReportBack&&ctx.state.flags.policeFramed&&!ctx.state.flags.policeVoicemail){
      ctx.state.flags.policeVoicemail=true;ctx.offerCall?.("icaro-voicemail","Ícaro’s voicemail","From the rally","Pai, I kept your red cap. Vó says they'll bring you home for dinner. Should I put out a plate?");ctx.save();
    }
    if(s===Step.Muster&&!ctx.state.flags.convoyWarning && ctx.state.minutes>=MUSTER-60){ctx.state.flags.convoyWarning=true;ctx.offerCall?.("convoy-warning","Nando","Paineiras","One hour until Ferraz pulls out. Decide now, Léo.");}
    if(s===Step.Betrayal){
      if(cinematicStep!==s){cinematicStep=s;timer=0;const at=world.betrayal(ctx);
        ctx.shot({x:at.x+.68,y:at.y+1.46,z:at.z+2.65},{x:at.x,y:at.y+1.41,z:at.z},5.8);
      }
      timer+=dt;world.kiss(timer);if(timer>=5.8)advance(ctx,Step.Flight);return;
    }
    if(s!==Step.Flight&&s!==Step.Party){cinematicStep=-1;return;}
    if(s!==cinematicStep){
      cinematicStep=s;timer=0;
      if(s===Step.Flight){
        const dog=world.boardHelicopter(ctx);endingView(ctx,policePad,10,4.4,13,2,8,dog);
      }else{
        ctx.travel(yachtQuay);const dog=world.party(ctx),deck=yachtShot();
        ctx.shot({x:deck.x+11,y:deck.y+6,z:deck.z+16},{x:deck.x,y:deck.y+1,z:deck.z},10,dog);
        ctx.say("Ferraz","To Maré Branca. Another Sunday in paradise!");
        ctx.say("Nando","Léo? All I can hear is the music. Léo?");
      }
    }
    timer+=dt;world.finale(ctx,s===Step.Flight,timer);
    if(s===Step.Flight&&timer>=8)advance(ctx,Step.Party);
    if(s===Step.Party&&timer>=10){ctx.state.flags.policeCinematic=false;ctx.finish("The Yacht");}
  }
  return {objective,actions:alternatives,update,fired,blocks:world.blocks,heightAt:world.heightAt,dispose:world.dispose};
}
