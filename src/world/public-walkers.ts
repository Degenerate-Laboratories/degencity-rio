import {siteDistance} from "./coruja-site";
import * as T from "three/webgpu";
import {CastPerson,civilianId} from "../client/cast-person";
import waterfront from "./data/waterfront.json";
import mappedWalks from "./data/street-walks.json";
import {inBabilonia} from "./babilonia";
import {region} from "./regional";
import {random} from "./venue-kit";
import {pathFrom,walkPosition,type WalkPath} from "./pedestrian-routes";
import type {Point} from "./geography";

type Person={offset:number;speed:number;side:number;color:number;scale:number;phase:number;path:WalkPath;beach:boolean;resident:boolean};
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
    const resident=!beach && path.points.every(([x,z])=>inBabilonia(x,z));
    const step=resident?8:beach?42:62;
    for(let d=Math.min(path.length*.5,rng()*step);d<path.length;d+=step+rng()*step*.8) {
      const speed=beach&&rng()<.24?2.8:1.02+rng()*.48;
      people.push({path,offset:d,speed:rng()>.5?speed:-speed,side:beach?(rng()-.5)*5.1:0,
        color:Math.floor(rng()*palette.length),scale:.93+rng()*.14,phase:rng(),beach,resident});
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
  const live=new Map<Person,CastPerson>();
  const positions:T.Vector3[]=[];
  let time=0,untilChoice=0;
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
        const p=position(person,time);return {person,d:siteDistance(p.x,p.z)<.7?Infinity:(p.x-x)**2+(p.z-z)**2};
      }).filter(v=>v.d<105**2).sort((a,b)=>a.d-b.d).slice(0,inBabilonia(x,z)?20:7).map(v=>v.person);
      for(const [p,actor] of live)if(!near.includes(p)){if(!actor.adopted)actor.dispose();live.delete(p);}
      for(const p of near)if(!live.has(p)) {
        // On the sand, under a third the bikini cast.
        const seed=p.phase*10000,actor=new CastPerson(civilianId(seed,p.resident?(Math.floor(seed)%3===0?"city":"local"):p.beach?(Math.floor(seed)%10<3?"bikini":"beach"):undefined),p.resident?"resident":"promenade",group,p.phase*100);
        actor.pose=Math.abs(p.speed)>2?"jog":"walk";
        actor.speed=Math.abs(p.speed)/(actor.pose==="jog"?3.1:1.4);
        live.set(p,actor);
      }
    }
    positions.length=0;
    for(const [p,actor] of live){
      if(actor.health<=0||actor.adopted)continue;
      const at=position(p,time);
      actor.root.visible=siteDistance(at.x,at.z)>=.7;if(!actor.root.visible)continue;
      const ground=p.beach?region.terrainHeight(at.x,at.z)+.202:
        inBabilonia(at.x,at.z)?region.groundHeight(at.x,at.z):region.streetHeight(at.x,at.z)??region.terrainHeight(at.x,at.z)+.14;
      actor.root.position.set(at.x,ground,at.z);
      actor.root.rotation.y=at.yaw;positions.push(actor.root.position);
    }
  },dispose(){for(const actor of live.values())if(!actor.adopted)actor.dispose();live.clear();positions.length=0;group.removeFromParent();}};
}
