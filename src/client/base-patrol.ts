// The base response belongs to the stand. These actors use the street cast
// renderer and injury system, but never occupy civilian walking routes.
import * as T from "three/webgpu";
import {CastPerson} from "./cast-person";
import {exhibit} from "../campaign/evidence-art";
import {raidTank} from "../campaign/raid-art";
import type {Stand} from "../world/aircraft-stands";
import {dimensions} from "../world/traffic-fleet";
import {contactShadow} from "../world/traffic-art";
import {bay,brisa} from "../world/runways";
import {runwayPursuit} from "./runway-pursuit";

type Point={x:number;y:number;z:number};
type Unit="tanque"|"viatura"|"blindado";
type Lane=[Unit,number,number,number,number];
// Local parking bays and the ends of their short response lanes.
// Keep the entrance corridor and both sides of the boarding ring open.
const lanes:Lane[]=[
  ["tanque",-22,-28,-22,-14],["tanque",9,-36,9,-24],
  ["viatura",-27,13,-27,3],["viatura",-16,13,-16,3],
  ["blindado",17,10,7,10]
];
const beats=[
  [-30,-7,-30,-7],[-30,.6,-30,.6],[-27,-19,-27,-9],[-19,-8,-12,-8],
  [-9,3,-9,10],[-13,-16,-13,-33],[6,-14,6,-26],[8,-6,8,-6],
  [-8,-33,0,-33],[-7,-11,-7,-18],[22,-37,22,-30],[-20,14,-20,5]
];

export function basePatrol(site:Stand,ground:(x:number,z:number)=>number){
  const art=exhibit(),group=art.root;
  group.name=site.name+" · Patrol";
  group.position.set(site.x,0,site.z);
  const floor=(x:number,z:number)=>ground(site.x+x,site.z+z);
  const lights=[0xf63433,0x388bfd].map(color=>new T.MeshBasicMaterial({color,toneMapped:false}));
  const lens=new T.BoxGeometry(.46,.135,.23);
  const ink=contactShadow(),shade=new T.MeshBasicMaterial({map:ink,transparent:true,depthWrite:false,toneMapped:false});
  const patch=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  // Both tracked vehicles share the existing campaign model and materials.
  const tank=raidTank();
  const vehicles=lanes.map(([kind,x,z,tx,tz])=>{
    const heavy=kind==="tanque",van=kind==="blindado";
    const model=heavy?tank.root.clone():art.vehicle(kind,van?0x223b51:0xe3e6e7);
    if(heavy)group.add(model);
    model.name=site.name+" · "+kind;
    model.visible=false;
    const {width,length,height}=heavy?{width:2.88,length:6.1,height:2.34}:dimensions[kind];
    const shadow=new T.Mesh(patch,shade);
    shadow.position.y=.048;shadow.scale.set(width*1.69,1,length*1.31);model.add(shadow);
    const dx=tx-x,dz=tz-z,span=Math.hypot(dx,dz);
    model.position.set(x,floor(x,z),z);model.rotation.y=Math.atan2(dx,dz);
    const lamps:T.Mesh[]=[];
    if(!heavy){
      for(const side of [-1,1]){
        const sign=art.sign((width*.5+.068)*side,van?.96:.66,0,van?2.1:1.78,.32,"D O P A","#183851","#eee9d8");
        sign.rotation.y=side*Math.PI/2;model.add(sign);
        const lamp=new T.Mesh(lens,lights[lamps.length]);
        lamp.position.set(side*.246,height+.06,.05);model.add(lamp);lamps.push(lamp);
      }
    }
    const hw=(dx?length:width)*.5,hd=(dx?width:length)*.5;
    return {model,heavy,lamps,height,hw,hd,x,z,dx,dz,span,travel:0};
  });
  const officers=beats.map(([x,z,tx,tz],i)=>{
    const id=(i<4?"police-":"army-")+(i%2+1);
    const actor=new CastPerson(id,"officer",group,i+13);
    actor.root.position.set(x,floor(x,z),z);
    actor.root.rotation.y=-Math.PI/2;
    return {actor,x,z,tx,tz,back:false,wait:i*.12,hold:0};
  });
  function blocked(x:number,z:number,r:number,skip?:typeof vehicles[number]){
    for(const v of vehicles){
      if(v===skip||!v.model.visible)continue;
      const p=v.model.position;
      if(Math.abs(p.x-x)<v.hw+r&&Math.abs(p.z-z)<v.hd+r)return true;
    }
    return false;
  }
  // Patrol only uses the open apron. Reserve the occupied stand and its
  // wings, the gatehouses, the adjoining service buildings and the fences.
  function closed(x:number,z:number,skip?:typeof vehicles[number]){
    return x< -30.5||x>24||z< -42||z>17||(x>9.2&&z> -28&&z<6.6)||
      (Math.abs(x)<1.5&&Math.abs(z)<7)||(Math.abs(x)<6&&Math.abs(z-.47*Math.abs(x))<1.9)||
      blocked(x,z,.44,skip);
  }
  // Alternate responders so both the moving vehicles and the cast get a turn.
  const order=officers.flatMap((guard,i)=>{
    const vehicle=i%2===0?vehicles[i/2]:undefined;
    const unit={guard,vehicle:undefined};
    return vehicle?[unit,{guard:undefined,vehicle}]:[unit];
  });
  let departure:ReturnType<typeof runwayPursuit>|undefined;
  function lightsAndBodies(dt:number,alert:boolean){
    clock+=dt;
    for(const v of vehicles){
      // The shared traffic model arrives asynchronously. Never create an
      // invisible barrier if the player approaches before the body loads.
      v.model.visible=v.heavy||v.model.children.some(child=>child.castShadow);
      v.lamps.forEach((lamp,i)=>{lamp.visible=!alert||i===Math.floor(clock*4)%2;});
    }
  }
  let clock=0,cooldown=.84,turn=0;
  function update(dt:number,p:Point,alert:boolean,fire:(from:Point,vehicle:boolean)=>void){
    if(departure){departure.dispose();departure=undefined;}
    lightsAndBodies(dt,alert);
    const px=p.x-site.x,pz=p.z-site.z;
    for(const v of vehicles){
      const distance=T.MathUtils.clamp(v.travel+dt*(alert?1:-1)*(v.heavy?3.2:5.6),0,v.span);
      const x=v.x+v.dx*distance/v.span,z=v.z+v.dz*distance/v.span;
      if(distance!==v.travel&&(Math.abs(x-px)>v.hw+2.7||Math.abs(z-pz)>v.hd+2.7)){
        v.travel=distance;v.model.position.set(x,floor(x,z),z);
      }
    }
    for(const [i,g] of officers.entries()){
      const a=g.actor,at=a.root.position;
      if(a.health<=0||a.flinch>0)continue;
      g.hold-=dt;g.wait-=dt;
      const x=alert?px:g.back?g.x:g.tx,z=alert?pz:g.back?g.z:g.tz;
      const dx=x-at.x,dz=z-at.z,d=Math.hypot(dx,dz);
      if(!alert&&d<.15&&g.wait<=0){g.back=!g.back;g.wait=1.1+i*.14;}
      const moving=alert?d>4+i%5&&g.hold<=0:d>.15&&g.wait<=0;
      const speed=alert?3.3+i%4*.29:1.27;
      const step=moving?Math.min(1,speed*dt/d):0;
      let sx=dx*step,sz=dz*step;
      if(moving){
        if(closed(at.x+sx,at.z))sx=0;
        if(closed(at.x+sx,at.z+sz))sz=0;
        // Keep independently animated neighbours from stacking into one rig.
        for(const other of officers){
          if(g===other||other.actor.health<=0)continue;
          const q=other.actor.root.position,ax=at.x-q.x,az=at.z-q.z;
          if((ax+sx)**2+(az+sz)**2<.9&&ax*sx+az*sz<0){sx=sz=0;break;}
        }
      }
      const walk=sx!==0||sz!==0;
      if(walk)at.set(at.x+sx,floor(at.x+sx,at.z+sz),at.z+sz);
      const yaw=walk?Math.atan2(sx,sz):alert?Math.atan2(dx,dz):-Math.PI/2+.39*Math.sin(clock*.86+i);
      const delta=yaw-a.root.rotation.y;
      a.root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*10));
      a.pose=g.hold>0?"fire":walk?(alert?"jog":"walk"):alert?"aim":"idle";
      a.speed=walk?speed/(alert?3.1:1.4):1;
    }

    // One shared arcade damage cadence, regardless of the number of units.
    if(!alert){cooldown=.84;return;}
    cooldown-=dt;
    if(cooldown>0)return;
    for(let tries=0;tries<order.length;tries++){
      const {vehicle:v,guard:g}=order[turn++%order.length];
      if(v?!v.model.visible:g.actor.health<=0||g.actor.flinch>0)continue;
      const at=v?v.model.position:g.actor.root.position;
      const dx=px-at.x,dz=pz-at.z,d=Math.hypot(dx,dz);
      if(d>39)continue;
      let clear=true;
      for(let n=1;n<d-.8;n+=.7){
        if(closed(at.x+dx*n/d,at.z+dz*n/d,v)){clear=false;break;}
      }
      if(!clear)continue;
      if(g){g.hold=.34;g.actor.pose="fire";g.actor.root.rotation.y=Math.atan2(dx,dz);}
      fire({x:site.x+at.x,y:at.y+(v?v.height*.87:1.39),z:site.z+at.z},!!v);
      cooldown=.62;return;
    }
    cooldown=.16;
  }
  return {
    group,update,
    pursue(dt:number,p:Point,hit:(amount:number)=>void){
      if(site.kind==="azul")return true;
      lightsAndBodies(dt,true);
      departure??=runwayPursuit(group,site.kind==="brisa"?brisa:bay,officers,vehicles);
      return departure.update(dt,p,hit);
    },
    blocks:(x:number,z:number,r:number)=>!departure&&blocked(x-site.x,z-site.z,r),
    dispose(){
      departure?.dispose();
      for(const g of officers)g.actor.dispose();
      tank.dispose();patch.dispose();ink.dispose();shade.dispose();
      lens.dispose();for(const light of lights)light.dispose();art.dispose();
    }
  };
}
