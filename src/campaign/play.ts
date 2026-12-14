import {jetJob} from "./jet-job";
import {G6} from "./gang-baile";
import {gangMission} from "./gang-convoy";
import type {GallerySave} from "./story-stages";
import {compoundLocation} from "./place-names";
import {questStage,endingNames as endingTitles} from "./quest-outline";
import type { CampaignContext, CampaignState, Ending, MissionAction, MissionRoute, Place, Track } from "./types";
import {leaveHospital,ridgeCaptions,ridgeFallback,ridgeFilm,ridgeWarning} from "./ridge-warning";
import {finishBreakfast,morningRide,nandoChat,openingRide,rideCall} from "./opening-ride";
import {breakfast,breakfastTable} from "./copa-opening";
import {copaRide} from "./ride-cut";
import {compoundGate} from "./coruja-set";
import {deadlineWorld} from "./deadline-world";
import {runClock} from "./run-clock";
import {playEndingFilm,type WorldStage} from "./ending-film";
import {playEndingCredits} from "./ending-credits";
import {playClip} from "./clip";
import {campaignCalls,type PhoneCall} from "./calls";
import {dawn, deadline, logDecision, posto} from "./save";
import {campaignMenu, type MenuItem} from "./menu";
import {addPhoneText} from "../client/phone/inbox";
import {incoming, type Ring} from "./dialogue";
import {createCompound} from "./compound";
import type {Point3,RadioChannel,RivalRecovery} from "./types";
import {dropGuards,isRivalAssault} from "./coruja-crew";
import {gondolaActive,gondolaFinale} from "./gondola";
import {stationExit,muster} from "./police-places";
import {aurelioBar,tunnel,createRivalRoute,prepareRivalVans} from "./rival";
import {rivalLead,threeLeads} from "./rival-places";
import {carryYardProgress,climbTuning,residentDown,rivalMission,seedRivalRecovery} from "./rival-climb";
import {eastApproach} from "../world/coruja-site";
import type {CastPerson} from "../client/cast-person";
import {createPoliceRoute,Step} from "./police";
import {bookRansom,cancelRansomMeeting,createMoneyRoute,moneyPhoneActions,ransomAvailable,ransomPrice} from "./money-route";
import {createClues, crashSite, openingKerb, inspectCrash, clueLeads, trackedEvidence} from "./clues";
import {createGangRoute} from "./gang";
import {gangLead,gangLeadName,plumaDoor} from "./gang-places";

const routes:Record<Track,{name:string;about:string}>={
  police:{name:"Go to the police",about:"Show the gold at the DOPA station at Posto 6. Ask Capitão Ferraz for help."},
  rival:{name:"Talk to the other gang",about:rivalLead},
  money:{name:"Earn your own money",about:"Raise R$ 100,000 however you like. Street race prizes are marked on the map."},
  gang:{name:gangLeadName,about:gangLead},
};
const legitChoiceTitle="Choose how to reach Tomé";
type Hooks = Omit<CampaignContext,"state"|"clue"|"finish"|"choose"|"say"|"save"> & {
  gallerySave():GallerySave; current():CampaignState; write():void; autosave?(label:string):void; caption(who:string,text:string,channel?:RadioChannel):number;
  dropOff(at:Place):void; bike():Place|undefined; ridingBike():boolean; pause(on:boolean):void; restart(keepClues:boolean):void;
  openPhone(page?:"maps"):void; closePhone():void; phoneOpen?():boolean; openProgress?():void; quiet():boolean; shotWaiting?():boolean;
  onResults?():void;
  recoverRival?(snapshot:Omit<RivalRecovery,"campaign">&{campaign:CampaignState}):void;
};
const dist=(a:{x:number;z:number},b:Place)=>Math.hypot(a.x-b.x,a.z-b.z);
export function startCampaign(h:Hooks) {
  const rival=createRivalRoute(),gang=createGangRoute(),routesById:Record<Track,MissionRoute>={police:createPoliceRoute(),rival,money:createMoneyRoute(),gang};
  const warning=ridgeWarning(),clues=createClues(),compound=createCompound(),gondola=gondolaFinale(), systems:MissionRoute[]=[clues,compound,...Object.values(routesById)];
  type Line={who:string;text:string;channel?:RadioChannel;run?:undefined}|{run:(done:()=>void)=>void};
  const queued:Line[]=[...(h.current().raidRadio??[])],phoneLines:Line[]=[];
  let spoken:Line|undefined;
  let disposed=false;
  let holding=false,closeClip:(()=>void)|undefined; // a cue in progress, and the clip on screen
  let recordingCall=false,waitingReply=false,reactingToRansom=false;
  const calls=campaignCalls({state:()=>h.current(),save:h.write,sound:()=>!!h.soundEnabled?.(),describe:scriptedCall,
    locked:()=>menu.open||h.quiet(),notice:h.notice,clearVoice(){phoneLines.length=0;waitingReply=false;talking=0;h.caption("","");}});
  let closeFilm:(()=>void)|undefined,worldFilm:WorldStage|undefined;
  let talking=0,saveAt=0;
  let pendingHold:{action:MissionAction;left:number}|undefined;
  const state=()=>h.current();
  const menu=campaignMenu(()=>{h.pause(!!closeFilm||menu.open);if(!menu.open)waitingReply=false;},()=>{
    // Only Back to Rio or Escape leaves results. Replay and Quest progression also close the dialog.
    const s=state();
    if(s.flags.copaLeadChoice){delete s.flags.copaLeadChoice;h.write();}
    if(s.ending&&!s.flags.returnedToRio){s.flags.returnedToRio=true;h.write();}
  });
  function say(who:string,text:string,channel?:RadioChannel){
    if(!text)return;
    if(!recordingCall&&channel&&state().flags.convoyRiding){
      const transmission={who,text,channel};
      (state().raidRadio??=[]).push(transmission);queued.push(transmission);
    }else (recordingCall?phoneLines:queued).push({who,text,channel});
  }
  function speak(who:string,text:string,channel?:RadioChannel){
    const words=text.split(/\s+/).length;
    const captionSeconds=channel?Math.max(2,words*.29+.45):Math.max(2.5,words*.35+.8);
    talking=Math.max(h.caption(who,text,channel),captionSeconds);
  }
  const note=(id:string,text:string)=>{(state().notes??={})[id]=text;};
  const scenePending=()=>holding||talking>0||queued.length>0||phoneLines.length>0;
  const ctx:CampaignContext={
    get scenePending(){return scenePending();},
    ...h,get filmHour(){return worldFilm?.hour;},get player(){return h.player;},get swim(){return h.swim;},get state(){return state();},save:h.write,say,compoundDog:compound.dogStatus,
    offerCall(id,who,subject,...lines){
      const key="mission:"+id;
      (state().messages??={})[key]={who,subject,lines};calls.schedule(key);
    },
    cancelCall(id){calls.cancel("mission:"+id);},
    makeCall(who,listen){
      calls.interrupt();calls.connect({who,message:"",listen(){
        recordingCall=true;try{listen();}finally{recordingCall=false;}
        const lines=phoneLines.flatMap(line=>"who" in line&&line.who===who?[line.text]:[]);
        if(lines.length){addPhoneText(state(),who,{text:lines.join("\n"),kind:"voice"});h.write();}
      }});
    },
    shot(from,to,seconds,asset,sceneryOnly){calls.interrupt();h.shot(from,to,seconds,asset,sceneryOnly);},
    cue(run){queued.push({run});},
    queueStoryLine(id,person){queued.push({run(done){talking=(h.sayLine?.(id,person())??0)+.25;done();}});},
    holdShot(seconds){queued.push({run(done){talking=seconds;done();}});},
    clip(src,text){queued.push({run(done){
      h.closePhone();h.pause(true);
      closeClip=playClip(src,text,{muted:h.soundEnabled?.()===false,onDone(){closeClip=undefined;h.pause(false);done();}});
    }});},
    sayNow(who,text){queued.length=0;holding=false;calls.interrupt();
      if(h.shotWaiting?.()){talking=0;say(who,text);}else speak(who,text);
    },
    clue(id,text){if(state().clues.includes(id))return;state().clues.push(id);note(id,text);h.notice("Clue found · "+id+" · P for Rota");h.write();},
    choose(title,items,about,required,id=questStage(state(),h.cash())){
      h.autosave?.(title);
      show(title,items.map(item=>({label:item.label,pick(){logDecision(state(),id,item.label);close();item.pick();}})),about,required);
    },
    finish(ending){
      if(state().ending)return;
      logDecision(state(),"film:"+ending,"Reached in play");state().ending=ending;if(state().steps.runStart)state().steps.runSeconds=(Date.now()-state().steps.runStart)/1000;pendingHold=undefined;calls.interrupt();queued.length=0;phoneLines.length=0;talking=0;
      h.caption("","");h.endShot?.();
      if(state().track==="gang")gang.dispose();
      h.write();showEnding(!!state().steps.poolOutcome);
    },
  };
  const close=()=>menu.close();
  const current=state();
  if(rivalMission(current)&&!current.rivalRecovery)
    seedRivalRecovery(current,h.armory?.kit()??[],h.cash(),current.lastPlace??eastApproach);
  function rivalRetry(){
    const s=state(),residents=s.steps.rivalResidents>=climbTuning.residents;
    if(!rivalMission(s)||!residents&&!s.steps.rivalRetry)return false;
    if(closeClip)return true;
    const checkpoints=s.rivalRecovery;
    if(!checkpoints)return false;
    const foot=carryYardProgress(s,checkpoints.foot);
    const snapshot=residents?foot:carryYardProgress(s,checkpoints.last);
    calls.interrupt();queued.length=0;phoneLines.length=0;talking=0;holding=false;pendingHold=undefined;
    h.caption("","");h.endShot?.();h.pause(true);
    const dismiss=playClip("",residents?(s.track==="gang"?"The Marimbondos pull back":"Aurélio calls it off"):"Knocked down · back to the last recovery point",{
      muted:true,onDone(){
        if(closeClip!==dismiss)return;
        closeClip=undefined;
        h.recoverRival?.({...snapshot,campaign:{...snapshot.campaign,rivalRecovery:{foot,last:snapshot}}});
        h.pause(false);
      },
    });
    closeClip=dismiss;return true;
  }
  function show(title:string,items:MenuItem[],about?:string,required=false){h.closePhone();h.pause(true);menu.show(title,items,about,required);}
  function endingTitle(ending:Ending){
    if(state().track==="gang"){
      if(ending==="rival-spare")return "Dia cinco";
      if(ending==="rival-kill")return "A cadeira";
    }
    return endingTitles[ending];
  }
  function showEnding(playedPool=false,requested=false){
    const ending=state().ending;
    if(!ending||closeFilm||state().flags.returnedToRio&&!requested)return;
    const query=new URLSearchParams(location.search);
    // Both crews share save IDs, but the public preview links name the actual film.
    const previewId=query.get("ending");
    const preview=previewId===ending||state().track==="gang"&&previewId===ending.replace(/^rival-/,"gang-");
    const previewScene=preview&&(ending==="deadline"||ending==="ransom"||import.meta.env.DEV)?query.get("shot")??undefined:undefined;
    const reviewFrom=import.meta.env.DEV&&preview?query.get("fromScene")??undefined:undefined;
    const rival=ending==="rival-kill"||ending==="rival-spare";
    const playback={
      title:endingTitle(ending),variant:rival&&state().track==="gang"?"gang":undefined,
      volume:h.soundEnabled?.()===false?0:1,
      onDone(){closeFilm=undefined;results();}
    } as const;
    function results(){
      show(playback.title,[
        {label:"Replay ending",pick(){close();watch();}},
        {label:"Watch credits",pick(){
          close();h.pause(true);
          closeFilm=playEndingCredits(ending!,h.gallerySave(),playback);
        }},
        ...(preview?[{label:"Back to game",pick(){
          const url=new URL(location.href);url.searchParams.delete("ending");url.searchParams.delete("shot");url.searchParams.delete("fromScene");
          location.replace(url.href);
        }}]:[]),
        ...(h.openProgress?[{label:"Quest progression",pick(){close();h.openProgress!();}}]:[]),
        {label:"Start again at dawn",pick(){close();h.restart(ending==="deadline");}},
      ], state().steps.runSeconds!==undefined?`Run time · ${runClock(state().steps.runSeconds!)}${state().flags.cheated?"* · cheats used":""}`:undefined);
      h.onResults?.();
    }
    function watch(afterPool=false){
      h.closePhone();h.pause(true);
      const set=ending==="deadline"?deadlineWorld(ctx):ending==="ransom"?routesById.money.film?.(ctx):ending==="police"?routesById.police.film?.(ctx):rival?routesById.rival.film?.(ctx):undefined;
      worldFilm=set;
      const world:WorldStage|undefined=set&&{shot:(...args)=>set.shot(...args)&&!h.shotWaiting?.(),
        dispose(){set.dispose();worldFilm=undefined;h.endShot?.();}};
      const startScene=afterPool&&rival&&!playback.variant?(ending==="rival-kill"?"rival-yard":"rival-black-hill"):reviewFrom;
      closeFilm=playEndingFilm(ending!,{...playback,world,previewScene,startScene,
        gallerySave:h.gallerySave,onFilmEnd(played){
          if(played){state().flags.endingWatched=true;h.write();}
          h.pause(true);
        }});
    }
    if(requested||state().flags.endingWatched)results();else watch(playedPool);
  }
  const routeLocked=()=>!state().ending&&!!(gondolaActive(ctx)||rivalMission(state())||gangMission(state())||state().flags.ridgeCommitted||state().flags.ransomPaid||state().flags.policeDetained||state().flags.policeCinematic);
  // Rota and the objective strip retire the ransom reminder together when the finale starts.
  const deadlineActive=(s:CampaignState)=>!s.ending&&!s.flags.ransomPaid&&!s.flags.ridgeCommitted&&!rivalMission(s)&&!gangMission(s);
  function canFly(){
    const s=state(),f=s.flags;
    return s.opening==="routes"&&!s.ending&&!routeLocked()&&!f.copaBreakfast&&!f.courierRide&&!f.escortRiding;
  }
  const jet=jetJob(ctx,canFly,show,close);
  function mapLeads(){
    if(state().ending)return [];
    const s=state(),active=objective(),mission=s.steps.trackedClue&&s.track?routesById[s.track].objective(ctx):undefined;
    const leads=s.opening==="routes"&&!routeLocked()?clueLeads(ctx):[];
    if(jet.objective()&&active)return [{label:active.label,at:active.at,select:()=>{}},...jet.cancel()];
    return [
      ...(active?[{label:active.label,at:active.at,select:()=>{}}]:[]),
      ...(!s.flags.ridgeCommitted&&!s.flags.ransomPaid&&!s.ending&&!rivalMission(s)&&!gangMission(s)?[{
        label:s.flags.corujasPinned?"Resume the main objective":compoundLocation,
        at:s.flags.corujasPinned?(objective(true)?.at??posto):compoundGate,
        select(){s.flags.corujasPinned=!s.flags.corujasPinned;h.write();}
      }]:[]),
      ...(mission?[{label:mission.label,at:mission.at,select(){delete s.steps.trackedClue;h.write();}}]:[]),
      ...leads.filter(l=>!active||l.at.x!==active.at.x||l.at.z!==active.at.z).map(l=>({label:l.label,at:l.at,select(){s.steps.trackedClue=l.id;h.write();}})),
    ];
  }
  const firstContacts={police:stationExit,rival:aurelioBar,money:undefined,gang:plumaDoor};
  function travelStops():Place[]{
    const s=state(),f=s.flags;
    if(s.opening!=="routes"||s.ending||routeLocked()||f.courierRide||f.escortRiding)return [];
    const stops:Place[]=[crashSite];
    if(f.travelPolice||s.track==="police"||s.steps.policeStep)stops.push(stationExit);
    if(f.travelRival||s.track==="rival"||(s.track!=="gang"&&s.steps.rival))stops.push(aurelioBar);
    if((f.travelGang||s.track==="gang")&&!s.steps.gang)stops.push(plumaDoor);
    if(s.track==="gang"&&f.gangPaused){
      const resume=gang.objective(ctx)?.at;if(resume)stops.push(resume);
    }
    if(s.track==="rival"&&(s.steps.rival??0)>=7)stops.push(tunnel);
    if((s.steps.policeStep??0)>=10)stops.push(muster);
    if(f.ridgeWarned)stops.push(compoundGate);
    return stops;
  }
  function fastTravel(at:Place){
    const stop=travelStops().find(p=>p.x===at.x&&p.z===at.z);
    if(!stop)return false;
    pendingHold=undefined;h.dropOff(stop);return true;
  }
  function choices(){
    const items=leadChoices();
    if(items.length)show("Choose a lead",items,"F or Enter · Follow the highlighted lead. You can switch until you commit at Alto da Coruja.");
  }
  function canSwitch(s:CampaignState){
    return s.opening==="routes"&&!s.flags.copaBreakfast&&!s.ending&&!routeLocked()&&
      !s.flags.escortRiding&&!s.flags.courierRide&&!(s.track==="gang"&&s.steps.gang===G6.out);
  }
  function leadChoices(){
    if(!canSwitch(state()))return [];
    return (Object.keys(routes) as Track[]).filter(t=>!state().flags[t+"Closed"]).map(t=>({
      track:t,at:firstContacts[t],confirmWithF:true,label:routes[t].name,note:routes[t].about,pick(){
        const s=state(),keys={police:"travelPolice",rival:"travelRival",money:"travelMoney",gang:"travelGang"};
        if(!canSwitch(s)||s.flags[t+"Closed"])return;
        if(!s.track&&!s.decisions?.leads)s.flags.leadIntroPending=true;
        if(s.track==="police"&&t!=="police"&&s.steps.policeStep===Step.Search)s.flags.returnForStatement=true;
        if(s.track==="rival"&&t!=="rival"&&s.steps.rival===6&&s.steps.rescueUntil!==undefined){
          s.steps.rescueRemaining=Math.max(0,s.steps.rescueUntil-s.minutes);delete s.steps.rescueUntil;
        }
        if(t==="rival"&&s.steps.rescueRemaining!==undefined){
          s.steps.rescueUntil=s.minutes+s.steps.rescueRemaining;delete s.steps.rescueRemaining;
        }
        if(s.track==="gang"&&t!=="gang")gang.suspend(ctx);
        if(s.track)s.flags[keys[s.track]]=true;
        pendingHold=undefined;
        delete s.flags.corujasPinned;delete s.steps.trackedClue;
        if(s.phone)delete s.phone.waypoint;
        delete s.flags.copaLeadChoice;delete s.flags.jetJob;
        s.flags[keys[t]]=true;logDecision(s,"leads",routes[t].name);s.track=t;note("Lead",routes[t].about);
        h.write();close();
      }
    }));
  }
  // Let players preview several pins before Léo comments on the one they follow.
  function introduceLead(s:CampaignState){
    const t=s.track;
    if(!t||!s.flags.leadIntroPending||h.phoneOpen?.())return;
    delete s.flags.leadIntroPending;
    if(t==="gang")talking=Math.max(talking,(h.sayLine?.("5.00.01")??0)+.4);
    else say("Léo",t==="police"?"The chain has a receipt somewhere. Let's see what the police say.":t==="rival"?"Nando, give me Aurélio's name again. I want to hear what he asks for.":"I’ll raise the money myself.");
    h.write();
  }
  function scriptedCall(id:string):PhoneCall|undefined {
    let scene:{who:string;listen():void}|undefined,subject:string;
    const message=state().messages?.[id];
    if(message&&message.who==="Duda")return;
    if(message){
      subject=message.subject;scene={who:message.who,listen(){for(const line of message.lines)say(message.who,line);}};
    }else if(id==="dawn"){
      subject="At dawn";scene={who:"Nando",listen(){say("Nando","Léo, it’s me. I found the courier’s visor on Voluntários. I left it by the first bend on your street. Come downstairs. I’ve got my helmet.");}};
    }else if(id==="deadline"){
      subject="One hour left";scene={who:"Nando",listen(){say("Nando","One hour, Léo. Check the money. If we go now we can still make the gate.");}};
    }else{
      const beat=Number(id.slice(4));if(!id.startsWith("ride")||![0,1,2].includes(beat))return;
      subject=["The ransom","From home","Alto da Coruja"][beat];
      const bike=h.bike(),atClue=state().opening==="briefing"||state().opening==="routes";
      const withNando=!!bike&&(atClue?dist(bike,openingKerb)<25&&dist(h.player,openingKerb)<15:h.ridingBike()||dist(h.player,bike)<12);
      scene=rideCall(ctx,beat,withNando);
    }
    if(!scene)return;
    const {who,listen}=scene;
    return {id,who,subject,message:"Return call · "+subject,listen(){
      close();recordingCall=true;try{listen();}finally{recordingCall=false;}
    }};
  }
  function conversation(r:Ring):PhoneCall {
    return {who:r.who,message:r.ring,listen(){
      waitingReply=true;
      speak(r.who,r.ring);
      show(r.who,r.replies.map(([question,speaker,answer])=>({label:question,pick(){
        logDecision(state(),"call · "+r.ring,question);waitingReply=false;close();phoneLines.push({who:speaker,text:answer});note("Last call · "+speaker,answer);h.write();
      }})),r.ring);
    }};
  }
  function phone(){
    if(calls.ringing){calls.answer();return;}
    h.openPhone();
  }
  function callContact(who:string){
    if(state().ending||calls.busy)return false;
    const call=who==="Nando"?incoming[state().opening==="bike"?2:0]:who==="Dani"?incoming[1]:undefined;
    if(!call)return false;
    calls.connect(conversation(call));return true;
  }
  function returnCall(key:string){
    if(state().ending||!state().notes?.[key])return false;
    if(calls.recall(key))return true;
    const missed=incoming.find(call=>call.ring===state().notes?.[key]);
    if(!calls.busy&&missed){calls.connect(conversation(missed));return true;}
    return false;
  }
  const evidenceLeads=()=>state().opening==="routes"&&!routeLocked()&&!state().ending?clueLeads(ctx):[];
  function trackEvidence(id?:number){
    if(routeLocked()||state().ending)return;
    if(id===undefined)delete state().steps.trackedClue;
    else if(evidenceLeads().some(lead=>lead.id===id))state().steps.trackedClue=id;
    else return;
    h.write();
  }
  const vansReady=()=>state().steps.rival===8;
  const cashReady=()=>h.cash()>=ransomPrice;
  function canChooseLegit(){
    const s=state(),f=s.flags;
    return ransomAvailable(ctx)&&!routeLocked()&&!f.rivalClosed&&!f.escortRiding&&!f.ridgeCaptured&&
      (s.track==="rival"||s.track==="money")&&(vansReady()||cashReady())&&
      !(s.steps.rival===6&&s.minutes>(s.steps.rescueUntil??Infinity));
  }
  const readyForLegitMenu=()=>!scenePending()&&!calls.busy&&!h.shotWaiting?.();
  function chooseLegit(){
    if(!canChooseLegit()||!readyForLegitMenu())return;
    const consequences="Pay at the gate for Fetch. Farofa comes home and Luana stays with Tomé. Take Aurélio’s vans to face Tomé and choose whether to spare or kill him.";
    const beforePick=()=>{
      const s=state();
      if(vansReady())s.flags.legitLedgerChosen=true;
      if(cashReady())s.flags.legitCashChosen=true;
      delete s.steps.trackedClue;
      delete s.flags.corujasPinned;
    };
    ctx.choose(legitChoiceTitle,[
      {label:"Pay Tomé the R$ 100,000",pick(){
        beforePick();
        const s=state();
        s.track="money";
        s.flags.travelMoney=true;
        if(cashReady())bookRansom(ctx);
        else{
          cancelRansomMeeting(ctx);
          ctx.say("Léo","I’ll raise the money myself.");
        }
        h.write();
      }},
      {label:"Take the vans and go in",pick(){
        beforePick();
        cancelRansomMeeting(ctx);
        prepareRivalVans(ctx);
        state().flags.legitLedgerChosen=true;
        h.write();
      }},
    ],cashReady()?consequences:consequences+" Race prizes are marked on the map.",true,"legit:choice");
  }
  function phoneActions():MenuItem[]{
    if(state().ending)return [{label:"Ending and credits",pick:()=>showEnding(false,true)}];
    const legit=canChooseLegit();
    return [
      ...(legit&&readyForLegitMenu()?[{label:legitChoiceTitle,pick:chooseLegit}]:[]),
      ...moneyPhoneActions(ctx,!legit).map(a=>({label:a.label,pick(){h.closePhone();a.use(ctx);h.write();}})),
      ...nearby().filter(a=>a.use!==choices&&a.use!==chooseLegit&&!a.prerequisite&&!a.holdSeconds).map(a=>({label:a.label,pick(){h.closePhone();useAction(a);}})),
    ];
  }
  let offeredSeat=false;
  function chooseDriver(){
    const pick=(nando:boolean)=>{
      const s=state();logDecision(s,"dawn",nando?"Nando drives":"Léo drives");s.flags.nandoDrives=nando;s.flags.openingRideStarted=true;s.opening="crash";
      close();h.write();
      say("Nando",nando?"Hop on behind me, irmão. See the bend on our right? That's as far as we're going.":"Take the bars. It’s just to the bend on this street. I’ll show you where I left the visor.");
    };
    show("Who’s driving?",[
      {label:"I’ll drive",note:"W to accelerate, A and D to steer, S to brake.",pick:()=>pick(false)},
      {label:"Nando, you drive",note:"Ride along and use your phone. Nando stops at the clue.",pick:()=>pick(true)},
    ]);
  }
  let atTable=false;
  const morningTable=breakfastTable();
  let ride:ReturnType<typeof copaRide>|undefined;
  function tableTalk(){
    // Reloading at the table should never send the player back through the ride.
    state().flags.copaTableOnly=true;h.write();
    morningTable.update(ctx,0);
    ctx.shot(morningTable.eye,morningTable.look,Infinity,undefined,true);
    breakfast((id,nando)=>queued.push({run(next){
      talking=Math.max(talking,(h.sayLine?.(id,nando?morningTable.nando:undefined)??0)+.25);
      next();
    }}));
    queued.push({run(done){
      ctx.endShot?.();
      h.closePhone();finishBreakfast(state());
      note("Three leads",threeLeads);h.write();done();choices();
    }});
  }
  function copaMorning(){
    atTable=true;
    if(state().flags.copaTableOnly){tableTalk();return;}
    ride=copaRide(ctx);
    morningRide(ctx,next=>queued.push({run(done){ride?.play(next);done();}}));
    queued.push({run(done){
      ride?.end();ride=undefined;
      const s=state();ctx.travel(s.lastPlace!,s.lastPlace!.yaw,s.bikePlace);
      tableTalk();
      done();
    }});
  }
  function brief(){
    state().opening="routes";
    note("Nando’s spare pick","Nando left his spare pick with the bike. Check the shutter at Ferragem Tabajaras, at the foot of the Ladeira.");
    note("Three leads",threeLeads);
    h.write();choices();
  }
  function findVisor(){
    inspectCrash(ctx);
    state().opening="briefing";h.write();
    if(!state().flags.ransomHeard)hearRansom();
    else if(!state().flags.ransomReactionDue)brief();
  }
  function hearRansom(){
    if(calls.connected?.id==="ride0")return;
    calls.interrupt();
    state().steps.rideBeat=Math.max(1,state().steps.rideBeat??0);
    calls.schedule("ride0");calls.connect(scriptedCall("ride0")!);
  }
  function currentClue(){
    // A rider from an older save can still finish beside the original wreck.
    return dist(h.player,crashSite)<30?crashSite:openingKerb;
  }
  function objective(ignoreRidgePin=false):MissionAction|undefined {
    const s=state();if(s.ending)return;
    if(gondolaActive(ctx))return gondola.objective(ctx);
    const jetTarget=jet.objective();if(jetTarget)return jetTarget;
    if(!ignoreRidgePin&&s.flags.corujasPinned&&!s.flags.ridgeCommitted&&!s.flags.ransomPaid&&!rivalMission(s)&&!gangMission(s)&&s.opening!=="bike")
      return {at:compoundGate,label:"Scout Alto da Coruja",radius:7,use(){s.flags.corujasPinned=false;h.write();}};
    if(s.opening==="bike")return {at:h.bike()??dawn,label:h.ridingBike()?"Choose who drives":dist(h.player,h.bike()??dawn)>25?"Go down to Nando at the motorcycle":"Get on Léo’s motorcycle",radius:3,use(){if(h.ridingBike())chooseDriver();else h.notice("E · Get on the motorcycle");}};
    if(s.opening==="crash")return {at:currentClue(),label:"Inspect the cracked visor and box",radius:7,use:findVisor};
    if(s.opening==="briefing"&&!s.flags.ransomHeard)return {at:{...h.player,name:"Tomé’s call"},label:"Listen to Tomé’s ransom call",radius:3,use:hearRansom};
    if(s.opening==="briefing")return {at:{...h.player,name:"Nando’s leads"},label:"Hear Nando’s leads",radius:3,use:()=>{if(!s.flags.ransomReactionDue)brief();}};
    const pinned=!routeLocked()&&trackedEvidence(ctx);if(pinned)return pinned;
    if(s.track==="money"&&!s.flags.paymentMeeting&&cashReady()&&canChooseLegit())
      return {at:{...h.player,name:"Léo’s phone"},label:legitChoiceTitle,use:chooseLegit};
    return s.track?routesById[s.track].objective(ctx):{at:{...h.player,name:"Léo’s phone"},label:"Choose a lead",radius:3,use:choices};
  }
  function nearby(){
    if(state().ending)return [];
    const task=objective();
    if(gondolaActive(ctx))return task&&dist(h.player,task.at)<=(task.radius??4)?[task]:[];
    const extra=state().opening==="routes"&&!state().flags.rivalClimbing?[...(state().track?routesById[state().track!].actions?.(ctx)??[]:[]),...clues.actions?.(ctx)??[],...compound.actions?.(ctx)??[]]:[];
    const bike=h.bike();
    if(state().opening==="routes" && bike && dist(bike,openingKerb)<25 && dist(h.player,openingKerb)<15){
      extra.push({at:openingKerb,radius:15,label:"Talk with Nando",use(){
        const chat=(topic:Parameters<typeof nandoChat>[1])=>{close();nandoChat(ctx,topic);h.write();};
        show("Nando",[
          {label:"What do you know about Tomé’s hill?",pick:()=>chat("hill")},
          {label:"Talk me through the leads",pick:()=>chat("leads")},
          ...(state().notes?.["Tomé · ransom"]?[{label:"Talk about Farofa",pick:()=>chat("dog")}]:[]),
          ...(state().flags.lunchCall?[{label:"Ask about Mom’s lunch",pick:()=>chat("mum")}]:[]),
        ]);
      }});
    }
    return [...jet.contact(),...warning.actions(ctx),...(task&&task.radius!==0?[task]:[]),...extra].filter((a,i,all)=>dist(h.player,a.at)<=(a.radius??4)&&!all.slice(0,i).some(b=>b.label===a.label&&b.at.x===a.at.x&&b.at.z===a.at.z));
  }
  function useAction(a:MissionAction){
    if(a.prerequisite)return;
    if(a.holdSeconds){pendingHold={action:a,left:a.holdSeconds};return;}
    a.use(ctx);h.write();
  }
  // A route can already point at the following task while the current scene
  // still has a camera change, choice or clip to play. Don't let F start it.
  // The visor can be inspected during the ride call without interrupting it.
  const inSequence = () => queued.some(line => line.run) || (!!calls.connected && state().opening !== "crash");
  function interact(){
    if(holding||state().flags.ridgeCommitted&&scenePending())return true;
    if(inSequence()){
      if(spoken && talking>0) skipLine(false);
      return true;
    }
    const items=nearby();
    if(!items.length){if(calls.ringing){calls.answer();return true;}return false;}
    if(items.length===1||items[0].holdSeconds&&!items[0].prerequisite)useAction(items[0]);
    else show("What do you do?",items.map(a=>({label:a.label,pick(){close();useAction(a);}})));
    return true;
  }
  function showRidgeCapture(){
    if(closeClip)return;
    calls.interrupt();queued.length=0;phoneLines.length=0;talking=0;holding=false;spoken=undefined;
    pendingHold=undefined;h.caption("","");h.closePhone();h.pause(true);
    closeClip=playClip(ridgeFilm,ridgeFallback,{
      muted:h.soundEnabled?.()===false,captions:ridgeCaptions,
      onDone(){
        closeClip=undefined;
        if(disposed)return;
        leaveHospital(ctx);
        h.pause(false);
      },
    });
  }
  const runTimer=document.getElementById("run-timer")??document.body.appendChild(Object.assign(document.createElement("div"),{id:"run-timer",hidden:true}));
  runTimer.style.cssText="position:fixed;top:8px;left:50%;transform:translateX(-50%);font:600 15px ui-monospace,monospace;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;z-index:5";
  function update(dt:number,elapsed=dt){
    const run=state(),start=run.steps.runStart;
    runTimer.hidden=!start||!!run.ending;
    if(!runTimer.hidden)runTimer.textContent=runClock((Date.now()-start!)/1000)+(run.flags.cheated?"*":"");
    if(rivalRetry())return;
    if(h.quiet())return;
    const s=state();
    if(s.ending){if(worldFilm)compound.update?.(ctx,dt);return;} // the film may return to the compound
    if(s.flags.ridgeCaptured){showRidgeCapture();return;}
    if(s.flags.copaBreakfast&&!atTable){copaMorning();return;}
    if(s.flags.copaLeadChoice&&!atTable&&!s.track){
      atTable=true;
      morningTable.update(ctx,dt);
      choices();return;
    }
    if(!menu.open&&!calls.busy)introduceLead(s);
    if(!menu.open||calls.connected){
      const lines=calls.connected?phoneLines:queued;
      if(talking>0){
        talking-=calls.connected?Math.max(dt,elapsed):dt;
        if(talking<=0){
          h.caption("","");
          if(spoken&&s.raidRadio?.[0]===spoken){s.raidRadio.shift();h.write();}
          spoken=undefined;
        }
      }
      if(!calls.busy&&s.flags.ransomReactionDue){
        if(!reactingToRansom){speak("Léo","She called him by his name.");reactingToRansom=true;}
        else if(talking<=0){
          delete s.flags.ransomReactionDue;reactingToRansom=false;
          if(s.opening==="briefing"){brief();return;}
          h.write();
        }
      }
      // Cues between lines run in order; one that has not called done yet holds the lines behind it.
      while(talking<=0&&!holding&&!menu.open&&!h.shotWaiting?.()&&lines[0]?.run){
        const {run}=lines.shift() as {run:(done:()=>void)=>void};
        let finished=false;holding=true;
        run(()=>{if(!finished){finished=true;holding=false;}});
      }
      if(talking<=0&&!menu.open&&!h.shotWaiting?.()&&!calls.ringing&&!holding){
        const line=lines[0];
        if(line&&!line.run){lines.shift();spoken=line;speak(line.who,line.text,line.channel);}
        else if(calls.connected&&!waitingReply){
          const ransom=calls.connected.id==="ride0";
          calls.finish();
          if(ransom){
            s.flags.ransomHeard=true;
            s.flags.ransomReactionDue=true;
            h.write();
          }
        }
      }
    }
    if(menu.open)return;
    if(gondolaActive(ctx)){gondola.update(ctx,dt);return;}
    if(s.flags.ransomPaid){ctx.finish("ransom");return;}
    if(s.flags.courierRide){ctx.finish("deadline");return;}
    // The finale stops the deadline clock through retries and the ending.
    if(!s.flags.ridgeCommitted&&!rivalMission(s)&&!gangMission(s))s.minutes=Math.min(deadline,s.minutes+elapsed);
    if(s.minutes>=deadline&&!s.flags.ransomPaid&&!s.flags.ridgeCommitted&&!rivalMission(s)&&!gangMission(s)){ctx.finish("deadline");return;}
    if(!gangMission(s)&&warning.update(ctx,dt)){showRidgeCapture();return;}
    if(!s.flags.nandoRang&&s.opening==="bike"){
      s.flags.nandoRang=true;note("Nando · dawn","Meet Nando at the motorcycle. The visor is at the first bend on Oswaldo Seabra.");
      calls.schedule("dawn");
    }
    if(s.minutes>=deadline-60&&!s.flags.deadlineCall&&!rivalMission(s)&&!gangMission(s)){s.flags.deadlineCall=true;calls.schedule("deadline");}
    if(s.opening==="bike"){
      if(!h.ridingBike())offeredSeat=false;
      else if(!offeredSeat){offeredSeat=true;chooseDriver();return;}
    }
    if(elapsed>0&&!pendingHold&&!h.phoneOpen?.()&&!(s.track==="money"&&s.flags.paymentMeeting)&&
      (vansReady()&&!s.flags.legitLedgerChosen||cashReady()&&!s.flags.legitCashChosen)){
      chooseLegit();
      if(menu.open)return;
    }
    const freeToCall=!s.flags.ransomReactionDue&&elapsed>0&&!queued.length&&talking<=0&&!routeLocked();
    openingRide(ctx,elapsed,h.ridingBike(),!calls.busy&&freeToCall,beat=>calls.schedule("ride"+beat));
    calls.update(elapsed,freeToCall);
    jet.update(ctx,dt);
    clues.update?.(ctx,dt);
    // Nando rides up to the kerb. Seat him at breakfast only after the
    // riders have left the scene, including when replaying a morning save.
    if(ride)ride.update(dt);
    else morningTable.update(ctx,dt);
    if(!s.flags.rivalClimbing)compound.update?.(ctx,dt);
    if(s.opening==="routes")for(const system of Object.values(routesById))system.update?.(ctx,dt);
    // No idle calls: the phone rings for the story (Nando at dawn, Tomé, Mom, Dani, the deadline) and for nothing else.
    if(pendingHold){
      // The organiser can move, or Léo can remount or change objectives.
      const a=objective();
      if(!a?.holdSeconds||a.prerequisite||a.label!==pendingHold.action.label||dist(h.player,a.at)>(a.radius??4))pendingHold=undefined;
      else if((pendingHold.left-=dt)<=0){pendingHold=undefined;a.use(ctx);h.write();}
    }
    if(!s.flags.copaBreakfast&&(saveAt+=dt)>=5){saveAt=0;s.lastPlace={x:h.player.x,z:h.player.z,yaw:h.player.heading,name:"Last stop"};h.write();}
  }
  /** Playtest: do the marked step without the walk, the hold or the fight. False when there is nothing to do yet. */
  function assist(){
    const s=state();
    if(s.ending||menu.open||closeFilm||closeClip||scenePending())return false;
    if(s.track==="rival"&&rival.assist(ctx))return true;
    if(s.track==="gang"&&gang.assist(ctx))return true;
    if(s.flags.airRaid && !s.flags.airYardClear)return !!s.flags.raidVanHit&&dropGuards(h.player.x,h.player.z,true);
    if(s.opening==="bike"){chooseDriver();return true;}
    const action=objective();
    if(!action)return false;
    pendingHold=undefined;
    const before=JSON.stringify(s),lines=queued.length;
    action.use(ctx);h.write();
    if(JSON.stringify(s)!==before||holding||menu.open||closeFilm)return true;
    queued.length=lines; // the refusal the action just queued
    if(s.steps.safeSeconds!==undefined&&s.steps.safeSeconds<60){s.steps.safeSeconds=60;h.write();return true;}
    // Only a fight is won this way: a wait, such as the convoy reaching the gate, is left to arrive.
    if(isRivalAssault(s))return compound.drop();
    const fighting=s.flags.policeAssault||(s.track==="rival"&&s.steps.rival===6);
    return !!fighting&&dropGuards(h.player.x,h.player.z);
  }
  /** Playtest: answer the phone that is ringing, or cut to the next line. False when nobody is talking. */
  /** Playtest Space: answer a ringing phone (not during a cutscene, where the call would stall it), else cut the line. */
  function skipLine(answer=true){
    if(answer&&calls.ringing){calls.answer();return true;}
    if(menu.open||!scenePending())return false;
    talking=Math.min(talking,.01);return true;
  }
  return {get inCall(){return calls.busy;},ctx,update,canFly,jetContract:jet.contract,
    /** Playtest skip travel while driving the gang route's sedan: the car moves on, and the girls and the chasers with it. */
    skipDrive(){return !menu.open&&!closeClip&&gang.skipDrive(ctx);},
    gangInspect:gang.inspect,hushRing(){calls.hush();},phone,routeLocked,firstContacts,leadChoices,callContact,returnCall,evidenceLeads,trackEvidence,phoneActions,objective,interact,assist,skipLine,get talking(){return scenePending()||!!calls.ringing;},showEnding,mapLeads,travelStops,fastTravel,get busy(){return !!closeFilm||!!closeClip||menu.open;},get playingClip(){return !!closeClip;},get filmHour(){return worldFilm?.hour;},get filming(){return !!worldFilm&&!menu.open;},cancelHold(){pendingHold=undefined;},
    get deadlineActive(){return deadlineActive(state());},
    status(cash:number){
      const s=state();if(s.ending)return endingTitle(s.ending);
      if(rivalMission(s))return "Residents killed "+(s.steps.rivalResidents??0)+" / "+climbTuning.residents;
      if(!deadlineActive(s))return s.flags.ransomPaid?"Ransom paid":"Raid in progress";
      if(s.track==="gang"&&!s.flags.gangPaused&&s.steps.gang===2)return "Sedan "+Math.round(s.steps.gangCar??100)+"% · Thaís and Bruna aboard";
      const day=s.minutes+372>=1440?2:1;
      return "Day "+day+" · R$ "+Math.max(0,100000-cash).toLocaleString("pt-BR")+" to raise · due 22:00 Day 2";
    },
    prompt(){
      if(inSequence())return spoken && talking>0 && !holding ? "F · Next line" : undefined;
      if(pendingHold){
        const {action,left}=pendingHold;
        return "Hold F · "+action.label+" · "+Math.floor(100*(1-left/action.holdSeconds!))+"%";
      }
      const a=nearby(),first=a[0];
      if(!first||state().opening==="bike")return;
      if(first.holdSeconds&&!first.prerequisite)return "Hold F · "+first.label;
      if(a.length>1)return "F · Talk / inspect";
      return first.prerequisite??"F · "+first.label;
    },
    menuLabel(){return calls.ringing?"Answer "+calls.ringing.who:"Phone & clues";},
    fired(from:{x:number;y:number;z:number}){const s=state();if(s.opening==="routes"&&s.track&&!s.ending){compound.fired?.(ctx,from);routesById[s.track].fired?.(ctx,from);}},
    roundImpact(at:Point3){rival.round(at);},
    rivalBlast(at:Point3){return rival.blast(ctx,at);},
    castHit(person:CastPerson,at:Point3,killed:boolean){
      if(state().track==="gang"&&!closeClip)gang.castHit(ctx,person,killed);
      if(!rivalMission(state())||closeClip)return;
      rival.castHit(person);compound.castHit(person,at,killed);
      if(killed&&person.kind==="resident")residentDown(ctx,at);
    },
    restartGang(){return gang.restart(ctx);},
    rivalDown(){
      if(gang.down(ctx))return true;
      if(!rivalMission(state()))return false;
      if(!state().steps.rivalRetry){state().steps.rivalRetry=1;h.write();}
      return rivalRetry();
    },
    ...(import.meta.env.DEV?{rivalClimb:rival.inspectClimb}:{}),
    get ridingCableLine(){return gondolaActive(ctx);},
    get sightseeing(){return gondola.sightseeing;},
    gondolaWalk:gondola.canWalk,
    roadUsers(out:{x:number;y:number;z:number}[]){for(const s of systems)s.roadUsers?.(out);},
    blocks:(x:number,z:number,r:number,y?:number)=>systems.some(s=>s.blocks?.(x,z,r,y)),
    heightAt(x:number,z:number,from?:number){
      const deck=gondola.heightAt(x,z);if(deck!==undefined)return deck;
      for(const s of systems){const y=s.heightAt?.(x,z,from);if(y!==undefined)return y;}
    },
    dispose(){disposed=true;closeFilm?.();closeFilm=undefined;closeClip?.();h.caption("","");gondola.dispose();calls.dispose();warning.dispose();morningTable.dispose();jet.dispose();ride?.end();for(const system of systems)system.dispose?.();menu.dispose();},
  };
}
