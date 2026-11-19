import * as T from "three/webgpu";
import deckUrl from "./data/street-deck.bin?url";
import {readStreetPlan,roadLevel,walkLevel,StreetHeights,type StreetTile} from "./street-plan";

export async function loadStreetDeck() {
  const response = await fetch(deckUrl);
  if(!response.ok)throw new Error("Rio street deck "+response.status);
  return readStreetPlan(await response.arrayBuffer());
}

export function drawStreetTile(group:T.Group,tile:StreetTile,cell:number,scale:number,ground:(x:number,z:number)=>number,
  asphalt:T.Material,sidewalk:T.Material,stone:T.Material) {
  const batch = new T.Group();
  batch.name="Continuous carriageway and curb islands";
  batch.position.set(tile.ix*cell,0,tile.iz*cell);
  group.add(batch);
  const n=tile.xy.length/2, h=new Float32Array(n);
  const ox=batch.position.x,oz=batch.position.z;
  for(let i=0;i<n;i++) h[i]=ground(ox+tile.xy[i*2]/scale,oz+tile.xy[i*2+1]/scale);
  const surface = new StreetHeights(tile,scale,cell,h);
  function mesh(name:string,material:T.Material,positions:number[],uv:number[],color:number[],indices?:number[]) {
    if (!positions.length)return;
    const g = new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    g.setAttribute("color",new T.Float32BufferAttribute(color,3));
    if(indices)g.setIndex(indices);
    g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);
    mesh.name=name;mesh.receiveShadow=true;
    batch.add(mesh);
  }
  // Compact each batch around the vertices it actually owns. Avoid duplicating an entire tile for a handful of lines.
  function faces(name:string,material:T.Material,layers:[Uint16Array,number][],lift:number,metresPerTile:number,paint=false) {
    const xyz:number[]=[],uv:number[]=[],color:number[]=[],out:number[]=[];
    for(const [ids,tint] of layers) {
      const rgb=new T.Color(tint),used=new Map<number,number>();
      for(const id of ids) {
        let dest=used.get(id);
        if(dest===undefined) {
          dest=xyz.length/3;used.set(id,dest);
          const x=tile.xy[id*2]/scale,z=tile.xy[id*2+1]/scale;
          const y=paint?(surface.at(ox+x,oz+z,"road")??h[id]+roadLevel)+lift:h[id]+lift;
          xyz.push(x,y,z);uv.push((x+ox)/metresPerTile,(z+oz)/metresPerTile);color.push(rgb.r,rgb.g,rgb.b);
        }
        out.push(dest);
      }
    }
    mesh(name,material,xyz,uv,color,out);
  }
  faces("Continuous asphalt",asphalt,[[tile.asphalt,0x878b8e]],roadLevel,5.4);
  faces("Sidewalk islands",sidewalk,[[tile.walks,0xbdbbb0]],walkLevel,1.8);
  faces("Lane paint and crossings",stone,[[tile.white,0xe4e3d7],[tile.yellow,0xdab45c]],.012,1,true);
  const xyz:number[]=[],uv:number[]=[],color:number[]=[],indices:number[]=[],rgb=new T.Color(0x9b9990);
  for (let i=0;i<tile.curbs.length;i+=2) {
    const a=tile.curbs[i],b=tile.curbs[i+1],first=xyz.length/3;
    for(const [id,level] of [[a,roadLevel-.03],[b,roadLevel-.03],[b,walkLevel],[a,walkLevel]]) {
      const x=tile.xy[2*id]/scale,z=tile.xy[2*id+1]/scale;
      const y=level===walkLevel?surface.at(ox+x,oz+z,"walk"):(surface.at(ox+x,oz+z,"road")??h[id]+roadLevel)-.03;
      xyz.push(x,y??h[id]+walkLevel,z);
      uv.push(0,0);color.push(rgb.r,rgb.g,rgb.b);
    }
    indices.push(first,first+1,first+2,first,first+2,first+3);
  }
  mesh("Exposed curb faces",stone,xyz,uv,color,indices);
  return surface;
}
