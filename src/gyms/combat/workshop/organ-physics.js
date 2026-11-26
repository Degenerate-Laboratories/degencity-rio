// Workshop props use the same Rapier world and metre scale as the daemon.
// The donor's existing 1000 kg/m³ volume-to-mass convention is used as an
// art density (daemon.js / archive LEDGER F18). Shapes come from each current
// rendered organ, including any local deformation it sustained while attached.
import * as THREE from 'three';
import { G, groups, velocityAt } from './physics.js';

const vec=()=>new THREE.Vector3();
const density=1000;
const directions=[];
for(let i=0;i<56;i++) {
  const z=1-2*(i+.5)/56, a=i*Math.PI*(3-Math.sqrt(5)), r=Math.sqrt(1-z*z);
  directions.push(new THREE.Vector3(Math.cos(a)*r,Math.sin(a)*r,z));
}
for(let k=0;k<3;k++)for(const s of [-1,1])directions.push(vec().setComponent(k,s));

// Support vertices reduce repeated GLTF seams and keep the hull bounded.
// The intestine keeps its bends and open spaces through contiguous ring hulls.
function hullPoints(position,from,to) {
  const points=[],unique=new Set(),p=vec();
  for(const dir of directions) {
    let best=from,d=-Infinity;
    for(let j=from;j<to;j++) {
      const h=p.fromBufferAttribute(position,j).dot(dir);
      if(h>d){d=h;best=j;}
    }
    if(!unique.has(best)){unique.add(best);p.fromBufferAttribute(position,best);points.push(p.x,p.y,p.z);}
  }
  return new Float32Array(points);
}

function ranges(organ,g) {
  const count=g.getAttribute('position').count;
  if(!organ.name.includes('intestinal'))return [[0,count]];
  const uv=g.getAttribute('uv');
  let ring=1;
  while(ring<count && uv.getX(ring)===uv.getX(0))ring++;
  if(ring<3 || ring===count || count%ring!==0) return [[0,count]];
  const out=[], last=count/ring-1;
  for(let i=0;i<last;i+=6)out.push([i*ring,(Math.min(i+6,last)+1)*ring]);
  return out;
}

export function createOrganPhysics(game) {
  const {world,RAPIER}=game.physics;
  const r=game.ragdoll, gravity=vec().copy(world.gravity);
  const organs=[], slides=new Map(), carrierMotion=new Map(), supports=new Map();
  const surfaceGroups=G.WORLD|G.PROP|G.DEBRIS;
  const collisionGroup=canHitBody=>groups(G.DEBRIS,surfaceGroups|(canHitBody?G.TORSO:0));
  let spillCount=0, pushedCount=0, cooldown=0;

  let pressed=null;
  function press(part,point,normal) {
    if (!part.contained || !part.mesh.visible) return;
    const slide=slides.get(part.seg);
    if(slide?.plan?.part===part) {
      const support=supports.get(part.seg)?.find(item=>item.meta.part===part);
      if(support) support.offset.copy(part.mesh.position).clamp(support.meta.lower,support.meta.upper);
      slides.delete(part.seg);
    }
    part.press.begin(point,normal);
    pressed=part;
  }
  function releasePress() {
    if (pressed) {
      const blocked=slides.get(pressed.seg);
      if(blocked && !blocked.plan) slides.delete(pressed.seg);
    }
    pressed=null;
  }

  function attachShape(o) {
    const g=o.mesh.geometry, positions=g.getAttribute('position');
    for(const old of o.colliders)world.removeCollider(old,true);
    o.colliders.length=0;
    for(const [from,to] of ranges(o,g)) {
      const desc=RAPIER.ColliderDesc.convexHull(hullPoints(positions,from,to));
      if(!desc) continue;
      desc.setDensity(density).setFriction(.56).setRestitution(.15)
        .setCollisionGroups(collisionGroup(o.clearOfBody));
      o.colliders.push(world.createCollider(desc,o.body));
    }
    if(!o.colliders.length) throw Error('Organ surface has no three-dimensional hull: '+o.name);
    const calculated=o.body.mass();
    if(o.mass>0 && calculated>0)
      for(const c of o.colliders)c.setDensity(density*o.mass/calculated);
    else o.mass=calculated;
    g.computeBoundingSphere();
    o.radius=g.boundingSphere.radius;
  }

  function admit(o,manual) {
    if(!o) return null;
    const owner=r.bodies[o.seg];
    const carried=vec().copy(velocityAt(world,owner,o.p));
    const angular=owner.angvel();
    o.body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(o.p.x,o.p.y,o.p.z).setRotation(o.mesh.quaternion)
      .setCcdEnabled(true).setCanSleep(true).setLinearDamping(.055).setAngularDamping(.35));
    o.colliders=[];o.mass=0;o.clearOfBody=false;
    attachShape(o);
    // The manual pull travels from its real socket to the measured aperture.
    // A naturally slipped organ already crossed the lip at its solved velocity.
    if(manual) {
      const gap=o.exit.clone().addScaledVector(o.normal,o.radius*.78).sub(o.p);
      const transit=Math.max(.15,Math.sqrt(gap.length()/gravity.length())*.95);
      carried.addScaledVector(gap,1/transit).addScaledVector(gravity,-transit*.5);
    } else carried.add(o.escapeVelocity);
    o.body.setLinvel(carried,true);
    o.body.setAngvel(angular,true);
    o.stress=0;o.t=0;o.dead=false;o.auto=!manual;
    organs.push(o);
    cooldown=.42;
    return o;
  }

  function remove(o) {
    if(o.body?.isValid())world.removeRigidBody(o.body);
    o.body=null;o.colliders.length=0;
    o.mesh.removeFromParent();o.mesh.geometry.dispose();o.mesh.material.dispose();
  }
  function reset() {
    pressed=null;
    for (const list of supports.values()) for (const {meta} of list) meta.part.press.depth.value=0;
    for(const slide of slides.values())if(slide.plan)r.interior.moveContained(slide.plan,0);
    for(const o of organs)remove(o);
    for(const list of supports.values()) for(const item of list)
      item.meta.part.mesh.visible && r.interior.poseContained(item.seg,item.meta.part,vec());
    organs.length=0;slides.clear();carrierMotion.clear();supports.clear();cooldown=spillCount=pushedCount=0;
  }
  function manualRelease(p) {
    const o=r.interior.releaseOrgan(p);
    if(!o)return null;
    const slide=slides.get(o.seg);
    if(slide?.plan)r.interior.moveContained(slide.plan,0);
    slides.delete(o.seg);
    return admit(o,true);
  }
  // Each socket carries its own damped translational support. Restoring
  // forces and shell limits come from the fitted prop and cavity dimensions.
  // Enforce the original separation along neighbouring centres' axes so soft
  // travel cannot compress two fitted organs farther into one another.
  function settleInside(seg,frame,owner,accel,angularAccel,spin,dt) {
    let list=supports.get(seg);
    if(!list) {
      list=r.interior.supportedOrgans(seg).map(meta=>({seg,meta,offset:vec(),v:vec()}));
      supports.set(seg,list);
    }
    for(const {meta:{part}} of list) {
      const target=part===pressed && part.mesh.visible ? part.radius*.17 : 0;
      part.press.depth.value=THREE.MathUtils.damp(part.press.depth.value,target,target ? 19 : 13,dt);
    }
    const travelling=slides.get(seg)?.plan?.part;
    const attached=list.filter(s=>s.meta.part.mesh.visible && s.meta.part!==travelling);
    const inverse=frame.getWorldQuaternion(new THREE.Quaternion()).invert();
    const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
    for(const item of attached) {
      const {meta,offset,v:velocity}=item;
      const lever=frame.localToWorld(meta.center.clone()).sub(vec().copy(owner.worldCom()));
      const inherited=accel.clone().add(vec().crossVectors(angularAccel,lever))
        .add(vec().crossVectors(spin,vec().crossVectors(spin,lever)));
      const load=gravity.clone().sub(inherited.clampLength(0,gravity.length()*4))
        .applyQuaternion(inverse).multiplyScalar(.31);
      const stiffness=gravity.length()*.31/Math.max(.0001,meta.limit*.59);
      const friction=1.35*Math.sqrt(stiffness);
      if(meta.part.press.depth.value>0) {
        const compression=meta.part.press.depth.value / (meta.part.radius*.17);
        load.addScaledVector(meta.part.press.axis,compression*meta.limit*stiffness*.86);
      }
      for(let k=0;k<steps;k++){
        velocity.addScaledVector(load,h).addScaledVector(offset,-stiffness*h).multiplyScalar(Math.exp(-friction*h));
        offset.addScaledVector(velocity,h).clamp(meta.lower,meta.upper);
      }
    }
    const axis=vec(),delta=vec();
    for(let iter=0;iter<3;iter++)for(let i=0;i<attached.length;i++)for(let j=i+1;j<attached.length;j++){
      const a=attached[i],b=attached[j];
      axis.copy(b.meta.center).sub(a.meta.center);
      const rest=axis.length();
      if(rest<1e-8||rest>a.meta.part.mesh.geometry.boundingSphere.radius+b.meta.part.mesh.geometry.boundingSphere.radius)continue;
      axis.divideScalar(rest);
      const shrink=delta.copy(b.offset).sub(a.offset).dot(axis);
      if(shrink>=0)continue;
      a.offset.addScaledVector(axis,shrink*.5).clamp(a.meta.lower,a.meta.upper);
      b.offset.addScaledVector(axis,-shrink*.5).clamp(b.meta.lower,b.meta.upper);
    }
    for(const item of attached)r.interior.poseContained(seg,item.meta.part,item.offset);
  }
  // Along each open exit the next fitting organ has one sliding degree of
  // freedom. Gravity and carrier acceleration are projected onto that path.
  // A shallow opening, an uphill lip and a blocked rib corridor retain it.
  function updateSpill(dt) {
    const openings=r.interior.cavitySites();
    const live=new Set(openings);
    for(const [seg,s] of slides)if(!live.has(s.site) || (s.plan && !s.plan.part.mesh.visible)){
      if(s.plan)r.interior.moveContained(s.plan,0);
      slides.delete(seg);
    }
    for(const seg of ['torso','pelvis']) {
      const owner=r.bodies[seg],frame=r.frames[seg];
      let motion=carrierMotion.get(seg);
      const v=vec().copy(owner.linvel()), spin=vec().copy(owner.angvel());
      if(!motion){motion={v:v.clone(),w:spin.clone()};carrierMotion.set(seg,motion);}
      const acceleration=v.clone().sub(motion.v).divideScalar(dt);
      const angularAcceleration=spin.clone().sub(motion.w).divideScalar(dt);
      motion.v.copy(v);motion.w.copy(spin);
      settleInside(seg,frame,owner,acceleration,angularAcceleration,spin,dt);
      if(!openings.length || cooldown>0)continue;
      let s=slides.get(seg);
      if(!s){
        const choices=openings.filter(site=>site.seg===seg);
        if(!choices.length)continue;
        // Try each available opening. An incompatible narrow or rib-blocked
        // opening can coexist with another passable opening in this segment.
        for(const site of choices) {
          const plan=r.interior.planSpill(site,gravity,pressed);
          if(plan){s={site,plan,d:0,speed:0};break;}
        }
        if(!s) s={site:choices[0],plan:null,retry:.45,gravity:null};
        slides.set(seg,s);
      }
      if(!s.plan){
        // A stationary blocked cavity has no reason to repeatedly scan all
        // rib triangles. Recheck when the load rotates, a new opening appears
        // or the size/attachment of the available geometry has changed.
        const inspected=r.interior.supportedOrgans(seg);
        const version=inspected.reduce((sum,{part})=>sum+part.mesh.geometry.getAttribute('position').version+(part.mesh.visible?0:10000),0);
        const bone=frame.children.find(m=>m.name==='daemon skeleton');
        const gravityLocal=gravity.clone().transformDirection(frame.matrixWorld.clone().invert());
        if(!s.gravity){
          s.gravity=gravityLocal;s.version=version;s.bone=bone?.geometry;s.count=openings.length;
        }else{
          s.retry-=dt;
          if(s.retry<=0 && (s.gravity.dot(gravityLocal)<.985 || version!==s.version ||
              s.bone!==bone?.geometry || s.count!==openings.length)) slides.delete(seg);
        }
        continue;
      }
      const {plan}=s;
      const direction=plan.direction.clone().transformDirection(frame.matrixWorld);
      const point=frame.localToWorld(plan.rest.clone().addScaledVector(plan.direction,s.d));
      const lever=point.sub(vec().copy(owner.worldCom()));
      const inertial=acceleration.add(vec().crossVectors(angularAcceleration,lever))
        .add(vec().crossVectors(spin,vec().crossVectors(spin,lever)));
      const free=gravity.clone().sub(inertial.clampLength(0,gravity.length()*4));
      const load=free.dot(direction);
      // Lip friction and viscous drag dissipate sliding energy. A downward
      // acceleration can release a prop early when the ragdoll changes pose.
      const grip=gravity.length()*.095;
      const drive=Math.sign(load)*Math.max(0,Math.abs(load)-grip);
      const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
      for(let k=0;k<steps;k++){
        s.speed+=(drive-s.speed*5.0)*h;
        s.d=THREE.MathUtils.clamp(s.d+s.speed*h,0,plan.length);
        if(s.d===0&&s.speed<0)s.speed=0;
      }
      r.interior.moveContained(plan,s.d);
      if(s.d<plan.length)continue;
      const o=r.interior.detachOrgan(plan);
      if(o){o.escapeVelocity=direction.multiplyScalar(Math.max(0,s.speed));admit(o,false);spillCount++;}
      slides.delete(seg);
    }
  }

  function update(dt) {
    if(!(dt>0))return;
    cooldown=Math.max(0,cooldown-dt);
    updateSpill(dt);
    for(const o of organs) {
      o.t+=dt;
      o.p.copy(o.body.translation());o.mesh.position.copy(o.p);
      o.mesh.quaternion.copy(o.body.rotation());
      if(o.clearOfBody)continue;
      const s=r.segs.get(o.seg), local=r.frames[o.seg].worldToLocal(o.p.clone());
      const axial=local.z-THREE.MathUtils.clamp(local.z,-s.half,s.half);
      if(Math.hypot(local.x,local.y,axial)<s.r+o.radius*.7) continue;
      o.clearOfBody=true;
      for(const c of o.colliders)c.setCollisionGroups(collisionGroup(true));
    }
  }
  function strike(o,p,dir,strength) {
    if(o.contained) {
      const socket=supports.get(o.seg)?.find(item=>item.meta.part===o);
      if(socket) socket.v.addScaledVector(dir.clone().transformDirection(r.frames[o.seg].matrixWorld.clone().invert()),
        socket.meta.limit*Math.min(9,strength*5));
      return;
    }
    if(!o.body?.isValid())return;
    attachShape(o);
    o.body.applyImpulseAtPoint(dir.clone().multiplyScalar(o.mass*Math.min(2,strength)*.65),p,true);
  }
  function push(from,delta,radius) {
    const travel=vec().set(delta.x,0,delta.z), len=travel.length();
    if(len<1e-8 || radius<=0)return 0;
    const line=new THREE.Line3(from,from.clone().add(travel));
    const direction=travel.divideScalar(len);
    let count=0;
    for(const o of organs) {
      if(o.p.y>o.radius+radius*.55)continue;
      const floorPoint=vec().set(o.p.x,from.y,o.p.z);
      const nearest=line.closestPointToPoint(floorPoint,true,vec());
      const distance=floorPoint.distanceTo(nearest), reach=radius+o.radius;
      if(distance>=reach)continue;
      const change=Math.min(.95,len*3.8)*(1-distance/reach);
      const speed=vec().copy(o.body.linvel()).dot(direction);
      const dv=Math.min(change,Math.max(0,1.15-speed));
      if(dv<=0)continue;
      nearest.y=o.p.y+o.radius*.30;
      o.body.applyImpulseAtPoint(direction.clone().multiplyScalar(o.mass*dv),nearest,true);
      count++;
    }
    pushedCount+=count;
    return count;
  }
  return {organs,manualRelease,update,strike,push,reset,press,releasePress,
    stats:()=>({spilled:spillCount,pushed:pushedCount,movingInside:[...slides.values()].filter(s=>s.d>0).length})};
}
