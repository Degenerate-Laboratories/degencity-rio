import * as T from "three/webgpu";
import {hash,insideShape,type Building,type District,type Point} from "./geography";
import type {StreetFrontage} from "./street-detail";
import type {HillsideDoor} from "./hillside-grade";

type V=[number,number,number];
interface Surface {tri(a:V,b:V,c:V,color:number,uv?:number[]):void}
export function doorDimensions(door:HillsideDoor,seed:number){
  const shop=seed%13===2 && door.width>2.35;
  return {shop,width:shop?Math.min(2.36,door.width-.20):Math.min(1.04,door.width*.76),height:shop?2.37:2.17};
}
export function hillsideBuilding(d:District,b:Building,walls:Surface[],roofs:Surface,iron:Surface,bases:Surface,fronts:StreetFrontage[],photoRoof?:number){
  const ring=b.rings[0],seed=hash(b.id),hill=d.hillside!,door=hill.doors.get(b.id);
  const centre=ring.reduce((p,v)=>[p[0]+v[0]/ring.length,p[1]+v[1]/ring.length] as Point,[0,0] as Point);
  const base=door?.y??hill.natural(...centre);
  const levelHeight=2.75+(seed%9)*.032;
  const levels=Math.max(1,b.height>0?Math.round(b.height/levelHeight):1+(seed%5>1?1:0)+(seed%7===3?1:0));
  const roof=Math.max(base+levels*levelHeight,...ring.map(p=>d.terrainHeight(...p)+1.28));
  const course=(roof-base)/Math.max(1,Math.round((roof-base)/levelHeight));
  const style=[2,4,5,6,3,2,5,4,6,2,3,5][seed%12];
  const paint=[0xf4e9cc,0xe5e1cd,0xead8b9,0xdacda9,0xd5ddcc][(seed>>>4)%5];
  const pitched=seed%4===1 || (b.type==="shed"||b.type==="garage"),vector=ring[1];
  const angle=door?Math.atan2(door.nz,door.nx):Math.atan2(vector[1]-ring[0][1],vector[0]-ring[0][0]);
  const vx=Math.cos(angle),vz=Math.sin(angle);
  const ridge=(x:number,z:number)=>roof+(pitched?.085*((x-centre[0])*vx+(z-centre[1])*vz):0);
  const baseCol=[0xb7a78f,0xbca591,0xa19a88,0xb4a695][seed%4];
  const sheetColour=[0xa6a397,0xbab4a3,0xa19686,0xb0aca4][seed%4];
  const roofTint=photoRoof??[0xb2a797,0xa4a49a,0xad9a89][seed%3];
  for(const outline of b.rings)for(let edge=0;edge<outline.length;edge++){
    const a=outline[edge],z=outline[(edge+1)%outline.length],dx=z[0]-a[0],dz=z[1]-a[1],length=Math.hypot(dx,dz);
    if(length<.045)continue;
    const tiles=Math.max(1,Math.round(length/(3.3+(seed%3)*.52)));
    const point=(t:number,y:number):V=>[a[0]+dx*t,y,a[1]+dz*t];
    const face=(target:Surface,t0:number,t1:number,y0:number,y1:number,top0:number,top1:number,tint:number,substructure=false)=>{
      const u=(t:number)=>substructure?t*length/2.12:tiles*t+(seed>>>4)%32,v=(h:number)=>substructure?h/2.12:(h-base)/course;
      const p=point(t0,y0),q=point(t1,y1),r=point(t1,top1),s=point(t0,top0);
      target.tri(p,q,r,tint,[u(t0),v(y0),u(t1),v(y1),u(t1),v(top1)]);
      target.tri(p,r,s,tint,[u(t0),v(y0),u(t1),v(top1),u(t0),v(top0)]);
    };
    const roofA=ridge(...a),roofB=ridge(...z),top=(t:number)=>roofA+(roofB-roofA)*t;
    const lowA=Math.min(base-.20,hill.natural(...a)-.58,d.terrainHeight(...a)-.58);
    const lowB=Math.min(base-.20,hill.natural(...z)-.58,d.terrainHeight(...z)-.58);
    face(bases,0,1,lowA,lowB,base,base,baseCol,true);
    if(door && outline===ring && door.edge===edge){
      const size=doorDimensions(door,seed),left=Math.max(.01,door.fraction-size.width/(2*length)),right=Math.min(.99,door.fraction+size.width/(2*length));
      face(walls[style],0,left,base,base,roofA,top(left),paint);
      face(walls[style],right,1,base,base,top(right),roofB,paint);
      face(walls[style],left,right,base+size.height,base+size.height,top(left),top(right),paint);
    }else face(walls[style],0,1,base,base,roofA,roofB,paint);
    // A concrete edge beam occurs at the actual slab line around every footprint.
    face(bases,0,1,roofA-.125,roofB-.125,roofA+.08,roofB+.08,0x958e7e,true);
  }
  const rings=b.rings.map(r=>r.map(p=>new T.Vector2(...p))),tri=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1)),coords=b.rings.flat();
  for(const [i,j,k] of tri){
    const q=[k,j,i].map(index=>coords[index]);
    const vertices=q.map(([x,z]):V=>[x,ridge(x,z)+.075,z]);
    const uv=q.flatMap(([x,z])=>[(x*vx+z*vz)/1.8,(z*vx-x*vz)/1.8]);
    (pitched?iron:roofs).tri(vertices[0],vertices[1],vertices[2],pitched?sheetColour:roofTint,uv);
  }
  const centerInside=insideShape(...centre,b.rings);
  fronts.push({x:door?.x??centre[0],z:door?.z??centre[1],nx:door?.nx??0,nz:door?.nz??1,width:door?.width??0,
    ground:base,seed,roof:centerInside&&!pitched?roof+.08:NaN,centerX:centre[0],centerZ:centre[1],door});
}
