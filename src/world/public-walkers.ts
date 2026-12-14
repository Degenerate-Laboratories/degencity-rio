import {noCivilianWalks} from "./base-zones";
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
import {crowdDensity,crowdPace} from "./crowd-density";

type Person={offset:number;speed:number;side:number;color:number;scale:number;phase:number;path:WalkPath;beach:boolean;resident:boolean};
const palette=[0x758f80,0xa66e54,0xabb5aa,0x667e91,0xb99562,0x974f53,0x426775,0xeddfc5];
// Public walkers rig within a travel-biased reach at speed, like the ambient traffic: farther ahead so they fade in down
// the road instead of popping in beside you, shorter behind. walkBase is the plain radius in metres (unchanged city
// behaviour); the ellipse runs walkBehind..walkAhead by heading; the bias eases in between walkFrom and walkFull km/h and
// is zero below walkFrom, so slow/city walking is untouched.
const walkBase=105,walkAhead=190,walkBehind=60,walkFrom=100,walkFull=150;
// At speed a walker is only *newly* rigged far out in the forward cone — beyond walkHideFrac of the forward reach and
// inside the cone (walkCone = cos of its half-angle, .5 = ±60°) — so it fades in down the road. Once rigged it is kept
// while still in reach as it nears, so nothing pops in close, and nothing vanishes right in front either.
const walkCone=.5,walkHideFrac=.62;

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
  const group=new T.Group(),rng=random(231994),extra=random(231994^0x5f3759df),bins=new Map<string,Person[]>();
  const bucket=120;
  function populate(path:WalkPath,beach:boolean) {
    const people:Person[]=[];
    const resident=!beach && path.points.every(([x,z])=>inBabilonia(x,z));
    const step=resident?8:beach?42:62;
    const busyAt=(d:number)=>{const at=walkPosition(path,d);return resident?1:crowdDensity(at.x,at.z);};
    const add=(d:number,r:()=>number,busy:number)=>{
      const speed=beach&&r()<.24?2.8:(1.02+r()*.48)*crowdPace(busy);
      people.push({path,offset:d,speed:r()>.5?speed:-speed,side:beach?(r()-.5)*5.1:0,
        color:Math.floor(r()*palette.length),scale:.93+r()*.14,phase:r(),beach,resident});
    };
    for(let d=Math.min(path.length*.5,rng()*step);d<path.length;d+=step+rng()*step*.8)add(d,rng,busyAt(d));
    // Busy places (crowd-density.ts) get extra, slower people from their own stream, so the walkers above stay where they
    // were: twice the usual rate thinned to (busy−1)/2, 2 being the city's top lift. Babilônia's lanes keep their count.
    if(!resident)for(let d=extra()*step/2;d<path.length;d+=(step+extra()*step*.8)/2){
      const busy=busyAt(d);
      if(extra()<(busy-1)/2)add(d,extra,busy);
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
  return {group,positions,update(dt:number,x:number,z:number,lookX=0,lookZ=0,speedKmh=0){
    time+=dt;untilChoice-=dt;
    if(untilChoice<=0){
      untilChoice=.45;
      const candidates=new Set<Person>();
      const col=Math.floor(x/bucket),row=Math.floor(z/bucket);
      for(let i=col-1;i<=col+1;i++)for(let j=row-1;j<=row+1;j++) {
        for(const person of bins.get(i+","+j)??[])candidates.add(person);
      }
      // Travel-biased reach: a walker counts as "near" out to a heading-dependent radius (far ahead, short behind) at
      // speed, and forward walkers sort first, so they fade in down the road instead of popping in beside you.
      const bias=Math.max(0,Math.min(1,(speedKmh-walkFrom)/(walkFull-walkFrom)));
      const reachOf=(dx:number,dz:number,dist:number)=>{
        if(bias<=0||(!lookX&&!lookZ)||dist<1e-3)return walkBase;
        const f=(dx*lookX+dz*lookZ)/dist,ellipse=walkBehind+(walkAhead-walkBehind)*(f*.5+.5);
        return walkBase+(ellipse-walkBase)*bias;
      };
      // A new rig may appear only far out in the forward cone (fade-in); an already-live walker is kept while in reach as
      // it nears, so nothing pops in — or vanishes — up close. Below walkFrom there is no cone and every in-reach walker
      // counts, exactly as before.
      const near=Array.from(candidates,person=>{
        const p=position(person,time);
        if(noCivilianWalks(p.x,p.z)||siteDistance(p.x,p.z)<.7)return {person,key:Infinity,ok:false};
        const dx=p.x-x,dz=p.z-z,dist=Math.hypot(dx,dz),reach=reachOf(dx,dz,dist);
        const forwardNear=bias>0&&(!!lookX||!!lookZ)&&dist>1e-3&&(dx*lookX+dz*lookZ)/dist>walkCone&&dist<reach*walkHideFrac;
        return {person,key:dist,ok:dist<reach&&(live.has(person)||!forwardNear)};
      }).filter(v=>v.ok).sort((a,b)=>a.key-b.key).slice(0,inBabilonia(x,z)?20:7).map(v=>v.person);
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
      actor.root.visible=!noCivilianWalks(at.x,at.z)&&siteDistance(at.x,at.z)>=.7;if(!actor.root.visible)continue;
      const ground=p.beach?region.terrainHeight(at.x,at.z)+.202:
        inBabilonia(at.x,at.z)?region.groundHeight(at.x,at.z):region.streetHeight(at.x,at.z)??region.terrainHeight(at.x,at.z)+.14;
      actor.root.position.set(at.x,ground,at.z);
      actor.root.rotation.y=at.yaw;positions.push(actor.root.position);
    }
  },dispose(){for(const actor of live.values())if(!actor.adopted)actor.dispose();live.clear();positions.length=0;group.removeFromParent();}};
}
