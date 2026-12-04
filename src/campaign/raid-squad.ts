// Mission officers share the city officer rigs, locomotion clips, carbines and tracer effects.
import {CastPerson} from "../client/cast-person";
import {raidOpponent} from "./coruja-crew";
import {ridge} from "./coruja-set";
import {landing,poolDoor} from "./raid-checkpoint";
import type {CampaignContext,Point3} from "./types";

export function raidSquad(c:CampaignContext){
  const members:CastPerson[]=[];
  let nextShot=0,turn=0;
  // Local positions beside the planter, stacked crates and gate-side wall.
  const cover=[[-16.8,11.4],[-14.7,11.3],[-12.1,11.3],[-18.2,10.9],[-11.9,20.1],[-9.6,20.2],[-24.2,17.4],[-25.7,15.5]];
  const count=cover.length;
  function member(i:number){
    if(!members[i]){
      const p=new CastPerson(i%3===1?"police-2":"police-1","officer",c.scene,i+19);
      p.forced=true;members[i]=p;
    }
    return members[i];
  }
  function along(p:CastPerson,path:number[][],distance:number){
    let x=path[0][0],z=path[0][1],arrived=true;
    for(const [nx,nz] of path.slice(1)){
      const dx=nx-x,dz=nz-z,len=Math.hypot(dx,dz);
      if(len<.001)continue;
      p.root.rotation.y=Math.atan2(dx,dz);
      if(distance<len){x+=dx*distance/len;z+=dz*distance/len;arrived=false;break;}
      x=nx;z=nz;distance-=len;
    }
    p.root.position.set(x,c.ground(x,z)+.02,z);
    return arrived;
  }
  function yard(dt:number,starts:Point3[]){
    const s=c.state.steps,f=c.state.flags;
    const time=s.raidSquadTime=(s.raidSquadTime??0)+dt;
    for(let i=0;i<count;i++){
      const p=member(i),age=time-i*.42;
      p.root.visible=age>=0;
      if(age<0)continue;
      const lane=i%2===0?-1:1,base=starts[i%2],x=ridge.x,z=ridge.z;
      const step=Math.max(0,age-.42);
      const [cx,cz]=cover[i];
      const arrived=along(p,[[base.x+lane*1.05,base.z],[x-29.5+lane*2.5,z+30.8],[x-29.5+lane*2,z+23],
        [x-26+i%4*1.4,z+18-Math.floor(i/4)*2],[x+cx,z+cz]],step*3.9);
      p.pose=age<.42?"kneel":arrived?"cover":"runGun";
      if(f.raidOfficerDown&&i===6||f.raidReliefOfficerDown&&i===5){
        p.health=0;p.pose="ko";p.gesture=undefined;
        const fx=(i===6?s.raidFallX:s.raidReliefFallX)??x+cx;
        const fz=(i===6?s.raidFallZ:s.raidReliefFallZ)??z+cz;
        p.root.position.set(fx,c.ground(fx,fz),fz);
      }
    }
    if(!f.airRaid||f.airYardClear)return;
    nextShot-=dt;
    if(nextShot>0)return;
    const p=members[(turn++)%count];
    if(!p?.root.visible||p.health<=0)return;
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
  // Walkable strip around the annex, then past the pool. The formation fits the
  // narrowest part between the planter and the gallery furniture.
  const escortPath=[[landing.x,landing.z],[ridge.x+17.4,ridge.z-10],[ridge.x+8.2,ridge.z-10],
    [ridge.x+2.2,ridge.z-16],[ridge.x+1.4,ridge.z-18.8],[poolDoor.x+.55,poolDoor.z+.5]];
  let escortDistance=3.4;
  function onFoot(dt:number){
    let nearest=Infinity,playerDistance=0,length=0;
    for(let i=1;i<escortPath.length;i++){
      const [ax,az]=escortPath[i-1],[bx,bz]=escortPath[i];
      const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      const fraction=Math.min(1,Math.max(0,((c.player.x-ax)*dx+(c.player.z-az)*dz)/(len*len)));
      const distance=Math.hypot(c.player.x-ax-dx*fraction,c.player.z-az-dz*fraction);
      if(distance<nearest){nearest=distance;playerDistance=length+len*fraction;}
      length+=len;
    }
    const target=Math.min(length,playerDistance+4.8),moving=escortDistance<target;
    if(moving)escortDistance=Math.min(target,escortDistance+dt*(playerDistance>escortDistance?5.1:3.1));
    for(let i=0;i<4;i++){
      const p=member(i);p.root.visible=true;p.gesture=undefined;
      const arrived=along(p,escortPath,Math.max(.6,escortDistance-i*.72));
      const offset=i%2?.25:-.25;
      p.root.position.x+=Math.cos(p.root.rotation.y)*offset;
      p.root.position.z-=Math.sin(p.root.rotation.y)*offset;
      p.root.position.y=c.ground(p.root.position.x,p.root.position.z)+.02;
      p.pose=arrived||!moving?"aim":"walk";
    }
    for(const p of members.slice(4))p.root.visible=false;
  }
  return {yard,onFoot,officerHit,lead:()=>members[0]?.root.position,dispose(){for(const p of members)p.dispose();members.length=0;}};
}
