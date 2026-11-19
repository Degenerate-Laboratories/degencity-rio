import * as T from "three/webgpu";
import type {GLTF} from "three/addons/loaders/GLTFLoader.js";
import {acquirePedestrianSource,createPedestrian} from "./pedestrian-model";
import waterfront from "./data/waterfront.json";
import mappedWalks from "./data/street-walks.json";
import {region} from "./regional";
import {random} from "./venue-kit";
import {pathFrom,walkPosition,type WalkPath} from "./pedestrian-routes";
import type {Point} from "./geography";

type Person={offset:number;speed:number;side:number;color:number;scale:number;phase:number;path:WalkPath;beach:boolean};
const palette=[0x758f80,0xa66e54,0xabb5aa,0x667e91,0xb99562,0x974f53,0x426775,0xeddfc5];

function position(p:Person,time:number) {
  const len=p.path.length;
  const travel=((p.offset+time*p.speed)%(2*len)+2*len)%(2*len);
  const returning=travel>len;
  const at=walkPosition(p.path,returning?2*len-travel:travel);
  const sideX=Math.cos(at.yaw)*p.side, sideZ=-Math.sin(at.yaw)*p.side;
  const forward=(returning?-1:1)*Math.sign(p.speed);
  return {x:at.x+sideX,z:at.z+sideZ,yaw:at.yaw+(forward<0?Math.PI:0)};
}

// The district casts own the six close-up areas. Here the same locally shipped rig follows
// the long promenade and verified sidewalk runs between them. Only nearby walkers own a rig.
export function createPublicWalkers() {
  const group=new T.Group(),rng=random(231994),bins=new Map<string,Person[]>();
  const bucket=120;
  function populate(path:WalkPath,beach:boolean) {
    const people:Person[]=[];
    const step=beach?42:62;
    for(let d=Math.min(path.length*.5,rng()*step);d<path.length;d+=step+rng()*step*.8) {
      const speed=beach&&rng()<.24?2.8:1.02+rng()*.48;
      people.push({path,offset:d,speed:rng()>.5?speed:-speed,side:beach?(rng()-.5)*5.1:0,
        color:Math.floor(rng()*palette.length),scale:.93+rng()*.14,phase:rng(),beach});
    }
    const touched=new Set<string>();
    for(let i=1;i<path.points.length;i++){
      const a=path.points[i-1],b=path.points[i];
      const count=Math.max(1,Math.ceil((path.stations[i]-path.stations[i-1])/(bucket/2)));
      for(let j=0;j<=count;j++) {
        const x=a[0]+(b[0]-a[0])*j/count,z=a[1]+(b[1]-a[1])*j/count;
        touched.add(Math.floor(x/bucket)+","+Math.floor(z/bucket));
      }
    }
    for(const key of touched){
      if(!bins.has(key))bins.set(key,[]);
      bins.get(key)!.push(...people);
    }
  }
  const promenade=waterfront.walks.flatMap((walk,i)=>i?walk.points.slice(1):walk.points) as Point[];
  populate(pathFrom(promenade),true);
  for(const packed of mappedWalks){
    const points:Point[]=[];
    for(let i=0;i<packed.length;i+=2)points.push([packed[i]/10,packed[i+1]/10]);
    if(points.length>1)populate(pathFrom(points),false);
  }
  const live=new Map<Person,ReturnType<typeof createPedestrian>>();
  const positions:T.Vector3[]=[];
  let time=0,untilChoice=0,disposed=false,source:GLTF|undefined;
  let lease:ReturnType<typeof acquirePedestrianSource>|undefined;
  return {group,positions,update(dt:number,x:number,z:number){
    time+=dt;untilChoice-=dt;
    if(untilChoice<=0){
      untilChoice=.45;
      const candidates=new Set<Person>();
      const col=Math.floor(x/bucket),row=Math.floor(z/bucket);
      for(let i=col-1;i<=col+1;i++)for(let j=row-1;j<=row+1;j++) {
        for(const person of bins.get(i+","+j)??[])candidates.add(person);
      }
      const near=Array.from(candidates,person=>{
        const p=position(person,time);return {person,d:(p.x-x)**2+(p.z-z)**2};
      }).filter(v=>v.d<105**2).sort((a,b)=>a.d-b.d).slice(0,7).map(v=>v.person);
      for(const [p,actor] of live)if(!near.includes(p)){actor.dispose();live.delete(p);}
      if(near.length && !lease){
        lease=acquirePedestrianSource();
        void lease.ready.then(asset=>{if(!disposed){source=asset;untilChoice=0;}})
          .catch(()=>{lease?.release();lease=undefined;untilChoice=8;});
      }
      if(source)for(const p of near)if(!live.has(p)){
        const actor=createPedestrian(source,{shirt:palette[p.color],scale:p.scale,phase:p.phase},Math.abs(p.speed)>2?"Jog":"Walk_Relaxed");
        live.set(p,actor);group.add(actor.model);
      }
    }
    positions.length=0;
    for(const [p,actor] of live){
      const at=position(p,time);
      const ground=p.beach?region.terrainHeight(at.x,at.z)+.202:
        region.streetHeight(at.x,at.z)??region.terrainHeight(at.x,at.z)+.14;
      actor.model.position.set(at.x,ground,at.z);
      actor.model.rotation.y=at.yaw;actor.mixer.update(dt);positions.push(actor.model.position);
    }
  },dispose(){disposed=true;for(const actor of live.values())actor.dispose();live.clear();positions.length=0;lease?.release();group.removeFromParent();}};
}
