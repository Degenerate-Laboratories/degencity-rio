import {createBoulevard} from "./boulevard-islands";
import {loadStreetDeck,drawStreetTile} from "./street-deck";
import {isSurfaceStreet} from "./street-plan";
import {buildingShell, frontagePlan} from "./building-frontages";
import {shopSignAtlas,streetTexture} from "./street-detail-materials";
import {createRegionalLandmarks} from "./regional-landmarks";
import {landscapeMaterial,landscapeUv} from "./regional-landscape";
import {loadWoodland} from "./regional-woodland";
import * as T from "three/webgpu";
import { region, type Segment } from "./regional";
import { getDistrict, hash, pedestrianRoads, type DistrictId, type Point } from "./geography";
import { glazingTexture, facadeTexture,roadTexture,sidewalkTexture } from "./city-materials";
import {loadSkyline} from "./regional-skyline";
import arcos from "./data/arcos.json";
import raw from "./data/regional.json";

const tileUrls=import.meta.glob("./data/blocks/*.json",{query:"?url",import:"default",eager:true}) as Record<string,string>;
type BuildingRow=[number,number,...number[][]];
type V=[number,number,number];
const tint=new T.Color();
class Faces {
  xyz:number[]=[];uv:number[]=[];rgb:number[]=[];
  tri(a:V,b:V,c:V,hex:number,uv?:number[]){
    this.xyz.push(...a,...b,...c);tint.setHex(hex);
    for(let i=0;i<3;i++)this.rgb.push(tint.r,tint.g,tint.b);
    this.uv.push(...(uv??[a[0]/5,a[2]/5,b[0]/5,b[2]/5,c[0]/5,c[2]/5]));
  }
  mesh(group:T.Group,m:T.Material,name:string,shadow=false){
    if(!this.xyz.length)return;
    const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(this.xyz,3));
    geo.setAttribute("color",new T.Float32BufferAttribute(this.rgb,3));geo.setAttribute("uv",new T.Float32BufferAttribute(this.uv,2));
    geo.computeVertexNormals();geo.computeBoundingSphere();const mesh=new T.Mesh(geo,m);mesh.name=name;mesh.castShadow=shadow;mesh.receiveShadow=true;group.add(mesh);
  }
}
function surface(map:T.Texture|null=null){
  return new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.88});
}
function historicPaving(group:T.Group,material:T.Material){
  const pavement=new Faces();
  for(const shape of arcos.paving){
    const v=shape.map(ring=>ring.map(p=>new T.Vector2(p[0],p[1]))),points=shape.flat();
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(v[0],v.slice(1))){
      const vertex=(k:number):V=>[points[k][0],10.54,points[k][1]];
      pavement.tri(vertex(c),vertex(b),vertex(a),0xd1c8b1);
    }
  }
  pavement.mesh(group,material,"Praça Cardeal Câmara and Largo da Lapa · paving");
}
function terrain(group:T.Group,material:T.Material) {
  const data=raw.groundMesh as unknown as {vertices:Point[];indices:number[];detailIndices:Record<DistrictId,number[]>}, xyz:number[]=[],uv:number[]=[];
  for(const [x,z] of data.vertices){
    xyz.push(x,region.terrainHeight(x,z)-.24,z);uv.push(...landscapeUv(x,z));
  }
  const positions=new T.Float32BufferAttribute(xyz,3),coords=new T.Float32BufferAttribute(uv,2);
  function patch(indices:number[],name:string) {
    const g=new T.BufferGeometry();g.setAttribute("position",positions);g.setAttribute("uv",coords);
    g.setIndex(indices);g.computeVertexNormals();const mesh=new T.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;group.add(mesh);
    return mesh;
  }
  patch(data.indices,"Rio · shoreline-clipped terrain");
  const zones=region.detailIds.map(id=>({id,mesh:patch(data.detailIndices[id],"Distant terrain · "+id)}));
  return (x:number,z:number)=>{
    for(const {id,mesh} of zones){
      const o=region.offset(id),distance=Math.max(Math.abs(x-o.x),Math.abs(z-o.z))-getDistrict(id).map.extent;
      if(distance<470)mesh.visible=false;else if(distance>640)mesh.visible=true;
    }
  };
}

const roadCells=new Map<string,Segment[]>();
function indexRoads(){
  if(roadCells.size)return;
  for(const road of region.roads){
    if(isSurfaceStreet(road))continue;
    let along=0;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.03)continue;
      const steps=Math.ceil(len/28);
      for(let j=0;j<steps;j++){
        const t=j/steps,u=(j+1)/steps,p:Point=[a[0]+dx*t,a[1]+dz*t],q:Point=[a[0]+dx*u,a[1]+dz*u];
        const x=(p[0]+q[0])*.5,z=(p[1]+q[1])*.5;
        // Local detail owns streets wholly inside a core. Keep crossing segments to stitch the seam.
        const id=region.districtAt(...p);
        if(id && id===region.districtAt(...q))continue;
        const key=Math.floor(x/region.cellSize)+"_"+Math.floor(z/region.cellSize);
        let list=roadCells.get(key);if(!list)roadCells.set(key,list=[]);
        list.push({a:p,b:q,road,along:along+len*t,length:len/steps});
      }
      along+=len;
    }
  }
}
function fillRoads(group:T.Group,segments:Segment[],mats:T.Material[]){
  const asphalt=new Faces(),stone=new Faces(),paint=new Faces(),wall=new Faces();
  for(const s of segments){
    const a=s.a,b=s.b,dx=b[0]-a[0],dz=b[1]-a[1],L=s.length,nx=-dz/L,nz=dx/L;
    const walking=pedestrianRoads.has(s.road.kind),width=s.road.width/2;
    const steps=Math.ceil(L/6);
    for(let i=0;i<steps;i++){
      const t=i/steps,u=(i+1)/steps;
      const at=(f:number,w:number,lift:number):V=>{
        const x=a[0]+dx*f+nx*w,z=a[1]+dz*f+nz*w;
        return [x,region.roadHeight(s,f,x,z)+lift,z];
      };
      const strip=(dst:Faces,w1:number,w2:number,y:number,c:number)=>{
        const p=at(t,w1,y),q=at(u,w1,y),r=at(u,w2,y),v=at(t,w2,y);
        dst.tri(p,r,q,c);dst.tri(p,v,r,c);
      };
      strip(walking?stone:asphalt,-width,width,walking?.16:.1,walking?0xc1b9a4:0x777976);
      if(!walking && s.road.kind!=="service"){
        for(const side of [-1,1]){
          strip(stone,width*side,(width+1.35)*side,.16,0xcec5b2);
          const p=at(t,(width+1.35)*side,.16),q=at(u,(width+1.35)*side,.16);
          wall.tri(p,q,[q[0],q[1]-2.7,q[2]],0x968e7e);wall.tri(p,[q[0],q[1]-2.7,q[2]],[p[0],p[1]-2.7,p[2]],0x968e7e);
        }
        if(width>=3.4 && Math.floor((s.along+L*(t+u)/2)/6)%2===0)strip(paint,-.07,.07,.15,0xe4ce8e);
      }
      if(s.road.tunnel){
        const p=at(t,-width-.75,.1),q=at(u,-width-.75,.1),r=at(u,width+.75,.1),v=at(t,width+.75,.1);
        const crown=(p:V):V=>[p[0],p[1]+5.7,p[2]];
        for(const [l,k] of [[p,q],[r,v]]) {wall.tri(l,k,crown(k),0x766e63);wall.tri(l,crown(k),crown(l),0x766e63);}
        wall.tri(crown(p),crown(v),crown(q),0x8e897e);wall.tri(crown(v),crown(r),crown(q),0x8e897e);
      }
    }
  }
  asphalt.mesh(group,mats[0],"Source roads");stone.mesh(group,mats[1],"Paving");paint.mesh(group,mats[2],"Street paint");wall.mesh(group,mats[2],"Road edges and tunnel linings");
}
function buildings(group:T.Group,key:string,rows:BuildingRow[],mats:T.Material[],roofMat:T.Material,shopMats:T.Material[]){
  const [i,j]=key.split("_").map(Number),ox=i*region.cellSize,oz=j*region.cellSize;
  const solids:Point[][][]=[],walls=mats.map(()=>new Faces()),roof=new Faces();
  const display=new Faces(),glass=new Faces(),sign=new Faces();
  const surfaces={walls,masonry:roof,display,glass,sign};
  const grade=(x:number,z:number)=>region.terrainHeight(x,z);
  for(const [index,[id,sourceHeight,...packed]] of rows.entries()){
    const rings=packed.map(row=>{const p:Point[]=[];for(let k=0;k+1<row.length;k+=2)p.push([ox+row[k]/2,oz+row[k+1]/2]);return p;});
    const outline=rings[0];if(!outline || outline.length<3)continue;
    solids.push(rings);
    const zone=region.nearestDistrict(...outline[0]),seed=hash(String(id));
    const top=buildingShell(surfaces,rings,zone,seed,sourceHeight,frontagePlan(key,index,id),grade,false);
    const vec=rings.map(r=>r.map(p=>new T.Vector2(...p))),p=rings.flat();
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(vec[0],vec.slice(1))){
      const point=(k:number):V=>[p[k][0],top,p[k][1]];
      roof.tri(point(c),point(b),point(a),[0xb3aa99,0xa89b89,0xae8980][seed%3]);
    }
  }
  region.setSolids(key,solids);
  walls.forEach((wall,i)=>wall.mesh(group,mats[i],"Mapped regional façades",true));
  roof.mesh(group,roofMat,"Regional roofscape and frontage masonry",true);
  display.mesh(group,shopMats[0],"Recessed street windows");
  sign.mesh(group,shopMats[1],"Street shop fascias");
  glass.mesh(group,shopMats[2],"Glazing");
}
function clearGeometry(group:T.Group) {
  group.traverse(n=>{
    const mesh=n as T.Mesh;
    // Streamed tiles share their materials. Retire the render object as well as its vertex buffers.
    if(mesh.isMesh){mesh.dispose();mesh.geometry.dispose();}
  });group.removeFromParent();
}
export async function createRegionalCity(){
  const deck=await loadStreetDeck();
  if(deck.cell!==region.cellSize) throw new Error("Street and building tiles use different cell sizes");
  const group=new T.Group();group.name="Continuous Rio";
  const plain=surface(),asphalt=surface(roadTexture()),stone=surface(sidewalkTexture());
  const faces=Array.from({length:4},(_,i)=>surface(facadeTexture(i)));
  const glazing=surface(glazingTexture());glazing.roughness=.29;glazing.metalness=.24;
  const shops=[surface(streetTexture("storefront")),surface(shopSignAtlas()),glazing];
  const land=landscapeMaterial(),all=[plain,asphalt,stone,land,...faces,...shops];
  const tileRequests = new Set<Promise<void>>();
  const tiles=new Map<string,T.Group>(),loads=new Map<string,AbortController>();let dead=false,last="";
  const focusTerrain=terrain(group,land);historicPaving(group,stone);indexRoads();const skyline=loadSkyline(group,land),woodland=loadWoodland(group),landmarks=createRegionalLandmarks(group);
  const boulevard=createBoulevard(group,(x,z)=>region.terrainHeight(x,z));
  function update(x:number,z:number){
    const cx=Math.floor(x/region.cellSize),cz=Math.floor(z/region.cellSize),key=cx+"_"+cz;
    if(dead)return;landmarks.update(performance.now());skyline.focus(x,z);focusTerrain(x,z);
    if(key===last)return; last=key;woodland.focus(x,z);boulevard.focus(x,z);
    const keep=new Set<string>();
    for(let rz=cz-2;rz<=cz+2;rz++)for(let rx=cx-2;rx<=cx+2;rx++)keep.add(rx+"_"+rz);
    for(const [k,tile] of tiles)if(!keep.has(k)){
      loads.get(k)?.abort();loads.delete(k);clearGeometry(tile);tiles.delete(k);region.setStreetHeights(k,null);region.setSolids(k,null);skyline.nearReady(k,false);
    }
    const ordered=[...keep].sort((a,b)=>{
      const d=(k:string)=>{const [i,j]=k.split("_").map(Number);return (i-cx)**2+(j-cz)**2;};return d(a)-d(b);
    });
    for(const k of ordered){
      if(tiles.has(k))continue;
      const seg=roadCells.get(k),url=tileUrls["./data/blocks/"+k+".json"];
      const streets=deck.tiles.get(k);
      if(!seg&&!url&&!streets)continue;
      const tile=new T.Group();tile.name="City cell "+k;tiles.set(k,tile);group.add(tile);
      if(streets){
        const heights=drawStreetTile(tile,streets,deck.cell,deck.scale,(x,z)=>region.terrainHeight(x,z),asphalt,stone,plain);
        region.setStreetHeights(k,heights);
      }
      if(seg)fillRoads(tile,seg,[asphalt,stone,plain]);
      if(url){
        const ctrl=new AbortController();loads.set(k,ctrl);
        const request = fetch(url,{signal:ctrl.signal}).then(async r=>{if(!r.ok)throw new Error("Map tile "+r.status);return r.json() as Promise<BuildingRow[]>;})
          .then(rows=>{if(!dead && tiles.get(k)===tile){buildings(tile,k,rows,faces,plain,shops);skyline.nearReady(k,true);}})
          .catch(error=>{if(!ctrl.signal.aborted)console.warn("Regional buildings unavailable",k,error);})
          .finally(()=>{if(loads.get(k)===ctrl)loads.delete(k);tileRequests.delete(request);});
        tileRequests.add(request);
      }
    }
  }
  function dispose(){dead=true;boulevard.dispose();skyline.dispose();woodland.dispose();landmarks.dispose();loads.forEach(r=>r.abort());loads.clear();tiles.forEach((_,k)=>{region.setSolids(k,null);region.setStreetHeights(k,null);});
    clearGeometry(group);tiles.clear();for(const m of all){m.map?.dispose();m.dispose();}}
  return {group,update,dispose, waitForTiles: () => Promise.all([...tileRequests])};
}
