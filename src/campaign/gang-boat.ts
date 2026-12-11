import * as T from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {beachWaterline,isBeach} from "../world/beach-ground";
import type {TrafficPose} from "../world/traffic-fleet";
import {createBoat,steerBoat} from "../world/boat";
import {region} from "../world/regional";
import {casaGate} from "./gang-places";
import {CLOCK,G6} from "./gang-baile";
import {approach,colony,departure,landing,offshore,sand,surf} from "./gang-boat-places";
import {logDecision} from "./save";
import type {CampaignContext,Place} from "./types";

export const G5={ride:10,surf:11,return:12,escape:13,tarp:14} as const;
const gap=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(from:{x:number;z:number},to:{x:number;z:number})=>Math.atan2(to.x-from.x,from.z-to.z);
const step=(c:CampaignContext)=>c.state.steps.gang??0;
type Boat=ReturnType<typeof createBoat>;
type Cast={rat:CastPerson;bruna:CastPerson;girls:CastPerson[];neblina:CastPerson;peixe:CastPerson;minders:CastPerson[]};
const still={throttle:0,steer:0};
const road={x:-1008,z:7052};
const defender={x:-1013,z:7055};
const coverAt={...colony,x:-1043};
const helmsman={x:-906,z:7040};


export function createGangBoat(){
  let owner:CampaignContext|undefined,boat:Boat|undefined,cast:Cast|undefined;
  let launches:Boat[]=[],props:Boat[]=[],set:T.Group|undefined;
  let cap:T.Group|undefined,sedan:TrafficPose|undefined;
  let attached=false,attempt=0,spotted=0,submerged=0,signal=0,bolting=false,shot=0,hull=100,leg=0;
  let nextFire=0,escapeTime=0,boarding=false,signalled=false;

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
    if(cast){for(const p of [cast.rat,cast.bruna,...cast.girls,cast.neblina,cast.peixe,...cast.minders])p.dispose();cast=undefined;}
    set?.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}});
    if(sedan&&owner.roadVehicles){
      const i=owner.roadVehicles.indexOf(sedan);
      if(i>=0)owner.roadVehicles.splice(i,1);
    }
    set?.removeFromParent();set=undefined;owner=undefined;cap=undefined;sedan=undefined;
  }
  function attach(c:CampaignContext,driven:boolean){
    attached=true;
    c.helm?.({pose:boat!.pose,drive(input,dt){
      if(driven){boat?.update(input,dt,c.swell?.()??0);return;}
      if(!boat)return;
      const at=approach[leg];
      const drive=boarding?still:steerBoat(boat.pose,at);
      boat.update(drive,dt,c.swell?.()??0);
      if(!boarding&&gap(boat.pose,at)<8&&leg<approach.length-1)leg++;
    }});
  }
  function spawn(c:CampaignContext,phase:number){
    clean();owner=c;
    attempt=spotted=submerged=signal=shot=nextFire=escapeTime=leg=0;
    bolting=boarding=signalled=false;hull=100;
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
      minders:[person("local-flanelinha",667),person("rafa",668)]};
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
    const crown=new T.Mesh(new T.SphereGeometry(.122,12,6,0,Math.PI*2,0,Math.PI/2),new T.MeshStandardMaterial({color:0x6c6553}));
    cap.add(crown);prop(cap,[.19,.015,.15],0x6c6553,[0,.012,.11]);
    place(c,cast.rat,sand.x,sand.z);
    cast.rat.health=phase>=G5.return?0:30;
    cast.rat.root.visible=phase<G5.return;
    cast.rat.pose="crouch";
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
      launch(c,offshore.x+38,offshore.z-25);
      launch(c,offshore.x+55,offshore.z+95);
    }else if(phase===G5.tarp)cover(c);
  }
  function launch(c:CampaignContext,x:number,z:number){
    launches.push(createBoat(c.scene,{x,z,yaw:heading({x,z},offshore)},coast(c),true));
  }
  function cover(c:CampaignContext){
    const y=c.ground(coverAt.x,coverAt.z)+1;
    const tarp=prop(set!,[2.78,.075,6.6],0x32453a,[coverAt.x,y,coverAt.z]);
    tarp.rotation.y=Math.PI/2;
    for(const sign of [-1,1]){
      const flap=prop(set!,[6.6,.88,.06],0x354a3e,[coverAt.x,y-.35,coverAt.z+sign*1.27]);
      flap.rotation.x=sign*.16;
    }
  }
  function change(c:CampaignContext,phase:number){c.state.steps.gang=phase;c.save();}
  function reachSurf(c:CampaignContext,fresh:boolean){
    if(fresh)spawn(c,G5.surf);
    if(attached){c.helm?.();attached=false;}
    const at=fresh?surf:{x:boat!.pose.x-3,z:boat!.pose.z,name:offshore.name};
    c.travel(at,surf.arrivalHeading,c.state.bikePlace);
    c.clearHeat?.();c.arm?.();c.armory?.draw?.("sidearm");
    change(c,G5.surf);
    if(!fresh)say(c,"5.07.03",cast?.neblina);
  }
  function escape(c:CampaignContext){
    spawn(c,G5.escape);
    c.recoverAtClinic?.();c.clearHeat?.();
    c.travel(helmsmanPlace(),heading(offshore,landing),c.state.bikePlace);
    attach(c,true);c.wanted?.(3);change(c,G5.escape);
    say(c,"5.09.04",cast?.peixe);
  }
  function helmsmanPlace(){return {...helmsman,name:offshore.name};}
  function dressBoat(c:CampaignContext,phase:number){
    if(!boat||!cast)return;
    const p=boat.pose,along={x:Math.sin(p.yaw),z:-Math.cos(p.yaw)};
    cast.neblina.root.position.set(p.x-along.x*1.85,p.y+.64,p.z-along.z*1.85);
    cast.neblina.root.rotation.y=phase>=G5.escape?Math.PI-p.yaw:-p.yaw;
    cast.peixe.root.position.set(p.x+along.x*.9,p.y+.64,p.z+along.z*.9);
    cast.peixe.root.rotation.y=Math.PI-p.yaw;
    if(cap){
      const n=cast.neblina.root.position;
      const head=cast.neblina.actor?.bone("head");
      if(!signalled&&head){head.getWorldPosition(cap.position);cap.position.y+=.13;}
      else cap.position.set(n.x+(signalled?.29:0),n.y+(signalled?1.18:1.67),n.z);
      cap.rotation.y=cast.neblina.root.rotation.y;
      cap.visible=phase<G5.return;
    }
    if(phase===G5.escape&&escapeTime<3.2){
      cast.peixe.pose=escapeTime<1.1?"idle":escapeTime<1.8?"dive":"swim";
      cast.peixe.root.position.set(helmsman.x+3*Math.max(0,escapeTime-1.1),escapeTime<1.1?.65:-.25,helmsman.z);
    }else if(phase===G5.escape)cast.peixe.root.visible=false;
    if(phase===G5.tarp){
      place(c,cast.peixe,colony.x-1,colony.z+3);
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
    say(c,"5.07.04",cast?.peixe);
  }
  function finish(c:CampaignContext){
    c.clearHeat?.();clean();
    c.state.minutes=Math.max(c.state.minutes,CLOCK.golden-10);
    (c.state.notes??={})["Neblina"]="Sorriso is dead. The boat is covered at Posto 6. Back up the Tabajaras for the paredão.";
    logDecision(c.state,"gang:escape","Lost the patrols under the tarp at Posto 6");
    c.travel(casaGate,casaGate.arrivalHeading,c.state.bikePlace);
    change(c,G6.golden);
  }
  function down(c:CampaignContext){
    const phase=step(c);
    if(phase<G5.surf||phase>G5.escape)return false;
    c.recoverAtClinic?.();c.clearHeat?.();c.clearWounds?.();
    if(phase===G5.escape){c.notice("Boat escape · try again");escape(c);}
    else {c.notice("Back to the breakers");reachSurf(c,true);}
    return true;
  }
  return {
    start:go,
    down,
    restart(c:CampaignContext){
      if(step(c)===G5.ride){go(c);return true;}
      if(step(c)===G5.tarp){
        spawn(c,G5.tarp);c.travel(coverAt,0,c.state.bikePlace);c.wanted?.(3);c.save();
        return true;
      }
      if(step(c)===G5.return){
        spawn(c,G5.return);c.travel(surf,surf.arrivalHeading,c.state.bikePlace);c.save();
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
        case G5.ride:return at(offshore,boarding?"Over the side":"Ride with Peixe",boarding?12:0,()=>reachSurf(c,false));
        case G5.surf:return signal||bolting?at(sand,bolting?"Sorriso is running · stop him before the road":"Surface and shoot Sorriso"):
          at(surf,"Swim to the breakers · C to dive · Space to rise");
        case G5.return:return at(boat?{...offshore,x:boat.pose.x,z:boat.pose.z}:offshore,"Swim back and take the helm",6,()=>escape(c));
        case G5.escape:return at(gap(c.player,landing)<50?coverAt:landing,"Drive to the blue boats · Posto 6");
        case G5.tarp:return at(coverAt,"Get under the tarp",5,()=>finish(c));
      }
    },
    update(c:CampaignContext,dt:number){
      const phase=step(c);
      if(phase<G5.ride||phase>G5.tarp){clean();return;}
      if(!owner){
        if(phase===G5.ride)go(c);
        if(phase===G5.surf)reachSurf(c,true);
        if(phase===G5.return){spawn(c,phase);c.travel(surf,surf.arrivalHeading,c.state.bikePlace);}
        if(phase===G5.escape)escape(c);
        if(phase===G5.tarp){spawn(c,phase);c.travel(coverAt,0,c.state.bikePlace);c.wanted?.(3);}
      }
      if(!cast||!boat)return;
      attempt+=dt;
      dressBoat(c,phase);
      c.surfMeters?.(phase===G5.surf&&!signal&&!bolting?spotted*100:undefined,phase===G5.escape?hull:undefined);
      if(phase===G5.ride){
        if(attempt-dt<3&&attempt>=3)say(c,"5.07.01",cast.neblina);
        if(!boarding&&leg===approach.length-1&&gap(boat.pose,offshore)<9){boarding=true;boat.pose.speed=0;say(c,"5.07.02",cast.neblina);}
        return;
      }
      if(phase===G5.surf){
        const at=cast.rat.root.position,distance=beachWaterline(c.player.x,c.player.z);
        const under=c.swim?.underwater,near=gap(c.player,surf)<18;
        if(!signal&&!bolting){
          if(under&&near){submerged+=dt;spotted=Math.max(0,spotted-dt*.25);}
          else if(!under&&(near||gap(c.player,sand)<55))spotted=Math.min(1,spotted+dt*(distance<20?.55:.09));
          if(spotted>=1){bolting=true;say(c,"5.08.03",cast.rat);}
          else if(submerged>=3.8){
            signal=6;signalled=true;cast.bruna.root.rotation.y=Math.PI/2;cast.bruna.gesture="talk";
            cast.rat.pose="idle";cast.neblina.gesture="talk";
            say(c,"5.08.02",cast.bruna);
          }else if(near&&!shot){shot=1;say(c,"5.08.01",cast.rat);}
        }else if(signal>0){
          if(signal>4.35&&signal-dt<=4.35)say(c,"5.08.04",cast.rat);
          signal=Math.max(0,signal-dt);
          if(!signal)bolting=true;
        }
        if(bolting){
          const left=gap(at,road),move=Math.min(left,dt*4.4);
          if(left<1){c.notice("Sorriso made the road · back to the breakers");reachSurf(c,true);return;}
          cast.rat.pose="sprint";cast.rat.root.rotation.y=Math.PI+heading(at,road);
          place(c,cast.rat,at.x+(road.x-at.x)*move/left,at.z+(road.z-at.z)*move/left);
        }
        return;
      }
      if(phase===G5.return){
        for(const [i,p] of [cast.bruna,...cast.girls].entries()){
          p.pose="jog";p.root.rotation.y=-Math.PI/2;
          const at=p.root.position;
          place(c,p,Math.max(road.x,at.x-dt*(2+i*.15)),at.z);
        }
        if(attempt>nextFire&&gap(c.player,road)<145&&cast.minders.some(p=>p.health>0)){
          nextFire=attempt+2.5;fireFrom(c,defender,c.swim?.underwater?0:3);
        }
      }
      if(phase===G5.escape){
        const before=escapeTime;escapeTime+=dt;c.wanted?.(3);
        if(before<3.5&&escapeTime>=3.5)say(c,"5.09.01",cast.neblina);
        if(before<9&&escapeTime>=9)say(c,"5.09.02",cast.neblina);
        if(before<16&&escapeTime>=16)say(c,"5.09.03",cast.neblina);
        for(const [i,patrol] of launches.entries()){
          const p=boat.pose,lead=2.2+i*1.3;
          patrol.update(steerBoat(patrol.pose,{x:p.x+Math.sin(p.yaw)*p.speed*lead,z:p.z-Math.cos(p.yaw)*p.speed*lead}),dt,c.swell?.()??0);
          const d=gap(patrol.pose,p);
          if(d<7)hull-=16*dt;
          if(d<95&&escapeTime>nextFire){
            nextFire=escapeTime+1.65;
            fireFrom(c,patrol.pose,0);hull-=d<36?6:3;
            c.incoming?.({x:cast.neblina.root.position.x,y:p.y+1.6,z:cast.neblina.root.position.z},
              {x:patrol.pose.x,y:patrol.pose.y+1.2,z:patrol.pose.z});
          }
        }
        if(hull<=0){c.notice("Hull lost · back at the boat");escape(c);return;}
        if(gap(boat.pose,coverAt)<10&&isBeach(boat.pose.x,boat.pose.z)){
          c.helm?.();attached=false;
          c.travel({...coverAt,x:coverAt.x-4},-Math.PI/2,c.state.bikePlace);
          for(const patrol of launches.splice(0))patrol.dispose();
          Object.assign(boat.pose,{x:coverAt.x,z:coverAt.z,yaw:-Math.PI/2,speed:0});
          boat.update(still,0,0);
          cover(c);cast.peixe.root.visible=true;cast.peixe.pose="crouch";
          say(c,"5.09.05",cast.peixe);
          change(c,G5.tarp);
        }
      }
      if(phase===G5.tarp)c.wanted?.(3);
    },
    hit(c:CampaignContext,person:CastPerson,killed:boolean){
      if(step(c)!==G5.surf||person!==cast?.rat||!killed)return;
      attempt=0;nextFire=.6;
      for(const minder of cast.minders)minder.root.visible=true;
      say(c,"5.08.05",cast.girls[0]);
      c.wanted?.(2);
      logDecision(c.state,"gang:boat",bolting?"Sorriso fell before the road":"Sorriso fell on the sand");
      change(c,G5.return);
    },
    fired(c:CampaignContext){if(step(c)===G5.surf&&!signal&&!bolting){bolting=true;spotted=1;if(cast)say(c,"5.08.03",cast.rat);}},
    inspect:()=>({boat:boat&&{...boat.pose,boarding,spotted,submerged,signal,bolting,hull,escapeTime,launches:launches.length,
      rat:cast&&{x:cast.rat.root.position.x,y:cast.rat.root.position.y,z:cast.rat.root.position.z,health:cast.rat.health}}}),
    dispose:clean,
  };
}
