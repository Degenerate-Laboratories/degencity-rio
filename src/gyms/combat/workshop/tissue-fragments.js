// Small pieces of workshop tissue shed from a particular patch or a failing
// band. Their coating travels with them until contact with the room floor.
import * as THREE from 'three';
import { includeInAnatomy } from './skeleton-study.js';

const LIMIT = 48;
const STEP = 1 / 120;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;

function foldedScrap(variant) {
  // The ridge, missing corner and tapered tips give the scrap two distinct
  // faces even during an end-over-end rotation. x runs along the torn edge.
  const y = .18 + variant * .09;
  const points = [
    [-1, -.12, .03], [-.48, -.7, .21], [.14, -.66, -.24],
    [.90, -.33, -.08], [.61, .28, .13], [.82, .48, -.18],
    [-.17, .71, .24], [-.66, .46, .08], [-.12, -.09, .54+y], [.2, .03, -.37],
  ];
  const positions = [], colors = [];
  for (let i=0; i<8; i++) {
    const next = (i+1)%8;
    for (const [a,b,c,light] of [[i,next,8,.88+.10*Math.sin(i+variant)], [next,i,9,.53+.13*Math.cos(i*2+variant)]]) {
      for (const [id,shade] of [[a,light],[b,light], [c,light*.85]]) {
        positions.push(...points[id]);
        colors.push(shade, shade*(id===8 ? .87 : .93), shade*.90);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  geometry.userData.hull=points.map(p=>new THREE.Vector3(...p));
  return geometry;
}

function scrapeShape() {
  const g = new THREE.BufferGeometry();
  // Local x goes from the first contact point to the final resting point.
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0,0,0, .18,0,-.46, .57,0,-.38, 1,0,-.14, 1,0,.21, .67,0,.33, .32,0,.56,
  ],3));
  g.setIndex([0,1,6, 1,2,6, 2,5,6, 2,3,5, 3,4,5]);
  return g;
}

export function createTissueFragments(game, blood) {
  const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.48, side:THREE.DoubleSide});
  const printMaterial = new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide, transparent:true, opacity:.54, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
  });
  function batch(name, geometry, mat) {
    const mesh = includeInAnatomy(new THREE.InstancedMesh(geometry,mat,LIMIT));
    mesh.name = name;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    game.scene.add(mesh);
    return mesh;
  }
  const shapes = [0,1,2].map(i => batch('Torn material '+i,foldedScrap(i),material));
  const streak = batch('Tissue slide marks',scrapeShape(),printMaterial);
  const pose = new THREE.Object3D(), spin = new THREE.Quaternion(), flat = new THREE.Quaternion();
  const forward = new THREE.Vector3(), delta = new THREE.Vector3(), tint = new THREE.Color();
  const support = new THREE.Vector3(), corner = new THREE.Vector3();
  const items = [];
  let serial = 0, landed = 0, settled = 0, carry = 0;
  const floor = game.room.floor.position.y, wall = game.room.HALF;
  let releases = {};

  function release({point, velocity, tangent, length, width, source, color, seg}) {
    if (!game.settings.gore || items.length>=LIMIT || length<=0 || width<=0) return false;
    const index = serial++, variant = index%shapes.length;
    const dir = tangent.lengthSq() ? tangent.clone().normalize() : X.clone();
    const rotation = new THREE.Quaternion().setFromUnitVectors(X,dir);
    const scale = new THREE.Vector3(length*.5,width*.5,width*(source==='fiber' ? .35 : .18));
    const v = velocity.clone().clampLength(0,6);
    const qAxis = new THREE.Vector3(.5+Math.sin(index*2.6),.38,Math.cos(index*1.7)).normalize();
    const coating = seg && blood.carryFilm(seg, length*width*width*.24);
    items.push({
      source, variant, position:point.clone(), velocity:v, orientation:rotation,
      qAxis, rate:6+4*Math.sin(index*.79)+v.length()*1.7, scale, color:new THREE.Color(color),
      age:0, lifetime:12+(index%7), coating, phase:'air', contact:null,
    });
    releases[source]=(releases[source] ?? 0)+1;
    return true;
  }

  function bounceWalls(f) {
    if (f.position.y>game.room.H) return;
    for (const axis of ['x','z']) {
      const edge=wall-f.scale.y;
      if (Math.abs(f.position[axis])<=edge) continue;
      f.position[axis]=Math.sign(f.position[axis])*edge;
      f.velocity[axis]*=-.24;
    }
  }

  function slide(f,dt) {
    const v=f.velocity, p=f.position;
    const speed=Math.hypot(v.x,v.z);
    const nextSpeed=Math.max(0,speed-3.6*dt);
    if(speed>0) {
      p.addScaledVector(v,dt*(nextSpeed+speed)/(2*speed));
      v.multiplyScalar(nextSpeed/speed);
    }
    bounceWalls(f);
    if(f.coating) f.coating(p.x,p.z,nextSpeed ? dt*3.5 : 1);
    if(nextSpeed===0) {
      f.phase='rest';
      settled++;
    }
    forward.copy(X).applyQuaternion(f.orientation);
    flat.setFromAxisAngle(Y,-Math.atan2(forward.z,forward.x));
    // The mesh's local xy face lies flat against the floor after settling.
    flat.multiply(spin.setFromAxisAngle(X,-Math.PI*.5));
    if(nextSpeed===0) f.orientation.copy(flat);
    else f.orientation.slerp(flat,1-Math.exp(-32*dt));
    p.y=floor+supportDepth(f);
  }

  // The actual lowest corner supplies the first contact and rolling slip.
  // A tilted flap leaves a streak from that corner as it folds flat.
  function supportDepth(f) {
    support.set(0,0,0);
    for(const tip of shapes[f.variant].geometry.userData.hull) {
      corner.copy(tip).multiply(f.scale).applyQuaternion(f.orientation);
      if(corner.y<support.y) support.copy(corner);
    }
    return -support.y;
  }

  function advance(dt) {
    for (let i=items.length-1;i>=0;i--) {
      const f=items[i], p=f.position, v=f.velocity;
      f.age+=dt;
      if(f.phase==='air') {
        const oldY=p.y;
        v.y+=game.physics.world.gravity.y*dt;
        p.addScaledVector(v,dt);
        bounceWalls(f);
        f.orientation.premultiply(spin.setFromAxisAngle(f.qAxis,f.rate*dt));
        if(p.y>floor+f.scale.length()*1.1) continue;
        const ground=floor+supportDepth(f);
        if(p.y>ground) continue;
        // Remove the overshoot so the mark starts at the swept contact.
        const remaining=oldY>ground ? dt*(ground-p.y)/(oldY-p.y) : dt;
        p.addScaledVector(v,-remaining);
        p.y=ground;
        f.contact=p.clone().add(support); f.phase='slide'; landed++;
        if(f.coating) f.coating(f.contact.x,f.contact.z,.28);
        delta.crossVectors(f.qAxis,support).multiplyScalar(f.rate);
        v.x-=delta.x*.45; v.z-=delta.z*.45;
        v.y=0; v.multiplyScalar(.72);
        v.clampLength(0,1.2);
        slide(f,remaining);
      } else if(f.phase==='slide') slide(f,dt);
      else if(f.age>=f.lifetime) items.splice(i,1);
    }
  }

  function draw() {
    for(const mesh of shapes) mesh.count=0;
    streak.count=0;
    for(const f of items) {
      const fade=clamp((f.lifetime-f.age)/1.2,0,1);
      pose.position.copy(f.position); pose.quaternion.copy(f.orientation);
      pose.scale.copy(f.scale).multiplyScalar(fade); pose.updateMatrix();
      const shape=shapes[f.variant], id=shape.count++;
      shape.setMatrixAt(id,pose.matrix); shape.setColorAt(id,f.color);
      if(!f.coating || !f.contact) continue;
      delta.subVectors(f.position,f.contact); delta.y=0;
      const length=delta.length();
      if(length<.001) continue;
      pose.position.copy(f.contact); pose.position.y=floor+.0021;
      pose.quaternion.setFromAxisAngle(Y,-Math.atan2(delta.z,delta.x));
      pose.scale.set(length,1,f.scale.y*1.3*fade); pose.updateMatrix();
      const j=streak.count++;
      streak.setMatrixAt(j,pose.matrix); streak.setColorAt(j,tint.copy(f.color).multiplyScalar(.34));
    }
    for(const mesh of [...shapes,streak]) {
      mesh.visible=mesh.count>0;
      if(!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
    }
  }

  return {
    release,
    update(dt) {
      if(!items.length) return;
      carry+=Math.min(dt,.1);
      while(carry>=STEP-1e-10) {advance(STEP); carry-=STEP;}
      draw();
    },
    clear() {items.length=0; carry=serial=landed=settled=0; releases={}; draw();},
    stats() {return {live:items.length,released:{...releases},landed,settled,marks:streak.count};},
  };
}
