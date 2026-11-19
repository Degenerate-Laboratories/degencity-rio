import * as T from "three/webgpu";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {region} from "./regional";
import {cableways,peaks} from "./regional-landscape-height";

type V=[number,number,number];
/** Original, distant silhouettes for the public Corcovado and Sugarloaf sights. */
class Sculpture {
  parts:T.BufferGeometry[]=[];
  part(geo:T.BufferGeometry,color:number,at:V,rotation:V=[0,0,0],scale:V=[1,1,1]){
    const g=geo.index?geo.toNonIndexed():geo;
    if(g!==geo)geo.dispose();g.deleteAttribute("uv");g.computeVertexNormals();
    g.scale(...scale);g.rotateX(rotation[0]);g.rotateY(rotation[1]);g.rotateZ(rotation[2]);g.translate(...at);
    const c=new T.Color(color),values=new Float32Array(g.getAttribute("position").count*3);
    for(let i=0;i<values.length;i+=3)values.set([c.r,c.g,c.b],i);
    g.setAttribute("color",new T.BufferAttribute(values,3));this.parts.push(g);
  }
  block(at:V,size:V,color:number,yaw=0){this.part(new T.BoxGeometry(...size),color,at,[0,yaw,0]);}
  bar(a:V,b:V,r:number,color:number){
    const from=new T.Vector3(...a),to=new T.Vector3(...b),dir=to.clone().sub(from);
    const g=new T.CylinderGeometry(r,r,dir.length(),6);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    from.lerp(to,.5);this.part(g,color,[from.x,from.y,from.z]);
  }
  mesh(material:T.Material,name:string){
    const geometry=mergeGeometries(this.parts,false);for(const p of this.parts)p.dispose();geometry.computeBoundingSphere();
    const m=new T.Mesh(geometry,material);m.name=name;return m;
  }
}
function corcovado(staticArt:Sculpture){
  const peak=peaks.find(p=>p.name==="Corcovado")!,x=peak.x,z=peak.z;
  const h=region.baseHeight(x,z),robe=0xe2dbbe,shade=0xcccbba;
  staticArt.block([x,h+1,z],[12,3,13],0x6d7573);
  staticArt.block([x,h+4.5,z],[8,6,8.2],0x888e86);
  staticArt.block([x,h+7.5,z],[9.1,1,9.7],0xb0ac9a);
  // The Atlantic-facing figure has a splayed robe, tapered sleeves, neck and head.
  // Coordinates are local metres, with the 28m arm-span along the north/south axis.
  const rings=[[.1,3.15],[1.2,3.05],[4.8,2.75],[10,2.28],[15,1.95],[19,2.22],[21.7,1.75],[23.0,1.25]];
  const shell=new T.LatheGeometry(rings.map(([y,r])=>new T.Vector2(r,y)),10);
  staticArt.part(shell,robe,[x,h+8,z],[0,-.1,0],[.86,1,1.14]);
  for(const sign of [-1,1]){
    const outer=z+sign*12.1,mid=z+sign*6.4;
    staticArt.bar([x,h+28.8,z+sign*1.25],[x+.18,h+29.1,mid],1.7,robe);
    staticArt.bar([x+.18,h+29.1,mid],[x+.4,h+29.8,outer],1.03,shade);
    staticArt.part(new T.SphereGeometry(1,7,5),robe,[x+.41,h+30.1,z+13*sign],[0,0,0],[.65,.61,1.14]);
    staticArt.bar([x+.36,h+10,z+sign*1.4],[x+1.5,h+25,z+sign*.67],.24,shade);
  }
  staticArt.part(new T.CylinderGeometry(.8,1.15,2.2,8),robe,[x,h+31.2,z]);
  staticArt.part(new T.SphereGeometry(1,11,8),shade,[x,h+35,z],[0,0,-.07],[1.48,2.95,1.57]);
  staticArt.part(new T.SphereGeometry(1,7,5),robe,[x+.32,h+34.6,z],[0,0,0],[1.5,1.89,1.29]);
}
function gondola(material:T.Material){
  const p=new Sculpture();
  p.block([0,.24,0],[3.3,.46,5.2],0x788b98);
  p.block([0,1.35,0],[3.0,1.76,4.91],0x789eaa);
  p.block([0,2.24,0],[3.36,.28,5.24],0xe3e2d2);
  for(const x of [-1.53,1.53])for(const z of [-2.4,-.8,.8,2.4])p.block([x,1.35,z],[.11,1.8,.13],0xceccbe);
  p.bar([-.9,2.38,0],[0,5.35,0],.11,0x64645f);p.bar([.9,2.38,0],[0,5.35,0],.11,0x64645f);
  return p.mesh(material,"Bondinho · original observation cabin");
}

export function createRegionalLandmarks(group:T.Group){
  const material=new T.MeshLambertMaterial({vertexColors:true});
  const built=new Sculpture();corcovado(built);
  const cars:{mesh:T.Mesh,line:(t:number,d:number)=>V,phase:number,offset:number}[]=[];
  cableways.forEach((way,i)=>{
    const a=way.points[0],b=way.points[way.points.length-1],dx=b[0]-a[0],dz=b[1]-a[1];
    const length=Math.hypot(dx,dz),nx=-dz/length,nz=dx/length;
    const start=region.baseHeight(a[0],a[1])+10,end=region.baseHeight(b[0],b[1])+10;
    function line(t:number,offset:number):V{
      return [a[0]+dx*t+nx*offset,start+(end-start)*t-4*t*(1-t)*length*.042,a[1]+dz*t+nz*offset];
    }
    for(const [endX,endZ,high] of [[a[0],a[1],start],[b[0],b[1],end]]){
      const yaw=Math.atan2(dx,dz);
      built.block([endX,high-7.8,endZ],[14,3.4,20.3],0x8b9291,yaw);
      built.block([endX,high+1.1,endZ],[14.4,.6,20.8],0x92b2af,yaw);
      for(const side of [-1,1])for(const along of [-1,1]){
        const x=endX+nx*6*side+dx/length*7.5*along,z=endZ+nz*6*side+dz/length*7.5*along;
        built.bar([x,high-6.3,z],[x,high+1,z],.35,0x6c7372);
      }
    }
    for(const offset of [-3.4,3.4]){
      for(let j=0;j<14;j++)built.bar(line(j/14,offset),line((j+1)/14,offset),.075,0x424b4b);
      const mesh=gondola(material);mesh.rotation.y=Math.atan2(dx,dz);group.add(mesh);
      cars.push({mesh,line,phase:i*.64+(offset<0?0:Math.PI),offset});
    }
  });
  const solid=built.mesh(material,"Corcovado and Parque Bondinho · public skyline");group.add(solid);
  return {update(time:number){
    for(const car of cars){
      const t=(1-Math.cos(time*.000098+car.phase))*.49+.01,[x,y,z]=car.line(t,car.offset);
      car.mesh.position.set(x,y-5.4,z);
    }
  },dispose(){
    for(const m of [solid,...cars.map(c=>c.mesh)]){m.removeFromParent();m.geometry.dispose();m.dispose();}
    material.dispose();
  }};
}
