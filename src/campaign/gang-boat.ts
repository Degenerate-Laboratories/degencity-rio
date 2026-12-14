import * as T from "three/webgpu";
import {createSurfMedia} from "../client/surf-media";
import {createBlockade} from "./gang-blockade";
import {createFlotilla} from "./gang-flotilla";
import {CastPerson} from "../client/cast-person";
import {swimDuration,swimRate} from "../client/swimming";
import {beachWaterline,isBeach} from "../world/beach-ground";
import type {TrafficPose} from "../world/traffic-fleet";
import {harbourDeck} from "../world/marina-harbour";
import {boatPoint} from "../world/boat-motion";
import {garageLocal,marinaGarage} from "../world/marina-garage-plan";
import {createBoat,steerBoat} from "../world/boat";
import {aboard,boatChairs} from "../world/peixe-speedboat";
import {region} from "../world/regional";
import {holdInHand} from "../story/stage/bucket";
import {casaGate,casaWalk,gangActive,quadraKerb} from "./gang-places";
import {CLOCK,G6} from "./gang-baile";
import {
  approach,boostTop,charterBlocksBoat,departure,fishingBoats,flotilla,gap,garageInside,garageMouth,harbourChannel,harbourStart,heading,
  marinaBike,marinaFoot,marinaMoor,offshore,patrolGrace,patrolInput,patrolSpawns,patrolVolleyDamage,
  patrolVolleyInterval,pointMasks,ramp,roundingLeg,sand,seaCourse,signalSide,speedboatTop,streetCourse,surf,surfaceExposure,TRANSFER,
} from "./gang-boat-places";
import {raidMarker} from "./raid-combat";
import {logDecision} from "./save";
import type {CampaignContext,Place} from "./types";

export const G5={ride:10,surf:11,return:12,escape:13,transfer:14} as const;
const step=(c:CampaignContext)=>c.state.steps.gang??0;
const transfer=(c:CampaignContext)=>c.state.steps.gangEscape??TRANSFER.harbour;
const beachMeet={...sand,name:"Posto 5 · beach",yaw:Math.PI/2};
export const boatMeet=(c:CampaignContext)=>step(c)===G5.transfer?marinaFoot:beachMeet;
type Boat=ReturnType<typeof createBoat>;
type Cast={rat:CastPerson;arrow?:T.Mesh;bruna:CastPerson;girls:CastPerson[];neblina:CastPerson;peixe:CastPerson;minders:CastPerson[]};
const still={throttle:0,steer:0};
const road={x:-1008,z:7052};
const defender={x:-1013,z:7055};
const [pathX,pathZ]=casaWalk[casaWalk.length-2];
export const gangBaileArrival={...casaGate,x:pathX,z:pathZ,yaw:heading(casaGate,{x:pathX,z:pathZ})};
const escapeDialogue=[
  {at:1,id:"5.09.06",neblina:true},
  {at:3,id:"5.09.07"},
  {at:4,id:"5.09.01",neblina:true},
  {at:10,id:"5.09.02",neblina:true},
  {at:15,id:"5.09.08",neblina:true},
];

export function createGangBoat(){
  let owner:CampaignContext|undefined,boat:Boat|undefined,cast:Cast|undefined;
  let media:ReturnType<typeof createSurfMedia>|undefined,party:ReturnType<typeof createFlotilla>|undefined;
  let blockade:ReturnType<typeof createBlockade>|undefined;
  const crashUntil=[0,0],disabled=[false,false];
  const stray=()=>boat&&party?.stray(boat.pose);
  let launches:Boat[]=[],props:Boat[]=[],set:T.Group|undefined;
  let cap:T.Group|undefined,sedan:TrafficPose|undefined;
  let attached=false,attempt=0,spotted=0,submerged=0,signal=0,bolting=false,shot=0,hull=100,leg=0;
  let nextFire=0,escapeTime=0,boarding=false,rideHold=0,lineAt=0;
  let bag:T.Mesh<T.BoxGeometry,T.MeshStandardMaterial>|undefined;
  let beachLineAt=0,escapeLineAt=0,escapeLine=0,capLift=0;
  let seaLeg=0,harbourLeg=0,streetLeg=0,screen=0,coverTime=0,boost=2,jump=0,hitAt=0,garageAt=0;
  let flareUsed=false,jumped=false,garageScene=false,flare:T.Group|undefined;

  function coast(c:CampaignContext,berth=false){
    const water=(x:number,z:number)=>region.isOcean(x,z)&&(!berth||harbourDeck(x,z)===undefined&&!charterBlocksBoat(x,z));
    return {water,sand:isBeach,ground:(x:number,z:number)=>c.ground(x,z)};
  }
  function say(c:CampaignContext,id:string,person?:CastPerson){return c.sayLine?.(id,person)??0;}
  function place(c:CampaignContext,p:CastPerson,x:number,z:number){
    p.root.position.set(x,c.ground(x,z),z);
  }
  function prop(parent:T.Object3D,size:[number,number,number],color:number,at:[number,number,number]){
    const mesh=new T.Mesh(new T.BoxGeometry(...size),new T.MeshStandardMaterial({color,roughness:.87}));
    mesh.position.set(...at);parent.add(mesh);return mesh;
  }
  function clean(keepMedia=false,keepParty=false){
    if(!owner)return;
    blockade?.dispose();blockade=undefined;
    if(!keepMedia){media?.dispose();media=undefined;}
    if(!keepParty){party?.dispose();party=undefined;}
    if(attached)owner.helm?.();
    owner.surfMeters?.();owner.marinePursuit?.(false);attached=false;
    boat?.dispose();boat=undefined;
    for(const launch of launches.splice(0))launch.dispose();
    for(const extra of props.splice(0))extra.dispose();
    if(bag){
      bag.removeFromParent();
      bag.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}});
      bag=undefined;
    }
    if(cast){for(const p of [cast.rat,cast.bruna,...cast.girls,cast.neblina,cast.peixe,...cast.minders])p.dispose();cast=undefined;}
    set?.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Line){o.geometry.dispose();o.material.dispose();}});
    if(sedan&&owner.roadVehicles){
      const i=owner.roadVehicles.indexOf(sedan);
      if(i>=0)owner.roadVehicles.splice(i,1);
    }
    set?.removeFromParent();set=undefined;owner=undefined;cap=undefined;sedan=undefined;flare=undefined;
  }
  const capHead=new T.Vector3(),capHand=new T.Vector3(),handoffPoint=new T.Vector3();
  const diveOrigin={x:0,y:0,z:0,yaw:0,speed:0};
  function attach(c:CampaignContext,driven:boolean,harbour=false){
    attached=true;
    const helm=boat!;
    helm.pose.passenger=!driven;
    const others=harbour?c.boatObstacles?.()??[]:[...launches.map(other=>other.pose),...fishingBoats,...flotilla];
    c.helm?.({pose:helm.pose,drive(input,dt){
      if(driven){
        const burning=!harbour&&input.boost&&input.throttle>0&&boost>0;
        if(burning)boost=Math.max(0,boost-dt);
        helm.pose.boost=harbour?0:boost/4;
        if(!harbour&&!jumped&&gap(helm.pose,ramp)<12&&helm.pose.speed>16){
          jumped=true;jump=1.05;c.notice("Clean jump");
        }
        if(jump>0&&jump<=dt)media?.play("party-plunge",.82);
        jump=Math.max(0,jump-dt);
        const lift=2.6*Math.sin(Math.PI*jump/1.05);
        const impact=helm.update(input,dt,c.swell?.()??0,harbour?19:burning?boostTop:speedboatTop,others,lift);
        if(!harbour&&impact>4&&attempt>=hitAt){
          party?.collision(helm.pose,helm.pose);
          hitAt=attempt+.75;hull-=Math.min(18,impact*.52);
        }
        return;
      }
      const at=approach[leg];
      const drive=boarding||attempt<rideHold?still:steerBoat(helm.pose,at);
      helm.update(drive,dt,c.swell?.()??0,21);
      if(!boarding&&gap(helm.pose,at)<8&&leg<approach.length-1)leg++;
    }});
  }
  function setup(c:CampaignContext,keepMedia=false,keepParty=false){
    clean(keepMedia,keepParty);crashUntil.fill(0);disabled.fill(false);owner=c;set=new T.Group();c.scene.add(set);
    attempt=spotted=submerged=signal=shot=nextFire=escapeTime=leg=rideHold=lineAt=0;

    bolting=boarding=flareUsed=jumped=garageScene=false;
    hull=100;boost=2;beachLineAt=escapeLineAt=escapeLine=capLift=0;
    seaLeg=harbourLeg=streetLeg=screen=coverTime=jump=hitAt=garageAt=0;
    return set;
  }
  function spawn(c:CampaignContext,phase:number){
    // The anchorage is already visible while Léo swims. Keep its batches and
    // actors through the helm change rather than rebuilding them on the first turn.
    const stage=setup(c,true,phase===G5.escape&&step(c)===G5.return);
    media??=createSurfMedia(()=>c.soundEnabled?.()??true);
    if(phase===G5.ride){media.warm("dive");media.warmAudio(false);}
    if(phase===G5.return)media.warm("rise");
    if(phase>=G5.return)media.warmAudio(true);
    const spawnAt=phase===G5.ride?departure:offshore;
    boat=createBoat(c.scene,{...spawnAt,yaw:phase===G5.ride?heading(departure,approach[0]):heading(offshore,seaCourse[0])},coast(c));
    function person(id:string,seed:number,face=false){
      const p=new CastPerson(id,"campaign",c.scene,seed);
      p.forced=true;p.noDrop=true;p.face=face;
      return p;
    }
    cast={rat:person("faisca",661,true),bruna:person("passista-gold",662,true),
      girls:[person("bia",663,true),person("joana",664)],neblina:person("davi-19",665,true),peixe:person("gilvan-60",666,true),
      minders:[person("city-office",667),person("rafa",668)]};
    cast.bruna.skin="bikini-arpoador";
    cast.girls[0].skin="bikini-copacabana";cast.girls[1].skin="bikini-leme";
    for(const p of [cast.bruna,...cast.girls])p.gesture="idle";
    bag=prop(stage,[.19,.24,.045],0x78989a,[0,0,0]);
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
    cap=new T.Group();stage.add(cap);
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
    prop(stage,[1.2,.025,2],0xd99e56,[sand.x,c.ground(sand.x,sand.z)+.015,sand.z]);
    prop(stage,[.08,.27,.08],0x284c36,[sand.x-.65,c.ground(sand.x-.65,sand.z)+.14,sand.z+.6]);
    if(phase>=G5.return)party??=createFlotilla(c.scene,media);
    if(phase===G5.escape){
      blockade=createBlockade(c,coast(c),media);
      for(const at of patrolSpawns)launches.push(createBoat(c.scene,{...at,yaw:heading(at,offshore)},coast(c),"launch"));
      for(const at of fishingBoats)props.push(createBoat(c.scene,at,coast(c),"fishing"));
      const orange=0xff7938;
      for(const index of seaCourse.keys()){
        const mark=seaCourse[index],yaw=heading(index?seaCourse[index-1]:offshore,mark);
        for(const side of [-1,1]){
          const at=boatPoint({...mark,yaw},side*(index===1?8:10),0);
          const buoy=prop(stage,[.85,.43,.85],index===seaCourse.length-1?0x63c597:orange,[at.x,.13,at.z]);
          prop(buoy,[.13,.78,.13],0xf4dfb6,[0,.56,0]);
        }
      }
      const yaw=heading(seaCourse[1],ramp);
      const float=new T.Group();
      float.position.set(ramp.x,-.11,ramp.z);float.rotation.y=Math.PI-yaw;stage.add(float);
      prop(float,[8,.28,7.8],0x304042,[0,0,0]);
      const deck=prop(float,[7.8,.24,7.6],0x63574b,[0,.55,0]);
      deck.rotation.x=-.12;
      for(const x of [-3.55,3.55])prop(deck,[.30,.06,7.5],0xffad43,[x,.15,0]);
    }
  }
  function smoke(c:CampaignContext){
    if(flareUsed||!boat||step(c)!==G5.escape)return;
    flareUsed=true;screen=7;
    flare=new T.Group();flare.position.set(boat.pose.x,.6,boat.pose.z);set!.add(flare);
    for(let i=0;i<12;i++){
      const dust=new T.Mesh(new T.SphereGeometry(1,8,6),new T.MeshBasicMaterial({color:0xc7d8d5,transparent:true,depthWrite:false,opacity:.36}));
      dust.position.set(Math.sin(i*2.4)*i*.55,i*.25,Math.cos(i*2.4)*i*.55);dust.scale.setScalar(.55+i*.15);
      flare.add(dust);
    }
    c.notice("Smoke out · searchlight lost");
    escapeLineAt=escapeTime+say(c,"5.09.05",cast?.neblina)+.15;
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
    if(!fresh){media?.show("dive");say(c,"5.07.03",cast?.neblina);}
  }
  function escape(c:CampaignContext,first=false){
    spawn(c,G5.escape);
    c.recoverAtClinic?.();c.clearHeat?.();
    c.travel(offshore,heading(offshore,seaCourse[0]),c.state.bikePlace);
    attach(c,true);c.marinePursuit?.(true);c.wanted?.(3);change(c,G5.escape);
    if(first)media?.show("rise");
    escapeLineAt=first?say(c,"5.09.04",cast?.peixe)+.15:0;
  }
  function dressBoat(c:CampaignContext,phase:number,dt:number){
    if(!boat||!cast)return;
    const p=boat.pose,along={x:Math.sin(p.yaw),z:-Math.cos(p.yaw)};
    if(phase===G5.escape){
      cast.neblina.pose="seat";cast.neblina.chair=boatChairs.guest;
      aboard(cast.neblina.root,p,"guest");
    }else aboard(cast.neblina.root,p,"bow");
    if(phase===G5.ride){
      aboard(cast.peixe.root,p,"helm");
      cast.peixe.pose="seat";cast.peixe.chair=boatChairs.helm;
    }else if(phase!==G5.escape){
      cast.peixe.pose="idle";cast.peixe.chair=undefined;
      aboard(cast.peixe.root,p,"afterdeck");
    }
    if(bag&&phase!==G5.ride)bag.visible=false;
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
      const {root,actor}=cast.neblina;
      const head=actor?.bone("head"),hand=actor?.bone("rightHand");
      // The rig is still at the preceding frame's hull transform. Transfer its local
      // head and hand to the current hull before advancing the signal animation.
      if(head&&actor){
        actor.root.worldToLocal(head.getWorldPosition(capHead));
        capHead.y+=.192;capHead.z+=.034;
      }else capHead.set(0,1.698,.034);
      if(hand&&actor)actor.root.worldToLocal(hand.getWorldPosition(capHand));
      else capHand.set(.38,1.46,0);
      cap.scale.set(1.1,1.12,1.13);
      cap.position.copy(capHead).lerp(capHand,capLift);
      cap.position.y+=Math.sin(Math.PI*capLift)*.19;
      cap.position.applyQuaternion(root.quaternion).add(root.position);
      cap.quaternion.copy(root.quaternion);cap.rotateX(.7*capLift);cap.rotateZ(.45*capLift);
      cap.visible=phase<G5.return;
    }
    if(phase!==G5.escape)return;
    const peixe=cast.peixe,root=peixe.root;
    if(escapeTime>=4.5){root.visible=false;return;}
    peixe.keepOutfitInWater=true;
    const dive=escapeTime-.65,pushOff=.14;
    // Step up onto the port gunwale. The first frames of the dive are still upright,
    // so keep his feet on the moving boat until the reach actually starts.
    if(dive<pushOff){
      aboard(root,p,"afterdeck");
      root.rotateY(Math.PI/2);
      root.translateZ(.54*T.MathUtils.smoothstep(escapeTime,0,.61));
      root.translateY(.124*T.MathUtils.smoothstep(escapeTime,.39,.61));
      if(dive<0){peixe.pose="walk";return;}
      const {x,y,z}=root.position;
      Object.assign(diveOrigin,{x,y,z,yaw:Math.atan2(along.z,-along.x),speed:p.speed});
      peixe.pose="waterDive";peixe.waterTime=dive;peixe.waterSurface=p.y;
      return;
    }
    const {x,y,z,yaw,speed}=diveOrigin,pace=1.34,duration=swimDuration.waterDive;
    const flight=Math.min(1,(dive-pushOff)/(duration-pushOff)),stroke=Math.max(0,dive-duration);
    const out=1.98*flight+stroke*pace,drift=speed*(duration-pushOff)*flight*(1-.5*flight);
    const dx=Math.sin(yaw),dz=Math.cos(yaw);
    if(dive-dt<duration&&dive>=duration)media?.play("party-plunge",.76,-.35);
    const sx=x+dx*out-dz*drift,sz=z+dz*out+dx*drift,water=c.swell?.(sx,sz)??0;
    peixe.swimAt(dive<duration?"waterDive":"swim",sx,sz,yaw,water,
      dive<duration?dive:stroke*swimRate(pace),.07+.82*T.MathUtils.smoothstep(escapeTime,3.85,4.5));
    if(dive<duration){
      // Match the clip to the real rail height, then follow a short arc down to the surface.
      root.position.y=T.MathUtils.lerp(y,water-.79,flight*flight);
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
  function setTransfer(c:CampaignContext,beat:number){
    c.state.steps.gangEscape=beat;
    change(c,G5.transfer);
  }
  function harbour(c:CampaignContext){
    setup(c);c.clearHeat?.();
    const yaw=heading(harbourStart,harbourChannel[0]);
    boat=createBoat(c.scene,{...harbourStart,yaw},coast(c,true));
    c.travel(harbourStart,yaw,c.state.bikePlace);
    attach(c,true,true);
    setTransfer(c,TRANSFER.harbour);
  }
  function quay(c:CampaignContext,arrived=false){
    setup(c);c.clearHeat?.();
    const yaw=heading(marinaMoor,{x:marinaMoor.x-2,z:marinaMoor.z-4});
    boat=createBoat(c.scene,{...marinaMoor,yaw},coast(c,true));
    boat.update(still,0,c.swell?.()??0);
    const cleat=boatPoint(boat.pose,-1.1,-2.2);
    const line=new T.Line(new T.BufferGeometry().setFromPoints([
      new T.Vector3(cleat.x,.75,cleat.z),new T.Vector3(marinaFoot.x,1.52,marinaFoot.z),
    ]),new T.LineBasicMaterial({color:0x8b8069}));
    set!.add(line);
    c.travel(marinaFoot,marinaFoot.yaw,marinaBike);
    setTransfer(c,TRANSFER.quay);
    if(arrived)say(c,"5.09.09");
  }
  function finish(c:CampaignContext){
    c.clearHeat?.();clean();
    c.state.minutes=Math.max(c.state.minutes,CLOCK.golden-10);
    (c.state.notes??={})["Neblina"]="Sorriso is dead. Lost the police at the marina. Back up the Tabajaras for the paredão.";
    logDecision(c.state,"gang:escape","Lost the launches at the Forte and the cars at the marina garage");
    delete c.state.steps.gangEscape;
    c.travel(gangBaileArrival,gangBaileArrival.yaw,quadraKerb);
    change(c,G6.golden);
  }
  function garage(c:CampaignContext){
    setup(c);
    c.clearHeat?.();
    c.travel(garageInside,garageInside.yaw,{...garageInside,z:garageInside.z-1.4});
    setTransfer(c,TRANSFER.garage);
    const height=marinaGarage.y;
    c.shot({...garageMouth,y:height+1.3},{x:marinaGarage.x,y:height+1.25,z:marinaGarage.z},1.25,undefined,true);
    garageAt=1.25;
  }
  function street(c:CampaignContext){
    quay(c);
    setTransfer(c,TRANSFER.street);
  }
  function updateTransfer(c:CampaignContext,dt:number){
    const beat=transfer(c);
    attempt+=dt;
    if(beat===TRANSFER.harbour){
      const at=harbourChannel[harbourLeg];
      if(at&&boat&&gap(boat.pose,at)<at.radius)harbourLeg++;
    }else if(beat===TRANSFER.quay&&c.ridingBike?.()){
      setTransfer(c,TRANSFER.street);c.wanted?.(2);
    }else if(beat===TRANSFER.street){
      c.wanted?.(2);
      const at=streetCourse[streetLeg];
      if(at&&gap(c.player,at)<at.radius)streetLeg++;
      const local=garageLocal(c.player.x,c.player.z);
      if(c.ridingBike?.()&&Math.abs(local.x)<marinaGarage.doorWidth/2&&local.z>-2.8&&local.z<marinaGarage.d/2-1)garage(c);
    }else if(beat===TRANSFER.garage&&!garageScene&&attempt>=garageAt){
      garageScene=true;c.endShot?.();
      if(c.story)c.story("5.10","5.10",()=>{if(garageScene&&owner===c)finish(c);});
      else finish(c);
    }
  }
  function resumeTransfer(c:CampaignContext){
    const beat=transfer(c);
    if(beat===TRANSFER.garage)garage(c);
    else if(beat===TRANSFER.street)street(c);
    else if(beat===TRANSFER.quay)quay(c);
    else harbour(c);
  }
  function resumeReturn(c:CampaignContext){
    spawn(c,G5.return);
    c.travel(surf,surf.arrivalHeading,c.state.bikePlace);
    c.armory?.draw?.("sidearm");
    c.wanted?.(2);c.save();
  }
  function down(c:CampaignContext){
    const phase=step(c);
    if(phase<G5.surf||phase>G5.transfer)return false;
    c.recoverAtClinic?.();c.clearHeat?.();c.clearWounds?.();
    if(phase===G5.transfer){c.notice("Marina getaway · try again");resumeTransfer(c);}
    else if(phase===G5.escape){c.notice("Boat escape · try again");escape(c);}
    else if(phase===G5.return){c.notice("Back to the swim to Peixe");resumeReturn(c);}
    else {c.notice("Back to the breakers");reachSurf(c,true);}
    return true;
  }
  return {
    start:go,
    suspend(c:CampaignContext){
      if(!owner)return;
      const atHelm=attached,phase=step(c);
      clean();
      if(!gangActive(c.state))return;
      if(phase===G5.return||phase===G5.escape||phase===G5.transfer&&transfer(c)===TRANSFER.street)c.clearHeat?.();
      // Releasing the helm alone would leave Léo at the old embarkation point, in open water.
      if(atHelm){const shore=boatMeet(c);c.travel(shore,shore.yaw,c.state.bikePlace);}
    },
    down,
    restart(c:CampaignContext){
      if(step(c)===G5.ride){go(c);return true;}
      return down(c);
    },
    objective(c:CampaignContext){
      const phase=step(c);
      function at(place:Place,label:string,radius=0,use=()=>{}){
        return {at:place,label,radius,use(){if(owner===c&&step(c)===phase&&gap(c.player,place)<=radius)use();}};
      }
      switch(phase){
        case G5.ride:return at(offshore,boarding?"Over the side":"Ride with Peixe",boarding&&attempt>=lineAt?12:0,()=>reachSurf(c,false));
        case G5.surf:{
          if(!cast||!signal&&!bolting)return at(surf,gap(c.player,surf)<18?"Wait below the surface · C to dive · Space to rise":"Swim to the breakers · C to dive · Space to rise");
          const {x,z}=cast.rat.root.position;
          return {...at({...sand,x,z},bolting?"Sorriso is running · follow the red arrow":"Bruna’s signal · surface and shoot Sorriso"),worldMarker:false};
        }
        case G5.return:return at(boat?{...offshore,x:boat.pose.x,z:boat.pose.z}:offshore,"Swim back and take the helm",6,()=>escape(c,true));
        case G5.escape:{
          const target=seaCourse[Math.min(seaLeg,seaCourse.length-1)];
          return at(target,seaLeg===seaCourse.length?"Stay behind the Forte · losing three stars":target.name);
        }
        case G5.transfer:{
          switch(transfer(c)){
            case TRANSFER.harbour:{
              const mark=harbourChannel[harbourLeg];
              if(mark)return at(mark,mark.name);
              const fast=!!boat&&Math.abs(boat.pose.speed)>7;
              return at(marinaMoor,fast?"Ease off · tie up at the quay":"Tie up at the quay",fast?0:11,()=>{
                if(boat&&Math.abs(boat.pose.speed)<=7)quay(c,true);
              });
            }
            case TRANSFER.quay:return at(marinaBike,"E · Get on Peixe’s motorcycle");
            case TRANSFER.street:{
              if(!c.ridingBike?.()){
                const parked=c.state.bikePlace??marinaBike;
                return at({...parked,name:marinaBike.name},"E · Get back on the motorcycle");
              }
              const local=garageLocal(c.player.x,c.player.z);
              const mark=streetCourse[streetLeg]??(gap(c.player,garageMouth)>15&&local.z< -4?garageMouth:garageInside);
              return at(mark,mark.name);
            }
          }
        }
      }
    },
    actions(c:CampaignContext){
      if(step(c)!==G5.escape||flareUsed)return [];
      return [{at:{...c.player,name:"Smoke flare"},label:"Pop smoke · hide from the searchlight",radius:2,worldMarker:false,use:()=>smoke(c)}];
    },
    update(c:CampaignContext,dt:number){
      const phase=step(c);
      if(phase<G5.ride||phase>G5.transfer){clean();return;}
      if(!owner){
        if(phase===G5.ride)go(c);
        if(phase===G5.surf)reachSurf(c,true);
        if(phase===G5.return)resumeReturn(c);
        if(phase===G5.escape)escape(c);
        if(phase===G5.transfer)resumeTransfer(c);
      }
      if(phase===G5.transfer){updateTransfer(c,dt);return;}
      if(!cast||!boat)return;
      attempt+=dt;
      dressBoat(c,phase,dt);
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
        if(signal||bolting){
          // Keep the outlined tip above his head at a readable size from the breakers to the road.
          const arrow=cast.arrow??=raidMarker(cast.rat.root,"enemy",0);
          const scale=T.MathUtils.clamp(gap(c.player,at)/13,.55,7);
          arrow.visible=true;
          arrow.scale.setScalar(scale);
          arrow.position.y=2+.31*scale;
        }
        return;
      }
      if(phase===G5.return){
        party??=createFlotilla(c.scene,media!);
        party.update(boat.pose,dt,c.swell?.()??0,false,false);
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
        escapeTime+=dt;
        screen=Math.max(0,screen-dt);
        if(flare){
          flare.visible=screen>0;
          flare.scale.setScalar(1+(7-screen)*.19);
        }
        const p=boat.pose,water=(x:number,z:number)=>region.isOcean(x,z);
        const rounding=seaLeg>=roundingLeg,masked=rounding&&pointMasks(signalSide,p,water);
        party?.update(p,dt,c.swell?.()??0,escapeTime<escapeLineAt);
        if(blockade)hull-=blockade.update(p,seaLeg,dt);
        if(party?.cleanPass(p)){
          if(boost<3.2)c.notice("Tight pass · boost refilled");
          boost=4;
        }
        c.marinePursuit?.(true,screen>0||masked,stray);
        if(!masked)c.wanted?.(3);
        const target=seaCourse[seaLeg];
        if(target&&gap(p,target)<target.radius){
          if(seaLeg<3){boost=4;c.notice("Boost full · hold Shift");}
          seaLeg++;
        }
        coverTime=seaLeg>=seaCourse.length&&masked?coverTime+dt:0;
        if(coverTime>=2.3){
          c.notice("Stars lost · Marina da Glória");
          harbour(c);say(c,"5.09.03");return;
        }
        const dialogue=escapeDialogue[escapeLine];
        if(dialogue&&escapeTime>=Math.max(escapeLineAt,dialogue.at)){
          escapeLineAt=escapeTime+say(c,dialogue.id,dialogue.neblina?cast.neblina:undefined)+.15;
          escapeLine++;
        }
        for(const [i,patrol] of launches.entries()){
          if(disabled[i]){
            // A launch with a crushed bow stays alongside the damaged vessel.
            const kick=Math.max(0,crashUntil[i]-escapeTime);
            patrol.update(still,dt,c.swell?.()??0);
            patrol.group.rotation.z+=.17+Math.sin(kick*8)*.12*kick;
            continue;
          }
          const drive=patrolInput(patrol.pose,p,i,rounding,water);
          const recovering=crashUntil[i]-escapeTime;
          const input=recovering>0?{throttle:recovering>1?0:-1,steer:0}:drive.input;
          const collision=patrol.update(input,dt,c.swell?.()??0,drive.speed,[p,launches[1-i].pose,...fishingBoats,...flotilla]);
          if(recovering>0){
            patrol.group.rotation.z+=Math.sin(recovering*8)*.12*recovering;
            continue;
          }
          if(collision>7){
            if(party?.collision(patrol.pose,p)){
              disabled[i]=true;blockade?.explode(patrol.pose);
              if(gap(patrol.pose,p)<90){c.notice("Patrol crashed · boost refilled");boost=4;}
            }
            crashUntil[i]=escapeTime+2.9;
            continue;
          }
          const distance=gap(patrol.pose,p),damage=patrolVolleyDamage(distance);
          if(!masked&&!screen&&escapeTime>patrolGrace&&damage&&escapeTime>nextFire){
            nextFire=escapeTime+patrolVolleyInterval;
            fireFrom(c,patrol.pose,0);hull-=damage;
          }
        }
        if(hull<=0){c.notice("Hull lost · back at the boat");escape(c);c.checkpointLoaded?.("Speedboat retry");}
      }
    },
    hit(c:CampaignContext,person:CastPerson,killed:boolean){
      if(step(c)!==G5.surf||person!==cast?.rat||!killed||(!signal&&!bolting))return;
      cast.arrow?.removeFromParent();
      attempt=0;nextFire=.6;
      for(const minder of cast.minders)minder.root.visible=true;
      say(c,"5.08.05",cast.girls[0]);
      c.wanted?.(2);
      logDecision(c.state,"gang:boat",bolting?"Sorriso fell before the road":"Sorriso fell on the sand");
      media?.warm("rise");media?.warmAudio(true);
      change(c,G5.return);
    },
    inspect:()=>({garageBeat:owner&&step(owner)===G5.transfer?transfer(owner):undefined,streetLeg,boat:boat&&{...boat.pose,boarding:boarding&&attempt>=lineAt,spotted,submerged,signal,bolting,hull,escapeTime,seaLeg,harbourLeg,boost,screen,coverTime,jumped,launches:launches.length,
      blockade:blockade?.stats(),flotilla:party?.stats(),rat:cast&&{x:cast.rat.root.position.x,y:cast.rat.root.position.y,z:cast.rat.root.position.z,health:cast.rat.health}}}),
    dispose:()=>clean(),
  };
}
