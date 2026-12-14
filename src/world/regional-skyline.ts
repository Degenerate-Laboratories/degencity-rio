import {skylineLots} from "./building-damage";
import {overlapsBase} from "./base-zones";
import {replacesStationBuilding} from "./bondinho";
import {isPromenadeFacility} from "./beach-ground";
import {overlapsTunnelApproach} from "./ground";
import {overlapsCorujaLot} from "./coruja-site";
import {inBabiloniaSurvey} from "./babilonia-relief";
import {decodeRelief} from "./regional-landscape";
import * as T from "three/webgpu";
import cityFile from "./data/regional-skyline.bin?url";
import reliefFile from "./data/regional-relief.bin?url";
import { dissolving, facadeMaterial, facadeTexture } from "./city-materials";
import {region} from "./regional";
import {getDistrict,type DistrictId,type Point} from "./geography";

function positionMesh(xyz:number[],rgb:number[],material:T.Material,name:string,uv?:number[]){
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  if(uv)g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);mesh.name=name;return mesh;
}
function decodeCity(bytes:ArrayBuffer,material:T.Material){
  const view=new DataView(bytes),array=new Uint8Array(bytes),decoder=new TextDecoder();
  if(decoder.decode(array.subarray(0,4))!=="RIO2")throw new Error("Unknown Rio skyline format");
  const groups=new Map<string,T.Mesh>(),n=view.getUint16(4,true),color=new T.Color();
  const colors=[0xd4cbb8,0xd4c5b2,0xe2d9c3,0xcc9f87,0xaab9af,0xc7cbca,0xb8ad9f];
  let cursor=6;
  for(let tile=0;tile<n;tile++){
    const keyLength=view.getUint8(cursor),length=view.getUint32(cursor+1,true);cursor+=5;
    const key=decoder.decode(array.subarray(cursor,cursor+keyLength));cursor+=keyLength;
    const ranges=new Map<number,[number,number]>();
    const end=cursor+length,xyz:number[]=[],rgb:number[]=[],uv:number[]=[];
    while(cursor<end){
      const y=view.getInt16(cursor,true),top=view.getInt16(cursor+2,true),style=view.getUint8(cursor+4),size=view.getUint8(cursor+5);
      const index=view.getUint16(cursor+6,true),start=xyz.length;
      cursor+=8;const ring:Point[]=[];
      for(let i=0;i<size;i++){ring.push([view.getInt16(cursor,true),view.getInt16(cursor+2,true)]);cursor+=4;}
      if(overlapsCorujaLot(ring)||replacesStationBuilding(ring)||isPromenadeFacility(ring)||overlapsTunnelApproach(ring)||overlapsBase(ring))continue;
      // The massing was baked on the surveyed ground. Stand it on the ground the near city now uses.
      let drop=0;
      if(inBabiloniaSurvey(...ring[0])){
        // Match buildingShell's roof rule on a sloping lot. The baked skirt extends 2 m below grade.
        const ground=ring.map(([x,z])=>region.terrainHeight(x,z));
        const average=ground.reduce((sum,h)=>sum+h,0)/ground.length;
        drop=top-Math.max(Math.max(...ground)+.7,average+top-y-2);
      }else if(region.inside(...ring[0])&&!region.districtAt(...ring[0])){
        drop=Math.max(0,y-region.terrainHeight(...ring[0]));
      }
      color.setHex(colors[style]);
      // Each block starts at its own bay, as the near buildings do, so the window shader draws different rooms.
      const shift=Math.abs(ring[0][0]*31+ring[0][1]*17)%32;
      const vert=(p:Point,height:number,mul:number,u:number,v:number)=>{xyz.push(p[0],height,p[1]);rgb.push(color.r*mul,color.g*mul,color.b*mul);uv.push(u,v);};
      for(let i=0;i<size;i++){
        const a=ring[i],b=ring[(i+1)%size];
        const u=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/6.7)),v=Math.max(1,Math.round((top-y)/3.1));
        vert(a,y-drop,.83,shift,0);vert(b,y-drop,.83,shift+u,0);vert(b,top-drop,1,shift+u,v);vert(a,y-drop,.83,shift,0);vert(b,top-drop,1,shift+u,v);vert(a,top-drop,1,shift,v);
      }
      for(const [i,j,k] of T.ShapeUtils.triangulateShape(ring.map(p=>new T.Vector2(...p)),[])){
        vert(ring[k],top-drop,1.01,.015,.018);vert(ring[j],top-drop,1.01,.015,.018);vert(ring[i],top-drop,1.01,.015,.018);
      }
      ranges.set(index,[start,xyz.length]);
    }
    const mesh=positionMesh(xyz,rgb,material,"Distant massing "+key,uv);
    groups.set(key,mesh);skylineLots(key,mesh,ranges);
  }
  return groups;
}
export function loadSkyline(group:T.Group,land:T.Material,showBuildings=true){
  const ctrl=new AbortController();
  const facade=facadeTexture(0),cityMat=facadeMaterial(0,facade),leaving=dissolving(cityMat,true);
  const volumes=new Map<string,T.Mesh>(),hidden=new Set<string>();
  let alive=true,cx=Infinity,cz=Infinity;
  const load=async(url:string)=>{const r=await fetch(url,{signal:ctrl.signal});if(!r.ok)throw Error("Skyline asset "+r.status);return r.arrayBuffer();};
  function near(key:string){if(key[0]!=="@")return hidden.has(key);
    const id=key.slice(1) as DistrictId,o=region.offset(id);
    return Math.max(Math.abs(cx-o.x),Math.abs(cz-o.z))-getDistrict(id).map.extent<470;}
  function handleError(e:unknown){if(alive)console.warn("Distant scenery unavailable",e);}
  if(showBuildings)void load(cityFile).then(bytes=>{if(!alive)return;for(const [key,m] of decodeCity(bytes,cityMat)){m.visible=!near(key);volumes.set(key,m);group.add(m);}}).catch(handleError);
  void load(reliefFile).then(bytes=>{if(alive){const m=decodeRelief(bytes,land);volumes.set("relief",m);group.add(m);}}).catch(handleError);
  return {
    /** The massing's dissolve-out twin, for the boot compile. */
    leaving,
    focus(x:number,z:number){cx=x;cz=z;for(const id of region.detailIds){const key="@"+id,m=volumes.get(key);if(m)m.visible=!near(key);}},
    nearReady(key:string,ready:boolean){if(ready)hidden.add(key);else hidden.delete(key);const m=volumes.get(key);if(m){m.visible=!ready;m.material=cityMat;}},
    /** The cell's buildings are `shown` of the way through dissolving in: draw the massing's complementary share. */
    fade(key:string,shown:number){const m=volumes.get(key);if(m && !hidden.has(key)){m.material=leaving;m.userData.dissolve=shown;}},
    dispose(){alive=false;ctrl.abort();for(const m of volumes.values()){m.removeFromParent();m.geometry.dispose();m.dispose();}cityMat.dispose();leaving.dispose();facade.dispose();},
  };
}
