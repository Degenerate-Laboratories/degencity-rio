import * as T from "three/webgpu";
import {createCity} from "../world/city";
import {createVenue} from "../world/venues";
import {noCivilianWalks} from "../world/base-zones";
import {createPopulation} from "../world/population";
import {createMarinaGarage} from "../world/marina-garage";
import {getDistrict,type DistrictId} from "../world/geography";
import {region} from "../world/regional";
import {aqueductBlocks} from "../world/lapa-aqueduct";
import {blocksBoulevardBed} from "../world/boulevard-plan";
import {districtPlants,forestActive} from "../world/forest";

export function disposeGroup(group:T.Group) {
  const mats=new Set<T.Material>(),textures=new Set<T.Texture>(),geos=new Set<T.BufferGeometry>();
  group.traverse(node=>{
    const mesh=node as T.Mesh;
    if(!mesh.isMesh)return;
    geos.add(mesh.geometry);
    for(const mat of [mesh.material].flat()){
      mats.add(mat);
      for(const v of Object.values(mat))if(v?.isTexture)textures.add(v);
    }
    if((mesh as T.InstancedMesh).isInstancedMesh)(mesh as T.InstancedMesh).dispose();
  });
  geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());group.removeFromParent();
}

function districtScene(id:DistrictId) {
  const d=getDistrict(id),o=region.offset(id),p=d.venue;
  // With the botanical renderer running, the district's street trees and palms are drawn by it in world space.
  const trees="district:"+id;
  const city=createCity(d,false,forestActive()?list=>districtPlants(trees,list.map((t,i)=>{
    const scale=t.palm?.9+(t.seed%7)*.03:t.height/12.5;
    return {id:trees+":"+i,species:t.palm?"palm" as const:"canopy" as const,x:t.x+o.x,y:t.y+o.y,z:t.z+o.z,yaw:t.seed*.036%(Math.PI*2),scale,height:t.height,
      crownRadius:t.palm?5*scale:5.6*scale,...(t.palm?{stemHeight:t.height-1.4*scale}:{})};
  })):undefined,new URLSearchParams(location.search).get("district-forest")!=="off",o);
  const group=new T.Group();
  group.position.set(o.x,o.y,o.z);group.add(city);
  const venue=p && id!=="hillside" && id!=="copa"?createVenue(id,{...p,y:id==="marina"?0:d.groundHeight(p.x,p.z)}):undefined;
  if(venue)group.add(venue.group);
  const garage=id==="marina"?createMarinaGarage(o):undefined;
  if(garage)group.add(garage.group);
  const localSurface={
    groundHeight(x:number,z:number,from?:number){return garage?.heightAt(x,z)??venue?.heightAt(x,z)??region.groundHeight(x+o.x,z+o.z,from===undefined?from:from+o.y)-o.y;},
    canMove(x:number,z:number,r:number,driving=false){
      if(garage?.blocks(x,z,r) || venue?.blocks(x,z,r) || aqueductBlocks(x+o.x,z+o.z,r) || blocksBoulevardBed(x+o.x,z+o.z,r))return false;
      if(venue?.heightAt(x,z)!==undefined)return !driving;
      return d.canMove(x,z,r,driving);
    }
  };
  const people=createPopulation(d,localSurface,venue?.anchors??[],o);
  group.add(people.group);
  const anchors=venue?.anchors.map(a=>({...a,x:a.x+o.x,y:a.y+o.y,z:a.z+o.z}))??[];
  return {group,venue,garage,o,people,anchors,dispose(){garage?.dispose();districtPlants(trees,null);people.dispose();venue?.dispose();disposeGroup(city);group.removeFromParent();}};
}
export function createDistrictScenes(scene:T.Scene) {
  const live=new Map<DistrictId,ReturnType<typeof districtScene>>();
  let lastX=Infinity,lastZ=Infinity,viewerX=Infinity,viewerZ=Infinity;
  function stream(x:number,z:number) {
    viewerX=x;viewerZ=z;
    if(Math.hypot(x-lastX,z-lastZ)<18)return;
    lastX=x;lastZ=z;
    for(const id of region.detailIds) {
      const off=region.offset(id),extent=getDistrict(id).map.extent;
      const distance=Math.max(Math.abs(x-off.x),Math.abs(z-off.z))-extent;
      if(distance<470 && !live.has(id)) {const d=districtScene(id);live.set(id,d);scene.add(d.group);}
      else if(distance>640 && live.has(id)){live.get(id)!.dispose();live.delete(id);}
    }
  }
  const local=(x:number,z:number)=>{const id=region.districtAt(x,z);return id?live.get(id):undefined;};
  const surface={
    groundHeight(x:number,z:number,from?:number){
      const d=local(x,z);
      const garage=d?.garage?.heightAt(x-d.o.x,z-d.o.z);if(garage!==undefined)return garage+d!.o.y;
      if(d?.venue){const h=d.venue.heightAt(x-d.o.x,z-d.o.z);if(h!==undefined)return h+d.o.y;}
      return region.groundHeight(x,z,from);
    },
    canMove(x:number,z:number,r:number,driving=false,beds=true){
      if(aqueductBlocks(x,z,r))return false;
      const d=local(x,z);
      if(d?.garage?.blocks(x-d.o.x,z-d.o.z,r))return false;
      if(d?.venue){
        const lx=x-d.o.x,lz=z-d.o.z;
        if(d.venue.blocks(lx,lz,r))return false;
        if(d.venue.heightAt(lx,lz)!==undefined)return !driving;
      }
      return region.canMove(x,z,r,driving,beds);
    }
  };
  const streetUsers:{x:number;y:number;z:number}[]=[];
  return {stream,surface,streetUsers,anchors:(id:DistrictId)=>live.get(id)?.anchors??[],
    update(dt:number,garageOpen=false){
      live.get("marina")?.garage?.update(dt,garageOpen);
      let count=0;
      for(const d of live.values()) {
        const x=viewerX-d.o.x,z=viewerZ-d.o.z;
        d.people.update(dt);
        for(const p of d.people.streetUsers) {
          if(Math.abs(p.x-x)>275 || Math.abs(p.z-z)>275 || noCivilianWalks(p.x+d.o.x,p.z+d.o.z))continue;
          const out=streetUsers[count]??(streetUsers[count]={x:0,y:0,z:0});
          out.x=p.x+d.o.x;out.y=p.y+d.o.y;out.z=p.z+d.o.z;count++;
        }
      }
      streetUsers.length=count;
    },
    dispose(){for(const d of live.values())d.dispose();live.clear();}};
}
