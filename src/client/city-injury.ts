import * as T from "three/webgpu";
import RAPIER from "@dimforge/rapier3d-compat";
import {BODY, GROUND, WALL, PROP, groups} from "../drive/math";
import {CastRagdoll} from "./cast-ragdoll";
import {dimensions} from "../world/traffic-fleet";
import type {TrafficCar} from "../world/traffic";
import type {CityDrive} from "../drive/city";
import {people,type CastPerson} from "./cast-person";
import {armRaidBody,clearRaidBodies,convoyFalls,hasRaidBody,hitRaidBody,nudgeRaidBody,raidBystander} from "./raid-body";
import {boxer} from "../drive/street";
import {loadModel} from "../gyms/combat/assets";
import {DestructibleBody,injuryRoles} from "../gyms/combat/destruction";
import {addBindAttribute} from "../gyms/combat/wounds/field";
import {loadInterior} from "../gyms/combat/wounds/interior";
import {WorkshopEffects} from "../gyms/combat/workshop-fx";
import type {V3} from "../gyms/combat/sim";
import type {SolidHit} from "../gyms/combat/wounds/solids";

interface Hit {local:T.Vector3;dir:T.Vector3;amount:number;blade:boolean}
/**
 * A fist: `quiet` frightens no one else and leaves the one hit to the street's own answer; `blunt` bruises, never cuts.
 * `zone` and `strike` (the player's jab, cross, hookL, hookR or upper) pick how it is taken;
 * `blocked` comes back true when the one hit covered up in time.
 */
export interface Blow {quiet?:boolean;blunt?:boolean;vehicle?:boolean;zone?:"head"|"body";strike?:string;blocked?:boolean}
/** Crowd reaction clips' lengths in seconds (bake-crowd-clips). */
const reactions:Record<string,number>={headL:1.23,headR:1.17,headS:1.23,headBig:1.53,gut:1.2,gutBig:1.4,body:1.6,kidney:1.13,liver:2.8,blockHigh:.95,blockBody:.85};
const v=new T.Vector3(), point=new T.Vector3(), along=new T.Vector3();
const endRoles=["chest","neck",null,"leftLowerArm","leftHand","rightLowerArm","rightHand","leftLowerLeg","leftFoot","rightLowerLeg","rightFoot"];
const rad=[.2,.21,.15,.09,.085,.09,.085,.12,.1,.12,.1];
/** Damage taken where a shot lands, by injury role: a head shot kills, a limb only wounds. */
const zone=[1,1.3,4,.6,.5,.6,.5,.7,.6,.7,.6];
const rot=new T.Quaternion();
interface Piece {frame:T.Object3D;bone:T.Object3D;body:RAPIER.RigidBody;borrowed:boolean}

export class CityInjury {
  body?:DestructibleBody;
  cinematic=false;
  readonly pending:Hit[]=[];
  private pieces=new Map<string,Piece>();
  private damage=new Float32Array(injuryRoles.length);
  constructor(readonly person:CastPerson,private scene:T.Scene,private drive:CityDrive,private organs:T.Object3D,private fx:WorkshopEffects){}
  private link(at:T.Vector3) {
    const actor=this.person.actor!;
    let best=Infinity,index=1;
    for(const [i,role] of injuryRoles.entries()){
      const bone=actor.bone(role);if(!bone)continue;
      const a=bone.getWorldPosition(v),end=endRoles[i] && actor.bone(endRoles[i]!);
      const b=end?end.getWorldPosition(along):along.copy(a).add(new T.Vector3(0,.12,0));
      const distance=new T.Line3(a,b).closestPointToPoint(at,true,point).distanceTo(at)-rad[i]*.45;
      if(distance<best){best=distance;index=i;}
    }
    return index;
  }
  /** Locate the three costume marks in the actor's moving frame, including
   * when a preview starts on the floor. Keep the authored fall in charge. */
  private filmFrame(body:DestructibleBody,film:NonNullable<CastPerson["filmImpacts"]>){
    this.cinematic=true;
    const {time,cues}=film;
    if(body.wounds && time<cues[body.wounds-1]){
      this.fx.streams.release(body);body.reset();
    }
    if(body.wounds>=cues.length||time<cues[body.wounds])return;
    const rig=this.person.actor!;
    // A direct preview can start on a posed rig before the first render.
    rig.root.updateMatrixWorld(true);
    const joint=(name:string)=>rig.bone(name)!.getWorldPosition(new T.Vector3());
    const base=joint("hips"),top=joint("neck");
    const across=joint("leftUpperArm").sub(joint("rightUpperArm")).normalize();
    const front=across.clone().cross(top.clone().sub(base)).normalize();
    const dir=front.clone().negate();
    while(body.wounds<cues.length&&time>=cues[body.wounds]){
      const i=body.wounds,live=time-cues[i]<.25;
      const at=base.clone().lerp(top,[.72,.69,.33][i]).addScaledVector(across,[-.107,.115,.012][i]);
      body.impact(1,at,dir,32,false,false,live);
      if(live)this.fx.impact(at.addScaledVector(front,.16),front,false,true);
    }
  }
  update(dt:number) {
    const actor=this.person.actor;
    if(!actor || !this.person.visible)return;
    if(!this.body){
      actor.root.traverse(n=>{const m=n as T.SkinnedMesh;if(m.isSkinnedMesh)addBindAttribute(m);});
      this.body=new DestructibleBody({root:actor.root,id:"street-"+actor.id,street:true,organs:this.organs,targetBone:actor.bone,
        sourceBone:role=>this.pieces.get(role)?.frame ?? actor.bone(role)});
    }
    if(this.person.filmImpacts)this.filmFrame(this.body,this.person.filmImpacts);
    for(const h of this.pending.splice(0)){
      const world=h.local.clone().applyMatrix4(this.person.worldMatrix),dir=h.dir.clone().transformDirection(this.person.worldMatrix);
      const i=this.link(world),role=injuryRoles[i],bone=actor.bone(role)!;
      this.damage[i]+=h.amount;
      const sever=i>0 && this.damage[i]>=(i===1?180:i===2?90:100) && !this.pieces.has(role);
      if(sever){
        const frame=new T.Object3D();
        frame.position.copy(bone.getWorldPosition(v));frame.quaternion.copy(bone.getWorldQuaternion(rot));
        frame.updateMatrixWorld();
        const borrowed=this.person.ragdoll?.detach(role);
        const body=borrowed??this.drive.sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...frame.position.toArray() as [number,number,number])
          .setRotation(frame.quaternion).setLinearDamping(.4).setAngularDamping(.9).setCcdEnabled(true));
        if(!borrowed)this.drive.sim.world.createCollider(RAPIER.ColliderDesc.ball(rad[i]).setCollisionGroups(groups(BODY,GROUND | WALL)),body);
        body.applyImpulse({x:dir.x*2*body.mass(),y:1.8*body.mass(),z:dir.z*2*body.mass()},true);this.pieces.set(role,{frame,bone,body,borrowed:!!borrowed});
      }
      this.body.impact(i,world,dir,h.amount,sever,h.blade);
    }
    for(const [role,{frame,bone,body,borrowed}] of this.pieces){
      // A severed piece rests on the city's ground wherever it lands, as ragdolls do (Street.step).
      // A piece borrowed from the ragdoll is one of its bodies, which Street.step keeps on the ground and may remove.
      if(!borrowed){
        const t=body.translation(),floor=this.drive.sim.street.floorAt(t.x,t.z,t.y);
        if(floor!==undefined && t.y<floor+.05){const s=body.linvel();body.setTranslation({x:t.x,y:floor+.05,z:t.z},true);body.setLinvel({x:s.x*.9,y:Math.max(0,s.y),z:s.z*.9},true);}
      }
      const at=borrowed?this.person.ragdoll?.partPose(role):{p:body.translation(),q:body.rotation()};
      if(!at)continue;
      frame.position.copy(at.p);frame.quaternion.copy(at.q);frame.updateMatrixWorld();
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(rot).invert().multiply(frame.quaternion));
    }
    this.body.followCuts();this.body.update(dt,this.drive.sim,this.scene,this.fx);
  }
  ownsPiece(handle:number){
    for(const piece of this.pieces.values())if(piece.body.handle===handle)return true;
    return false;
  }
  detachRig(){
    if(this.body){this.fx.streams.release(this.body);this.body.dispose();this.body=undefined;}
    for(const p of this.pieces.values())if(!p.borrowed)this.drive.sim.world.removeRigidBody(p.body);
    this.pieces.clear();
  }
  dispose(){
    this.detachRig();this.pending.length=0;
  }
}

export async function createCityInjuries(scene:T.Scene,drive:CityDrive,ground:(x:number,z:number,from:number)=>number,solid:(x:number,z:number,r:number)=>boolean, nearCars:(x:number,z:number,r:number)=>(TrafficCar & {velocity?:V3})[]){
  const [organs]=await Promise.all([loadModel("davi-organs"),loadInterior("davi")]);
  const collision=(ax:number,ay:number,az:number,bx:number,by:number,bz:number,out:SolidHit)=>{
    const dx=bx-ax,dy=by-ay,dz=bz-az,length=Math.hypot(dx,dy,dz);
    if(!length)return false;
    const ray=new RAPIER.Ray({x:ax,y:ay,z:az},{x:dx/length,y:dy/length,z:dz/length});
    const hit=drive.sim.world.castRayAndGetNormal(ray,length,true,undefined,groups(BODY,GROUND | WALL | PROP));
    if(hit){const at=ray.pointAt(hit.timeOfImpact);Object.assign(out,at,{nx:hit.normal.x,ny:hit.normal.y,nz:hit.normal.z,top:hit.normal.y>.55});return true;}
    if(!solid(bx,bz,.02) || solid(ax,az,.02))return false;
    const flat=Math.hypot(dx,dz)||1;
    Object.assign(out,{x:ax,y:ay,z:az,nx:-dx/flat,ny:0,nz:-dz/flat,top:false});return true;
  };
  const fx=new WorkshopEffects(scene,10,collision);
  const ray=new T.Ray(), segment=new T.Line3(),center=new T.Vector3(),onRay=new T.Vector3(),onBody=new T.Vector3();
  const street=drive.sim.street;
  const slabs:RAPIER.RigidBody[]=[];
  // Those a fist laid out: each falls with its clip, and the body takes over for the last of the drop (begun on the
  // ground, its limbs would sink into it and kick it over).
  const falling=new Map<CastPerson,number>();
  function recover(person:CastPerson){
    // The hospital can return just the player while the street keeps running.
    // Release the physics body before the next frame follows its hip transform.
    falling.delete(person);
    person.injury?.dispose();person.injury=undefined;
    person.releasePed?.();person.ragdoll=undefined;
    person.health=100;person.fall=person.flinch=person.guard=0;
    person.react=undefined;person.forced=false;
  }
  let clock=0,keys=0;
  function knock(person:CastPerson,velocity:V3){
    if(person.ragdoll && person.ped?.state!=="down")return;
    if(!person.ped){
      const {x,y,z}=person.position, index=street.addPed({ax:x,az:z,bx:x,bz:z,y,speed:0,look:0});
      const ped=person.ped=street.peds[index];ped.external=true;
      ped.makeRagdoll=(world,v)=>{person.ragdoll=new CastRagdoll(person,ped,world,v);};
      person.releasePed=()=>{street.releasePed(ped);person.ped=undefined;person.releasePed=undefined;};
    }
    street.knockPed(street.peds.indexOf(person.ped),velocity);
  }
  /** How one still standing takes a fist: by where it landed, from which hand and how hard; floored by a hook or uppercut when nearly beaten. */
  function reel(person:CastPerson,before:number,dir:V3,blow:Blow){
    const ped=person.ped,s=blow.strike??"",m=person.worldMatrix.elements,hook=s.startsWith("hook"),walking=ped?.state==="walk";
    if(blow.blocked || ped?.mood==="down")return;
    if(walking && (hook || s==="upper") && person.health<20 && street.floor(ped!)){person.flinch=0;return;}
    // The blow's way against the way it faces: from behind, it lands on the kidneys.
    const behind=(dir.x*m[8]+dir.z*m[10])/Math.hypot(m[8],m[10])>.3,big=s==="upper" || person.health<25;
    const clip=blow.zone==="head"?(big?"headBig":s==="jab"?"headS":s==="hookL"?"headL":"headR")
      :behind?"kidney":before>=35 && person.health<35?"liver":s==="upper"?"gutBig":hook?"body":"gut";
    person.react={clip,key:++keys};person.flinch=reactions[clip]-.15;
    // A body shot to the liver drops it to a knee whatever it was doing; otherwise a reaction lasts while it reels.
    if(walking){if(clip==="liver")ped!.held=0;person.flinch=Math.min(person.flinch,street.stagger(ped!,clip==="liver"?2.4:person.flinch)+.15);}
  }
  function hit(person:CastPerson,at:V3,dir:V3,amount:number,blade=false,blow:Blow={},source?:"mounted"|"blast"){
    if(!person.damageable||person.kind==="finale"||person.id==="tome")return false;
    const raid=hitRaidBody(person,dir.x,dir.z,amount,source);
    if(raid!==undefined){
      if(!blow.quiet)street.scare(at.x,at.z,28,7);
      fx.impact(at,{x:-dir.x,y:-dir.y,z:-dir.z},blade,raid);
      return raid;
    }
    const alive=person.health>0,before=person.health;
    if(blow.blunt && alive && person.guard>0){amount*=.25;blow.blocked=true;}
    person.health=Math.max(0,person.health-amount);
    if(person.ped)person.ped.panic=2.8;
    if(!blow.quiet)street.scare(at.x,at.z,28,7);
    // One who survives the hit flinches and stands a moment, whatever it was doing (a runner too), then gets away
    // from the shooter; badly hurt, it limps.
    const ped=person.ped;
    if(person.health>0){
      if(blow.blunt)reel(person,before,dir,blow);
      else {person.flinch=1;person.react=undefined;}
      if(ped && ped.state==="walk" && !ped.external && ped.spawn.look>=0 && !blow.quiet){
        Object.assign(ped,{mood:"alarmed",threat:"shot",fear:{x:at.x-dir.x*15,z:at.z-dir.z*15},freeze:Math.max(ped.freeze??0,1),dread:1,cover:undefined});
        ped.panic=Math.max(ped.panic,8);
      }
      if(ped && person.health<70)ped.limp=true;
    }
    // Knocked out by a fist it drops with the clip first, then lies as a body; any other death throws it down at once.
    if(!person.health && blow.blunt && (falling.has(person) || alive && !person.ragdoll && person.ped && street.floor(person.ped)))falling.set(person,falling.get(person)??clock+1.1);
    else if(!person.health && (!person.ragdoll || person.ped?.state==="down"))knock(person,{x:dir.x*3,y:1.2,z:dir.z*3});
    // Collisions already have a ragdoll. Keep their impact without building a penetrating wound rig.
    if(blow.blunt||blow.vehicle){fx.impact(at,{x:-dir.x,y:-dir.y,z:-dir.z},blade,alive && !person.health);return alive && !person.health;}
    person.forced=true;
    person.injury??=new CityInjury(person,scene,drive,organs.scene,fx);
    const inverse=person.worldMatrix.clone().invert();
    person.injury.pending.push({local:new T.Vector3().copy(at).applyMatrix4(inverse),dir:new T.Vector3().copy(dir).transformDirection(inverse),amount,blade});
    fx.impact(at,{x:-dir.x,y:-dir.y,z:-dir.z},blade,alive && !person.health);
    return alive && !person.health;
  }
  return {
    fx,hit,recover,
    hitPed(ped:import("../drive/street").Ped,at:V3,dir:V3,amount:number,blade=false,blow?:Blow){
      const person=[...people].find(p=>p.ped===ped);
      if(person)hit(person,at,dir,amount,blade,blow);
    },
    pieceOwner(handle:number){
      for(const person of people)if(person.injury?.ownsPiece(handle))return person;
    },
    /**
     * A strike starting along the ray: a brawler facing it may cover up before it lands (one in five, a boxer one in
     * two), high for the head and low for the body. Its swing is cut short.
     */
    brace(o:V3,d:V3,reach:number){
      const t=this.trace(o,d,reach),person=t?.person,ped=person?.ped,m=person?.worldMatrix.elements;
      if(!person || !ped || !m || ped.mood!=="brawling" || person.health<=0 || person.flinch>0)return;
      if(-(d.x*m[8]+d.z*m[10])/Math.hypot(m[8],m[10])<.5 || Math.random()>(boxer(ped.spawn.look)?.5:.2))return;
      const clip=t.role===2?"blockHigh":"blockBody";
      person.react={clip,key:++keys};person.flinch=reactions[clip];person.guard=.6;street.stagger(ped,.5);
      return clip;
    },
    trace(o:V3,d:V3,reach:number,mounted=false){
      ray.origin.copy(o);ray.direction.copy(d);
      const convoy=mounted&&convoyFalls.has(scene);
      let best=reach,person:CastPerson|undefined,role=1;
      for(const candidate of people){
        if(mounted){
          if(candidate.health<=0&&!hasRaidBody(candidate))continue;
          if(candidate.kind!=="coruja"&&!raidBystander(candidate,convoy))continue;
        }
        if(candidate.raidSide==="ally"||candidate.kind==="finale"||candidate.id==="tome"||!candidate.visible || candidate.kind==="player" || candidate.kind==="remote")continue;
        const m=candidate.worldMatrix;
        center.set(0,candidate.pose==="seat"?1.2:.9,0).applyMatrix4(m);
        if(ray.distanceSqToPoint(center)>1.4**2)continue;
        const test=(radius:number,i:number)=>{
          const distance=ray.distanceSqToSegment(segment.start,segment.end,onRay,onBody);
          if(distance>radius*radius)return;
          const at=onRay.distanceTo(ray.origin)-Math.sqrt(Math.max(0,radius*radius-distance));
          // The chest's capsule reaches up round the neck: a ray that also meets the head counts as a head shot.
          if(at>.12 && (at<best || i===2 && person===candidate && at<best+.15)){best=Math.min(best,at);person=candidate;role=i;}
        };
        if(candidate.actor){
          for(const [i,role] of injuryRoles.entries()){
            const bone=candidate.actor.bone(role);
            if(!bone)continue;
            bone.getWorldPosition(segment.start);
            const end=endRoles[i] && candidate.actor.bone(endRoles[i]!);
            if(end)end.getWorldPosition(segment.end);
            else segment.end.set(0,.13,0).applyMatrix4(bone.matrixWorld);
            test(rad[i],i);
          }
        } else {
          segment.start.set(0,candidate.pose==="seat"?.62:.16,0).applyMatrix4(m);
          segment.end.set(0,1.59,0).applyMatrix4(m);
          test(.30,1);
          // A distant figure has no bones: the top of it is its head.
          if(person===candidate && onBody.distanceTo(segment.end)<.25)role=2;
        }
      }
      return person?{person,distance:best,scale:zone[role],role}:undefined;
    },
    // Arcade impact radius keeps distant yard figures hittable from a moving seat.
    // A bystander is only hit by a round that lands on him. Returns how many were.
    raidImpact(at:V3,dir:V3,direct?:CastPerson){
      const convoy=convoyFalls.get(scene);
      let bystanders=0;
      for(const person of people){
        if(person.health<=0){nudgeRaidBody(person,at,dir);continue;}
        if(person.kind!=="coruja"){
          if(!raidBystander(person,!!convoy))continue;
          center.copy(person.position);center.y+=.9;
          if(person===direct||center.distanceToSquared(at)<1.25**2){
            if(convoy)armRaidBody(person,convoy);
            if(hit(person,person===direct?at:center,dir,150,false,undefined,"mounted"))bystanders++;
          }
          continue;
        }
        if(person.id==="tome" || !person.visible)continue;
        center.copy(person.position);center.y+=.9;
        if(center.distanceToSquared(at)<4.5**2)hit(person,center,dir,150,false,undefined,"mounted");
      }
      return bystanders;
    },
    /** Returns how many it killed, officers aside. */
    blast(at:V3,castHit?:(person:CastPerson,at:V3,killed:boolean)=>void){
      fx.blast(at);
      let killed=0;
      for(const p of people)if(p.visible && p.kind!=="player" && p.kind!=="remote"){
        const here=p.position.clone();here.y+=1;
        const d=here.distanceTo(at);if(d>=7)continue;
        const before=p.health,down=hit(p,here,here.clone().sub(at).normalize(),200*(1-d/8),false,undefined,"blast");
        if(p.health<before)castHit?.(p,here,down);
        if(down&&(p.ped?.spawn.look??0)>=0)killed++;
      }
      return killed;
    },
    update(dt:number){
      clock+=dt;
      for(const [person,at] of falling)if(clock>=at || person.ped?.state!=="walk"){
        falling.delete(person);
        if(person.ped?.state==="walk")knock(person,{x:0,y:0,z:0});
      }
      // Extend the street sim's player-car sweep to every visible crowd and every nearby traffic body.
      const focus=drive.walkerFocus??drive.car.pos;
      const vehicles:{x:number;y:number;z:number;yaw:number;length:number;width:number;height:number;vx:number;vz:number;speed:number;source?:TrafficCar}[]=nearCars(focus.x,focus.z,175).filter(c=>c.speed>2.5).map(c=>({
        ...dimensions[c.type],x:c.x,y:c.y,z:c.z,yaw:c.yaw,vx:c.velocity?.x??Math.sin(c.yaw)*c.speed,vz:c.velocity?.z??-Math.cos(c.yaw)*c.speed,speed:c.speed,source:c}));
      for(const car of drive.sim.cars)if(car.body.isEnabled() && car.speed>2.5)vehicles.push({length:car.spec.length,width:car.spec.width,
        height:1.7,x:car.pos.x,y:car.pos.y-.5,z:car.pos.z,yaw:car.yaw,vx:car.vel.x,vz:car.vel.z,speed:car.speed});
      for(const car of vehicles){
        const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw),reach=Math.min(5,car.speed*dt);
        for(const p of people){
          // A settled body has no remaining colliders. Rebuilding its whole rig inside
          // a passing car can wedge the chassis and repeat the original impact.
          if(p.protectedFromTraffic || p.ragdoll || p.ped?.state==="down" || p.health<=0)continue;
          if(p.kind==="finale"||p.id==="tome"||!p.visible || p.kind==="player" || p.kind==="remote" || p.kind==="passenger" || p.kind==="story passenger")continue;
          const dx=p.position.x-car.x,dz=p.position.z-car.z,dy=p.position.y-car.y;
          if(p.kind==="rider" && p.root.userData.vehicle===car.source)continue;
          if(dy>car.height || dy< -1.65 || Math.abs(dx*fz-dz*fx)>car.width*.5+.22)continue;
          const along=dx*fx+dz*fz;
          if(along>car.length*.5+.2 || along< -car.length*.5-reach)continue;
          const v={x:car.vx*.8,y:1.3+Math.min(3,car.speed*.09),z:car.vz*.8};
          if(hitRaidBody(p,v.x,v.z,220,"vehicle")!==undefined)continue;
          knock(p,v);hit(p,p.position.clone().add(new T.Vector3(0,.9,0)),new T.Vector3().copy(v).normalize(),Math.min(220,40+car.speed*4),false,{vehicle:true});p.health=0;
        }
      }
      // Ground under every live ragdoll. The sim only holds mesh for streets, so each body gets a slab of its own,
      // laid on the city's surface under its hips and solid to bodies alone. Spare slabs wait far below.
      let live=0;
      for(const ped of street.peds)if(ped.state==="ragdoll" && ped.parts[0]){
        const t=ped.parts[0].translation();
        if(!slabs[live])(slabs[live]=drive.sim.addMovingGround(5,5)).collider(0).setCollisionGroups(groups(GROUND,BODY));
        drive.underlay(t.x,t.z,t.y+1.5,(x,z,from)=>ground(x,z,from??t.y+1.5)+.03,true,slabs[live++]); // underlay lays it 3 cm low, for wheels
      }
      for(;live<slabs.length;live++)slabs[live].setTranslation({x:0,y:-1000,z:0},false);
      for(const p of people){
        if(p.filmImpacts&&p.visible&&p.actor)p.injury??=new CityInjury(p,scene,drive,organs.scene,fx);
        else if(!p.filmImpacts&&p.injury?.cinematic){p.injury.dispose();p.injury=undefined;}
        p.injury?.update(dt);
      }
      fx.update(dt,p=>ground(p.x,p.z,p.y+.4));
    },
    clear(){
      clearRaidBodies(scene);
      falling.clear();
      for(const p of people)recover(p);
      fx.clear();
    },
    stats(){return [...people].filter(p=>p.injury?.body).map(p=>({id:p.id,kind:p.kind,...p.injury!.body!.stats()}));}
  };
}
