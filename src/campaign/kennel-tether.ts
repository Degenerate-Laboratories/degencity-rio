// Farofa's deadline shot uses the kennel's existing dog, fence and breathing animation.
import * as T from "three/webgpu";

export function tieFarofa(dog:T.Group,mixer:T.AnimationMixer) {
  const leather=new T.MeshStandardMaterial({color:0x9c482d,roughness:.83});
  const cord=new T.MeshStandardMaterial({color:0xb69a73,roughness:.96});
  const collar=new T.Mesh(new T.TorusGeometry(.078,.011,8,32),leather);
  collar.rotation.x=-.92;
  collar.position.set(0,.475,.201);
  const knot=new T.Vector3(4,.70,-1.04);
  // A slack lead from his collar to a rail on the south side of the run.
  const lead=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(.065,.47,.18),new T.Vector3(.35,.20,.08),
    new T.Vector3(.85,.085,-.05),new T.Vector3(2,.085,-.48),knot,
  ]),32,.01,7,false),cord);
  dog.add(collar,lead);

  // The loaded shepherd weights its ears to the collie bones. Add a pose over
  // the same idle so breathing and the motion of the paws are preserved.
  const tracks:T.QuaternionKeyframeTrack[]=[];
  for(const [name,pitch,roll] of [["DEF-spine009",.5,0],["DEF-Border-collie_ear01L",-.8,-1.05],["DEF-Border-collie_ear01R",-.8,1.05]] as const){
    const bone=dog.getObjectByName(name);
    if(!bone)continue;
    const axis=new T.Vector3(pitch,0,roll).normalize().applyQuaternion(dog.getWorldQuaternion(new T.Quaternion()))
      .applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert());
    const tilt=new T.Quaternion().setFromAxisAngle(axis,Math.hypot(pitch,roll));
    tracks.push(new T.QuaternionKeyframeTrack(name+".quaternion",[0],tilt.toArray()));
  }
  const pose=new T.AnimationClip("waiting by the kennel",1,tracks,T.AdditiveAnimationBlendMode);
  mixer.clipAction(pose).play();
  return ()=>{
    mixer.uncacheClip(pose);
    collar.removeFromParent();lead.removeFromParent();
    collar.geometry.dispose();lead.geometry.dispose();leather.dispose();cord.dispose();
  };
}
