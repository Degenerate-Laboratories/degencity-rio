import * as T from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {swimDuration,swimRate} from "../client/swimming";
import {beachWaterline,isBeach} from "../world/beach-ground";
import type {TrafficPose} from "../world/traffic-fleet";
import {createBoat,steerBoat} from "../world/boat";
import {region} from "../world/regional";
import {holdInHand} from "../story/stage/bucket";
import {casaGate,casaWalk} from "./gang-places";
import {CLOCK,G6} from "./gang-baile";
import {approach,colony,departure,landing,offshore,patrolFlank,patrolGrace,patrolSpawns,patrolVolleyDamage,patrolVolleyInterval,sand,surf,surfaceExposure} from "./gang-boat-places";
import {logDecision} from "./save";
import type {CampaignContext,Place} from "./types";

export const G5={ride:10,surf:11,return:12,escape:13,tarp:14} as const;
const gap=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(from:{x:number;z:number},to:{x:number;z:number})=>Math.atan2(to.x-from.x,from.z-to.z);
const step=(c:CampaignContext)=>c.state.steps.gang??0;
type Boat=ReturnType<typeof createBoat>;
type Cast={rat:CastPerson;bruna:CastPerson;girls:CastPerson[];neblina:CastPerson;peixe:CastPerson;minders:CastPerson[];fishers:CastPerson[]};
const still={throttle:0,steer:0};
const road={x:-1008,z:7052};
const defender={x:-1013,z:7055};
const coverAt={...colony,x:-1043};
const tarpFoot={...coverAt,x:coverAt.x-4};
const [pathX,pathZ]=casaWalk[casaWalk.length-2];
const gangArrival={...casaGate,x:pathX,z:pathZ};
const helmsman={x:-906,z:7040};
const escapeDialogue=[
  {at:2,id:"5.09.06",neblina:true},
  {at:3,id:"5.09.07"},
  {at:4,id:"5.09.01",neblina:true},
  {at:8,id:"5.09.02",neblina:true},
  {at:12,id:"5.09.08",neblina:true},
  {at:17,id:"5.09.03",neblina:true},
];


export function createGangBoat(){
  let owner:CampaignContext|undefined,boat:Boat|undefined,cast:Cast|undefined;
  let launches:Boat[]=[],props:Boat[]=[],set:T.Group|undefined;
  let cap:T.Group|undefined,tarp:T.Mesh|undefined,sedan:TrafficPose|undefined;
  let attached=false,attempt=0,spotted=0,submerged=0,signal=0,bolting=false,shot=0,hull=100,leg=0;
  let nextFire=0,escapeTime=0,boarding=false,rideHold=0,lineAt=0;
  let bag:T.Mesh<T.BoxGeometry,T.MeshStandardMaterial>|undefined;
  let beachLineAt=0,escapeLineAt=0,escapeLine=0,capLift=0,tarpTime=0;
  let tarpRemark=false;

  function coast(c:CampaignContext){
    return {water:(x:number,z:number)=>region.isOcean(x,z),sand:isBeach,ground:(x:number,z:number)=>c.ground(x,z)};
  }
  function say(c:CampaignContext,id:string,person?:CastPerson){return c.sayLine?.(id,person)??0;}
  function place(c:CampaignContext,p:CastPerson,x:number,z:number){
    p.root.position.set(x,c.ground(x,z),z);
  }
  function prop(parent:T.Object3D,size:[number,number,number],color:number,at:[number,number,number]){
    const mesh=new T.Mesh(new T.BoxGeometry(...size),new T.MeshStandardMaterial({color,roughness:.87}));
    mesh.position.set(...at);parent.add(mesh);return mesh;
  }
  function clean(){
    if(!owner)return;
    if(attached)owner.helm?.();
    owner.surfMeters?.();attached=false;
    boat?.dispose();boat=undefined;
    for(const launch of launches.splice(0))launch.dispose();
    for(const extra of props.splice(0))extra.dispose();
    if(bag){
      bag.removeFromParent();
      bag.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}});
      bag=undefined;
    }
    if(cast){for(const p of [cast.rat,cast.bruna,...cast.girls,cast.neblina,cast.peixe,...cast.minders,...cast.fishers])p.dispose();cast=undefined;}
    set?.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}});
    if(sedan&&owner.roadVehicles){
      const i=owner.roadVehicles.indexOf(sedan);
      if(i>=0)owner.roadVehicles.splice(i,1);
    }
    set?.removeFromParent();set=undefined;owner=undefined;cap=undefined;tarp=undefined;sedan=undefined;
  }
  const capHead=new T.Vector3(),capHand=new T.Vector3(),handoffPoint=new T.Vector3();
  const diveOrigin={x:0,z:0,yaw:0};
  function attach(c:CampaignContext,driven:boolean){
    attached=true;
    c.helm?.({pose:boat!.pose,drive(input,dt){
      if(driven){boat?.update(input,dt,c.swell?.()??0,24,launches.map(launch=>launch.pose));return;}
      if(!boat)return;
      const at=approach[leg];
      const drive=boarding||attempt<rideHold?still:steerBoat(boat.pose,at);
      boat.update(drive,dt,c.swell?.()??0,18);
      if(!boarding&&gap(boat.pose,at)<8&&leg<approach.length-1)leg++;
    }});
  }
  function spawn(c:CampaignContext,phase:number){
    clean();owner=c;
    attempt=spotted=submerged=signal=shot=nextFire=escapeTime=leg=rideHold=lineAt=0;
    bolting=boarding=false;hull=100;beachLineAt=escapeLineAt=escapeLine=capLift=tarpTime=0;tarpRemark=false;
    const spawnAt=phase===G5.ride?departure:phase===G5.tarp?coverAt:offshore;
    boat=createBoat(c.scene,{...spawnAt,yaw:phase===G5.ride?heading(departure,approach[0]):phase===G5.tarp?-Math.PI/2:heading(offshore,landing)},coast(c));
    set=new T.Group();c.scene.add(set);
    function person(id:string,seed:number,face=false){
      const p=new CastPerson(id,"campaign",c.scene,seed);
      p.forced=true;p.noDrop=true;p.face=face;
      return p;
    }
    cast={rat:person("faisca",661,true),bruna:person("passista-gold",662,true),
      girls:[person("bia",663,true),person("joana",664)],neblina:person("davi-19",665,true),peixe:person("gilvan-60",666,true),
      minders:[person("city-office",667),person("rafa",668)],
      fishers:[person("local-arpoador-uncle",671),person("local-biscoito",672)]};
    cast.bruna.skin="bikini-arpoador";
    cast.girls[0].skin="bikini-copacabana";cast.girls[1].skin="bikini-leme";
    for(const p of [cast.bruna,...cast.girls])p.gesture="idle";
    for(const [i,p] of cast.fishers.entries()){
      place(c,p,coverAt.x-2-i*1.4,coverAt.z+2+i*1.6);
      p.root.rotation.y=Math.PI;
      p.root.visible=phase===G5.tarp;
    }
    bag=prop(set,[.19,.24,.045],0x78989a,[0,0,0]);
    bag.name="Zip bag";bag.visible=false;
    prop(bag,[.18,.019,.047],0x294c54,[0,.103,0]);
    holdInHand(cast.neblina,bag,[0,.035,.065]);
    for(const [i,p] of cast.minders.entries()){
      place(c,p,defender.x,defender.z+i*3);p.root.rotation.y=Math.PI/2;
      p.root.visible=phase===G5.return;p.pose="aim";
    }
    if(phase<=G5.return&&c.roadVehicles){
      sedan={...defender,y:c.ground(defender.x,defender.z),yaw:Math.PI,pitch:0,roll:0,steer:0,wheelAngle:0,
        type:"sedan",taxi:false,paint:0x444e50,braking:false,signal:0,badge:0,driverTaken:true};
      c.roadVehicles.push(sedan);
    }
    cap=new T.Group();set.add(cap);
    const crown=new T.Mesh(new T.SphereGeometry(.122,12,6,0,Math.PI*2,0,Math.PI/2),new T.MeshStandardMaterial({color:0xb8945a}));
    cap.add(crown);prop(cap,[.19,.015,.15],0xb8945a,[0,.012,.11]);
    place(c,cast.rat,sand.x,sand.z);
    cast.rat.health=phase>=G5.return?0:30;
    cast.rat.damageable=false;
    cast.rat.root.visible=phase<G5.return;
    cast.rat.pose="sit";
    cast.bruna.root.rotation.y=Math.PI/2;
    cast.rat.root.rotation.y=Math.PI/2;
    place(c,cast.bruna,sand.x-2,sand.z-1.9);
    for(const [i,p] of cast.girls.entries())place(c,p,sand.x-2,sand.z+1.8+i*1.6);
    prop(set,[1.2,.025,2],0xd99e56,[sand.x,c.ground(sand.x,sand.z)+.015,sand.z]);
    prop(set,[.08,.27,.08],0x284c36,[sand.x-.65,c.ground(sand.x-.65,sand.z)+.14,sand.z+.6]);
    for(const z of [7470,7491]){
      props.push(createBoat(c.scene,{x:colony.x-4,z,yaw:-1.3},coast(c)));
    }
    if(phase===G5.escape){
      for(const at of patrolSpawns)launch(c,at.x,at.z);
    }else if(phase===G5.tarp)cover();
  }
  function launch(c:CampaignContext,x:number,z:number){
    launches.push(createBoat(c.scene,{x,z,yaw:heading({x,z},offshore)},coast(c),true));
  }
  function cover(){
    // Cross sections drape over the skiff's benches and narrow over its bow.
    const ribs=[[-3.65,.67,.75],[-2.1,1.31,1.07],[0,1.34,1.04],[1.9,1.24,1.09],[3.67,.27,.68]];
    const vertices:number[]=[],indices:number[]=[];
    for(const [z,width,height] of ribs)for(const cross of [-1,-.67,0,.67,1]){
      vertices.push(cross*width,height-(Math.abs(cross)===1?.57:.06*Math.abs(cross)),z);
    }
    for(let row=0;row<ribs.length-1;row++)for(let column=0;column<4;column++){
      const a=row*5+column;indices.push(a,a+5,a+1,a+1,a+5,a+6);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    tarp=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0x354d39,roughness:.98,side:T.DoubleSide}));
    tarp.position.copy(boat!.group.position);tarp.rotation.copy(boat!.group.rotation);set!.add(tarp);
    cast!.peixe.pose="sit";cast!.peixe.gesture=undefined;
  }
  function change(c:CampaignContext,phase:number){c.state.steps.gang=phase;c.save();}
  function reachSurf(c:CampaignContext,fresh:boolean){
    if(fresh)spawn(c,G5.surf);
    if(attached){c.helm?.();attached=false;}
    const at=fresh?surf:{x:boat!.pose.x-3,z:boat!.pose.z,name:offshore.name};
    c.travel(at,surf.arrivalHeading,c.state.bikePlace);
    c.clearHeat?.();
    const armory=c.armory;
    if(armory&&!armory.owns("sidearm"))armory.grant("sidearm");
    else if(armory?.kit().some(gun=>gun.id==="sidearm"&&gun.ammo+gun.reserve<3))armory.buyAmmo("sidearm",1);
    c.armory?.equip?.(0);
    if(bag)bag.visible=false;
    change(c,G5.surf);
    if(cast)cast.neblina.gesture=undefined;
    if(!fresh)say(c,"5.07.03",cast?.neblina);
  }
  function escape(c:CampaignContext,first=false){
    spawn(c,G5.escape);
    c.recoverAtClinic?.();c.clearHeat?.();
    c.travel(helmsmanPlace(),heading(offshore,landing),c.state.bikePlace);
    attach(c,true);c.wanted?.(3);change(c,G5.escape);
    escapeLineAt=first?say(c,"5.09.04",cast?.peixe)+.15:0;
  }
  function helmsmanPlace(){return {...helmsman,name:offshore.name};}
  function dressBoat(c:CampaignContext,phase:number){
    if(!boat||!cast)return;
    const p=boat.pose,along={x:Math.sin(p.yaw),z:-Math.cos(p.yaw)};
    const neblinaOffset=phase===G5.escape?-1.9:1.45;
    cast.neblina.root.position.set(p.x+along.x*neblinaOffset,p.y+.71,p.z+along.z*neblinaOffset);
    cast.neblina.root.rotation.y=phase>=G5.escape?Math.PI-p.yaw:-p.yaw;
    cast.peixe.root.position.set(p.x-along.x*2.65,p.y+.71,p.z-along.z*2.65);
    cast.peixe.root.rotation.y=Math.PI-p.yaw;
    if(phase===G5.ride&&bag){
      bag.visible=attempt>=lineAt&&attempt<rideHold;
      cast.neblina.gesture=bag.visible?"talk":undefined;
      if(bag.visible&&bag.parent!==set&&bag.parent){
        const handoff=Math.max(0,1-(rideHold-attempt)/.8);
        bag.position.set(0,.035,.065);
        if(handoff>0){
          handoffPoint.set(p.x,p.y+1.52,p.z);
          bag.position.lerp(bag.parent.worldToLocal(handoffPoint),handoff);
        }
      }
    }
    if(cap){
      const n=cast.neblina.root.position;
      const head=cast.neblina.actor?.bone("head"),hand=cast.neblina.actor?.bone("rightHand");
      if(head){head.getWorldPosition(capHead);capHead.y+=.22;}
      else capHead.set(n.x,n.y+1.77,n.z);
      if(hand)hand.getWorldPosition(capHand);
      else capHand.set(n.x+.38,n.y+1.46,n.z);
      cap.position.copy(capHead).lerp(capHand,capLift);
      cap.position.y+=Math.sin(Math.PI*capLift)*.19;
      cap.rotation.set(.7*capLift,cast.neblina.root.rotation.y,.45*capLift);
      cap.visible=phase<G5.return;
    }
    if(phase===G5.escape&&escapeTime<4.5){
      const pastRail=escapeTime-.65,water=c.swell?.()??0;
      if(pastRail<0){
        cast.peixe.pose="idle";
        const {x,z}=cast.peixe.root.position;
        Object.assign(diveOrigin,{x:x+along.z*.8,z:z-along.x*.8,yaw:Math.atan2(along.z,-along.x)});
      }else{
        const dive=pastRail<swimDuration.waterDive,pace=1.34,diveTime=swimDuration.waterDive;
        const distance=dive?pastRail*2:diveTime*2+(pastRail-diveTime)*pace;
        const {x,z,yaw}=diveOrigin;
        cast.peixe.swimAt(dive?"waterDive":"swim",x+Math.sin(yaw)*distance,z+Math.cos(yaw)*distance,yaw,water,
          dive?pastRail:(pastRail-diveTime)*swimRate(pace));
      }
    }else if(phase===G5.escape)cast.peixe.root.visible=false;
    if(phase===G5.tarp){
      for(const fisher of cast.fishers)fisher.gesture=tarpTime<1.25&&lineAt?"handsUp":"idle";
      place(c,cast.peixe,colony.x-1,colony.z+3);
      cast.peixe.root.rotation.set(0,Math.PI/2,0);
      place(c,cast.neblina,colony.x-4,colony.z-2);
    }
  }
  function fireFrom(c:CampaignContext,from:{x:number;z:number},damage:number){
    c.incoming?.({...from,y:Math.max(.6,c.ground(from.x,from.z)+1.2)},
      {x:c.player.x,y:c.swim?.swimming?.25:Math.max(.9,c.ground(c.player.x,c.player.z)+1.1),z:c.player.z});
    if(damage>0)c.hurt?.(damage);
  }
  function go(c:CampaignContext){
    spawn(c,G5.ride);
    c.travel(departure,boat!.pose.yaw,c.state.bikePlace);
    attach(c,false);change(c,G5.ride);
    c.clearHeat?.();
    lineAt=say(c,"5.07.04",cast?.peixe)+.2;
    rideHold=lineAt+3.5;
  }
  function finish(c:CampaignContext){
    c.clearHeat?.();clean();
    c.state.minutes=Math.max(c.state.minutes,CLOCK.golden-10);
    (c.state.notes??={})["Neblina"]="Sorriso is dead. The boat is covered at Posto 6. Back up the Tabajaras for the paredão.";
    logDecision(c.state,"gang:escape","Lost the patrols under the tarp at Posto 6");
    c.travel(gangArrival,heading(casaGate,gangArrival),c.state.bikePlace);
    change(c,G6.golden);
  }
  function resumeReturn(c:CampaignContext){
    spawn(c,G5.return);
    c.travel(surf,surf.arrivalHeading,c.state.bikePlace);
    c.armory?.draw?.("sidearm");
    c.wanted?.(2);c.save();
  }
  function down(c:CampaignContext){
    const phase=step(c);
    if(phase<G5.surf||phase>G5.escape)return false;
    c.recoverAtClinic?.();c.clearHeat?.();c.clearWounds?.();
    if(phase===G5.escape){c.notice("Boat escape · try again");escape(c);}
    else if(phase===G5.return){c.notice("Back to the swim to Peixe");resumeReturn(c);}
    else {c.notice("Back to the breakers");reachSurf(c,true);}
    return true;
  }
  return {
    start:go,
    down,
    restart(c:CampaignContext){
      if(step(c)===G5.ride){go(c);return true;}
      if(step(c)===G5.tarp){
        spawn(c,G5.tarp);c.travel(tarpFoot,Math.PI/2,c.state.bikePlace);c.wanted?.(3);c.save();
        return true;
      }
      return down(c);
    },
    objective(c:CampaignContext){
      const phase=step(c);
      function at(place:Place,label:string,radius=0,use=()=>{}){
        return {at:place,label,radius,use(){if(step(c)===phase&&gap(c.player,place)<=radius)use();}};
      }
      switch(phase){
        case G5.ride:return at(offshore,boarding?"Over the side":"Ride with Peixe",boarding&&attempt>=lineAt?12:0,()=>reachSurf(c,false));
        case G5.surf:return signal||bolting?{...at(sand,bolting?"Sorriso is running · stop him before the road":"Bruna’s signal · surface and shoot Sorriso"),worldMarker:false}:
          at(surf,gap(c.player,surf)<18?"Wait below the surface · C to dive · Space to rise":"Swim to the breakers · C to dive · Space to rise");
        case G5.return:return at(boat?{...offshore,x:boat.pose.x,z:boat.pose.z}:offshore,"Swim back and take the helm",6,()=>escape(c,true));
        case G5.escape:return at(gap(c.player,landing)<50?coverAt:landing,"Drive to the blue boats · Posto 6");
        case G5.tarp:return at(coverAt,"Get under the tarp",lineAt?0:5,()=>finish(c));
      }
    },
    update(c:CampaignContext,dt:number){
      const phase=step(c);
      if(phase<G5.ride||phase>G5.tarp){clean();return;}
      if(!owner){
        if(phase===G5.ride)go(c);
        if(phase===G5.surf)reachSurf(c,true);
        if(phase===G5.return)resumeReturn(c);
        if(phase===G5.escape)escape(c);
        if(phase===G5.tarp){spawn(c,phase);c.travel(tarpFoot,Math.PI/2,c.state.bikePlace);c.wanted?.(3);}
      }
      if(!cast||!boat)return;
      attempt+=dt;
      dressBoat(c,phase);
      c.surfMeters?.(phase===G5.surf&&!signal&&!bolting?spotted*100:undefined,phase===G5.escape?hull:undefined);
      if(phase===G5.ride){
        if(leg===0&&attempt-dt<lineAt&&attempt>=lineAt)rideHold=attempt+say(c,"5.07.01",cast.neblina)+.2;
        if(!boarding&&leg===approach.length-1&&gap(boat.pose,offshore)<9){boarding=true;boat.pose.speed=0;lineAt=attempt+say(c,"5.07.02",cast.neblina)+.15;}
        return;
      }
      if(phase===G5.surf){
        const at=cast.rat.root.position,distance=beachWaterline(c.player.x,c.player.z);
        const under=c.swim?.underwater,toBreakers=gap(c.player,surf),near=toBreakers<18;
        if(!signal&&!bolting){
          if(under&&near){submerged+=dt;spotted=Math.max(0,spotted-dt*.25);}
          else if(!under)spotted=Math.min(1,spotted+dt*surfaceExposure(toBreakers,gap(c.player,sand),distance));
          if(spotted>=1){bolting=true;cast.rat.damageable=true;c.armory?.draw?.("sidearm");say(c,"5.08.03",cast.rat);}
          else if(submerged>=3.8){
            signal=6;cast.rat.damageable=true;c.armory?.draw?.("sidearm");
            cast.bruna.pose="idle";cast.bruna.root.rotation.y=Math.PI/2;cast.bruna.gesture="handsUp";
            cast.rat.pose="idle";cast.rat.gesture="idle";cast.neblina.gesture="handsUp";
            say(c,"5.08.02",cast.bruna);
          }else if(near&&shot===0){shot=1;beachLineAt=attempt+say(c,"5.08.06",cast.bruna);}
          else if(shot===1&&attempt>=beachLineAt){shot=2;say(c,"5.08.01",cast.rat);}
        }else if(signal>0&&(!under||capLift>0)){
          capLift=Math.min(1,capLift+dt*1.8);
          if(signal>4.35&&signal-dt<=4.35)say(c,"5.08.04",cast.rat);
          signal=Math.max(0,signal-dt);
          if(!signal){bolting=true;cast.bruna.gesture=undefined;cast.neblina.gesture=undefined;}
        }
        if(bolting){
          const left=gap(at,road),move=Math.min(left,dt*4.4);
          if(left<1){c.notice("Sorriso made the road · back to the breakers");reachSurf(c,true);return;}
          cast.rat.gesture=undefined;cast.rat.pose="sprint";cast.rat.root.rotation.y=Math.PI+heading(at,road);
          place(c,cast.rat,at.x+(road.x-at.x)*move/left,at.z+(road.z-at.z)*move/left);
        }
        return;
      }
      if(phase===G5.return){
        for(const [i,p] of [cast.bruna,...cast.girls].entries()){
          p.gesture=undefined;p.pose="jog";p.root.rotation.y=-Math.PI/2;
          const at=p.root.position;
          place(c,p,Math.max(road.x,at.x-dt*(2+i*.15)),at.z);
        }
        if(attempt>nextFire&&gap(c.player,road)<145&&cast.minders.some(p=>p.health>0)){
          nextFire=attempt+2.5;fireFrom(c,defender,c.swim?.underwater?0:3);
        }
      }
      if(phase===G5.escape){
        escapeTime+=dt;c.wanted?.(3);
        const dialogue=escapeDialogue[escapeLine];
        if(dialogue&&escapeTime>=Math.max(escapeLineAt,dialogue.at)){
          escapeLineAt=escapeTime+say(c,dialogue.id,dialogue.neblina?cast.neblina:undefined)+.15;
          escapeLine++;
        }
        for(const [i,patrol] of launches.entries()){
          const p=boat.pose,flank=patrolFlank(patrol.pose,p,i);
          patrol.update(steerBoat(patrol.pose,flank.at),dt,c.swell?.()??0,flank.speed,[p,launches[1-i].pose]);
          const damage=patrolVolleyDamage(gap(patrol.pose,p));
          if(escapeTime>patrolGrace&&damage&&escapeTime>nextFire){
            nextFire=escapeTime+patrolVolleyInterval;
            fireFrom(c,patrol.pose,0);hull-=damage;
            c.incoming?.({x:cast.neblina.root.position.x,y:p.y+1.6,z:cast.neblina.root.position.z},
              {x:patrol.pose.x,y:patrol.pose.y+1.2,z:patrol.pose.z});
          }
        }
        if(hull<=0){c.notice("Hull lost · back at the boat");escape(c);return;}
        if(gap(boat.pose,coverAt)<10&&isBeach(boat.pose.x,boat.pose.z)){
          c.helm?.();attached=false;
          c.travel(tarpFoot,Math.PI/2,c.state.bikePlace);
          for(const patrol of launches.splice(0))patrol.dispose();
          Object.assign(boat.pose,{x:coverAt.x,z:coverAt.z,yaw:-Math.PI/2,speed:0});
          boat.update(still,0,0);
          cover();tarp?.scale.set(.35,1,1);cast.peixe.root.visible=true;
          for(const fisher of cast.fishers)fisher.root.visible=true;
          lineAt=attempt+say(c,"5.09.09",cast.peixe)+.15;
          change(c,G5.tarp);
        }
      }
      if(phase===G5.tarp){
        c.wanted?.(3);
        if(lineAt){
          tarpTime+=dt;
          tarp?.scale.set(Math.min(1,.35+tarpTime*.52),1,1);
          if(attempt>=lineAt){
            if(!tarpRemark){tarpRemark=true;lineAt=attempt+say(c,"5.09.05",cast.peixe)+.15;}
            else lineAt=0;
          }
        }
      }
    },
    hit(c:CampaignContext,person:CastPerson,killed:boolean){
      if(step(c)!==G5.surf||person!==cast?.rat||!killed||(!signal&&!bolting))return;
      attempt=0;nextFire=.6;
      for(const minder of cast.minders)minder.root.visible=true;
      say(c,"5.08.05",cast.girls[0]);
      c.wanted?.(2);
      logDecision(c.state,"gang:boat",bolting?"Sorriso fell before the road":"Sorriso fell on the sand");
      change(c,G5.return);
    },
    inspect:()=>({boat:boat&&{...boat.pose,boarding:boarding&&attempt>=lineAt,spotted,submerged,signal,bolting,hull,escapeTime,launches:launches.length,
      rat:cast&&{x:cast.rat.root.position.x,y:cast.rat.root.position.y,z:cast.rat.root.position.z,health:cast.rat.health}}}),
    dispose:clean,
  };
}
