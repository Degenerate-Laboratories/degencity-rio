import {exposedOutcrop} from "./babilonia-rock";
import {underSurveyedRoof,settledBabilonia} from "./babilonia";
import {clearings} from "./geography";
import * as T from "three/webgpu";
import canopyFile from "./data/regional-canopy.bin?url";
import {region,segmentProjection} from "./regional";
import {broadleafCrown,mixers,botanyReach,sparse} from "./forest-crown";

const patchSize=768;
export function loadWoodland(group:T.Group){
  const request=new URLSearchParams(location.search).get("woodland");
  const mode=request==="off"||request==="canopy"?request:"full";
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
      // Low crowns stand in beyond the botanical forest; a patch is 768 m wide, so the two overlap and never gap.
      const far=!botanyReach.value || distance>botanyReach.value-patchSize*.5;
      patch.mesh.visible=mode!=="off" && far && distance<3650;
      patch.tree.visible=mode==="full" && far && distance<1060;
    }
  }
  async function fill(){
    const response=await fetch(canopyFile,{signal:ctrl.signal});
    if(!response.ok)throw new Error("Missing regional canopy");
    const source=new Int16Array(await response.arrayBuffer());if(!alive)return;
    const buckets=new Map<string,number[]>();
    for(let i=0;i<source.length;i+=3*sparse.every){
      const x=source[i],z=source[i+2];
      if(exposedOutcrop(x,z)||settledBabilonia(x,z)||underSurveyedRoof(x,z)||region.districtAt(x,z)||clearings.some(c=>Math.hypot(x-c.x,z-c.z)<c.r))continue;
      // Public roads, footpaths and clearings retain their full mapped width.
      if(region.segmentsAt(x,z).some(s=>segmentProjection(x,z,s).d2<(s.road.width*.5+Math.max(6,sparse.clear))**2))continue;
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
  if(mode!=="off")void fill().catch(e=>{if(alive)console.warn("Vegetation unavailable",e);});
  return {focus,get stats(){
    let crowns=0,trunks=0;
    for(const patch of patches){
      if(patch.mesh.visible)crowns+=patch.mesh.count;
      if(patch.tree.visible)trunks+=patch.tree.count;
    }
    return {mode,crowns,trunks};
  },dispose(){alive=false;ctrl.abort();
    for(const {mesh,tree} of patches){mesh.removeFromParent();tree.removeFromParent();mesh.dispose();tree.dispose();}
    geometry.dispose();material.dispose();branches.dispose();bark.dispose();
  }};
}
