import type {Point} from "./geography";
import {pedestrianRoads} from "./geography";
import type {Region} from "./regional";
import {aqueductBlocks} from "./lapa-aqueduct";

type P={x:number;z:number};
type Node={point:Point;neighbors:[number,number][]};
const graphs=new WeakMap<Region,Node[]>();
function build(region:Region){
  const out:Node[]=[], ids=new Map<string,number>();
  const index=(p:Point)=>{
    const k=Math.round(p[0]*10)+","+Math.round(p[1]*10);let i=ids.get(k);
    if(i===undefined){i=out.length;ids.set(k,i);out.push({point:p,neighbors:[]});}
    return i;
  };
  for(const r of region.roads){
    if(pedestrianRoads.has(r.kind))continue;
    let previous=index(r.points[0]);
    for(let i=1;i<r.points.length;i++){
      const next=index(r.points[i]),a=out[previous],b=out[next];
      const weight=Math.hypot(a.point[0]-b.point[0],a.point[1]-b.point[1]);
      const touchesDetail=region.districtAt(...a.point)||region.districtAt(...b.point);
      const nearArches=a.point[0]>-175 && a.point[0]<-15 && a.point[1]>-420 && a.point[1]<-75;
      let clear=weight>0;
      if(clear && (touchesDetail || nearArches)){
        const dx=(b.point[0]-a.point[0])/weight,dz=(b.point[1]-a.point[1])/weight,steps=Math.ceil(weight/2);
        for(let s=0;s<=steps && clear;s++)for(const axle of [-1.03,0,1.03]){
          const length=weight*s/steps+axle,x=a.point[0]+length*dx,z=a.point[1]+length*dz;
          if(!region.canMove(x,z,.87,true) || aqueductBlocks(x,z,.87)){clear=false;break;}
        }
      }
      if(clear){
        if(r.oneway!==-1)a.neighbors.push([next,weight]);
        if(r.oneway!==1)b.neighbors.push([previous,weight]);
      }
      previous=next;
    }
  }
  graphs.set(region,out);return out;
}
// A binary min-heap keeps map routing practical even for trips across the full city.
class Queue {
  values:[number,number][]=[];
  add(node:number,priority:number){
    const a=this.values;let i=a.length;a.push([node,priority]);
    while(i){const j=(i-1)>>1;if(a[j][1]<=priority)break;a[i]=a[j];i=j;}a[i]=[node,priority];
  }
  take(){
    const a=this.values,head=a[0],end=a.pop()!;if(!a.length)return head;
    let i=0;
    while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1][1]<a[j][1])j++;
      if(a[j][1]>=end[1])break;a[i]=a[j];i=j;}
    a[i]=end;return head;
  }
}
function nearest(points:Node[],target:P){
  let best=Infinity,hit=0;
  for(let i=0;i<points.length;i++){if(!points[i].neighbors.length)continue;const p=points[i].point,d=(p[0]-target.x)**2+(p[1]-target.z)**2;if(d<best){hit=i;best=d;}}
  return hit;
}
export function findDriveRoute(region:Region,from:P,to:P):Point[]{
  const nodes=graphs.get(region)??build(region),start=nearest(nodes,from),end=nearest(nodes,to);
  const prev=new Int32Array(nodes.length).fill(-1),dist=new Float64Array(nodes.length).fill(Infinity);
  const todo=new Queue();dist[start]=0;todo.add(start,0);
  while(todo.values.length){
    const [i,cost]=todo.take();if(cost>dist[i])continue;if(i===end)break;
    for(const [j,len] of nodes[i].neighbors){
      const next=cost+len;if(next>=dist[j])continue;
      dist[j]=next;prev[j]=i;todo.add(j,next);
    }
  }
  if(!Number.isFinite(dist[end]))return [];
  const path:Point[]=[];for(let i=end;i!==-1;i=prev[i])path.push(nodes[i].point);
  return path.reverse();
}
