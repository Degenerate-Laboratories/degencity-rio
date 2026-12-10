import * as T from "three/webgpu";
import deckUrl from "./data/street-deck.bin?url";
import {readStreetPlan,roadLevel,walkLevel,StreetHeights,hiddenStreetFace,type StreetTile,type Indices} from "./street-plan";
import streetTrees from "./data/street-trees.json";
import {forestActive} from "./forest";

/** Street trees by deck tile: east and south in decimetres, bearing in centiradians. */
let pitCells:Map<string,number[][]>|undefined;
function pits(cell:number){
  if(!pitCells){pitCells=new Map();for(const t of streetTrees as number[][]){const k=Math.floor(t[0]/10/cell)+"_"+Math.floor(t[1]/10/cell);pitCells.get(k)?.push(t)??pitCells.set(k,[t]);}}
  return pitCells;
}

/** The street deck, fetched and read once: the city's tiles and the car's ground share it (both only read it). */
let deck:Promise<ReturnType<typeof readStreetPlan>>|undefined;
export function loadStreetDeck() {
  return deck??=(async()=>{
    const response = await fetch(deckUrl);
    if(!response.ok){deck=undefined;throw new Error("Rio street deck "+response.status);}
    return readStreetPlan(await response.arrayBuffer());
  })();
}

/** Yields between stages and every 1024 sampled vertices, so streaming can spread a tile over frames. Its return value is
 * the tile's street heights, to register once the whole deck is drawn. */
export function* drawStreetTile(group:T.Group,tile:StreetTile,cell:number,scale:number,ground:(x:number,z:number)=>number,
  asphalt:T.Material,sidewalk:T.Material,stone:T.Material,mouth:(x:number,z:number)=>number=()=>0) {
  const batch = new T.Group();
  batch.name="Continuous carriageway and curb islands";
  batch.position.set(tile.ix*cell,0,tile.iz*cell);
  group.add(batch);
  const ox=batch.position.x,oz=batch.position.z;
  // Street that lies on the ground closed over a bore (side 1) is left out: the ground itself covers the hood, and a
  // face reaching from there down to the approach would hang across the opening.
  // As streetTileSurface samples them.
  const h=new Float32Array(tile.xy.length/2),side=new Uint8Array(h.length);
  for(let i=0;i<h.length;i++){
    const x=tile.ix*cell+tile.xy[i*2]/scale,z=tile.iz*cell+tile.xy[i*2+1]/scale;
    h[i]=ground(x,z);side[i]=mouth(x,z);if(i%1024===1023)yield;
  }
  const surface=new StreetHeights(tile,scale,cell,h,side);yield;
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
        if(k%3===0 && hiddenStreetFace(side,ids,k,clear)){k+=2;continue;}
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
  // asphalt.webp averages 0.11 linear; this tint (about 0.8) makes the deck about 9% albedo, sun-worn asphalt.
  faces("Continuous asphalt",asphalt,[[tile.asphalt,0xe1e7ec]],roadLevel,5.4);yield;
  faces("Sidewalk islands",sidewalk,[[tile.walks,0xbdbbb0]],walkLevel,1.8,false,true);yield;
  faces("Lane paint and crossings",stone,[[tile.white,0xe4e3d7],[tile.yellow,0xdab45c]],.012,1,true);yield;
  // Everything in plain stone shares one mesh a tile: curb faces, kerb stones, gutters, tree pits and sidewalk back edges.
  const stoneP:number[]=[],stoneC:number[]=[],stoneF:number[]=[];
  const lay=(p:number[],c:number[],f:number[])=>{const o=stoneP.length/3;for(const v of p)stoneP.push(v);for(const v of c)stoneC.push(v);for(const i of f)stoneF.push(i+o);};
  const xyz:number[]=[],color:number[]=[],indices:number[]=[],rgb=new T.Color(0x9b9990);
  for (let i=0;i<tile.curbs.length;i+=2) {
    const a=tile.curbs[i],b=tile.curbs[i+1],first=xyz.length/3;
    if(side[a]||side[b])continue;
    for(const [id,level] of [[a,roadLevel-.03],[b,roadLevel-.03],[b,walkLevel],[a,walkLevel]]) {
      const x=tile.xy[2*id]/scale,z=tile.xy[2*id+1]/scale;
      const y=level===walkLevel?surface.at(ox+x,oz+z,"walk"):(surface.at(ox+x,oz+z,"road")??h[id]+roadLevel)-.03;
      xyz.push(x,y??h[id]+walkLevel,z);
      color.push(rgb.r,rgb.g,rgb.b);
    }
    indices.push(first,first+1,first+2,first,first+2,first+3);
  }
  lay(xyz,color,indices);yield;
  // Kerb stones and gutter: a pale granite band on the sidewalk side of every curb and a concrete gutter
  // on the road side. Each vertex is pushed along its joined edges' mean normal, so the strips meet without gaps on bends.
  const edge=(a:number,b:number)=>a<b?a*2097152+b:b*2097152+a,lean=new Map<number,[number,number]>();
  for(let i=0;i<tile.curbs.length;i+=2){
    const a=tile.curbs[i],b=tile.curbs[i+1],ax=tile.xy[2*a]/scale,az=tile.xy[2*a+1]/scale,bx=tile.xy[2*b]/scale,bz=tile.xy[2*b+1]/scale;
    let nx=-(bz-az),nz=bx-ax;const len=Math.hypot(nx,nz);if(!len)continue;
    nx/=len;nz/=len;
    // Point the normal into the sidewalk: a curb edge need not be an edge of a sidewalk triangle, so sample the surface.
    const mx=ox+(ax+bx)/2,mz=oz+(az+bz)/2;
    if(surface.at(mx+nx*.1,mz+nz*.1,"walk")===undefined){if(surface.at(mx-nx*.1,mz-nz*.1,"walk")===undefined)continue;nx=-nx;nz=-nz;}
    for(const id of [a,b]){const n=lean.get(id)??[0,0];n[0]+=nx;n[1]+=nz;lean.set(id,n);}
  }
  // `block` cuts the strip into blocks of about that length, each a shade apart, so the kerb reads as laid granite.
  const strip=(width:number,tint:number,block:number,level:(id:number,x:number,z:number)=>number)=>{
    const p:number[]=[],c:number[]=[],f:number[]=[],rgb=new T.Color(tint);
    for(let i=0;i<tile.curbs.length;i+=2){
      const a=tile.curbs[i],b=tile.curbs[i+1],na=lean.get(a),nb=lean.get(b);
      if(!na||!nb||side[a]||side[b])continue;
      const la=Math.hypot(na[0],na[1])||1,lb=Math.hypot(nb[0],nb[1])||1;
      const ax=tile.xy[2*a]/scale,az=tile.xy[2*a+1]/scale,bx=tile.xy[2*b]/scale,bz=tile.xy[2*b+1]/scale;
      const pieces=block?Math.max(1,Math.round(Math.hypot(bx-ax,bz-az)/block)):1;
      for(let j=0;j<pieces;j++){
        const first=p.length/3,shade=block?.92+((Math.imul(a+1,73856093)^Math.imul(b+1,19349663)^Math.imul(j+1,83492791))>>>0)%1000/1000*.14:1;
        for(const [t,s] of [[j/pieces,0],[(j+1)/pieces,0],[(j+1)/pieces,1],[j/pieces,1]]){
          const x=ax+(bx-ax)*t+(na[0]/la*(1-t)+nb[0]/lb*t)*width*s,z=az+(bz-az)*t+(na[1]/la*(1-t)+nb[1]/lb*t)*width*s;
          p.push(x,level(t<.5?a:b,x,z),z);c.push(rgb.r*shade,rgb.g*shade,rgb.b*shade);
        }
        // Wound to face up whichever way the edge runs.
        const up=(p[first*3+5]-p[first*3+2])*(p[first*3+6]-p[first*3])-(p[first*3+3]-p[first*3])*(p[first*3+8]-p[first*3+2])>0;
        f.push(...(up?[first,first+1,first+2,first,first+2,first+3]:[first,first+2,first+1,first,first+3,first+2]));
      }
    }
    lay(p,c,f);
  };
  strip(.16,0xa9a8a0,1.1,(id,x,z)=>(surface.at(ox+x,oz+z,"walk")??h[id]+walkLevel)+.004);
  strip(-.3,0x6a6b68,0,(id,x,z)=>(surface.at(ox+x,oz+z,"road")??h[id]+roadLevel)+.008);
  // A pit under every street tree: a granite frame around bare soil, squared to the kerb and laid on the sidewalk's
  // own triangles. Only where the botanical renderer draws the tree.
  if(forestActive()){
    const p:number[]=[],c:number[]=[],f:number[]=[],frame=new T.Color(0x9d9b92),soil=new T.Color(0x43392e);
    for(const [east,south,bearing] of pits(cell).get(tile.ix+"_"+tile.iz)??[]){
      const x=east/10,z=south/10,sin=Math.sin(bearing/100),cos=Math.cos(bearing/100),first=p.length/3,corners:number[]=[];
      for(const [half,lift,rgb] of [[.62,.006,frame],[.5,.012,soil]] as const)for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        const cx=x+(sin*u+cos*v)*half,cz=z+(cos*u-sin*v)*half,y=surface.at(cx,cz,"walk");
        if(y!==undefined)corners.push(cx-ox,y+lift,cz-oz);
        c.push(rgb.r,rgb.g,rgb.b);
      }
      if(corners.length!==24){c.length-=24;continue;}
      p.push(...corners);
      for(const q of [first,first+4])f.push(q,q+2,q+1,q,q+3,q+2);
    }
    lay(p,c,f);
  }
  // The back edge of a sidewalk, wherever it does not meet a building or carry on in the next tile: a stone face
  // down to the ground behind it.
  const count=new Map<number,number>(),limit=cell*scale;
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
  lay(back,shade,faces2);
  mesh("Kerbs, gutters, tree pits and sidewalk edges",stone,stoneP,new Array(stoneP.length/3*2).fill(0),stoneC,stoneF);
  return surface;
}
