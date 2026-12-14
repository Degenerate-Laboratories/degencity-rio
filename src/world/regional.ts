import {corujaSite,eastStair,eastWicket,kennelLanding,siteDistance,parcelHeight} from "./coruja-site";
import {dopaSite,dopaRoof,inDopaBlock} from "./dopa-site";
import {HillsideGrade,pathSurface} from "./hillside-grade";
import {inBabilonia,babiloniaRoadWidths} from "./babilonia";
import {babiloniaGround} from "./babilonia-relief";
import {blocksBoulevardBed} from "./boulevard-plan";
import {isSurfaceStreet,roadLevel,type StreetHeights} from "./street-plan";
import {RoadGrade,BORE,BORE_SHOULDER,DECK_LAP} from "./road-grade";
import {mountainHeight} from "./regional-landscape-height";
import {plazaGround} from "./regional-landmark-ground";
import {beachElevation,promenadeLevel,seaFloor} from "./beach-ground";
import {regionalData as data} from "./map-data";
import bairros from "./data/bairros.json";
import sandy from "./data/shore-sand.json";
import waterfront from "./data/waterfront.json";
import {collapsedFootprints,districtNames, gangCompound, getDistrict, insideShape, pedestrianRoads, tabajarasYard, type DistrictId, type Point, type Pose, type Road} from "./geography";
import {findDriveRoute,findGuideRoute} from "./regional-route";

type Location = {x:number;z:number};
export type RegionOffset = Location & {y:number};
export interface Segment {a:Point;b:Point;road:Road; along:number;length:number}
const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n));
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
// The Copacabana and Leme promenade and its cycle path are drawn as ribbons over the terrain (prom-mesh.ts).
// Each stretch is filed under the 16 m squares it reaches, so `groundHeight` can tell whether a point is on one and
// people, cars and fallen bodies stand on the paving, not under it.
const promenadeCell=16, promenadeIndex=new Map<number,number[][]>();
for(const [paths,half] of [[waterfront.walks,4.16],[waterfront.cycleways,1.4]] as const)for(const {points} of paths)for(let i=1;i<points.length;i++){
  const [ax,az]=points[i-1],[bx,bz]=points[i],f=(v:number)=>Math.floor(v/promenadeCell);
  for(let cx=f(Math.min(ax,bx)-half);cx<=f(Math.max(ax,bx)+half);cx++)for(let cz=f(Math.min(az,bz)-half);cz<=f(Math.max(az,bz)+half);cz++){
    const k=cx*100003+cz;
    if(!promenadeIndex.has(k))promenadeIndex.set(k,[]);
    promenadeIndex.get(k)!.push([ax,az,bx,bz,half]);
  }
}
function onPromenade(x:number,z:number){
  for(const [ax,az,bx,bz,half] of promenadeIndex.get(Math.floor(x/promenadeCell)*100003+Math.floor(z/promenadeCell))??[]){
    const dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1));
    if(Math.hypot(x-ax-dx*t,z-az-dz*t)<=half)return true;
  }
  return false;
}
const src=data as unknown as {
  boundary:Point[];water:Point[][][];coast:Point[][];green:Point[][][];roads:Road[];
  terrain:{x:number;z:number;stride:number;width:number;height:number;values:number[]};
  buildingCount:number;cellSize:number;buildingCells:string[];
};
// The radar survey measured rooftops and tree crowns, not streets. Two corrections give the built-up plains a floor:
// - Ground that stands a little above the lowest land within 320 m is taken for buildings and pressed toward
//   that level. Ground that stands far above it is a hill and keeps its height.
// - A hillside is spread about a hundred metres across the level ground at its foot. Where a sloping sample
//   borders level ground, it takes that level, so streets at the foot of a hill stay flat.
{
  const g=src.terrain,w=g.width,rows=g.height,land=(h:number)=>Math.max(h,1.5);
  const window=(v:number[],reach:number,fold:(a:number,b:number)=>number,start:number)=>v.map((_,k)=>{
    const i=k%w,j=(k-i)/w;let out=start;
    for(let b=Math.max(0,j-reach);b<=Math.min(rows-1,j+reach);b++)for(let a=Math.max(0,i-reach);a<=Math.min(w-1,i+reach);a++)out=fold(out,v[b*w+a]);
    return out;
  });
  const lowest=window(g.values.map(land),5,Math.min,Infinity);
  const floor=window(lowest,2,(a,b)=>a+b,0).map((sum,k)=>{
    const i=k%w,j=(k-i)/w;
    return sum/((Math.min(w-1,i+2)-Math.max(0,i-2)+1)*(Math.min(rows-1,j+2)-Math.max(0,j-2)+1));
  });
  const bare=g.values.map((h,k)=>{
    const above=h-floor[k];if(above<=0)return h;
    return floor[k]+above*(.2+.8*smooth((above-12)/28));
  });
  const lo=window(bare.map(land),1,Math.min,Infinity),hi=window(bare.map(land),1,Math.max,-Infinity);
  g.values=bare.map((h,k)=>{
    if(hi[k]-lo[k]<=10||h<=1.5)return h;
    const i=k%w,j=(k-i)/w;let foot=h;
    for(let b=Math.max(0,j-1);b<=Math.min(rows-1,j+1);b++)for(let a=Math.max(0,i-1);a<=Math.min(w-1,i+1);a++){
      const n=b*w+a;if(hi[n]-lo[n]<=10)foot=Math.min(foot,land(bare[n]));
    }
    return foot;
  });
}
const ids=Object.keys(districtNames) as DistrictId[],FADE=10;
const origin=getDistrict("lapa").map.origin;
const east=111320*Math.cos(origin[1]*Math.PI/180),north=110760;
export const projectRegion=([lon,lat]:Point)=>({x:(lon-origin[0])*east,z:(origin[1]-lat)*north});
const offsets=new Map<DistrictId,RegionOffset>();
for(const id of ids){
  const zone=getDistrict(id);
  offsets.set(id,{...projectRegion(zone.map.origin),
    y:id==="marina"?.05:id==="airport"?2.5:id==="copa"?2.6:zone.datum});
}

// Partition rings by latitude strip. Even-odd winding preserves islands and lake holes.
class AreaIndex {
  private rows=new Map<number,[Point,Point][]>();
  constructor(shapes:Point[][][]) {
    for(const rings of shapes)for(const ring of rings)for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length];if(a[1]===b[1])continue;
      for(let iz=Math.floor(Math.min(a[1],b[1])/32);iz<=Math.floor(Math.max(a[1],b[1])/32);iz++){
        let row=this.rows.get(iz);if(!row)this.rows.set(iz,row=[]);row.push([a,b]);
      }
    }
  }
  contains(x:number,z:number) {
    let inside=false;
    for(const [a,b] of this.rows.get(Math.floor(z/32))??[]){
      if((a[1]>z)!==(b[1]>z) && x < a[0]+(z-a[1])*(b[0]-a[0])/(b[1]-a[1]))inside=!inside;
    }
    return inside;
  }
}
const wet=new AreaIndex(src.water);
const neighbourhoods=bairros.map(({name,polygons})=>({name,area:new AreaIndex(polygons as Point[][][])}));
// Distance to the mapped waterline, out to 40 m. The bank, the beaches and the first metres of sea bed are shaped from it.
const SHORE=40,shoreCells=new Map<number,number[][]>();
for(const line of src.coast)for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],s=[a[0],a[1],b[0]-a[0],b[1]-a[1]];
  for(let x=Math.floor((Math.min(a[0],b[0])-SHORE)/64);x<=Math.floor((Math.max(a[0],b[0])+SHORE)/64);x++)
    for(let z=Math.floor((Math.min(a[1],b[1])-SHORE)/64);z<=Math.floor((Math.max(a[1],b[1])+SHORE)/64);z++){
      const k=(x+4096)*8192+z+4096,list=shoreCells.get(k);if(list)list.push(s);else shoreCells.set(k,[s]);
    }
}
export function shoreDistance(x:number,z:number){
  let d2=SHORE*SHORE;
  for(const [ax,az,dx,dz] of shoreCells.get((Math.floor(x/64)+4096)*8192+Math.floor(z/64)+4096)??[]){
    const t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1));
    d2=Math.min(d2,(x-ax-dx*t)**2+(z-az-dz*t)**2);
  }
  return Math.sqrt(d2);
}
// Where the ground photo shows a beach behind the waterline, the shore is sand on a gentle slope instead of a stone bank.
const sandCells=new Map<number,number[][]>();
for(const p of sandy as number[][]){
  const k=(Math.floor(p[0]/80)+4096)*8192+Math.floor(p[1]/80)+4096,list=sandCells.get(k);if(list)list.push(p);else sandCells.set(k,[p]);
}
/** How sandy the shore is here: 1 on a beach, 0 on a stone bank, easing between them along the waterline. */
export function shoreSand(x:number,z:number){
  let d2=Infinity;
  for(let i=Math.floor(x/80)-1;i<=Math.floor(x/80)+1;i++)for(let j=Math.floor(z/80)-1;j<=Math.floor(z/80)+1;j++)
    for(const p of sandCells.get((i+4096)*8192+j+4096)??[])d2=Math.min(d2,(x-p[0])**2+(z-p[1])**2);
  return 1-smooth((Math.sqrt(d2)-45)/35);
}
/** Dry land never lies lower than this. It climbs from the waterline to the top of the bank in under 3 m. */
export const BANK=1.7;
const border=new AreaIndex([[src.boundary]]);

export function segmentProjection(x:number,z:number,s:{a:Point;b:Point}) {
  const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1];
  const t=clamp(((x-s.a[0])*dx+(z-s.a[1])*dz)/(dx*dx+dz*dz||1));
  return {t,d2:(x-s.a[0]-dx*t)**2+(z-s.a[1]-dz*t)**2};
}

export class Region {
  readonly corujaGrade:number;
  readonly babiloniaLanes:HillsideGrade;
  readonly babiloniaWays=new Set<string>();
  readonly boundary=src.boundary;readonly water=src.water;readonly coast=src.coast;readonly green=src.green;
  readonly roads=src.roads; readonly detailIds=ids;
  readonly cellSize=src.cellSize;readonly buildingCells=new Set(src.buildingCells);
  readonly buildingCount=src.buildingCount;
  readonly base=src.terrain;
  readonly bounds = {
    minX:Math.min(...src.boundary.map(p=>p[0])), maxX:Math.max(...src.boundary.map(p=>p[0])),
    minZ:Math.min(...src.boundary.map(p=>p[1])), maxZ:Math.max(...src.boundary.map(p=>p[1])),
  };
  private lookup=new Map<string,Segment[]>();
  private heights=new Map<Road,{start:number;end:number;length:number}>();
  private cutJoins=new Map<Road,{start:number;end:number;length:number}>();
  private streetHeights=new Map<string,StreetHeights>();
  private solidTiles=new Map<string,Point[][][]>();
  /** Level, drivable forecourts beside the road, such as the race start venues; a `level` pad only levels the ground,
   * as under an indoor venue, and clears and opens nothing. */
  readonly pads:{x:number;z:number;r:number;y:number;level?:boolean}[]=[{...tabajarasYard},
    // The Tabajaras compound (geography.ts gangCompound): the quadra cut level to its gate, and the Casa's lot.
    {x:gangCompound.quadra.x,z:gangCompound.quadra.z,r:16,y:gangCompound.quadra.y},
    {x:gangCompound.casa.x,z:gangCompound.casa.z,r:8,y:gangCompound.casa.y}];
  /** Smoothed heights of the drivable network, and the cut and fill that brings the ground to them. */
  readonly grade:RoadGrade;
  constructor(){
    // Recent high-detail extracts contribute brand-new streets absent from the regional snapshot.
    const ways=new Map(this.roads.map(r=>[r.id.split("/")[1],r]));
    // At the Velho fork the surveyed centrelines are 4.5 m apart for a
    // 7.2 m road beside a 4.1 m ramp. Ease the lower lane west until the
    // climbing ramp has enough clearance to cross above it. Both portals
    // and every connection to a street remain in their original positions.
    const fork=ways.get("14520437");
    const bend=fork?.points.findIndex(([x,z])=>x===-1283.9&&z===5312.7)??-1;
    if(fork&&bend>=0)fork.points.splice(bend,1,[-1286.8,5312.7],[-1281.9,5302.2],[-1278.4,5295.2]);
    for(const id of ids){
      const off=this.offset(id);
      for(const r of getDistrict(id).roads) {
        const key=r.id.split("/")[1],orig=ways.get(key);
        if(orig){for(const k of ["oneway","lanes","layer","bridge","tunnel"] as const)if(orig[k]!==undefined)Object.assign(r,{[k]:orig[k]});continue;}
        this.roads.push({...r,id:r.id+"@"+id,points:r.points.map(p=>[p[0]+off.x,p[1]+off.z])});
      }
    }
    for (const r of this.roads) {
      let along=0;
      for(let i=1;i<r.points.length;i++){
        const a=r.points[i-1],b=r.points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!length)continue;
        const seg={a,b,road:r,along,length}, pad=r.width*.5+8;
        const x1=Math.floor((Math.min(a[0],b[0])-pad)/48),x2=Math.floor((Math.max(a[0],b[0])+pad)/48);
        const z1=Math.floor((Math.min(a[1],b[1])-pad)/48),z2=Math.floor((Math.max(a[1],b[1])+pad)/48);
        for(let x=x1;x<=x2;x++)for(let z=z1;z<=z2;z++){
          const key=x+","+z;let cell=this.lookup.get(key);if(!cell)this.lookup.set(key,cell=[]);cell.push(seg);
        }
        along+=length;
      }
      // Footbridges and subways keep a straight grade between their ends. Drivable roads take theirs from the network.
      if((r.bridge||r.tunnel) && pedestrianRoads.has(r.kind)){
        const a=r.points[0],b=r.points.at(-1)!;
        this.heights.set(r,{start:this.baseHeight(...a),end:this.baseHeight(...b),length:along});
      }else if(r.tunnel&&r.kind!=="service")this.cutJoins.set(r,{start:0,end:0,length:along});
    }
    this.grade=new RoadGrade(this.roads.filter(r=>!pedestrianRoads.has(r.kind)),(x,z)=>this.terrainHeight(x,z,false),(x,z)=>this.authored(x,z));
    const lanes=this.roads.filter(r=>babiloniaRoadWidths[r.id] || pedestrianRoads.has(r.kind)&&!r.bridge&&!r.tunnel&&r.points.every(p=>inBabilonia(...p)));
    this.babiloniaLanes=new HillsideGrade(lanes,[],(x,z)=>this.laneJunction(x,z,this.terrainHeight(x,z,false),.44),babiloniaRoadWidths);
    for(const r of lanes)this.babiloniaWays.add(r.id);
    const gate=this.babiloniaLanes.project(corujaSite.x-30,corujaSite.z+32);
    this.corujaGrade=gate?pathSurface(gate.section,gate.station):this.baseHeight(corujaSite.x-30,corujaSite.z+32);
    // A district draws its own ground, so the cut and fill of its surveyed ground is handed to it. Only the first
    // region does: a second copy of this module, as a dev page can load, must not regrade the districts under the game.
    for(const id of ids){
      const o=this.offset(id),zone=getDistrict(id);
      zone.cut??=(x,z,h)=>{const free=zone.surveyed(x,z);return free?h+(this.grade.apply(x+o.x,z+o.z,h+o.y)-o.y-h)*free:h;};
    }
    // At the outer end of an open approach, a neighbouring cut can lower
    // the street below the solved tunnel grade. Meet it on the first panel
    // so the leading edge of the strip cannot catch a car's bumper.
    for(const [road,join] of this.cutJoins){
      const pieces=this.grade.of(road),a=pieces[0],b=pieces.at(-1)!;
      if(a.gate&&!a.kind)join.start=this.terrainHeight(...road.points[0])-a.ha;
      if(b.gate&&!b.kind)join.end=this.terrainHeight(...road.points.at(-1)!)-b.hb;
    }
  }
  offset(id:DistrictId) {return offsets.get(id)!;}
  /** Is this ground a district authored, or within 10 m of it? Roads keep to such ground as it is. The rest of a
   * district is the survey's ground and is graded like any other. */
  private authored(x:number,z:number){
    return ids.some(id=>{
      const o=this.offset(id),zone=getDistrict(id),r=zone.map.extent,lx=x-o.x,lz=z-o.z;
      return Math.max(Math.abs(lx),Math.abs(lz))-r<FADE && zone.surveyed(clamp(lx,-r,r),clamp(lz,-r,r))<1;
    });
  }
  private pose(id:DistrictId,p:Pose):Pose {const o=this.offset(id);return {...p,x:p.x+o.x,z:p.z+o.z};}
  spawn(id:DistrictId) {return this.pose(id,getDistrict(id).spawn);}
  car(id:DistrictId) {return this.pose(id,getDistrict(id).car);}
  districtAt(x:number,z:number):DistrictId|null {
    for(const id of ids){const o=this.offset(id),r=getDistrict(id).map.extent;if(Math.abs(x-o.x)<=r && Math.abs(z-o.z)<=r)return id;}
    return null;
  }
  nearestDistrict(x:number,z:number):DistrictId {
    let closest:DistrictId="lapa", min=Infinity;
    for(const id of ids){const o=this.offset(id),d=(x-o.x)**2+(z-o.z)**2;if(d<min){min=d;closest=id;}}
    return closest;
  }
  inside(x:number,z:number){return border.contains(x,z);}
  isOcean(x:number,z:number){
    const m=this.offset("marina"),district=getDistrict("marina"),lx=x-m.x,lz=z-m.z;
    if(Math.max(Math.abs(lx),Math.abs(lz))<district.map.extent)return district.isWater(lx,lz);
    return wet.contains(x,z);
  }
  segmentsAt(x:number,z:number){return this.lookup.get(Math.floor(x/48)+","+Math.floor(z/48))??[];}
  nearbyRoad(x:number,z:number,driving=false) {
    let best:Segment|undefined,t=0,d2=Infinity;
    for(const s of this.segmentsAt(x,z)){
      if(driving && pedestrianRoads.has(s.road.kind))continue;
      const p=segmentProjection(x,z,s);
      if(p.d2<d2){best=s;d2=p.d2;t=p.t;}
    }
    return {s:best,t,distance:Math.sqrt(d2)};
  }
  baseHeight(x:number,z:number){
    const g=this.base;
    const fx=clamp((x-g.x)/g.stride,0,g.width-1.000001),fz=clamp((z-g.z)/g.stride,0,g.height-1.000001);
    const i=Math.floor(fx),j=Math.floor(fz),t=fx-i,u=fz-j,p=j*g.width+i;
    const base=(g.values[p]*(1-t)+g.values[p+1]*t)*(1-u)+(g.values[p+g.width]*(1-t)+g.values[p+g.width+1]*t)*u;
    return babiloniaGround(x,z,mountainHeight(x,z,base));
  }
  // The small lanes meet the solved grade of the through street. Use its
  // cross-section for both the asphalt ribbon and the underlying cut.
  private laneJunction(x:number,z:number,h:number,lift=0){
    if(!inBabilonia(x,z))return h;
    const road=this.nearbyRoad(x,z,true),s=road.s;
    if(!s||!this.usesStreetTile(s,road.t))return h;
    const y=this.grade.height(s.road,s.along+road.t*s.length)+lift;
    const blend=1-smooth((road.distance-s.road.width/2-1)/2);
    return h+(y-h)*blend;
  }
  /** Ground height. Pass graded=false for the land as surveyed, before any road was cut into it. */
  terrainHeight(x:number,z:number,graded=true){
    let h=this.baseHeight(x,z),free=1;
    // Smooth the coarse radar relief into the authored grade at each detailed area's edge.
    for(const id of ids){
      const o=this.offset(id),zone=getDistrict(id),r=zone.map.extent,lx=x-o.x,lz=z-o.z;
      const dist=Math.max(Math.abs(lx),Math.abs(lz))-r;
      if(dist>=100)continue;
      if(dist<=0)return o.y+zone.groundHeight(lx,lz,graded);
      const ex=clamp(lx,-r,r),ez=clamp(lz,-r,r),mix=smooth(dist/100),own=zone.surveyed(ex,ez);
      h=(o.y+zone.groundHeight(ex,ez,false))*(1-mix)+h*mix;free=own+(1-own)*smooth(dist/FADE);break;
    }
    // Road grading runs on through a district's edge where its ground is the survey's, so a road has one grade
    // on both sides of it. It fades out before ground a district authored, whose streets keep that ground; roads
    // hold to the surveyed ground across that margin, so the two agree where the fade ends.
    if(graded && this.grade){
      const cut=this.grade.apply(x,z,h);h+=(cut-h)*free;
      // Where a bore runs under thin ground near its mouth, the ground closes over it as a hood.
      // A road that runs on beside or over the bore keeps its own ground.
      // Over the lining itself the ground always closes; a street crossing there rides over the vault.
      const hood=this.grade.hood(x,z);if(hood)h+=(Math.max(h,hood.floor+BORE+1)-h)*Math.max(hood.tight,hood.cover*(1-this.grade.through));
      for(const p of this.pads){const d=Math.hypot(x-p.x,z-p.z);if(d<p.r+12)h+=(p.y-h)*(1-smooth((d-p.r)/12));}
    }
    if(graded && inBabilonia(x,z)){
      const lane=this.babiloniaLanes?.project(x,z);
      if(lane){
        const edge=lane.distance-lane.section.half;
        const weight=1-smooth((edge-.6)/2.5);
        h+=(pathSurface(lane.section,lane.station,false)-h)*weight;
      }
    }
    if(graded && this.corujaGrade!==undefined){
      const edge=siteDistance(x,z),blend=1-smooth((edge-1.2)/5.8);
      if(blend>0){
        const terrace=this.corujaGrade+parcelHeight(x-corujaSite.x,z-corujaSite.z);
        h+=(terrace-h)*blend;
      }
    }
    // The bank drops below the east steps and landing, then blends back into
    // the south approach. Keep it clear of the paving even at terrain grid vertices.
    if(graded && this.corujaGrade!==undefined){
      const lx=x-corujaSite.x,lz=z-corujaSite.z;
      if(lx>=eastWicket.x-.5 && lx<eastStair.x+4 && lz>eastStair.headZ && lz<eastStair.apronZ){
        const lane=this.babiloniaLanes.project(corujaSite.x+eastStair.x,corujaSite.z+eastStair.streetZ)!;
        const {x:stairX,width,headZ,landingNorthZ,landingSouthZ,apronZ}=eastStair;
        const t=clamp((landingNorthZ-lz)/(landingNorthZ-headZ));
        const low=this.corujaGrade+kennelLanding,cut=low+(pathSurface(lane.section,lane.station)-low)*t;
        const west=stairX-width/2+(eastWicket.x-(stairX-width/2))*smooth((lz-2)/2);
        const gap=Math.max(west-lx,lx-(stairX+width/2),0);
        const south=1-smooth((lz-landingSouthZ)/(apronZ-landingSouthZ));
        h+=(Math.min(h,cut-.55)-h)*(1-smooth(gap/1.8))*south;
      }
    }
    if(graded&&this.grade)h=this.laneJunction(x,z,h);
    const shore=shoreDistance(x,z),sand=shore<SHORE?shoreSand(x,z):0,beach=.12+.055*shore;
    if(this.isOcean(x,z)){
      // A road ending at the water can have a last triangle with one vertex
      // beyond the bank. Keep that corner on the road, clear of the sea bed.
      if(graded&&this.grade){
        const {s,t,distance}=this.nearbyRoad(x,z,true);
        if(s&&distance<=s.road.width/2+.1&&this.usesStreetTile(s,t))
          return this.grade.height(s.road,s.along+t*s.length);
      }
      const floor=seaFloor(x,z);if(floor!==undefined)return floor;
      // A road mapped across water without a bridge is a causeway and keeps its ground.
      if(graded && h>.5 && this.grade?.apply(x,z,-9)>.5)return Math.max(h,BANK);
      return Math.min(h,Math.max(-6,(-.35-.45*shore)*(1-sand)+(-.08-.065*shore)*sand));
    }
    h=Math.max(h,Math.min(BANK,(.25+.6*shore)*(1-sand)+beach*sand));
    // A beach lowers the ground behind the waterline to its own slope, except under a road.
    if(sand>0 && beach<h)h+=(beach-h)*sand*(1-smooth((shore-22)/14))*(graded&&this.grade?1-this.grade.amount:1);
    return beachElevation(x,z,plazaGround(x,z,h));
  }
  /** Sand cover for the ground material: beaches, and the sea bed off them. */
  sandAt(x:number,z:number){
    const shore=shoreDistance(x,z);
    return shore<SHORE?shoreSand(x,z)*(this.isOcean(x,z)?1:1-smooth((shore-26)/12)):0;
  }
  /** The same approach slope for the drawn strip, tyres and feet. */
  stripGrade(road:Road,along:number){
    const y=this.grade.height(road,along),join=road.tunnel&&this.cutJoins.get(road);
    if(!join)return y;
    const pieces=this.grade.of(road);
    return y+join.start*clamp(1-along/Math.min(6,pieces[0].len))
      +join.end*clamp(1-(join.length-along)/Math.min(6,pieces.at(-1)!.len));
  }
  roadHeight(s:Segment,t:number,x:number,z:number) {
    if(this.grade.has(s.road)){
      // A bore or a deck holds its own grade. A road on graded ground lies on that ground, like the street deck.
      const along=s.along+t*s.length;
      return s.road.tunnel||this.grade.piece(s.road,along).kind?this.stripGrade(s.road,along):this.terrainHeight(x,z);
    }
    const level=this.heights.get(s.road);
    if(!level)return this.terrainHeight(x,z);
    const path=(s.along+t*s.length)/Math.max(1,level.length);
    const y=level.start+(level.end-level.start)*path;
    const fade=smooth(Math.min(path,1-path)*level.length/22);
    return y*fade+this.terrainHeight(x,z)*(1-fade);
  }
  setStreetHeights(key:string,heights:StreetHeights|null) {
    if(heights)this.streetHeights.set(key,heights);else this.streetHeights.delete(key);
  }
  streetHeight(x:number,z:number,layer?:"road"|"walk") {
    const key=Math.floor(x/this.cellSize)+"_"+Math.floor(z/this.cellSize);
    return this.streetHeights.get(key)?.at(x,z,layer);
  }
  /** Even an ordinary mapped street can cross a cutting on a separate
   * structure. Only its at-grade stretches need the asphalt tile under them. */
  usesStreetTile(s:Segment,t:number) {
    return isSurfaceStreet(s.road)&&!this.grade.piece(s.road,s.along+t*s.length).kind;
  }
  /** Height of the surface a car or a person stands on. Keep the current
   * floor through a split before considering another road above it. */
  groundHeight(x:number,z:number,from?:number){
    const lane=inBabilonia(x,z)?this.babiloniaLanes.project(x,z):undefined;
    if(siteDistance(x,z)>1&&lane&&lane.distance<=lane.section.half)return this.streetHeight(x,z)??pathSurface(lane.section,lane.station);
    let near=Infinity,pick:number|undefined,strip=false,under=-Infinity,lowest=Infinity;
    for(const s of this.segmentsAt(x,z)){
      if(!this.grade.has(s.road))continue;
      const p=segmentProjection(x,z,s),d=Math.sqrt(p.d2),along=s.along+p.t*s.length,piece=this.grade.piece(s.road,along);
      // Inside a bore the whole lining counts, so a camera behind the car on a bend is still in the tunnel.
      if(d>=s.road.width*.5+Math.max(2,piece.kind===1?Math.max(piece.wideA,piece.wideB)+BORE_SHOULDER+.5:0))continue;
      // A deck ends at its abutment. A round end cap would lift a walker onto
      // the next ramp's grade several metres before the two strips meet.
      if((piece.kind||s.road.tunnel)&&(p.t===0||p.t===1)){
        const [ax,az]=p.t===0?s.a:s.b;
        if(Math.abs((x-ax)*piece.ux+(z-az)*piece.uz)>DECK_LAP)continue;
      }
      // A street deck lies on the ground, and so does any other road on graded ground. A bore or a raised deck is
      // its own level, including a street carried under a higher road near a tunnel mouth.
      if(!piece.kind&&(!s.road.tunnel||s.road.kind==="service")){if(!isSurfaceStreet(s.road))strip=true;if(d<near){near=d;pick=undefined;}continue;}
      const y=this.stripGrade(s.road,along)+roadLevel;
      if(from!==undefined){if(y<=from+1&&y>under)under=y;if(y<lowest)lowest=y;}
      if(d<near){near=d;pick=y;}
    }
    const ground=()=>{
      const base=this.streetHeight(x,z) ?? this.terrainHeight(x,z)+(strip?roadLevel:0);
      return onPromenade(x,z)?Math.max(base,this.terrainHeight(x,z)+promenadeLevel):base;
    };
    if(from===undefined)return pick??ground();
    if(pick!==undefined&&Math.abs(pick-from)<.35)return pick;
    const base=ground();
    if(pick===undefined&&Math.abs(base-from)<.35)return base;
    if(base<=from+1&&base>under)under=base;
    // For longer look-ahead queries up a ramp its centreline can have
    // gained more than a step while the lower lane dips away.
    if(pick!==undefined&&pick>from+1&&pick<from+1.8&&under<from-.55)return pick;
    return under>-Infinity?under:Math.min(base,lowest);
  }
  bairro(x:number,z:number){return neighbourhoods.find(b=>b.area.contains(x,z))?.name;}
  roadName(x:number,z:number,fallback=this.bairro(x,z)??districtNames[this.nearestDistrict(x,z)],driving=false){
    const near=this.nearbyRoad(x,z,driving);
    return near.s && near.distance<18 && near.s.road.name ? near.s.road.name.replace(/ \(NR\)$| NR$/,"") : fallback;
  }
  private roofs=new WeakMap<Point[][],number>();
  setRoof(lot:Point[][],y:number){this.roofs.set(lot,y);}
  flightFloor(x:number,z:number){
    if(inDopaBlock(x,z))return this.terrainHeight(dopaSite.x,dopaSite.z)+dopaRoof;
    const id=this.districtAt(x,z);
    if(id){const o=this.offset(id),h=getDistrict(id).roofAt(x-o.x,z-o.z);if(h!==undefined)return o.y+h;}
    const lot=this.buildingAt(x,z);
    return lot?this.roofs.get(lot)??-Infinity:-Infinity;
  }
  buildingAt(x:number,z:number){
    const cx=Math.floor(x/this.cellSize),cz=Math.floor(z/this.cellSize);
    for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
      for(const lot of this.solidTiles.get(i+"_"+j)??[])if(!collapsedFootprints.has(lot)&&insideShape(x,z,lot))return lot;
    }
  }
  setSolids(cell:string,rings:Point[][][]|null) {
    if(rings)this.solidTiles.set(cell,rings);else this.solidTiles.delete(cell);
  }
  /** `beds` false lets a car's solid test ignore planted islands, which a car hops onto. */
  canMove(x:number,z:number,radius=.34,driving=false,beds=true) {
    if(inDopaBlock(x,z,radius,true))return false;
    if(!Number.isFinite(x+z+radius)||!this.inside(x,z)||(beds&&blocksBoulevardBed(x,z,radius)))return false;
    const access=inBabilonia(x,z)?this.babiloniaLanes.project(x,z):undefined;
    if(access&&access.section.carriageway&&access.distance+radius<access.section.half)return true;
    if(this.pads.some(p=>!p.level&&Math.hypot(x-p.x,z-p.z)<p.r-radius))return true;
    const id=this.districtAt(x,z);
    if(driving){
      const tile=this.streetHeights.get(Math.floor(x/this.cellSize)+"_"+Math.floor(z/this.cellSize));
      if(tile){
        const near=this.nearbyRoad(x,z,true);
        if(!near.s || this.usesStreetTile(near.s,near.t)){
          if(id){
            const o=this.offset(id),d=getDistrict(id),lx=x-o.x,lz=z-o.z;
            if(d.isReserved(lx,lz)||!d.canMove(lx,lz,radius,false,true))return false;
          } else if(this.isOcean(x,z))return false;
          if(tile.at(x,z,"road")!==undefined)return true;
          if(!near.s || near.distance>near.s.road.width*.5+.32 || near.distance<.001)return false;
          // A tyre may approach a curb. The central contact still needs asphalt immediately under it.
          const ax=near.s.a[0]+(near.s.b[0]-near.s.a[0])*near.t;
          const az=near.s.a[1]+(near.s.b[1]-near.s.a[1])*near.t;
          const t=Math.min(.32/near.distance,1);
          const px=x+(ax-x)*t,pz=z+(az-z)*t;
          const adjacent=this.streetHeights.get(Math.floor(px/this.cellSize)+"_"+Math.floor(pz/this.cellSize));
          return adjacent?.at(px,pz,"road")!==undefined;
        }
      }
    }
    if(id){const o=this.offset(id);return getDistrict(id).canMove(x-o.x,z-o.z,radius,driving,true);}
    const near=this.nearbyRoad(x,z,driving),lane=!!near.s && (near.distance<near.s.road.width/2+1.1||
      !!near.s.road.tunnel&&this.grade.bore(x,z,-radius)!==undefined);
    // The Atlantic off the beach is open to a person on foot, who wades and then swims.
    if(this.isOcean(x,z)&&!(lane&&near.s?.road.bridge))return !driving && seaFloor(x,z)!==undefined;
    if(driving)return lane;
    // The road graph has priority where overhanging roofs extend across a public way.
    if(lane)return true;
    const cx=Math.floor(x/this.cellSize),cz=Math.floor(z/this.cellSize);
    for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
      for(const rings of this.solidTiles.get(i+"_"+j)??[]){if(!collapsedFootprints.has(rings)&&insideShape(x,z,rings))return false;}
    }
    return true;
  }
  route(from:Location,to:Location):Point[] {return findDriveRoute(this,from,to);}
  /** The way to guide a player there: see findGuideRoute. */
  guide(from:Location,to:Location,options?:{heading?:number;foot?:boolean}):Point[] {return findGuideRoute(this,from,to,options);}
}
export const region=new Region();
