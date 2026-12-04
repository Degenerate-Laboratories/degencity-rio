import {logDecision} from "./save";
import {eastApproach} from "../world/coruja-site";
import {tableArrival} from "./coruja-set";
import { CastPerson } from "../client/cast-person";
import { VenueKit } from "../world/venue-kit";
import { compoundObjective, dinner } from "./compound";
import { makeGuard,clearGuards } from "./coruja-crew";
import type { CampaignContext, MissionAction, MissionRoute, Place } from "./types";

export const aurelioBar={x:-1172.9,z:5190.79,name:"Bar do Aurélio · Ladeira dos Tabajaras"};
export const barKerb={x:-1174.8,z:5186.25,name:"Ladeira dos Tabajaras · loading bay"};
export const courier={x:-828.59,z:5722.25,name:"Rua Tenreiro Aranha · snack cart"};
export const radio={x:-1207.71,z:5341.02,name:"Ladeira dos Tabajaras · radio repair"};
export const printer={x:-1334.37,z:4961.26,name:"Ladeira dos Tabajaras · print shop"};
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
  const k=new VenueKit();
  const wood=0x84593f;
  const van=(x:number,z:number,paint:number)=>{
    k.wall(paint,x,.78,z,1.92,.98,4.4,"paint");k.part("rounded","glass",0x475657,x,1.54,z-.13,1.72,1,2.65);
    for(const sx of [-.97,.97])for(const sz of [-1.45,1.45])k.part("column","paint",0x262a2a,x+sx,.38,z+sz,.67,.19,.67,0,0,Math.PI/2);
    for(const sx of [-.7,.7])k.box(0xfcddb2,x+sx,.87,z-2.23,.34,.22,.025);
  };
  if(kind==="bar"){
    k.wall(0xb5a47e,0,1.52,-3.4,6.1,3.04,.19);
    k.wall(wood,-2.8,1.45,-1.22,.22,2.9,4.2);
    k.box(0xb44d37,0,2.95,-1.25,6.2,.18,4.55);
    k.wall(0x52665c,.2,.57,-1.8,4.63,1.14,.76);
    k.box(0xcfa26c,.2,1.17,-1.8,4.8,.10,.9);
    for(let i=0;i<7;i++)k.part("column","glass",i%2?0x536b46:0x976f36,1.1+.19*(i%4),1.38,-1.90+.22*(i>>2),.13,.32,.13);
    k.label("BAR DO AURÉLIO",0,2.44,-3.29,3.85,.62,"#21534b");
    k.label("FIADO SÓ AMANHÃ",1.6,1.71,-3.29,1.30,.4,"#9a5742");
    for(const x of [-1.85,1.86]){k.part("column","metal",0x69675b,x,.32,.02,.15,.64,.15);k.part("column","paint",0xbf733a,x,.66,.02,.46,.08,.46);}
  }else if(kind==="suv"||kind==="vans"){
    van(1.6,.8,0x405853);if(kind==="vans")van(-3.4,3,0x826c50);
    else for(const [x,z] of [[-2.3,5.2],[1.6,-5.5]]){
      for(const off of [-.63,.63])k.part("column","paint",0x272929,x,.32,z+off,.6,.14,.6,0,0,Math.PI/2);
      k.part("rounded","paint",0x84574b,x,.63,z,.46,.57,1.09);k.box(0x34302c,x,.91,z+.2,.37,.09,.7);
    }
  }else{
    const color=kind==="cart"?0xc45737:kind==="radio"?0x64806b:0x626d99;
    k.wall(color,0,.6,-1,1.95,1.2,.92);k.box(0xc8bba0,0,1.24,-1,2.05,.1,1.04);
    k.box(color,0,2.35,-1,2.8,.14,1.7);for(const x of [-.86,.86])k.box(wood,x,1.76,-1.33,.065,1.12,.065);
    k.label(kind==="cart"?"PASTEL DA LUZ":kind==="radio"?"RÁDIO SABIÁ":"GRÁFICA DO ALTO",0,1.92,-1.39,1.85,.42);
    k.box(kind==="radio"?0x25392f:0xe9cf98,0,1.43,-1,.62,.26,.44);
  }
  const set=k.finish({x:place.x,y:ground,z:place.z,yaw:0});set.group.name=place.name;return set;
}
export function createRivalRoute():MissionRoute {
  const venues=new Map<Place,ReturnType<typeof propKit>>(),riders:ReturnType<typeof makeGuard>[]=[];
  let aurelio:CastPerson|undefined,leaderHere:Place|undefined,leaderSeat=false;
  let lastStage=-1;
  const allies:CastPerson[]=[];
  const crewSkins=["city-boteco","city-motoboy","local-flanelinha","city-student","local-mate-vendor","local-umbrella-seller"];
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
      case 0:return at(step,aurelioBar,"Ask Aurélio about Tomé",ctx=>{
        ctx.arm?.();
        next(ctx,1,leader,"You can buy my lunch. You can't buy my people. First, take this envelope to Luz. She feeds everybody after the last bus.");
      });
      case 1:return at(step,courier,"Give Luz the envelope",ctx=>next(ctx,2,"Luz","Recebido, meu filho. That covers a hundred lunches. Aurélio owes you fifteen hundred. My radio’s with Sabiá upstairs.",1500));
      case 2:return at(step,radio,"Collect Sabiá’s repaired radio",ctx=>next(ctx,3,"Sabiá","Put it in the boot or strap it to your bike. If the game goes to penalties, everybody wants to hear."));
      case 3:return at(step,barKerb,"Bring the radio back on wheels",ctx=>{
        if(ctx.player.mode!=="drive"){ctx.say(leader,"Bring your ride up to the bar. That battery weighs more than my nephew.");return;}
        next(ctx,4,leader,"Two thousand for the ride. Last thing. The printer has my raffle tickets. Mine is number thirteen. Always is.",2000);
      },8);
      case 4:return at(step,printer,"Collect Aurélio’s raffle tickets",ctx=>next(ctx,5,"Dona Bete","Your other fifteen hundred is under the tickets. Wait. That's Aurélio calling. Why can I hear his horn?",1500));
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
      case 7:return at(step,aurelioBar,"Read the blue ledger",ctx=>{
        ctx.clue("C8","Aurélio’s ledger lists F. on the fifth every month. His Sunday entries put Ferraz on Tomé’s yacht.");
        next(ctx,8,leader,"Ferraz on the fifth. Maré Branca on Sundays. You find me a door, I give you five good people. The vans leave Oswaldo Seabra at eight tomorrow night.");
      });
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
      const dx=place===dinner?-1.3:place===tunnel?1.1:-.45,dz=place===aurelioBar?-2.68:place===dinner?-.6:-.72;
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
      if(step<=1)extra.push(at(step,{...aurelioBar,x:aurelioBar.x+1.6},"Ask why the bar feeds the night shift",ctx=>ctx.say(leader,"I opened after the last bus once. Forty people came in hungry. I've been late closing ever since."),3));
      if(step===8&&c.state.clues.includes("C5")&&!c.state.flags.kilosSpent){
        extra.push(at(step,aurelioBar,c.state.flags.rivalKilosAsked?"Confirm · spend the two kilos for a sixth ally":"Ask about trading Dani’s two kilos",ctx=>{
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
      addSet(c,aurelioBar,"bar",true);addSet(c,courier,"cart",active&&step===1);
      addSet(c,radio,"radio",active&&step===2);addSet(c,printer,"print",active&&step===4);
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
      const destination=step===5||step===6?tunnel:step===8?vans:step>=9?dinner:aurelioBar;
      if(f.rivalClosed||c.state.ending){aurelio?.dispose();aurelio=undefined;leaderHere=undefined;}else stageLeader(c,destination,step>=9);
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
    dispose(){clearGuards(riders);for(const ally of allies.splice(0))ally.dispose();aurelio?.dispose();aurelio=undefined;leaderHere=undefined;
      for(const set of venues.values()){set.group.removeFromParent();set.dispose();}venues.clear();
    },
  };
}
