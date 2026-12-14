import * as T from "three/webgpu";
import {tuneBrakes,tuneSpec} from "./car-shop-catalog";
import {Car} from "../drive/car";
import {cars,FIVE_SPEED,geared,heavy,type CarSpec} from "../drive/cars";
import {dimensions,type TrafficPose} from "../world/traffic-fleet";
import {bikeModels,proceduralModels} from "../gyms/driving/car-geometry";
import type {CarLook} from "../gyms/driving/procedural-car";
import type {Traffic} from "../world/traffic";
import type {createRaceCar} from "./race-car";
import type {createRaceVenues} from "../world/race-venues";

// Slow-commuter tunes for ordinary street bodies that have no race spec of their own (they otherwise borrow the
// hyper car's). topSpeed is m/s (×3.6 ≈ km/h); torqueMul eases the mass-scaled pull. Heavy rigs and bikes keep their
// own caps below; anything not listed here uses `commuterDefault`.
const commuterDefault={topSpeed:40,torqueMul:0.5,redline:6000};
// A 12-speed gearbox for the big semis (cavalo, carreta): closely-spaced ratios so they climb through all twelve to
// the 27 m/s cap, like a real road tractor, instead of the shared 6-speed.
const truckGears=[3.35,2.92,2.54,2.21,1.93,1.68,1.46,1.27,1.11,0.96,0.84,0.73];
/** City bodies that top out in 5th (the roster's hatches, vans, the Garra and the Sombra carry FIVE_SPEED in cars.ts). */
const fiveSpeed=new Set(["hatch","van","blindado"]);
const streetTune:Record<string,{topSpeed:number;torqueMul:number;redline:number}>={
  hatch:   {topSpeed:36,torqueMul:0.42,redline:6500},   // econo · small, buzzy, slowest
  sedan:   {topSpeed:44.4,torqueMul:0.5 ,redline:6000},   // street · ordinary commuter
  van:     {topSpeed:38,torqueMul:0.55,redline:5200},   // utility · torquey but slow
  blindado:{topSpeed:33,torqueMul:0.6 ,redline:5000},   // armored pickup · heavy, slow
  viatura: {topSpeed:52,torqueMul:0.65,redline:6500},   // police cruiser · quickest of the plain cars
};
type City=Awaited<ReturnType<typeof createRaceCar>>;
type Venue=ReturnType<typeof createRaceVenues>["parkedCars"][number];
interface Owned{car:Car;skin?:TrafficPose;personal?:boolean}
export function createCityFleet(host:City,traffic:Traffic,venues:ReturnType<typeof createRaceVenues>,solid:(x:number,z:number,r:number)=>boolean,changed:()=>void){
  const drive=host.city,starter:Owned={car:drive.car},owned:Owned[]=[starter],taken=new Set<Venue>();
  let current=starter;
  let parkedBike:TrafficPose|undefined;
  // Only a car that gets the detailed driven CarView (race-car.ts) is pulled from the low-poly traffic batch while
  // driven; a street body or bike you drive has no CarView, so it must stay in playerVehicles or it would vanish.
  const detailed=(c:Car)=>proceduralModels.has(c.spec.model)&&!bikeModels.has(c.spec.model)&&cars.some(k=>k.id===c.spec.id);
  const rotation=new T.Euler(0,0,0,"YXZ"),quat=new T.Quaternion();
  function take(skin:TrafficPose,speed:number,raceSpec?:CarSpec,personal=false,look?:CarLook){
    const d=dimensions[skin.type],perf=cars.find(c=>c.id===skin.type),base=perf??cars[0];
    const isBike=skin.type==="bike"||bikeModels.has(skin.type);
    const mass=d.mass>2000?d.mass:Math.max(isBike?180:900,d.mass*2.7);
    const scaled=heavy(base,mass/base.mass),heavyRig=d.mass>3000;
    // An ordinary street body (no tuned race spec of its own, not a heavy rig, not a bike) is a slow commuter — not the
    // hyper car that the cars[0] fallback would otherwise lend it. Each street class has its own slow tune.
    const tune=!perf&&!heavyRig&&!isBike?streetTune[skin.type]??commuterDefault:undefined;
    const topSpeed=heavyRig?27:tune?tune.topSpeed:base.topSpeed;
    // Heavy trucks and buses cap at 27 m/s (~97 km/h); match redline and final drive so they shift through all 6 gears.
    const redline=heavyRig?4200:tune?tune.redline:scaled.redline;
    // The big semis run a 12-speed; its top ratio (0.73) sets the final drive so top gear still reaches the cap.
    const bigRig=skin.type==="cavalo"||skin.type==="carreta";
    const topRatio=bigRig?truckGears[truckGears.length-1]:0.84;
    const finalDrive=heavyRig?(redline*.92*2*Math.PI*d.radius)/(60*topSpeed*topRatio):undefined;
    const torque=finalDrive?scaled.torque*(3.55/finalDrive):tune?scaled.torque*tune.torqueMul:scaled.torque;
    const spec=raceSpec??{...scaled,id:skin.type,name:skin.type,length:d.length,width:d.width,
      wheelbase:d.axles,wheelTrack:d.track??d.width*.8,wheelR:d.radius,topSpeed,redline,finalDrive:finalDrive??scaled.finalDrive,torque,gears:bigRig?truckGears:fiveSpeed.has(skin.type)?FIVE_SPEED:scaled.gears};
    if(isBike){
      // A two-up commuter bike. Its short wheelbase needs much less lock at city speeds. A short final drive
      // (vs the 3.55 car default) spreads the ratios so it runs up through four gears to its top speed instead of
      // topping out in 2nd — its small wheel otherwise redlines 2nd right at the speed cap.
      Object.assign(spec,{torque:92,topSpeed:35,steerLock:.31,brakeForce:mass*11,gripRear:1.65,driftDamp:3.8,finalDrive:6.3,redline:6500});
      // The Cavalaque is a code-modelled hyperbike, not a commuter: ~450 km/h flat out. That needs taller gearing than the
      // commuter's 6.3 (6th would otherwise redline near 320 km/h), big power, a slim frontal area to cut drag, and
      // much stronger brakes to haul it down. The generic city bike above stays a 126 km/h commuter on finalDrive 6.3.
      if(bikeModels.has(skin.type))Object.assign(spec,{torque:450,topSpeed:125,frontArea:0.6,finalDrive:4.3,brakeForce:mass*26});
      // The Sombra is a torquier muscle bike, not a hyperbike: more shove off the line, a lower ~300 km/h ceiling (shorter
      // gearing), a fatter frontal area for drag, and brakes that are strong but not hyper-grade.
      if(skin.type==="sombra")Object.assign(spec,{torque:620,topSpeed:61.1,frontArea:0.75,finalDrive:5.2,brakeForce:mass*20});
    }
    // Gear everything but the heavy rigs and the player's own car from its cap and redline (cars.ts `geared`), on the
    // wheel it rolls on here: 6th cruises at 80 % of the redline at top speed instead of sitting on the limiter.
    if(!heavyRig&&!raceSpec)Object.assign(spec,geared(spec,d.radius));
    // A garage engine stage scales this car's own copy of the spec (never the shared roster entry).
    if(look?.engine&&!raceSpec)tuneSpec(spec,look.engine);
    if(look?.brakes&&!raceSpec)tuneBrakes(spec,look.brakes);
    const car=new Car(drive.sim.world,spec,skin);car.look=look;
    const entry={car,personal,skin:{...skin,driverTaken:true,flash:0}};
    owned.push(entry);current=entry;drive.selectCar(car);
    car.body.setLinvel({x:Math.sin(skin.yaw)*speed,y:0,z:-Math.cos(skin.yaw)*speed},true);
    if(!personal)changed();
  }
  function update(x:number,z:number){
    if(current.skin){
      const c=current.car,p=current.skin,rot=c.body.rotation();
      rotation.setFromQuaternion(quat.set(rot.x,rot.y,rot.z,rot.w));
      // A car's body leans out of a turn; a bike leans into it — the opposite roll. (Rider and bike share this one value.)
      const twoWheel=p.type==="bike"||bikeModels.has(p.type);
      Object.assign(p,{x:c.pos.x,y:c.pos.y-.5,z:c.pos.z,yaw:c.yaw,pitch:-rotation.x,roll:twoWheel?rotation.z:-rotation.z,
        braking:c.brakeLight>.1,reversing:c.vLong< -0.5&&c.input.brake>0.3,steer:c.steer,wheelAngle:c.wheels[0].spin});
    }
    // Every owned car with a detailed body keeps its CarView (race-car.ts) while driven, parked or left behind, so it is
    // pulled from the low-poly batch. Cars outside the window or the cap, street bodies and bikes stay low-poly.
    const near=(o:Owned)=>Math.hypot(o.skin!.x-x,o.skin!.z-z);
    const shown=owned.filter(o=>o.skin&&near(o)<400).sort((a,b)=>near(a)-near(b));
    const rich=new Set(shown.filter(o=>detailed(o.car)).slice(0,16));
    host.setDetailedCars([...rich].map(o=>({car:o.car,look:o.car.look})));
    const visible=shown.filter(o=>!rich.has(o)).slice(0,64);
    traffic.playerVehicles.splice(0,traffic.playerVehicles.length,...visible.map(o=>o.skin!));
    if(parkedBike && Math.hypot(parkedBike.x-x,parkedBike.z-z)<400)traffic.playerVehicles.push(parkedBike);
  }
  function find(x:number,y:number,z:number){
    let result:{distance:number;enter():void}|undefined;
    function offer(v:{x:number;y:number;z:number;yaw:number},width:number,length:number,enter:()=>void){
      if(Math.abs(v.y-y)>1.5)return;
      const fx=Math.sin(v.yaw),fz=-Math.cos(v.yaw),dx=x-v.x,dz=z-v.z;
      const side=dx*(-fz)+dz*fx,along=dx*fx+dz*fz,offset=Math.min(length*.37,Math.max(-length*.37,along));
      const sx=v.x+fx*offset-fz*Math.sign(side)*(width*.5+.35),sz=v.z+fz*offset+fx*Math.sign(side)*(width*.5+.35);
      const distance=Math.hypot(x-sx,z-sz);
      if(distance>2.3 || (result && distance>=result.distance))return;
      for(let t=.25;t<=1;t+=.25)if(solid(x+(sx-x)*t,z+(sz-z)*t,.08))return;
      result={distance,enter};
    }
    const bike=parkedBike;
    if(bike)offer(bike,dimensions.bike.width,dimensions.bike.length,mountPersonal);
    for(const o of owned)if(o!==current){
      const p=o.skin??{...o.car.pos,y:o.car.pos.y-.5,yaw:o.car.yaw};
      offer(p,o.car.spec.width,o.car.spec.length,()=>{current=o;drive.selectCar(o.car);});
    }
    for(const c of traffic.vehiclesNear(x,z,12)){
      const d=dimensions[c.type];
      offer(c,d.width,d.length,()=>{
        const speed=c.speed;host.life.bodies?.forget(c);traffic.seize(c);traffic.retire(c);take(c,speed);
      });
    }
    for(const [car,source] of drive.raceVehicles){
      const p={...car.pos,y:car.pos.y-.5,yaw:car.yaw};
      offer(p,car.spec.width,car.spec.length,()=>{
        source.take();
        take({...p,type:car.spec.id as TrafficPose["type"],taxi:false,paint:source.paint,signal:0,badge:0,pitch:0,roll:0,steer:0,wheelAngle:0,braking:false},car.vLong,car.spec);
      });
    }
    for(const v of venues.parkedCars)if(!taken.has(v)){
      const d=dimensions.sedan;
      offer(v,d.width,d.length,()=>{
        taken.add(v);v.node.visible=false;
        take({x:v.x,y:v.y,z:v.z,yaw:v.yaw,paint:v.paint,type:"sedan",taxi:false,pitch:0,roll:0,steer:0,wheelAngle:0,braking:false,signal:0,badge:0},0);
      });
    }
    return result;
  }
  function mountPersonal(){
    if(!parkedBike)return false;
    const bike=parkedBike;
    parkedBike=undefined;
    take(bike,0,undefined,true);
    return true;
  }
  function spawn(type:string,at:{x:number;y:number;z:number;yaw:number},look?:CarLook){
    // A QA shortcut: drop a fresh traffic body (hatch/sedan/van/bus/bike) at a point and drive it.
    if(!(type in dimensions))return false;
    const paints=[0xb23f2b,0x2b4fb2,0x1c1c1c,0xe6e6e6,0xd9a441,0x3a7d44];
    take({x:at.x,y:at.y,z:at.z,yaw:at.yaw,type:type as TrafficPose["type"],taxi:false,
      paint:paints[Math.floor(Math.random()*paints.length)],pitch:0,roll:0,steer:0,wheelAngle:0,braking:false,signal:0,badge:0},0,undefined,false,look);
    return true;
  }
  return {find,update,mountPersonal,spawn,parkBike(p:{x:number;y:number;z:number;yaw:number}){
    parkedBike={...p,type:"bike",taxi:false,paint:0xb23f2b,driverTaken:true,pitch:0,roll:0,steer:0,wheelAngle:0,braking:false,signal:0,badge:0};
  },get bike(){return parkedBike??owned.find(o=>o.personal)?.skin;},get current(){return current;},reset(){
    drive.selectCar(starter.car);current=starter;parkedBike=undefined;
    for(const o of owned.splice(1))drive.sim.world.removeRigidBody(o.car.body);
    for(const v of taken)v.node.visible=true;taken.clear();traffic.playerVehicles.length=0;host.setDetailedCars([]);
  }};
}
