import survey from "./data/santa-marta-ground.json";
import type {Building,Point, Road} from "./geography";

const paths = new Set(["steps", "footway", "path", "pedestrian"]);
const cellSize = 9;
const smooth = (x:number) => { const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t); };

export type TerraceTread = {from:number; to:number; y:number};
export type HillsideSection = {
  id:string; a:Point; b:Point; h0:number; h1:number; length:number; ux:number; uz:number;
  carriageway:boolean; half:number; startNormal:Point; endNormal:Point; treads:TerraceTread[];
};
export type HillsideProjection = {section:HillsideSection; station:number; distance:number; side:number};
export type HillsideDoor = {
  building:string; edge:number; fraction:number; x:number; z:number; nx:number; nz:number;
  width:number; depth:number; y:number;
  start:Point; end:Point; length:number; ux:number; uz:number; laneY:number; treads:TerraceTread[];
};


/** A narrow landing at each street vertex leaves level joints at bends and crossings. */
function landings(length:number,h0:number,h1:number) {
  const dh=h1-h0;
  if(length<.8 || Math.abs(dh)/length<.145 || Math.abs(dh)<.23) return [];
  const count=Math.ceil(Math.abs(dh)/.175),rise=dh/count;
  const landing=Math.min(.64,length*.115), interior=Math.floor((count-1)/9);
  const rest=Math.min(.55,(length-2*landing)*.19/Math.max(1,interior));
  const run=(length-2*landing-rest*interior)/count;
  const treads:TerraceTread[]=[{from:0,to:landing,y:h0}];
  let station=landing;
  for(let i=1;i<=count;i++){
    let next=station+run+(i%9===0 && i<count?rest:0);
    if(i===count)next=length;
    treads.push({from:station,to:next,y:h0+rise*i});
    station=next;
  }
  return treads;
}

export function pathSurface(section:HillsideSection, station:number, steps=true) {
  const t=Math.max(0,Math.min(1,station/section.length));
  if (!steps || !section.treads.length) return section.h0+(section.h1-section.h0)*t;
  const treads=section.treads;
  let low=0,high=treads.length-1;
  while(low<high){const mid=(low+high)>>1;if(treads[mid].to<=station)low=mid+1;else high=mid;}
  return treads[low].y;
}

export function pathVertex(s:HillsideSection, station:number, side:number):Point {
  const t=station/s.length;
  return [s.a[0]+s.ux*station+(s.startNormal[0]+(s.endNormal[0]-s.startNormal[0])*t)*side,
    s.a[1]+s.uz*station+(s.startNormal[1]+(s.endNormal[1]-s.startNormal[1])*t)*side];
}

function miters(points:Point[]):Point[] {
  const normals:Point[]=[];
  for(let i=1;i<points.length;i++){
    const dx=points[i][0]-points[i-1][0],dz=points[i][1]-points[i-1][1],len=Math.hypot(dx,dz);
    normals.push([dz/len,-dx/len]);
  }
  return points.map((_,i)=>{
    if(i===0)return normals[0];if(i===points.length-1)return normals[i-1];
    const a=normals[i-1],b=normals[i],mx=a[0]+b[0],mz=a[1]+b[1];
    const d=Math.max(.58,mx*b[0]+mz*b[1]);
    return [mx/d,mz/d];
  });
}

export class HillsideGrade {
  readonly sections:HillsideSection[]=[];
  private readonly sharedStreetNetwork:boolean;
  private index=new Map<number,HillsideSection[]>();
  readonly doors=new Map<string,HillsideDoor>();
  private yards=new Map<number,HillsideDoor[]>();
  private openings=new Map<HillsideSection,{station:number;side:number}[]>();


  constructor(roads:Road[],buildings:Building[],private raw:(x:number,z:number)=>number, roadWidths:Readonly<Record<string,number>>={}) {
    this.sharedStreetNetwork=Object.keys(roadWidths).length>0;
    for(const road of roads){
      if(!paths.has(road.kind))continue;
      const points:Point[]=[];
      for(const p of road.points){
        const last=points.at(-1);
        if(!last){points.push(p);continue;}
        const len=Math.hypot(p[0]-last[0],p[1]-last[1]);
        if(len<.05)continue;
        const cuts=Math.ceil(len/12);
        for(let i=1;i<=cuts;i++)points.push([last[0]+(p[0]-last[0])*i/cuts,last[1]+(p[1]-last[1])*i/cuts]);
      }
      if(points.length<2)continue;
      const carriageway=!!roadWidths[road.id];
      const n=miters(points),half=(roadWidths[road.id]??Math.max(1.15,Math.min(2.6,road.width)))*.5;
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
        const lift=this.sharedStreetNetwork?-.44:.10;
        const h0=raw(...a)+lift,h1=raw(...b)+lift;
        const s={id:road.id,carriageway,a,b,h0,h1,length,ux:dx/length,uz:dz/length,half,startNormal:n[i-1],endNormal:n[i],
          treads:carriageway?[]:landings(length,h0,h1)};
        this.sections.push(s);
        const reach=half+5;
        for(let x=Math.floor((Math.min(a[0],b[0])-reach)/cellSize);x<=Math.floor((Math.max(a[0],b[0])+reach)/cellSize);x++)
          for(let z=Math.floor((Math.min(a[1],b[1])-reach)/cellSize);z<=Math.floor((Math.max(a[1],b[1])+reach)/cellSize);z++){
            const key=x*128+z,bucket=this.index.get(key);
            if(bucket)bucket.push(s);else this.index.set(key,[s]);
          }
      }
    }
    const plans=survey.entries as Record<string,number[]>;
    for(const building of buildings){
      const plan=plans[building.id];if(!plan)continue;
      const [edge,fraction,depth,ex,ez]=plan,ring=building.rings[0],a=ring[edge],b=ring[(edge+1)%ring.length];
      const dx=b[0]-a[0],dz=b[1]-a[1],edgeLength=Math.hypot(dx,dz);
      const x=a[0]+dx*fraction,z=a[1]+dz*fraction;
      const side=(ex-x)*dz-(ez-z)*dx>=0?1:-1,nx=side*dz/edgeLength,nz=-side*dx/edgeLength;
      const start:Point=[x+nx*depth,z+nz*depth],end:Point=[ex,ez];
      const length=Math.hypot(ex-start[0],ez-start[1]),ux=length>.01?(ex-start[0])/length:nx,uz=length>.01?(ez-start[1])/length:nz;
      const lane=this.project(ex,ez);if(!lane)continue;
      const laneY=pathSurface(lane.section,lane.station)+.014;
      // Natural ground gives the doorstep its uphill/downhill side. A bounded
      // rise keeps every access flight commensurate with its available run.
      const maxChange=Math.min(2.9,length*.49),y=laneY+Math.max(-maxChange,Math.min(maxChange,raw(x,z)-laneY));
      const width=Math.min(3.25,edgeLength*Math.min(fraction,1-fraction)*1.74);
      const door={building:building.id,edge,fraction,x,z,nx,nz,width,depth,y,start,end,length,ux,uz,laneY,
        treads:landings(length,y,laneY)};
      this.doors.set(building.id,door);
      const entry={station:lane.station,side:Math.sign(lane.side)},open=this.openings.get(lane.section);
      if(open)open.push(entry);else this.openings.set(lane.section,[entry]);
      const pad=width*.5+1.5;
      for(let cx=Math.floor((Math.min(x,ex)-pad)/cellSize);cx<=Math.floor((Math.max(x,ex)+pad)/cellSize);cx++)
        for(let cz=Math.floor((Math.min(z,ez)-pad)/cellSize);cz<=Math.floor((Math.max(z,ez)+pad)/cellSize);cz++){
          const key=cx*128+cz,bucket=this.yards.get(key);
          if(bucket)bucket.push(door);else this.yards.set(key,[door]);
        }
    }
  }
  project(x:number,z:number):HillsideProjection|undefined {
    const key=Math.floor(x/cellSize)*128+Math.floor(z/cellSize);
    let best:HillsideProjection|undefined;
    for(const section of this.index.get(key)??[]){
      const dx=x-section.a[0],dz=z-section.a[1];
      const station=Math.max(0,Math.min(section.length,dx*section.ux+dz*section.uz));
      const px=dx-station*section.ux,pz=dz-station*section.uz;
      const distance=Math.hypot(px,pz);
      if(!best||distance<best.distance)best={section,station,distance,side:dx*section.uz-dz*section.ux};
    }
    return best;
  }
  private yardHeight(x:number,z:number,walking:boolean){
    const bucket=this.yards.get(Math.floor(x/cellSize)*128+Math.floor(z/cellSize));
    if(!bucket)return;
    for(const d of bucket){
      const px=x-d.x,pz=z-d.z,along=px*d.nx+pz*d.nz,across=px*d.nz-pz*d.nx;
      if(along>=-.015 && along<=d.depth+.018 && Math.abs(across)<=d.width*.5)return d.y;
      if(d.length<.11)continue;
      const dx=x-d.start[0],dz=z-d.start[1],station=dx*d.ux+dz*d.uz;
      if(station<0||station>d.length||Math.abs(dx*d.uz-dz*d.ux)>.47)continue;
      if(!walking||!d.treads.length)return d.y+(d.laneY-d.y)*station/d.length;
      return d.treads.find(t=>t.to>station)?.y??d.laneY;
    }
  }
  /** Surveyed land can be reshaped for streets. Retain built treads, doorstep
   * heights and the short access flights that meet them. */
  surveyed(x:number,z:number) {
    if(this.yardHeight(x,z,false)!==undefined)return 0;
    const p=this.project(x,z);
    return p?smooth((p.distance-p.section.half-.2)/2.35):1;
  }
  height(x:number,z:number,walking:boolean) {
    const yard=this.yardHeight(x,z,walking);if(yard!==undefined)return yard;
    const natural=this.raw(x,z),p=this.project(x,z);
    if(!p)return natural;
    const {section,station,distance}=p,edge=distance-section.half;
    if(edge>=2.55)return natural;
    const center=pathSurface(section,station,walking && edge<.09);
    const t=smooth((edge-.20)/2.35);
    return center+(natural-center)*t;
  }
  hasEntrance(section:HillsideSection,station:number,side:number){
    if(this.sharedStreetNetwork){
      const [x,z]=pathVertex(section,station,Math.sign(side)*(section.half+.25));
      const neighbours=this.index.get(Math.floor(x/cellSize)*128+Math.floor(z/cellSize))??[];
      if(neighbours.some(s=>{
        if(s.id===section.id)return false;
        const dx=x-s.a[0],dz=z-s.a[1],at=Math.max(0,Math.min(s.length,dx*s.ux+dz*s.uz));
        return Math.hypot(dx-at*s.ux,dz-at*s.uz)<s.half+.65;
      }))return true;
    }
    return this.openings.get(section)?.some(o=>o.side===Math.sign(side) && Math.abs(o.station-station)<.93)??false;
  }
  natural(x:number,z:number){return this.raw(x,z);}
}
