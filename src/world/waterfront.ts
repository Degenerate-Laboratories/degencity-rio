import * as T from "three/webgpu";
import {attribute} from "three/tsl";
import {region} from "./regional";
import {walkDirection,isBeach,sandElevation,beachWaterline} from "./beach-ground";
import {parasolModel,chairModel,kioskModel,beachBench,beachLight,coolerModel,postoModel,rackModel,exerciseBars,volleyballNet} from "./beach-props";
import {createStreetTrees,type StreetTree} from "./street-detail-botany";
import {createPromenade} from "./prom-mesh";
import {random} from "./venue-kit";
import {lunchKiosk} from "./copa-workplaces";
import data from "./data/waterfront.json";

type Placement={x:number;y:number;z:number;yaw:number;scale:number};
type Cell={cx:number;cz:number;objects:Map<string,Placement[]>;trees:StreetTree[]; group?:T.Group};
const cellSize=144;

export function createWaterfront() {
  const group=new T.Group();group.name="Orla de Copacabana e Leme";
  const promenade=createPromenade();group.add(promenade);
  const material=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide});
  const finish=attribute("pbr","vec2");material.roughnessNode=finish.x;material.metalnessNode=finish.y;
  const cells=new Map<string,Cell>(),geometries=new Map<string,T.BufferGeometry>();
  const collision=new Map<string,{x:number;z:number;r:number}[]>();
  const cell=(x:number,z:number)=>{
    const a=Math.floor(x/cellSize),b=Math.floor(z/cellSize),key=a+","+b;
    let c=cells.get(key);if(!c){c={cx:(a+.5)*cellSize,cz:(b+.5)*cellSize,objects:new Map(),trees:[]};cells.set(key,c);}
    return c;
  };
  const solid=(x:number,z:number,r:number)=>{
    for(let a=Math.floor((x-r-2)/24);a<=Math.floor((x+r+2)/24);a++)for(let b=Math.floor((z-r-2)/24);b<=Math.floor((z+r+2)/24);b++){
      const k=a+","+b,v=collision.get(k),p={x,z,r};
      if(v)v.push(p);else collision.set(k,[p]);
    }
  };
  const place=(key:string,x:number,z:number,yaw:number,scale=1,sand=false)=>{
    const tile=cell(x,z),items=tile.objects.get(key),p={x,z,y:(sand?sandElevation(beachWaterline(x,z)):region.terrainHeight(x,z))+(sand?.014:.18),yaw,scale};
    if(items)items.push(p);else tile.objects.set(key,[p]);
  };
  for(const row of data.places){
    const [id,kind,x,z,param]=row as [number,string,number,number,number?],yaw=walkDirection(x,z);
    const rng=random(id);
    switch(kind){
      case "tree":
        cell(x,z).trees.push({x,z,y:region.terrainHeight(x,z),palm:id%5!==0,seed:id,height:6.2+rng()*3.9});
        solid(x,z,.15);
        break;
      case "kiosk": {
        const s=Math.min(1.26,Math.max(.86,(param??4.4)/4.4));
        if(id!==lunchKiosk.id){place("kiosk"+id%3,x,z,yaw,s);solid(x,z,1.94*s);}
        for(const dir of [-1,1]){
          const oz=dir*(4.5+rng()*.9),px=x+Math.sin(yaw)*oz,pz=z+Math.cos(yaw)*oz;
          place("parasol"+id%5,px,pz,yaw,.84);
          for(const n of [-1,1])place("chair"+id%5,px+n*.76*Math.cos(yaw),pz-n*.76*Math.sin(yaw),yaw-n*1.28);
        }
        break;
      }
      case "posto":
        place("posto"+param,x,z,yaw);
        for(const n of [-2,0,2])solid(x+n*Math.sin(yaw),z+n*Math.cos(yaw),1.93);
        break;
      case "street_lamp":place("light",x,z,yaw);solid(x,z,.10);break;
      case "fitness_station":place("bars",x,z,yaw);break;
      case "bicycle_rental":
      case "bicycle_parking":place("rack",x,z,yaw);break;
      case "bench":place("bench",x,z,yaw);break;
      case "lifeguard":place("parasol2",x,z,yaw);place("chair2",x+.5,z+.4,yaw);break;
    }
  }
  // Beach concessions group their chairs and parasols in small irregular clusters.
  // The map supplies the sand/water boundary. Individual concessions and games are fictional.
  const rng=random(814260),courts:{x:number;z:number}[]=[];
  for(const line of data.shore) {
    let next=8,along=0,station=0;
    for(let i=1;i<line.length;i++) {
      const a=line[i-1],b=line[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(len<.05)continue;
      for(;next<along+len;next+=11+rng()*15,station++){
        const t=(next-along)/len,px=a[0]+t*dx,pz=a[1]+t*dz,ux=dx/len,uz=dz/len;
        const nx=uz,nz=-ux,back=19+rng()*43,bx=px+nx*back,bz=pz+nz*back;
        if(!isBeach(bx,bz))continue;
        const yaw=Math.atan2(ux,uz),theme=Math.floor(rng()*5);
        if(station%32===10 && isBeach(bx+ux*9,bz+uz*9) && isBeach(bx-ux*9,bz-uz*9)){
          place("net",bx,bz,yaw,1,true);courts.push({x:bx,z:bz});continue;
        }
        for(let j=0;j<(station%3===0?4:2);j++) {
          const side=(j%2)*3.5+(rng()-.5)*2,deep=Math.floor(j/2)*4.8+rng()*1.7;
          const x=bx+ux*side+nx*deep,z=bz+uz*side+nz*deep;
          if(!isBeach(x,z)||courts.some(c=>Math.hypot(c.x-x,c.z-z)<11))continue;
          place("parasol"+theme,x,z,yaw+rng()*.55,.9+rng()*.24,true);
          place("chair"+(theme+j)%5,x-nx*.78+ux*.48,z-nz*.78+uz*.48,yaw+Math.PI*.5+.22*rng(),1,true);
          if(j===0){place("cooler",x+nx*.45,z+nz*.45,yaw+rng(),1,true);place("chair"+theme,x-nx*.74-ux*.55,z-nz*.74-uz*.55,yaw+Math.PI*.5-.17,1,true);}
        }
      }
      along+=len;
    }
  }
  const make=(key:string)=>{
    if(key.startsWith("parasol"))return parasolModel(+key.slice(7));
    if(key.startsWith("chair"))return chairModel(+key.slice(5));
    if(key.startsWith("kiosk"))return kioskModel(+key.slice(5));
    if(key.startsWith("posto"))return postoModel(+key.slice(5));
    const single:Record<string,()=>T.BufferGeometry>={cooler:coolerModel,light:beachLight,rack:rackModel,bench:beachBench,bars:exerciseBars,net:volleyballNet};
    return single[key]();
  };
  const pose=new T.Object3D();
  function load(tile:Cell){
    const root=new T.Group();
    for(const [key,items] of tile.objects){
      let geo=geometries.get(key);if(!geo){geo=make(key);geometries.set(key,geo);}
      const mesh=new T.InstancedMesh(geo,material,items.length);
      items.forEach((p,i)=>{pose.position.set(p.x,p.y,p.z);pose.rotation.set(0,p.yaw,0);pose.scale.setScalar(p.scale);pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);});
      mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();root.add(mesh);
    }
    if(tile.trees.length)createStreetTrees(root,tile.trees);
    tile.group=root;group.add(root);
  }
  function unload(tile:Cell) {
    const g=tile.group;if(!g)return;
    const owned=new Set<T.Material>(),geo=new Set<T.BufferGeometry>();
    for(const child of g.children){
      const mesh=child as T.InstancedMesh;
      if(mesh.isInstancedMesh)mesh.dispose();
      if(mesh.material!==material){geo.add(mesh.geometry);for(const m of [mesh.material].flat())owned.add(m);}
    }
    geo.forEach(g=>g.dispose());owned.forEach(m=>{(m as T.MeshStandardMaterial).map?.dispose();m.dispose();});
    g.clear();g.removeFromParent();tile.group=undefined;
  }
  let lastX=Infinity,lastZ=Infinity;
  return {group,update(x:number,z:number){
    if(Math.hypot(x-lastX,z-lastZ)<28)return;
    lastX=x;lastZ=z;
    for(const c of cells.values()){
      const dist=Math.hypot(x-c.cx,z-c.cz);
      if(!c.group && dist<420)load(c);
      else if(c.group && dist>513)unload(c);
    }
  },blocks(x:number,z:number,r:number){
    return collision.get(Math.floor(x/24)+","+Math.floor(z/24))?.some(p=>(p.x-x)**2+(p.z-z)**2<(p.r+r)**2)??false;
  },dispose(){
    for(const c of cells.values())unload(c);
    for(const mesh of promenade.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]){mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose();}
    geometries.forEach(g=>g.dispose());material.dispose();group.removeFromParent();
  }};
}
