import * as T from "three/webgpu";
import {beachView} from "./coastal-sites";
import {float, instanceIndex, positionLocal, sin, uniform, vec3} from "three/tsl";
import {BirdBatch} from "../../vendor/coast/world/wildlife/BirdBatch.js";
import {BIRD, SPECIES as wingSpecies, buildBird} from "../../vendor/coast/world/wildlife/BirdShapes.js";
import {Flyer} from "../../vendor/coast/world/wildlife/Flight.js";
import {SPECIES as fishSpecies} from "../../vendor/coast/world/fish/FishSpecies.js";
import {fishGeometry} from "../../vendor/coast/world/fish/FishGeometry.js";

function randomGenerator(seed) {
  return () => {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}

function flock(habitat,rng) {
  const result=[];
  for(let i=0;i<11;i++){
    const species=i%4===0?BIRD.TERN:BIRD.GULL;
    const bird=new Flyer(species,rng(),rng);
    const angle=i*.71, r=3+i*1.04;
    bird.place(habitat.x+Math.sin(angle)*r,habitat.h+4.4+i*.36,habitat.z+Math.cos(angle)*r,angle+1.25);
    bird.animate(0);
    result.push(bird);
  }
  return result;
}

function fishHabitat(region,spawn) {
  // Find the closest piece of water with a modest margin for the whole school.
  for(let d=8;d<230;d+=6)for(let a=0;a<36;a++){
    const x=spawn.x+d*Math.cos(a*Math.PI/18),z=spawn.z+d*Math.sin(a*Math.PI/18);
    if([[0,0],[6,0],[-6,0],[0,6],[0,-6]].every(([dx,dz])=>region.isOcean(x+dx,z+dz)))return {x,z};
  }
}

// The fallback uses the same anatomical vertices as BirdBatch. Splitting at
// the shoulder lets WebGL animate the wing beat with ordinary instance matrices.
function portableBirds(capacity) {
  const group=new T.Group(),parts=[];
  for(const species of [BIRD.GULL,BIRD.TERN]){
    const shape=buildBird(wingSpecies[species]), hinges=shape.joints.S;
    for(const side of [0,-1,1]){
      const pos=[],norm=[],rgb=[];
      const c=new T.Color();
      for(let i=0;i<shape.index.length;i+=3){
        const index=shape.index[i]*4,part=Math.round(shape.A[index+3]);
        if(part===8 || (part>=5?Math.sign(shape.A[index]):0)!==side)continue;
        for(let k=0;k<3;k++){
          const n=shape.index[i+k]*4,x=shape.A[n],y=shape.A[n+1],z=shape.A[n+2];
          const shade=part===3?0xd39b57:side&&Math.abs(x)>wingSpecies[species].span*.36?0x414a4b:
            shape.B[n+1]>.25&&(part===0||side)?0x9aa4ab:0xe4e4d9;
          c.setHex(shade);rgb.push(c.r,c.g,c.b);
          pos.push(x-(side?side*hinges[0]:0),y-(side?hinges[1]:0),z-(side?hinges[2]:0));
          norm.push(shape.B[n],shape.B[n+1],shape.B[n+2]);
        }
      }
      const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
      g.setAttribute("normal",new T.Float32BufferAttribute(norm,3));g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
      const m=new T.MeshStandardMaterial({roughness:.82,vertexColors:true,side:T.DoubleSide});
      const draw=new T.InstancedMesh(g,m,capacity);draw.frustumCulled=false;group.add(draw);
      parts.push({species,side,hinges,draw,count:0});
    }
  }
  const transform=new T.Object3D(),hinge=new T.Object3D(),jointMatrix=new T.Matrix4();
  return {group,begin(){for(const p of parts)p.count=0;},write(bird){
    const pose=bird.P;
    transform.position.fromArray(pose.pos);transform.quaternion.fromArray(pose.q);
    transform.scale.setScalar(pose.scale);transform.updateMatrix();
    for(const part of parts){
      if(part.species!==bird.species)continue;
      let matrix=transform.matrix;
      if(part.side){
        const side=part.side;
        hinge.position.set(side*part.hinges[0],part.hinges[1],part.hinges[2]);
        hinge.quaternion.set(pose.QA[0],side*pose.QA[1],side*pose.QA[2],pose.QA[3]);hinge.updateMatrix();
        matrix=jointMatrix.multiplyMatrices(transform.matrix,hinge.matrix);
      }
      part.draw.setMatrixAt(part.count++,matrix);
    }
  },commit(){for(const p of parts){p.draw.count=p.count;p.draw.instanceMatrix.needsUpdate=true;}}};
}

export function createFauna(region,native){
  const group=new T.Group();group.name="Coastal wildlife";
  const random=randomGenerator(52389),schoolSize=19,totalBirds=33;
  const habitats=["copa","beach","marina"].map(id=>{
    const spawn=id==="beach"?beachView:region.spawn(id);
    const dx=Math.sin(spawn.yaw),dz=-Math.cos(spawn.yaw);
    const h={id,x:spawn.x+dx*29-dz*6,z:spawn.z+dz*29+dx*6,h:region.groundHeight(spawn.x,spawn.z)};
    const sea=id==="copa"?undefined:fishHabitat(region,spawn);
    const fish=[];
    if(sea)for(let i=0;i<schoolSize;i++)fish.push({x:sea.x+2*Math.sin(i),z:sea.z+2*Math.cos(i),
      vx:.52,vz:.48,depth:.18+.38*random(),scale:.28+.18*random(),phase:random()*6.3});
    return {...h,birds:flock(h,random),sea,fish};
  });
  const nativeBatch=native?new BirdBatch({capacity:totalBirds}):null;
  if(nativeBatch){
    nativeBatch.material.mrtNode=null;
    nativeBatch.mesh.name="Coastal birds";group.add(nativeBatch.mesh);
  }
  const portable=nativeBatch?null:portableBirds(totalBirds);
  if(portable)group.add(portable.group);

  const geometry=fishGeometry(fishSpecies.mullet,{lod:2,eyes:true});
  const m=new T.MeshStandardNodeMaterial({color:0x8ba5a2,roughness:.31,metalness:.48,side:T.DoubleSide});
  const clock=uniform(0),tail=float(.48).sub(positionLocal.z).max(0);
  m.positionNode=positionLocal.add(vec3(sin(clock.mul(13).add(instanceIndex.toFloat().mul(.97)).add(tail.mul(6))).mul(tail.pow(2)).mul(.12),0,0));
  const fishBatch=new T.InstancedMesh(geometry,m,schoolSize*2);fishBatch.name="Mullet schools";
  fishBatch.frustumCulled=false;fishBatch.count=0;group.add(fishBatch);
  const transform=new T.Object3D();let time=0;
  function update(dt,x,z){
    dt=Math.min(.12,Math.max(0,dt));time+=dt;clock.value=time;
    nativeBatch?.begin();portable?.begin();let count=0,birds=0;
    for(const h of habitats){
      if(Math.hypot(x-h.x,z-h.z)>430)continue;
      const flock=h.birds;
      const phase=time*.223, tx=h.x+Math.sin(phase)*24,tz=h.z+Math.cos(phase)*16;
      for(let i=0;i<flock.length;i++){
        const b=flock[i];let avoidX=0,avoidZ=0,alignX=0,alignZ=0,n=0;
        for(const other of flock){if(other===b)continue;
          const dx=b.x-other.x,dz=b.z-other.z,rr=dx*dx+dz*dz;
          if(rr<22&&rr>.001){avoidX+=dx/rr*7;avoidZ+=dz/rr*7;}
          if(rr<72){alignX+=other.vx;alignZ+=other.vz;n++;}
        }
        b.steer(dt,tx+Math.sin(i)*6+avoidX+(n?alignX/n:0),h.h+5.5+Math.sin(phase+i)*2+i*.28,
          tz+Math.cos(i)*6+avoidZ+(n?alignZ/n:0),7.5+i*.16,1.05,1.6);
        b.animate(dt);nativeBatch?.write(b.P);portable?.write(b);birds++;
      }
      const sea=h.sea;if(!sea)continue;
      for(let i=0;i<h.fish.length;i++){
        const f=h.fish[i],turn=time*.41+f.phase*.18;
        const goalX=sea.x+Math.sin(turn)*3,goalZ=sea.z+Math.cos(turn*.92)*3;
        let ax=(goalX-f.x)*.31,az=(goalZ-f.z)*.31;
        for(const other of h.fish){if(other===f)continue;const dx=f.x-other.x,dz=f.z-other.z;
          const d2=dx*dx+dz*dz;if(d2>.001 && d2<.8){ax+=dx/d2*.12;az+=dz/d2*.12;}}
        f.vx+=(ax-.35*f.vx)*dt;f.vz+=(az-.35*f.vz)*dt;
        const nx=f.x+f.vx*dt,nz=f.z+f.vz*dt;
        if(region.isOcean(nx,nz)){f.x=nx;f.z=nz;}else{f.vx=(sea.x-f.x)*.6;f.vz=(sea.z-f.z)*.6;}
        // A short feeding leap breaks the surface; most of the school stays submerged.
        const cycle=(time+f.phase*1.7+i*.81)%8.4,jump=cycle<.61?Math.sin(Math.PI*cycle/.61):0;
        transform.position.set(f.x,-f.depth+1.04*jump,f.z);
        transform.rotation.set(-jump*.55,Math.atan2(f.vx,f.vz)+.075*Math.sin(time*11+f.phase),.08*Math.sin(time*3+f.phase),"YXZ");
        transform.scale.setScalar(f.scale);transform.updateMatrix();fishBatch.setMatrixAt(count++,transform.matrix);
      }
    }
    nativeBatch?.commit();portable?.commit();fishBatch.count=count;fishBatch.instanceMatrix.needsUpdate=true;
    group.visible=birds>0||count>0;group.userData.birds=birds;group.userData.fish=count;
  }
  return {group,update,dispose(){
    group.removeFromParent();group.traverse(node=>{if(node.isMesh){node.geometry.dispose();node.material.dispose();if(node.isInstancedMesh)node.dispose();}});
  }};
}
