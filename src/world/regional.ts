import {blocksBoulevardBed} from "./boulevard-plan";
import {isSurfaceStreet,type StreetHeights} from "./street-plan";
import {mountainHeight} from "./regional-landscape-height";
import {plazaGround} from "./regional-landmark-ground";
import {beachElevation} from "./beach-ground";
import data from "./data/regional.json";
import {districtNames, getDistrict, insideShape, pedestrianRoads, type DistrictId, type Point, type Pose, type Road} from "./geography";
import {findDriveRoute} from "./regional-route";

type Location = {x:number;z:number};
export type RegionOffset = Location & {y:number};
export interface Segment {a:Point;b:Point;road:Road; along:number;length:number}
const src=data as unknown as {
  boundary:Point[];water:Point[][][];coast:Point[][];green:Point[][][];roads:Road[];
  terrain:{x:number;z:number;stride:number;width:number;height:number;values:number[]};
  buildingCount:number;cellSize:number;buildingCells:string[];
};
const ids=Object.keys(districtNames) as DistrictId[];
const origin=getDistrict("lapa").map.origin;
const east=111320*Math.cos(origin[1]*Math.PI/180),north=110760;
const offsets=new Map<DistrictId,RegionOffset>();
for(const id of ids){
  const zone=getDistrict(id);
  offsets.set(id,{x:(zone.map.origin[0]-origin[0])*east,z:(origin[1]-zone.map.origin[1])*north,
    y:id==="marina"?.05:id==="airport"?2.5:id==="copa"?2.6:zone.datum});
}
const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n));
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};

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
const border=new AreaIndex([[src.boundary]]);

export function segmentProjection(x:number,z:number,s:{a:Point;b:Point}) {
  const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1];
  const t=clamp(((x-s.a[0])*dx+(z-s.a[1])*dz)/(dx*dx+dz*dz||1));
  return {t,d2:(x-s.a[0]-dx*t)**2+(z-s.a[1]-dz*t)**2};
}

export class Region {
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
  private streetHeights=new Map<string,StreetHeights>();
  private solidTiles=new Map<string,Point[][][]>();
  constructor(){
    // Recent high-detail extracts contribute brand-new streets absent from the regional snapshot.
    const ways=new Map(this.roads.map(r=>[r.id.split("/")[1],r]));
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
      if(r.bridge||r.tunnel){
        const a=r.points[0],b=r.points.at(-1)!;
        this.heights.set(r,{start:this.baseHeight(...a),end:this.baseHeight(...b),length:along});
      }
    }
  }
  offset(id:DistrictId) {return offsets.get(id)!;}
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
    return mountainHeight(x,z,base);
  }
  terrainHeight(x:number,z:number){
    let h=this.baseHeight(x,z);
    // Smooth the coarse radar relief into the authored grade at each detailed area's edge.
    for(const id of ids){
      const o=this.offset(id),zone=getDistrict(id),r=zone.map.extent,lx=x-o.x,lz=z-o.z;
      const dist=Math.max(Math.abs(lx),Math.abs(lz))-r;
      if(dist>=100)continue;
      const target=o.y+zone.groundHeight(clamp(lx,-r,r),clamp(lz,-r,r));
      if(dist<=0)return target;
      const mix=smooth(dist/100);h=target*(1-mix)+h*mix;break;
    }
    return beachElevation(x,z,plazaGround(x,z,h));
  }
  roadHeight(s:Segment,t:number,x:number,z:number) {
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
  groundHeight(x:number,z:number){
    const near=this.nearbyRoad(x,z,true);
    if(near.s && this.heights.has(near.s.road) && near.distance<near.s.road.width*.5+2)
      return this.roadHeight(near.s,near.t,x,z);
    return this.streetHeight(x,z) ?? this.terrainHeight(x,z);
  }
  roadName(x:number,z:number){
    const near=this.nearbyRoad(x,z);
    return near.s && near.distance<18 && near.s.road.name ? near.s.road.name : districtNames[this.nearestDistrict(x,z)];
  }
  setSolids(cell:string,rings:Point[][][]|null) {
    if(rings)this.solidTiles.set(cell,rings);else this.solidTiles.delete(cell);
  }
  canMove(x:number,z:number,radius=.34,driving=false) {
    if(!Number.isFinite(x+z+radius)||!this.inside(x,z)||blocksBoulevardBed(x,z,radius))return false;
    const id=this.districtAt(x,z);
    if(driving){
      const tile=this.streetHeights.get(Math.floor(x/this.cellSize)+"_"+Math.floor(z/this.cellSize));
      if(tile){
        const near=this.nearbyRoad(x,z,true);
        if(!near.s || isSurfaceStreet(near.s.road)){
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
    const near=this.nearbyRoad(x,z,driving),lane=!!near.s && near.distance<near.s.road.width/2+1.1;
    if(this.isOcean(x,z)&&!(lane&&near.s?.road.bridge))return false;
    if(driving)return lane;
    // The road graph has priority where overhanging roofs extend across a public way.
    if(lane)return true;
    const cx=Math.floor(x/this.cellSize),cz=Math.floor(z/this.cellSize);
    for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
      for(const rings of this.solidTiles.get(i+"_"+j)??[]){if(insideShape(x,z,rings))return false;}
    }
    return true;
  }
  route(from:Location,to:Location):Point[] {return findDriveRoute(this,from,to);}
}
export const region=new Region();
