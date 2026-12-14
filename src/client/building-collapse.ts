import * as T from "three/webgpu";
import {forLotFaces,hitBuilding,retireLot,type Lot} from "../world/building-damage";
import {insideShape} from "../world/geography";
import {region} from "../world/regional";
import {random} from "../world/venue-kit";
import {aircraftBurst} from "./aircraft-burst";
import {collapseDebris} from "./collapse-debris";
import {collapseSound} from "./collapse-sound";

const {clamp,smoothstep}=T.MathUtils;
export const collapseDuration=10;
// The first two seconds play at 32%. Integrate a linear ramp so the scene
// arrives at full speed without a cut, regardless of the render frame rate.
export function collapseTime(seconds:number){
  const s=clamp(seconds,0,collapseDuration);
  return .32*s+.68/12*(Math.max(0,s-2)**2-Math.max(0,s-8)**2);
}

// Project the actual outer contour onto the screen's horizontal axis. For
// each sample take the nearest face, including setbacks and angled corners.
function facadeCues(lot:Lot,base:T.Vector3,height:number,view:T.Vector3){
  const {x,z}=view;
  const edge=lot.rings[0].map(([px,pz])=>{
    const dx=px+lot.owner.offset.x-base.x,dz=pz+lot.owner.offset.z-base.z;
    return {u:z*dx-x*dz,v:x*dx+z*dz};
  });
  const lo=Math.min(...edge.map(p=>p.u)),hi=Math.max(...edge.map(p=>p.u));
  const count=clamp(Math.round((hi-lo)/6),4,7),pulses=[];
  const rand=random(817+lot.index);
  for(const [wave,start] of [.9,1.8,2.85].entries()){
    for(let i=0;i<count;i++){
      const f=(wave===1?count-1-i:i)/(count-1),u=lo+(.07+.86*f)*(hi-lo);
      let v=-Infinity;
      for(let j=0;j<edge.length;j++){
        const a=edge[j],b=edge[(j+1)%edge.length];
        if((a.u>u)===(b.u>u))continue;
        v=Math.max(v,a.v+(b.v-a.v)*(u-a.u)/(b.u-a.u));
      }
      if(!Number.isFinite(v))continue;
      const dir=new T.Vector3(x+z*(f-.5),0,z-x*(f-.5)).normalize();
      const at=start+.42*i/(count-1)+rand()*.035;
      const y=height*[.21,.52,.32][wave]*(.92+.16*rand());
      const point=new T.Vector3(z*u+x*v,y,z*v-x*u).add(base).addScaledVector(dir,.42);
      const scale=clamp((hi-lo)/count*.94+height*.044,2.6,9)*(.83+rand()*.31);
      pulses.push({point,dir,scale,at});
    }
  }
  return pulses;
}

// The roof travels as a single mass. Once the traveling fold reaches a
// storey its panels turn in, revealing the cut edges of the floors behind.
function descent(t:number){return Math.min(1.16,(Math.max(0,t-1.04)/2.98)**2);}
function floors(lot:Lot,parent:T.Object3D,base:T.Vector3,height:number){
  const contours=lot.rings.map(ring=>ring.map(([x,z])=>new T.Vector2(
    x+lot.owner.offset.x-base.x,base.z-z-lot.owner.offset.z)));
  const shape=new T.Shape(contours[0]);
  shape.holes=contours.slice(1).map(ring=>new T.Path(ring));
  const deck=new T.ExtrudeGeometry(shape,{depth:.39,bevelEnabled:false}).rotateX(-Math.PI/2);
  const n=clamp(Math.round(height/3.25),2,32);
  const mesh=new T.InstancedMesh(deck,new T.MeshStandardMaterial({roughness:1}),n-1);
  mesh.name="Folding storeys";mesh.position.copy(base);mesh.frustumCulled=false;parent.add(mesh);
  const pose=new T.Object3D(),color=new T.Color();
  for(let i=1;i<n;i++)mesh.setColorAt(i-1,color.setHex(i%2?0x817363:0x63594d));
  return {
    update(t:number){
      const fall=descent(t);
      mesh.visible=t>.88;
      if(!mesh.visible)return;
      for(let i=1;i<n;i++){
        const level=i/n,y=(level-fall)*height;
        const bend=smoothstep(fall,level-.16,level+.05);
        pose.position.set(0,Math.max(-1.2,y),0);
        pose.rotation.set(.019*Math.sin(i)*bend,0,.043*Math.cos(i*2)*bend);
        const w=.966-.38*bend;
        pose.scale.set(w,1,w);pose.updateMatrix();mesh.setMatrixAt(i-1,pose.matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
    },
    dispose(){mesh.removeFromParent();deck.dispose();mesh.material.dispose();mesh.dispose();}
  };
}

// Split long façade triangles only on impact. Keep the exact texture coordinates,
// light normals and vertex colours so the first frame still looks like this lot.
function fragments(lot:Lot,parent:T.Object3D,base:T.Vector3,height:number,hit:T.Vector3,pulses:ReturnType<typeof facadeCues>){
  const slabs=floors(lot,parent,base,height),rand=random(914+lot.index);
  const lights=pulses.map(({at,point,scale})=>({at,x:point.x-base.x,y:point.y-base.y,z:point.z-base.z,range:scale**2*4}));
  const layers:{mesh:T.Mesh;source:Float32Array;motion:number[];tint:Float32Array}[]=[];
  forLotFaces(lot,(batch,start,end)=>{
    const attr=batch.geometry.attributes,geometry=new T.BufferGeometry();
    const xyz:number[]=[],uv:number[]=[],rgb:number[]=[],normal:number[]=[],motion:number[]=[];
    const vertex=(i:number)=>[attr.position.getX(i),attr.position.getY(i),attr.position.getZ(i),
      attr.uv.getX(i),attr.uv.getY(i),attr.color.getX(i),attr.color.getY(i),attr.color.getZ(i)];
    const distance=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
    const budget=Math.max(0,Math.min(6,Math.floor(Math.log2(12000/(end-start)))));
    for(let i=start;i<end;i+=3){
      const add=(a:number[],b:number[],c:number[],depth:number)=>{
        if(depth){
          const ab=distance(a,b),bc=distance(b,c),ca=distance(c,a);
          if(Math.max(ab,bc,ca)>5){
            if(bc>=ab&&bc>=ca)[a,b,c]=[b,c,a];
            else if(ca>=ab)[a,b,c]=[c,a,b];
            const mid=a.map((v,j)=>(v+b[j])*.5);
            add(a,mid,c,depth-1);add(mid,b,c,depth-1);return;
          }
        }
        const level=clamp(((a[1]+b[1]+c[1])/3+lot.owner.offset.y-base.y)/height,.03,1);
        motion.push(level,rand()-.5,rand()-.5);
        for(const v of [a,b,c]){
          xyz.push(v[0]+lot.owner.offset.x-base.x,v[1]+lot.owner.offset.y-base.y,v[2]+lot.owner.offset.z-base.z);
          uv.push(v[3],v[4]);rgb.push(v[5],v[6],v[7]);
          normal.push(attr.normal.getX(i),attr.normal.getY(i),attr.normal.getZ(i));
        }
      };
      add(vertex(i),vertex(i+1),vertex(i+2),budget);
    }
    geometry.setAttribute("position",new T.Float32BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geometry.setAttribute("color",new T.Float32BufferAttribute(rgb,3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute("normal",new T.Float32BufferAttribute(normal,3));
    const mesh=new T.Mesh(geometry,batch.userData.solid??batch.material);
    mesh.name="Collapsing façade";mesh.position.copy(base);mesh.frustumCulled=false;parent.add(mesh);
    layers.push({mesh,source:new Float32Array(xyz),motion,tint:new Float32Array(rgb)});
  });
  return {
    update(t:number){
      slabs.update(t);
      const drop=descent(t);
      const impact=1-smoothstep(t,.02,.78);
      const tilt=.032*smoothstep(t,1.45,3.67);
      for(const {mesh,source,motion,tint} of layers){
        const p=mesh.geometry.attributes.position,color=mesh.geometry.attributes.color;
        for(let i=0;i<source.length;i+=9){
          const k=i/3,level=motion[k],rx=motion[k+1],rz=motion[k+2];
          const fold=smoothstep(drop,level-.14+.12*rx,level+.05+.07*rz);
          const bow=4*fold*(1-fold);
          const scale=1-.57*fold,shade=1-.7*fold;
          // Reflected light on the local building material only. No scene-wide
          // light changes or shader compilation when a wave starts.
          const cx=(source[i]+source[i+3]+source[i+6])/3,cz=(source[i+2]+source[i+5]+source[i+8])/3;
          let glow=0;
          for(const v of lights){
            const age=t-v.at;
            if(age<0||age>.56)continue;
            const d=(cx-v.x)**2+(cz-v.z)**2+((level-drop)*height-v.y)**2;
            glow+=Math.max(0,1-d/v.range)*(1-age/.56);
          }
          glow=Math.min(1.9,glow);
          for(let j=i;j<i+9;j+=3){
            const x=source[j],y=source[j+1],z=source[j+2];
            const near=(x-hit.x)**2+(y-hit.y)**2+(z-hit.z)**2;
            const kick=(1-impact)*Math.max(0,1-near/70);
            p.array[j]=x*scale+rx*(bow*4+kick*6);
            p.array[j+1]=Math.max(-1.6,y-drop*height+tilt*(x-z*.51)-kick*(1+3*rz)
              +bow*(rz*(x-cx)+rx*(z-cz)))-fold*.7;
            p.array[j+2]=z*scale+rz*(bow*4+kick*6);
            const heat=glow+impact*4*Math.max(0,1-near/175);
            color.array[j]=tint[j]*shade+heat*2.9;
            color.array[j+1]=tint[j+1]*shade+heat*.59;
            color.array[j+2]=tint[j+2]*shade+heat*.074;
          }
        }
        p.needsUpdate=color.needsUpdate=true;
      }
    },
    dispose(){
      slabs.dispose();
      for(const {mesh} of layers){mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();}
      layers.length=0;
    }
  };
}

// Leave the low, traversable wreckage in this visit only. All textures and
// meshes are local. A new campaign reload builds an intact city.
function rubble(parent:T.Object3D,lot:Lot,base:T.Vector3,size:T.Vector3){
  const rnd=random(lot.index+107);
  const count=clamp(Math.round(size.x*size.z*.75),70,440),offset=lot.owner.offset;
  const chunks=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:1}),count);
  // Broken floor plates and dark framing above the smaller aggregate. Give
  // the plates a torn edge and darker cut faces, using one shared geometry.
  const plate=new T.BoxGeometry(1,1,1,3,1,2);
  const {position,normal}=plate.attributes,shade=new Float32Array(position.count*3);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    position.setX(i,x+Math.sin(z*14+x*11)*.068+y*.046);
    position.setZ(i,z+Math.sin(x*17-z*7)*.075);
    const light=normal.getY(i)>.5?1:.48;
    shade.fill(light,i*3,i*3+3);
  }
  plate.computeVertexNormals();plate.setAttribute("color",new T.BufferAttribute(shade,3));
  const plates=new T.InstancedMesh(plate,new T.MeshStandardMaterial({roughness:1,vertexColors:true}),Math.ceil(count/4));
  plates.receiveShadow=true;chunks.add(plates);
  const pose=new T.Object3D(),color=new T.Color();
  const palette=[0x595751,0x3f3c38,0x958673,0xa49284,0x655b52,0x292928,0x6c6866];
  chunks.name="Collapsed building · rubble";chunks.position.copy(base);
  let n=0,placed=0;
  for(let i=0;i<count*12&&n<count;i++){
    const dx=(rnd()-.5)*size.x,dz=(rnd()-.5)*size.z,x=base.x+dx,z=base.z+dz;
    if(!insideShape(x-offset.x,z-offset.z,lot.rings))continue;
    const y=region.terrainHeight(x,z),scale=Math.min(2.7,Math.min(size.x,size.z)*.19)*(.32+.68*rnd());
    const rim=Math.min(1,2*Math.hypot(dx/size.x,dz/size.z));
    pose.position.set(dx,y-base.y+.05+rnd()*(1-rim)*1.22,dz);
    pose.rotation.set(rnd()*.4,rnd()*Math.PI,rnd()*.31);
    pose.scale.set(scale,.16+rnd()*.72,scale*.68);
    pose.updateMatrix();chunks.setMatrixAt(n,pose.matrix);
    if(n%4===0){
      const frame=n%12===0;
      pose.position.y+=pose.scale.y*.68;
      pose.rotation.x-=.21;pose.rotation.z=(rnd()-.5)*.98;
      pose.scale.set(scale*(frame?2.25:1.67),frame?.16:.22+rnd()*.25,frame?.18:scale*.95);
      pose.updateMatrix();plates.setMatrixAt(placed,pose.matrix);
      plates.setColorAt(placed++,color.setHex(frame?0x473831:n%8?0xb4a99a:0x918b83));
    }
    chunks.setColorAt(n++,color.setHex(palette[i%palette.length]));
  }
  // Keep the empty lots even after their decorative piles age out. Bound
  // the number of additional geometry buffers and draw calls on a long run.
  const piles=parent.children.filter(m=>m.name===chunks.name);
  if(piles.length>=24){
    const oldest=piles[0] as typeof chunks;
    const offcuts=oldest.children[0] as typeof plates;
    offcuts.geometry.dispose();offcuts.material.dispose();offcuts.dispose();
    oldest.removeFromParent();oldest.geometry.dispose();oldest.material.dispose();oldest.dispose();
  }
  plates.count=placed;chunks.count=n;chunks.receiveShadow=true;parent.add(chunks);
  return chunks;
}

export function buildingCollapse(parent:T.Object3D,camera:T.PerspectiveCamera,lot:Lot,hit:T.Vector3,liner:boolean){
  const size=lot.bounds.getSize(new T.Vector3()),base=lot.bounds.getCenter(new T.Vector3());
  const radius=Math.max(size.x,size.z)*.5;
  base.y=Math.min(lot.bounds.max.y-1,region.terrainHeight(base.x,base.z));
  const height=size.y=lot.bounds.max.y-base.y;
  const start=camera.position.clone(),view=start.clone().sub(base);view.y=0;
  if(view.lengthSq()<1)view.set(0,0,1);
  view.normalize();
  const pulses=facadeCues(lot,base,height,view);
  const walls=fragments(lot,parent,base,height,hit.clone().sub(base),pulses);
  const pile=rubble(parent,lot,base,size);
  retireLot(lot);
  const sound=collapseSound();
  const burst=aircraftBurst(parent,hit,base,radius,height,liner,pulses);
  const debris=collapseDebris(parent,base,size,hit,pulses);
  // Pick a clear side of the street for a single continuous, rising pullback.
  // Probe once after retirement, when the old building no longer blocks the ray.
  const focus=base.clone();focus.y+=height*.23;
  const end=new T.Vector3(),axis=new T.Vector3(0,1,0);
  const distance=Math.max(33,1.96*radius,height*1.12);
  for(const [arc,up] of [[.36,.84],[-.36,.84],[0,1.08],[.18,1.42],[0,1.85]]){
    end.copy(view).applyAxisAngle(axis,arc).multiplyScalar(distance).add(base);
    end.y+=Math.max(21,height*up,radius*up);
    if(!hitBuilding([[focus,end]]))break;
  }
  const target=new T.Vector3(),eye=new T.Vector3();
  const lens=camera.fov;
  let gone=false;
  function removeWalls(){if(!gone){walls.dispose();gone=true;}}
  return {
    update(t:number){
      const travel=1-Math.exp(-1.16*t),fall=smoothstep(t,1.76,4.25);
      eye.lerpVectors(start,end,travel);
      const slide=Math.sin(t*.44)*distance*.095;
      eye.x+=view.z*slide;eye.z-=view.x*slide;
      eye.y+=Math.min(height,39)*.21*fall;
      const shake=.28*Math.exp(-t*4)+.32*Math.exp(-Math.abs(t-3.92)*4)
        +.078*(smoothstep(t,.9,1.3)-smoothstep(t,3.4,4));
      eye.y+=Math.sin(t*47)*shake;eye.x+=Math.sin(t*61)*shake;
      camera.position.copy(eye);
      target.lerpVectors(hit,base,travel);target.y+=height*(.49-.41*fall)*travel;
      camera.lookAt(target);
      camera.fov=lens+(55-lens)*smoothstep(t,.36,2.2)+6*smoothstep(t,3.4,4.23)-10*smoothstep(t,4.6,6.6);
      camera.updateProjectionMatrix();
      if(t<4.26)walls.update(t);else removeWalls();
      pile.scale.y=Math.max(.001,smoothstep(t,2.6,4.14));pile.visible=t>2.6;
      debris.update(t);burst.update(t,camera);sound.update(t);
    },
    dispose(){
      removeWalls();burst.dispose();debris.dispose();sound.dispose();pile.visible=true;pile.scale.y=1;
      camera.fov=lens;camera.updateProjectionMatrix();
    }
  };
}
