import {velhoWallMaterial} from "./velho-lining";
import {replacesStationBuilding} from "./bondinho";
import {overlapsCorujaLot} from "./coruja-site";
import {stationPathId} from "./praia-vermelha";
import {inBabilonia} from "./babilonia";
import {createHillsideLanes} from "./hillside-lanes";
import {VenueKit} from "./venue-kit";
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
import { getDistrict, hash, insideShape, opened, pedestrianRoads, type DistrictId, type Point } from "./geography";
import { dissolving, glazingTexture, facadeMaterial,roadTexture,sidewalkTexture } from "./city-materials";
import {loadSkyline} from "./regional-skyline";
import {groundCell,mouthSide} from "./ground";
import {BORE,type Piece} from "./road-grade";
import {roadSegments,portalsIn,apron,APRON,stripHeight} from "./road-strips";
import arcos from "./data/arcos.json";
import raw from "./data/regional.json";
import surveyedColors from "./data/babilonia-roof-colors.json";
const roofTints:Record<string,number>=surveyedColors;

const tileUrls=import.meta.glob("./data/blocks/*.json",{query:"?url",import:"default",eager:true}) as Record<string,string>;
type BuildingRow=[number,number,...number[][]];
type V=[number,number,number];
const tint=new T.Color();
export class Faces {
  xyz:number[]=[];uv:number[]=[];rgb:number[]=[];
  tri(a:V,b:V,c:V,hex:number,uv?:number[]){
    this.xyz.push(...a,...b,...c);tint.setHex(hex);
    for(let i=0;i<3;i++)this.rgb.push(tint.r,tint.g,tint.b);
    this.uv.push(...(uv??[a[0]/5,a[2]/5,b[0]/5,b[2]/5,c[0]/5,c[2]/5]));
  }
  mesh(group:T.Group,m:T.Material,name:string,shadow=false){
    if(!this.xyz.length)return null;
    const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(this.xyz,3));
    geo.setAttribute("color",new T.Float32BufferAttribute(this.rgb,3));geo.setAttribute("uv",new T.Float32BufferAttribute(this.uv,2));
    geo.computeVertexNormals();geo.computeBoundingSphere();const mesh=new T.Mesh(geo,m);mesh.name=name;mesh.castShadow=shadow;mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
}
function surface(map:T.Texture|null=null){
  return new T.MeshStandardNodeMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.88});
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
  // The regional mesh is too coarse to follow a road cut. It lies a little low, under the near ground that replaces it.
  for(const [x,z] of data.vertices){
    xyz.push(x,region.terrainHeight(x,z)-1.4,z);uv.push(...landscapeUv(x,z));
  }
  const positions=new T.Float32BufferAttribute(xyz,3),coords=new T.Float32BufferAttribute(uv,2);
  const cover=new T.Float32BufferAttribute(new Float32Array(data.vertices.length*2),2);
  function patch(indices:number[],name:string) {
    const g=new T.BufferGeometry();g.setAttribute("position",positions);g.setAttribute("uv",coords);g.setAttribute("cover",cover);
    g.setIndex(indices);g.computeVertexNormals();const mesh=new T.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;group.add(mesh);
    return mesh;
  }
  const far=patch(data.indices,"Rio · shoreline-clipped terrain");
  const cells=data.vertices.map(([x,z])=>Math.floor(x/region.cellSize)+"_"+Math.floor(z/region.cellSize));
  const zones=region.detailIds.map(id=>({id,mesh:patch(data.detailIndices[id],"Distant terrain · "+id)}));
  return {
    focus(x:number,z:number){
      for(const {id,mesh} of zones){
        const o=region.offset(id),distance=Math.max(Math.abs(x-o.x),Math.abs(z-o.z))-getDistrict(id).map.extent;
        if(distance<470)mesh.visible=false;else if(distance>640)mesh.visible=true;
      }
    },
    /** Leave out every face that lies wholly in cells where the near ground is drawn. */
    open(near:Set<string>){
      const keep:number[]=[],all=data.indices;
      for(let i=0;i<all.length;i+=3)if(!(near.has(cells[all[i]])&&near.has(cells[all[i+1]])&&near.has(cells[all[i+2]])))keep.push(all[i],all[i+1],all[i+2]);
      far.geometry.setIndex(keep);
    }
  };
}

// Tunnel finishes: pale tile to shoulder height, dark vault, two lamp lines.
const TILE=0xcbc6b6,VAULT=0x4d4a45,LAMP=0xffe9bd,TARMAC=0x343536;
// Vertical UVs run from the scuffed skirting to the vault. World Z keeps the
// tile courses and fixture spacing continuous across streamed segments and the portal.
function velhoPanel(dst:Faces,a:V,b:V,height:number){
  const c:V=[b[0],b[1]+height,b[2]],d:V=[a[0],a[1]+height,a[2]];
  const u=a[2]/8,v=b[2]/8;
  dst.tri(a,b,c,0xffffff,[u,0,v,0,v,1]);dst.tri(a,c,d,0xffffff,[u,0,v,1,u,1]);
}
// Housed lamps hang below the concrete on two narrow cable trays.
function velhoLights(dst:Faces,a:V,b:V,halfA:number,halfB:number,nx:number,nz:number){
  const point=(t:number,w:number,drop:number):V=>[a[0]+(b[0]-a[0])*t+nx*w,a[1]+(b[1]-a[1])*t-drop,a[2]+(b[2]-a[2])*t+nz*w];
  const band=(lo:number,hi:number,side:number,width:number,drop:number,tint:number)=>{
    const w0=side*(halfA+(halfB-halfA)*lo),w1=side*(halfA+(halfB-halfA)*hi);
    const p=point(lo,w0-width,drop),q=point(hi,w1-width,drop),r=point(hi,w1+width,drop),s=point(lo,w0+width,drop);
    dst.tri(p,q,r,tint);dst.tri(p,r,s,tint);
  };
  for(const side of [-.63,.63]){
    band(0,1,side,.054,.11,0x333735);
    const dz=b[2]-a[2];if(Math.abs(dz)<.01)continue;
    const first=Math.ceil((Math.min(a[2],b[2])-5)/8);
    for(let n=first;n*8+3<Math.max(a[2],b[2]);n++){
      const l=(n*8+3-a[2])/dz,h=(n*8+5-a[2])/dz;
      const lo=Math.max(0,Math.min(l,h)),hi=Math.min(1,Math.max(l,h));
      if(hi<=lo)continue;
      band(lo,hi,side,.24,.16,0x71736d);
      band(lo,hi,side,.155,.19,0xffe4a5);
    }
  }
}
function fillRoads(group:T.Group,segments:Segment[],mats:T.Material[]){
  const asphalt=new Faces(),stone=new Faces(),paint=new Faces(),wall=new Faces(),bore=new Faces(),ceramic=new Faces();
  for(const s of segments){
    if(region.babiloniaWays.has(s.road.id)||s.road.id===stationPathId)continue;
    const a=s.a,b=s.b,dx=b[0]-a[0],dz=b[1]-a[1],L=s.length,nx=-dz/L,nz=dx/L;
    const walking=pedestrianRoads.has(s.road.kind),width=s.road.width/2,graded=region.grade.has(s.road),surface=isSurfaceStreet(s.road);
    const steps=Math.ceil(L/6);
    for(let i=0;i<steps;i++){
      const t=i/steps,u=(i+1)/steps,mid=s.along+L*(t+u)/2;
      const kind=graded?region.grade.piece(s.road,mid).kind:0,bored=kind===1;
      // A tunnel mapped on top of a longer one is not drawn: it rides in that bore.
      if(kind===3 || surface && !bored)continue;
      // A footpath drawn on the ground would climb the hood over a tunnel mouth and stand across the bore.
      if(walking && (mouthSide(a[0]+dx*t,a[1]+dz*t)||mouthSide(a[0]+dx*u,a[1]+dz*u)))continue;
      const at=(f:number,w:number,lift:number):V=>{
        const x=a[0]+dx*f+nx*w,z=a[1]+dz*f+nz*w;
        return [x,stripHeight(s,f,x,z,kind)+lift,z];
      };
      const strip=(dst:Faces,w1:number,w2:number,y:number,c:number)=>{
        const p=at(t,w1,y),q=at(u,w1,y),r=at(u,w2,y),v=at(t,w2,y);
        dst.tri(p,r,q,c);dst.tri(p,v,r,c);
      };
      const dash=width>=3.4 && Math.floor(mid/6)%2===0;
      if(bored){
        // The bore widens where it also holds a tunnel mapped on top of it. Each piece of lining reaches a little
        // past its ends, so the walls close on the outside of a bend.
        const f0=i?t:-.8/L,f1=i<steps-1?u:1+.8/L,inner=width+.75;
        const s0=inner+region.grade.wide(s.road,s.along+L*f0),s1=inner+region.grade.wide(s.road,s.along+L*f1);
        // A band of the bore between two fractions of its half-width, at a height above the floor.
        const span=(k1:number,k2:number,y:number,c:number)=>{
          const p=at(f0,s0*k1,y),q=at(f1,s1*k1,y),r=at(f1,s1*k2,y),v=at(f0,s0*k2,y);
          bore.tri(p,r,q,c);bore.tri(p,v,r,c);
        };
        span(-1,1,.1,TARMAC);
        if(dash)strip(bore,-.07,.07,.12,0xd9c98f);
        for(const k of [-1,1]){
          const p=at(f0,s0*k,.1),q=at(f1,s1*k,.1),up=(v:V,h:number):V=>[v[0],v[1]+h,v[2]];
          if(s.road.name==="Túnel Velho"){velhoPanel(ceramic,p,q,BORE);continue;}
          bore.tri(p,q,up(q,1.5),TILE);bore.tri(p,up(q,1.5),up(p,1.5),TILE);
          bore.tri(up(p,1.5),up(q,1.5),up(q,BORE),VAULT);bore.tri(up(p,1.5),up(q,BORE),up(p,BORE),VAULT);
        }
        span(-1,1,BORE+.1,VAULT);
        if(s.road.name==="Túnel Velho")velhoLights(bore,at(f0,0,BORE+.1),at(f1,0,BORE+.1),s0,s1,nx,nz);
        else for(const k of [-.42,.42])span(k-.3/inner,k+.3/inner,BORE+.04,LAMP);
        continue;
      }
      // Sampled at the centre line too, so a wide road on the ground follows it across its width.
      for(const [w1,w2] of [[-width,0],[0,width]])strip(walking?stone:asphalt,w1,w2,walking?.16:.1,walking?0xc1b9a4:0x777976);
      if(!walking && s.road.kind!=="service"){
        for(const side of [-1,1]){
          strip(stone,width*side,(width+1.35)*side,.16,0xcec5b2);
          const p=at(t,(width+1.35)*side,.16),q=at(u,(width+1.35)*side,.16);
          wall.tri(p,q,[q[0],q[1]-2.7,q[2]],0x968e7e);wall.tri(p,[q[0],q[1]-2.7,q[2]],[p[0],p[1]-2.7,p[2]],0x968e7e);
        }
        if(dash)strip(paint,-.07,.07,.15,0xe4ce8e);
      }
    }
  }
  ceramic.mesh(group,mats[4],"Túnel Velho · ceramic courses");
  asphalt.mesh(group,mats[0],"Source roads");stone.mesh(group,mats[1],"Paving");paint.mesh(group,mats[2],"Street paint");
  wall.mesh(group,mats[2],"Road edges",true);bore.mesh(group,mats[3],"Tunnel linings");
}
/** A tunnel mouth: the lining carried out over the last metres of approach, a concrete face with two piers and a
 * lintel, and a slab back into the hillside. Everything left open in the ground at the mouth lies behind the face. */
function portals(group:T.Group,list:{piece:Piece;start:boolean}[],material:T.Material,lining:T.Material,tiles:T.Material){
  const wall=new Faces(),bore=new Faces(),ceramic=new Faces(),CONCRETE=0x7d7a71,BAND=0x5f5c55,front=-APRON-.2;
  const quad=(dst:Faces,a:V,b:V,c:V,d:V,hex:number)=>{dst.tri(a,b,c,hex);dst.tri(a,c,d,hex);};
  for(const mouth of list){
    const {piece:p,start}=mouth,rows=apron(mouth);
    const px=rows[0].x,pz=rows[0].z,nx=rows[0].nx,nz=rows[0].nz,ux=nz,uz=-nx;
    const floor=rows.at(-1)!.y,inner=rows[0].half,outer=inner+10;
    let high=Math.max(floor,rows[0].y)+BORE+3.2;
    for(let w=-outer;w<=outer;w+=2)for(const back of [.5,3,6])high=Math.max(high,region.terrainHeight(px+ux*back+nx*w,pz+uz*back+nz*w)+.4);
    high=Math.min(high,floor+26);
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i],lamp=inner*.42,p=(r:typeof a,w:number,lift=0):V=>[r.x+r.nx*w,r.y+lift,r.z+r.nz*w];
      quad(bore,p(a,-inner),p(b,-inner),p(b,inner),p(a,inner),TARMAC);
      for(const w of [-inner,inner]){
        if(mouth.piece.road.name==="Túnel Velho"){velhoPanel(ceramic,p(a,w),p(b,w),BORE);continue;}
        quad(bore,p(a,w),p(b,w),p(b,w,1.5),p(a,w,1.5),TILE);quad(bore,p(a,w,1.5),p(b,w,1.5),p(b,w,BORE),p(a,w,BORE),VAULT);
      }
      quad(bore,p(a,-inner,BORE),p(b,-inner,BORE),p(b,inner,BORE),p(a,inner,BORE),VAULT);
      if(mouth.piece.road.name==="Túnel Velho")velhoLights(bore,p(a,0,BORE),p(b,0,BORE),inner,inner,a.nx,a.nz);
      else for(const w of [-lamp,lamp])quad(bore,p(a,w-.3,BORE-.06),p(b,w-.3,BORE-.06),p(b,w+.3,BORE-.06),p(a,w+.3,BORE-.06),LAMP);
    }
    const at=(back:number,w:number,y:number):V=>[px+ux*back+nx*w,y,pz+uz*back+nz*w];
    // A pier stops short of a neighbouring bore or its approach, so twin tubes share a face and not a wall.
    const reach=[-1,1].map(side=>{
      for(let w=inner+1;w<=outer;w++)for(const back of [front+.5,-4,2,6]){
        const x=px+ux*back+nx*w*side,z=pz+uz*back+nz*w*side;
        if(region.grade.bore(x,z,.5)!==undefined||region.grade.mouth(x,z,.5))return w-1;
      }
      return outer;
    });
    [-1,1].forEach((side,k)=>{
      if(reach[k]>inner+.5)quad(wall,at(front,inner*side,floor-1),at(front,reach[k]*side,floor-1),at(front,reach[k]*side,high),at(front,inner*side,high),CONCRETE);
      if(reach[k]===outer)quad(wall,at(front,outer*side,floor-1),at(9,outer*side,floor-1),at(9,outer*side,high),at(front,outer*side,high),CONCRETE);
    });
    quad(wall,at(front,-inner,floor+BORE),at(front,inner,floor+BORE),at(front,inner,floor+BORE+1.1),at(front,-inner,floor+BORE+1.1),BAND);
    quad(wall,at(front,-inner,floor+BORE+1.1),at(front,inner,floor+BORE+1.1),at(front,inner,high),at(front,-inner,high),CONCRETE);
    quad(wall,at(front,-reach[0],high),at(front,reach[1],high),at(9,reach[1],high),at(9,-reach[0],high),CONCRETE);
  }
  ceramic.mesh(group,tiles,"Túnel Velho · portal tiles");
  wall.mesh(group,material,"Tunnel portals",true);bore.mesh(group,lining,"Tunnel mouths");
}
function buildings(group:T.Group,key:string,rows:BuildingRow[],mats:T.Material[],roofMat:T.Material,shopMats:T.Material[],sheetMat:T.Material){
  const [i,j]=key.split("_").map(Number),ox=i*region.cellSize,oz=j*region.cellSize;
  const solids:Point[][][]=[],walls=mats.map(()=>new Faces()),roof=new Faces();
  const display=new Faces(),glass=new Faces(),sign=new Faces(),sheet=new Faces();
  const surfaces={walls,masonry:roof,display,glass,sign};
  const grade=(x:number,z:number)=>region.terrainHeight(x,z);
  for(const [index,[id,sourceHeight,...packed]] of rows.entries()){
    const rings=packed.map(row=>{const p:Point[]=[];for(let k=0;k+1<row.length;k+=2)p.push([ox+row[k]/2,oz+row[k+1]/2]);return p;});
    const outline=rings[0];if(!outline || outline.length<3)continue;
    if(overlapsCorujaLot(outline)||replacesStationBuilding(outline))continue;
    // A race start forecourt is an open lot: nothing stands on it.
    if(region.pads.some(p=>!p.level&&outline.some(q=>Math.hypot(q[0]-p.x,q[1]-p.z)<p.r+3))||opened.has(String(id)))continue;
    solids.push(rings);
    const zone=region.nearestDistrict(...outline[0]),seed=hash(String(id));
    const top=buildingShell(surfaces,rings,zone,seed,sourceHeight,frontagePlan(key,index,id),grade,false,id<0||inBabilonia(...outline[0])?"hillside":"yes");
    region.setRoof(rings,top+1);
    const vec=rings.map(r=>r.map(p=>new T.Vector2(...p))),p=rings.flat();
    // A shallow shed roof follows its surveyed outline. Align the ribs to an eave.
    const sheeted=id<0&&sourceHeight<18&&seed%5!==0;
    const eave=outline.reduce((best,v,i)=>{
      const next=outline[(i+1)%outline.length],dx=next[0]-v[0],dz=next[1]-v[1];
      return dx*dx+dz*dz>best[0]*best[0]+best[1]*best[1]?[dx,dz]:best;
    },[1,0]);
    const len=Math.hypot(...eave),ux=eave[0]/len,uz=eave[1]/len;
    const cross=(q:Point)=>-uz*q[0]+ux*q[1];
    const low=Math.min(...outline.map(cross));
    const rise=(q:Point)=>sheeted?Math.min(.95,(cross(q)-low)*.11):0;
    const roofColor=roofTints[id]??[0xb3aa99,0xa89b89,0xae8980][seed%3];
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(vec[0],vec.slice(1))){
      const point=(k:number):V=>[p[k][0],top+rise(p[k]),p[k][1]];
      if(sheeted)sheet.tri(point(c),point(b),point(a),roofColor,[c,b,a].flatMap(k=>[(p[k][0]*ux+p[k][1]*uz)/2,cross(p[k])/3]));
      else roof.tri(point(c),point(b),point(a),roofColor);
    }
    if(sheeted)for(const ring of rings)for(const [i,a] of ring.entries()){
      const b=ring[(i+1)%ring.length],lo:V=[a[0],top,a[1]],hi:V=[a[0],top+rise(a),a[1]];
      const end:V=[b[0],top+rise(b),b[1]];
      roof.tri(lo,hi,end,0x9b8976);roof.tri(lo,end,[b[0],top,b[1]],0x9b8976);
    }
    if(id<0&&!sheeted&&seed%3===0){
      const x=outline.reduce((v,q)=>v+q[0],0)/outline.length,z=outline.reduce((v,q)=>v+q[1],0)/outline.length;
      const rim=Array.from({length:10},(_,i):Point=>[x+.74*Math.cos(i*Math.PI/5),z+.74*Math.sin(i*Math.PI/5)]);
      if(rim.every(q=>insideShape(q[0],q[1],rings)))for(const [i,a] of rim.entries()){
        const b=rim[(i+1)%rim.length],cap:V=[b[0],top+1.05,b[1]];
        roof.tri([a[0],top,a[1]],[a[0],top+1.05,a[1]],cap,0x465363);
        roof.tri([a[0],top,a[1]],cap,[b[0],top,b[1]],0x465363);
        roof.tri([x,top+1.12,z],cap,[a[0],top+1.05,a[1]],0x516373);
      }
    }
  }
  region.setSolids(key,solids);
  return [...walls.map((wall,i)=>wall.mesh(group,mats[i],"Mapped regional façades",true)),
    sheet.mesh(group,sheetMat,"Corrugated hillside roofs",true),roof.mesh(group,roofMat,"Regional roofscape and frontage masonry",true),
    display.mesh(group,shopMats[0],"Recessed street windows"),
    sign.mesh(group,shopMats[1],"Street shop fascias"),
    glass.mesh(group,shopMats[2],"Glazing")].filter(m=>m!==null);
}
function clearGeometry(group:T.Group) {
  group.traverse(n=>{
    const mesh=n as T.Mesh;
    // Streamed tiles share their materials. Retire the render object as well as its vertex buffers.
    if(mesh.isMesh){mesh.dispose();mesh.geometry.dispose();}
  });group.removeFromParent();
}
export async function createRegionalCity(showSkyline=true){
  const deck=await loadStreetDeck();
  if(deck.cell!==region.cellSize) throw new Error("Street and building tiles use different cell sizes");
  const group=new T.Group();group.name="Continuous Rio";
  const plain=surface(),asphalt=surface(roadTexture()),stone=surface(sidewalkTexture());
  const faces=Array.from({length:4},(_,i)=>facadeMaterial(i));
  const glazing=surface(glazingTexture());glazing.roughness=.29;glazing.metalness=.24;
  const shops=[surface(streetTexture("storefront")),surface(shopSignAtlas()),glazing];
  // Tunnel linings carry their own light: the vault is lit by its lamps, whatever the sun is doing outside.
  const velhoTiles=velhoWallMaterial();
  const lining=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const swatch=document.createElement("canvas");swatch.width=128;swatch.height=128;
  const brush=swatch.getContext("2d")!;
  for(let x=0;x<128;x++){
    const value=Math.round(232+16*Math.cos(x*Math.PI/8));
    brush.fillStyle=`rgb(${value},${value},${value})`;brush.fillRect(x,0,1,128);
  }
  brush.fillStyle="#aaaaa6";brush.fillRect(0,126,128,2);
  const corrugation=new T.CanvasTexture(swatch);corrugation.wrapS=corrugation.wrapT=T.RepeatWrapping;
  corrugation.colorSpace=T.SRGBColorSpace;
  const sheetMat=surface(corrugation);
  const land=landscapeMaterial(),all=[plain,asphalt,stone,land,lining,velhoTiles,sheetMat,...faces,...shops];
  const tileRequests = new Map<string,Promise<void>>();
  const tiles=new Map<string,T.Group>(),loads=new Map<string,AbortController>();let dead=false,last="";
  // A cell's buildings dissolve in over its distant massing instead of popping: each mesh draws through a dithered
  // twin of its material until the fade is over.
  const twins=new Map<T.Material,T.NodeMaterial>(),fades=new Map<string,{meshes:T.Mesh[];start:number}>(),fadeMs=900;
  const twin=(m:T.Material)=>{let t=twins.get(m);if(!t)twins.set(m,t=dissolving(m as T.NodeMaterial));return t;};
  function dissolve(){
    const now=performance.now();
    for(const [k,f] of fades){
      const shown=Math.min(1,(now-f.start)/fadeMs);
      for(const m of f.meshes){m.userData.dissolve=shown;if(shown===1){m.material=m.userData.solid;delete m.userData.solid;}}
      skyline.fade(k,shown);if(shown===1){fades.delete(k);skyline.nearReady(k,true);}
    }
  }
  // Near ground is built one cell a frame, nearest first, so crossing into new cells at speed never stalls a frame.
  const grounds=new Map<string,T.Mesh|null>();let wanted:string[]=[];
  const far=terrain(group,land),focusTerrain=far.focus;
  // `open` re-cuts the coarse terrain under the built cells; a batch (boot) does it once at the end instead.
  function ground(open=true){
    const key=wanted.shift();if(key===undefined)return false;
    const mesh=groundCell(key,land);grounds.set(key,mesh);if(mesh)group.add(mesh);
    if(open)far.open(new Set(grounds.keys()));
    return true;
  }historicPaving(group,stone);const skyline=loadSkyline(group,land,showSkyline),woodland=loadWoodland(group),landmarks=createRegionalLandmarks(group);
  const boulevard=createBoulevard(group,(x,z)=>region.terrainHeight(x,z));
  let hillside:ReturnType<VenueKit["finish"]>|undefined;
  function update(x:number,z:number){
    const nearby=Math.abs(x-1212)<760&&Math.abs(z-5000)<680;
    if(nearby&&!hillside){
      const kit=new VenueKit();
      createHillsideLanes(kit,{hillside:region.babiloniaLanes});
      hillside=kit.finish({x:0,y:0,z:0,yaw:0});group.add(hillside.group);
    }
    if(hillside)hillside.group.visible=nearby;
    const cx=Math.floor(x/region.cellSize),cz=Math.floor(z/region.cellSize),key=cx+"_"+cz;
    if(dead)return;dissolve();landmarks.update(performance.now(),x,z);skyline.focus(x,z);focusTerrain(x,z);
    if(key===last){ground();return;} last=key;woodland.focus(x,z);boulevard.focus(x,z);
    const keep=new Set<string>();
    for(let rz=cz-2;rz<=cz+2;rz++)for(let rx=cx-2;rx<=cx+2;rx++)keep.add(rx+"_"+rz);
    for(const [k,mesh] of grounds)if(!keep.has(k)){
      grounds.delete(k);if(mesh){mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();}
    }
    for(const [k,tile] of tiles)if(!keep.has(k)){
      loads.get(k)?.abort();loads.delete(k);fades.delete(k);clearGeometry(tile);tiles.delete(k);region.setStreetHeights(k,null);region.setSolids(k,null);skyline.nearReady(k,false);
    }
    const ordered=[...keep].sort((a,b)=>{
      const d=(k:string)=>{const [i,j]=k.split("_").map(Number);return (i-cx)**2+(j-cz)**2;};return d(a)-d(b);
    });
    wanted=ordered.filter(k=>!grounds.has(k));ground();
    for(const k of ordered){
      if(tiles.has(k))continue;
      const seg=roadSegments(k),url=tileUrls["./data/blocks/"+k+".json"],mouths=portalsIn(k);
      const streets=deck.tiles.get(k);
      if(!seg&&!url&&!streets&&!mouths)continue;
      const tile=new T.Group();tile.name="City cell "+k;tiles.set(k,tile);group.add(tile);
      if(streets){
        const heights=drawStreetTile(tile,streets,deck.cell,deck.scale,(x,z)=>region.terrainHeight(x,z),asphalt,stone,plain,mouthSide);
        region.setStreetHeights(k,heights);
      }
      if(seg)fillRoads(tile,seg,[asphalt,stone,plain,lining,velhoTiles]);
      if(mouths)portals(tile,mouths,plain,lining,velhoTiles);
      if(url){
        const ctrl=new AbortController();loads.set(k,ctrl);
        const request = fetch(url,{signal:ctrl.signal}).then(async r=>{if(!r.ok)throw new Error("Map tile "+r.status);return r.json() as Promise<BuildingRow[]>;})
          .then(rows=>{
            if(dead || tiles.get(k)!==tile)return;
            const meshes=buildings(tile,k,rows,faces,plain,shops,sheetMat);
            for(const m of meshes){m.userData.solid=m.material;m.material=twin(m.material as T.Material);m.userData.dissolve=0;}
            fades.set(k,{meshes,start:performance.now()});skyline.fade(k,0);
          })
          .catch(error=>{if(!ctrl.signal.aborted)console.warn("Regional buildings unavailable",k,error);})
          .finally(()=>{if(loads.get(k)===ctrl)loads.delete(k);if(tileRequests.get(k)===request)tileRequests.delete(k);});
        tileRequests.set(k,request);
      }
    }
  }
  function dispose(){hillside?.group.removeFromParent();hillside?.dispose();dead=true;boulevard.dispose();skyline.dispose();woodland.dispose();landmarks.dispose();loads.forEach(r=>r.abort());loads.clear();tiles.forEach((_,k)=>{region.setSolids(k,null);region.setStreetHeights(k,null);});
    clearGeometry(group);tiles.clear();grounds.clear();fades.clear();twins.forEach(m=>m.dispose());for(const m of all){(m as T.MeshStandardNodeMaterial).map?.dispose();m.dispose();}}
  /** Boot waits for the cells within `reach` of the player's cell (1: the 3×3 round it); the outer ring streams in
   * after the first frame like any cell crossed while driving. */
  return {group,update,dispose,get woodlandStats(){return woodland.stats;}, arrivalTile:()=>tileRequests.get(last), waitForTiles: (reach=1) => {
    const [cx,cz]=last.split("_").map(Number),inReach=(k:string)=>{const [i,j]=k.split("_").map(Number);return Math.max(Math.abs(i-cx),Math.abs(j-cz))<=reach;};
    const later=wanted.filter(k=>!inReach(k));wanted=wanted.filter(inReach);
    while(ground(false));wanted=later;far.open(new Set(grounds.keys()));
    // Behind the loading screen the boot cells' buildings skip their fade-in, so the first frame draws (and the boot
    // compile builds) their real façade materials, not the dithered twins.
    return Promise.all([...tileRequests].filter(([k])=>inReach(k)).map(([,q])=>q)).then(()=>{for(const f of fades.values())f.start=-Infinity;dissolve();});
  }};
}
