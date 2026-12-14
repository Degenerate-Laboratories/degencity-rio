// Combatants use the same cast, hit zones and injury system as street actors.
// All timers and damage here are game tuning for the fictional compound.
import * as T from "three/webgpu";
import { CastPerson } from "../client/cast-person";
import {armRaidBody,startRaidBody} from "../client/raid-body";
import {raidCarbine} from "./gang-convoy-kit";
import {raidFighter} from "./raid-combat";
import {warRoute} from "./war-route";
import type { CampaignContext, CampaignState, Place } from "./types";
import type { CrewNav, Spot } from "./crew-nav";

export const rivalTuning={
  crew:70,alive:12,aim:3,openingAim:2,rounds:95,grace:8,
  aimHold:2.6,windup:1.05,shot:2.9,damage:7,accuracy:.68,accuracyWithSix:.6,
  range:32,perchRange:70,
  groupMin:2,groupMax:4,groupGap:4,
};
const gangTuning={...rivalTuning,crew:12,alive:6,grace:3,aim:3,openingAim:2,windup:.85,shot:2.35,damage:5,accuracy:.56};
export const assaultTuning=(s:CampaignState)=>s.track==="gang"?gangTuning:rivalTuning;
export const isRivalAssault=(s:CampaignState)=>warRoute(s)&&!!s.flags.rivalAssault;
export const rivalLeft=(s:CampaignState)=>Math.min(
  Math.max(0,s.steps.rivalCorujas??(s.flags.tomeKey||s.flags.ridgeCaptured?0:Infinity)),assaultTuning(s).crew);
export type GuardPost = Place & { skin:string; key:string; yaw:number; height?:number; boss?:boolean; hunt?:boolean; cover?:{x:number;z:number} };
// The marked outdoor posts cover the yard. The house and Tomé stay for the terrace assault.
const exposed=new Set(["bell","cars","yard","hall"].map(n=>"ridge-"+n));
export const airDefender=(post:GuardPost)=>!!post.hunt||exposed.has(post.key);
const markerShape=new T.ConeGeometry(.36,.62,4).rotateZ(Math.PI);
const markerInk=new T.MeshBasicMaterial({color:0xff4d58,toneMapped:false});
const standing=new Set<{p:CastPerson;post:GuardPost}>();
if(import.meta.env.DEV)Object.assign(globalThis,{__guards:standing}); // read by scripts/combat-check.mjs
export function raidOpponent(at:{x:number;z:number}) {
  let nearest:{p:CastPerson;post:GuardPost}|undefined;
  let distance=Infinity;
  for(const g of standing){
    if(g.p.health<=0||!g.p.visible||!airDefender(g.post))continue;
    const d=Math.hypot(g.p.root.position.x-at.x,g.p.root.position.z-at.z);
    if(d<distance){distance=d;nearest=g;}
  }
  return nearest;
}
/** Playtest only resolves the active crew fight. Scene cast never participate. */
export function dropGuards(x:number,z:number,airOnly=false){
  const near=[...standing].filter(g=>!g.post.boss&&g.p.health>0&&(!airOnly||airDefender(g.post))&&Math.hypot(g.post.x-x,g.post.z-z)<120);
  for(const g of near)g.p.health=0;
  return near.length>0;
}
export function makeGuard(ctx:CampaignContext,post:GuardPost,nav?:CrewNav,rival=false) {
  const tuning=rival?assaultTuning(ctx.state):rivalTuning;
  const p=new CastPerson(post.skin,"coruja",ctx.scene,post.x*.31);
  p.root.position.set(post.x,ctx.ground(post.x,post.z)+(post.height??0),post.z);
  p.root.rotation.y=post.yaw;p.gesture="rifleAim";
  const raid=rival||!!ctx.state.flags.policeAssault||!!ctx.state.flags.convoyRiding;
  const raidFall=!post.boss&&(ctx.state.track==="police"||rival&&ctx.state.track==="gang");
  if(raidFall)armRaidBody(p,{scene:ctx.scene,ground:ctx.ground,blocked:ctx.streetBlocked});
  const marker=raid?raidFighter(p,"enemy",2.7):new T.Mesh(markerShape,markerInk);
  if(!raid){marker.name="raid-marker";marker.position.y=2.7;marker.visible=false;p.root.add(marker);}
  const max=post.boss?600:100;
  p.health=rival?max:Math.max(0,Math.min(max,ctx.state.steps[post.key]??max));
  p.raidFallback=rival;
  if(!p.health){p.pose="ko";if(raidFall)p.root.visible=false;}
  let lastHealth=p.health, sight=0, wait=.7+Math.abs(post.x%3)*.27;
  let held:typeof p.actor;
  // A gunman fires, then ducks or runs to a new angle near his post. A hit staggers him and moves him.
  // ponytail: he picks a random clear spot within 14 m, not real cover. Cover points per post if fights still read flat.
  // A hunter (the relief from outside) has no post to hold: he keeps closing on Léo.
  const mobile=!post.height; // a man on a roof holds his perch
  let goal:{x:number;z:number}|undefined, down=0, stagger=0, lost=0, recoil=0;
  let leavingCover=false, shelter=0;
  let path:Spot[]|undefined,waypoint:Spot|undefined,end:Spot|undefined,target:Spot|undefined;
  let sightIn=Math.abs(post.x%1)*.16,threatening=false;
  const muzzle={x:0,y:0,z:0},to={x:0,y:0,z:0};
  let allyTarget:CastPerson|undefined;
  let stalled=0,stalls=0,shots=0,hits=0,relocations=0,remaining=Infinity,version=-1,retry=0,retried=0,canFire=false,windup=0;
  function pursue(dt:number,alert:boolean,hit:boolean) {
    const at=p.root.position,range=mobile?tuning.range:tuning.perchRange;
    sightIn-=dt;
    if(sightIn<=0){
      sightIn=.18;
      muzzle.x=at.x;muzzle.y=at.y+1.37;muzzle.z=at.z;
      allyTarget=undefined;
      if((shots+Math.abs(Math.round(post.x)))%3!==0){
        for(const ally of guard.decoys){
          if(!ally.visible||ally.health<=0||Math.hypot(at.x-ally.position.x,at.z-ally.position.z)>=26)continue;
          to.x=ally.position.x;to.y=ally.position.y+1.25;to.z=ally.position.z;
          if(nav!.sees(muzzle,to)){allyTarget=ally;break;}
        }
      }
      if(!allyTarget){
        to.x=ctx.player.x;to.y=ctx.ground(to.x,ctx.player.z)+(ctx.raidTargetHeight?.()??1.25);to.z=ctx.player.z;
      }
      const r=Math.hypot(at.x-to.x,at.z-to.z);
      canFire=r>=2&&r<range&&(!mobile||nav!.free(p,at))&&(!!allyTarget||nav!.sees(muzzle,to));
    }
    threatening=canFire&&!allyTarget;
    if(nav!.version!==version){
      version=nav!.version;path=undefined;target=undefined;retry=0;
    }
    wait-=dt;retry-=dt;
    if(hit)stagger=.4;
    if(stagger>0){
      stagger-=dt;windup=0;p.pose="duck";p.gesture=undefined;return true;
    }
    if(recoil>0){recoil-=dt;return true;}
    if(canFire){
      path=undefined;target=undefined;remaining=Infinity;stalled=retried=0;nav!.claim(p,at);
      p.root.rotation.y=Math.atan2(to.x-at.x,to.z-at.z);
      if(!guard.aimToken){windup=0;p.pose="cover";p.gesture=undefined;return true;}
      p.pose="aim";p.gesture="rifleAim";windup+=dt;
      if(wait<=0&&windup>=tuning.windup){
        wait=tuning.shot+Math.abs(post.x%1)*.3;recoil=.3;windup=0;shots++;
        if(ctx.state.track==="gang")guard.aimToken=0;
        const accuracy=ctx.state.flags.rivalSix?tuning.accuracyWithSix:tuning.accuracy;
        if(!allyTarget){
          to.x=ctx.player.x;to.y=ctx.ground(to.x,ctx.player.z)+(ctx.raidTargetHeight?.()??1.25);to.z=ctx.player.z;
        }
        muzzle.x=at.x;muzzle.y=at.y+1.37;muzzle.z=at.z;
        const aim=Math.random()<accuracy*guard.openingAccuracy&&nav!.sees(muzzle,to);
        ctx.incoming?.({x:at.x+Math.sin(p.root.rotation.y)*.48,y:at.y+1.37,z:at.z+Math.cos(p.root.rotation.y)*.48},
          {x:to.x+(aim?0:Math.cos(p.root.rotation.y)*3.5),y:to.y+(aim?0:.8),z:to.z-(aim?0:Math.sin(p.root.rotation.y)*3.5)});
        if(aim&&!allyTarget){hits++;ctx.hurt?.(tuning.damage);}
        p.pose="fire";p.gesture="rifleFire";
      }
      return true;
    }
    windup=0;
    if(!mobile||!nav!.grid){p.pose="aim";p.gesture="rifleAim";return hit;}
    const previous=stalled;
    stalled+=dt;
    if(previous<3&&stalled>=3)stalls++;
    if(stalled>=6&&Math.floor(previous)!==Math.floor(stalled)){
      let spawn:Spot|undefined;
      if(nav!.hidden(to,at)){
        spawn=guard.recover?.();
        const home=spawn?-1:nav!.grid.nearest(post,undefined,.5);
        if(home>=0&&!rival){
          const candidate=nav!.grid.spot(home);
          if(Math.hypot(candidate.x-at.x,candidate.z-at.z)>2&&nav!.hidden(to,candidate))spawn=candidate;
        }
      }
      if(spawn){
        at.set(spawn.x,ctx.ground(spawn.x,spawn.z),spawn.z);path=target=undefined;remaining=Infinity;stalled=retried=0;relocations++;
        nav!.forget(p);
      }
    }
    const recovery=stalled>=4?2:stalled>=2?1:0;
    if(retry<=0&&(!path?.length||!target||Math.hypot(target.x-to.x,target.z-to.z)>3||recovery>retried)){
      const next=nav!.hunt(p,at,to,range-1,post.hunt||alert?undefined:post,recovery>1||!path?.length?end:undefined);
      if(next!==null){
        retried=recovery;
        path=next;end=path?.at(-1);target={...to};retry=path?.length ? .35 : .55;
      }
    }
    if(path?.length){
      const x=at.x,z=at.z;
      if(nav!.advance(at,path,dt,3.6)){
        const next=path[0],left=Math.hypot(next.x-at.x,next.z-at.z);
        if(next!==waypoint){waypoint=next;remaining=Infinity;}
        if(left<remaining-.12){remaining=left;stalled=retried=0;}
        p.root.rotation.y=Math.atan2(at.x-x,at.z-z);p.pose="runGun";p.gesture=undefined;return true;
      }
    }
    p.root.rotation.y=Math.atan2(to.x-at.x,to.z-at.z);p.pose="aim";p.gesture="rifleAim";
    return hit;
  }
  function update(ctx:CampaignContext,dt:number,active:boolean,alert:boolean,blocked:(x:number,z:number,r:number,y?:number)=>boolean) {
    const air=ctx.raidTargets;
    marker.visible=(rival?active&&(canFire||p.health<max):!!air&&active)&&p.health>0;
    const at=p.root.position;
    const hit=p.health<lastHealth;
    if(p.health!==lastHealth){
      if(!rival){ctx.state.steps[post.key]=p.health;ctx.save();}
      lastHealth=p.health;
    }
    if(!p.health){
      if(raidFall)startRaidBody(p,at.x-(air?.eye.x??ctx.player.x),at.z-(air?.eye.z??ctx.player.z));
      nav?.forget(p);p.pose="ko";p.gesture=undefined;return false;
    }
    if(p.actor && held!==p.actor){p.actor.hold(raidCarbine());held=p.actor;}
    if(!active){sight=0;goal=undefined;canFire=false;threatening=false;windup=0;p.pose="idle";p.gesture="rifleAim";return false;}
    if(nav)return pursue(dt,alert,hit);
    const dx=ctx.player.x-at.x,dz=ctx.player.z-at.z,r=Math.hypot(dx,dz)||1;
    // `push` metres toward the player (negative backs off), and a few to one side.
    const move=(push:number)=>{
      const side=(Math.random()<.5?-1:1)*(2.5+Math.random()*2);
      const x=at.x-dz/r*side+dx/r*push,z=at.z+dx/r*side+dz/r*push;
      if(mobile&&(post.hunt||Math.hypot(x-post.x,z-post.z)<14)&&!blocked(x,z,.35)&&Math.abs(ctx.ground(x,z)-at.y)<.5)goal={x,z};
    };
    wait-=dt;
    if(shelter>0){
      shelter-=dt;p.pose="duck";p.gesture=undefined;
      if(shelter<=0){goal=post;leavingCover=true;}
      return true;
    }
    if(hit){stagger=.4;move(r<7?-2:0);}
    if(stagger>0){stagger-=dt;recoil=0;p.pose="duck";p.gesture=undefined;return true;}
    if(recoil>0){ // let the shot be seen, then get his head down or find a new angle
      recoil-=dt;
      if(recoil<=0){
        if(post.cover&&Math.hypot(at.x-post.x,at.z-post.z)<7&&!leavingCover)goal=post.cover;
        else if(Math.random()<.5)down=.8+Math.random()*.9;else move(r>16?2:r<6?-2:0);
        leavingCover=false;
      }
      return true;
    }
    if(goal){
      const gx=goal.x-at.x,gz=goal.z-at.z,g=Math.hypot(gx,gz),step=Math.min(g,dt*3.6);
      // Stop at a wall, and at anything that would lift him onto a roof or drop him off a deck.
      if(g<.2||blocked(at.x+gx/g*.5,at.z+gz/g*.5,.3)||Math.abs(ctx.ground(at.x+gx/g*step,at.z+gz/g*step)-at.y)>.5){
        if(goal===post.cover&&g<.2){shelter=1.1;p.pose="duck";p.gesture=undefined;goal=undefined;return true;}
        goal=undefined;wait=Math.max(wait,.4);
      }
      else{
        at.x+=gx/g*step;at.z+=gz/g*step;at.y=ctx.ground(at.x,at.z);
        p.root.rotation.y=Math.atan2(gx,gz);p.pose="runGun";p.gesture=undefined;return true;
      }
    }
    const dayHour=((ctx.state.minutes+372)/60)%24;
    const range=air?105:alert?70:post.height?70:dayHour<6||dayHour>=19?20:40;
    const cone=Math.cos(p.root.rotation.y)*dz+Math.sin(p.root.rotation.y)*dx;
    let sees=r<range&&(alert||cone>r*.5||hit);
    const playerY=air?.eye.y??ctx.ground(ctx.player.x,ctx.player.z)+(ctx.raidTargetHeight?.()??1.25);
    if(sees){
      for(let d=1.25;d<r-.4;d+=1.3){
        const x=at.x+dx*d/r,z=at.z+dz*d/r,y=at.y+1.35+(playerY-at.y-1.35)*d/r;
        if(y>ctx.ground(x,z)+3.3)continue;
        if(blocked(x,z,.04,y)){sees=false;break;}
      }
    }
    sight=sees?sight+dt:0;
    if(!sees){
      // Lost sight of him: after a few seconds he goes looking.
      lost+=dt;if(alert&&lost>1.5){lost=0;move(post.hunt?6:4);}
      return hit;
    }
    lost=0;
    if(!alert&&!hit&&sight<.45)return hit;
    p.root.rotation.y=Math.atan2(dx,dz);
    if(down>0){
      down-=dt;p.pose="duck";p.gesture=undefined;
      if(down<=0)wait=Math.max(wait,.4); // up, a beat to aim, then the shot
      return true;
    }
    if(post.hunt&&r>12&&wait>.6&&!goal&&Math.random()<dt*1.5)move(5); // close in between shots
    p.pose="aim";p.gesture="rifleAim";
    if(air&&!guard.aimToken){p.pose="cover";p.gesture=undefined;return true;}
    if(wait<=0){
      wait=(air?3.4:post.boss?1.1:1.7)+(post.x%1)*.3;
      const aim=(!ctx.state.flags.rivalAssault||Math.random()>(ctx.state.flags.rivalSix ? .65 : .53))&&Math.random()<Math.max(.14,.72-r*.012);
      let to={x:ctx.player.x+(aim?0:2.7),y:playerY+(aim?0:.8),z:ctx.player.z+(aim?0:1.4)};
      if(air && !ctx.state.flags.raidVanHit){
        to=air.van;ctx.state.flags.raidVanHit=true;
        ctx.say("Pinho","Fire from the yard! Down in the back!","POLICE");
        ctx.say("Van driver","My windscreen! We’re still here, Coronel.","POLICE");
      }else if(air){
        const officer=air.officerHit?.();
        if(officer)to=officer;
        else if(Math.random()<.6)to=air.van;
        else if(aim)air.hit();
      }
      ctx.incoming?.({x:at.x+Math.sin(p.root.rotation.y)*.48,y:at.y+1.37,z:at.z+Math.cos(p.root.rotation.y)*.48},to);
      if(aim&&!air)ctx.hurt?.(post.boss?12:5);
      p.pose="fire";p.gesture="rifleFire";
      recoil=.3;
    }
    return true;
  }
  const guard={p,post,update,aimToken:0,openingAccuracy:1,bankedShots:0,decoys:[] as CastPerson[],recover:undefined as (()=>Spot|undefined)|undefined,
    get shots(){return shots;},get hits(){return hits;},get stalls(){return stalls;},get stalled(){return stalled;},
    get canFire(){return canFire&&(ctx.state.track!=="gang"||wait<=tuning.windup&&stagger<=0);},get threatening(){return threatening;},get relocations(){return relocations;},dispose(){nav?.forget(p);standing.delete(guard);p.dispose();}};
  standing.add(guard);
  return guard;
}

export function clearGuards(group:ReturnType<typeof makeGuard>[]) {
  for(const g of group.splice(0))g.dispose();
}
