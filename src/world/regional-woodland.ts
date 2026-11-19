import * as T from "three/webgpu";
import canopyFile from "./data/regional-canopy.bin?url";
import {region,segmentProjection} from "./regional";

const patchSize=768;
const mixers=[0x697743,0x588254,0x729159,0x5b7952,0x748752,0x5d8061];
function broadleafCrown(){
  const g=new T.BufferGeometry(),xyz:number[]=[],rgb:number[]=[],indices:number[]=[];
  const count=7;
  for(const [height,radius,shade] of [[-.50,.44,.31],[-.21,.97,.53],[.18,.92,.84],[.46,.57,1]]){
    for(let i=0;i<count;i++){
      const t=i/count*Math.PI*2+(height>0?.23:0);
      const edge=radius*(1+.1*Math.sin(i*2.9+height*4));
      xyz.push(Math.cos(t)*edge,height+.065*Math.sin(i*5.3+height),Math.sin(t)*edge);
      rgb.push(shade*.95,shade,shade*.89);
    }
  }
  for(let layer=0;layer<3;layer++)for(let i=0;i<count;i++){
    const a=layer*count+i,b=layer*count+(i+1)%count;
    indices.push(a,a+count,b,b,a+count,b+count);
  }
  xyz.push(0,.59,0,0,-.55,0);rgb.push(1,1,.95,.3,.33,.28);
  for(let i=0;i<count;i++)indices.push(28,21+(i+1)%count,21+i,29,i,(i+1)%count);
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
export function loadWoodland(group:T.Group){
  const ctrl=new AbortController(),geometry=broadleafCrown();
  const material=new T.MeshLambertMaterial({vertexColors:true});
  const branches=new T.CylinderGeometry(.27,.49,1,5);
  const bark=new T.MeshLambertMaterial({color:0x685c46});
  const patches:{mesh:T.InstancedMesh,tree:T.InstancedMesh,x:number,z:number}[]=[];
  const dummy=new T.Object3D(),color=new T.Color();
  let alive=true,px=Infinity,pz=Infinity;
  function focus(x:number,z:number){
    px=x;pz=z;
    for(const patch of patches){
      const distance=Math.hypot(x-patch.x,z-patch.z);
      patch.mesh.visible=distance<3650;patch.tree.visible=distance<1060;
    }
  }
  async function fill(){
    const response=await fetch(canopyFile,{signal:ctrl.signal});
    if(!response.ok)throw new Error("Missing regional canopy");
    const source=new Int16Array(await response.arrayBuffer());if(!alive)return;
    const buckets=new Map<string,number[]>();
    for(let i=0;i<source.length;i+=3){
      const x=source[i],z=source[i+2];
      if(region.districtAt(x,z))continue;
      // Public roads, footpaths and clearings retain their full mapped width.
      if(region.segmentsAt(x,z).some(s=>segmentProjection(x,z,s).d2<(s.road.width*.5+6)**2))continue;
      const key=Math.floor(x/patchSize)+","+Math.floor(z/patchSize);
      let rows=buckets.get(key);if(!rows)buckets.set(key,rows=[]);
      rows.push(i);
    }
    for(const [key,rows] of buckets){
      const canopy=new T.InstancedMesh(geometry,material,rows.length);
      const trunks=new T.InstancedMesh(branches,bark,rows.length);
      canopy.name="Atlantic Forest canopy · "+key;trunks.name="Forest trunks · "+key;
      rows.forEach((i,n)=>{
        const x=source[i],z=source[i+2],y=region.inside(x,z)?region.terrainHeight(x,z):source[i+1];
        const seed=((x*73856093)^(z*19349663))>>>0;
        const radius=5.3+seed%670/100,height=5.2+((seed>>>9)%500)/100;
        dummy.position.set(x,y+height+3,z);dummy.rotation.set(.035*Math.sin(seed),seed*.16,0);
        dummy.scale.set(radius,height*1.14,radius*(.75+((seed>>>8)%40)/100));dummy.updateMatrix();
        canopy.setMatrixAt(n,dummy.matrix);canopy.setColorAt(n,color.setHex(mixers[seed%mixers.length]));
        dummy.position.y=y+height*.5+.5;dummy.scale.set(.9,height+1,.9);dummy.updateMatrix();
        trunks.setMatrixAt(n,dummy.matrix);
      });
      canopy.computeBoundingSphere();trunks.computeBoundingSphere();
      const [cx,cz]=key.split(",").map(Number);
      patches.push({mesh:canopy,tree:trunks,x:(cx+.5)*patchSize,z:(cz+.5)*patchSize});
      group.add(canopy,trunks);
    }
    focus(px,pz);
  }
  void fill().catch(e=>{if(alive)console.warn("Vegetation unavailable",e);});
  return {focus,dispose(){alive=false;ctrl.abort();
    for(const {mesh,tree} of patches){mesh.removeFromParent();tree.removeFromParent();mesh.dispose();tree.dispose();}
    geometry.dispose();material.dispose();branches.dispose();bark.dispose();
  }};
}
