// The gang lead, Os Marimbondos (docs/GANG-ROUTE.md). S1 plays G1 to G3: the Pluma Dourada sit-down (screenplay
// 5.01–5.02, through the story bridge), the drive with Thaís and Bruna to the Tabajaras (gang-drive.ts), and the walk
// up to Casa do Neblina for the vouch (5.03). S3 adds G4, the bucket (gang-bucket.ts).
// state.steps.gang: 0 go to Pluma Dourada · 1 the club scene · 2 the drive · 3 the climb past the boca ·
// 4 walk the girls to the Casa · 5 stay close · 6–9 G4 · 10–14 G5 (gang-boat.ts) · 15–20 G6.
import {CastPerson} from "../client/cast-person";
import {VenueBatches} from "../world/venue-kit";
import {logDecision} from "./save";
import {buildBoca,buildCasa,buildQuadra,casaRoofY,disposeSet,type GangSet} from "./gang-compound";
import {buildJurandir,buildLookout,buildParty,buildRehearsal,buildStash} from "./gang-wings";
import {G6,createGangBaile} from "./gang-baile";
import {G9,createGangFinale} from "./gang-finale";
import {compoundGate} from "./coruja-set";
import {G8,createGangConvoy} from "./gang-convoy";
import {G5,boatMeet,createGangBoat} from "./gang-boat";
import {G4,createGangBucket} from "./gang-bucket";
import {wounds} from "./gang-wounds";
import {gangDrive,driveCheckpoint,drivePoints} from "./gang-drive";
import {casaFrame,casaGate,casaWalk,frameMark,gangActive,gangLead,nearCompound,partyEdge,plumaDoor,quadraCentre,quadraGate,driveRoute,gangCompound} from "./gang-places";
import type {CampaignContext,MissionAction,MissionRoute,Place} from "./types";

export {gangLead};
export const gangStepNames=["gang","gang:club","gang:drive","gang:boca","gang:vouch","gang:close",
  "gang:bucket","gang:bucket","gang:bucket","gang:rat","gang:boat","gang:boat","gang:boat","gang:escape","gang:escape","gang:baile","gang:baile","gang:party","gang:batismo","gang:batismo","gang:hospital","gang:hospital","gang:convoy","gang:gate","gang:assault"];
const n=(c:CampaignContext)=>c.state.steps.gang??0;
/** How far up the stair line ahead of Léo Thaís and Bruna keep: far enough that a switchback does not fold them into his view. */
const WALK_AHEAD=[5,7.5];
/** Where the girls wait at the Casa's back gate: against the wall either side of it, Léo's knocking spot left clear. */
const gateWait=[frameMark(casaFrame,5.55,-.6,""),frameMark(casaFrame,5.55,2.6,"")];
const gap=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const builders={boca:buildBoca,quadra:buildQuadra,casa:buildCasa,party:buildParty,rehearsal:buildRehearsal,
  jurandir:buildJurandir,stash:buildStash,lookout:buildLookout};
type SetKey=keyof typeof builders;
const setKeys=Object.keys(builders) as SetKey[];
// Arc lengths along the walk up from the quadra gate.
const walkLength=casaWalk.reduce((acc,p,i)=>{acc.push(i?acc[i-1]+Math.hypot(p[0]-casaWalk[i-1][0],p[1]-casaWalk[i-1][1]):0);return acc;},[] as number[]);
function walkAt(s:number){
  const t=Math.max(0,Math.min(walkLength[walkLength.length-1],s));
  let i=1;while(i<walkLength.length-1&&walkLength[i]<t)i++;
  const a=casaWalk[i-1],b=casaWalk[i],f=(t-walkLength[i-1])/((walkLength[i]-walkLength[i-1])||1);
  return {x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,yaw:Math.atan2(b[0]-a[0],b[1]-a[1])};
}
function walkProgress(x:number,z:number){
  let best=Infinity,at=0;
  for(let i=1;i<casaWalk.length;i++){
    const [ax,az]=casaWalk[i-1],[bx,bz]=casaWalk[i],dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz||1;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l)),d=Math.hypot(x-ax-dx*t,z-az-dz*t);
    if(d<best){best=d;at=walkLength[i-1]+Math.sqrt(l)*t;}
  }
  return at;
}

export function createGangRoute(){
  let drive:ReturnType<typeof gangDrive>|undefined,playing:(()=>void)|undefined,active=false;
  const sets=new Map<SetKey,{set:GangSet;variant?:string}>();
  const batches=new VenueBatches();
  const baile=createGangBaile((c,from,through,done)=>play(c,from,through,done),batches,()=>sets.has("party")&&sets.has("boca"));
  const bucket=createGangBucket(play);
  const boat=createGangBoat();
  const convoy=createGangConvoy(play);
  const finale=createGangFinale();
  let walkers:{p:CastPerson;ahead:number;s:number}[]=[];
  const getDrive=(c:CampaignContext)=>drive??=gangDrive(c,{
    failed(why){
      c.notice(why+" Back to the last point.");
      logDecision(c.state,"gang:drive","Restarted · "+why);
      drive!.start();
      c.checkpointLoaded?.(why);
    },
    boca(){
      if(n(c)!==2)return;
      c.state.steps.gang=3;c.state.flags.gangBoca=true;c.save();
    },
  });
  function play(c:CampaignContext,from:string,through:string,done:()=>void,flags?:Record<string,string>){
    if(!c.story){done();return;}
    playing=done;
    c.story(from,through,()=>{
      if(playing!==done)return;
      playing=undefined;
      if(gangActive(c.state))done();
    },flags);
  }
  function at(step:number,place:Place,label:string,run:(c:CampaignContext)=>void,radius=3,wheels=false):MissionAction{
    return {at:place,label,radius,use(c){
      if(!gangActive(c.state)||n(c)!==step||gap(c.player,place)>radius+(wheels?6:0))return;
      if(!wheels&&c.player.mode!=="foot"){c.notice("Get out and walk in.");return;}
      run(c);c.save();
    }};
  }
  function club(c:CampaignContext){
    c.state.steps.gang=1;c.save();
    play(c,"5.01","5.02",()=>{
      c.state.steps.gang=2;c.state.steps.gangLeg=1;c.state.steps.gangCheckpoint=0;
      c.arm?.();
      (c.state.notes??={})["Neblina"]="Drive Thaís and Bruna and the week's takings from Pluma Dourada up the Tabajaras. Two Corujas on Djalma Ulrich are waiting for the car.";
      getDrive(c).start(0);c.save();
    });
  }
  function vouch(c:CampaignContext){
    for(const w of walkers.splice(0))w.p.dispose();
    const f=c.state.flags;
    play(c,"5.03","5.03",()=>{
      c.state.steps.gang=5;
      logDecision(c.state,"gang:vouch",f.gangRammed?"Bruna: he knocked an owl off with the door":"Bruna: he held the wheel");
      (c.state.notes??={})["Neblina"]="Stay close, Santa Marta. Neblina's crew has Léo on the Tabajaras now.";
      c.travel({...casaGate},casaGate.arrivalHeading,c.state.bikePlace);c.save();
    },{gangRammed:f.gangRammed?"1":"0",gangYellow:f.gangStoppedOnYellow?"1":"0"});
  }
  // Live sequences normally start at once on a reload. After changing leads, mark a place to
  // rejoin them first so merely browsing the phone cannot grab the controls or move Léo.
  function returnPoint(c:CampaignContext){
    const step=n(c);
    if(step===2||step===3)return {place:drivePoints[driveCheckpoint(c.state)],label:"Resume the drive with Thaís and Bruna"};
    if(step>=G4.scene&&step<=G4.branch)return {place:casaGate,label:"Return to Neblina’s table"};
    if(step>=G5.ride&&step<=G5.transfer)return {place:boatMeet(c),label:step===G5.transfer?"Resume the marina getaway":"Meet Peixe · resume the boat job"};
    if(step===G6.batismo||step===G6.out)return {place:quadraCentre,label:"Return to the quadra · Batismo"};
  }
  function release(c?:CampaignContext){
    active=false;playing=undefined;
    drive?.dispose(!!c&&gangActive(c.state));drive=undefined;
    for(const w of walkers.splice(0))w.p.dispose();
    bucket.dispose(c);baile.dispose();convoy.dispose(c);
    if(c)boat.suspend(c);else boat.dispose();
  }
  function suspend(c:CampaignContext){
    if(returnPoint(c))c.state.flags.gangPaused=true;
    release(c);
    wounds.shoulder=wounds.sling=false;
  }
  const running=(c:CampaignContext)=>gangActive(c.state)&&!c.state.flags.gangPaused;
  function objective(c:CampaignContext):MissionAction|undefined{
    if(!gangActive(c.state))return;
    if(c.state.flags.gangPaused){
      const pin=returnPoint(c);
      if(pin)return at(n(c),pin.place,pin.label,c=>{delete c.state.flags.gangPaused;},6);
    }
    switch(n(c)){
      case 0:case 1:return at(0,plumaDoor,"Walk into Pluma Dourada and find Neblina",club,3);
      case 2:{
        const leg=Math.min(c.state.steps.gangLeg??1,driveRoute.length-1),next=driveRoute[leg];
        return at(2,{x:next.x,z:next.z,name:leg===driveRoute.length-1?"Quadra · Tabajaras":next.name},
          drive?.sedanIn()?"Drive Thaís and Bruna up the Tabajaras":"Back in the car · Thaís and Bruna",()=>{},28,true);
      }
      // The gate on the Ladeira and the court inside it both count: within 12 m of the gate (18 m at the wheel).
      case 3:return at(3,quadraGate,"Pull in at the quadra",c=>{
        if(c.player.mode!=="drive"){c.notice("Bring the car up to the quadra.");return;}
        arrive(c);
      },12,true);
      case 4:return at(4,casaGate,"Walk Thaís and Bruna up to Casa do Neblina",vouch,3);
      case G4.wait:case G4.scene:case G4.window:case G4.branch:return bucket.objective(c);
      case G4.done:return at(G4.done,casaGate,"Meet at the back gate · the boat to Sorriso",boat.start,4);
      case G8.kerb:case G8.convoy:return convoy.objective(c);
      case G8.gate:return finale.entry(compoundGate);
      case G9.assault:return finale.objective(c);
      case G5.ride:case G5.surf:case G5.return:case G5.escape:case G5.transfer:return boat.objective(c);
      default:return convoy.objective(c)??baile.objective(c);
    }
  }
  function arrive(c:CampaignContext){
    c.state.steps.gang=4;c.save();
    const girls=getDrive(c).takeGirls(),car=drive?.carPose;
    walkers=girls.map((p,i)=>{p.pose="idle";p.gesture=undefined;return {p,ahead:i?WALK_AHEAD[1]:WALK_AHEAD[0],s:0};});
    if(car)walkers.forEach((w,i)=>{w.p.root.position.set(car.x+(i?1.4:-1.4),car.y,car.z);});
  }
  function walk(c:CampaignContext,dt:number){
    if(!walkers.length){
      if(gap(c.player,quadraGate)>220&&gap(c.player,casaGate)>220)return;
      walkers=(["carol","passista-gold"]).map((id,i)=>{
        const p=new CastPerson(id,"campaign",c.scene,71+i);p.forced=true;
        return {p,ahead:WALK_AHEAD[i],s:walkProgress(c.player.x,c.player.z)+WALK_AHEAD[i]};
      });
      for(const w of walkers){const at=walkAt(w.s);w.p.root.position.set(at.x,c.ground(at.x,at.z),at.z);}
    }
    const me=walkProgress(c.player.x,c.player.z),end=walkLength[walkLength.length-1];
    for(const [i,w] of walkers.entries()){
      if(w.s===0&&!w.p.root.position.lengthSq())w.s=me;
      if(Math.abs(me+w.ahead-w.s)>25)w.s=me+w.ahead;
      const want=Math.min(end,me+w.ahead),step=Math.max(-1.2*dt,Math.min(3.1*dt,want-w.s));
      w.s+=step;
      // At the top they wait either side of the gate, clear of the spot where Léo stands to knock.
      const at=w.s>=end-.05?gateWait[i]:walkAt(w.s),here=w.p.root.position;
      // From the car the girls first walk to the line, then along it.
      // A skip far up the hill takes them along.
      if(Math.hypot(at.x-here.x,at.z-here.z)>25)here.set(at.x,here.y,at.z);
      const tx=at.x,tz=at.z,dx=tx-here.x,dz=tz-here.z,d=Math.hypot(dx,dz),move=Math.min(d,3.4*dt);
      if(d>.05){here.x+=dx/d*move;here.z+=dz/d*move;w.p.root.rotation.y=Math.atan2(dx,dz);}
      here.y=c.ground(here.x,here.z);
      w.p.pose=d>.08||Math.abs(step)>.02?"walk":"idle";
      if(w.p.pose==="idle")w.p.root.rotation.y=Math.atan2(c.player.x-here.x,c.player.z-here.z);
    }
  }
  /** Build the nearest missing set first. Keep a small hysteresis to avoid rebuilding at the stream edge. */
  function stream(c:CampaignContext){
    const s=c.state,step=s.track==="gang"?n(c):0,hour=(6.2+s.minutes/60)%24;
    // The golden-hour cut visits the boca without moving the player. Keep both sets ready for it.
    const partyCut=(step===G6.golden||step===G6.scene)&&gap(c.player,partyEdge)<12;
    let next:SetKey|undefined,nearest=130;
    for(const key of setKeys){
      const distance=key==="boca"&&partyCut?12:gap(c.player,gangCompound[key]);
      const entry=sets.get(key);
      if(entry&&distance>155){disposeSet(entry.set);sets.delete(key);}
      if(!sets.has(key)&&distance<nearest){next=key;nearest=distance;}
    }
    if(next){
      const set=builders[next](c,batches);
      c.scene.add(set.group);
      if(!batches.group.parent)c.scene.add(batches.group);
      sets.set(next,{set});
    }
    for(const [key,entry] of sets){
      if(!entry.set.variant)continue;
      let variant="";
      switch(key){
        case "quadra":if(s.flags.gangBaile&&step===G6.baile)variant="open";break;
        case "party":if(step>=G6.golden)variant=step>=G6.baile?"paredao":"soundcheck";break;
        case "rehearsal":if(gangActive(s)&&step>=5&&step<G6.golden&&hour>9&&hour<18)variant="dancers";break;
        case "jurandir":if(!s.flags.gangBaile)variant="open";break;
      }
      if(entry.variant!==variant){entry.set.variant(variant);entry.variant=variant;}
    }
    batches.update(c.player.x,c.player.z);
    return !next;
  }
  return {
    objective,suspend,
    actions(c:CampaignContext){return running(c)?[...boat.actions(c),...baile.actions(c)]:[];},
    update(c:CampaignContext,dt:number){
      // The compound stands for everyone: it is part of the Tabajaras whatever the lead.
      if(!gangActive(c.state)){
        if(active)suspend(c);
        stream(c);return;
      }
      active=true;
      const canBuild=stream(c);
      wounds.shoulder=!!c.state.flags.gangShoulder;wounds.sling=!!c.state.flags.gangSling;
      if(c.state.flags.gangPaused){
        if(returnPoint(c))return;
        delete c.state.flags.gangPaused;
      }
      const step=n(c);
      if(playing)return;
      if(step===G9.assault){convoy.update(c,dt);finale.update(c);return;}
      if(step>=G4.wait)bucket.update(c,dt);
      boat.update(c,dt);
      if(step>=G6.golden){baile.update(c,dt,canBuild);if(step>=G6.hospital)convoy.update(c,dt);return;}
      // A reload mid-scene opens the club again.
      if(step===1){c.state.steps.gang=0;c.save();return;}
      if(step===2||step===3){
        if(!drive)getDrive(c).start();
        drive?.update(dt);
      }else if(drive&&step>=4){drive.dispose();drive=undefined;}
      // Out of the car at the quadra gate: that is pulling in. The girls get out too.
      if(step===3&&c.player.mode==="foot"&&gap(c.player,quadraGate)<22){arrive(c);return;}
      if(step===4)walk(c,dt);
      else if(walkers.length){for(const w of walkers.splice(0))w.p.dispose();}
    },
    /** Playtest skip (Enter while driving): the sedan to the next corner. On foot the usual travel skip works. */
    skipDrive(c:CampaignContext){
      if(!running(c)||!drive)return false;
      // On foot by the quadra, the drive is over: the travel skip walks on up, it never sends Léo back down the hill.
      if(n(c)===3&&c.player.mode==="foot"&&gap(c.player,quadraGate)<60){arrive(c);return true;}
      return drive.skip();
    },
    castHit(c:CampaignContext,person:CastPerson,killed:boolean){
      if(running(c)){bucket.castHit(c,person);boat.hit(c,person,killed);}
    },
    restart(c:CampaignContext){return running(c)&&(convoy.restart(c)||boat.restart(c));},
    down(c:CampaignContext){return running(c)&&(convoy.down(c)||boat.down(c));},
    fired(c:CampaignContext){if(running(c)){bucket.fired(c);}},
    assist(c:CampaignContext){
      const step=n(c);
      if(!running(c))return false;
      if(step===G4.window)return bucket.assist(c);
      if(step===3&&c.player.mode==="drive"&&gap(c.player,quadraGate)<18){arrive(c);return true;}
      return false;
    },
    inspect:()=>({drive:drive?{chasers:drive.chasers,carHealth:drive.gangCarHealth,girls:drive.girls.map(p=>p.pose),hit:drive.hitChaser}:undefined,
      walkers:walkers.map(w=>({x:w.p.root.position.x,z:w.p.root.position.z,pose:w.p.pose})),playing:!!playing,sets:[...sets.entries()].map(([k,e])=>e.variant?k+":"+e.variant:k),
      ...baile.inspect(),...bucket.inspect(),...boat.inspect(),convoy:convoy.inspect(),wounds:{...wounds},
      points:drivePoints}),
    roadUsers(out:{x:number;y:number;z:number}[]){drive?.roadUsers(out);},
    blocks(x:number,z:number,r:number,y?:number){
      if(!nearCompound(x,z))return false;
      if(baile.blocks(x,z,r))return true;
      // A shot from the pool laje (the bucket) passes over the Casa's own footprint; only the 1 m parapet is below it.
      for(const [key,{set}] of sets)if(set.group.visible&&!(key==="casa"&&y!==undefined&&y>casaRoofY()+1.1)&&set.blocks(x,z,r))return true;
      return false;
    },
    heightAt(x:number,z:number){
      if(!nearCompound(x,z))return;
      for(const {set} of sets.values()){if(!set.group.visible)continue;const h=set.heightAt(x,z);if(h!==undefined)return h;}
    },
    dispose(){finale.dispose();release();for(const {set} of sets.values())disposeSet(set);sets.clear();batches.dispose();},
  } satisfies MissionRoute&{suspend(c:CampaignContext):void;restart(c:CampaignContext):boolean;down(c:CampaignContext):boolean;skipDrive(c:CampaignContext):boolean;assist(c:CampaignContext):boolean;inspect():unknown;castHit(c:CampaignContext,person:CastPerson,killed:boolean):void};
}
