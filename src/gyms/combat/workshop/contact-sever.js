// Split one workshop collision body at the same local station used by its skin.
// Both halves keep the donor's coordinate system. Offset colliders set their
// own centres of mass; existing child joints retain their authored anchors.
import * as THREE from 'three';
import { G, groups } from './physics.js';

const UP_TO_Z = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2);
const ZERO = { x:0, y:0, z:0 };

export function createContactSever({game, root, segs, frames, bindFrame, bodies, colliders, joints, sections, join, releaseSupport}) {
  const {world, RAPIER} = game.physics;
  const parents = new Map(), intervals = new Map(), extra = [];
  const originalMass = new Map([...segs.keys()].map(key=>[key,bodies[key].mass()]));
  const parentOf = key => parents.get(key) ?? segs.get(key)?.parent;
  const interval = key => intervals.get(key) ?? [-segs.get(key).len/2, segs.get(key).len/2];
  const local = new THREE.Vector3();
  let serial = 0, last = null;

  function fit(collider,body,r,lo,hi,mass) {
    collider.setShape(new RAPIER.Cylinder((hi-lo)/2,r));
    collider.setTranslationWrtParent({ x:0,y:0,z:(lo+hi)/2 });
    collider.setMass(mass);
    body.recomputeMassPropertiesFromColliders();
  }
  function kick(key,normal,stroke) {
    const axis = new THREE.Vector3(0,0,1).transformDirection(frames[key].matrixWorld);
    const direction = axis.multiplyScalar(.85).addScaledVector(normal,.72);
    if(stroke?.lengthSq()) direction.addScaledVector(stroke.clone().normalize(),.68);
    bodies[key].applyImpulse(direction.multiplyScalar(bodies[key].mass()*1.9),true);
  }
  function cut(rig,seg,point,normal,stroke) {
    const s=segs.get(seg), native=s?.source ?? seg;
    if (!game.settings.gore || !s || !point || !normal) return null;
    const limb=/^(arm|fore|leg|shin|foot)[LR]$/.test(native);
    const radius=s.r, [lo,hi]=interval(seg);
    const frame=frames[seg];
    const station=frame.worldToLocal(local.copy(point)).z;
    const tolerance=Math.min(.16*radius,.055*s.len);
    // Very close to a real joint, use its existing seam. Never detach a
    // neighboring joint merely because a stroke was made along the shaft.
    // Joint skin can overlap the adjacent body's bind interval at a bent knee or elbow.
    const overlap = radius * .40;
    const nearStart=station>=lo-overlap && station<=lo+tolerance && Math.abs(lo+s.len/2)<1e-7;
    const nearEnd=station<=hi+overlap && station>=hi-tolerance && Math.abs(hi-s.len/2)<1e-7;
    const child=nearEnd && [...segs.keys()].find(key=>parentOf(key)===seg && joints[key]);
    let joint=nearStart && joints[seg] ? seg : child;
    if (!limb) {
      // Core skin may meet either native seam. Judge its station in the
      // joint's own axis so an ordinary chest hit cannot remove the head.
      joint=rig.melee.nearestCut(seg,point,true);
      if (joint!=='head' && joint!=='torso') return null;
      const boundary=segs.get(joint);
      const along=frames[joint].worldToLocal(local.copy(point)).z + boundary.len/2;
      if (Math.abs(along)>Math.min(boundary.r*.32,boundary.len*.13)) return null;
    }
    if (joint && rig.sever(joint)) {
      game.gore.makeStump(joint);
      kick(joint,normal,stroke);
      return last={kind:'joint',key:joint,seg,point:point.clone(),ends:sections.show(joint)};
    }
    if(!limb || station-lo<tolerance || hi-station<tolerance) return null;
    const key=native+'~'+(++serial);
    const distal=new THREE.Object3D();
    distal.matrixAutoUpdate=false;
    distal.matrix.copy(frame.matrix);
    root.add(distal);
    distal.updateWorldMatrix(true,false);
    frames[key]=distal; bindFrame[key]=bindFrame[native];
    const length=hi-lo, proportion=(hi-station)/length;
    const previous=bodies[seg], mass=previous.mass();
    segs.set(key,{...s,key,parent:null,source:native});
    const ends=sections.splitAt(seg,station,key);
    if(ends.length!==2) {
      distal.removeFromParent();
      delete frames[key]; delete bindFrame[key]; segs.delete(key);
      return null;
    }
    const baseVel=new THREE.Vector3().copy(previous.linvel());
    const omega=new THREE.Vector3().copy(previous.angvel());
    const oldCom=new THREE.Vector3().copy(previous.worldCom());
    const distalChildren=[...segs.keys()].filter(k=>parentOf(k)===seg);
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(...frame.getWorldPosition(new THREE.Vector3()).toArray())
      .setRotation(previous.rotation()).setLinvel(baseVel.x,baseVel.y,baseVel.z)
      .setAngvel(omega).setLinearDamping(.1).setAngularDamping(.6).setCcdEnabled(true));
    const collider=world.createCollider(RAPIER.ColliderDesc.cylinder((hi-station)/2,radius)
      .setRotation(UP_TO_Z).setFriction(.9).setRestitution(.1)
      .setCollisionGroups(groups(G.TORSO,G.WORLD|G.PROP|G.DEBRIS)),body);
    bodies[key]=body; colliders[key]=collider;
    game.physics.tag(collider,{kind:'seg',seg:key});
    game.physics.track(body);
    intervals.set(seg,[lo,station]); intervals.set(key,[station,hi]); extra.push(key);
    fit(collider,body,radius,station,hi,mass*proportion);
    fit(colliders[seg],previous,radius,lo,station,mass*(1-proportion));
    for(const half of [previous,body]) {
      const lever=new THREE.Vector3().copy(half.worldCom()).sub(oldCom);
      half.setLinvel(lever.crossVectors(omega,lever).add(baseVel),true);
    }
    for(const childKey of distalChildren) {
      const active=joints[childKey];
      if(active) world.removeImpulseJoint(active,true);
      parents.set(childKey,key);
      if(active) join(childKey);
    }
    rig.react(seg,'sever',1,point);
    releaseSupport(key);
    game.gore.circulation.split(seg,key,proportion,distalChildren);
    game.gore.splitMount(seg,key,station,distal);
    for (const child of [...frame.children]) {
      if (child.userData.embeddedProjectile && child.position.z > station) distal.add(child);
    }
    game.gore.makeStump(key,seg);
    kick(key,normal,stroke);
    return last={kind:'shaft',key,seg,point:point.clone(),ends};
  }

  function reset() {
    for(const [key,actualParent] of parents) {
      if(actualParent && joints[key]) {
        world.removeImpulseJoint(joints[key],true);
        delete joints[key];
      }
    }
    for(const key of intervals.keys()) {
      if(!originalMass.has(key)) continue;
      const s=segs.get(key), c=colliders[key];
      c.setShape(new RAPIER.Capsule(s.half,s.r));
      c.setTranslationWrtParent(ZERO); c.setMass(originalMass.get(key));
      bodies[key].recomputeMassPropertiesFromColliders();
    }
    for(const key of extra) {
      game.physics.untrack(bodies[key],colliders[key]);
      world.removeRigidBody(bodies[key]);
      frames[key].removeFromParent();
      delete frames[key]; delete bindFrame[key]; delete colliders[key]; delete bodies[key]; segs.delete(key);
    }
    extra.length=serial=0; intervals.clear(); parents.clear(); last=null;
  }
  return {cut,reset,parentOf,interval,get last(){return last;}};
}
