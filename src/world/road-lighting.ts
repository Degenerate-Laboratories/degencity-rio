import * as T from "three/webgpu";
import placements from "./data/street-lights.json";
import {PropMesh} from "./prop-mesh";
import {region} from "./regional";
import {uploadFirst} from "./instance-upload";

interface Post {x:number; z:number; yaw:number}
const binSize=96, radius=230;
const bin=(x:number,z:number)=>Math.floor(x/binSize)+","+Math.floor(z/binSize);

export function createRoadLighting(){
  const shape=new PropMesh();
  shape.part("pole",0x6f7775,[0,.22,0],[.29,.44,.29]);
  shape.part("pole",0x828e8c,[0,3.4,0],[.145,6.8,.145]);
  shape.beam([0,6.43,0],[0,7.04,1.34],.055,0x8c9794);
  shape.part("roundBox",0x555d59,[0,7.02,1.46],[.34,.15,.64]);
  shape.part("box",0xe4e1cf,[0,6.94,1.48],[.25,.025,.48]);
  const geometry=shape.finish("Braço de iluminação pública");
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:.24});
  const mesh=new T.InstancedMesh(geometry,material,220);
  mesh.name="Regional street lamps";mesh.count=0;mesh.castShadow=mesh.receiveShadow=true;
  const bins=new Map<string,Post[]>();
  for(const [east,south,angle] of placements){
    const x=east/10,z=south/10,key=bin(x,z);
    // No lamp stands on the ground closed over a tunnel or in front of its mouth.
    if(region.grade.hood(x,z)||region.grade.mouth(x,z,10,true))continue;
    let list=bins.get(key);
    if(!list)bins.set(key,list=[]);
    list.push({x,z,yaw:angle/1000});
  }
  const transform=new T.Object3D();
  let lastX=Infinity,lastZ=Infinity;
  // Lamps knocked down by a car. Their physical wreck is drawn by the street-life layer.
  const down=new Set<Post>();
  return {group:mesh,update(x:number,z:number){
    if(Math.hypot(x-lastX,z-lastZ)<16)return;
    lastX=x;lastZ=z;
    const posts:Post[]=[];
    for(let col=Math.floor((x-radius)/binSize);col<=Math.floor((x+radius)/binSize);col++){
      for(let row=Math.floor((z-radius)/binSize);row<=Math.floor((z+radius)/binSize);row++){
        for(const p of bins.get(col+","+row)??[])if(!down.has(p)&&(p.x-x)**2+(p.z-z)**2<=radius**2)posts.push(p);
      }
    }
    const distance=(p:Post)=>(p.x-x)**2+(p.z-z)**2;
    posts.sort((a,b)=>distance(a)-distance(b));
    mesh.count=Math.min(mesh.instanceMatrix.count,posts.length);
    for(let i=0;i<mesh.count;i++){
      const p=posts[i];
      transform.position.set(p.x,region.streetHeight(p.x,p.z,"walk")??region.terrainHeight(p.x,p.z),p.z);
      transform.rotation.y=p.yaw;transform.updateMatrix();
      mesh.setMatrixAt(i,transform.matrix);
    }
    uploadFirst(mesh.instanceMatrix,mesh.count);mesh.computeBoundingSphere();
  },blocks(x:number,z:number,bodyRadius:number){
    const reach=bodyRadius+.145;
    for(let col=Math.floor((x-reach)/binSize);col<=Math.floor((x+reach)/binSize);col++){
      for(let row=Math.floor((z-reach)/binSize);row<=Math.floor((z+reach)/binSize);row++){
        if(bins.get(col+","+row)?.some(p=>!down.has(p)&&(x-p.x)**2+(z-p.z)**2<reach**2))return true;
      }
    }
    return false;
  },knock(x:number,z:number){
    // The lamp standing at this spot comes down: it is no longer drawn here or solid.
    const post=bins.get(bin(x,z))?.find(p=>Math.abs(p.x-x)<.06&&Math.abs(p.z-z)<.06);
    if(post){down.add(post);lastX=Infinity;}
  },dispose(){mesh.removeFromParent();mesh.dispose();geometry.dispose();material.dispose();}};
}
