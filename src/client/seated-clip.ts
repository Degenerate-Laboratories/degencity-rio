import * as T from "three/webgpu";
import type {VRM,VRMHumanBoneName} from "@pixiv/three-vrm";

type Point=[number,number,number];
type Seat={hip:Point;lean:number;wrist:Point;ankle:Point;leftWrist?:Point};

const seats={
  // Metres in the rendered motorcycle's ground frame (+Z forward). The saddle is at .85,
  // the commuter grips at ±.285, 1.11, .38 and the two pairs of pegs at y=.41.
  motorcycle:{hip:[0,.942,-.215],lean:.56,wrist:[.285,1.138,.295],ankle:[.209,.483,.154]},
  pillion:{hip:[0,.945,-.641],lean:.18,wrist:[.168,1.08,-.248],ankle:[.238,.485,-.23]},
  braba:{hip:[0,.63,-.25],lean:.78,wrist:[.25,.76,.52],ankle:[.205,.28,-.07]},
  hospital:{hip:[0,.671,0],lean:.102,wrist:[.085,1.027,.26],leftWrist:[.142,.75,.33],ankle:[.151,0,.34]},
  chair:{hip:[0,.535,0],lean:.12,wrist:[.19,.662,.30],ankle:[.15,0,.46]},
} satisfies Record<string,Seat>;
export type SeatedClip=keyof typeof seats;
export type MotorcycleClip=Exclude<SeatedClip,"hospital"|"chair">;
export function isSeatedClip(name:string):name is SeatedClip {
  return Object.hasOwn(seats,name);
}

const sides=["left","right"] as const;
const xAxis=new T.Vector3(1,0,0),zAxis=new T.Vector3(0,0,1);
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const roles:VRMHumanBoneName[]=["hips","spine","chest","upperChest","neck","head"];
for(const side of sides)for(const part of ["Shoulder","UpperArm","LowerArm","Hand","UpperLeg","LowerLeg","Foot","Toes"] as const)
  roles.push(`${side}${part}`);

/** Bake the contact pose on this skin's own bone lengths, before the mixer plays it. */
export function seatedClip(vrm:VRM,name:SeatedClip){
  const root=vrm.scene,rig=vrm.humanoid,seat:Seat=seats[name];
  const original=rig.getRawPose();
  rig.resetRawPose();
  root.updateWorldMatrix(true,true);
  const inv=root.matrixWorld.clone().invert();
  const world=root.getWorldQuaternion(new T.Quaternion()),local=world.clone().invert();
  const node=(role:VRMHumanBoneName)=>rig.getRawBoneNode(role);
  const pos=(bone:T.Object3D)=>bone.getWorldPosition(new T.Vector3()).applyMatrix4(inv);
  const rot=(bone:T.Object3D)=>bone.getWorldQuaternion(new T.Quaternion()).premultiply(local);
  function rotate(bone:T.Object3D,q:T.Quaternion){
    bone.quaternion.copy(q.premultiply(world).premultiply(bone.parent!.getWorldQuaternion(new T.Quaternion()).invert()));
    bone.updateWorldMatrix(false,true);
  }
  function basis(axis:T.Vector3,normal:T.Vector3){
    const a=axis.clone().normalize(),b=normal.clone().addScaledVector(a,-normal.dot(a)).normalize();
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(a,b,a.clone().cross(b)));
  }
  function chain(upper:T.Object3D,lower:T.Object3D,end:T.Object3D,restNormal:T.Vector3){
    const u=pos(lower).sub(pos(upper)),l=pos(end).sub(pos(lower));
    const first=u.length(),second=l.length();
    const upperFrame=basis(u,restNormal).invert().multiply(rot(upper));
    const lowerFrame=basis(l,restNormal).invert().multiply(rot(lower));
    return (target:T.Vector3,pole:T.Vector3)=>{
      const start=pos(upper),axis=target.clone().sub(start);
      const distance=T.MathUtils.clamp(axis.length(),Math.abs(first-second)+.012,(first+second)*.98);
      axis.normalize();
      const bend=pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      const along=(first*first-second*second+distance*distance)/(2*distance);
      const upperDir=axis.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,first*first-along*along)));
      const lowerDir=axis.clone().multiplyScalar(distance).sub(upperDir);
      const normal=axis.clone().cross(bend).normalize();
      if(normal.dot(xAxis)<0)normal.negate();
      rotate(upper,basis(upperDir,normal).multiply(upperFrame));
      rotate(lower,basis(lowerDir,normal).multiply(lowerFrame));
    };
  }

  const limbs=sides.map((side,i)=>{
    const upperLeg=node(`${side}UpperLeg`)!,lowerLeg=node(`${side}LowerLeg`)!,foot=node(`${side}Foot`)!;
    const upperArm=node(`${side}UpperArm`)!,lowerArm=node(`${side}LowerArm`)!,hand=node(`${side}Hand`)!;
    const finger=node(`${side}MiddleProximal`);
    const wristAxis=finger?pos(finger).sub(pos(hand)).normalize():pos(hand).sub(pos(lowerArm)).normalize();
    const thumb=node(`${side}ThumbProximal`);
    const across=thumb?pos(thumb).sub(pos(hand)):zAxis;
    const knuckles=wristAxis.clone().cross(across).multiplyScalar(i===0?-1:1);
    if(knuckles.lengthSq()<1e-7)knuckles.copy(Math.abs(wristAxis.z)>.85?xAxis:zAxis);
    // The shoe's rest rotation preserves its sole plane. The hand frame aims the fingers and
    // knuckles together, so a bent elbow does not twist the wrist around the forearm.
    return {leg:chain(upperLeg,lowerLeg,foot,xAxis),arm:chain(upperArm,lowerArm,hand,zAxis),
      foot,shoe:rot(foot),ankleHeight:pos(foot).y,hand,handFrame:basis(wristAxis,knuckles).invert().multiply(rot(hand))};
  });
  const hips=node("hips")!,spine=node("spine")!;
  hips.position.copy(hips.parent!.worldToLocal(root.localToWorld(v(...seat.hip))));
  hips.updateWorldMatrix(false,true);
  rotate(spine,rot(spine).premultiply(new T.Quaternion().setFromAxisAngle(xAxis,seat.lean)));
  // Counter some of the riding lean at the neck so sight stays on the road.
  const neck=node("neck");
  if(neck)rotate(neck,rot(neck).premultiply(new T.Quaternion().setFromAxisAngle(xAxis,-seat.lean*.45)));

  limbs.forEach(({leg,arm,foot,shoe,ankleHeight,hand,handFrame},i)=>{
    const s=i===0?1:-1,[ax,ay,az]=seat.ankle,[wx,wy,wz]=i===0&&seat.leftWrist?seat.leftWrist:seat.wrist;
    leg(v(s*ax,ay||ankleHeight,az),v(s*(ay?.59:.05),-.15,1));
    rotate(foot,shoe);
    arm(v(s*wx,wy,wz),v(s*.52,-1,-.16));
    const fingers=name==="hospital"&&i===1?v(.57,-.19,.83):v(0,-.18,1);
    rotate(hand,basis(fingers,v(0,1,.12)).multiply(handFrame));
  });

  const tracks:T.KeyframeTrack[]=[];
  for(const role of roles){
    const bone=node(role);
    if(bone)tracks.push(new T.QuaternionKeyframeTrack(bone.name+".quaternion",[0,1],[...bone.quaternion.toArray(),...bone.quaternion.toArray()]));
  }
  const hip=hips.position.toArray();
  tracks.push(new T.VectorKeyframeTrack(hips.name+".position",[0,1],[...hip,...hip]));
  rig.setRawPose(original);
  root.updateWorldMatrix(true,true);
  return new T.AnimationClip(name,1,tracks);
}
