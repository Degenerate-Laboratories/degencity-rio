import * as T from "three/webgpu";
import deckUrl from "./data/street-deck.bin?url";
import {readStreetPlan,roadLevel,walkLevel,StreetHeights,type StreetTile,type Indices} from "./street-plan";

/** The street deck, fetched and read once: the city's tiles and the car's ground share it (both only read it). */
let deck:Promise<ReturnType<typeof readStreetPlan>>|undefined;
export function loadStreetDeck() {
  return deck??=(async()=>{
    const response = await fetch(deckUrl);
    if(!response.ok){deck=undefined;throw new Error("Rio street deck "+response.status);}
    return readStreetPlan(await response.arrayBuffer());
  })();
}

export function drawStreetTile(group:T.Group,tile:StreetTile,cell:number,scale:number,ground:(x:number,z:number)=>number,
  asphalt:T.Material,sidewalk:T.Material,stone:T.Material,mouth:(x:number,z:number)=>number=()=>0) {
  const batch = new T.Group();
  batch.name="Continuous carriageway and curb islands";
  batch.position.set(tile.ix*cell,0,tile.iz*cell);
  group.add(batch);
  const n=tile.xy.length/2, h=new Float32Array(n);
  const ox=batch.position.x,oz=batch.position.z;
  for(let i=0;i<n;i++) h[i]=ground(ox+tile.xy[i*2]/scale,oz+tile.xy[i*2+1]/scale);
  const surface = new StreetHeights(tile,scale,cell,h);
  // Street that lies on the ground closed over a bore (side 1) is left out: the ground itself covers the hood, and a
  // face reaching from there down to the approach would hang across the opening.
  const side=new Uint8Array(n);
  for(let i=0;i<n;i++)side[i]=mouth(ox+tile.xy[i*2]/scale,oz+tile.xy[i*2+1]/scale);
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
  function faces(name:string,material:T.Material,layers:[Indices,number][],lift:number,metresPerTile:number,paint=false,clear=false) {
    const xyz:number[]=[],uv:number[]=[],color:number[]=[],out:number[]=[];
    for(const [ids,tint] of layers) {
      const rgb=new T.Color(tint),used=new Map<number,number>();
      for(let k=0;k<ids.length;k++) {
        const id=ids[k];
        // Sidewalks also stop short of the mouth, where the tunnel's own floor and walls take over.
        if(k%3===0 && [id,ids[k+1],ids[k+2]].some(v=>side[v]===1||clear&&side[v])){k+=2;continue;}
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
  faces("Sidewalk islands",sidewalk,[[tile.walks,0xbdbbb0]],walkLevel,1.8,false,true);
  faces("Lane paint and crossings",stone,[[tile.white,0xe4e3d7],[tile.yellow,0xdab45c]],.012,1,true);
  const xyz:number[]=[],uv:number[]=[],color:number[]=[],indices:number[]=[],rgb=new T.Color(0x9b9990);
  for (let i=0;i<tile.curbs.length;i+=2) {
    const a=tile.curbs[i],b=tile.curbs[i+1],first=xyz.length/3;
    if(side[a]||side[b])continue;
    for(const [id,level] of [[a,roadLevel-.03],[b,roadLevel-.03],[b,walkLevel],[a,walkLevel]]) {
      const x=tile.xy[2*id]/scale,z=tile.xy[2*id+1]/scale;
      const y=level===walkLevel?surface.at(ox+x,oz+z,"walk"):(surface.at(ox+x,oz+z,"road")??h[id]+roadLevel)-.03;
      xyz.push(x,y??h[id]+walkLevel,z);
      uv.push(0,0);color.push(rgb.r,rgb.g,rgb.b);
    }
    indices.push(first,first+1,first+2,first,first+2,first+3);
  }
  mesh("Exposed curb faces",stone,xyz,uv,color,indices);
  // The back edge of a sidewalk, wherever it does not meet a building or carry on in the next tile: a stone face
  // down to the ground behind it.
  const count=new Map<number,number>(),edge=(a:number,b:number)=>a<b?a*2097152+b:b*2097152+a,limit=cell*scale;
  for(let k=0;k<tile.walks.length;k+=3)for(let e=0;e<3;e++){const key=edge(tile.walks[k+e],tile.walks[k+(e+1)%3]);count.set(key,(count.get(key)??0)+1);}
  for(let i=0;i<tile.curbs.length;i+=2)count.delete(edge(tile.curbs[i],tile.curbs[i+1]));
  const back:number[]=[],shade:number[]=[],faces2:number[]=[],grey=new T.Color(0xa7a398);
  for(const [key,n] of count){
    if(n!==1)continue;
    const a=Math.floor(key/2097152),b=key%2097152,ax=tile.xy[2*a],az=tile.xy[2*a+1],bx=tile.xy[2*b],bz=tile.xy[2*b+1];
    if(side[a]||side[b]||(ax===bx&&(ax<=0||ax>=limit))||(az===bz&&(az<=0||az>=limit)))continue;
    const first=back.length/3;
    for(const [x,z,y] of [[ax,az,h[a]+walkLevel],[bx,bz,h[b]+walkLevel],[bx,bz,h[b]-.3],[ax,az,h[a]-.3]]){back.push(x/scale,y,z/scale);shade.push(grey.r,grey.g,grey.b);}
    faces2.push(first,first+1,first+2,first,first+2,first+3);
  }
  mesh("Sidewalk back edges",stone,back,new Array(back.length/3*2).fill(0),shade,faces2);
  return surface;
}
