// The gang lead, Os Marimbondos (docs/GANG-ROUTE.md). S1 plays G1 to G3: the Pluma Dourada sit-down (screenplay
// 5.01–5.02, through the story bridge), the drive with Thaís and Bruna to the Tabajaras (gang-drive.ts), and the walk
// up to Casa do Neblina for the vouch (5.03). The route then waits at "Stay close" for G4.
// state.steps.gang: 0 go to Pluma Dourada · 1 the club scene · 2 the drive · 3 the climb past the boca ·
// 4 walk the girls to the Casa · 5 vouched, waiting for G4.
import {CastPerson} from "../client/cast-person";
import {logDecision} from "./save";
import {buildBoca,buildCasa,buildQuadra,disposeSet,type GangSet} from "./gang-compound";
import {gangDrive,drivePoints} from "./gang-drive";
import {casaFrame,casaGate,casaWalk,frameMark,gangActive,gangLead,nearCompound,plumaDoor,quadraGate,driveRoute,gangCompound} from "./gang-places";
import type {CampaignContext,MissionAction,MissionRoute,Place} from "./types";

export {gangLead};
export const gangStepNames=["gang","gang:club","gang:drive","gang:boca","gang:vouch","gang:close"];
const n=(c:CampaignContext)=>c.state.steps.gang??0;
/** How far up the stair line ahead of Léo Thaís and Bruna keep: far enough that a switchback does not fold them into his view. */
const WALK_AHEAD=[5,7.5];
/** Where the girls wait at the Casa's back gate: against the wall either side of it, Léo's knocking spot left clear. */
const gateWait=[frameMark(casaFrame,5.55,-.6,""),frameMark(casaFrame,5.55,2.6,"")];
const gap=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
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
  let drive:ReturnType<typeof gangDrive>|undefined,playing=false,started=false;
  const sets=new Map<string,GangSet>();
  let walkers:{p:CastPerson;ahead:number;s:number}[]=[];
  const getDrive=(c:CampaignContext)=>drive??=gangDrive(c,{
    failed(why){
      c.notice(why+" Back to the last point.");
      logDecision(c.state,"gang:drive","Restarted · "+why);
      drive!.start();
    },
    boca(){
      if(n(c)!==2)return;
      c.state.steps.gang=3;c.state.flags.gangBoca=true;c.save();
    },
  });
  function play(c:CampaignContext,from:string,through:string,done:()=>void,flags?:Record<string,string>){
    if(!c.story){done();return;}
    playing=true;
    c.story(from,through,()=>{playing=false;done();},flags);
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
      getDrive(c).start(0);started=true;c.save();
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
  function objective(c:CampaignContext):MissionAction|undefined{
    if(!gangActive(c.state))return;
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
      case 5:return at(5,casaGate,"Stay close · Neblina's pool laje",c=>{
        c.notice("Neblina: Fica por perto. The bucket (G4) comes next and is not built yet.");
      },4);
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
  function addSet(c:CampaignContext,key:"boca"|"quadra"|"casa",at:{x:number;z:number}){
    const near=gap(c.player,at)<240;
    let set=sets.get(key);
    if(!set&&near){
      set=key==="boca"?buildBoca(c):key==="quadra"?buildQuadra(c):buildCasa(c);
      c.scene.add(set.group);sets.set(key,set);
    }else if(set&&gap(c.player,at)>320){disposeSet(set);sets.delete(key);return;}
    if(set){set.group.visible=near||gap(c.player,at)<320;for(const p of set.cast??[])p.root.visible=set.group.visible;}
  }
  return {
    objective,
    actions(){return [];},
    update(c:CampaignContext,dt:number){
      // The compound stands for everyone: it is part of the Tabajaras whatever the lead.
      addSet(c,"boca",gangCompound.boca);addSet(c,"quadra",gangCompound.quadra);addSet(c,"casa",gangCompound.casa);
      if(!gangActive(c.state)){if(drive){drive.dispose();drive=undefined;}for(const w of walkers.splice(0))w.p.dispose();return;}
      const step=n(c);
      if(playing)return;
      // A reload mid-scene opens the club again.
      if(step===1){c.state.steps.gang=0;c.save();return;}
      if(step===2||step===3){
        const d=getDrive(c);
        if(!started){started=true;d.start();}
        d.update(dt);
      }else if(drive&&step>=4){drive.dispose();drive=undefined;}
      // Out of the car at the quadra gate: that is pulling in. The girls get out too.
      if(step===3&&c.player.mode==="foot"&&gap(c.player,quadraGate)<22){arrive(c);return;}
      if(step===4)walk(c,dt);
      else if(walkers.length){for(const w of walkers.splice(0))w.p.dispose();}
    },
    /** Playtest skip (Enter while driving): the sedan to the next corner. On foot the usual travel skip works. */
    skipDrive(c:CampaignContext){
      if(!gangActive(c.state)||!drive)return false;
      // On foot by the quadra, the drive is over: the travel skip walks on up, it never sends Léo back down the hill.
      if(n(c)===3&&c.player.mode==="foot"&&gap(c.player,quadraGate)<60){arrive(c);return true;}
      return drive.skip();
    },
    assist(c:CampaignContext){
      const step=n(c);
      if(!gangActive(c.state))return false;
      if(step===3&&c.player.mode==="drive"&&gap(c.player,quadraGate)<18){arrive(c);return true;}
      return false;
    },
    inspect:()=>({drive:drive?{chasers:drive.chasers,carHealth:drive.gangCarHealth,girls:drive.girls.map(p=>p.pose),hit:drive.hitChaser}:undefined,
      walkers:walkers.map(w=>({x:w.p.root.position.x,z:w.p.root.position.z,pose:w.p.pose})),playing,sets:[...sets.keys()],
      points:drivePoints}),
    roadUsers(out:{x:number;y:number;z:number}[]){drive?.roadUsers(out);},
    blocks(x:number,z:number,r:number){
      if(!nearCompound(x,z))return false;
      for(const set of sets.values())if(set.group.visible&&set.blocks(x,z,r))return true;
      return false;
    },
    heightAt(x:number,z:number){
      if(!nearCompound(x,z))return;
      for(const set of sets.values()){if(!set.group.visible)continue;const h=set.heightAt(x,z);if(h!==undefined)return h;}
    },
    dispose(){drive?.dispose();drive=undefined;for(const w of walkers.splice(0))w.p.dispose();for(const set of sets.values())disposeSet(set);sets.clear();},
  } satisfies MissionRoute&{skipDrive(c:CampaignContext):boolean;assist(c:CampaignContext):boolean;inspect():unknown};
}
