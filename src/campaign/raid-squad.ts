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
  function onFoot(dt:number){
    const s=c.state.steps;
    const lead=member(0),dist=Math.hypot(c.player.x-lead.root.position.x,c.player.z-lead.root.position.z);
    const progress=s.raidEscortWalk=(s.raidEscortWalk??0)+(dist<6||!s.raidEscortWalk?dt*2.2:0);
    for(let i=0;i<count;i++){
      const p=member(i);p.root.visible=i<4;p.gesture=undefined;
      if(!p.root.visible)continue;
      const d=(i%2)*.72,z=landing.z;
      const arrived=along(p,[[landing.x-1.1+d,z-1],[ridge.x+23+d,ridge.z-18],[ridge.x+22+d,ridge.z-23.6],
        [ridge.x+16,ridge.z-23.75+d],[poolDoor.x+1.4+d,poolDoor.z+.5]],Math.max(0,progress-i*.67));
      p.pose=arrived||dist>=6?"aim":"walk";
    }
  }
  return {yard,onFoot,officerHit,lead:()=>members[0]?.root.position,dispose(){for(const p of members)p.dispose();members.length=0;}};
}
