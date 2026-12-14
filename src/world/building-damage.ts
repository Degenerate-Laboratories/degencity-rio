import * as T from "three/webgpu";
import {collapsedFootprints,type Point} from "./geography";

// A building is a handful of ranges in the existing material batches. Never
// split the city into thousands of draw calls or add per-building physics.
type Range={slot:number;start:number;end:number};
type Batch=(T.Mesh|null|undefined)[];
type Owner={key:string;meshes:Batch;offset:T.Vector3;lots:Lot[];bounds:T.Box3;onRetire?:(index:number)=>void};
export type Lot={owner:Owner;index:number;rings:Point[][];ranges:Range[];bounds:T.Box3};
const live=new Set<Owner>();
const retired=new Set<string>();
const skyline=new Map<string,{mesh:T.Mesh;ranges:Map<number,[number,number]>}>();

const keyOf=(lot:Lot)=>lot.owner.key+":"+lot.index;

function erase(mesh:T.Mesh,start:number,end:number){
  const position=mesh.geometry.getAttribute("position") as T.BufferAttribute;
  position.array.fill(0,start,end);
  position.addUpdateRange(start,end-start);
  position.needsUpdate=true;
}

export function skylineLots(key:string,mesh:T.Mesh,ranges:Map<number,[number,number]>){
  skyline.set(key,{mesh,ranges});
  mesh.geometry.addEventListener("dispose",()=>skyline.delete(key));
  if(retired.size)for(const [index,[start,end]] of ranges)if(retired.has(key+":"+index))erase(mesh,start,end);
}

/** Called only after a hit, before the near geometry is cleared. */
export function forLotFaces(lot:Lot,visit:(mesh:T.Mesh,start:number,end:number)=>void){
  for(const {slot,start,end} of lot.ranges)visit(lot.owner.meshes[slot]!,start/3,end/3);
}
export function retireLot(lot:Lot){
  retired.add(keyOf(lot));
  collapsedFootprints.add(lot.rings);
  for(const {slot,start,end} of lot.ranges)erase(lot.owner.meshes[slot]!,start,end);
  const far=skyline.get(lot.owner.key),range=far?.ranges.get(lot.index);
  if(far&&range)erase(far.mesh,...range);
  lot.owner.onRetire?.(lot.index);
  lot.owner.lots.splice(lot.owner.lots.indexOf(lot),1);
}

// Shared across the local-coordinate districts and world-coordinate block
// cells. The batch list here must be in the same order as the mesh list.
export function buildingBatch(key:string,buffers:number[][],offset={x:0,y:0,z:0}){
  const owner:Owner={key,meshes:[],offset:new T.Vector3().copy(offset),lots:[],bounds:new T.Box3()};
  const ends=buffers.map(b=>b.length),point=new T.Vector3();
  return {
    gone(index:number){return !!retired.size&&retired.has(key+":"+index);},
    record(index:number,rings:Point[][]){
      const ranges:Range[]=[],bounds=new T.Box3();
      for(const [slot,buffer] of buffers.entries()){
        const start=ends[slot],end=buffer.length;
        if(end===start)continue;
        ends[slot]=end;
        ranges.push({slot,start,end});
        for(let i=start;i<end;i+=3)bounds.expandByPoint(point.fromArray(buffer,i));
      }
      if(!ranges.length)return;
      bounds.translate(owner.offset);
      owner.bounds.union(bounds);
      owner.lots.push({owner,ranges,bounds,index,rings});
    },
    bind(meshes:Batch,onRetire?:Owner["onRetire"]){
      owner.onRetire=onRetire;
      const first=meshes.find(m=>m);
      if(!first)return;
      owner.meshes=meshes;
      live.add(owner);
      first.geometry.addEventListener("dispose",()=>live.delete(owner));
    }
  };
}

// Sweep short segments of the aircraft against the actual drawn triangles.
// A single altitude probe misses narrow lots, corners, courtyards and terraces.
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),point=new T.Vector3();
const ray=new T.Ray(),path=new T.Box3();
export function hitBuilding(probes:T.Vector3[][]){
  path.makeEmpty();
  for(const segment of probes)for(const v of segment)path.expandByPoint(v);
  let first=Infinity,hit:{lot:Lot;point:T.Vector3}|undefined;
  for(const owner of live){
    if(!owner.bounds.intersectsBox(path))continue;
    for(const lot of owner.lots){
      if(!lot.bounds.intersectsBox(path))continue;
      for(const [from,to] of probes){
        const length=from.distanceTo(to);
        if(!length)continue;
        ray.origin.copy(from);
        ray.direction.subVectors(to,from).divideScalar(length);
        if(!ray.intersectsBox(lot.bounds))continue;
        ray.origin.sub(owner.offset);
        for(const {slot,start,end} of lot.ranges){
          const xyz=owner.meshes[slot]!.geometry.attributes.position.array;
          for(let i=start;i<end;i+=9){
            a.fromArray(xyz,i);b.fromArray(xyz,i+3);c.fromArray(xyz,i+6);
            if(!ray.intersectTriangle(a,b,c,false,point))continue;
            const t=point.distanceTo(ray.origin)/length;
            if(t<=1&&t<first){first=t;hit={lot,point:point.clone().add(owner.offset)};}
          }
        }
      }
    }
  }
  return hit;
}
