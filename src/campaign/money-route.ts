// Duda pays for finished runs. Local progress belongs to the soft account, including a parcel already on the bike.
import {casaProps} from "../client/casa";
import {earnGoodBoy} from "../client/good-boy";
import {dudaStand,evidenceNotes,jeweller,place} from "./clues";
import {compoundGate} from "./coruja-set";
import {exhibit,exhibitStreet} from "./evidence-art";
import {fetchCorner,fetchEnding} from "./fetch";
import type {CampaignContext,MissionAction,MissionRoute,Place} from "./types";

const price=100_000, payout=25_000;
const collector=place("Lido · the collector",274.3,5360.8);
const vanStop=place("Av. Atlântica · armoured pickup",-848.7,6609.5);
const till=place("Farol do Lido · cashier",dudaStand.x-2.6,dudaStand.z+.9);
const drops=[
  [place("Rua Fernando Mendes · blue parcel crate",-92.2,5848),"Blue crate. The porter finishes his coffee before he signs, even when the building is on fire."],
  [place("Figueiredo · upholstery shop",-738.7,6046.9),"Upholstery on Figueiredo. Ask for Celina. Her twins take turns pretending they’re the boss."],
  [place("Rua Duvivier · stage door",114.2,5572.4),"Duvivier. The percussionist counts everything in fours. Make him count all four corners of the receipt."],
  [place("Rua Bolívar · costume repair",-920.4,6738.9),"Costume repair on Bolívar. One by one, Léo. Those little bells cost more than your motorbike."],
  [place("Hilário de Gouveia · ticket window",-431.6,5978.9),"Ticket window on Hilário. If the samba starts, the window closes. You know how it is."],
  [place("Belfort Roxo · sign painter",274.3,5360.8),"Belfort Roxo. The sign painter will have blue hands. The one with green hands is his brother."],
] as const;
const pickupCorners=[dudaStand,...drops.map(([at])=>at),collector,jeweller];
function nearestPickup(c:CampaignContext){
  let best=0;
  for(let i=1;i<pickupCorners.length;i++){
    const dist=(p:Place)=>Math.hypot(c.player.x-p.x,c.player.z-p.z);
    if(dist(pickupCorners[i])<dist(pickupCorners[best]))best=i;
  }
  return best;
}
const pickup=(c:CampaignContext)=>pickupCorners[step(c,"escortCorner")]??dudaStand;
const has=(ctx:CampaignContext,id:string)=>ctx.state.clues.includes(id);
const step=(ctx:CampaignContext,key:string)=>Math.max(0,Math.trunc(ctx.state.steps[key]??0));
const onTrack=(ctx:CampaignContext)=>ctx.state.opening==="routes"&&ctx.state.track==="money"&&!ctx.state.ending;
const available=(ctx:CampaignContext)=>ctx.state.opening==="routes"&&!ctx.state.ending&&!ctx.state.flags.ridgeCommitted&&!ctx.state.flags.ransomPaid&&!ctx.state.flags.policeDetained&&!ctx.state.flags.policeCinematic&&!ctx.state.flags.courierRide;
const money=(n:number)=>"R$ "+n.toLocaleString("en-US");
const hasParcels=(ctx:CampaignContext)=>has(ctx,"C5")&&!ctx.state.flags.kilosSpent;
const costs=(ctx:CampaignContext)=>price-(ctx.state.flags.offerPackages&&hasParcels(ctx)?50_000:0);
const canCall=(ctx:CampaignContext)=>ctx.cash()>=price||hasParcels(ctx)&&ctx.cash()>=50_000;
function stopped(ctx:CampaignContext){
  if(ctx.player.mode==="drive"&&Math.abs(ctx.player.speedKmh)>5){
    ctx.say("Duda","Pull over. Nobody signs a receipt at forty an hour.");return false;
  }return true;
}
function choicesClear(ctx:CampaignContext){ctx.state.flags.payConfirmed=false;ctx.state.flags.offerPackages=false;}
function parcel(ctx:CampaignContext){
  return drops[step(ctx,"runsDone")%drops.length];
}
function setJob(ctx:CampaignContext,id:number,text:string){
  ctx.state.steps.moneyJob=id;ctx.state.flags.runChatter=false;ctx.say("Duda",text);ctx.save();
}
function claim(ctx:CampaignContext,key:string,amount:number,line:string){
  if(ctx.state.flags[key])return;
  ctx.state.flags[key]=true;ctx.state.steps.moneyJob=0;ctx.earn(amount);ctx.say("Léo",line);ctx.save();
}
function book(ctx:CampaignContext,packages:boolean){
  if(!available(ctx)||ctx.state.flags.paymentMeeting)return;
  if(ctx.cash()<(packages?50_000:price)||packages&&!hasParcels(ctx))return;
  choicesClear(ctx);delete ctx.state.steps.trackedClue;ctx.state.flags.offerPackages=packages;ctx.state.flags.paymentMeeting=true;ctx.state.track="money";
  ctx.state.steps.escortCorner=nearestPickup(ctx);ctx.state.flags.escortArrived=false;ctx.state.flags.meetEscort=false;
  const arrange=()=>ctx.say("Tomé","Top of Estrada Mirante. Ring the gate bell. I count. My driver can take you, or you bring yourself.");
  if(ctx.makeCall)ctx.makeCall("Tomé",arrange);else arrange();
  ctx.say("Nando","His driver’s waiting at "+pickup(ctx).name+". Pick the lift in your phone if you want it.");
  (ctx.state.notes??={})["Tomé · payment"]="Bring "+money(costs(ctx))+(packages?" and both packages":"")+" to the gate. Ride yourself or meet his driver at "+pickup(ctx).name+".";
  ctx.save();
}
export function moneyPhoneActions(ctx:CampaignContext):{label:string;use(ctx:CampaignContext):void}[]{
  if(!available(ctx))return [];
  const f=ctx.state.flags,actions:{label:string;use(ctx:CampaignContext):void}[]=[];
  if(!f.paymentMeeting && canCall(ctx)){
    if(ctx.cash()>=price)actions.push({label:"Call Tomé · R$ 100,000 in cash",use:c=>book(c,false)});
    if(hasParcels(ctx))actions.push({label:"Call Tomé · R$ 50,000 + both packages",use:c=>book(c,true)});
  }
  if(f.paymentMeeting){
    if(!f.escortArrived&&!f.escortRiding){
      actions.push({label:f.meetEscort?"Ride my own way · pin Alto da Coruja":"Meet Tomé’s driver · "+pickup(ctx).name,use:c=>{
        c.state.flags.meetEscort=!c.state.flags.meetEscort;
        c.say("Léo",c.state.flags.meetEscort?"I’m meeting the driver. The money stays with me until the gate.":"I’m taking my own way to the ridge.");c.save();
      }});
    }
    if(f.escortRiding)return [];
    actions.push({label:"Cancel the gate meeting · keep my money",use:c=>{if(c.state.flags.ransomPaid)return;c.state.flags.paymentMeeting=false;choicesClear(c);c.say("Léo","Leave the envelope here. I’m keeping my options open.");c.save();}});return actions;}
  if(!onTrack(ctx))return actions;
  // An accepted parcel stays on the bike across calls and changes of lead.
  if(step(ctx,"moneyJob")!==1){
    actions.push({label:"Duda · parcel runs · R$ 25,000 each",use:c=>setJob(c,0,"Back door of the Farol. I have a box and an address for you.")});
    if(!f.collectorPaid)actions.push({label:"Duda · the collector · R$ 20,000",use:c=>setJob(c,c.state.flags.collectorEnvelope?3:2,"Belfort Roxo. My old door man has a pay envelope. Tell him the short count was mine.")});
    if(!f.vanPaid)actions.push({label:"Duda · armoured pickup · R$ 25,000",use:c=>setJob(c,4,"The armoured pickup stops on Atlântica at ten and at three. The payout is under police watch.")});
    if(!f.goldSold&&!f.goldGiven)actions.push({label:"Moacir · appraise the gold",use:c=>setJob(c,5,"Joalheria Atlântica. Carry the small piece you kept. Leave the necklace out of it.")});
  }
  if(has(ctx,"C6"))actions.push({label:"Nando · read the ledger’s dispatch column",use:c=>c.say("Nando","Six addresses, vinte e cinco mil each. Twenty for the collector. The pickup comes at ten and three. See? Even their secrets keep office hours.")});
  return actions;
}

function dispatch(ctx:CampaignContext):MissionAction{
  const loaded=step(ctx,"moneyJob")===1,[at,call]=parcel(ctx);
  if(!loaded)return {at:dudaStand,radius:4,label:"Collect Duda’s parcel · R$ 25,000",use:c=>{
    if(!stopped(c)||step(c,"moneyJob")===1)return;
    if(!has(c,"C10")){c.clue("C10",evidenceNotes.C10);c.offerCall?.("owl-stamp","Tomé","The owl stamp","Two owl eyes on the stamp. You’re working for me already. Don’t crush the corners.");}
    setJob(c,1,call);
  }};
  return {at,radius:4,label:"Deliver the stamped parcel · "+at.name,use:c=>{
    if(!stopped(c)||step(c,"moneyJob")!==1)return;
    c.state.steps.moneyJob=0;c.state.steps.runsDone=step(c,"runsDone")+1;c.earn(payout);
    c.say("Duda",c.cash()>=price?"That’s the hundred. Your money, your decision. Call Tomé from the phone when you’re ready.":"Signed and paid. Another box is waiting at the Farol, or phone me for a different job.");c.save();
  }};
}
function vanOpen(ctx:CampaignContext){
  const now=(372+ctx.state.minutes)%1440;return now>=600&&now<660||now>=900&&now<960;
}
function vanAction(ctx:CampaignContext):MissionAction{
  const open=vanOpen(ctx);
  return {at:vanStop,radius:4,holdSeconds:open?1.6:undefined,label:open?"Take the marked payroll pouch · R$ 25,000 · 3 stars":"Check the kerb schedule · 10:00 and 15:00",use:c=>{
    if(!open||!vanOpen(c)){
      c.say("Nando","Two stops a day. From ten until eleven, then three until four. Duda has paying runs while you wait.");return;
    }
    if(c.state.flags.vanPaid||c.player.mode!=="foot"){if(!c.state.flags.vanPaid)c.say("Léo","I need to get off the bike for this.");return;}
    claim(c,"vanPaid",25_000,"The whole avenue heard that alarm.");c.wanted?.(3);
  }};
}
function goldAction(ctx:CampaignContext):MissionAction{
 const amount=has(ctx,"C3")?10_000:4000;
 return {at:jeweller,radius:3.8,label:"Sell the gold piece · "+money(amount),use:c=>{
   if(c.state.flags.goldGiven||c.state.flags.goldSold)return;
   if(!c.state.flags.goldOffered){c.state.flags.goldOffered=true;c.say("Seu Moacir","One piece. You walk with the cash, I keep the piece. Ask to sell again if we have a deal.");c.save();return;}
   claim(c,"goldSold",has(c,"C3")?10_000:4_000,"One velvet box, a little lighter.");
 }};
}
function escortAction(ctx:CampaignContext):MissionAction{
  return {at:pickup(ctx),radius:5,label:"Ride to Alto da Coruja with Tomé’s driver",use:c=>{
    if(!available(c)||!c.state.flags.paymentMeeting||c.state.flags.escortRiding||c.state.flags.escortArrived)return;
    if(c.player.mode!=="foot"){c.say("Rider","Park that and get in. I’m paid for one fare.");return;}
    c.state.flags.escortRiding=true;c.say("Rider","No fare. Boss covered it. You can watch the sea till the hairpin, then it’s all trees.");c.save();
  }};
}
function gateAction(ctx:CampaignContext):MissionAction{
  const amount=costs(ctx),packs=!!ctx.state.flags.offerPackages,confirmed=ctx.state.flags.payConfirmed;
  const value=money(amount)+(packs?" + both packages":"");
  return {at:compoundGate,radius:5,label:(confirmed?"Confirm payment · ":"Ring the gate bell · ")+value,use:c=>{
    if(!available(c)||!c.state.flags.paymentMeeting)return;
    if(c.player.mode!=="foot"){c.say("Tomé","Leave your motor outside. Come to the bell.");return;}
    if(c.cash()<amount||packs&&!hasParcels(c)){
      c.state.flags.paymentMeeting=false;choicesClear(c);c.say("Tomé","Count it again. Ring me when you have the whole price.");c.save();return;
    }
    if(!c.state.flags.payConfirmed){c.state.flags.payConfirmed=true;c.say("Tomé",packs?"Both packages buy fifty. Fifty in cash. Once you hand them over, they’re gone. You agree?":"One hundred thousand. Once I count it, it stays with me. Say the word.");c.save();return;}
    if(!c.spend(amount))return;
    if(packs)c.state.flags.kilosSpent=true;
    c.state.flags.ransomPaid=true;c.state.flags.paymentMeeting=false;c.state.steps.fetchPhase=1;c.state.track="money";c.save();
  }};
}
function moneyObjective(ctx:CampaignContext):MissionAction|undefined{
  if(!onTrack(ctx))return;
  if(ctx.state.flags.ransomPaid){
    if(ctx.state.steps.fetchPhase!==2)return;
    return {at:fetchCorner,radius:2.9,label:"Go home with Farofa and throw his ball",use:c=>{
      if(c.player.mode!=="foot"){c.say("Léo","Come on, Farofa. Upstairs.");return;}
      if(c.state.steps.fetchPhase===2){
        earnGoodBoy();
        c.state.steps.fetchPhase=3;casaProps.tv(false);c.save();
      }
    }};
  }
  if(ctx.state.flags.ridgeCommitted)return;
  if(ctx.state.flags.paymentMeeting){
    if(ctx.state.flags.escortRiding)return;
    return ctx.state.flags.meetEscort&&!ctx.state.flags.escortArrived?escortAction(ctx):gateAction(ctx);
  }
  if(ctx.cash()>=price&&step(ctx,"moneyJob")===0)
    return {at:dudaStand,label:"Call Tomé from the Tab phone · R$ 100,000 ready",use:c=>book(c,false)};
  switch(step(ctx,"moneyJob")){
    case 2:return {at:collector,radius:3.7,label:"Talk to the collector on Belfort Roxo",use:c=>{
      if(!stopped(c)||c.state.flags.collectorPaid)return;
      c.state.flags.collectorEnvelope=true;c.state.steps.moneyJob=3;c.say("Collector","Twenty. Sealed. I played cavaquinho with her father. Every Sunday he tuned the thing a little sharp. Tell Duda I remember.");c.save();
    }};
    case 3:return {at:till,radius:3,label:"Bring the collector’s envelope to the Farol · R$ 20,000",use:c=>{
      if(!stopped(c)||!c.state.flags.collectorEnvelope)return;claim(c,"collectorPaid",20_000,"She remembers the tuning too.");
    }};
    case 4:if(!ctx.state.flags.vanPaid)return vanAction(ctx);break;
    case 5:if(!ctx.state.flags.goldSold&&!ctx.state.flags.goldGiven)return goldAction(ctx);break;
  }
  return dispatch(ctx);
}
function counter(){
 const e=exhibit();e.box(0x8c5a38,0,.51,0,1.38,1.02,.66);e.box(0x28544a,0,1.05,0,1.46,.07,.76);
 e.box(0xa97c51,.1,1.22,.04,.53,.28,.34);e.box(0xd7c191,.1,1.369,.04,.08,.01,.34);
 e.sign(0,.68,.338,1.17,.23,"EXPEDIÇÃO","#154c47","#f7e2b7");e.actor("city-office",0,-.72,0);return e;
}
function crate(){
 const e=exhibit();e.box(0x496175,0,.36,0,.76,.72,.62);
 for(const y of [.13,.38,.65]) e.box(0x314556,0,y,.32,.73,.039,.04);
 e.sign(0,.51,.315,.55,.16,"ENTREGAS","#dcd5a9","#234c4c");return e;
}
export function createMoneyRoute():MissionRoute{
 const ending=fetchEnding(compoundGate);
 const props=exhibitStreet([
   {at:dudaStand,build:counter,yaw:.43},
   {at:collector,show:c=>onTrack(c)&&step(c,"moneyJob")===2,build:()=>{const e=exhibit();e.actor("city-office",0,0,.6);return e;}},
   {at:vanStop,show:c=>vanOpen(c)&&!c.state.flags.vanPaid,build:()=>{const e=exhibit();const v=e.vehicle("blindado",0x465b59);v.position.set(-1.65,0,.35);e.box(0x87673d,.1,.35,0,.5,.64,.35);return e;},yaw:-.48},
   ...pickupCorners.map((at,i)=>({at,show:(c:CampaignContext)=>!!c.state.flags.paymentMeeting&&!c.state.flags.escortArrived&&step(c,"escortCorner")===i,build:()=>{
     const e=exhibit();const car=e.vehicle("sedan",0x895441);car.position.set(.8,0,-1.7);e.actor("city-motoboy",-.65,-1.55,.5);return e;
   }})),
   ...drops.map(([at],i)=>({at,show:(c:CampaignContext)=>step(c,"moneyJob")===1&&step(c,"runsDone")%drops.length===i,build:crate})),
 ]);
 let chatter=0,escortTime=0;
 return {objective:moneyObjective,actions(ctx){
   if(!available(ctx)||!ctx.state.flags.paymentMeeting||ctx.state.flags.escortRiding)return [];
   const options=[gateAction(ctx)];if(!ctx.state.flags.escortArrived)options.push(escortAction(ctx));return options;
 },update(ctx,dt){
   if(ctx.state.opening!=="routes"||ctx.state.ending)return;
   props.update(ctx,dt);
   if(ctx.state.flags.escortRiding){
     if(!escortTime){
       const at=pickup(ctx),y=ctx.ground(at.x,at.z);
       ctx.shot({x:at.x-4,y:y+1.15,z:at.z+2.5},{x:at.x+.3,y:y+.83,z:at.z-1.5},3);
     }
     if((escortTime+=dt)<3)return;
     ctx.state.flags.escortRiding=false;ctx.state.flags.escortArrived=true;ctx.state.flags.meetEscort=false;
     ctx.state.minutes+=20;escortTime=0;
     ctx.travel({...compoundGate,x:compoundGate.x-2.9,z:compoundGate.z+1.3},1.92);
     ctx.say("Rider","Here. The bell does work. He just likes to make you wait.");ctx.save();
   }
   if(ctx.state.flags.ransomPaid){ending.update(ctx,dt);return;}
   if(onTrack(ctx)&&step(ctx,"moneyJob")===1&&ctx.player.mode==="drive"&&Math.abs(ctx.player.speedKmh)>9&&!ctx.state.flags.runChatter){
     chatter+=dt;
     if(chatter>=8){chatter=0;ctx.state.flags.runChatter=true;ctx.say("Nando",[
       "If this was my bike the left mirror would already be singing along. How’s your box?",
       "I used to carry costumes down here. Six sequins in the morning, four by the time you hit the beach.",
       "Hear that? Somebody’s late for rehearsal. So are you, if Duda’s asking.",
       "My mãe sewed costumes one January. We found glitter in the feijão until June.",
       "Half this street knows your name. The other half knows how much you owe.",
       "That last corner smells like coffee even in the rain. Keep your eyes on the number.",
     ][step(ctx,"runsDone")%6]);ctx.save();}
   }else chatter=0;
 },dispose(){props.dispose();ending.dispose();}};
}
