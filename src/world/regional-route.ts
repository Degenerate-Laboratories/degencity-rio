import type {Point} from "./geography";
import {pedestrianRoads} from "./geography";
import type {Region} from "./regional";
import {gateBell,gateRoadNode,siteDistance} from "./coruja-site";
import {stationKerb,stationPath,stationLanding,stationBoarding,stationPathId} from "./praia-vermelha";
import {aqueductBlocks} from "./lapa-aqueduct";

type P={x:number;z:number};
/** `neighbors` obey one-way streets (driving); `walk` goes both ways along every drivable street (on foot). */
type Node={point:Point;neighbors:[number,number][];walk:[number,number][]};
/** Each street piece once per direction it can be travelled: [from, to, length]. */
type Edge=[number,number,number];
const graphs=new WeakMap<Region,Node[]>(),edges=new WeakMap<Node[],{drive:Edge[];walk:Edge[]}>(),outs=new WeakMap<Edge[],number[][]>();
function build(region:Region){
  const out:Node[]=[], ids=new Map<string,number>(), drive:Edge[]=[], walk:Edge[]=[];
  const index=(p:Point)=>{
    const k=Math.round(p[0]*10)+","+Math.round(p[1]*10);let i=ids.get(k);
    if(i===undefined){i=out.length;ids.set(k,i);out.push({point:p,neighbors:[],walk:[]});}
    return i;
  };
  for(const r of region.roads){
    // Footpaths and steps are for walking guidance only; walking needs no clearance check, a car does.
    if(r.id===stationPathId)continue; // the drawn stair follows the connections below
    const footOnly=pedestrianRoads.has(r.kind);
    let previous=index(r.points[0]);
    for(let i=1;i<r.points.length;i++){
      const next=index(r.points[i]),a=out[previous],b=out[next];
      const weight=Math.hypot(a.point[0]-b.point[0],a.point[1]-b.point[1]);
      const touchesDetail=region.districtAt(...a.point)||region.districtAt(...b.point);
      const nearArches=a.point[0]>-175 && a.point[0]<-15 && a.point[1]>-420 && a.point[1]<-75;
      let clear=weight>0&&!footOnly;
      if(clear && (touchesDetail || nearArches)){
        const dx=(b.point[0]-a.point[0])/weight,dz=(b.point[1]-a.point[1])/weight,steps=Math.ceil(weight/2);
        for(let s=0;s<=steps && clear;s++)for(const axle of [-1.03,0,1.03]){
          const length=weight*s/steps+axle,x=a.point[0]+length*dx,z=a.point[1]+length*dz;
          if(!region.canMove(x,z,.87,true) || aqueductBlocks(x,z,.87)){clear=false;break;}
        }
      }
      if(clear){
        if(r.oneway!==-1){a.neighbors.push([next,weight]);drive.push([previous,next,weight]);}
        if(r.oneway!==1){b.neighbors.push([previous,weight]);drive.push([next,previous,weight]);}
      }
      // The fictional compound replaces the public paths on its parcel.
      const inYard=footOnly && (siteDistance(...a.point)<0 || siteDistance(...b.point)<0);
      if(weight>0&&!inYard){a.walk.push([next,weight]);b.walk.push([previous,weight]);walk.push([previous,next,weight],[next,previous,weight]);}
      previous=next;
    }
  }
  function approach(from:Point,to:Point,cars:boolean){
    const u=index(from),v=index(to),d=Math.hypot(to[0]-from[0],to[1]-from[1]);
    for(const [a,b] of [[u,v],[v,u]]){
      out[a].walk.push([b,d]);walk.push([a,b,d]);
      if(cars){out[a].neighbors.push([b,d]);drive.push([a,b,d]);}
    }
  }
  approach(gateRoadNode,gateBell,true);
  approach(stationKerb,stationPath,false);
  approach(stationPath,stationLanding,false);
  approach(stationLanding,stationBoarding,false);
  graphs.set(region,out);edges.set(out,{drive,walk});return out;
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
  // A driver asking for the boarding floor arrives at the public drop-off.
  if(Math.hypot(target.x-stationBoarding[0],target.z-stationBoarding[1])<15)
    target={x:stationKerb[0],z:stationKerb[1]};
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

/** Where (x, z) falls on the piece a→b: how far along (0–1), the point, and how far off. */
function onPiece(a:Point,b:Point,x:number,z:number){
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  const px=a[0]+dx*t,pz=a[1]+dz*t;return {t,point:[px,pz] as Point,off:Math.hypot(px-x,pz-z)};
}
/**
 * The way to guide a player, not a race line. It starts on the street piece the player is on, in the direction they
 * face when a heading is given (a missed turn is followed on to the next junction, not answered with a U-turn), and
 * ends on the street piece nearest the target. On foot one-way streets do not count. A driver the one-way streets
 * leave no way for is guided along the walking graph instead. Returns the points from the player's piece to the
 * target's piece, or nothing.
 */
// The six pieces nearest a target, in one pass, kept for the last target asked of each list (re-routes reuse it).
const endCache=new WeakMap<Edge[],{x:number;z:number;ends:{k:number;at:ReturnType<typeof onPiece>}[]}>();
function nearestPieces(list:Edge[],nodes:Node[],to:P){
  const had=endCache.get(list);if(had&&had.x===to.x&&had.z===to.z)return had.ends;
  const ends:{k:number;at:ReturnType<typeof onPiece>}[]=[];
  for(let k=0;k<list.length;k++){
    const a=nodes[list[k][0]].point,b=nodes[list[k][1]].point;
    // Cheap reject: both ends of the piece farther than the worst kept by more than the piece is long.
    if(ends.length===6){const w=ends[5].at.off+list[k][2];if(Math.abs(a[0]-to.x)>w&&Math.abs(b[0]-to.x)>w||Math.abs(a[1]-to.z)>w&&Math.abs(b[1]-to.z)>w)continue;}
    const at=onPiece(a,b,to.x,to.z);
    if(ends.length<6||at.off<ends[5].at.off){ends.push({k,at});ends.sort((p,q)=>p.at.off-q.at.off);if(ends.length>6)ends.pop();}
  }
  endCache.set(list,{x:to.x,z:to.z,ends});return ends;
}
export function findGuideRoute(region:Region,from:P,to:P,{heading,foot=false}:{heading?:number;foot?:boolean}={}):Point[]{
  const nodes=graphs.get(region)??build(region),all=edges.get(nodes)!;
  const go=(walking:boolean):Point[]=>{
    const list=walking?all.walk:all.drive;
    let out=outs.get(list);
    if(!out){out=nodes.map(()=>[] as number[]);list.forEach((e,k)=>out![e[0]].push(k));outs.set(list,out);}
    // The start: the nearest piece, one that runs the way the player faces winning a near tie (within 12 m).
    const fx=heading===undefined?0:Math.sin(heading),fz=heading===undefined?0:-Math.cos(heading);
    let start=-1,startAt:ReturnType<typeof onPiece>|undefined,score=Infinity;
    list.forEach((e,k)=>{
      const a=nodes[e[0]].point,b=nodes[e[1]].point,at=onPiece(a,b,from.x,from.z);if(at.off>60)return;
      const along=heading===undefined?0:((b[0]-a[0])*fx+(b[1]-a[1])*fz)/(e[2]||1);
      const cost=at.off+(heading===undefined?0:along<-.2?12:along<.2?4:0);
      if(cost<score){score=cost;start=k;startAt=at;}
    });
    if(start<0)return [];
    // The end: the six nearest pieces; a piece is reached from its first node, then along it to the target's spot.
    const ends=nearestPieces(list,nodes,to);
    const finish=new Map<number,{rest:number;point:Point}>();
    for(const {k,at} of ends){const e=list[k],rest=e[2]*at.t+at.off,had=finish.get(e[0]);if(!had||rest<had.rest)finish.set(e[0],{rest,point:at.point});}
    // Search over pieces, not nodes, so turning back the way one came costs a U-turn: 250 m, paid only where a dead
    // end or the one-way streets leave nothing better.
    const UTURN=250,prev=new Int32Array(list.length).fill(-1),dist=new Float64Array(list.length).fill(Infinity),todo=new Queue();
    const reach=(k:number,cost:number,from:number)=>{if(cost<dist[k]){dist[k]=cost;prev[k]=from;todo.add(k,cost);}};
    const back=(k:number)=>out![list[k][1]].find(f=>list[f][1]===list[k][0]);
    reach(start,list[start][2]*(1-startAt!.t),-1);
    // Without a heading (on foot, or stopped) the piece may be taken either way.
    const rev=back(start);if(heading===undefined&&rev!==undefined)reach(rev,list[rev][2]*startAt!.t,-1);
    let best=Infinity,goal=-1,near=-1,nearOff=Infinity;
    // Already on the target's piece, ahead of the player: straight there.
    const same=ends.find(x=>x.k===start);if(same&&same.at.t>=startAt!.t){best=list[start][2]*(same.at.t-startAt!.t);goal=-2;}
    while(todo.values.length){
      const [k,cost]=todo.take();if(cost>dist[k])continue;if(cost>=best)break;
      const [u,v]=list[k],f=finish.get(v);if(f&&cost+f.rest<best){best=cost+f.rest;goal=k;}
      // The reachable spot nearest the target, for a target no street reaches by car (it is walked from there).
      const off=Math.hypot(nodes[v].point[0]-to.x,nodes[v].point[1]-to.z);if(off<nearOff){nearOff=off;near=k;}
      for(const n of out[v])reach(n,cost+list[n][2]+(list[n][1]===u?UTURN:0),k);
    }
    if(goal===-2)return [startAt!.point,same!.at.point];
    const trail=(end:number)=>{const path:Point[]=[];for(let k=end;k!==-1;k=prev[k])path.push(nodes[list[k][1]].point);return path.reverse();};
    if(goal>=0)return [startAt!.point,...trail(goal),finish.get(list[goal][1])!.point];
    // Driving, and no street reaches the target: drive to the nearest spot one does; the caller's last leg is the walk.
    return !walking&&near>=0?[startAt!.point,...trail(near)]:[];
  };
  if(foot)return go(true);
  // A driver the car graph cannot place on a street at all (a footpath, a plaza) is guided along the walking graph.
  const road=go(false);return road.length?road:go(true);
}
