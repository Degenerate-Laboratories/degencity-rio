import {booted} from "./booted";
import {createTrafficArt} from "./traffic-art";
import {dimensions,lorry,trafficPaint,wildMix,type BodyType,type TrafficPose} from "./traffic-fleet";
import { makeNetwork, planTurn, turnPose, busRoad, type Lane, type Turn } from "./traffic-network";
import type { DrivingSurface, WorldPose } from "./driving";
import type { Road } from "./geography";
import type { Region } from "./regional";
import { loadLanes, regionLaneHeight, type LaneGraph, type LaneHeight } from "./traffic/lanes";
import { createControl, live, GREEN, AMBER, RED, type Control, type Light } from "./traffic/control";
import { createRaceStartClosure } from "./traffic/race-start";
import stopSigns from "./data/stop-signs.json";
import * as IDM from "./traffic/idm";
import * as MOBIL from "./traffic/mobil";
import { createZones, window as during, apart, rank, fromRight, CRITICAL_GAP, type Mover, type Zones } from "./traffic/junction";

type Pedestrian = {x:number; y:number; z:number};
type Junction = Lane["end"];
interface Observer {x:number; z:number; mode?:string; heading?:number; carX?:number; carZ?:number; carHeading?:number; speedKmh?:number}
/** The camera, for the sight tests: where it is and which way it looks (its matrixWorld's third column points back). */
interface Eye {position:{x:number;z:number}; matrixWorld:{elements:ArrayLike<number>}}
interface Driver extends TrafficPose {
  id:number; lane:Lane; distance:number; turn?:Turn; speed:number; cruise:number; done:boolean;
  /** Knocked out of its lane by a physical car. Its pose is now set from outside and it no longer drives. */
  seized?:boolean;
  /** A responder on a call: where it is heading. It drives hard, plans every turn toward this point and does not yield to the player. */
  chase?:{x:number;z:number};
  /** The turns planned after `turn`, as far as the leader search has looked. */
  ahead:Turn[];
  /** Seconds below 0.4 m/s on this lane, which ranks it at the junction, and seconds stopped without a break, for the watchdog. */
  waited:number; stalled:number;
  /** The junctions it holds: from just short of the line, through the turn, until its tail has cleared it. */
  leases:Junction[];
  /** Until when it creeps past a stall, and whether it has already tried another exit. */
  creep:number; rerouted:boolean;
}
/** A traffic car as the driving sim sees it: where it is, how fast it is going and what it is. */
export type TrafficCar=TrafficPose&{speed:number;done:boolean;seized?:boolean;chase?:{x:number;z:number}};
/**
 * Something that happened to a traffic car in the physics world: a bump it shrugged off (its driver annoyed), a
 * knock out of its lane, a wreck, or a knocked car driving on again. `closing` is the impact speed in m/s.
 */
export type TrafficEvent={type:"bump"|"knock"|"wreck"|"rejoin";car:TrafficCar;at:{x:number;z:number};closing:number};
const wildTotal=wildMix.reduce((sum,[,n])=>sum+n,0);
const cap=42;
// Intelligent Driver Model, ordinary parameters: time headway, standstill gap, acceleration, comfortable and
// greatest braking. Responders accelerate harder.
const headway=1.5,standstill=2,accelerate=1.4,comfort=2,hardest=6.9;
const patience=8,reroute=25,retire=45,sight=90;
// Ambient traffic spawns within a travel-biased ellipse rather than a circle: reaching this far ahead along the heading,
// pulled in to `streamBehind` behind it, with `streamBase` the symmetric spawn reach when there is no heading (on foot).
// Cars despawn `streamSlack` m past the spawn reach for their bearing (the old 245/315 band, preserved at low speed), so
// nothing churns at the edge. The car budget (`cap`) is unchanged — this just relocates cars forward, for free.
// streamBase/Slack match today's 245 spawn / 315 despawn exactly; Ahead/Behind are feel + perf values — eyeball on kokoro.
const streamAhead=520,streamBehind=130,streamBase=245,streamSlack=70;
// The bias only matters at speed: below `streamFrom` km/h traffic stays the symmetric `streamBase` circle (city driving
// and on foot are unchanged), easing to the full forward ellipse by `streamFull` km/h, so it never snaps on/off.
const streamFrom=100,streamFull=150;
// At speed, no car spawns inside the forward view cone out to this fraction of the forward reach: fast highway traffic
// then appears far off (tiny) and approaches, instead of popping in at mid-distance ahead. Below streamFrom it is the
// plain 90 m sight cone. Lower this if the road ahead looks too empty; raise it if cars still pop in close.
const streamHideFrac=.72;
// saidafrente ("get out of the way") cheat: while on, ambient traffic is kept out of the player's forward view cone —
// no forward spawns, and cars already ahead between clearNear and clearFar metres are retired — so the road opens up.
// clearCone is the cone as cos of its half-angle (.5 = ±60°, matching the spawn cone). clearNear keeps a car you are
// about to pass from vanishing in your face; clearFar is how far ahead the clearing reaches.
const clearCone=.5,clearNear=60,clearFar=320;
// A knocked car takes up a lane again only within this many metres of it and this many radians of its direction.
const rejoinReach=2,rejoinYaw=.6;
// Below this speed in km/h the player's car counts as standing still, and responders stop for it too.
const standing=3;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const long=(type:BodyType)=>type==="bus"||lorry(type);
const inTurn=(c:Driver)=>c.distance>c.lane.length;

function pose(car:Driver) {
  if(car.distance<=car.lane.length || !car.turn) {
    car.x=car.lane.x+car.lane.dx*car.distance;
    car.z=car.lane.z+car.lane.dz*car.distance;
    car.yaw=Math.atan2(car.lane.dx,-car.lane.dz);
  } else {
    const t=clamp((car.distance-car.lane.length)/car.turn.length,0,1);
    const p=turnPose(car.lane,car.turn,t);
    car.x=p.x;car.z=p.z;car.yaw=p.yaw;
  }
}

type Geography={roads:readonly Road[]}&Partial<Pick<Region,"grade"|"streetHeight"|"terrainHeight">>;
/** What the lane traffic shows a probe: the graph, the clock and the stop lines with their lights. */
export interface TrafficDebug {
  graph:LaneGraph; clock:number;
  /** Stop lines along a lane, nearest its start first, each with what its light shows now. */
  lines(lane:number):{at:number;light:Light}[];
  road(lane:number):Road|undefined;
  /** The control at the end of a lane, one of the header's `controls`, as the traffic obeys it. */
  control(lane:number):number;
}
export type Traffic=ReturnType<typeof createClassicTraffic>&{debug?:TrafficDebug};

/**
 * Ambient traffic. It drives the compiled lane graph (lanes.bin) with signals; `?traffic=classic` keeps the older
 * graph made at load from the region's roads, for comparison until the lane traffic is accepted.
 */
export function createTraffic(geography:Geography,surface:DrivingSurface,observer:WorldPose,parked?:WorldPose):Traffic {
  const classic=typeof location!=="undefined" && new URLSearchParams(location.search).get("traffic")==="classic";
  return classic?createClassicTraffic(geography,surface,observer,parked):createLaneTraffic(geography,surface,observer,parked);
}

/** Vehicles circulate on directed mapped lanes. Only the occupied area needs live bodies. */
function createClassicTraffic(geography:{roads:readonly Road[]},surface:DrivingSurface,observer:WorldPose,parked?:WorldPose) {
  const network=makeNetwork(geography.roads);
  const playerVehicles:TrafficPose[]=[],remoteVehicles:TrafficPose[]=[];
  const art=createTrafficArt(cap+64);
  const cars:Driver[]=[];
  const grid=createRaceStartClosure(cars);
  let state=1, nextId=0, time=0, nextCheck=0, turns=0, retired=0;
  let originX=Infinity, originZ=Infinity;
  // Where the camera is and the way it looks, refreshed each update.
  let eyeX=observer.x, eyeZ=observer.z, lookX=0, lookZ=0, speedKmh=0, clearAheadOn=false;
  function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
  /** In the player's sight: within 90 m of the camera and inside its view cone. */
  function inSight(x:number,z:number){
    const dx=x-eyeX,dz=z-eyeZ,d=Math.hypot(dx,dz);
    return d<sight && (!lookX&&!lookZ || dx*lookX+dz*lookZ>.5*d);
  }
  /** How far ambient traffic is kept in the bearing of (x,z) from the camera. At speed it is a travel-biased ellipse —
   * far ahead of the heading, short behind — easing in from `streamBase` as the player passes `streamFrom` km/h, so the
   * fixed car budget renders where a fast driver is looking. Below that speed, or on foot, it is the plain `streamBase`. */
  function streamRadius(x:number,z:number){
    const bias=clamp((speedKmh-streamFrom)/(streamFull-streamFrom),0,1);
    if(!bias||(!lookX&&!lookZ))return streamBase;
    const dx=x-eyeX,dz=z-eyeZ,d=Math.hypot(dx,dz);
    const f=d<1e-3?1:(dx*lookX+dz*lookZ)/d;
    const ellipse=streamBehind+(streamAhead-streamBehind)*(f*.5+.5);
    return streamBase+(ellipse-streamBase)*bias;
  }
  /** Whether a spawn point is too visible to appear at. The near view cone always blocks it; at speed the forward cone
   * blocks it out to `streamHideFrac` of the forward reach, so fast highway traffic enters view far off, not mid-screen. */
  function spawnBlocked(x:number,z:number){
    if(inSight(x,z))return true;
    if(!lookX&&!lookZ)return false;
    const dx=x-eyeX,dz=z-eyeZ,d=Math.hypot(dx,dz);
    if(d<1e-3)return true;
    const f=(dx*lookX+dz*lookZ)/d;
    const bias=clamp((speedKmh-streamFrom)/(streamFull-streamFrom),0,1);
    return f>.5 && d<sight+(streamAhead*streamHideFrac-sight)*bias;
  }
  /** Whether a point lies in the player's forward view cone — the region the saidafrente cheat keeps clear. */
  function forwardCone(x:number,z:number){
    if(!lookX&&!lookZ)return false;
    const dx=x-eyeX,dz=z-eyeZ,d=Math.hypot(dx,dz);
    return d>1e-3 && (dx*lookX+dz*lookZ)/d>clearCone;
  }

  function populate(view:Observer,first:boolean){
    const lanes=network.nearby(view.x,view.z,streamAhead);
    const options:{lane:Lane;d:number;x:number;z:number;score:number}[]=[];
    // At speed the budget must land on the road ahead, not on peripheral cars that whip past: rank forward candidates
    // (in the view cone) first and push side/rear ones back. Zero below streamFrom, so city/first-fill are unchanged.
    const bias=clamp(((view.speedKmh??0)-streamFrom)/(streamFull-streamFrom),0,1);
    for(const lane of lanes){
      if(lane.length<4 || !lane.end.exits.length)continue;
      const near=clamp((view.x-lane.x)*lane.dx+(view.z-lane.z)*lane.dz,0,lane.length);
      const samples=Math.min(6,Math.ceil(lane.length/27));
      for(let i=0;i<samples;i++){
        const d=i===0?clamp(near+10+random()*18,2,lane.length-1):(.07+random()*.86)*lane.length;
        // Never inside a junction, past the line where its traffic would wait.
        if(lane.end.arms.size>2 && d>lineOf(lane)-3)continue;
        const x=lane.x+lane.dx*d,z=lane.z+lane.dz*d;
        const distance=Math.hypot(x-view.x,z-view.z);
        // After the first fill a car appears only where the player cannot see it arrive.
        if(distance<(first?8:58)||distance>streamRadius(x,z)||!first&&spawnBlocked(x,z)||clearAheadOn&&forwardCone(x,z))continue;
        if(view.carX!==undefined && Math.hypot(x-view.carX,z-(view.carZ??0))<8)continue;
        // A bias for through streets still leaves traffic in residential lanes.
        let score=distance*(.58+random()*.7)+(lane.road.kind==="service"?45:0);
        if(bias>0){const f=((x-view.x)*lookX+(z-view.z)*lookZ)/(distance||1);score*=f>.5?1-.8*bias:1+1.5*bias;}
        options.push({lane,d,x,z,score});
      }
    }
    options.sort((a,b)=>a.score-b.score);
    for(const option of options){
      if(cars.length>=cap)break;
      const {lane,d,x,z}=option;
      if(cars.some(c=>Math.hypot(c.x-x,c.z-z)<10.5))continue;
      // Nor just behind a car, where it would arrive at speed with no room to brake.
      if(cars.some(c=>{const ax=c.x-x,az=c.z-z,along=ax*lane.dx+az*lane.dz;return along>0&&along<30&&Math.abs(ax*lane.dz-az*lane.dx)<3;}))continue;
      if(!surface.canMove(x,z,.82,true))continue;
      // Access lanes serve a building or car park. Keep a single arrival in the
      // vicinity and leave the capacity for passing traffic on through streets.
      if(lane.road.kind==="service" && cars.some(c=>c.lane.road.kind==="service" && Math.hypot(c.x-x,c.z-z)<75))continue;
      const t=random();
      let type:BodyType=t<.29?"hatch":t<.66?"sedan":t<.8?"bike":"van";
      if(t>.85 && busRoad(lane) && lane.length>13 && cars.filter(c=>c.type==="bus").length<3)type="bus";
      // About one car in four is something loud: a supercar, a wedge pickup, a lorry on a through road.
      if(type!=="bus" && random()<.26){
        let pick=random()*wildTotal;
        const wild=wildMix.find(([,n])=>(pick-=n)<0)![0];
        if(!lorry(wild) || (busRoad(lane) && lane.length>20 && cars.filter(c=>lorry(c.type)).length<3))type=wild;
      }
      if(long(type) && cars.some(c=>Math.hypot(c.x-x,c.z-z)<22))continue;
      const taxi=type==="sedan"&&random()<.31;
      const car:Driver={id:nextId++,lane,distance:d,turn:planTurn(lane,random,long(type)),speed:lane.limit*(.52+.34*random()),
        cruise:(long(type)?.72:dimensions[type].track?.95:.78)+.35*random(),done:false,x,y:0,z,yaw:0,pitch:0,roll:0,steer:0,
        wheelAngle:0,signal:0,badge:Math.floor(random()*3),type,taxi,
        paint:trafficPaint(Math.floor(random()*10000),type,taxi),braking:false,ahead:[],waited:0,stalled:0,creep:0,rerouted:false,leases:[]};
      pose(car);
      car.y=surface.groundHeight(car.x,car.z);
      cars.push(car);
    }
  }

  function updateGround(car:Driver,dt:number){
    const fx=Math.sin(car.yaw)*1.4,fz=-Math.cos(car.yaw)*1.4;
    const a=surface.groundHeight(car.x+fx,car.z+fz,car.y),b=surface.groundHeight(car.x-fx,car.z-fz,car.y);
    car.y=(a+b)*.5;
    const target=clamp(Math.atan2(b-a,2.8),-.38,.38);
    car.pitch+=(target-car.pitch)*(dt?1-Math.exp(-dt*12):1);
  }

  function reset(view:WorldPose,parking?:WorldPose){
    state=(0x71e35d09 ^ Math.round(view.x*97) ^ Math.round(view.z*229))>>>0;
    for(const car of cars)car.done=true;
    cars.length=0; turns=nextId=0;time=0;nextCheck=.9;
    originX=view.x;originZ=view.z;network.clearReservations();
    populate(parking?{...view,carX:parking.x,carZ:parking.z}:view,true);
    for(const car of cars)updateGround(car,0);
    art.update([...cars.filter(c=>!c.done),...playerVehicles,...remoteVehicles],{x:eyeX,z:eyeZ});
    stats();
  }
  function stats() {
    Object.assign(art.group.userData,{activeCars:cars.length,movingCars:cars.filter(v=>v.speed>.4).length,
      buses:cars.filter(v=>v.type==="bus").length,bikes:cars.filter(v=>v.type==="bike").length,taxis:cars.filter(v=>v.taxi).length,
      turns,retired,nearest:cars.length?Math.min(...cars.map(c=>Math.hypot(originX-c.x,originZ-c.z))):0});
  }

  /** The turn after the k-th lane ahead, planned on demand. */
  function planned(car:Driver,k:number,from:Lane):Turn|undefined {
    if(k<car.ahead.length)return car.ahead[k];
    const turn=planTurn(from,random,long(car.type),car.chase);
    if(turn)car.ahead.push(turn);
    return turn;
  }
  function release(car:Driver,junction:Junction){if(junction.owner===car.id){junction.owner=-1;junction.until=0;}}
  /**
   * How far along a lane its traffic stops for the junction at the end: clear of the widest road crossing there,
   * and at least a metre before the lane ends. A short side street can put this behind the start of the lane.
   */
  const lines=new Map<Lane,number>();
  function lineOf(lane:Lane){
    let at=lines.get(lane);
    if(at===undefined){
      const junction=lane.end;let clear=0;
      for(const e of junction.exits)if(Math.abs(e.dx*lane.dx+e.dz*lane.dz)<.7)clear=Math.max(clear,e.road.width*.5+.5);
      at=Math.min(lane.length-1,(junction.x-lane.x)*lane.dx+(junction.z-lane.z)*lane.dz-clear);
      lines.set(lane,at);
    }
    return at;
  }
  const held=(junction:Junction,car:Driver)=>junction.owner!==-1&&junction.owner!==car.id&&junction.until>time;

  // What each car saw this frame, so that every car decides from the same picture of the road.
  // `gate` is the next junction it has yet to enter, `line` the distance from its middle to that junction's stop line,
  // `room` the free road past the junction's exit.
  interface Sense {accel:number; why:string; gate?:Junction; line:number; room:number; claim?:Junction; clear:number}
  const senses=new Map<Driver,Sense>();
  const onLane=new Map<Lane,{car:Driver;s:number}[]>();

  function sense(car:Driver,dt:number,view:Observer,walkers:readonly Pedestrian[]):Sense {
    const lane=car.lane, d=dimensions[car.type], half=d.length*.5, v=car.speed;
    const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw);
    const v0=Math.max(.5,car.cruise*lane.limit), a=car.chase?5.5:accelerate, creeping=car.creep>time;
    const result:Sense={accel:a*(1-(v/v0)**4),why:"free",line:Infinity,room:Infinity,clear:Infinity};
    // Intelligent Driver Model against one obstacle: `gap` from the front bumper, `lead` its speed along the path.
    function follow(gap:number,lead:number,why:string) {
      if(why!=="line")result.clear=Math.min(result.clear,gap);
      if(creeping && (why==="line" || why==="cross"&&gap>3))return;
      const s=Math.max(.1,gap),want=standstill+Math.max(0,v*headway+v*(v-lead)/(2*Math.sqrt(a*comfort)));
      const accel=a*(1-(v/v0)**4-(want/s)**2);
      if(accel<result.accel){result.accel=accel;result.why=why;}
    }
    // Something in a box ahead of the car's heading: `width` is the lateral reach, `extent` its half depth.
    function ahead(x:number,z:number,width:number,extent:number,lead:number,why:string,behind=-.35) {
      const dx=x-car.x,dz=z-car.z,along=dx*fx+dz*fz;
      if(along<behind || along>25 || Math.abs(dx*fz-dz*fx)>width)return;
      follow(along-half-extent-.9,lead,why);
    }
    for(const other of cars) {
      if(other===car || Math.abs(other.y-car.y)>2.6)continue;
      if((other.x-car.x)**2+(other.z-car.z)**2>625)continue;
      const rel=other.yaw-car.yaw,aligned=Math.cos(rel),o=dimensions[other.type];
      const c=Math.abs(aligned),s=Math.abs(Math.sin(rel));
      if(aligned>.38 && !other.seized)ahead(other.x,other.z,(d.width+o.width)*.49,o.length*.5,other.speed*aligned,"car",0);
      else if(other.seized)ahead(other.x,other.z,d.width*.5+.3+o.length*.5*s+o.width*.5*c,o.length*.5*c+o.width*.5*s,0,"car");
      else if(aligned>-.6 && inside(other) && (!inside(car) || outranks(other,car) || !sees(other,car))) {
        // Crossing at a junction. A car inside it (past its stop line or in its turn) goes before one that is not,
        // and between two inside the one that has waited longer goes first, unless the other cannot see this one.
        ahead(other.x,other.z,d.width*.5+.3+o.length*.5*s+o.width*.5*c,o.length*.5*c+o.width*.5*s,0,"cross");
      }
    }
    // Along the planned path: whoever is on the lanes and turns ahead, the next junction to enter and the room past it.
    const look=Math.max(30,3*v);
    let base=-car.distance,l=lane,t=car.turn,k=0,exit=0;
    for(let steps=0;steps<40;steps++) {
      const list=onLane.get(l)??[];
      for(const {car:other,s} of list) {
        const along=base+s,oh=dimensions[other.type].length*.5;
        if(other===car || along<=0)continue;
        // A car turning off another way is gone once its middle is past the start of its turn.
        if(s>l.length && t && other.turn && other.turn.next!==t.next && s-l.length>oh)continue;
        follow(along-half-oh,other.speed,"car");
        if(result.gate)result.room=Math.min(result.room,along-oh-exit);
      }
      if(!t)break;
      const junction=l.end;
      if(junction.arms.size>2 && !(l===lane&&inTurn(car)) && !car.leases.includes(junction)) {
        if(!result.gate) {
          result.gate=junction;result.line=base+lineOf(l);exit=base+l.length+t.length;
          for(const {car:other,s} of list) {
            const along=base+s,oh=dimensions[other.type].length*.5;
            if(other===car || along<=0 || along+oh<=base+l.length)continue;
            if(t && other.turn && other.turn.next!==t.next && s-l.length>oh)continue;
            result.room=Math.min(result.room,along-oh-exit);
          }
        } else if(held(junction,car)) {
          // A junction further on that someone else holds: stop at its line, which also ends the room.
          follow(base+lineOf(l)-half+standstill,0,"line");
          result.room=Math.min(result.room,base+lineOf(l)-exit);
        }
      }
      base+=l.length+t.length;
      if(base>look && (!result.gate || base>exit+d.length+4))break;
      l=t.next;t=planned(car,k++,l);
    }
    for(const walker of walkers) {
      if(Math.abs(walker.y-car.y)>1.8 || Math.abs(walker.x-car.x)>25 || Math.abs(walker.z-car.z)>25)continue;
      ahead(walker.x,walker.z,d.width*.5+.35,.3,0,"walker");
    }
    // A responder does not yield to the player, but it stops for the player's car standing still rather than ram it.
    if((!car.chase || (view.speedKmh??0)<standing) && Math.abs(surface.groundHeight(view.x,view.z)-car.y)<2.6) {
      if(!car.chase && view.mode!=="drive")ahead(view.x,view.z,1.16,.31,0,"player");
      const carX=view.carX??(view.mode==="drive"?view.x:undefined);
      const carZ=view.carZ??view.z;
      if(carX!==undefined) {
        const rel=(view.carHeading??view.heading??0)-car.yaw;
        ahead(carX,carZ,.77+.84*Math.abs(Math.cos(rel))+1.96*Math.abs(Math.sin(rel)),1.97,0,"player");
      }
    }
    const startGap=grid.gap(car);
    if(startGap<35)follow(startGap,0,"race");
    // Speed caps: the corner ahead, a responder pulling up short of its target, a creep past a stall.
    const end=lane.length-car.distance;
    let limit=Infinity;
    if(end<17 && car.turn) {
      const next=car.turn.next,corner=2.8+8.5*Math.max(0,lane.dx*next.dx+lane.dz*next.dz);
      limit=Math.sqrt(corner*corner+7*Math.max(0,end-1.0));
    }
    if(car.chase && Math.hypot(car.chase.x-car.x,car.chase.z-car.z)<14)limit=0;
    if(creeping)limit=Math.min(limit,2);
    if(limit<Infinity && (limit-v)/dt<result.accel){result.accel=(limit-v)/dt;result.why=limit?"corner":"stop";}
    // A car asks for the junction once it is within braking distance of the line and the exit has room for it.
    if(result.gate && result.line-half<window(v) && result.room>=d.length+2)result.claim=result.gate;
    return result;
  }
  /** How far short of the stop line a car at speed `v` asks for the junction: about its braking distance. */
  const window=(v:number)=>clamp(v*v/6+2,4,16);
  /** In the junction: in its turn, or with its front past the stop line. */
  const inside=(c:Driver)=>inTurn(c) || c.lane.end.arms.size>2 && c.distance+dimensions[c.type].length*.5>lineOf(c.lane)+.5;
  /** Priority between two cars inside a junction: the one that has waited longer, then the lower id. */
  function outranks(a:Driver,b:Driver){return a.waited>b.waited||a.waited===b.waited&&a.id<b.id;}
  /** Whether `other` lies in the box ahead of `car` that its crossing check looks in. */
  function sees(car:Driver,other:Driver){
    const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw),dx=other.x-car.x,dz=other.z-car.z,along=dx*fx+dz*fz;
    const rel=other.yaw-car.yaw,c=Math.abs(Math.cos(rel)),s=Math.abs(Math.sin(rel)),o=dimensions[other.type];
    return along>=-.35 && along<=25 && Math.abs(dx*fz-dz*fx)<=dimensions[car.type].width*.5+.3+o.length*.5*s+o.width*.5*c;
  }

  function inView(car:Driver){return inSight(car.x,car.z);}

  function act(car:Driver,dt:number,seen:Sense,granted:boolean) {
    const lane=car.lane,d=dimensions[car.type],half=d.length*.5;
    let accel=seen.accel,why=seen.why;
    const gate=seen.gate;
    if(gate && granted){gate.owner=car.id;car.leases.push(gate);}
    // Short of a junction it does not hold: stop with the front at the line.
    else if(gate && !(car.creep>time) && (held(gate,car) || seen.line-half<window(car.speed) || seen.room<d.length+2)) {
      const v=car.speed,a=car.chase?5.5:accelerate,v0=Math.max(.5,car.cruise*lane.limit);
      const s=Math.max(.1,seen.line-half+standstill),want=standstill+Math.max(0,v*headway+v*v/(2*Math.sqrt(a*comfort)));
      const stop=a*(1-(v/v0)**4-(want/s)**2);
      if(stop<accel){accel=stop;why="line";}
    }
    // Keep each lease while the junction is ahead or underfoot, until the tail has cleared it.
    for(let i=car.leases.length-1;i>=0;i--){
      const junction=car.leases[i];
      if(junction===lane.end || junction===lane.start&&car.distance<half+.5 || car.turn?.next.end===junction || car.ahead.some(t=>t.next.end===junction))junction.until=time+.3;
      else {release(car,junction);car.leases.splice(i,1);}
    }
    // Watchdog for a car held up too long by the queue or a junction.
    if(!car.chase){
      if(car.speed<.4)car.stalled+=dt;else{car.stalled=0;car.rerouted=false;}
      if(car.stalled>patience && car.creep<=time && (why==="line"||why==="cross") && seen.clear>3)car.creep=time+4;
      if(car.stalled>reroute && !car.rerouted){
        car.rerouted=true;
        if(!inTurn(car) && car.turn && !car.leases.length){
          for(let i=0;i<4;i++){
            const other=planTurn(lane,random,long(car.type));
            if(other && other.next!==car.turn.next){car.turn=other;car.ahead.length=0;break;}
          }
        } else car.ahead.length=0;
      }
      if(car.stalled>retire && !inView(car)){car.done=true;retired++;return;}
    }
    const turn=car.turn;
    const remaining=lane.length-car.distance;
    const turnDirection=turn?lane.dx*turn.next.dz-lane.dz*turn.next.dx:0;
    const blink=remaining<Math.max(14,car.speed*2) && Math.abs(turnDirection)>.32 && lane.end.arms.size>2;
    car.signal=blink && (time+.13*car.id)%.94<.48?Math.sign(turnDirection):0;
    car.flash=car.chase?1+Math.floor(time*5+car.id)%2:0;
    const previous=car.speed,oldYaw=car.yaw;
    car.speed=Math.max(0,car.speed+Math.max(-hardest,accel)*dt);
    if(why==="race")car.speed=Math.min(car.speed,Math.max(0,grid.gap(car)-.25)/dt);
    if(car.speed<.4)car.waited+=dt;
    car.braking=previous>car.speed+.025 || car.speed<.4;
    let distance=car.distance+car.speed*dt;
    while(distance>=car.lane.length+(car.turn?.length??0)) {
      if(!car.turn){car.done=true;return;}
      distance-=car.lane.length+car.turn.length;
      const next=car.turn.next;
      if(car.lane.end.arms.size>2 || car.lane.road.id!==next.road.id)turns++;
      car.lane=next;car.waited=0;
      // A responder decides each turn as it reaches it, toward wherever its target is now.
      if(car.chase)car.ahead.length=0;
      car.turn=car.ahead.shift()??planTurn(next,random,long(car.type),car.chase);
    }
    car.distance=distance;pose(car);
    const rate=Math.atan2(Math.sin(car.yaw-oldYaw),Math.cos(car.yaw-oldYaw))/dt;
    const response=1-Math.exp(-dt*9);
    car.steer+=(clamp(Math.atan(rate*d.axles/Math.max(1.3,car.speed)),-.58,.58)-car.steer)*response;
    const lean=car.type==="bike"?clamp(Math.atan(rate*car.speed/9.81),-.48,.48):clamp(-rate*car.speed*.009,-.043,.043);
    car.roll+=(lean-car.roll)*response;
    car.wheelAngle=(car.wheelAngle+car.speed*dt/d.radius)%(Math.PI*2);
    if(!surface.canMove(car.x,car.z,.56,true)){
      // A one-way street may put its tagged centreline along a stair apron or a
      // kerb. Use the free carriageway width before retiring a blocked route.
      const move=car.lane.offset+Math.max(.35,Math.min(1.25,car.lane.road.width*.17));
      const x=car.x-Math.cos(car.yaw)*move, z=car.z-Math.sin(car.yaw)*move;
      if(car.lane.road.oneway && surface.canMove(x,z,.56,true)){car.x=x;car.z=z;}
      else car.done=true;
    }
    updateGround(car,dt);
  }

  reset(observer,parked);
  return {group:art.group,reset,reserveStart:grid.sync,
    update(dt:number,view:Observer,walkers:readonly Pedestrian[]=[],eye?:Eye) {
      if(!Number.isFinite(dt)||dt<=0)return;
      const elapsed=Math.min(.12,dt);time+=elapsed;speedKmh=view.speedKmh??0;
      if(eye){
        const e=eye.matrixWorld.elements,length=Math.hypot(e[8],e[10])||1;
        eyeX=eye.position.x;eyeZ=eye.position.z;lookX=-e[8]/length;lookZ=-e[10]/length;
      } else {
        eyeX=view.x;eyeZ=view.z;
        lookX=view.heading===undefined?0:Math.sin(view.heading);lookZ=view.heading===undefined?0:-Math.cos(view.heading);
      }
      onLane.clear();senses.clear();
      for(const car of cars){
        if(car.seized||car.done)continue;
        const list=onLane.get(car.lane)??[];list.push({car,s:car.distance});onLane.set(car.lane,list);
        if(inTurn(car)&&car.turn){const next=onLane.get(car.turn.next)??[];next.push({car,s:car.distance-car.lane.length-car.turn.length});onLane.set(car.turn.next,next);}
      }
      // Everyone senses first, then each free junction goes to the car that has waited longest for it.
      const claims=new Map<Junction,Driver>();
      for(const car of cars){
        if(car.seized||car.done)continue;
        const seen=sense(car,elapsed,view,walkers);senses.set(car,seen);
        const junction=seen.claim;
        if(!junction || held(junction,car))continue;
        const rival=claims.get(junction);
        if(!rival || car.waited>rival.waited || car.waited===rival.waited && seen.line<senses.get(rival)!.line)claims.set(junction,car);
      }
      for(const car of cars){const seen=senses.get(car);if(seen)act(car,elapsed,seen,!!seen.gate&&claims.get(seen.gate)===car);}
      for(let i=cars.length-1;i>=0;i--){
        const car=cars[i],dd=Math.hypot(car.x-view.x,car.z-view.z);
        const clear=clearAheadOn&&dd>clearNear&&dd<clearFar&&forwardCone(car.x,car.z);
        if(car.done||clear||dd>streamRadius(car.x,car.z)+streamSlack){car.done=true;for(const junction of car.leases)release(car,junction);cars.splice(i,1);}
      }
      const moved=Math.hypot(view.x-originX,view.z-originZ);
      if(time>=nextCheck || moved>44){
        if(cars.length<cap)populate(view,moved>220);
        nextCheck=time+1.25;originX=view.x;originZ=view.z;
      }
      grid.clear();
      art.update([...cars.filter(c=>!c.done),...playerVehicles,...remoteVehicles],{x:eyeX,z:eyeZ});stats();
    },
    /** The cars within reach of a point that are still driving their lanes. */
    playerVehicles,
    /** Cars other players in the room drive, drawn with the traffic. */
    remoteVehicles,
    vehiclesNear(x:number,z:number,r:number):TrafficCar[]{return cars.filter(c=>!c.done && Math.hypot(c.x-x,c.z-z)<r);},
    near(x:number,z:number,radius:number):TrafficCar[] {return cars.filter(c=>!c.seized&&!c.done&&(c.x-x)**2+(c.z-z)**2<radius*radius);},
    /**
     * Send a vehicle toward a point: it joins a lane some way off and heads there until recalled. `target` is kept
     * by reference, so the caller can move it. Returns nothing if no clear lane was found this time.
     */
    dispatch(type:BodyType,target:{x:number;z:number},nearest=75,farthest=190):TrafficCar|undefined {
      const lanes=network.nearby(target.x,target.z,farthest).filter(l=>l.length>8&&l.end.exits.length&&l.road.kind!=="service");
      for(let tries=0;tries<12&&lanes.length;tries++){
        const lane=lanes[Math.floor(random()*lanes.length)],d=(.15+.7*random())*lane.length;
        const x=lane.x+lane.dx*d,z=lane.z+lane.dz*d,away=Math.hypot(x-target.x,z-target.z);
        if(away<nearest||away>farthest||cars.some(c=>Math.hypot(c.x-x,c.z-z)<dimensions[type].length+6)||!surface.canMove(x,z,.82,true))continue;
        const car:Driver={id:nextId++,lane,distance:d,turn:planTurn(lane,random,false,target),speed:lane.limit,cruise:type==="tanque"?1.1:type==="bombeiro"?1.5:2.1,
          done:false,x,y:0,z,yaw:0,pitch:0,roll:0,steer:0,wheelAngle:0,signal:0,badge:0,type,taxi:false,paint:trafficPaint(0,type,false),braking:false,chase:target,
          ahead:[],waited:0,stalled:0,creep:0,rerouted:false,leases:[]};
        pose(car);car.y=surface.groundHeight(car.x,car.z);cars.push(car);
        return car;
      }
    },
    /** End a call: the vehicle goes back to driving like anyone else and leaves with the rest of the traffic. */
    recall(car:TrafficCar){car.chase=undefined;car.flash=0;(car as Driver).cruise=.8;},
    // ponytail: the classic graph (?traffic=classic, for comparison) does not panic.
    panic(_x:number,_z:number,_radius:number,_seconds:number):TrafficCar[]{return [];},
    /** Take a car out of its lane and stop it, so the traffic behind stops for the wreck. The caller now sets its pose each frame, and marks it done to retire it. */
    seize(car:TrafficCar){car.seized=true;car.speed=0;car.braking=false;car.signal=0;},
    /** Take a car off the road for good, such as a wreck that has been left behind. */
    retire(car:TrafficCar){car.done=true;},
    /**
     * Hand a seized car back to its driver where it came to rest, on the nearest lane running its way. It starts
     * from a stop, and a responder knocked off its call drives on as ordinary traffic. Returns false, leaving it
     * seized, when no lane is close enough or the spot on it is taken.
     */
    release(car:TrafficCar,at:{x:number;y:number;z:number;yaw:number}):boolean {
      const c=car as Driver,fx=Math.sin(at.yaw),fz=-Math.cos(at.yaw);
      let best:{lane:Lane;d:number;off:number}|undefined;
      for(const lane of network.nearby(at.x,at.z,rejoinReach+1)){
        if(!lane.end.exits.length || lane.dx*fx+lane.dz*fz<Math.cos(rejoinYaw))continue;
        const rx=at.x-lane.x,rz=at.z-lane.z,d=rx*lane.dx+rz*lane.dz,off=Math.abs(rx*lane.dz-rz*lane.dx);
        if(d<0 || d>lane.length || off>rejoinReach || best&&off>=best.off)continue;
        if(Math.abs(surface.groundHeight(at.x,at.z,at.y)-at.y)>1.5)continue;
        best={lane,d,off};
      }
      if(!best)return false;
      const x=best.lane.x+best.lane.dx*best.d,z=best.lane.z+best.lane.dz*best.d,half=dimensions[c.type].length*.5;
      if(cars.some(o=>o!==c && !o.done && Math.abs(o.y-at.y)<2.6 && Math.hypot(o.x-x,o.z-z)<half+dimensions[o.type].length*.5+1))return false;
      for(const junction of c.leases)release(c,junction);
      Object.assign(c,{lane:best.lane,distance:best.d,turn:planTurn(best.lane,random,long(c.type)),ahead:[],leases:[],speed:0,seized:false,
        waited:0,stalled:0,creep:0,rerouted:false,roll:0});
      if(c.chase){c.chase=undefined;c.flash=0;c.cruise=.8;}
      pose(c);updateGround(c,0);
      return true;
    },
    /** What the physics world did to traffic cars, newest last. Whoever reads it takes the entries; it keeps at most 32. */
    events:[] as TrafficEvent[],
    blocks(x:number,z:number,radius:number) {
      for(const c of cars){
        if(c.done)continue;
        const dx=x-c.x,dz=z-c.z;
        if(dx*dx+dz*dz>(dimensions[c.type].length*.5+.7+radius)**2)continue;
        if(Math.abs(surface.groundHeight(x,z)-c.y)>2.65)continue;
        const fx=Math.sin(c.yaw),fz=-Math.cos(c.yaw);
        const gapX=Math.max(0,Math.abs(dx*fz-dz*fx)-dimensions[c.type].width*.475);
        const gapZ=Math.max(0,Math.abs(dx*fx+dz*fz)-dimensions[c.type].length*.48);
        if(gapX*gapX+gapZ*gapZ<radius*radius)return true;
      }
      return false;
    },
    /** saidafrente cheat: toggle (or set) whether ambient traffic is kept out of the forward view cone. Returns the new state. */
    clearTheWay(on?:boolean){clearAheadOn=on??!clearAheadOn;return clearAheadOn;},
    dispose(){cars.length=0;art.dispose();},
  };
}

// ---- Traffic on the compiled lane graph ----

// A lane at least this long lets a car pick a movement another lane of its road makes and change lanes to reach it;
// on a shorter one it takes a movement its own lane makes. A movement onto a shorter lane is judged together with the
// movements that lane leads to, so a slip or a crossover between carriageways is taken about as often as its turn.
const changeRoom=30;
// A lane change takes this many metres, or this many seconds of travel when that is longer, and starts only above
// this speed in m/s: a car never slides sideways from a stop.
const changeSpan=12,changeTime=2.5,changeFrom=3;
// Seconds between a car's looks at the lanes beside it.
const weighEvery=.5;
// Sideways acceleration in m/s² a driver takes a connector's bend at.
const cornerGrip=2.2;
// Responders on a call drive through a red light, at no more than this speed in m/s.
const chaseRed=6;
// Metres short of a stop line a car aims its front at, so the model's last creep never takes it over.
const stopShort=.4;
// Seconds into an amber light it still sees itself clearing the line, deciding at amber whether to go.
const amberGrace=.4;
// A car does not spawn within this many metres of the end of its lane.
const spawnLine=6;
// Ordinary turn weights by connector turn (through, right, left, U, join, dead end, edge of the map).
const turnWeight=[1.78,.5,.5,.05,1.78,.38,.38];
// A connector turning a car through more than this many radians is a U-turn, whatever the compiler called it.
const uBend=2.62;
// Metres a car keeps beside a standing obstacle (the player, their car, a walker, a seized car), beyond both half widths.
const clearance=.45;
// Half length and half width in metres of the player's car as traffic keeps clear of it: the largest race car
// (src/drive/cars.ts, 5.0 by 2.1 m).
const raceCarHalf=[2.5,1.05];
// Metres ahead along its path, and the step, at which a car looks for standing obstacles.
const obstacleLook=25,obstacleStep=.5;
// Metres of free exit lane a car needs past an intersection beyond its own length before it enters: no box blocking.
const exitSpare=2;
// Metres between two lanes' centre lines, outside any intersection, at which two of the widest vehicles on them would
// touch: where the lane data runs a slip lane over a carriageway lane, a car on one takes the other's room past the
// intersection.
const crossGap=2.6;
// Seconds stopped at its line on a green with its exit full before it takes another movement its lane makes.
const jamTurn=20;
// Seconds waiting at a line for a gap, after which a driver accepts this share of the critical gap.
const gapPatience=8,gapRelaxed=.6;
// A car asks for the intersection ahead within its braking distance plus this many seconds of travel and metres.
const askTime=2,askSpare=8;
const smooth=(u:number)=>u*u*(3-2*u);

interface Rider extends TrafficPose {
  id:number; lane:number; distance:number; speed:number; cruise:number; done:boolean;
  /** The connector at the end of the lane, or -1 when the car leaves the map at the lane's end. */
  turn:number;
  /** The connectors planned after `turn`, as far as the leader search has looked. */
  ahead:number[];
  seized?:boolean; chase?:{x:number;z:number};
  /** Clock time until which the driver is fleeing; an abandoned car stands where its driver left it. */
  fright?:number; abandoned?:boolean;
  waited:number; stalled:number; rerouted:boolean;
  /** The connectors whose conflict zones it holds, nearest first: its next movement, and the one after it when the
   * lane between them is too short to wait on. Held until its tail is out of each. */
  commits:number[];
  /** A lane change under way: the lane it left, the change's length and the metres still to go. */
  change?:{from:number;span:number;left:number};
  /** The lane at whose stop sign it has come to a halt. */
  halted:number;
  /** The lane and the clock time of the amber it last decided on, and whether it goes. */
  amber:number; amberAt:number; amberGo:boolean;
  /** Stopped for a red light, or queued behind a car that is: the watchdog leaves it alone. */
  excused:boolean;
  /** Seconds stopped at its line on a green with no room past the intersection, and seconds waiting there for a gap. */
  jammed:number; queued:number;
  /** When it next weighs a lane change, and its acceleration last frame. */
  weigh:number; accel:number;
  /** What its speed answered to last frame, the car it followed and the gap to what held it, for review. */
  why:string; leader:number; gap:number;
}
/** The next intersection a car has not reserved: its approach lane, connector and the movements after it. */
interface Gate {inter:number; lane:number; conn:number; signal:boolean;
  /** Metres from the car's middle to the stop line. */
  line:number;
  /** The planned movements after this one, -1 when none. */
  after:number; then:number}
interface LaneSense {accel:number; why:string; leader?:Rider; gate?:Gate; gap:number}
/** Something standing that traffic must never push: the player, their car, a walker, a seized car. */
interface Obstacle {x:number; y:number; z:number; fx:number; fz:number; hl:number; hw:number; why:string;
  /** Responders on a call stop for it too. */
  chase:boolean}
/** A car's request for the conflict zones of the movement ahead, and the one after when it cannot wait between. */
interface Ask {car:Rider; gate:Gate; conns:number[]; rank:number; fx:number; fz:number;
  /** It can no longer stop before the line: it goes whatever is there, and the zones it crosses are its. */
  forced:boolean}

function createLaneTraffic(geography:Geography,surface:DrivingSurface,observer:WorldPose,parked?:WorldPose) {
  const playerVehicles:TrafficPose[]=[],remoteVehicles:TrafficPose[]=[];
  const art=createTrafficArt(cap+64);
  const cars:Rider[]=[];
  const grid=createRaceStartClosure(cars);
  let state=1,nextId=0,time=0,nextCheck=0,turns=0,retired=0,leftMap=0;
  let originX=Infinity,originZ=Infinity,eyeX=observer.x,eyeZ=observer.z,lookX=0,lookZ=0,speedKmh=0,clearAheadOn=false;
  let graph:LaneGraph|undefined,control:Control|undefined,height:LaneHeight|undefined,zones:Zones|undefined;
  let pending:[WorldPose,WorldPose|undefined]|undefined=[observer,parked];
  // Filled once the graph is in.
  let L:LaneGraph["lanes"],C:LaneGraph["connectors"],K:LaneGraph["links"];
  let roads:(Road|undefined)[]=[],spawnLanes:number[]=[],bounds=new Float32Array(0),clashes=new Set<number>(),corners=new Float32Array(0);
  // The connectors into each lane: intoList[intoStart[lane]] up to intoList[intoStart[lane+1]].
  let intoStart=new Uint32Array(0),intoList=new Uint32Array(0);
  let EDGE=6,STOP=2,controls:Record<string,number>={},turnKinds:Record<string,number>={};
  function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
  function inSight(x:number,z:number){
    const dx=x-eyeX,dz=z-eyeZ,d=Math.hypot(dx,dz);
    return d<sight && (!lookX&&!lookZ || dx*lookX+dz*lookZ>.5*d);
  }
  /** How far ambient traffic is kept in the bearing of (x,z) from the camera. At speed it is a travel-biased ellipse —
   * far ahead of the heading, short behind — easing in from `streamBase` as the player passes `streamFrom` km/h, so the
   * fixed car budget renders where a fast driver is looking. Below that speed, or on foot, it is the plain `streamBase`. */
  function streamRadius(x:number,z:number){
    const bias=clamp((speedKmh-streamFrom)/(streamFull-streamFrom),0,1);
    if(!bias||(!lookX&&!lookZ))return streamBase;
    const dx=x-eyeX,dz=z-eyeZ,d=Math.hypot(dx,dz);
    const f=d<1e-3?1:(dx*lookX+dz*lookZ)/d;
    const ellipse=streamBehind+(streamAhead-streamBehind)*(f*.5+.5);
    return streamBase+(ellipse-streamBase)*bias;
  }
  /** Whether a spawn point is too visible to appear at. The near view cone always blocks it; at speed the forward cone
   * blocks it out to `streamHideFrac` of the forward reach, so fast highway traffic enters view far off, not mid-screen. */
  function spawnBlocked(x:number,z:number){
    if(inSight(x,z))return true;
    if(!lookX&&!lookZ)return false;
    const dx=x-eyeX,dz=z-eyeZ,d=Math.hypot(dx,dz);
    if(d<1e-3)return true;
    const f=(dx*lookX+dz*lookZ)/d;
    const bias=clamp((speedKmh-streamFrom)/(streamFull-streamFrom),0,1);
    return f>.5 && d<sight+(streamAhead*streamHideFrac-sight)*bias;
  }
  /** Whether a point lies in the player's forward view cone — the region the saidafrente cheat keeps clear. */
  function forwardCone(x:number,z:number){
    if(!lookX&&!lookZ)return false;
    const dx=x-eyeX,dz=z-eyeZ,d=Math.hypot(dx,dz);
    return d>1e-3 && (dx*lookX+dz*lookZ)/d>clearCone;
  }

  function setup(g:LaneGraph){
    // Stop signs the city-walks bake stood where no control is mapped: their approaches stop, where lanes.bin still
    // ends the approach at the stop line the sign was placed by and still gives it way (yield or right), never a major.
    for(const [a,x,z] of stopSigns as number[][]){
      const lane=g.links.firstLane[g.approaches.link[a]],e=g.lanes.pointStart[lane+1]-1,was=g.approaches.control[a];
      if(a<g.approaches.link.length&&(was===g.header.controls.yield||was===g.header.controls.right)&&
        Math.round(g.points[e*2]*10)===x&&Math.round(g.points[e*2+1]*10)===z)g.approaches.control[a]=g.header.controls.stop;
    }
    graph=g;control=createControl(g);live.control=control;zones=createZones(g);
    L=g.lanes;C=g.connectors;K=g.links;EDGE=g.header.turns.edge;STOP=g.header.controls.stop;controls=g.header.controls;turnKinds=g.header.turns;
    const byId=new Map(geography.roads.map(r=>[r.id,r]));
    roads=g.header.roads.map(id=>byId.get(id));
    if(geography.grade&&geography.streetHeight&&geography.terrainHeight)height=regionLaneHeight(geography as Region,g);
    bounds=new Float32Array(g.count*4);
    for(let l=0;l<g.count;l++){
      let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
      for(let k=L.pointStart[l];k<L.pointStart[l+1];k++){const x=g.points[k*2],z=g.points[k*2+1];x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}
      bounds.set([x0,z0,x1,z1],l*4);
      if(L.spawn[l]&&L.length[l]>=4)spawnLanes.push(l);
    }
    const n=C.from.length;
    for(let k=0;k<g.conflicts.a.length;k++){clashes.add(g.conflicts.a[k]*n+g.conflicts.b[k]);clashes.add(g.conflicts.b[k]*n+g.conflicts.a[k]);}
    corners=new Float32Array(n).fill(-1);
    intoStart=new Uint32Array(g.count+1);intoList=new Uint32Array(n);
    for(let c=0;c<n;c++)intoStart[C.to[c]+1]++;
    for(let l=0;l<g.count;l++)intoStart[l+1]+=intoStart[l];
    const fill=intoStart.slice(0,g.count);
    for(let c=0;c<n;c++)intoList[fill[C.to[c]]++]=c;
  }
  const roadOf=(lane:number)=>roads[K.road[L.link[lane]]];
  const limitOf=(lane:number)=>K.speed[L.link[lane]];
  /** How far a point is from the box round a lane. */
  const reach=(lane:number,x:number,z:number)=>Math.hypot(Math.max(0,bounds[lane*4]-x,x-bounds[lane*4+2]),Math.max(0,bounds[lane*4+1]-z,z-bounds[lane*4+3]));
  const inTurn=(c:Rider)=>c.turn>=0&&c.distance>L.length[c.lane];
  const atJunction=(c:Rider)=>c.turn>=0&&C.inter[c.turn]>=0;
  const v0Of=(c:Rider)=>Math.max(.5,c.cruise*limitOf(c.lane)*((c.fright??-1)>time?1.6:1));
  /** A responder, or a driver fleeing something frightening: it runs lights and stop signs and drives hard. */
  const bold=(c:Rider)=>!!c.chase||(c.fright??-1)>time;
  const accelOf=(c:Rider)=>bold(c)?IDM.chaseAccelerate:IDM.accelerate;
  /** Unit heading at the start (end=false) or end of a lane. */
  function laneHeading(lane:number,end:boolean){
    const p=graph!.points,k=end?L.pointStart[lane+1]-2:L.pointStart[lane];
    const dx=p[k*2+2]-p[k*2],dz=p[k*2+3]-p[k*2+1],d=Math.hypot(dx,dz)||1;
    return {dx:dx/d,dz:dz/d};
  }
  /** How far a connector turns a car, in radians. */
  function bend(c:number){
    const a=laneHeading(C.from[c],true),b=laneHeading(C.to[c],false);
    return Math.acos(clamp(a.dx*b.dx+a.dz*b.dz,-1,1));
  }
  /** The speed a connector's bend allows, from the turn it makes over its length. */
  function cornerSpeed(c:number){
    if(corners[c]<0)corners[c]=Math.sqrt(cornerGrip*Math.max(1,C.length[c])/Math.max(.05,bend(c)));
    return corners[c];
  }
  const light=(lane:number)=>control!.laneLight(lane,live.clock);

  /** The next movement from a lane: through more often than a turn, along the same named road, rarely into a
   * service road. On a lane long enough to change lanes it may be one another lane of the road makes; `strict`
   * keeps to the lane's own. A responder takes the movement that points most nearly at its target. */
  function choose(car:Pick<Rider,"type"|"chase">,lane:number,strict:boolean):number {
    const link=L.link[lane],first=K.firstLane[link],n=K.lanes[link],here=roadOf(lane);
    const wide=!strict&&n>1&&L.length[lane]>=changeRoom;
    let options:number[]=[];
    for(let j=wide?first:lane;j<(wide?first+n:lane+1);j++)for(const c of graph!.next(j))if(graph!.routable(c))options.push(c);
    if(!options.length)return -1;
    if(long(car.type)){const big=options.filter(c=>{const r=roadOf(C.to[c]);return r&&busRoad({road:r} as Lane)&&C.turn[c]!==3;});if(big.length)options=big;}
    // A movement onto a road is worth the same however many lanes lead to it.
    const share=new Map<number,number>();
    for(const c of options){const k=L.link[C.to[c]];share.set(k,(share.get(k)??0)+1);}
    const end=graph!.lanePoint(lane,L.length[lane]);
    const kind=(c:number)=>bend(c)>uBend?3:C.turn[c];
    const weights=options.map(c=>{
      const to=roadOf(C.to[c]);
      let w:number;
      if(car.chase){
        const far=graph!.lanePoint(C.to[c],L.length[C.to[c]]),ex=far.x-end.x,ez=far.z-end.z,tx=car.chase.x-end.x,tz=car.chase.z-end.z;
        w=Math.exp(5*(ex*tx+ez*tz)/((Math.hypot(ex,ez)*Math.hypot(tx,tz))||1))*(C.turn[c]===EDGE?.01:1);
      } else {
        const k=kind(c),short=L.length[C.to[c]]<changeRoom;
        w=(turnWeight[k]??.5)*(to?.kind==="service"&&here?.kind!=="service"?.23:1)+(k!==3&&!short&&here?.name&&here.name===to?.name?1:0);
        if(short){
          const onward=[...graph!.next(C.to[c])].filter(o=>graph!.routable(o));
          if(onward.length)w*=onward.reduce((sum,o)=>sum+(turnWeight[kind(o)]??.5),0)/onward.length/turnWeight[0];
        }
      }
      return w/share.get(L.link[C.to[c]])!;
    });
    let sample=random()*weights.reduce((a,b)=>a+b,0),i=0;
    while(i<weights.length-1&&sample>weights[i])sample-=weights[i++];
    // Onto that road from the lane nearest the car's own.
    const onto=L.link[C.to[options[i]]];
    let best=options[i],cost=Infinity;
    for(const c of options){
      if(L.link[C.to[c]]!==onto)continue;
      const k=Math.abs(L.index[C.from[c]]-L.index[lane])*10+Math.abs(L.index[C.to[c]]-L.index[C.from[c]])+random()*.5;
      if(k<cost){cost=k;best=c;}
    }
    return best;
  }
  function planned(car:Rider,k:number,from:number){
    if(k<car.ahead.length)return car.ahead[k];
    const t=choose(car,from,false);
    if(t>=0)car.ahead.push(t);
    return t;
  }
  /** A new plan from here: it gives up any zones it had reserved and not yet reached. */
  function replan(car:Rider,turn:number){car.turn=turn;car.ahead.length=0;car.commits.length=0;}
  /** After a lane change: the same road from the new lane, when the new lane has a movement onto it. */
  function retarget(car:Rider){
    if(car.turn<0||C.from[car.turn]===car.lane)return;
    const onto=L.link[C.to[car.turn]];
    for(const c of graph!.next(car.lane))if(graph!.routable(c)&&L.link[C.to[c]]===onto){replan(car,c);return;}
  }

  /** A point s metres along lane `to` on a change from lane `from` that has `left` of its `span` metres to go with the
   * car's middle at `base` on `to`. */
  function blendAt(to:number,from:number,base:number,left:number,span:number,s:number){
    const len=L.length[to],lf=L.length[from];
    const p=graph!.lanePoint(to,clamp(s,0,len)),q=graph!.lanePoint(from,clamp(s*lf/len,0,lf));
    const k=smooth(clamp(1-(left-(s-base))/span,0,1));
    return {x:q.x+(p.x-q.x)*k,z:q.z+(p.z-q.z)*k};
  }
  const blended=(car:Rider,s:number)=>blendAt(car.lane,car.change!.from,car.distance,car.change!.left,car.change!.span,s);
  /** The point of a car's path `ahead` metres past its middle: along its lane (blended while changing), through its
   * connector and on along the lane after. */
  function pathPoint(car:Rider,ahead:number){
    const len=L.length[car.lane];
    let s=car.distance+ahead;
    if(s<=len||car.turn<0)return car.change?blended(car,Math.min(s,len)):graph!.lanePoint(car.lane,Math.min(s,len));
    s-=len;
    if(s<=C.length[car.turn])return graph!.connectorPoint(car.turn,s);
    const next=C.to[car.turn];
    return graph!.lanePoint(next,Math.min(s-C.length[car.turn],L.length[next]));
  }
  function pose(car:Rider){
    const len=L.length[car.lane];
    if(car.distance<=len||car.turn<0){
      if(car.change){
        const a=blended(car,car.distance),b=blended(car,car.distance+1);
        car.x=a.x;car.z=a.z;car.yaw=Math.atan2(b.x-a.x,-(b.z-a.z));
      } else {
        const road=long(car.type)?roadOf(car.lane):undefined,s=Math.min(car.distance,len);
        const p=road?graph!.longVehiclePose(car.lane,s,dimensions[car.type],road.width):graph!.lanePoint(car.lane,s);
        car.x=p.x;car.z=p.z;car.yaw=Math.atan2(p.dx,-p.dz);
      }
    } else {
      const c=car.turn,q=car.distance-len,cl=C.length[c],g=graph!;
      const p=g.connectorPoint(c,q),ahead=q+.6<=cl,o=g.connectorPoint(c,ahead?q+.6:Math.max(0,q-.6));
      const dx=(o.x-p.x)*(ahead?1:-1),dz=(o.z-p.z)*(ahead?1:-1);
      car.x=p.x;car.z=p.z;
      if(Math.hypot(dx,dz)>.05)car.yaw=Math.atan2(dx,-dz);
    }
  }
  function updateGround(car:Rider,dt:number){
    const fx=Math.sin(car.yaw)*1.4,fz=-Math.cos(car.yaw)*1.4;
    const a=surface.groundHeight(car.x+fx,car.z+fz,car.y),b=surface.groundHeight(car.x-fx,car.z-fz,car.y);
    car.y=(a+b)*.5;
    const target=clamp(Math.atan2(b-a,2.8),-.38,.38);
    car.pitch+=(target-car.pitch)*(dt?1-Math.exp(-dt*12):1);
  }
  function spawnHeight(lane:number,s:number,x:number,z:number){
    return height?height(lane,x,z,graph!.roadAlong(lane,s)):surface.groundHeight(x,z);
  }
  /** The fastest a car s metres along a lane may go and still stop comfortably for a light ahead that is not green. */
  function stoppable(lane:number,s:number,half:number){
    let v=Infinity;
    const lines=[...(control!.pedLines(lane)??[]).map(p=>({at:p.s,light:control!.pedLight(p.signal,live.clock)}))];
    const end=light(lane);if(end)lines.push({at:L.length[lane],light:end});
    for(const {at,light:l} of lines)if(at>s&&(l.state!==GREEN||l.left<4))v=Math.min(v,Math.sqrt(2*IDM.comfort*Math.max(0,at-s-half-2)));
    return v;
  }
  function makeCar(lane:number,s:number,type:BodyType,taxi:boolean,speed:number,cruise:number,chase?:{x:number;z:number}):Rider {
    const car:Rider={id:nextId++,lane,distance:s,turn:-1,ahead:[],speed,cruise,done:false,x:0,y:0,z:0,yaw:0,pitch:0,roll:0,steer:0,
      wheelAngle:0,signal:0,badge:chase?0:Math.floor(random()*3),type,taxi,paint:chase?trafficPaint(0,type,false):trafficPaint(Math.floor(random()*10000),type,taxi),
      braking:false,chase,waited:0,stalled:0,rerouted:false,commits:[],halted:-1,amber:-1,amberAt:0,amberGo:false,excused:false,
      jammed:0,queued:0,weigh:time+random()*weighEvery,accel:0,why:"free",leader:-1,gap:Infinity};
    car.turn=choose(car,lane,false);
    pose(car);car.y=spawnHeight(lane,s,car.x,car.z);
    return car;
  }

  function populate(view:Observer,first:boolean){
    const options:{lane:number;s:number;x:number;z:number;score:number}[]=[];
    // At speed the budget must land on the road ahead, not on peripheral cars that whip past: rank forward candidates
    // (in the view cone) first and push side/rear ones back. Zero below streamFrom, so city/first-fill are unchanged.
    const bias=clamp(((view.speedKmh??0)-streamFrom)/(streamFull-streamFrom),0,1);
    for(const lane of spawnLanes){
      if(reach(lane,view.x,view.z)>streamAhead)continue;
      const len=L.length[lane],samples=Math.min(6,Math.ceil(len/27));
      for(let i=0;i<samples;i++){
        const s=(.07+random()*.86)*len;
        if(s>len-spawnLine)continue;
        const {x,z}=graph!.lanePoint(lane,s),distance=Math.hypot(x-view.x,z-view.z);
        // After the first fill a car appears only where the player cannot see it arrive.
        if(distance<(first?8:58)||distance>streamRadius(x,z)||!first&&spawnBlocked(x,z)||clearAheadOn&&forwardCone(x,z))continue;
        if(view.carX!==undefined&&Math.hypot(x-view.carX,z-(view.carZ??0))<8)continue;
        // A bias for through streets still leaves traffic in residential lanes.
        let score=distance*(.58+random()*.7)+(roadOf(lane)?.kind==="service"?45:0);
        if(bias>0){const f=((x-view.x)*lookX+(z-view.z)*lookZ)/(distance||1);score*=f>.5?1-.8*bias:1+1.5*bias;}
        options.push({lane,s,x,z,score});
      }
    }
    options.sort((a,b)=>a.score-b.score);
    for(const {lane,s,x,z} of options){
      if(cars.length>=cap)break;
      const road=roadOf(lane);
      // Not on top of a car, nor on its lane within 30 m behind it, where it would arrive with no room to brake.
      if(cars.some(c=>Math.hypot(c.x-x,c.z-z)<4||c.lane===lane&&c.distance-s>-10.5&&c.distance-s<30))continue;
      if(!surface.canMove(x,z,.82,true))continue;
      // Access lanes serve a building or car park. Keep a single arrival in the vicinity.
      if(road?.kind==="service"&&cars.some(c=>roadOf(c.lane)?.kind==="service"&&Math.hypot(c.x-x,c.z-z)<75))continue;
      const bus=!!road&&busRoad({road} as Lane);
      const t=random();
      let type:BodyType=t<.29?"hatch":t<.66?"sedan":t<.8?"bike":"van";
      if(t>.85&&bus&&L.length[lane]>13&&cars.filter(c=>c.type==="bus").length<3)type="bus";
      // About one car in four is something loud: a supercar, a wedge pickup, a lorry on a through road.
      if(type!=="bus"&&random()<.26){
        let pick=random()*wildTotal;
        const wild=wildMix.find(([,n])=>(pick-=n)<0)![0];
        if(!lorry(wild)||(bus&&L.length[lane]>20&&cars.filter(c=>lorry(c.type)).length<3))type=wild;
      }
      if(long(type)&&cars.some(c=>Math.hypot(c.x-x,c.z-z)<22))continue;
      const taxi=type==="sedan"&&random()<.31,half=dimensions[type].length*.5;
      const speed=Math.min(limitOf(lane)*(.52+.34*random()),stoppable(lane,s,half));
      const cruise=(long(type)?.72:dimensions[type].track?.95:.78)+.35*random();
      cars.push(makeCar(lane,s,type,taxi,speed,cruise));
    }
  }

  function reset(view:WorldPose,parking?:WorldPose){
    if(!graph){pending=[view,parking];return;}
    state=(0x71e35d09^Math.round(view.x*97)^Math.round(view.z*229))>>>0;
    for(const car of cars)car.done=true;
    cars.length=0;turns=nextId=0;time=0;nextCheck=.9;
    originX=view.x;originZ=view.z;
    populate(parking?{...view,carX:parking.x,carZ:parking.z}:view,true);
    for(const car of cars)updateGround(car,0);
    art.update([...cars.filter(c=>!c.done),...playerVehicles,...remoteVehicles],{x:eyeX,z:eyeZ});stats();
  }
  function stats(){
    // How far the live cars reach along / against the heading, and the current streaming limits, for the ?trafficdebug
    // readout. Cheap over <=cap cars; harmless when the overlay is off.
    let aheadMax=0,behindMax=0;
    for(const c of cars){const along=(c.x-eyeX)*lookX+(c.z-eyeZ)*lookZ;if(along>aheadMax)aheadMax=along;else if(-along>behindMax)behindMax=-along;}
    Object.assign(art.group.userData,{activeCars:cars.length,movingCars:cars.filter(v=>v.speed>.4).length,
      buses:cars.filter(v=>v.type==="bus").length,bikes:cars.filter(v=>v.type==="bike").length,taxis:cars.filter(v=>v.taxi).length,
      turns,retired,leftMap,nearest:cars.length?Math.min(...cars.map(c=>Math.hypot(originX-c.x,originZ-c.z))):0,
      streamSpeedKmh:Math.round(speedKmh),reachAhead:Math.round(streamRadius(eyeX+lookX,eyeZ+lookZ)),
      reachBehind:Math.round(streamRadius(eyeX-lookX,eyeZ-lookZ)),aheadMax:Math.round(aheadMax),behindMax:Math.round(behindMax),
      hideAhead:Math.round(sight+(streamAhead*streamHideFrac-sight)*clamp((speedKmh-streamFrom)/(streamFull-streamFrom),0,1))});
  }

  // What every car saw this frame, so that each decides from the same picture of the road.
  const onLane=new Map<number,{car:Rider;s:number}[]>();
  const senses=new Map<Rider,LaneSense>();
  /** Cars holding each connector's conflict zones, and uncommitted cars whose next movement is each connector. */
  const reserved=new Map<number,Rider[]>(),approaching=new Map<number,Rider[]>();
  /** Why each car that asked for an intersection this frame was told to wait ("go" when it was not). */
  const answers=new Map<Rider,string>();
  const obstacles:Obstacle[]=[];
  function outranks(a:Rider,b:Rider){return a.waited>b.waited||a.waited===b.waited&&a.id<b.id;}
  /** Whether `other` is on the lane a car drives or the lane its connector leads to, where it is simply followed. */
  const onPath=(car:Rider,other:Rider)=>other.lane===car.lane||car.turn>=0&&other.lane===C.to[car.turn]||other.turn>=0&&car.lane===C.to[other.turn]||
    !!car.change&&other.lane===car.change.from||!!other.change&&car.lane===other.change.from;
  /** Whether a car `gap` metres short of a light, at speed v, stops for it. At amber it decides once per amber, by
   * whether it can stop at comfortable braking, or cannot clear the line before red; at red it stops unless it cannot. */
  function stopsFor(car:Rider,lane:number,l:Light,gap:number){
    const v=car.speed;
    if(l.state===GREEN)return false;
    if(l.state===RED)return v<1||gap>=v*v/(2*IDM.hardest)-.25;
    const began=live.clock-l.since;
    if(car.amber!==lane||Math.abs(car.amberAt-began)>.5){
      car.amber=lane;car.amberAt=began;
      car.amberGo=gap<=0||v*v/(2*IDM.comfort)>gap&&gap/Math.max(v,.1)<=l.left+amberGrace;
    }
    return !car.amberGo;
  }

  /** Where a car's middle is along its path, in metres past the start of connector c (negative before it), or NaN
   * when c is not its next movement, the one after, or the one it has just come through. */
  function at(car:Rider,c:number){
    if(car.turn===c&&C.from[c]===car.lane)return car.distance-L.length[car.lane];
    if(C.to[c]===car.lane&&car.commits.includes(c))return C.length[c]+car.distance;
    if(car.turn>=0&&car.ahead[0]===c&&C.from[c]===C.to[car.turn])return car.distance-L.length[car.lane]-C.length[car.turn]-L.length[C.from[c]];
    return NaN;
  }
  /** A car `p` metres past the start of connector c, as the zone timing sees it. */
  function mover(car:Rider,p:number,c:number):Mover {
    const v=car.speed,vmax=Math.max(v,Math.min(v0Of(car),cornerSpeed(c)));
    return {at:p,half:dimensions[car.type].length*.5,v,vmax,a:accelOf(car),stuck:v<.5&&car.accel<.1};
  }
  /** Whether every zone the movements cross is free at the times the car would be in it: no car that holds a
   * conflicting zone is in its own at the same time, less a margin. */
  function zonesFree(car:Rider,conns:number[],line:number){
    const Z=zones!;
    let p=-line;
    for(let j=0;j<conns.length;j++){
      const c=conns[j];
      if(j)p-=C.length[conns[j-1]]+L.length[C.from[c]];
      const me=mover(car,p,c);
      for(let k=Z.start[c];k<Z.start[c+1];k++){
        const holders=reserved.get(Z.other[k]);
        if(!holders)continue;
        const mine=during(me,Z.s0[k],Z.s1[k]);
        if(!mine)continue;
        for(const other of holders){
          if(other===car)continue;
          const q=at(other,Z.other[k]);
          if(Number.isNaN(q))continue;
          const theirs=during(mover(other,q,Z.other[k]),Z.o0[k],Z.o1[k]);
          if(theirs&&!apart(mine,theirs))return false;
        }
      }
    }
    return true;
  }
  /** Who has right of way at a car's next intersection: its rank and the heading it arrives on. */
  function priority(car:Rider,gate:Gate){
    const h=laneHeading(gate.lane,true);
    return {rank:rank(control!.control(gate.lane),controls,C.turn[gate.conn],turnKinds,!!car.chase),fx:h.dx,fz:h.dz};
  }
  /** Whether `a` gives way to `b`: b ranks higher, or as high and comes from a's right. */
  const yields=(a:{rank:number;fx:number;fz:number},b:{rank:number;fx:number;fz:number})=>b.rank>a.rank||b.rank===a.rank&&fromRight(a.fx,a.fz,b.fx,b.fz);
  /** Gap acceptance: every uncommitted car with right of way coming to a conflicting connector, and not about to stop
   * at its own red, is at least the critical gap away from the zone. */
  function gapOk(ask:Ask){
    if(ask.car.chase)return true;
    const Z=zones!,relax=ask.car.queued>gapPatience?gapRelaxed:1;
    for(let j=0;j<ask.conns.length;j++){
      const c=ask.conns[j];
      for(let k=Z.start[c];k<Z.start[c+1];k++){
        for(const y of approaching.get(Z.other[k])??[]){
          if(y===ask.car||y.speed<1)continue;
          const g=senses.get(y)!.gate!;
          if(g.signal&&!y.chase&&light(g.lane)!.state!==GREEN)continue;
          if(!yields(ask,priority(y,g)))continue;
          if((g.line+Z.o0[k]-dimensions[y.type].length*.5)/y.speed<CRITICAL_GAP*relax)return false;
        }
      }
    }
    return true;
  }
  /** The point of a lane nearest (x, z): how far along, how far off, and the lane's heading there. */
  function project(lane:number,x:number,z:number){
    const p=graph!.points;
    let best={s:0,off:Infinity,dx:0,dz:0};
    for(let k=L.pointStart[lane];k<L.pointStart[lane+1]-1;k++){
      const ax=p[k*2],az=p[k*2+1],dx=p[k*2+2]-ax,dz=p[k*2+3]-az,n=Math.hypot(dx,dz)||1;
      const t=clamp(((x-ax)*dx+(z-az)*dz)/(n*n),0,1),off=Math.hypot(x-ax-dx*t,z-az-dz*t);
      if(off<best.off)best={s:graph!.along[k]+n*t,off,dx:dx/n,dz:dz/n};
    }
    return best;
  }
  /** Lanes of other roads running the same way that pass within crossGap of a lane outside any intersection: where
   * along this lane they first do, and where along the other they last do. Found once per lane. */
  const crossings=new Map<number,{lane:number;at:number;until:number}[]>();
  function crossers(e:number){
    let list=crossings.get(e);
    if(list)return list;
    list=[];
    const len=L.length[e];
    for(let o=0;o<graph!.count;o++){
      if(L.link[o]===L.link[e]||bounds[o*4]>bounds[e*4+2]+crossGap||bounds[o*4+2]<bounds[e*4]-crossGap||bounds[o*4+1]>bounds[e*4+3]+crossGap||bounds[o*4+3]<bounds[e*4+1]-crossGap)continue;
      let first=Infinity,last=-1;
      for(let s=0;s<=L.length[o];s+=1){
        const p=graph!.lanePoint(o,s),q=project(e,p.x,p.z);
        if(q.s>0&&q.s<len&&q.off<crossGap&&p.dx*q.dx+p.dz*q.dz>.3){first=Math.min(first,q.s);last=s;}
      }
      if(last>=0)list.push({lane:o,at:first,until:last});
    }
    crossings.set(e,list);
    return list;
  }
  /** Free metres on the lane connector c leads to, from its start to the tail of the first car on it. A car on a lane
   * that crosses it, short of the crossing's end, takes the room from where the crossing starts; so do standing
   * obstacles on it. Past an empty lane it goes on through a join (`after`, no intersection). With `promised`, cars
   * already given a movement onto it and not yet there take their share too. */
  function room(car:Rider,c:number,after:number,promised=true,deep=false):number {
    const e=C.to[c],len=L.length[e],w=dimensions[car.type].width*.5;
    let r=len;
    for(const {car:o,s} of onLane.get(e)??[])if(o!==car)r=Math.min(r,s-dimensions[o.type].length*.5);
    if(promised)for(let k=intoStart[e];k<intoStart[e+1];k++)for(const o of reserved.get(intoList[k])??[])
      if(o!==car&&o.lane===C.from[intoList[k]]&&!inTurn(o))r-=dimensions[o.type].length+exitSpare;
    for(const x of crossers(e)){
      for(const {car:o,s} of onLane.get(x.lane)??[])if(o!==car&&s-dimensions[o.type].length*.5<x.until)r=Math.min(r,x.at);
      // Or has already been given a movement onto it, short of getting there.
      for(let k=intoStart[x.lane];k<intoStart[x.lane+1];k++)for(const o of reserved.get(intoList[k])??[])if(o!==car)r=Math.min(r,x.at);
    }
    for(const o of obstacles){
      if(reach(e,o.x,o.z)>3||Math.abs(o.y-car.y)>2.6)continue;
      const q=project(e,o.x,o.z);
      if(q.s>0&&q.off<w+o.hw+clearance)r=Math.min(r,q.s-o.hl);
    }
    if(r>=len&&!deep&&after>=0&&C.inter[after]<0)r=len+C.length[after]+room(car,after,-1,promised,true);
    return r;
  }
  /** What standing obstacle, if any, lies on a connector's path, by its 1 m samples against the obstacle's box. */
  function blocking(car:Rider,c:number){
    const reachOut=dimensions[car.type].width*.5+clearance,len=C.length[c],p0=graph!.connectorPoint(c,0);
    for(const o of obstacles){
      if(Math.abs(o.y-car.y)>2.6||Math.hypot(o.x-p0.x,o.z-p0.z)>len+o.hl+reachOut)continue;
      for(let s=0;s<=len;s++){
        const p=graph!.connectorPoint(c,s),dx=p.x-o.x,dz=p.z-o.z;
        const along=Math.max(0,Math.abs(dx*o.fx+dz*o.fz)-o.hl),across=Math.max(0,Math.abs(dz*o.fx-dx*o.fz)-o.hw);
        if(along*along+across*across<reachOut*reachOut)return o.why;
      }
    }
  }
  /** Whether a car at its line may take its next movement, or why it waits. */
  function grant(ask:Ask):string {
    const {car,gate,conns}=ask,need=dimensions[car.type].length+exitSpare;
    if(!ask.forced){
      for(const c of conns){const o=blocking(car,c);if(o)return o;}
      if(conns.length>1){
        // It cannot wait on the lane between: that lane must be empty and the movement after it open too.
        const e=C.from[conns[1]],l=light(e);
        if(l&&!bold(car)&&(l.state!==GREEN||l.left<4))return "signal";
        if(room(car,conns[0],-1)<L.length[e])return "room";
      }
      if(room(car,conns[conns.length-1],conns.length>1?gate.then:gate.after)<need)return "room";
      if(!gapOk(ask))return "gap";
      if(!zonesFree(car,conns,gate.line))return "zone";
    }
    car.commits=conns.slice();
    for(const c of conns){const list=reserved.get(c);if(list)list.push(car);else reserved.set(c,[car]);}
    return "go";
  }
  /** The request a car makes this frame for its next intersection, if it is near enough and allowed to ask. */
  function asking(car:Rider,seen:LaneSense):Ask|undefined {
    const gate=seen.gate;
    if(!gate)return;
    const v=car.speed,half=dimensions[car.type].length*.5,gap=gate.line-half;
    if(gap>askTime*v+v*v/(2*IDM.comfort)+askSpare)return;
    const forced=v>2&&gap<v*v/(2*IDM.hardest);
    if(!forced){
      // Only the first car waiting on its lane asks.
      for(const {car:o,s} of onLane.get(gate.lane)??[])if(o!==car&&s>car.distance-(gate.lane===car.lane?0:Infinity)&&s<=L.length[gate.lane]&&!o.commits.length)return;
      if(gate.signal&&!bold(car)&&stopsFor(car,gate.lane,light(gate.lane)!,gap))return;
      if(!bold(car)&&control!.control(gate.lane)===STOP&&car.halted!==gate.lane)return;
    }
    // A lane too short to wait on between two intersections: both movements at once.
    const conns=[gate.conn];
    if(gate.after>=0&&C.inter[gate.after]>=0&&L.length[C.to[gate.conn]]<dimensions[car.type].length+exitSpare+stopShort)conns.push(gate.after);
    return {car,gate,conns,forced,...priority(car,gate)};
  }

  /** How far ahead along a lane a car meets a standing obstacle, front bumper to its near side: the car's middle is at
   * s on lane `lane`, changing from lane `from` with `left` of `span` metres to go. Infinity when the obstacle stays
   * clear of the path; NaN when it lies past the lane's end, for the box ahead to judge. */
  function sweep(car:Rider,o:Obstacle,lane:number,s:number,from:number,left:number,span:number){
    const len=L.length[lane],d=dimensions[car.type],half=d.length*.5;
    const q=project(lane,o.x,o.z);
    if(q.off>9)return Infinity;
    if(q.s>=len-.01)return NaN;
    const along=q.s-s;
    if(along<0)return Infinity;
    const p=from!==lane?blendAt(lane,from,s,left,span,q.s):graph!.lanePoint(lane,q.s);
    const lateral=Math.abs((o.x-p.x)*q.dz-(o.z-p.z)*q.dx);
    const c=Math.abs(o.fx*q.dx+o.fz*q.dz),sn=Math.sqrt(Math.max(0,1-c*c));
    // A car changing lanes is turned a little across the lane, so its front corner reaches further out.
    const skew=from!==lane?half*1.5*Math.abs(L.offset[lane]-L.offset[from])/span:0;
    if(lateral>d.width*.5+o.hl*sn+o.hw*c+clearance+skew)return Infinity;
    return along-half-(o.hl*c+o.hw*sn);
  }
  /** IDM acceleration a car would have on a lane from position s: behind the nearest car ahead on it and any standing
   * obstacle on its way there, changing over from `from`. Also gives that leader's gap and speed. */
  function laneAccel(car:Rider,lane:number,s:number,from:number,span:number){
    const v=car.speed,v0=v0Of(car),a=accelOf(car),half=dimensions[car.type].length*.5;
    let gap=Infinity,lead=0;
    for(const {car:o,s:os} of onLane.get(lane)??[]){
      if(o===car||os<=s)continue;
      const g=os-s-half-dimensions[o.type].length*.5;
      if(g<gap){gap=g;lead=o.speed;}
    }
    let accel=IDM.idm(v,v0,a,gap,lead);
    for(const o of obstacles){
      if(car.chase&&!o.chase||Math.abs(o.y-car.y)>2.6||Math.abs(o.x-car.x)>60||Math.abs(o.z-car.z)>60)continue;
      const g=sweep(car,o,lane,s,from,span,span);
      if(g<Infinity)accel=Math.min(accel,IDM.idm(v,v0,a,Number.isNaN(g)?Infinity:g,0));
    }
    return {accel,gap,lead};
  }
  /** The gap to the nearest standing obstacle on a lane ahead of position s, within MOBIL's look ahead. */
  function standingAhead(car:Rider,lane:number,s:number,from:number,span:number){
    let gap=Infinity;
    for(const o of obstacles){
      if(car.chase&&!o.chase||Math.abs(o.y-car.y)>2.6||reach(lane,o.x,o.z)>6||Math.hypot(o.x-car.x,o.z-car.z)>MOBIL.FAR)continue;
      const g=sweep(car,o,lane,s,from,span,span);
      if(g<gap)gap=g;
    }
    return gap;
  }
  /** The nearest car behind position s on a lane, and the gap from its front to a car of half length `half` there. */
  function follower(lane:number,s:number,half:number,car:Rider){
    let best:Rider|undefined,gap=Infinity;
    for(const {car:o,s:os} of onLane.get(lane)??[]){
      if(o===car||os>s)continue;
      const g=s-os-half-dimensions[o.type].length*.5;
      if(g<gap){gap=g;best=o;}
    }
    return {car:best,gap};
  }
  /** MOBIL: weigh moving to each lane beside this one, and start the best change if it gains enough and is safe. */
  function weigh(car:Rider){
    const lane=car.lane,link=L.link[lane],first=K.firstLane[link],n=K.lanes[link];
    if(n<2)return;
    const len=L.length[lane],v=car.speed,half=dimensions[car.type].length*.5,span=Math.max(changeSpan,v*changeTime);
    const toLine=len-car.distance,want=car.turn>=0?C.from[car.turn]:lane;
    const own=laneAccel(car,lane,car.distance,lane,1);
    // A standing obstacle in this lane further on pulls it toward a lane clear of it, as a movement only another lane
    // makes would.
    const blocked=standingAhead(car,lane,car.distance,lane,1);
    // The car behind it now, and what it would gain once this one has gone.
    const old=follower(lane,car.distance,half,car);
    let oldGain=0;
    if(old.car){
      const o=old.car,ov=v0Of(o),oa=accelOf(o);
      oldGain=IDM.idm(o.speed,ov,oa,old.gap+half*2+own.gap,own.lead)-IDM.idm(o.speed,ov,oa,old.gap,v);
    }
    let best=-1,bestGain=MOBIL.THRESHOLD;
    for(const next of [lane-1,lane+1]){
      if(next<first||next>=first+n)continue;
      const ln=L.length[next],s=car.distance*ln/len;
      if(ln-s<span+4)continue;
      const there=laneAccel(car,next,s,lane,span);
      if(there.accel<-MOBIL.BSAFE||there.gap<1)continue;
      const back=follower(next,s,half,car);
      let newGain=0;
      if(back.car){
        const b=back.car,bv=v0Of(b),ba=accelOf(b),after=IDM.idm(b.speed,bv,ba,back.gap,v);
        if(back.gap<1||after<-MOBIL.BSAFE)continue;
        newGain=after-IDM.idm(b.speed,bv,ba,back.gap+half*2+there.gap,there.lead);
      }
      // Toward the lane its next movement leaves from, and away from it, a pull that grows near the line.
      const toward=want!==lane&&Math.sign(L.index[want]-L.index[lane])===Math.sign(L.index[next]-L.index[lane]);
      const clear=blocked<Infinity&&standingAhead(car,next,s,lane,span)===Infinity?MOBIL.pull(blocked):0;
      const gain=MOBIL.incentive(there.accel-own.accel,newGain,oldGain)+(toward?1:-1)*MOBIL.pull(toLine)+clear;
      if(gain>bestGain){bestGain=gain;best=next;}
    }
    if(best<0)return;
    car.change={from:lane,span,left:span};car.distance*=L.length[best]/len;car.lane=best;car.commits.length=0;
    retarget(car);
  }

  function sense(car:Rider,dt:number):LaneSense {
    const lane=car.lane,d=dimensions[car.type],half=d.length*.5,v=car.speed,len=L.length[lane];
    const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw);
    const v0=v0Of(car),a=accelOf(car);
    const result:LaneSense={accel:IDM.free(v,v0,a),why:"free",gap:Infinity};
    function follow(gap:number,lead:number,why:string,who?:Rider){
      const accel=IDM.idm(v,v0,a,gap,lead);
      if(accel<result.accel){result.accel=accel;result.why=why;result.leader=who;result.gap=gap;}
    }
    function ahead(x:number,z:number,width:number,extent:number,lead:number,why:string,behind=-.35,who?:Rider){
      const dx=x-car.x,dz=z-car.z,along=dx*fx+dz*fz;
      if(along<behind||along>25||Math.abs(dx*fz-dz*fx)>width)return;
      follow(along-half-extent-.9,lead,why,who);
    }
    for(const other of cars){
      if(other===car||other.seized||Math.abs(other.y-car.y)>2.6)continue;
      if((other.x-car.x)**2+(other.z-car.z)**2>625)continue;
      const rel=other.yaw-car.yaw,aligned=Math.cos(rel),o=dimensions[other.type];
      if(aligned<=.38)continue;
      const c=Math.abs(aligned),s=Math.abs(Math.sin(rel));
      // Two cars each in the other's way, as where two lanes cross: the one that outranks the other goes. Off its
      // path a car at an angle reaches further across it, by its length: a lorry pulling in from a lane that meets this one.
      const path=onPath(car,other),reach=path?(d.width+o.width)*.49:d.width*.5+.3+o.length*.5*s+o.width*.5*c;
      // Two cars bound for one intersection, one of them inside it: its conflict zones and stop lines decide who goes.
      // This is for paths that meet anywhere else.
      if(!path&&atJunction(car)&&C.inter[car.turn]===C.inter[other.turn]&&(inTurn(car)||inTurn(other)))continue;
      const ox=Math.sin(other.yaw),oz=-Math.cos(other.yaw),bx=car.x-other.x,bz=car.z-other.z;
      const mutual=bx*ox+bz*oz>=0&&bx*ox+bz*oz<=25&&Math.abs(bx*oz-bz*ox)<=reach&&-(bx*fx+bz*fz)>=0;
      if(!(mutual&&!path&&outranks(car,other)))ahead(other.x,other.z,reach,o.length*.5*c+o.width*.5*s,other.speed*aligned,"car",0,other);
    }
    // A movement it holds but has not reached: at an amber or red light, or with its exit filled since, it stops if it
    // can and gives the zones up.
    const held=car.commits[0];
    if(held!==undefined&&!car.chase&&C.from[held]===lane&&car.distance+half<len){
      const l=light(lane),gap=len-car.distance-half,last=car.commits[car.commits.length-1];
      if(l&&l.state!==GREEN&&stopsFor(car,lane,l,gap))car.commits.length=0;
      else if(gap>v*v/(2*IDM.comfort)+1&&room(car,last,last===car.turn?car.ahead[0]??-1:car.ahead[1]??-1,false)<d.length+exitSpare)car.commits.length=0;
    }
    // Along the planned path: whoever is on the lanes and connectors ahead, lights, the next intersection it has not
    // reserved and the movements after it.
    const look=Math.max(40,askTime*v+v*v/(2*IDM.comfort)+askSpare+10);
    let base=-car.distance,l=lane,t=car.turn,k=0;
    for(let steps=0;steps<40;steps++){
      const list=onLane.get(l)??[],ll=L.length[l];
      for(const {car:other,s} of list){
        const along=base+s,oh=dimensions[other.type].length*.5;
        if(other===car||along<=0)continue;
        // A car turning off another way is gone once its middle is past the start of its connector.
        if(s>ll&&t>=0&&other.turn>=0&&C.to[other.turn]!==C.to[t]&&s-ll>oh)continue;
        follow(along-half-oh,other.speed,"car",other);
      }
      // Mid-block crossings: a red is a stopped car at the line; at amber a car stops if it comfortably can.
      if(!bold(car))for(const p of control!.pedLines(l)??[]){
        const gap=base+p.s-half;
        if(gap<-.3||gap>look)continue;
        const pl=control!.pedLight(p.signal,live.clock);
        if(pl.state===RED&&(v<1||gap>=v*v/(2*IDM.hardest)-.25)||pl.state===AMBER&&v*v/(2*IDM.comfort)<=gap)follow(gap-stopShort+IDM.standstill,0,"signal");
      }
      if(t<0)break;
      const inter=C.inter[t];
      if(inter>=0&&!(l===lane&&inTurn(car))&&!car.commits.includes(t)){
        const signal=control!.signalled(l);
        if(!result.gate){
          const after=planned(car,k,C.to[t]);
          result.gate={inter,lane:l,conn:t,signal,line:base+ll,after,then:after>=0?planned(car,k+1,C.to[after]):-1};
        } else if(signal&&!bold(car)&&light(l)!.state!==GREEN)follow(base+ll-half-stopShort+IDM.standstill,0,"signal");
      }
      base+=ll+C.length[t];
      if(base>look)break;
      l=C.to[t];t=planned(car,k++,l);
    }
    // Zones it holds but has not reached: another car in the conflicting zone now is a stopped car at the zone's start.
    const Z=zones!;
    for(const c of car.commits){
      const p=at(car,c);
      if(Number.isNaN(p))continue;
      for(let z=Z.start[c];z<Z.start[c+1];z++){
        const gap=Z.s0[z]-(p+half);
        if(gap<0||gap>look)continue;
        for(const o of reserved.get(Z.other[z])??[]){
          if(o===car)continue;
          const q=at(o,Z.other[z]),oh=dimensions[o.type].length*.5;
          if(q+oh>Z.o0[z]&&q-oh<Z.o1[z])follow(gap-.3,0,"zone",o);
        }
      }
    }
    // Standing obstacles, by where its own path takes it: the first point of the path within its half width and the
    // clearance of the obstacle's box is where its front must stop.
    const skew=car.change?half*1.5*Math.abs(L.offset[lane]-L.offset[car.change.from])/car.change.span:0,reachOut=d.width*.5+clearance+skew;
    for(const o of obstacles){
      if(car.chase&&!o.chase||Math.abs(o.y-car.y)>2.6)continue;
      const ox=o.x-car.x,oz=o.z-car.z;
      if(ox*ox+oz*oz>(obstacleLook+o.hl)**2||ox*fx+oz*fz<-o.hl-half)continue;
      for(let at=0;at<=obstacleLook;at+=obstacleStep){
        const p=pathPoint(car,at),dx=p.x-o.x,dz=p.z-o.z;
        const along=Math.max(0,Math.abs(dx*o.fx+dz*o.fz)-o.hl),across=Math.max(0,Math.abs(dz*o.fx-dx*o.fz)-o.hw);
        if(along*along+across*across<reachOut*reachOut){follow(at-half,0,o.why);break;}
      }
    }
    const startGap=grid.gap(car);
    if(startGap<35)follow(startGap,0,"race");
    // Speed caps: the connector's bend ahead, a responder through a red or pulling up short of its target.
    let limit=Infinity;
    const end=len-car.distance;
    if(car.turn>=0){
      const corner=cornerSpeed(car.turn);
      if(corner<v+10)limit=Math.sqrt(corner*corner+2*IDM.comfort*Math.max(0,end-1));
      if(car.chase&&atJunction(car)&&light(lane)&&light(lane)!.state!==GREEN)limit=Math.min(limit,Math.sqrt(chaseRed*chaseRed+2*IDM.comfort*Math.max(0,end-half)));
    }
    if(car.abandoned)limit=0;
    if(car.chase&&Math.hypot(car.chase.x-car.x,car.chase.z-car.z)<14)limit=0;
    if(limit<Infinity&&(limit-v)/dt<result.accel){result.accel=(limit-v)/dt;result.why=limit?"corner":"stop";}
    return result;
  }

  function act(car:Rider,dt:number,seen:LaneSense){
    const lane=car.lane,d=dimensions[car.type],half=d.length*.5,len=L.length[lane];
    let accel=seen.accel,why=seen.why;
    const gate=seen.gate,v=car.speed,answer=answers.get(car);
    // Short of an intersection it does not hold: stop with the front at the line.
    if(gate&&!car.commits.includes(gate.conn)){
      const gap=gate.line-half,red=gate.signal&&!bold(car)&&stopsFor(car,gate.lane,light(gate.lane)!,gap);
      if(control!.control(gate.lane)===STOP&&v<.3&&gap<4)car.halted=gate.lane;
      const stop=IDM.idm(v,v0Of(car),accelOf(car),gap-stopShort+IDM.standstill,0);
      if(stop<accel){accel=stop;why=red?"signal":answer&&answer!=="go"?answer:"line";}
      // Stopped at its line on a green for want of room past it: after a while, another movement its lane makes.
      const waiting=v<.4&&gap<3&&gate.lane===lane;
      car.jammed=waiting&&answer==="room"&&gate.signal&&light(lane)!.state===GREEN?car.jammed+dt:0;
      car.queued=waiting&&(answer==="gap"||answer==="zone")?car.queued+dt:0;
      if(car.jammed>jamTurn){
        car.jammed=0;
        for(const c of graph!.next(lane))if(c!==car.turn&&graph!.routable(c)&&room(car,c,-1)>=d.length+exitSpare){replan(car,c);break;}
      }
    } else car.jammed=car.queued=0;
    // Stopped for a red light, or queued behind a car that is, until it moves off at the green: no stall.
    car.excused=why==="signal"||why==="car"&&(!!seen.leader?.excused||car.excused&&v<.4);
    car.why=why;car.leader=seen.leader?.id??-1;car.gap=seen.gap;
    // Watchdog for a car held up too long: another movement from its lane, then retirement where nobody sees it.
    if(!car.chase){
      if(car.speed<.4){if(!car.excused)car.stalled+=dt;}else{car.stalled=0;car.rerouted=false;}
      if(car.stalled>reroute&&!car.rerouted){
        car.rerouted=true;
        if(!inTurn(car)&&car.turn>=0&&!car.commits.length){
          for(let i=0;i<4;i++){const other=choose(car,lane,true);if(other>=0&&other!==car.turn){replan(car,other);break;}}
        }
      }
      if(car.stalled>retire&&!inSight(car.x,car.z)){car.done=true;retired++;return;}
    }
    // Lane changes: a movement only another lane makes, out of reach now, gives way to one this lane makes; otherwise
    // MOBIL, a few times a second while moving.
    if(!car.change&&!inTurn(car)&&car.turn>=0){
      if(C.from[car.turn]!==lane&&len-car.distance<=Math.max(changeSpan,v*changeTime)+4)replan(car,choose(car,lane,true));
      else if(v>changeFrom&&time>=car.weigh){car.weigh=time+weighEvery;weigh(car);}
    }
    const changing=car.change?(L.index[car.lane]>L.index[car.change.from]?-1:1):0;
    const remaining=L.length[car.lane]-car.distance,kind=car.turn>=0?C.turn[car.turn]:0;
    const turning=kind===1?1:kind===2||kind===3?-1:0;
    const blink=changing||(remaining<Math.max(14,car.speed*2)&&atJunction(car)?turning:0);
    car.signal=blink&&(time+.13*car.id)%.94<.48?blink:0;
    car.flash=car.chase?1+Math.floor(time*5+car.id)%2:0;
    const previous=car.speed,oldYaw=car.yaw;
    car.accel=Math.max(-IDM.hardest,accel);
    car.speed=Math.max(0,car.speed+car.accel*dt);
    if(why==="race")car.speed=Math.min(car.speed,Math.max(0,grid.gap(car)-.25)/dt);
    if(car.speed<.4)car.waited+=dt;
    car.braking=previous>car.speed+.025||car.speed<.4;
    let distance=car.distance+car.speed*dt;
    if(car.change&&(car.change.left-=car.speed*dt)<=0)car.change=undefined;
    for(;;){
      const ll=L.length[car.lane];
      // An edge connector runs off the map: the car leaves there.
      if(car.turn>=0&&C.turn[car.turn]===EDGE&&distance>=ll){car.done=true;leftMap++;return;}
      const total=ll+(car.turn>=0?C.length[car.turn]:0);
      if(distance<total)break;
      if(car.turn<0){car.done=true;return;}
      distance-=total;
      const t=car.turn;
      if(C.inter[t]>=0)turns++;
      car.lane=C.to[t];car.waited=0;car.change=undefined;car.halted=-1;
      // A responder decides each movement as it reaches it, toward wherever its target is now.
      if(car.chase)car.ahead.length=0;
      car.turn=car.ahead.length?car.ahead.shift()!:choose(car,car.lane,false);
    }
    car.distance=distance;pose(car);
    // Zones are let go once its tail is out of the connector.
    for(let i=car.commits.length-1;i>=0;i--){const c=car.commits[i],p=at(car,c);if(Number.isNaN(p)||p-half>C.length[c])car.commits.splice(i,1);}
    const rate=Math.atan2(Math.sin(car.yaw-oldYaw),Math.cos(car.yaw-oldYaw))/dt;
    const response=1-Math.exp(-dt*9);
    car.steer+=(clamp(Math.atan(rate*d.axles/Math.max(1.3,car.speed)),-.58,.58)-car.steer)*response;
    const lean=car.type==="bike"?clamp(Math.atan(rate*car.speed/9.81),-.48,.48):clamp(-rate*car.speed*.009,-.043,.043);
    car.roll+=(lean-car.roll)*response;
    car.wheelAngle=(car.wheelAngle+car.speed*dt/d.radius)%(Math.PI*2);
    // The compiled lanes keep to the street deck; a car the world still refuses leaves where nobody sees it.
    if(!surface.canMove(car.x,car.z,.56,true)&&!inSight(car.x,car.z)){car.done=true;return;}
    updateGround(car,dt);
  }

  /** The standing obstacles of this frame: the player on foot, their car, walkers and seized cars. A responder does
   * not yield to the player, but it stops for the player's car standing still rather than ram it. */
  function gather(view:Observer,walkers:readonly Pedestrian[]){
    obstacles.length=0;
    const y=surface.groundHeight(view.x,view.z),slow=(view.speedKmh??0)<standing;
    if(view.mode!=="drive")obstacles.push({x:view.x,y,z:view.z,fx:0,fz:-1,hl:.31,hw:.31,why:"player",chase:false});
    const carX=view.carX??(view.mode==="drive"?view.x:undefined),carZ=view.carZ??view.z;
    if(carX!==undefined){
      const h=view.carHeading??view.heading??0;
      obstacles.push({x:carX,y,z:carZ,fx:Math.sin(h),fz:-Math.cos(h),hl:raceCarHalf[0],hw:raceCarHalf[1],why:"player",chase:slow});
    }
    for(const w of walkers)obstacles.push({x:w.x,y:w.y,z:w.z,fx:0,fz:-1,hl:.3,hw:.3,why:"walker",chase:true});
    for(const c of cars)if(c.seized&&!c.done){
      const o=dimensions[c.type];
      obstacles.push({x:c.x,y:c.y,z:c.z,fx:Math.sin(c.yaw),fz:-Math.cos(c.yaw),hl:o.length*.5,hw:o.width*.5,why:"car",chase:true});
    }
  }

  // The lane graph is 2 MB: it follows the first frame, and the streets fill a moment after it.
  booted.then(()=>loadLanes()).then(g=>{
    setup(g);
    if(pending){const [view,parking]=pending;pending=undefined;reset(view,parking);}
  }).catch(error=>console.error("traffic: lanes.bin did not load",error));

  const api={group:art.group,reset,reserveStart:grid.sync,
    update(dt:number,view:Observer,walkers:readonly Pedestrian[]=[],eye?:Eye){
      if(!Number.isFinite(dt)||dt<=0)return;
      const elapsed=Math.min(.12,dt);time+=elapsed;live.clock+=elapsed;speedKmh=view.speedKmh??0;
      if(!graph)return;
      if(eye){
        const e=eye.matrixWorld.elements,length=Math.hypot(e[8],e[10])||1;
        eyeX=eye.position.x;eyeZ=eye.position.z;lookX=-e[8]/length;lookZ=-e[10]/length;
      } else {
        eyeX=view.x;eyeZ=view.z;
        lookX=view.heading===undefined?0:Math.sin(view.heading);lookZ=view.heading===undefined?0:-Math.cos(view.heading);
      }
      onLane.clear();senses.clear();reserved.clear();approaching.clear();answers.clear();
      const enter=(lane:number,car:Rider,s:number)=>{const list=onLane.get(lane);if(list)list.push({car,s});else onLane.set(lane,[{car,s}]);};
      for(const car of cars){
        if(car.seized||car.done)continue;
        enter(car.lane,car,car.distance);
        // Mid-change, a car still blocks the lane it is leaving and any it crosses.
        if(car.change)for(let k=Math.min(car.lane,car.change.from);k<=Math.max(car.lane,car.change.from);k++)
          if(k!==car.lane)enter(k,car,car.distance*L.length[k]/L.length[car.lane]);
        if(inTurn(car))enter(C.to[car.turn],car,car.distance-L.length[car.lane]-C.length[car.turn]);
        for(const c of car.commits){const list=reserved.get(c);if(list)list.push(car);else reserved.set(c,[car]);}
      }
      gather(view,walkers);
      for(const car of cars){
        if(car.seized||car.done)continue;
        const seen=sense(car,elapsed);senses.set(car,seen);
        if(seen.gate){const list=approaching.get(seen.gate.conn);if(list)list.push(car);else approaching.set(seen.gate.conn,[car]);}
      }
      // Requests by intersection. Within one, whoever has right of way over every other conflicting request asks
      // first; when they all give way to one another (four from the right), the one that has waited longest.
      const asks=new Map<number,Ask[]>();
      for(const [car,seen] of senses){
        const ask=asking(car,seen);
        if(!ask)continue;
        const list=asks.get(ask.gate.inter);if(list)list.push(ask);else asks.set(ask.gate.inter,[ask]);
      }
      const n=C.from.length;
      const conflict=(a:Ask,b:Ask)=>a.conns.some(x=>b.conns.some(y=>clashes.has(x*n+y)));
      for(const list of asks.values()){
        while(list.length){
          let pick=list.findIndex(a=>a.forced);
          for(let i=0;i<list.length&&pick<0;i++)if(!list.some((b,j)=>j!==i&&conflict(list[i],b)&&yields(list[i],b)))pick=i;
          if(pick<0){pick=0;for(let i=1;i<list.length;i++)if(list[i].car.waited>list[pick].car.waited)pick=i;}
          const [ask]=list.splice(pick,1);
          answers.set(ask.car,grant(ask));
        }
      }
      for(const [car,seen] of senses)act(car,elapsed,seen);
      for(let i=cars.length-1;i>=0;i--){
        const car=cars[i];
        const dd=Math.hypot(car.x-view.x,car.z-view.z);
        const clear=clearAheadOn&&dd>clearNear&&dd<clearFar&&forwardCone(car.x,car.z);
        if(car.done||clear||dd>streamRadius(car.x,car.z)+streamSlack){car.done=true;car.commits.length=0;cars.splice(i,1);}
      }
      const moved=Math.hypot(view.x-originX,view.z-originZ);
      if(time>=nextCheck||moved>44){
        if(cars.length<cap)populate(view,moved>220);
        nextCheck=time+1.25;originX=view.x;originZ=view.z;
      }
      grid.clear();
      art.update([...cars.filter(c=>!c.done),...playerVehicles,...remoteVehicles],{x:eyeX,z:eyeZ});stats();
    },
    /** The cars within reach of a point that are still driving their lanes. */
    playerVehicles,
    /** Cars other players in the room drive, drawn with the traffic. */
    remoteVehicles,
    vehiclesNear(x:number,z:number,r:number):TrafficCar[]{return cars.filter(c=>!c.done && Math.hypot(c.x-x,c.z-z)<r);},
    near(x:number,z:number,radius:number):TrafficCar[]{return cars.filter(c=>!c.seized&&!c.done&&(c.x-x)**2+(c.z-z)**2<radius*radius);},
    /**
     * Send a vehicle toward a point: it joins a lane some way off and heads there until recalled. `target` is kept
     * by reference, so the caller can move it. Returns nothing if no clear lane was found this time.
     */
    dispatch(type:BodyType,target:{x:number;z:number},nearest=75,farthest=190):TrafficCar|undefined{
      if(!graph)return;
      const lanes=spawnLanes.filter(l=>L.length[l]>8&&roadOf(l)?.kind!=="service"&&reach(l,target.x,target.z)<farthest);
      for(let tries=0;tries<12&&lanes.length;tries++){
        const lane=lanes[Math.floor(random()*lanes.length)],s=(.15+.7*random())*L.length[lane];
        const {x,z}=graph.lanePoint(lane,s),away=Math.hypot(x-target.x,z-target.z);
        if(away<nearest||away>farthest||cars.some(c=>Math.hypot(c.x-x,c.z-z)<dimensions[type].length+6)||!surface.canMove(x,z,.82,true))continue;
        const car=makeCar(lane,s,type,false,limitOf(lane),type==="tanque"?1.1:type==="bombeiro"?1.5:2.1,target);
        cars.push(car);
        return car;
      }
    },
    /** End a call: the vehicle goes back to driving like anyone else and leaves with the rest of the traffic. */
    recall(car:TrafficCar){car.chase=undefined;car.flash=0;(car as Rider).cruise=.8;},
    /**
     * Something frightening near the road: drivers within `radius` flee for `seconds`, running lights and driving
     * hard. Some of those standing or crawling leave the car where it is; those cars are returned, for the caller to
     * put their drivers on foot.
     */
    panic(x:number,z:number,radius:number,seconds:number):TrafficCar[]{
      const left:TrafficCar[]=[];
      for(const c of cars){
        if(c.chase||c.seized||c.done||c.abandoned||(c.x-x)**2+(c.z-z)**2>radius*radius)continue;
        c.fright=Math.max(c.fright??0,time+seconds*(.7+.6*random()));
        if(c.speed<3&&random()<.35){c.abandoned=true;left.push(c);}
      }
      return left;
    },
    /** Take a car out of its lane and stop it, so the traffic behind stops for the wreck. The caller now sets its pose each frame, and marks it done to retire it. */
    seize(car:TrafficCar){car.seized=true;car.speed=0;car.braking=false;car.signal=0;(car as Rider).commits.length=0;},
    /** Take a car off the road for good, such as a wreck that has been left behind. */
    retire(car:TrafficCar){car.done=true;},
    /**
     * Hand a seized car back to its driver where it came to rest, on the nearest lane running its way. It starts
     * from a stop, and a responder knocked off its call drives on as ordinary traffic. Returns false, leaving it
     * seized, when no lane is close enough or the spot on it is taken.
     */
    release(car:TrafficCar,at:{x:number;y:number;z:number;yaw:number}):boolean{
      if(!graph)return false;
      const c=car as Rider,fx=Math.sin(at.yaw),fz=-Math.cos(at.yaw);
      if(Math.abs(surface.groundHeight(at.x,at.z,at.y)-at.y)>1.5)return false;
      let best:{lane:number;s:number;off:number}|undefined;
      for(let lane=0;lane<graph.count;lane++){
        if(reach(lane,at.x,at.z)>rejoinReach||graph.next(lane).length===0)continue;
        const p=project(lane,at.x,at.z);
        if(p.off>rejoinReach||p.dx*fx+p.dz*fz<Math.cos(rejoinYaw)||best&&p.off>=best.off)continue;
        best={lane,s:p.s,off:p.off};
      }
      if(!best)return false;
      const {x,z}=graph.lanePoint(best.lane,best.s),half=dimensions[c.type].length*.5;
      if(cars.some(o=>o!==c&&!o.done&&Math.abs(o.y-at.y)<2.6&&Math.hypot(o.x-x,o.z-z)<half+dimensions[o.type].length*.5+1))return false;
      if(c.chase){c.chase=undefined;c.flash=0;c.cruise=.8;}
      Object.assign(c,{lane:best.lane,distance:best.s,turn:choose(c,best.lane,false),ahead:[],commits:[],speed:0,seized:false,change:undefined,
        waited:0,stalled:0,rerouted:false,roll:0,halted:-1,amber:-1,jammed:0,queued:0,accel:0});
      pose(c);updateGround(c,0);
      return true;
    },
    /** What the physics world did to traffic cars, newest last. Whoever reads it takes the entries; it keeps at most 32. */
    events:[] as TrafficEvent[],
    blocks(x:number,z:number,radius:number){
      for(const c of cars){
        if(c.done)continue;
        const dx=x-c.x,dz=z-c.z;
        if(dx*dx+dz*dz>(dimensions[c.type].length*.5+.7+radius)**2)continue;
        if(Math.abs(surface.groundHeight(x,z)-c.y)>2.65)continue;
        const fx=Math.sin(c.yaw),fz=-Math.cos(c.yaw);
        const gapX=Math.max(0,Math.abs(dx*fz-dz*fx)-dimensions[c.type].width*.475);
        const gapZ=Math.max(0,Math.abs(dx*fx+dz*fz)-dimensions[c.type].length*.48);
        if(gapX*gapX+gapZ*gapZ<radius*radius)return true;
      }
      return false;
    },
    /** saidafrente cheat: toggle (or set) whether ambient traffic is kept out of the forward view cone. Returns the new state. */
    clearTheWay(on?:boolean){clearAheadOn=on??!clearAheadOn;return clearAheadOn;},
    dispose(){cars.length=0;art.dispose();if(live.control===control)live.control=undefined;},
    debug:{
      get graph(){return graph!;},
      get clock(){return live.clock;},
      lines(lane:number){
        const out=(control!.pedLines(lane)??[]).map(p=>({at:p.s,light:control!.pedLight(p.signal,live.clock)}));
        const end=light(lane);
        if(end)out.push({at:L.length[lane],light:end});
        return out;
      },
      road:(lane:number)=>roadOf(lane),
      control:(lane:number)=>control!.control(lane),
    } as TrafficDebug,
  };
  return api;
}
