import * as T from "three/webgpu";
import {region,segmentProjection,shoreDistance} from "./regional";
import {onPromenadeBeach} from "./beach-ground";
import type {Point} from "./geography";
import {siteDistance} from "./coruja-site";
import {landscapeUv} from "./regional-landscape";
import {APRON,BORE,BORE_SHOULDER} from "./road-grade";
import {isSurfaceStreet} from "./street-plan";

import {settledBabilonia,inBabilonia} from "./babilonia";
const tabajarasWay="way/622500513/0";

// Test both skyline and street-level shells against the actual opening,
// including the extra width taken up by a second carriageway. The ground
// behind the portal can still carry buildings over the vault.
type Opening={x:number;z:number;ux:number;uz:number;half:number};
let openings:Opening[]|undefined;
export function overlapsTunnelApproach(ring:Point[]){
  if(overlapsVelhoLane(ring))return true;
  openings??=region.grade.pieces.flatMap(p=>{
    const list:Opening[]=[];
    if(p.portalA)list.push({x:p.ax,z:p.az,ux:p.ux,uz:p.uz,half:p.half+p.wideA+BORE_SHOULDER});
    if(p.portalB)list.push({x:p.ax+p.len*p.ux,z:p.az+p.len*p.uz,ux:-p.ux,uz:-p.uz,half:p.half+p.wideB+BORE_SHOULDER});
    return list;
  });
  const [x0,z0]=ring[0];
  for(const m of openings){
    if(Math.abs(x0-m.x)>85||Math.abs(z0-m.z)>85)continue;
    for(let i=0;i<ring.length;i++){
      const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length],steps=Math.ceil(Math.hypot(bx-ax,bz-az)/2);
      for(let j=0;j<steps;j++){
        const x=ax+(bx-ax)*j/steps-m.x,z=az+(bz-az)*j/steps-m.z,d=x*m.ux+z*m.uz;
        if(d<=0&&d>=-APRON-20&&Math.abs(x*m.uz-z*m.ux)<m.half+.3)return true;
      }
    }
  }
  return false;
}

/** Several long, narrow mapped structures lie across the Túnel Velho approach
 * and the hairpins above. Keep buildings over the bore, clear the open lanes. */
export function overlapsVelhoLane(ring:Point[]){
  const [x0,z0]=ring[0];
  if(x0< -1255||x0> -1180||z0<5080||z0>5190)return false;
  for(const [x,z] of ring)for(const s of region.segmentsAt(x,z)){
    if(s.road.id!==tabajarasWay&&s.road.id!=="way/14520437/0")continue;
    const {t,d2}=segmentProjection(x,z,s);
    if(d2<(s.road.width/2-1.25)**2&&!region.grade.piece(s.road,s.along+t*s.length).kind)return true;
  }
  return false;
}
/** Faces that join the hood over a bore (1) to the approach in front of its mouth (2) would hang across the opening. */
export function mouthSide(x:number,z:number){
  const hood=region.grade.hood(x,z);
  if(!hood||hood.cover<=.6)return region.grade.mouth(x,z,10,true)?2:0;
  // Hide paving that would seal the opening, but retain the street and
  // sidewalks on top of a tunnel where there is room for the whole vault.
  for(const s of region.segmentsAt(x,z)){
    if(!isSurfaceStreet(s.road))continue;
    const {t,d2}=segmentProjection(x,z,s);
    if(d2>(s.road.width/2+2.5)**2)continue;
    const along=s.along+t*s.length;
    if(!region.grade.piece(s.road,along).kind&&region.grade.height(s.road,along)>=hood.floor+BORE+1)return 0;
  }
  return 1;
}

/** The ground of one map cell on a 4 m grid, close enough to follow every road cut, bank and shoreline.
 * Sea, the interior of an authored district and the mouth of a bored tunnel are left open. It yields after each row
 * of samples, so streaming can spread a cell over frames; the mesh (or null) is its return value. */
export function* groundCell(key:string,material:T.Material){
  const [ci,cj]=key.split("_").map(Number),size=region.cellSize,ox=ci*size,oz=cj*size;
  const STEP=ox<1430&&ox+size>990&&oz<5160&&oz+size>4840?2:4,n=size/STEP,row=n+1;
  let dry=false;
  for(let j=0;j<=8 && !dry;j++)for(let i=0;i<=8;i++)if(!region.isOcean(ox+i*size/8,oz+j*size/8)){dry=true;break;}
  if(!dry)return null;
  const xyz=new Float32Array(row*row*3),uv=new Float32Array(row*row*2),cover=new Float32Array(row*row*2),state=new Uint8Array(row*row);
  for(let j=0,k=0;j<=n;j++,yield)for(let i=0;i<=n;i++,k++){
    const x=ox+i*STEP,z=oz+j*STEP,y=region.terrainHeight(x,z),wet=region.isOcean(x,z);
    // Just under the asphalt, so the back of a sidewalk stands a kerb's height above the ground behind it.
    const lane=inBabilonia(x,z)?region.babiloniaLanes.project(x,z):undefined;
    const side=mouthSide(x,z);
    // A 4 m grid corner on the bank can poke through the flat apron near
    // its side wall. Recess only the visual ground covered by that slab.
    const clearance=side===2&&region.grade.mouth(x,z,1)?1.4:lane&&lane.distance<lane.section.half+1?.38:.1;
    xyz.set([x,y-clearance,z],k*3);uv.set(landscapeUv(x,z),k*2);
    // The bank and the first metres of sea bed are stone.
    const sand=onPromenadeBeach(x,z)?1:region.sandAt(x,z);
    cover[k*2]=settledBabilonia(x,z)?-1:sand;cover[k*2+1]=(1-sand)*(1-Math.min(1,Math.max(0,(shoreDistance(x,z)-(wet?12:3))/3)));
    state[k]=(wet?1:0)|(region.districtAt(x,z)?2:0)|side<<2|(siteDistance(x,z)<-.2?16:0);
  }
  const indices:number[]=[];
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=j*row+i,b=a+1,c=a+row,d=c+1,all=state[a]&state[b]&state[c]&state[d],any=state[a]|state[b]|state[c]|state[d];
    if(all&19 || (any&12)===12)continue;
    indices.push(a,c,b,b,c,d);
  }
  if(!indices.length)return null;
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(xyz,3));g.setAttribute("uv",new T.BufferAttribute(uv,2));
  g.setAttribute("cover",new T.BufferAttribute(cover,2));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);mesh.name="Graded ground "+key;mesh.receiveShadow=true;
  return mesh;
}
