import * as T from "three/webgpu";
import {region,shoreDistance,type Segment} from "./regional";
import {insideShape,type Point} from "./geography";
import {isSurfaceStreet} from "./street-plan";
import {siteDistance} from "./coruja-site";
import {landscapeUv} from "./regional-landscape";

import {settledBabilonia,inBabilonia} from "./babilonia";
/** Faces that join the hood over a bore (1) to the approach in front of its mouth (2) would hang across the opening. */
export function mouthSide(x:number,z:number){
  const hood=region.grade.hood(x,z);
  return hood && hood.cover>.6?1:region.grade.mouth(x,z,10)?2:0;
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
    const clearance=lane&&lane.distance<lane.section.half+1?.38:.1;
    xyz.set([x,y-clearance,z],k*3);uv.set(landscapeUv(x,z),k*2);
    // The bank and the first metres of sea bed are stone.
    const sand=region.sandAt(x,z);
    cover[k*2]=settledBabilonia(x,z)?-1:sand;cover[k*2+1]=(1-sand)*(1-Math.min(1,Math.max(0,(shoreDistance(x,z)-(wet?12:3))/3)));
    state[k]=(wet?1:0)|(region.districtAt(x,z)?2:0)|mouthSide(x,z)<<2|(siteDistance(x,z)<-.2?16:0);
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

/** World rule 1: a building the survey draws across a drivable street gives way to the street. The test is
 * check-grammar's G2 "through": over 1.5 m of a surface street's centreline inside the outline, tunnel mouths aside.
 * ponytail: drops them as tiles load; the far skyline still draws them beyond the near tiles. Fix at the bake if that shows. */
export function acrossStreet(rings:Point[][]){
  const xs=rings[0].map(p=>p[0]),zs=rings[0].map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
  const seen=new Set<Segment>();let inside=0;
  for(let i=Math.floor(x0/48);i<=Math.floor(x1/48);i++)for(let j=Math.floor(z0/48);j<=Math.floor(z1/48);j++)for(const s of region.segmentsAt(i*48,j*48)){
    if(seen.has(s)||!isSurfaceStreet(s.road))continue;seen.add(s);
    const n=Math.ceil(s.length/.5);
    for(let k=0;k<n;k++){const t=(k+.5)/n,x=s.a[0]+(s.b[0]-s.a[0])*t,z=s.a[1]+(s.b[1]-s.a[1])*t;
      if(x>x0&&x<x1&&z>z0&&z<z1&&insideShape(x,z,rings)&&mouthSide(x,z)!==1&&(inside+=s.length/n)>1.5)return true;}
  }
  return false;
}
