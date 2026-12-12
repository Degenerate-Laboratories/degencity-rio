import {rivalEpilogue} from "./rival-epilogue";
import {standoffDirector} from "./standoff";
import {PointLight} from "three/webgpu";
import {logDecision} from "./save";
import {eastApproach} from "../world/coruja-site";
import {tableArrival} from "./coruja-set";
import { CastPerson } from "../client/cast-person";
import { VenueKit } from "../world/venue-kit";
import { compoundObjective, photoAction, dinner } from "./compound";
import { makeGuard,clearGuards,rivalLeft } from "./coruja-crew";
import type { CampaignContext, MissionAction, MissionRoute, Place, Point3 } from "./types";

import {crewAtVans,aurelioBar,barMark,barCounter,barYaw,ledgerDesk} from "./rival-places";
import {buildBoteco} from "./rival-boteco";
import {exhibit} from "./evidence-art";
import {rivalScenes} from "./rival-scenes";
import {beteSite,copaErrandNote,kitchen,lidoKerb,lunchQueue,printer,radio,vanMusterNote,vans,workplaceMark} from "../world/copa-workplaces";
import {seatLift,boreYaw,besideLining,tunnelMark,driverDoor,driverSeat,riderPosts,stalledSUV,tunnel} from "./rival-ambush";
import {climbTuning,rivalClimb,rivalMap,resetRivalClimb,saveRivalRecovery} from "./rival-climb";
import {ammoPrice,stock} from "../content/city-armory";

export {aurelioBar,tunnel};
// Campaign starts Day 1 at 06:12. The raid is a night job: starting it earlier moves the clock on to 20:00 Day 2.
export const rivalMusterMinutes=24*60+20*60-(6*60+12);
export const rivalArrival=eastApproach;
const vansFrame={...vans,yaw:beteSite.yaw};
const armoryLine="Valmir’s at the open van. I put twenty-five thousand on the bar’s tab. Get what you need. We roll when you say.";
const gap=(a:{x:number;z:number},b:Place)=>Math.hypot(a.x-b.x,a.z-b.z);
const n=(ctx:CampaignContext)=>ctx.state.steps.rival??0;
const leader="Seu Aurélio";
export function prepareRivalVans(c:CampaignContext){
  const s=c.state;
  if((s.steps.rival??0)<8){
    c.cancelCall?.("tunnel");
    s.steps.rival=8;
    c.say("Nando","I spoke to Aurélio. His vans will be waiting at Bete’s loading bay.");
  }
  s.track="rival";
  s.flags.travelRival=true;
  (s.notes??={})["Van muster"]=vanMusterNote;
}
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
function propKit(c:CampaignContext,place:Place,kind:"bar"|"suv"|"vans"){
  const ground=c.ground(place.x,place.z);
  if(kind==="bar")return buildBoteco(ground);
  if(kind==="suv")return stalledSUV(ground);
  const k=new VenueKit();
  const art=exhibit();
  // One van backed into the dispatch bay, one parallel to the kerb. All dimensions are in Bete’s frame.
  for(const [dx,dz,yaw,paint] of [[3.05,-1,0,0x49655d],[-4.7,7.75,-Math.PI/2,0x876b54]]){
    const at=workplaceMark(vansFrame,dx,dz,"Van"),van=art.vehicle("van",paint);
    van.position.set(dx,c.ground(at.x,at.z)-ground,dz);van.rotation.y=yaw;
    k.block(dx,dz,yaw?4.8:1.88,yaw?1.88:4.8);
  }
  // A battery work light on its stand marks the crew’s night muster.
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3;
    k.beam(0x645745,[-1.7,.55,-1],[-1.7+.42*Math.cos(a),.02,-1+.42*Math.sin(a)],.027);
  }
  k.beam(0x877d6b,[-1.7,.12,-1],[-1.7,2.42,-1],.032);
  k.box(0xa97832,-1.7,2.4,-1,.48,.34,.15);
  k.box(0xffe6b5,-1.7,2.4,-1.084,.39,.25,.015,"light");
  const lamp=new PointLight(0xffe3bd,68,15,2);lamp.position.set(-1.7,2.36,-1.16);k.group.add(lamp);
  const set=k.finish({...place,y:ground,yaw:beteSite.yaw});set.group.add(art.root);
  return {...set,dispose(){art.dispose();set.dispose();}};
}
export function createRivalRoute() {
  const venues=new Map<Place,ReturnType<typeof propKit>>(),riders:ReturnType<typeof makeGuard>[]=[];
  let aurelio:CastPerson|undefined,leaderHere:Place|undefined,leaderSeat=false;
  const scenes=rivalScenes();
  let lastStage=-1;
  const allies:CastPerson[]=[],yardCrew:CastPerson[]=[];
  // Aurélio's people in the yard of the Tabajaras bar, until they leave for the vans: plan metres and the skin.
  const yardPosts:[number,number,string][]=[[5.4,13.4,"crew-flanelinha"],[-2.7,7.6,"crew-boteco"],[8.6,4.2,"crew-motoboy"]],gate=barMark(1,16,"Gate");
  const barMarkForLedger=barMark(4.69,-5.03,"Back office");
  const leadLook="aurelio";
  const bedroom=standoffDirector();
  let climb:ReturnType<typeof rivalClimb>|undefined;
  const getClimb=(c:CampaignContext)=>climb??=rivalClimb(c);
  // The tab pays before cash, so a purchase may not move the HUD cash: the menu's first line says what happened.
  function shop(c:CampaignContext,result=""){
    const gun=c.armory;if(!gun)return;
    const tab=c.state.steps.rivalVanTab??climbTuning.tab,money=(n:number)=>"R$ "+n.toLocaleString("pt-BR");
    c.choose("Valmir’s van",[
      ...stock.flatMap(({id,name,price})=>{
        const owned=gun.owns(id);
        if(owned&&id==="knife")return [];
        const cost=owned?ammoPrice(price):price;
        return [{label:`${name}${owned?" · owned · buy 2 magazines":""} · ${money(cost)}`,pick(){
          const fromTab=Math.min(cost,c.state.steps.rivalVanTab??climbTuning.tab);
          if(cost>fromTab&&!c.spend(cost-fromTab)){shop(c,`Short ${money(cost-fromTab-c.cash())} for the ${name}.`);return;}
          c.state.steps.rivalVanTab=(c.state.steps.rivalVanTab??climbTuning.tab)-fromTab;
          if(owned)gun.buyAmmo(id,2);else gun.grant(id);
          c.save();shop(c,`${owned?"Bought 2 magazines for the":"Bought the"} ${name}.`);
        }}];
      }),
      {label:"Start the raid",pick:()=>board.use(c)},
      {label:"Leave the van",pick(){}},
    ],`${result?result+" ":""}Bar tab ${money(tab)} left · ${money(c.cash())} cash`);
  }
  const ready=(c:CampaignContext)=>!!(c.state.flags.ridgeEast&&c.state.flags.farofaFree&&rivalLeft(c.state)===0);
  const parkedVanStops=[-1.5,0,1.5].map(dx=>workplaceMark(vansFrame,-4.7+dx,7.75,"Parked crew van"));
  const trafficStops=[...riderPosts.map(p=>tunnelMark(p.coverX,p.barrierZ,"Divider")),
    tunnelMark(1.68,-.8,"SUV bonnet"),tunnelMark(1.68,1.35,"SUV cabin"),tunnelMark(1.68,3.5,"SUV tail")];
  // The vans wait for Léo until the deadline. From here to the ending the deadline clock is stopped (play.ts).
  const board=at(8,vans,"Start the raid",ctx=>{
    logDecision(ctx.state,"rival:vans",ctx.state.flags.rivalSix?"Six allies":"Five allies");
    const s=ctx.state,foot=rivalMap().marks[0];
    s.minutes=Math.max(s.minutes,rivalMusterMinutes);resetRivalClimb(s);
    delete s.flags.corujasPinned;delete s.steps.trackedClue;
    if(!ctx.armory?.kit().length)ctx.arm?.();
    for(const ally of allies.splice(0))ally.dispose();
    aurelio?.dispose();aurelio=undefined;leaderHere=undefined;
    const bay=venues.get(vans);if(bay)bay.group.visible=false;
    ctx.clearHeat?.();ctx.travel(foot,foot.yaw);
    ctx.say(leader,"Up the road, then around the wall to the east wicket. Watch the houses. People live here.","AURÉLIO");
    saveRivalRecovery(s,ctx.armory?.kit()??[],ctx.cash(),foot,true);
  },2.8);
  const armUp=at(8,vans,"Arm up at Valmir’s van and start the raid",c=>{
    if(c.player.mode==="foot")shop(c);else c.notice("Get out to talk to Valmir.");
  },2.8);
  function objective(c:CampaignContext):MissionAction|undefined {
    if(c.state.track!=="rival"||c.state.flags.rivalClosed||c.state.ending)return;
    const step=n(c);
    switch(step){
      case 0:return at(step,barCounter,"Ask Aurélio about Tomé",c=>{
        c.arm?.();(c.state.notes??={})["Aurélio’s Copa errands"]=copaErrandNote;scenes.meeting(c);c.state.steps.rival=1;
      },1.2);
      case 1:
        if(!c.state.flags.luzEnvelope)return at(step,kitchen,"Give Luz the envelope at the Farol kitchen pass",c=>{
          c.state.flags.luzEnvelope=true;
          c.say("Luz","Beans for a week. Here, take these tins across Atlântica to Quiosque da Volta. The riders get six minutes for lunch.");
        },2);
        return at(step,lunchQueue,"Give the couriers their tins at Quiosque da Volta",c=>{
          c.say("Courier","That’s everybody fed. Luz tucked your pay in the flap. Sabiá on Nossa Senhora has the match radio ready.");
          c.state.steps.rival=2;c.earn(1500);
        },1.35);
      case 2:return at(step,radio,"Test the match radio at Rádios Sabiá",c=>{
        c.choose("Test Sabiá’s dial",[
          {label:"Tune to 92",pick(){
            c.say("Sabiá","Hear that whistle? Luz serves twice as fast at half time. Take it back on wheels or I’ll be soldering it again.");
            c.state.steps.rival=3;c.save();
          }},
          {label:"Tune to 108",pick(){c.say("Sabiá","Weather report. The football frequency is pinned above my bench. Try again.");}},
        ],"Luz wants the match. The dial slips unless someone holds it on the station.");
      },2.3);
      case 3:return at(step,lidoKerb,"Ride the radio back to Farol do Lido",ctx=>{
        if(ctx.player.mode!=="drive"){ctx.say("Gil do Farol","Bring your ride up to the Farol. That battery weighs more than my nephew.");return;}
        next(ctx,4,"Gil do Farol","Luz left two thousand for the ride. Bete on Aires Saldanha has the proofs for our raffle. Aurélio always takes thirteen.",2000);
      },8);
      case 4:return at(step,printer,"Check the raffle proof at Gráfica da Bete",c=>{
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
        return at(step,down?driverDoor:tunnel,down?"Help Aurélio out of the SUV":"Protect Aurélio from the two riders",ctx=>{
          if(!down){ctx.say(leader,"The two Corujas are still here! I can't get the door open.");return;}
          if(ctx.player.mode!=="foot"){ctx.say("Léo","I need to get out and reach his door.");return;}
          logDecision(ctx.state,"rival:rescue","Rescued Aurélio");
          scenes.rescue(ctx,()=>{const door=venues.get(tunnel)?.group.getObjectByName("driver door");if(door)door.rotation.y=-1.05;});
          ctx.state.steps.rival=7;
        },down?1.8:14);
      }
      case 7:return at(step,ledgerDesk,"Read the blue ledger",c=>{
        c.clue("C8","Aurélio’s ledger lists F. on the fifth every month. His Sunday entries put Ferraz on Tomé’s yacht.");
        (c.state.notes??={})["Van muster"]=vanMusterNote;scenes.ledger(c);c.state.steps.rival=8;
        c.say(leader,armoryLine);
      },1.2);
      case 8:return armUp;
      case 9:
        if(c.state.flags.rivalClimbing)return getClimb(c).objective();
        if(!ready(c))return compoundObjective(c);
        return c.state.flags.poolPhotoTaken?bedroom.action:photoAction;
      case 10:return bedroom.action;
    }
  }
  function addSet(c:CampaignContext,place:Place,kind:Parameters<typeof propKit>[2],show:boolean){
    let set=venues.get(place);
    if(!set&&show&&gap(c.player,place)<170){
      set=propKit(c,place,kind);c.scene.add(set.group);venues.set(place,set);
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
      let x=place.x,z=place.z;
      if(place===tunnel){x=driverSeat.x;z=driverSeat.z;}
      else if(place===aurelioBar)({x,z}=barMark(-1,-4.57,"Aurélio"));
      else if(place===vans){({x,z}=workplaceMark(vansFrame,.53,-1.65,"Aurélio"));}
      else if(place===dinner){x-=1.3;z-=.6;}
      aurelio.root.position.set(x,c.ground(x,z)+(place===tunnel?seatLift:0),z);
      aurelio.root.rotation.y=place===tunnel?Math.PI+boreYaw:place===dinner?1.4:0;
      aurelio.table=place===barMarkForLedger;
      if(aurelio.table){aurelio.root.rotation.y=barYaw;aurelio.chair={clip:"patio"};}
      aurelio.pose=place===tunnel||aurelio.table?"seat":seat?"sit":"idle";leaderHere=place;leaderSeat=seat;
    }
    if(aurelio&&!aurelio.table&&!seat&&place!==tunnel)aurelio.root.rotation.y=Math.atan2(c.player.x-aurelio.root.position.x,c.player.z-aurelio.root.position.z);
  }
  return {
    objective,
    film(c){return rivalEpilogue(c,()=>addSet(c,aurelioBar,"bar",true),aurelioBar);},
    actions(c){
      if(c.state.track!=="rival"||c.state.flags.rivalClosed||c.state.ending)return [];
      const step=n(c),extra:MissionAction[]=[];
      if(step===8)extra.push(armUp);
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
      const step=c.state.track==="gang"?0:n(c),f=c.state.flags;
      const active=c.state.track==="rival"&&!f.rivalClosed&&!c.state.ending;
      if(active&&f.rivalClimbing){
        getClimb(c).update(dt);
        if(f.rivalClimbing)return;
      }
      if(climb){climb.dispose();climb=undefined;}
      if(active&&(step===10||step===9&&ready(c)&&c.state.flags.poolPhotoTaken))bedroom.approach(c);
      if(active && step>=11){c.finish("rival-kill");return;}
      if(active && (f.gondolaChase||f.gondolaDone)){
        f.gondolaChase=false;f.gondolaDone=false;
        const yaw=Math.atan2(-1.3,.6);c.travel(tableArrival,yaw);
        c.state.lastPlace={...tableArrival,yaw};c.save();
      }
      if(active&&step===6&&!f.lastRiderWarning&&c.state.minutes>(c.state.steps.rescueUntil??Infinity)-30){
        f.lastRiderWarning=true;c.say(leader,"There's one more coming. Léo! Get this door open!");c.save();
      }
      if(!f.rivalClosed&&step===6&&c.state.minutes>(c.state.steps.rescueUntil??Infinity)){
        closeRoute(c,"I heard from the bar. Aurélio didn't make it out.");
      }
      addSet(c,aurelioBar,"bar",true);
      addSet(c,tunnel,"suv",!f.rivalClosed&&(step===5||step===6||scenes.rescuing));addSet(c,vans,"vans",!f.rivalClosed&&!f.rivalConvoy&&(step===8||step===9));
      const crewSkins=crewAtVans(c.state);
      const crewHere=crewSkins.length>0&&gap(c.player,vans)<70;
      if(!crewHere||allies.length!==crewSkins.length){for(const ally of allies.splice(0))ally.dispose();}
      if(crewHere&&!allies.length){
        for(let i=0;i<crewSkins.length;i++){
          const ally=new CastPerson(crewSkins[i],"rival ally",c.scene,32+i);
          const {x,z}=crewSkins[i]==="crew-motoboy"?workplaceMark(vansFrame,1.7,2.3,"Valmir"):
            workplaceMark(vansFrame,.48+(i%3)*1.27,2.18+Math.floor(i/3)*1.36,"Crew");
          ally.root.position.set(x,c.ground(x,z),z);ally.root.rotation.y=Math.PI/2+i*.19;allies.push(ally);
        }
      }
      const yardHere=!c.state.ending&&!f.rivalClosed&&!(c.state.track==="rival"&&step>=8)&&gap(c.player,aurelioBar)<70;
      if(!yardHere)for(const p of yardCrew.splice(0))p.dispose();
      else if(!yardCrew.length)yardPosts.forEach(([px,pz,skin],i)=>{
        const p=new CastPerson(skin,"rival ally",c.scene,40+i),{x,z}=barMark(px,pz,"Crew");
        p.root.position.set(x,c.ground(x,z),z);p.root.rotation.y=Math.atan2(gate.x-x,gate.z-z)+(i?.9:0);yardCrew.push(p);
      });
      const destination=step===5||step===6||scenes.rescuing?tunnel:step===8&&gap(c.player,vans)<70?vans:step>=9?dinner:step===7?barMarkForLedger:aurelioBar;
      if(scenes.playing||f.rivalClosed||c.state.ending){aurelio?.dispose();aurelio=undefined;leaderHere=undefined;}else stageLeader(c,destination,step>=9);
      if(active&&!f.rivalClosed&&step===6&&gap(c.player,tunnel)<100){
        if(!riders.length){
          for(const p of riderPosts){
            if(c.state.steps[p.key]===0)continue;
            const {x,z}=tunnelMark(p.x,p.z,"Rider");
            riders.push(makeGuard(c,{x,z,name:"Coruja rider",skin:"coruja-rider",key:p.key,yaw:0,hunt:true,
              cover:tunnelMark(p.coverX,p.z,"Barrier")}));
          }
        }
        const set=venues.get(tunnel)!;
        for(const r of riders)r.update(c,dt,true,true,(x,z,radius)=>set.blocks(x,z,radius)||besideLining(x,z,radius));
      }else if(riders.length)clearGuards(riders);
      if(active&&c.player.mode==="drive"&&step!==lastStage){
        lastStage=step;
        if(step===2)c.say("Nando","The whole bairro knows that radio. Last time it broke, people followed the score by listening to the neighbours shout.");
        if(step===5&&!f.tunnelCall){f.tunnelCall=true;c.offerCall?.("tunnel","Seu Aurélio","The tunnel","Léo! At the tunnel! They're on both sides of the car—");}
        if(step===7)c.say("Nando","Hey, did he really pick thirteen? Every raffle, same number. That's not luck. That's a subscription.");
      }
    },
    roadUsers(out){
      const bay=venues.get(vans);
      if(bay?.group.visible)for(const at of parkedVanStops)out.push({x:at.x,y:bay.group.position.y,z:at.z});
      const set=venues.get(tunnel);
      if(!set?.group.visible)return;
      for(const s of trafficStops)out.push({x:s.x,y:set.group.position.y,z:s.z});
      for(const r of riders)if(r.p.health>0)out.push(r.p.root.position);
    },
    assist(c:CampaignContext){
      if(c.state.flags.rivalClimbing)return getClimb(c).assist();
      if(n(c)===8&&gap(c.player,vans)<=(board.radius??4)){board.use(c);return true;}
      return false;
    },
    fired(c:CampaignContext){if(c.state.flags.rivalClimbing)climb?.fired();},
    round(at:Point3){climb?.round(at);},
    blast(c:CampaignContext,at:Point3){if(!climb||!c.state.flags.rivalClimbing)return false;climb.playerBlast(at);return true;},
    castHit(person:CastPerson){climb?.castHit(person);},
    inspectClimb:()=>climb,
    blocks(x,z,r,y){for(const v of venues.values())if(v.group.visible&&v.blocks(x,z,r))return true;return climb?.blocks(x,z,r,y)??false;},
    heightAt(x,z){for(const set of venues.values()){if(!set.group.visible)continue;const h=set.heightAt(x,z);if(h!==undefined)return h;}},
    dispose(){climb?.dispose();climb=undefined;bedroom.dispose();scenes.dispose();clearGuards(riders);for(const ally of [...allies.splice(0),...yardCrew.splice(0)])ally.dispose();aurelio?.dispose();aurelio=undefined;leaderHere=undefined;
      for(const set of venues.values()){set.group.removeFromParent();set.dispose();}venues.clear();
    },
  } satisfies MissionRoute & {
    assist(c:CampaignContext):boolean;round(at:Point3):void;blast(c:CampaignContext,at:Point3):boolean;
    castHit(person:CastPerson):void;inspectClimb():typeof climb;
  };
}
