import type {Object3D,Scene} from "three/webgpu";
import type {CastPerson} from "./cast-person";

export const raidBodyLimit=12, raidBodyLife=20, raidFlinchTime=.72;
type Surface=(x:number,z:number)=>number;
type Weapon={root:Object3D;dispose():void};
type Direction={x:number;z:number};
const impulse={
  round:{speed:1.6,lift:0},mounted:{speed:2.7,lift:0},
  blast:{speed:6.4,lift:3.4},vehicle:{speed:4.6,lift:1.6},
};
type Source=keyof typeof impulse;
type Actor=NonNullable<CastPerson["actor"]>;
type FallSite={
  scene:Scene;
  ground:Surface;
  blocked?:(x:number,z:number,r:number,y?:number)=>boolean;
  roof?:Surface;
  edge?:Direction;
  weapon?:Weapon;
  scope?:symbol;
};
type Fall={
  person:CastPerson;
  site:FallSite;
  age:number;
  moving:boolean;
  vx:number;
  vy:number;
  vz:number;
  restY:number;
  weaponY:number;
  weaponVy:number;
  sampledActor?:Actor;
  sampledFall?:number;
};
const fields=new WeakMap<Scene,Fall[]>();
const sites=new WeakMap<CastPerson,FallSite>();
// The pickup camera pauses street physics. Walkers from the city and the
// scripted roadside cast need the same fall, retry scope and disposal budget.
export const convoyFalls=new WeakMap<Object3D,FallSite>();
const bystanders=new Set(["street","promenade","resident","district"]);
const extras=new Set(["plaza","spectator","sunbather"]);
export function raidBystander(p:CastPerson,convoy:boolean){
  if(!p.visible||p.hideBody||!p.damageable||p.raidSide==="ally"||(p.ped?.spawn.look??0)<0)return false;
  // The pickup is a cinematic camera. Its renderer culls ambient extras
  // without rigs, except those in the two batches that draw during a shot.
  if(convoy&&!p.actor?.root.visible&&!p.raidDetail&&!p.crowdLod)return false;
  return bystanders.has(p.kind)||convoy&&extras.has(p.kind);
}
const bodies=new WeakMap<CastPerson,Fall>();
const motion=new WeakMap<CastPerson,Direction>();
let hitKey=0;

export function armRaidBody(person:CastPerson,site:FallSite){
  sites.set(person,site);
  if(site.weapon)person.noDrop=true;
}

/** Velocity of a vehicle-mounted fighter before the fall. The fall itself uses world coordinates. */
export function carryRaidBody(person:CastPerson,velocity:Direction){
  motion.set(person,velocity);
}

export function hasRaidBody(person:CastPerson){return bodies.has(person);}

export function forgetRaidBody(person:CastPerson){
  sites.get(person)?.weapon?.dispose();
  sites.delete(person);
  motion.delete(person);
  const body=bodies.get(person);
  if(!body)return;
  const list=fields.get(body.site.scene)!;
  list.splice(list.indexOf(body),1);
  bodies.delete(person);
}

export function clearRaidBodies(scene:Scene,scope?:symbol){
  const list=fields.get(scene);
  if(!list)return;
  for(let i=list.length-1;i>=0;i--)if(!scope||list[i].site.scope===scope)list[i].person.dispose();
}

function support(site:FallSite,x:number,z:number,y:number){
  const roof=site.roof?.(x,z)??-Infinity;
  return Math.max(site.ground(x,z),roof<=y+.32?roof:-Infinity);
}

export function raidDropHeight(person:CastPerson,x:number,z:number,y:number){
  const site=sites.get(person);
  return site?support(site,x,z,y):y;
}

export function startRaidBody(person:CastPerson,dx?:number,dz?:number,source:Source="round"){
  const site=sites.get(person);
  if(!site||bodies.has(person)||!person.root.visible||!person.root.parent)return;
  const {root}=person,{scene,edge,weapon}=site;
  if(root.parent!==scene)scene.attach(root);
  const at=root.position;
  let heading=dx===undefined||dz===undefined||Math.hypot(dx,dz)<.01?root.rotation.y+Math.PI:Math.atan2(dx,dz);
  const {speed,lift}=impulse[source];
  let vx=Math.sin(heading)*speed,vz=Math.cos(heading)*speed;
  const roof=site.roof?.(at.x,at.z)??-Infinity;
  if(edge&&Math.abs(at.y-roof)<.32){
    // When the round pushes into the roof, let the crumpling fighter topple back over the nearby lip.
    if(vx*edge.x+vz*edge.z<speed*.6){vx=edge.x*speed;vz=edge.z*speed;}
    vx*=1.9;vz*=1.9;
  }
  const carry=motion.get(person);
  if(carry){vx+=carry.x*.42;vz+=carry.z*.42;}
  if(Math.hypot(vx,vz)>.01)heading=Math.atan2(vx,vz);
  person.fallToward=heading;
  person.fall=0;
  person.pose="ko";
  person.gesture=undefined;
  person.flinch=0;
  person.raidFallback=true;
  person.raidDetail=true;
  if(person.ped?.state==="walk"){
    // Release its street slot on the first tick after the camera hands back.
    person.ped.state="gone";person.ped.makeRagdoll=undefined;
    person.ped=undefined;
  }
  if(person.raidMarker)person.raidMarker.visible=false;
  // The baked knockout falls backwards along local -Z.
  root.rotation.set(0,heading+Math.PI,0,"YXZ");
  let weaponY=0;
  if(weapon){
    scene.attach(weapon.root);
    const dropped=weapon.root.position;
    weaponY=support(site,dropped.x,dropped.z,dropped.y)+.16;
  }
  let list=fields.get(scene);
  if(!list)fields.set(scene,list=[]);
  if(list.length===raidBodyLimit)list[0].person.dispose();
  const body:Fall={person,site,age:0,moving:true,vx,vy:lift+(carry ? .9 : 0),vz,
    restY:at.y,weaponY,weaponVy:0};
  bodies.set(person,body);
  list.push(body);
}

/** Shared by the sidearm, door gun and scripted raid damage. Undefined leaves the street hit path in charge. */
export function hitRaidBody(person:CastPerson,dx:number,dz:number,amount:number,source:Source="round"){
  if(!sites.has(person))return;
  if(person.health<=0)return false;
  person.health=Math.max(0,person.health-amount);
  if(person.health>0){
    person.react={clip:"hit2",key:++hitKey};
    person.flinch=raidFlinchTime;
    return false;
  }
  startRaidBody(person,dx,dz,source);
  return true;
}

export function poseRaidBody(person:CastPerson,actor:Actor,knockout:boolean){
  const body=bodies.get(person)!;
  if(body.sampledActor===actor&&body.sampledFall===person.fall)return;
  // The last sample wraps to the standing frame. Hold the preceding prone sample.
  if(knockout)actor.poseAt("ko",2.1*person.fall);
  else actor.poseAt("idle",0);
  body.sampledActor=actor;body.sampledFall=person.fall;
}

/** A round landing near a body can jolt it once it has hit the ground. */
export function nudgeRaidBody(person:CastPerson,at:{x:number;y:number;z:number},dir:Direction){
  const body=bodies.get(person);
  if(!body||body.moving||body.age>raidBodyLife-2)return;
  const {x,y,z}=person.root.position,heading=person.fallToward!;
  if(Math.hypot(at.x-x-.65*Math.sin(heading),at.y-y-.2,at.z-z-.65*Math.cos(heading))>1.15)return;
  body.vx=dir.x*1.15;
  body.vz=dir.z*1.15;
  body.vy=.25;
  body.moving=true;
}

function stepFall(body:Fall,dt:number){
  const {person,site}=body,{position:at,rotation}=person.root;
  const x=at.x+body.vx*dt,z=at.z+body.vz*dt;
  let floor=support(site,x,z,at.y);
  if(floor>at.y+.35||at.y<floor+.5&&site.blocked?.(x,z,.18,at.y+.45)&&!site.blocked(at.x,at.z,.18,at.y+.45)){
    body.vx=body.vz=0;
    floor=support(site,at.x,at.z,at.y);
  }else{at.x=x;at.z=z;}
  body.vy-=16*dt;
  at.y+=body.vy*dt;
  if(at.y<=floor && body.vy<=0){
    at.y=floor;
    body.vy=0;
    const onRoof=floor>site.ground(at.x,at.z)+.7;
    const drag=Math.exp(-(onRoof?1.0:6.5)*dt);
    body.vx*=drag;body.vz*=drag;
    const roll=Math.atan2(Math.sin(rotation.z),Math.cos(rotation.z));
    rotation.z=roll*(1-Math.min(1,dt*14));
    if(person.fall===1&&Math.hypot(body.vx,body.vz)<.14&&Math.abs(rotation.z)<.05){
      rotation.z=0;body.moving=false;body.restY=at.y;
    }
  }else if(body.vy<-2){
    rotation.z+=dt*Math.min(9,-body.vy*.8);
  }
}

export function stepRaidBodies(scene:Scene,dt:number){
  const list=fields.get(scene);
  if(!list)return;
  for(let i=list.length-1;i>=0;i--){
    const body=list[i],{person,site:{weapon}}=body;
    body.age+=dt;
    if(body.age>=raidBodyLife){person.dispose();continue;}
    person.fall=Math.min(1,body.age/.72);
    if(body.moving&&dt>0){
      // Substeps keep the landing stable at low frame rates.
      const count=Math.ceil(dt*60),step=dt/count;
      for(let n=0;n<count&&body.moving;n++)stepFall(body,step);
    }else if(body.age>raidBodyLife-2){
      person.root.position.y=body.restY-.75*(body.age-raidBodyLife+2);
    }
    if(weapon&&weapon.root.position.y>body.weaponY){
      const root=weapon.root;
      body.weaponVy-=16*dt;
      root.position.y=Math.max(body.weaponY,root.position.y+body.weaponVy*dt);
      root.rotation.z=Math.min(Math.PI/2,root.rotation.z+dt*5);
    }
  }
}
