import {createTrafficArt} from "./traffic-art";
import {dimensions,trafficPaint,type BodyType,type TrafficPose} from "./traffic-fleet";
import { makeNetwork, planTurn, turnPose, busRoad, type Lane, type Turn } from "./traffic-network";
import type { DrivingSurface, WorldPose } from "./driving";
import type { Road } from "./geography";

type Pedestrian = {x:number; y:number; z:number};
interface Observer {x:number; z:number; mode?:string; heading?:number; carX?:number; carZ?:number; carHeading?:number}
interface Driver extends TrafficPose {
  id:number; lane:Lane; distance:number; turn?:Turn; speed:number; cruise:number; done:boolean;
}
const cap=42;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));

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

/** Vehicles circulate on directed mapped lanes. Only the occupied area needs live bodies. */
export function createTraffic(geography:{roads:readonly Road[]},surface:DrivingSurface,observer:WorldPose,parked?:WorldPose) {
  const network=makeNetwork(geography.roads);
  const art=createTrafficArt(cap);
  const cars:Driver[]=[];
  let state=1, nextId=0, time=0, nextCheck=0, turns=0;
  let originX=Infinity, originZ=Infinity;
  function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}

  function populate(view:Observer,first:boolean){
    const lanes=network.nearby(view.x,view.z,245);
    const options:{lane:Lane;d:number;x:number;z:number;score:number}[]=[];
    for(const lane of lanes){
      if(lane.length<4 || !lane.end.exits.length)continue;
      const near=clamp((view.x-lane.x)*lane.dx+(view.z-lane.z)*lane.dz,0,lane.length);
      const samples=Math.min(6,Math.ceil(lane.length/27));
      for(let i=0;i<samples;i++){
        const d=i===0?clamp(near+10+random()*18,2,lane.length-1):(.07+random()*.86)*lane.length;
        const x=lane.x+lane.dx*d,z=lane.z+lane.dz*d;
        const distance=Math.hypot(x-view.x,z-view.z);
        if(distance<(first?8:58)||distance>245)continue;
        if(view.carX!==undefined && Math.hypot(x-view.carX,z-(view.carZ??0))<8)continue;
        // A bias for through streets still leaves traffic in residential lanes.
        const score=distance*(.58+random()*.7)+(lane.road.kind==="service"?45:0);
        options.push({lane,d,x,z,score});
      }
    }
    options.sort((a,b)=>a.score-b.score);
    for(const option of options){
      if(cars.length>=cap)break;
      const {lane,d,x,z}=option;
      if(cars.some(c=>Math.hypot(c.x-x,c.z-z)<10.5))continue;
      if(!surface.canMove(x,z,.82,true))continue;
      // Access lanes serve a building or car park. Keep a single arrival in the
      // vicinity and leave the capacity for passing traffic on through streets.
      if(lane.road.kind==="service" && cars.some(c=>c.lane.road.kind==="service" && Math.hypot(c.x-x,c.z-z)<75))continue;
      const t=random();
      let type:BodyType=t<.29?"hatch":t<.66?"sedan":t<.8?"bike":"van";
      if(t>.85 && busRoad(lane) && lane.length>13 && cars.filter(c=>c.type==="bus").length<3)type="bus";
      if(type==="bus" && cars.some(c=>Math.hypot(c.x-x,c.z-z)<15))continue;
      const taxi=type==="sedan"&&random()<.31;
      const car:Driver={id:nextId++,lane,distance:d,turn:planTurn(lane,random,type==="bus"),speed:lane.limit*(.52+.34*random()),
        cruise:(type==="bus"?.72:.78)+.35*random(),done:false,x,y:0,z,yaw:0,pitch:0,roll:0,steer:0,
        wheelAngle:0,signal:0,badge:Math.floor(random()*3),type,taxi,
        paint:trafficPaint(Math.floor(random()*10000),type,taxi),braking:false};
      pose(car);
      car.y=surface.groundHeight(car.x,car.z);
      cars.push(car);
    }
  }

  function updateGround(car:Driver,dt:number){
    const fx=Math.sin(car.yaw)*1.4,fz=-Math.cos(car.yaw)*1.4;
    const a=surface.groundHeight(car.x+fx,car.z+fz),b=surface.groundHeight(car.x-fx,car.z-fz);
    car.y=(a+b)*.5;
    const target=clamp(Math.atan2(b-a,2.8),-.38,.38);
    car.pitch+=(target-car.pitch)*(dt?1-Math.exp(-dt*12):1);
  }

  function reset(view:WorldPose,parking?:WorldPose){
    state=(0x71e35d09 ^ Math.round(view.x*97) ^ Math.round(view.z*229))>>>0;
    cars.length=0; turns=nextId=0;time=0;nextCheck=.9;
    originX=view.x;originZ=view.z;network.clearReservations();
    populate(parking?{...view,carX:parking.x,carZ:parking.z}:view,true);
    for(const car of cars)updateGround(car,0);
    art.update(cars);
    stats();
  }
  function stats() {
    Object.assign(art.group.userData,{activeCars:cars.length,movingCars:cars.filter(v=>v.speed>.4).length,
      buses:cars.filter(v=>v.type==="bus").length,bikes:cars.filter(v=>v.type==="bike").length,taxis:cars.filter(v=>v.taxi).length,
      turns,nearest:cars.length?Math.min(...cars.map(c=>Math.hypot(originX-c.x,originZ-c.z))):0});
  }

  function advance(car:Driver,dt:number,view:Observer,walkers:readonly Pedestrian[]) {
    const lane=car.lane;
    const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw);
    let target=car.cruise*lane.limit;
    function slowFor(x:number,z:number,width:number,length:number,otherSpeed:number) {
      const dx=x-car.x,dz=z-car.z,along=dx*fx+dz*fz;
      if(along<-.35 || along>25 || Math.abs(dx*fz-dz*fx)>width)return;
      const gap=along-(dimensions[car.type].length*.5+length+.90);
      // Follow a moving lead car with a speed-dependent interval, or stop short of a pedestrian.
      target=Math.min(target,Math.max(0,otherSpeed+1.05*(gap-.78*car.speed)),Math.sqrt(2*5.6*Math.max(0,gap))+otherSpeed);
    }
    for(const other of cars) {
      if(other===car || Math.abs(other.y-car.y)>2.6)continue;
      const proximity=(other.x-car.x)**2+(other.z-car.z)**2;
      if(proximity>625)continue;
      const aligned=Math.cos(other.yaw-car.yaw);
      if(aligned>.38)slowFor(other.x,other.z,(dimensions[car.type].width+dimensions[other.type].width)*.49,dimensions[other.type].length*.5,other.speed*aligned);
      else if((car.distance>lane.length || other.distance>other.lane.length) && aligned>-.6 && other.id<car.id)
        slowFor(other.x,other.z,2.15,1,0);
    }
    for(const walker of walkers) {
      if(Math.abs(walker.y-car.y)>1.8 || Math.abs(walker.x-car.x)>25 || Math.abs(walker.z-car.z)>25)continue;
      slowFor(walker.x,walker.z,dimensions[car.type].width*.5+.35,.3,0);
    }
    if(Math.abs(surface.groundHeight(view.x,view.z)-car.y)<2.6) {
      if(view.mode!=="drive")slowFor(view.x,view.z,1.16,.31,0);
      const carX=view.carX??(view.mode==="drive"?view.x:undefined);
      const carZ=view.carZ??view.z;
      if(carX!==undefined) {
        const rel=(view.carHeading??view.heading??0)-car.yaw;
        const across=.84*Math.abs(Math.cos(rel))+1.96*Math.abs(Math.sin(rel));
        slowFor(carX,carZ,.77+across,1.97,0);
      }
    }
    const remaining=lane.length-car.distance;
    if(remaining<17 && car.turn) {
      const next=car.turn.next;
      const alignment=lane.dx*next.dx+lane.dz*next.dz;
      const corner=2.8+8.5*Math.max(0,alignment);
      target=Math.min(target,Math.sqrt(corner*corner+7*Math.max(0,remaining-1.0)));
      if(lane.end.arms.size>2 && remaining<10) {
        const junction=lane.end;
        if(junction.owner!==car.id && junction.until>time) {
          target=Math.min(target,Math.sqrt(9*Math.max(0,remaining-1.0)));
        } else if(remaining<Math.max(3.5,car.speed*.68)&&target>.35){
          junction.owner=car.id;junction.until=time+1.2;
        }
      }
    }
    const turn=car.turn;
    const turnDirection=turn?lane.dx*turn.next.dz-lane.dz*turn.next.dx:0;
    const blink=remaining<Math.max(14,car.speed*2) && Math.abs(turnDirection)>.32 && lane.end.arms.size>2;
    car.signal=blink && (time+.13*car.id)%.94<.48?Math.sign(turnDirection):0;
    const previous=car.speed,oldYaw=car.yaw;
    car.speed+=clamp(target-car.speed,-6.9*dt,2.15*dt);
    car.braking=previous>car.speed+.025 || car.speed<.4;
    let distance=car.distance+car.speed*dt;
    while(distance>=car.lane.length+(car.turn?.length??0)) {
      if(!car.turn){car.done=true;return;}
      distance-=car.lane.length+car.turn.length;
      const next=car.turn.next;
      if(car.lane.end.arms.size>2 || car.lane.road.id!==next.road.id)turns++;
      car.lane=next;car.turn=planTurn(next,random,car.type==="bus");
    }
    car.distance=distance;pose(car);
    const rate=Math.atan2(Math.sin(car.yaw-oldYaw),Math.cos(car.yaw-oldYaw))/dt;
    const response=1-Math.exp(-dt*9),d=dimensions[car.type];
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
  return {group:art.group,reset,
    update(dt:number,view:Observer,walkers:readonly Pedestrian[]=[]) {
      if(!Number.isFinite(dt)||dt<=0)return;
      const elapsed=Math.min(.12,dt);time+=elapsed;
      for(const car of cars)advance(car,elapsed,view,walkers);
      for(let i=cars.length-1;i>=0;i--){
        const car=cars[i];if(car.done||Math.hypot(car.x-view.x,car.z-view.z)>315)cars.splice(i,1);
      }
      const moved=Math.hypot(view.x-originX,view.z-originZ);
      if(time>=nextCheck || moved>44){
        if(cars.length<cap)populate(view,moved>220);
        nextCheck=time+1.25;originX=view.x;originZ=view.z;
      }
      art.update(cars);stats();
    },
    blocks(x:number,z:number,radius:number) {
      for(const c of cars){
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
    dispose(){cars.length=0;art.dispose();},
  };
}
