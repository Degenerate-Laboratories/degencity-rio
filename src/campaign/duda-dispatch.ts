// Each hand-in is worth the same. Parcel phase and the courier's distance live in the campaign save.
import {CastPerson} from "../client/cast-person";
import {dudaStand,evidenceNotes,place} from "./clues";
import {clearGuards,makeGuard} from "./coruja-crew";
import type {CampaignContext,CampaignState,MissionAction,Place} from "./types";

export const blueCrate=place("Rua Fernando Mendes · blue crate",-92.2,5848);
export const upholstery=place("Figueiredo · upholstery shop",-738.7,6046.9);
export const stageDoor=place("Rua Duvivier · stage door",101.4,5551.0);
export const costumes=place("Rua Bolívar · costume repair",-950.4,6735.6);
export const ticketWindow=place("Hilário de Gouveia · ticket window",-431.6,5978.9);
export const drumPickup=place("Constante Ramos · drum case",-886.1,6580.1);
export const collector=place("Lido · the collector",274.3,5360.8);
export const vanStop=place("Av. Atlântica · armoured pickup",-848.7,6609.5);
// Older saves store the index into this list for parcels already accepted and for the optional driver.
export const originalDrops=[blueCrate,upholstery,place(stageDoor.name,114.2,5572.4),place(costumes.name,-920.4,6738.9),
  ticketWindow,place("Belfort Roxo · sign painter",collector.x,collector.z)];
export const dispatches=[
  {name:"Closing bell",start:costumes,
    before:"Bolívar needs those bells before the curtain goes up. Three and a half minutes, Léo. My niece is the one dancing.",
    after:"Hear that little jingle? That's my niece making her entrance. Your twenty-five is in."},
  {name:"Short count",start:blueCrate,
    before:"Pick up twelve rolls at the blue crate. Count them yourself. Beto counts with his fingers and stops at ten.",
    after:"Twelve rolls on Celina's shelf. Beto can come back Sunday for an arithmetic lesson."},
  {name:"Stage door",start:drumPickup,
    before:"Collect the drum case on Constante Ramos. Our drummer's got the loudest job in Rio and the quietest stage door.",
    after:"Case arrived. He's tapping on it already. There goes my quiet afternoon."},
  {name:"Last takings",start:ticketWindow,
    before:"Take the till at the ticket window. Tomé sent two boys to collect my money. Funny, I only hired you.",
    after:"Twenty-five, just like I promised. I'll mind the shop, Léo. Go get your dog."},
] as const;
export const closingTime=210;
export const runNumber=(s:CampaignState)=>Math.max(0,Math.trunc(s.steps.runsDone??0));
const gap=(a:{x:number;z:number},b:Place)=>Math.hypot(a.x-b.x,a.z-b.z);
const hunterKeys=["duda-window","duda-kerb"];
const onJob=(s:CampaignState)=>s.opening==="routes"&&s.track==="money"&&!s.ending&&!s.flags.ridgeCommitted&&!s.flags.paymentMeeting;
const phase=(s:CampaignState)=>s.steps.parcelPhase??0;
export const carryingTill=(s:CampaignState)=>onJob(s)&&s.steps.moneyJob===1&&runNumber(s)%4===3&&phase(s)===2;

function call(c:CampaignContext,text:string){
  if(c.makeCall)c.makeCall("Duda",()=>c.say("Duda",text));else c.say("Duda",text);
}
function runnerAt(s:CampaignState){
  const d=s.steps.courierMetres??0;
  // The pavement runs parallel to Fernando Mendes up to its next junction.
  return place("Beto · missing rolls",blueCrate.x-.581*d,blueCrate.z-.814*d);
}
function timedOut(c:CampaignContext){
  if(c.state.minutes<(c.state.steps.bellCloses??Infinity))return false;
  c.state.steps.moneyJob=0;delete c.state.steps.bellCloses;delete c.state.steps.parcelPhase;
  call(c,"Curtain's up. Bring yourself back to the Farol. I can put you on the next show.");c.save();return true;
}
export function lostTill(c:CampaignContext){
  if(!carryingTill(c.state))return;
  c.state.steps.parcelPhase=1;
  call(c,"They took the till back to the window. I'll pay the same if you bring it home.");
}
export function createDispatch(){
  let runner:CastPerson|undefined;
  const hunters:ReturnType<typeof makeGuard>[]=[];
  function objective(ctx:CampaignContext):MissionAction{
    const s=ctx.state,n=runNumber(s),i=n%dispatches.length,job=dispatches[i],p=phase(s),loaded=s.steps.moneyJob===1;
    const action=(at:Place,label:string,use:(c:CampaignContext)=>void,radius=4):MissionAction=>({at,label,radius,use(c){
      if(!onJob(c.state)||runNumber(c.state)!==n||phase(c.state)!==p||(c.state.steps.moneyJob===1)!==loaded||gap(c.player,at)>radius)return;
      if(c.player.mode==="drive"&&Math.abs(c.player.speedKmh)>5){c.say("Duda","Pull over. Nobody signs a receipt at forty an hour.");return;}
      use(c);c.save();
    }});
    function pay(c:CampaignContext){
      c.state.steps.moneyJob=0;c.state.steps.runsDone=n+1;delete c.state.steps.parcelPhase;
      delete c.state.steps.bellCloses;delete c.state.steps.courierMetres;
      c.earn(25_000);call(c,job.after);
    }
    if(!loaded)return action(dudaStand,"Take job "+(i+1)+" · "+job.name+" · R$ 25,000",c=>{
      c.state.steps.moneyJob=1;c.state.steps.parcelPhase=1;
      if(i===0)c.state.steps.bellCloses=c.state.minutes+closingTime;
      call(c,job.before);
      if(!c.state.clues.includes("C10")){
        c.clue("C10",evidenceNotes.C10);
        c.offerCall?.("owl-stamp","Tomé","The owl stamp","Two owl eyes on the stamp. You’re working for me already. Don’t crush the corners.");
      }
    });
    if(!p){ // Finish an original stamped parcel at its saved address.
      const at=originalDrops[n%originalDrops.length];
      return action(at,"Deliver the stamped parcel · "+at.name,c=>{
        c.state.steps.moneyJob=0;c.state.steps.runsDone=n+1;c.earn(25_000);
        call(c,"Signed and paid. Another box is waiting at the Farol, or phone me for a different job.");
      });
    }
    if(i===0){
      const secs=Math.max(0,Math.ceil((s.steps.bellCloses??s.minutes)-s.minutes));
      return action(costumes,"Deliver the bells · "+Math.floor(secs/60)+":"+String(secs%60).padStart(2,"0")+" · Bolívar",c=>{if(!timedOut(c))pay(c);});
    }
    if(i===1){
      if(p===1)return action(blueCrate,"Count Beto’s rolls at the blue crate",c=>{
        c.state.steps.courierMetres=6;c.state.steps.parcelPhase=2;
        c.say("Léo","Ten. Beto! I can see the other two under your arm!");
      });
      if(p===2)return action(runnerAt(s),"Catch Beto · recover the missing rolls on foot",c=>{
        if(c.player.mode!=="foot"||gap(c.player,runnerAt(c.state))>3)return;
        c.state.steps.parcelPhase=3;c.say("Beto","Here. Tell Aunt Duda you found them under the crate?");
      },3);
      return action(upholstery,"Deliver all twelve rolls to Celina · Figueiredo",pay);
    }
    if(i===2){
      if(p===1)return action(drumPickup,"Pick up the drum case · Constante Ramos",c=>{
        c.state.steps.parcelPhase=2;c.wanted?.(2);
        c.say("Duda","That siren's in your key, maestro. Lose the stars before you knock on Duvivier.");
      });
      const stars=ctx.stars?.()??0;
      return action(stageDoor,stars?"Lose the stars · stage door closed":"Deliver the drum case · Duvivier",c=>{if(!c.stars?.())pay(c);});
    }
    if(p===1)return action(ticketWindow,"Collect the takings on foot · ticket window",c=>{
      if(c.player.mode!=="foot")return;
      c.state.steps.parcelPhase=2;for(const key of hunterKeys)delete c.state.steps[key];
      c.arm?.();c.say("Duda","That's them! Sidearm in the drawer. Hold them off or grab your wheels. Bring the till home.");
    });
    return action(dudaStand,p===2?"Escape the two collectors or fight · back to the Farol":"Return the till to Duda · Farol do Lido",c=>{
      if(phase(c.state)===3)pay(c);
    });
  }
  function update(c:CampaignContext,dt:number){
    const s=c.state,active=onJob(s)&&s.steps.moneyJob===1,p=phase(s),i=runNumber(s)%4;
    if(active&&i===0&&p===1)timedOut(c);
    if(active&&i===1&&(p===1||p===2)&&gap(c.player,blueCrate)<190){
      runner??=new CastPerson("city-motoboy","campaign",c.scene,47);
      if(p===2)s.steps.courierMetres=Math.min(82,(s.steps.courierMetres??6)+dt*3.7);
      const at=p===1?{x:blueCrate.x-.85,z:blueCrate.z-1.2}:runnerAt(s);
      runner.root.position.set(at.x,c.ground(at.x,at.z),at.z);
      runner.pose=p===1?"idle":s.steps.courierMetres<82?"jog":"handsUp";
      runner.root.rotation.y=p===2&&s.steps.courierMetres<82?-2.52:Math.atan2(c.player.x-at.x,c.player.z-at.z);
    }else if(runner){runner.dispose();runner=undefined;}
    if(carryingTill(s)){
      if(gap(c.player,ticketWindow)>115||hunterKeys.every(key=>s.steps[key]===0)){
        s.steps.parcelPhase=3;c.save();
      }else {
        if(!hunters.length){
          for(const [j,along] of [20,-17].entries()){
            const key=hunterKeys[j];if(s.steps[key]===0)continue;
            hunters.push(makeGuard(c,{...ticketWindow,x:ticketWindow.x+.58*along,z:ticketWindow.z+.82*along,
              key,hunt:true,skin:"coruja-rider",yaw:along>0?-2.53:.61}));
          }
        }
        for(const h of hunters)h.update(c,dt,true,true,c.streetBlocked??(()=>false));
      }
    }else if(hunters.length)clearGuards(hunters);
  }
  return {objective,update,dispose(){runner?.dispose();clearGuards(hunters);}};
}
