import * as T from "three/webgpu";
import type {CampaignState} from "../campaign/types";
import type {CityDrive} from "../drive/city";
import {Race} from "../drive/race";
import {addStreetOpponents} from "./street-opponents";
import {streetRaceCourse,raceStarts,type RaceStart} from "../world/circuits";
import {region} from "../world/regional";
import type {ControllerState} from "../world/controller";
import {disposeGroup} from "./district-scenes";
import {reais} from "./money";

const startRadius=46;
const payoutKey=(event:RaceStart)=>"raceWon:"+event.id;
export function racePrize(event:RaceStart,state?:CampaignState){
  return state?.flags[payoutKey(event)]?0:event.prize;
}


type Host={
  eligible():boolean;
  campaign():CampaignState|undefined;
  award(amount:number):void;
  notice(text:string):void;
};

function purse(event:RaceStart,state?:CampaignState){
  const amount=racePrize(event,state);
  return amount?"First place · "+reais(amount):"R$ 0 · Prize already paid";
}

// Keep the course in view throughout the race. One instanced draw for every
// pair of posts. Only the next gate turns gold and grows above the others.
function raceMarkers(scene:T.Scene,race:Race){
  const poles=new T.InstancedMesh(new T.CylinderGeometry(.13,.17,1,8),
    new T.MeshBasicMaterial({transparent:true,opacity:.83,depthWrite:false}),race.gates.length*2);
  poles.name="Street race checkpoints";
  const matrix=new T.Matrix4(),tint=new T.Color();
  const pins=race.gates.map(g=>({x:g.x,z:g.z,color:"#42e3ff",size:3}));
  const draw=(i:number,next:boolean,passed=false)=>{
    const g=race.gates[i],h=next?5.6:3.6,r=Math.max(1.5,g.half);
    const color=next?"#ffcc29":passed?"#779397":"#42e3ff";
    pins[i].color=color;
    for(const side of [-1,1]){
      const slot=2*i+(side>0?1:0);
      matrix.makeScale(next?1.4:1,h,next?1.4:1);
      matrix.setPosition(g.x-side*g.fz*r,g.y+h/2,g.z+side*g.fx*r);
      poles.setMatrixAt(slot,matrix);poles.setColorAt(slot,tint.set(color));
    }
    poles.instanceMatrix.needsUpdate=poles.instanceColor!.needsUpdate=true;
  };
  race.gates.forEach((_,i)=>draw(i,i===0));
  poles.frustumCulled=false;
  scene.add(poles);
  let current=0;
  return {pins,update(next:number){
    if(current===next)return;
    draw(current,false,true);draw(next,true);current=next;
  },dispose(){
    poles.removeFromParent();poles.dispose();poles.geometry.dispose();poles.material.dispose();
  }};
}

export function createStreetRaces(scene:T.Scene,drive:CityDrive,host:Host){
  const sim=drive.sim;
  let active:ReturnType<typeof start> | undefined;
  function start(event:RaceStart){
    const {course,gates,grid,stations}=streetRaceCourse(event);
    const car=drive.car;
    drive.place(grid(1),false,(x,z,y)=>region.groundHeight(x,z,y));
    const race=new Race(gates,course.closed?"circuit":"sprint",1);
    race.add(car,"Léo",true);
    const opponents=addStreetOpponents(scene,sim,race,course,grid);
    const markers=raceMarkers(scene,race);
    const route=course.stations.map(p=>[p.x,p.z] as [number,number]);
    if(course.closed)route.push(route[0]);
    // Keep guidance on this leg of the course, even where another leg crosses
    // it or the shortest path to the next checkpoint uses the wrong ramp.
    const legs=stations.map((end,i)=>i?route.slice(stations[i-1],end+1):route.slice(stations.at(-1)!));
    const hadGunfire=sim.dirty;
    sim.dirty=false;
    sim.race=race;
    race.start();
    return {event,car,race,route,legs,markers,opponents,hadGunfire,save:host.campaign()};
  }

  function cancel(){
    if(!active)return;
    const {race,car,opponents,hadGunfire,markers}=active;
    active=undefined;
    markers.dispose();
    race.stop();
    car.frozen=false;
    if(sim.race===race)sim.race=undefined;
    sim.dirty=hadGunfire;
    for(const {driver,view} of opponents.toReversed()){
      sim.removeLastOpponent(driver);
      disposeGroup(view.group);
    }
  }

  function nearby(player:ControllerState){
    if(!host.eligible())return;
    const height=player.mode==="drive"?drive.car.pos.y:region.groundHeight(player.x,player.z);
    return raceStarts.find(event=>Math.abs(height-event.y)<4&&Math.hypot(player.x-event.x,player.z-event.z)<startRadius);
  }
  function update(dt:number,player:ControllerState,night:number){
    if(!active)return;
    const {event,car,race,opponents,save}=active;
    if(!host.eligible()||drive.car!==car||player.mode!=="drive"||host.campaign()!==save){cancel();return;}
    const entrant=race.entrants[0];
    if(entrant.finish!==undefined){
      const prize=entrant.place===1?racePrize(event,save):0;
      if(prize&&save)save.flags[payoutKey(event)]=true;
      cancel();
      if(prize)host.award(prize);
      host.notice(entrant.place===1?(prize?"Race won · +"+reais(prize):"Race won · Prize already paid"):"Race finished · Place "+entrant.place+" of "+race.entrants.length);
      return;
    }
    active.markers.update(entrant.next);
    for(const {driver,view} of opponents){
      view.night=night;
      view.capture();
      view.update(1,sim.gunners[sim.cars.indexOf(driver)],undefined,dt);
    }
  }
  return {
    update,cancel,
    use(player:ControllerState){
      if(active){
        if(Math.abs(player.speedKmh)<5){cancel();host.notice("Race left");return true;}
        return false;
      }
      const event=nearby(player);
      if(!event||sim.race)return false;
      if(player.mode!=="drive"){host.notice("Mount a bike or get in a car to race");return true;}
      if(Math.abs(player.speedKmh)>5)return false;
      active=start(event);
      return true;
    },
    prompt(player:ControllerState){
      if(active)return Math.abs(player.speedKmh)<5?"F · Leave race":undefined;
      const event=nearby(player);
      if(!event||Math.abs(player.speedKmh)>5)return;
      return (player.mode==="drive"?"F · Enter race · "+event.name:"Get in a vehicle to race")+" · "+purse(event,host.campaign());
    },
    get target(){return active?.race.gates[active.race.entrants[0].next];},
    guidance(){
      if(!active)return;
      const e=active.race.entrants[0],at=active.race.gates[e.next];
      const leg=active.legs[e.next],p=e.car.pos;
      const onLine=e.passed>0&&leg.some(([x,z])=>(x-p.x)**2+(z-p.z)**2<25**2);
      return {at,color:0x42e3ff,text:active.event.name,raceLeg:onLine?leg:undefined,worldMarker:false};
    },
    rivalPins(){return active?.opponents.map(({driver,color})=>({x:driver.pos.x,z:driver.pos.z,color,size:5}))??[];},
    route(){return active?.route??[];},
    pins(){return active?.markers.pins??[];},
    line(){
      if(!active)return;
      const {event,race}=active,entrant=race.entrants[0];
      return {head:event.name,text:race.state==="countdown"?"Starts in "+Math.ceil(race.clock)+" · "+purse(event,active.save):
        (entrant.wrongWay>2?"Wrong way · ":"")+"Place "+entrant.place+" of "+race.entrants.length+" · Checkpoint "+(entrant.next===0&&entrant.lap>0?race.gates.length:entrant.next+1)+" of "+race.gates.length};
    },
    dispose:cancel,
  };
}
