// The city drives the same articulated body that hits the car and the ground.
import * as T from "three/webgpu";
import RAPIER from "@dimforge/rapier3d-compat";
import {BODY,CAR,GROUND,PROP,WALL,groups,type V3} from "../drive/math";
import type {Ped} from "../drive/street";
import type {CastPerson} from "./cast-person";

type Link={role:string; end?:string; parent:number; at:number[]; radius:number; mass:number};
const links:Link[]=[
  {role:"hips",end:"chest",parent:-1,at:[0,.89,0],radius:.14,mass:15},
  {role:"chest",end:"neck",parent:0,at:[0,1.22,0],radius:.16,mass:21},
  {role:"head",parent:1,at:[0,1.49,0],radius:.10,mass:5}
];
for(const [side,sign] of [["left",1],["right",-1]] as const){
  const arm=links.length;
  links.push({role:side+"UpperArm",end:side+"LowerArm",parent:1,at:[sign*.19,1.39,0],radius:.067,mass:2.6},
    {role:side+"LowerArm",end:side+"Hand",parent:arm,at:[sign*.255,1.13,.03],radius:.055,mass:1.9});
  const leg=links.length;
  links.push({role:side+"UpperLeg",end:side+"LowerLeg",parent:0,at:[sign*.105,.87,0],radius:.089,mass:9},
    {role:side+"LowerLeg",end:side+"Foot",parent:leg,at:[sign*.115,.47,.02],radius:.068,mass:5});
}
const up=new T.Vector3(0,1,0);
const v=new T.Vector3(), end=new T.Vector3(), rotation=new T.Quaternion(), parentRotation=new T.Quaternion();
type Actor=NonNullable<CastPerson["actor"]>;
export class CastRagdoll{
  private readonly released=new Set<string>();
  private readonly offsets:(T.Quaternion|undefined)[]=[];
  private readonly joints:(RAPIER.ImpulseJoint|undefined)[]=[];
  private readonly rootFromHips:T.Matrix4;
  private readonly frames:T.Quaternion[]=[];
  constructor(readonly person:CastPerson,readonly ped:Ped,private world:RAPIER.World,velocity:V3){
    const actor=person.actor, fallback=(at:number[])=>new T.Vector3().fromArray(at).applyMatrix4(person.worldMatrix);
    const starts=links.map(l=>actor?.bone(l.role)?.getWorldPosition(new T.Vector3())??fallback(l.at));
    const rootMatrix=new T.Matrix4();
    const segments=links.map((l,i)=>{
      const child=l.end && actor?.bone(l.end);
      const next=links.findIndex(s=>s.role===l.end);
      const tip=child?child.getWorldPosition(new T.Vector3()):next>=0?starts[next]:fallback(l.role==="head"?[0,1.70,0]:
        [l.at[0],l.at[1]-(l.role.endsWith("Leg")?.37:.23),l.at[2]+.04]);
      return tip.clone().sub(starts[i]);
    });
    const hingeAxes=new Map<number,T.Vector3>();
    for(const [i,l] of links.entries())if(l.role.endsWith("LowerLeg") || l.role.endsWith("LowerArm")){
      const upper=segments[l.parent].clone().normalize(),lower=segments[i].clone().normalize();
      const hinge=upper.clone().cross(lower);
      if(hinge.lengthSq()<.0001){
        hinge.set(l.role.endsWith("Leg")?1:0,0,l.role.endsWith("Arm")?1:0)
          .transformDirection(person.worldMatrix).projectOnPlane(upper);
        if(hinge.lengthSq()<.0001)hinge.set(0,1,0).projectOnPlane(upper);
      }
      hinge.normalize();hingeAxes.set(i,hinge);hingeAxes.set(l.parent,hinge);
    }
    const bodies=links.map((l,i)=>{
      const start=starts[i],node=actor?.bone(l.role),axis=segments[i].clone().normalize(),length=Math.max(.06,segments[i].length());
      const hinge=hingeAxes.get(i),q=new T.Quaternion();
      if(hinge){
        const x=hinge.clone().projectOnPlane(axis).normalize();
        q.setFromRotationMatrix(new T.Matrix4().makeBasis(x,axis,x.clone().cross(axis)));
      }else q.setFromUnitVectors(up,axis);
      this.frames.push(q);
      if(node)this.offsets[i]=q.clone().invert().multiply(node.getWorldQuaternion(new T.Quaternion()));
      if(!i)rootMatrix.compose(start,q,new T.Vector3(1,1,1));
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(start.x,start.y,start.z).setRotation(q)
        .setLinvel(velocity.x,velocity.y,velocity.z).setAngularDamping(.9).setLinearDamping(.08).setCcdEnabled(true));
      const shape=RAPIER.ColliderDesc.capsule(Math.max(.01,length*.5-l.radius*.7),l.radius).setTranslation(0,length*.5,0);
      world.createCollider(shape.setMass(l.mass).setFriction(.72).setRestitution(.10).setCollisionGroups(groups(BODY,GROUND|WALL|PROP|CAR|BODY)),body);
      return body;
    });
    links.forEach((l,i)=>{
      if(l.parent<0)return;
      const parent=bodies[l.parent],anchor=starts[i].clone().sub(starts[l.parent]).applyQuaternion(this.frames[l.parent].clone().invert());
      const pivot={x:0,y:0,z:0},hinged=l.role.includes("Lower");
      const joint=world.createImpulseJoint(hinged?RAPIER.JointData.revolute(anchor,pivot,{x:1,y:0,z:0}):RAPIER.JointData.spherical(anchor,pivot),parent,bodies[i],true);
      if(hinged)(joint as RAPIER.RevoluteImpulseJoint).setLimits(-2.45,2.45);
      joint.setContactsEnabled(false);this.joints[i]=joint;
    });
    ped.parts=bodies;
    if(person.ragdoll)for(const role of person.ragdoll.released)this.detach(role);
    this.rootFromHips=rootMatrix.invert().multiply(person.worldMatrix);
    person.forced=true;
  }
  private transform(i:number){
    const body=this.ped.parts[i];
    return body?{p:body.translation(),q:body.rotation()}:this.ped.pose[i];
  }
  matrix(out:T.Matrix4){
    const hips=this.transform(0);
    if(hips)out.compose(v.copy(hips.p),rotation.copy(hips.q),end.setScalar(1)).multiply(this.rootFromHips);
  }
  partPose(role:string){return this.transform(links.findIndex(l=>l.role===role));}
  detach(role:string){
    this.released.add(role);
    const i=links.findIndex(l=>l.role===role),joint=this.joints[i];
    if(joint?.isValid())this.world.removeImpulseJoint(joint,true);
    this.joints[i]=undefined;
    return this.ped.parts[i];
  }
  pose(actor:Actor){
    links.forEach((l,i)=>{
      const frame=this.transform(i),bone=actor.bone(l.role);
      if(!frame || !bone)return;
      if(!i)bone.position.copy(bone.parent!.worldToLocal(v.copy(frame.p)));
      if(!this.offsets[i]){
        const child=l.end && actor.bone(l.end);
        const axis=child?child.getWorldPosition(end).sub(bone.getWorldPosition(v)).normalize():up;
        this.offsets[i]=new T.Quaternion().setFromUnitVectors(up,axis).invert().multiply(bone.getWorldQuaternion(rotation));
      }
      rotation.copy(frame.q).multiply(this.offsets[i]!);
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(parentRotation).invert().multiply(rotation));
      bone.updateWorldMatrix(false,true);
    });
  }
}
