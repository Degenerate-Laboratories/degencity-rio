import * as T from "three/webgpu";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {region} from "./regional";
import {peaks} from "./regional-landscape-height";
import {cableSpans} from "./bondinho";
import {createCabins} from "./bondinho-cabins";
import {createRopes} from "./bondinho-ropes";
import {pbrSurface} from "./surfaces";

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
export function createRegionalLandmarks(group:T.Group){
  const material=new T.MeshLambertMaterial({vertexColors:true});
  const built=new Sculpture();corcovado(built);
  const metal=pbrSurface("worn_corrugated_iron",0xffffff,.055);
  // Painted sheet and aluminium retain the rolled metal roughness under their enamel.
  metal.map?.dispose();metal.map=null;metal.vertexColors=true;metal.metalness=.28;metal.roughness=.76;
  const glass=new T.MeshStandardMaterial({color:0xa3d7db,metalness:.23,roughness:.16,opacity:.20,
    transparent:true,side:T.DoubleSide,depthWrite:false});
  glass.forceSinglePass=true;
  const teak=pbrSurface("teak_veneer",0xf5e0c2,.3);teak.vertexColors=true;
  const cabins=createCabins(group,metal,glass,teak),ropes=createRopes();group.add(ropes);
  cableSpans.forEach(span=>{
    const {a,b,ux,uz,nx,nz,yaw}=span;
    for(const [endX,endZ,high] of [[a[0],a[1],span.fromY+5.4],[b[0],b[1],span.toY+5.4]]){
      built.block([endX,high-7.1,endZ],[14,3.4,20.3],0x8b9291,yaw);
      built.block([endX,high+1.1,endZ],[14.4,.6,20.8],0x92b2af,yaw);
      for(const side of [-1,1])for(const along of [-1,1]){
        const x=endX+nx*6*side+ux*7.5*along,z=endZ+nz*6*side+uz*7.5*along;
        built.bar([x,region.terrainHeight(x,z)-.4,z],[x,high+1,z],.35,0x6c7372);
      }
    }
  });
  const solid=built.mesh(material,"Corcovado and Parque Bondinho · public skyline");group.add(solid);
  return {update:cabins.update,dispose(){
    cabins.dispose();ropes.removeFromParent();ropes.geometry.dispose();ropes.material.dispose();
    solid.removeFromParent();solid.geometry.dispose();solid.dispose();
    for(const m of [metal,teak]){
      for(const texture of new Set([m.map,m.normalMap,m.roughnessMap,m.aoMap]))texture?.dispose();
      m.dispose();
    }
    material.dispose();glass.dispose();
  }};
}
