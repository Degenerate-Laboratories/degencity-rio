// Combatants use the same cast, hit zones and injury system as street actors.
// All timers and damage here are game tuning for the fictional compound.
import { CastPerson } from "../client/cast-person";
import { createWeaponArt } from "../gyms/combat/weapon-art";
import type { CampaignContext, Place } from "./types";

export type GuardPost = Place & { skin:string; key:string; yaw:number; height?:number; boss?:boolean };
const standing=new Set<{p:CastPerson;post:GuardPost}>();
/** Playtest: put down the gunmen near the player. The boss is left until his crew has gone, then brought to yielding. */
export function dropGuards(x:number,z:number){
  const near=[...standing].filter(g=>g.p.health>0&&Math.hypot(g.post.x-x,g.post.z-z)<120);
  const crew=near.filter(g=>!g.post.boss);
  for(const g of crew.length?crew:near)g.p.health=g.post.boss?100:0;
  return near.length>0;
}
export function makeGuard(ctx:CampaignContext,post:GuardPost) {
  const p=new CastPerson(post.skin,"coruja",ctx.scene,post.x*.31);
  p.root.position.set(post.x,ctx.ground(post.x,post.z)+(post.height??0),post.z);
  p.root.rotation.y=post.yaw;p.gesture="rifleAim";
  const max=post.boss?600:100;
  p.health=Math.max(0,Math.min(max,ctx.state.steps[post.key]??max));
  if(!p.health)p.pose="ko";
  let lastHealth=p.health, sight=0, wait=.7+Math.abs(post.x%3)*.27;
  let held:typeof p.actor;
  function update(ctx:CampaignContext,dt:number,active:boolean,alert:boolean,blocked:(x:number,z:number,r:number)=>boolean) {
    const at=p.root.position;
    const hit=p.health<lastHealth;
    if(p.health!==lastHealth){
      ctx.state.steps[post.key]=p.health;
      lastHealth=p.health;ctx.save();
    }
    if(!p.health){p.pose="ko";p.gesture=undefined;return false;}
    if(p.actor && held!==p.actor){p.actor.hold(createWeaponArt("carbine"));held=p.actor;}
    if(!active){sight=0;p.pose="idle";p.gesture="rifleAim";return false;}
    const dx=ctx.player.x-at.x,dz=ctx.player.z-at.z,r=Math.hypot(dx,dz);
    const dayHour=((ctx.state.minutes+372)/60)%24;
    const range=alert?50:post.height?70:dayHour<6||dayHour>=19?20:40;
    const cone=Math.cos(p.root.rotation.y)*dz+Math.sin(p.root.rotation.y)*dx;
    let sees=r<range&&(alert||cone>r*.5||hit);
    const playerY=ctx.ground(ctx.player.x,ctx.player.z)+1.25;
    if(sees){
      for(let d=1.25;d<r-.4;d+=1.3){
        if(at.y+1.35+(playerY-at.y-1.35)*d/r>ctx.ground(at.x+dx*d/r,at.z+dz*d/r)+3.3)continue;
        if(blocked(at.x+dx*d/r,at.z+dz*d/r,.04)){sees=false;break;}
      }
    }
    sight=sees?sight+dt:0;
    if(!sees || (!alert&&!hit&&sight<.45))return hit;
    p.root.rotation.y=Math.atan2(dx,dz);
    wait-=dt;p.pose="aim";p.gesture="rifleAim";
    if(wait<=0){
      wait=(post.boss?1.5:2.75)+(post.x%1)*.3;
      const aim=(!ctx.state.flags.rivalAssault||Math.random()>(ctx.state.flags.rivalSix ? .65 : .53))&&Math.random()<Math.max(.14,.72-r*.012);
      const to={x:ctx.player.x+(aim?0:2.7),y:playerY+(aim?0:.8),z:ctx.player.z+(aim?0:1.4)};
      ctx.incoming?.({x:at.x+Math.sin(p.root.rotation.y)*.48,y:at.y+1.37,z:at.z+Math.cos(p.root.rotation.y)*.48},to);
      if(aim)ctx.hurt?.(post.boss?12:5);
      p.pose="fire";p.gesture="rifleFire";
    }
    return true;
  }
  const guard={p,post,update,dispose(){standing.delete(guard);p.dispose();}};
  standing.add(guard);
  return guard;
}

export function clearGuards(group:ReturnType<typeof makeGuard>[]) {
  for(const g of group.splice(0))g.dispose();
}
