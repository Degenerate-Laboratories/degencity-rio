import {logDecision} from "./save";
import {eastApproach} from "../world/coruja-site";
import {tableArrival} from "./coruja-set";
import { CastPerson } from "../client/cast-person";
import { VenueKit } from "../world/venue-kit";
import { compoundObjective, dinner } from "./compound";
import { makeGuard,clearGuards } from "./coruja-crew";
import type { CampaignContext, MissionAction, MissionRoute, Place } from "./types";

import {aurelioBar,barMark,barCounter,ledgerDesk,buildBoteco} from "./rival-boteco";
import {rivalScenes} from "./rival-scenes";
export {aurelioBar};
export const barKerb={x:-1174.8,z:5186.25,name:"Ladeira dos Tabajaras · loading bay"};
import {courier,radio,printer,lunchQueue,shopKit,shopPeople} from "./rival-shops";
export {courier,radio,printer};
export const tunnel={x:-1199.76,z:5058.47,name:"Rua Real Grandeza · Aurélio’s SUV"};
export const vans={x:-1447.6,z:3426.8,name:"Rua Oswaldo Seabra · crew vans"};
// Campaign starts Day 1 at 06:12.
export const rivalMusterMinutes=24*60+20*60-(6*60+12);
export const rivalArrival=eastApproach;
const gap=(a:{x:number;z:number},b:Place)=>Math.hypot(a.x-b.x,a.z-b.z);
const n=(ctx:CampaignContext)=>ctx.state.steps.rival??0;
const leader="Seu Aurélio";
function at(step:number,place:Place,label:string,run:(ctx:CampaignContext)=>void,radius=4):MissionAction{
  return {at:place,label,radius,use(c){
    if(c.state.track!=="rival"||c.state.flags.rivalClosed||c.state.ending||n(c)!==step||gap(c.player,place)>radius||Math.abs(c.player.speedKmh)>15)return;
    run(c);c.save();
  }};
}
function next(c:CampaignContext,step:number,speaker:string,line:string,pay=0){
  c.state.steps.rival=step;
  if(pay)c.earn(pay);
  c.say(speaker,line);
}
function closeRoute(c:CampaignContext,why:string){
  c.cancelCall?.("tunnel");
  logDecision(c.state,n(c)===6?"rival:rescue":"rival:vans",why);
  c.state.flags.rivalClosed=true;
  const alternatives=c.state.flags.policeClosed?"You can still raise the ransom.":"Ferraz’s station or the ransom. Pick one in your phone.";
  const message=why+" "+alternatives;
  (c.state.notes??={})["Aurélio’s crew"]=message;
  c.offerCall?.("rival-closed","Nando","Aurélio’s crew",why,alternatives);
  if(c.state.track==="rival"){c.state.track=undefined;delete c.state.steps.trackedClue;}
  c.save();
}
function propKit(ground:number,place:Place,kind:"bar"|"cart"|"radio"|"print"|"suv"|"vans"){
  if(kind==="bar")return buildBoteco(ground);
  const k=new VenueKit();
  const van=(x:number,z:number,paint:number)=>{
    k.wall(paint,x,.78,z,1.92,.98,4.4,"paint");k.part("rounded","glass",0x475657,x,1.54,z-.13,1.72,1,2.65);
    for(const sx of [-.97,.97])for(const sz of [-1.45,1.45])k.part("column","paint",0x262a2a,x+sx,.38,z+sz,.67,.19,.67,0,0,Math.PI/2);
    for(const sx of [-.7,.7])k.box(0xfcddb2,x+sx,.87,z-2.23,.34,.22,.025);
  };
  if(kind==="suv"||kind==="vans"){
    van(1.6,.8,0x405853);if(kind==="vans")van(-3.4,3,0x826c50);
    else for(const [x,z] of [[-2.3,5.2],[1.6,-5.5]]){
      for(const off of [-.63,.63])k.part("column","paint",0x272929,x,.32,z+off,.6,.14,.6,0,0,Math.PI/2);
      k.part("rounded","paint",0x84574b,x,.63,z,.46,.57,1.09);k.box(0x34302c,x,.91,z+.2,.37,.09,.7);
    }
  }else shopKit(k,kind);
  const set=k.finish({x:place.x,y:ground,z:place.z,yaw:kind==="cart"?courier.yaw:kind==="radio"?radio.yaw:kind==="print"?printer.yaw:0});set.group.name=place.name;return set;
}
export function createRivalRoute():MissionRoute {
  const venues=new Map<Place,ReturnType<typeof propKit>>(),riders:ReturnType<typeof makeGuard>[]=[];
  let aurelio:CastPerson|undefined,leaderHere:Place|undefined,leaderSeat=false;
  const scenes=rivalScenes(),shops=shopPeople();
  let lastStage=-1;
  const allies:CastPerson[]=[];
  const crewSkins=["city-boteco","city-motoboy","local-flanelinha","city-student","local-mate-vendor","local-umbrella-seller"];
  const barMarkForLedger=barMark(4.45,-3.9,"Back office");
  const leadLook="local-arpoador-uncle";
  function answerLuana(c:CampaignContext){
    c.choose("Luana steps between you",[
      {label:"Don’t kill Tomé · go home with Farofa",pick:()=>c.finish("rival-spare")},
      {label:"Shove Luana and fire",pick:()=>c.finish("rival-kill")},
    ],"“NO! Look at me. I’m right here.”");
  }
  function objective(c:CampaignContext):MissionAction|undefined {
    if(c.state.track!=="rival"||c.state.flags.rivalClosed||c.state.ending)return;
    const step=n(c);
    switch(step){
      case 0:return at(step,barCounter,"Ask Aurélio about Tomé",c=>{
        c.arm?.();scenes.meeting(c);c.state.steps.rival=1;
      },1.2);
      case 1:
        if(!c.state.flags.luzEnvelope)return at(step,courier,"Give Luz the envelope and take the lunch tins",c=>{
          c.state.flags.luzEnvelope=true;
          c.say("Luz","Beans for a week. Here, take these tins down the line. The riders get six minutes for lunch.");
        },2);
        return at(step,lunchQueue,"Pass the lunch tins down the queue",c=>{
          c.say("Luz","That’s everybody fed. Your pay is in the envelope flap. Fetch our radio from Sabiá before the match starts.");
          c.state.steps.rival=2;c.earn(1500);
        },1.35);
      case 2:return at(step,radio,"Test the repaired radio",c=>{
        c.choose("Test Sabiá’s dial",[
          {label:"Tune to 92",pick(){
            c.say("Sabiá","Hear that whistle? Luz serves twice as fast at half time. Take it back on wheels or I’ll be soldering it again.");
            c.state.steps.rival=3;c.save();
          }},
          {label:"Tune to 108",pick(){c.say("Sabiá","Weather report. The football frequency is pinned above my bench. Try again.");}},
        ],"Luz wants the match. The dial slips unless someone holds it on the station.");
      },2.3);
      case 3:return at(step,barKerb,"Bring the radio back on wheels",ctx=>{
        if(ctx.player.mode!=="drive"){ctx.say(leader,"Bring your ride up to the bar. That battery weighs more than my nephew.");return;}
        next(ctx,4,leader,"Two thousand for the ride. Last thing. The printer has my raffle tickets. Mine is number thirteen. Always is.",2000);
      },8);
      case 4:return at(step,printer,"Check the raffle proof",c=>{
        c.choose("Stamp Aurélio’s ticket",[
          {label:"Stamp the ochre 13",pick(){
            c.say("Dona Bete","Thirteen for him, the rest for Luz’s kitchen. Your pay’s under the pad. Wait. I know that horn.");
            c.state.steps.rival=5;c.earn(1500);c.save();
          }},
          {label:"Stamp the blue 31",pick(){c.say("Dona Bete","That was my trial print. Read me his lucky number again.");}},
        ],"The first sheet off the press has the digits reversed. Which proof goes to the bar?");
      },2.3);
      case 5:return at(step,tunnel,"Reach Aurélio’s stalled SUV",ctx=>{
        ctx.cancelCall?.("tunnel");
        ctx.state.steps.rescueUntil=ctx.state.minutes+95;
        next(ctx,6,leader,"I took Rua Real Grandeza. They boxed me in at the tunnel. Léo, I could use a friend right about now.");
      },16);
      case 6:{
        const down=["ambush-left","ambush-right"].every(key=>c.state.steps[key]===0);
        return at(step,tunnel,down?"Help Aurélio out of the SUV":"Protect Aurélio from the two riders",ctx=>{
          if(!down){ctx.say(leader,"The two Corujas are still here! I can't get the door open.");return;}
          if(ctx.player.mode!=="foot"){ctx.say("Léo","I need to get out and reach his door.");return;}
          logDecision(ctx.state,"rival:rescue","Rescued Aurélio");next(ctx,7,leader,"My boy. You could've left the old man. There's a blue book at the bar under my till. Read the Sundays.");
        },down?4:14);
      }
      case 7:return at(step,ledgerDesk,"Read the blue ledger",c=>{
        c.clue("C8","Aurélio’s ledger lists F. on the fifth every month. His Sunday entries put Ferraz on Tomé’s yacht.");
        scenes.ledger(c);c.state.steps.rival=8;
      },1.2);
      case 8:return at(step,vans,c.state.minutes<rivalMusterMinutes?"Meet the vans · wait until 20:00 Day 2":"Join Aurélio’s vans",ctx=>{
        if(ctx.state.minutes>rivalMusterMinutes){closeRoute(ctx,"Aurélio had to move. The vans have gone.");return;}
        logDecision(ctx.state,"rival:vans",ctx.state.flags.rivalSix?"Six allies":"Five allies");
        ctx.state.minutes=rivalMusterMinutes;ctx.state.flags.rivalAssault=true;ctx.arm?.();
        ctx.travel(rivalArrival,rivalArrival.yaw);
        next(ctx,9,leader,ctx.state.flags.rivalSix?"Six of us. The beco, on foot. I promised you'd be first through the gate.":"Five of us. The east gate. You go for that dog first, ouviram?");
      },8);
      case 9:
        if(!c.state.flags.luanaFree||!c.state.flags.farofaFree)return compoundObjective(c);
        return at(step,tableArrival,"Confront Tomé",ctx=>{
          ctx.choose("Face Tomé",[{label:"Kill Tomé",pick(){
            ctx.state.steps.rival=10;ctx.save();answerLuana(ctx);
          }}],"Farofa is with Valmir. Luana is standing beside Tomé.");
        },6);
      case 10:return at(step,tableArrival,"Decide whether Tomé lives",answerLuana,6);
    }
  }
  function addSet(c:CampaignContext,place:Place,kind:Parameters<typeof propKit>[2],show:boolean){
    let set=venues.get(place);
    if(!set&&show&&gap(c.player,place)<170){
      set=propKit(c.ground(place.x,place.z),place,kind);c.scene.add(set.group);venues.set(place,set);
    }
    if(set)set.group.visible=show&&gap(c.player,place)<210;
  }
  function stageLeader(c:CampaignContext,place:Place,seat=false){
    const near=gap(c.player,place)<65;
    if(leaderHere!==place||!near||seat!==leaderSeat){
      aurelio?.dispose();aurelio=undefined;leaderHere=undefined;
    }
    if(!aurelio&&near){
      aurelio=new CastPerson(leadLook,"rival ally",c.scene,33);
      const dx=place===dinner?-1.3:place===tunnel?1.1:place===aurelioBar?1:-.45,dz=place===aurelioBar?4.57:place===dinner?-.6:-.72;
      aurelio.root.position.set(place.x+dx,c.ground(place.x+dx,place.z+dz),place.z+dz);
      aurelio.root.rotation.y=place===dinner?1.4:0;
      aurelio.pose=seat?"sit":place===tunnel?"cower":"idle";leaderHere=place;leaderSeat=seat;
    }
    if(aurelio&&!seat)aurelio.root.rotation.y=Math.atan2(c.player.x-aurelio.root.position.x,c.player.z-aurelio.root.position.z);
  }
  return {
    objective,
    actions(c){
      if(c.state.track!=="rival"||c.state.flags.rivalClosed||c.state.ending)return [];
      const step=n(c),extra:MissionAction[]=[];
      if(step<=1)extra.push(at(step,barMark(-2.8,-2.05,"Bar stools"),"Ask why the bar feeds the night shift",ctx=>ctx.say(leader,"I opened after the last bus once. Forty people came in hungry. I've been late closing ever since."),3));
      if(step===8&&c.state.clues.includes("C5")&&!c.state.flags.kilosSpent){
        extra.push(at(step,barCounter,c.state.flags.rivalKilosAsked?"Confirm · spend the two kilos for a sixth ally":"Ask about trading Dani’s two kilos",ctx=>{
          if(!ctx.state.flags.rivalKilosAsked){ctx.state.flags.rivalKilosAsked=true;ctx.say(leader,"That stash is your ransom money. Hand it over and I get a sixth seat. Are you sure?");}
          else if(!ctx.state.flags.kilosSpent){ctx.state.flags.kilosSpent=true;ctx.state.flags.rivalSix=true;ctx.say(leader,"Fechado. Six seats. You'll see all six of us at the vans.");}
        }));
      }
      return extra;
    },
    update(c,dt){
      const step=n(c),f=c.state.flags;
      const active=c.state.track==="rival"&&!f.rivalClosed&&!c.state.ending;
      if(active && step>=11){c.finish("rival-kill");return;}
      if(active && (f.gondolaChase||f.gondolaDone)){
        f.gondolaChase=false;f.gondolaDone=false;
        const yaw=Math.atan2(-1.3,.6);c.travel(tableArrival,yaw);
        c.state.lastPlace={...tableArrival,yaw};c.save();
      }
      if(!c.state.ending&&!f.rivalClosed&&!f.rivalAssault&&c.state.minutes>rivalMusterMinutes){
        closeRoute(c,"The vans left Oswaldo Seabra at eight.");
      }
      if(active&&step===6&&!f.lastRiderWarning&&c.state.minutes>(c.state.steps.rescueUntil??Infinity)-30){
        f.lastRiderWarning=true;c.say(leader,"There's one more coming. Léo! Get this door open!");c.save();
      }
      if(!f.rivalClosed&&step===6&&c.state.minutes>(c.state.steps.rescueUntil??Infinity)){
        closeRoute(c,"I heard from the bar. Aurélio didn't make it out.");
      }
      addSet(c,aurelioBar,"bar",true);
      for(const [site,kind] of [[courier,"cart"],[radio,"radio"],[printer,"print"]] as const){
        addSet(c,site,kind,true);shops.update(c,site,active);
      }
      addSet(c,tunnel,"suv",!f.rivalClosed&&(step===5||step===6));addSet(c,vans,"vans",!f.rivalClosed&&(step===8||step===9));
      const crewHere=active&&step===8&&gap(c.player,vans)<70;
      if(!crewHere){for(const ally of allies.splice(0))ally.dispose();}
      else if(!allies.length){
        for(let i=0;i<(f.rivalSix?6:5);i++){
          const ally=new CastPerson(crewSkins[i],"rival ally",c.scene,32+i);
          const x=vans.x-6+(i%3)*1.5,z=vans.z-2+Math.floor(i/3)*1.5;
          ally.root.position.set(x,c.ground(x,z),z);ally.root.rotation.y=Math.PI/2+i*.19;allies.push(ally);
        }
      }
      const destination=step===5||step===6?tunnel:step===8&&gap(c.player,vans)<70?vans:step>=9?dinner:step===7?barMarkForLedger:aurelioBar;
      if(scenes.playing||f.rivalClosed||c.state.ending){aurelio?.dispose();aurelio=undefined;leaderHere=undefined;}else stageLeader(c,destination,step>=9);
      if(active&&step===6&&gap(c.player,tunnel)<100){
        if(!riders.length){
          for(const [id,dx,dz] of [["left",-2.3,5.2],["right",1.6,-5.5]] as const){
            const x=tunnel.x+dx,z=tunnel.z+dz;
            riders.push(makeGuard(c,{x,z,name:"Coruja rider",skin:"coruja-rider",key:"ambush-"+id,yaw:0}));
          }
        }
        for(const r of riders)r.update(c,dt,true,true,()=>false);
      }else if(riders.length)clearGuards(riders);
      if(active&&c.player.mode==="drive"&&step!==lastStage){
        lastStage=step;
        if(step===2)c.say("Nando","The whole bairro knows that radio. Last time it broke, people followed the score by listening to the neighbours shout.");
        if(step===5&&!f.tunnelCall){f.tunnelCall=true;c.offerCall?.("tunnel","Seu Aurélio","The tunnel","Léo! At the tunnel! They're on both sides of the car—");}
        if(step===7)c.say("Nando","Hey, did he really pick thirteen? Every raffle, same number. That's not luck. That's a subscription.");
        if(step===9)c.say(leader,"Park at the end, rapaz. From here we walk. That dog knows you by the sound of your shoes.");
      }
    },
    blocks(x,z,r){for(const v of venues.values())if(v.group.visible&&v.blocks(x,z,r))return true;return false;},
    heightAt(x,z){for(const set of venues.values()){if(!set.group.visible)continue;const h=set.heightAt(x,z);if(h!==undefined)return h;}},
    dispose(){shops.dispose();scenes.dispose();clearGuards(riders);for(const ally of allies.splice(0))ally.dispose();aurelio?.dispose();aurelio=undefined;leaderHere=undefined;
      for(const set of venues.values()){set.group.removeFromParent();set.dispose();}venues.clear();
    },
  };
}
