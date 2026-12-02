import type { CampaignContext, CampaignState, Ending, MissionAction, MissionRoute, Place, Track } from "./types";
import {ridgeWarning} from "./ridge-warning";
import {openingRide} from "./opening-ride";
import {compoundGate} from "./coruja-set";
import {courierEnding} from "./courier";
import {buzz} from "../client/phone-ring";
import {dawn, deadline, posto} from "./save";
import {campaignMenu, type MenuItem} from "./menu";
import {incoming, type Ring} from "./dialogue";
import {createCompound} from "./compound";
import {createRivalRoute} from "./rival";
import {createPoliceRoute} from "./police";
import {createMoneyRoute, moneyPhoneActions} from "./money-route";
import {createClues, crashSite, inspectCrash, clueLeads, trackedEvidence} from "./clues";

const routes:Record<Track,{name:string;about:string}>={
  police:{name:"Go to the police",about:"Show the gold at Delegacia Posto 6. Ask Capitão Ferraz for help."},
  rival:{name:"Talk to the other gang",about:"Find Seu Aurélio at his bar on the Tabajaras road."},
  money:{name:"Work for yourself",about:"Earn R$ 100,000 and buy Luana and Farofa back."},
};
const grandeza={x:-1199,z:5069,name:"Rua Real Grandeza"};
const lastImages:Record<Ending,string>={
  "The Yacht":"From the water Léo can still hear the party on Maré Branca.",
  "The Chair":"They pull out Aurélio’s chair. This time everybody waits for Léo to sit.",
  "Fetch":"Back home, Farofa drops the ball at Léo’s feet. One more throw.",
  "The Courier":"Dawn on Voluntários. A rider with a bag and a delivery to make. This time it’s Léo.",
};
type Hooks = Omit<CampaignContext,"state"|"clue"|"finish"|"say"|"save"> & {
  current():CampaignState; write():void; caption(who:string,text:string):number;
  bike():Place|undefined; ridingBike():boolean; pause(on:boolean):void; restart(keepClues:boolean):void;
  openMap():void; cityContacts():MenuItem[]; quiet():boolean;
};
const dist=(a:{x:number;z:number},b:Place)=>Math.hypot(a.x-b.x,a.z-b.z);
export function startCampaign(h:Hooks) {
  const routesById:Record<Track,MissionRoute>={police:createPoliceRoute(),rival:createRivalRoute(),money:createMoneyRoute()};
  const warning=ridgeWarning(),courier=courierEnding(),clues=createClues(),compound=createCompound(), systems=[clues,compound,...Object.values(routesById)];
  const queued:{who:string;text:string}[]=[];
  let talking=0,saveAt=0,ringIn=65+Math.random()*50,ring:Ring|undefined,ringLeft=0;
  let pendingHold:{action:MissionAction;left:number}|undefined;
  const menu=campaignMenu(()=>h.pause(false));
  const state=()=>h.current();
  function say(who:string,text:string){
    if(!text)return;
    queued.push({who,text});
  }
  function speak(who:string,text:string){
    talking=Math.max(2.5,h.caption(who,text),.35*text.split(/\s+/).length+.8);
  }
  const note=(id:string,text:string)=>{(state().notes??={})[id]=text;};
  const ctx:CampaignContext={
    ...h,get player(){return h.player;},get state(){return state();},save:h.write,say,
    sayNow(who,text){queued.length=0;ring=undefined;speak(who,text);},
    clue(id,text){if(state().clues.includes(id))return;state().clues.push(id);note(id,text);h.notice("Clue found · "+id+" · Tab for Notes");h.write();},
    finish(ending){
      if(state().ending)return;
      state().ending=ending;pendingHold=undefined;ring=undefined;
      h.write();showEnding();
    },
  };
  const close=()=>menu.close();
  function show(title:string,items:MenuItem[],about?:string){h.pause(true);menu.show(title,items,about);}
  function showEnding(){
    const ending=state().ending;if(!ending)return;
    show(ending,[{label:"Start again at dawn",pick(){close();h.restart(ending==="The Courier");}}],lastImages[ending]);
  }
  const routeLocked=()=>!!(state().flags.ridgeCommitted||state().flags.ransomPaid||state().flags.policeDetained||state().flags.policeCinematic);
  function mapLeads(){
    const s=state(),active=objective(),mission=s.steps.trackedClue&&s.track?routesById[s.track].objective(ctx):undefined;
    const leads=s.opening==="routes"&&!routeLocked()?clueLeads(ctx):[];
    return [
      ...(active?[{label:active.label,at:active.at,select:()=>{}}]:[]),
      ...(!s.flags.ridgeCommitted&&!s.flags.ransomPaid&&!s.ending?[{
        label:s.flags.corujasPinned?"Resume the main objective":"Vila do Mirante · Alto da Coruja",
        at:s.flags.corujasPinned?(objective(true)?.at??posto):compoundGate,
        select(){s.flags.corujasPinned=!s.flags.corujasPinned;h.write();}
      }]:[]),
      ...(mission?[{label:mission.label,at:mission.at,select(){delete s.steps.trackedClue;h.write();}}]:[]),
      ...leads.filter(l=>!active||l.at.x!==active.at.x||l.at.z!==active.at.z).map(l=>({label:l.label,at:l.at,select(){s.steps.trackedClue=l.id;h.write();}})),
    ];
  }
  function choices(){
    if(state().opening!=="routes"||routeLocked()||state().ending)return;
    show("Choose a lead",(Object.keys(routes) as Track[]).filter(t=>!state().flags[t+"Closed"]).map(t=>({
      label:routes[t].name,note:routes[t].about,pick(){state().track=t;delete state().steps.trackedClue;note("Lead",routes[t].about);h.write();close();
        say("Léo",t==="police"?"The chain has a receipt somewhere. Let's see what the police say.":t==="rival"?"Nando, give me Aurélio's name again. I want to hear what he asks for.":"My bike, my money. Duda first.");}
    })), "Follow a different lead from this phone until you commit on the ridge.");
  }
  function handleRing(r:Ring){
    ring=undefined;h.caption(r.who,r.ring);show(r.who,r.replies.map(([question,speaker,answer])=>({label:question,pick(){close();say(speaker,answer);note("Last call · "+speaker,answer);h.write();}})),r.ring);
  }
  function phone(){
    if(state().ending){showEnding();return;}
    if(ring){handleRing(ring);return;}
    const items:MenuItem[]=[
      {label:"Notes and clues",pick:()=>show("Notes",Object.entries(state().notes??{}).map(([k,v])=>({label:k,note:v,pick:()=>{const missed=k.startsWith("Missed call · ")&&incoming.find(call=>call.ring===v);if(missed)handleRing(missed);else phone();}})), "Léo’s leads and messages.")},
      {label:"City contacts",pick:()=>show("City contacts",h.cityContacts())},
      {label:"Map",pick(){close();h.openMap();}},
      {label:"Call Nando",pick:()=>handleRing(incoming[state().opening==="bike"?2:0])},
      {label:"Call Dani",pick:()=>handleRing(incoming[1])},
    ];
    if(state().opening==="routes"){
      if(!routeLocked()){
        items.unshift({label:"Choose a lead",pick:choices});
        items.push({label:"Follow a clue",pick:()=>show("Follow a clue",[
          {label:"Return to mission",pick(){delete state().steps.trackedClue;h.write();close();}},
          ...clueLeads(ctx).map(lead=>({label:lead.label,note:lead.at.name,pick(){state().steps.trackedClue=lead.id;h.write();close();}}))
        ])});
      }
      items.push(...moneyPhoneActions(ctx).map(a=>({label:a.label,pick(){close();a.use(ctx);h.write();}})));
    }
    for(const a of nearby())items.unshift({label:a.label,pick(){close();useAction(a);}});
    show("Léo’s phone",items,objective()?.label);
  }
  const briefing:MissionAction={at:posto,label:"Stop at Posto 6 and call Nando",radius:22,use(){
    state().opening="routes";note("Nando’s spare pick","Nando left his spare pick with the bike. Check the shutter at Ferragem Riachuelo.");
    say("Nando","The station, Aurélio’s bar, or your own money. Your call, irmão. I left my spare pick in the tool roll.");h.write();choices();
  }};
  function talkAtGrandeza(){
    state().flags.grandeza=true;
    say("Nando","See that hill? Aurélio runs the bar up there. Ferraz has a desk down by the water. Duda pays cash if you want to keep both men out of it.");
    note("Rua Real Grandeza","Aurélio on the Tabajaras road. Ferraz at Posto 6. Duda at Farol do Lido.");h.write();
  }
  const grandezaStop:MissionAction={at:grandeza,label:"Ride down Rua Real Grandeza with Nando",radius:35,use:talkAtGrandeza};
  const crashStop:MissionAction={at:crashSite,label:"Inspect the crash site on Voluntários",radius:10,use(){
    inspectCrash(ctx);state().opening="briefing";
    say("Léo","Initials on the visor. An empty box from the same jeweller. Someone came looking for this.");
    say("Nando","Keep the box! Ride down to Posto 6. I know three people who might pick up.");h.write();
  }};
  function objective(ignoreRidgePin=false):MissionAction|undefined {
    const s=state();if(s.ending)return;
    if(!ignoreRidgePin&&s.flags.corujasPinned&&!s.flags.ridgeCommitted&&!s.flags.ransomPaid&&s.opening!=="bike")
      return {at:compoundGate,label:"Scout Alto da Coruja",radius:7,use(){s.flags.corujasPinned=false;h.write();}};
    if(s.opening==="bike")return {at:h.bike()??dawn,label:"Get on Léo’s motorcycle",radius:3,use(){h.notice("E · Get on the motorcycle");}};
    if(s.opening==="crash")return crashStop;
    if(s.opening==="briefing")return s.flags.grandeza?briefing:grandezaStop;
    const pinned=!routeLocked()&&trackedEvidence(ctx);if(pinned)return pinned;
    return s.track?routesById[s.track].objective(ctx):{at:posto,label:"Choose a lead · Tab for phone",radius:30,use:choices};
  }
  function nearby(){
    if(state().ending)return [];
    const task=objective();
    const extra=state().opening==="routes"?[...(state().track?routesById[state().track!].actions?.(ctx)??[]:[]),...clues.actions?.(ctx)??[],...compound.actions?.(ctx)??[]]:[];
    return [...warning.actions(ctx),...(task?[task]:[]),...extra].filter((a,i,all)=>dist(h.player,a.at)<=(a.radius??4)&&!all.slice(0,i).some(b=>b.label===a.label&&b.at.x===a.at.x&&b.at.z===a.at.z));
  }
  function useAction(a:MissionAction){if(a.holdSeconds){pendingHold={action:a,left:a.holdSeconds};h.notice("Hold F · "+a.label);return;}a.use(ctx);h.write();}
  function interact(){
    const items=nearby();if(!items.length)return false;
    if(items.length===1)useAction(items[0]);
    else show("What do you do?",items.map(a=>({label:a.label,pick(){close();useAction(a);}})));
    return true;
  }
  function update(dt:number,elapsed=dt){
    if(menu.open||h.quiet())return;
    const s=state();
    if(talking>0){talking-=dt;if(talking<=0&&!queued.length)h.caption("","");}
    if(talking<=0&&queued.length){const line=queued.shift()!;speak(line.who,line.text);}
    if(s.ending||warning.update(ctx,dt))return;
    s.minutes=Math.min(deadline,s.minutes+elapsed);
    if(s.minutes>=deadline&&!s.flags.ransomPaid&&!s.flags.ridgeCommitted){s.flags.courierRide=true;courier.update(ctx,dt);return;}
    if(!s.flags.nandoRang&&s.opening==="bike"){
      if(h.soundEnabled?.())buzz();
      s.flags.nandoRang=true;note("Nando · dawn","Take your motorcycle down to the crash site on Voluntários.");
      say("Nando","Léo! Dani woke me at five. Your bike’s outside. Grab the keys, irmão. You drive, I’ll talk.");h.write();
    }
    if(s.minutes>=deadline-60&&!s.flags.deadlineCall){s.flags.deadlineCall=true;say("Nando","One hour, Léo. Check the money. If we go now we can still make the gate.");h.write();}
    if(s.opening==="bike"&&h.ridingBike()){s.opening="crash";say("Nando","Voluntários first. Take the bend easy. What did Lu tell you about that bag?");h.write();}
    openingRide(ctx,dt,h.ridingBike(),!ring&&!queued.length&&talking<=0);
    if(s.opening==="briefing"&&!s.flags.grandeza&&dist(h.player,grandeza)<35)talkAtGrandeza();
    clues.update?.(ctx,dt);
    compound.update?.(ctx,dt);
    if(s.opening==="routes")for(const system of Object.values(routesById))system.update?.(ctx,dt);
    if(s.opening!=="bike"){
      if((s.opening==="routes"||(s.steps.rideBeat??0)>=4)&&!routeLocked()&&!queued.length&&talking<=0&&!ring&&(ringIn-=elapsed)<=0){
        const last=s.steps.lastCaller??-1;
        const available=incoming.map((call,i)=>({call,i})).filter(({call,i})=>i!==last&&(!("track" in call)||call.track===s.track));
        const seen=(i:number)=>s.steps["callCount"+i]??0;
        const least=Math.min(...available.map(({i})=>seen(i)));
        const pool=available.filter(({i})=>seen(i)===least);
        const i=pool[Math.floor(Math.random()*pool.length)].i;
        s.steps["callCount"+i]=least+1;
        ring=incoming[i];s.steps.lastCaller=i;ringLeft=18;ringIn=60+Math.random()*85;
        if(h.soundEnabled?.())buzz();
        h.notice("Incoming · "+ring.who+" · Tab to answer");
      }
      if(ring&&(ringLeft-=elapsed)<=0){note("Missed call · "+ring.who,ring.ring);ring=undefined;h.write();}
    }
    if(pendingHold){
      if(dist(h.player,pendingHold.action.at)>(pendingHold.action.radius??4))pendingHold=undefined;
      else if((pendingHold.left-=dt)<=0){const a=pendingHold.action;pendingHold=undefined;a.use(ctx);h.write();}
    }
    if((saveAt+=dt)>=5){saveAt=0;s.lastPlace={x:h.player.x,z:h.player.z,yaw:h.player.heading,name:"Last stop"};h.write();}
  }
  return {ctx,update,phone,objective,interact,showEnding,mapLeads,get busy(){return menu.open;},cancelHold(){pendingHold=undefined;},
    status(cash:number){
      const s=state();if(s.ending)return s.ending;
      if(ring)return "Incoming · "+ring.who+" · Tab to answer";
      const day=s.minutes+372>=1440?2:1;
      return "Day "+day+" · R$ "+Math.max(0,100000-cash).toLocaleString("pt-BR")+" to raise · due 22:00 Day 2";
    },
    prompt(){const a=nearby();return state().opening==="bike"?undefined:a.length>1?"F · Talk / inspect":a[0]?"F · "+a[0].label:undefined;},
    menuLabel(){return ring?"Answer "+ring.who:"Phone & clues";},
    fired(from:{x:number;y:number;z:number}){const s=state();if(s.opening==="routes"&&s.track&&!s.ending)routesById[s.track].fired?.(ctx,from);},
    blocks:(x:number,z:number,r:number)=>systems.some(s=>s.blocks?.(x,z,r)),
    heightAt(x:number,z:number,from?:number){for(const s of systems){const y=s.heightAt?.(x,z,from);if(y!==undefined)return y;}},
    dispose(){warning.dispose();courier.dispose();for(const system of systems)system.dispose?.();menu.dispose();},
  };
}
