import {raidFighter} from "./raid-combat";
// Mission officers share the city officer rigs, locomotion clips, carbines and tracer effects.
import {CastPerson} from "../client/cast-person";
import {raidOpponent} from "./coruja-crew";
import {ridge} from "./coruja-set";
import {bedroomStair,landing} from "./raid-checkpoint";
import type {CampaignContext,Point3} from "./types";

type Point=[number,number];
const world=([x,z]:Point):Point=>[ridge.x+x,ridge.z+z];
export const raidPathRadius=.38;
// Stay behind the annex and office, cross below the basin, then stop at
// the bottom tread. The officers lead in single file through the bends.
// A function: raid-checkpoint is still loading when this module is first read (police.ts imports both in a cycle).
export const escortPath=():Point[]=>[[landing.x,landing.z],
  ...([[21,-9.8],[-3.65,-9.8],[-3.65,-3.55]] as Point[]).map(world),[bedroomStair.x,bedroomStair.z]];
const cover:Point[]=[[-16.8,12.2],[-14.5,12.2],[-11.8,12.2],[-18.7,12.6],
  [-13.6,18.55],[-10.6,17.5],[-24.8,17.4],[-27.0,16.1]];
function yardPaths(starts:Point[]){
  return cover.map((end,i)=>{
    const lane=i%2===0?-1:1,[sx,sz]=starts[i%2];
    const path:Point[]=lane>0?[[-36.2,39.6],[-30.4,42.3],[-27.95,38.4]]:[];
    path.push([-29.5+lane*1.55,30.2],[-29.5+lane*1.45,22.85],[-28.25,17.4]);
    if(i<4)path.push([-25.5,13.15]);
    else if(i<6)path.push([-24.2,18.5]);
    return [[sx+lane*1.05,sz] as Point,...path.map(world),world(end)];
  });
}

export function raidSquad(c:CampaignContext){
  const members:CastPerson[]=[];
  let nextShot=0,turn=0,paths:ReturnType<typeof yardPaths>|undefined,escorting=false;
  const count=cover.length;
  function member(i:number){
    if(!members[i]){
      const p=new CastPerson(i%3===1?"police-2":"police-1","officer",c.scene,i+19);
      raidFighter(p,"ally");p.preload=true;p.root.visible=false;p.root.userData.raidOfficer=i;members[i]=p;
    }
    return members[i];
  }
  function along(p:CastPerson,path:Point[],distance:number,dt:number,snap=false){
    let [x,z]=path[0],arrived=true;
    for(let i=1;i<path.length;i++){
      const [nx,nz]=path[i];
      const dx=nx-x,dz=nz-z,len=Math.hypot(dx,dz);
      if(len<.001)continue;
      p.root.rotation.y=Math.atan2(dx,dz);
      if(distance<len){x+=dx*distance/len;z+=dz*distance/len;arrived=false;break;}
      x=nx;z=nz;distance-=len;
    }
    const y=c.ground(x,z)+.02;
    p.root.position.set(x,snap?y:p.root.position.y+(y-p.root.position.y)*Math.min(1,dt*20),z);
    return arrived;
  }
  function yard(dt:number,starts:Point3[]){
    const s=c.state.steps,f=c.state.flags;
    if(!paths){
      // The vans keep rolling. Freeze their dismount marks on the first
      // yard frame, including for a reload during the orbit.
      const marks=starts.map(({x,z},i):Point=>[s["raidVanX"+i]??=x,s["raidVanZ"+i]??=z]);
      paths=yardPaths(marks);
      if(import.meta.env.DEV)Object.assign(globalThis,{__raidYardPaths:paths});
    }
    const time=s.raidSquadTime=(s.raidSquadTime??0)+dt;
    for(let i=0;i<count;i++){
      const p=member(i),age=time-i*.8;
      const snap=!p.root.visible||!p.root.userData.onPath;
      p.root.visible=age>=0&&!!p.actor;
      if(!p.root.visible)continue;
      const step=Math.max(0,age-.42);
      const [cx,cz]=cover[i];
      const arrived=along(p,paths[i],step*3.9,dt,snap);
      p.root.userData.onPath=true;
      if(!arrived)p.gesture=undefined;
      p.pose=age<.42?"kneel":arrived?"cover":"runGun";
      if(f.raidOfficerDown&&i===6||f.raidReliefOfficerDown&&i===5){
        p.health=0;p.pose="ko";p.gesture=undefined;p.root.getObjectByName("raid-ally-marker")!.visible=false;
        const fx=(i===6?s.raidFallX:s.raidReliefFallX)??ridge.x+cx;
        const fz=(i===6?s.raidFallZ:s.raidReliefFallZ)??ridge.z+cz;
        p.root.position.set(fx,c.ground(fx,fz),fz);
      }
    }
    if(!f.airRaid||f.airYardClear)return;
    nextShot-=dt;
    if(nextShot>0)return;
    const p=members[(turn++)%count];
    if(!p?.root.visible||p.health<=0||p.pose!=="cover")return;
    const at=p.root.position,target=raidOpponent(at);
    if(!target)return;
    p.root.rotation.y=Math.atan2(target.p.root.position.x-at.x,target.p.root.position.z-at.z);
    p.pose="fire";p.gesture="rifleFire";
    const to=target.p.root.position.clone();to.y+=1.2;
    c.incoming?.({x:at.x,y:at.y+1.26,z:at.z},to);
    // The crew can suppress a post. Léo still has to clear it from the door.
    target.p.health=Math.max(1,target.p.health-3);
    nextShot=.47;
    for(const other of members)if(other!==p)other.gesture=undefined;
  }
  function officerHit(){
    const {steps,flags}=c.state,relief=!!flags.raidOfficerDown;
    if(relief&&(!steps.raidWaves||flags.raidReliefOfficerDown))return;
    const target=members[relief?5:6];
    if(!target?.root.visible||target.health<=0||(steps.raidSquadTime??0)<4)return;
    const at=target.root.position;
    if(relief){steps.raidReliefFallX=at.x;steps.raidReliefFallZ=at.z;flags.raidReliefOfficerDown=true;}
    else{steps.raidFallX=at.x;steps.raidFallZ=at.z;flags.raidOfficerDown=true;}
    c.save();
    return {x:at.x,y:at.y+1.1,z:at.z};
  }
  let escortDistance=4.2;
  const escort=escortPath();
  function onFoot(dt:number){
    let nearest=Infinity,playerDistance=0,length=0;
    for(let i=1;i<escort.length;i++){
      const [ax,az]=escort[i-1],[bx,bz]=escort[i];
      const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      const fraction=Math.min(1,Math.max(0,((c.player.x-ax)*dx+(c.player.z-az)*dz)/(len*len)));
      const distance=Math.hypot(c.player.x-ax-dx*fraction,c.player.z-az-dz*fraction);
      if(distance<nearest){nearest=distance;playerDistance=length+len*fraction;}
      length+=len;
    }
    const target=Math.min(length,playerDistance+4.8),moving=escortDistance<target,catchingUp=playerDistance>escortDistance+2;
    if(moving)escortDistance=Math.min(target,escortDistance+dt*(catchingUp?3.9:2.2));
    for(let i=0;i<4;i++){
      const p=member(i);p.root.visible=!!p.actor;p.gesture=undefined;
      const arrived=along(p,escort,escortDistance-i*1.05,dt,!escorting||!p.root.userData.onPath);
      if(p.root.visible)p.root.userData.onPath=true;
      p.pose=arrived||!moving?"aim":catchingUp?"runGun":"walk";
    }
    escorting=true;
    for(const p of members.slice(4))p.root.visible=false;
  }
  return {prepare(){for(let i=0;i<count;i++)member(i);},yard,onFoot,officerHit,lead:()=>members[0]?.root.position,dispose(){for(const p of members)p.dispose();members.length=0;}};
}
