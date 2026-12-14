import {Object3D,Vector3} from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {carryRaidBody,hasRaidBody,startRaidBody} from "../client/raid-body";
import {cityOutput} from "../client/audio-context";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {convoyCrew,holdCarbine} from "./gang-convoy-kit";
import {markRaidVehicle,raidEntryClear,raidFighter,raidPacing,revealRaidCast} from "./raid-combat";
import {raidEffects} from "./raid-fx";
import {region} from "../world/regional";
import {compoundGate} from "./coruja-set";
import {exhibit} from "./evidence-art";
import {clinicExit,clinicWake} from "./gang-clinic";
import {raidPickup} from "./raid-art";
import {raidHelicopter} from "./raid-helicopter";
import {raidRun} from "./raid-run";
import {rivalFoot} from "./rival-climb";
import {logDecision} from "./save";
import type {CampaignContext,CampaignState,MissionAction} from "./types";

export const G8={kerb:21,convoy:22,gate:23} as const;
export const gangMission=(s:CampaignState)=>!s.ending&&s.track==="gang"&&!!s.flags.gangConvoy;
export const convoyKerb={x:626,z:5409.1,name:"Hospital do Leme · the crew",yaw:-1.17};
export function kerbMark(x:number,z:number){
  const {yaw}=convoyKerb;
  return {x:convoyKerb.x+Math.cos(yaw)*x+Math.sin(yaw)*z,z:convoyKerb.z-Math.sin(yaw)*x+Math.cos(yaw)*z};
}
function restOnRoad(ground:CampaignContext["ground"],root:Object3D,x:number,z:number,yaw:number,axle:number,track:number){
  const s=Math.sin(yaw),c=Math.cos(yaw);
  const height=(side:number,end:number)=>ground(x+side*c+end*s,z-side*s+end*c);
  const fl=height(-track,axle),fr=height(track,axle),rl=height(-track,-axle),rr=height(track,-axle);
  root.position.set(x,(fl+fr+rl+rr)/4,z);
  root.rotation.set(-Math.atan2(fl+fr-rl-rr,4*axle),yaw,Math.atan2(fr+rr-fl-rl,4*track),"YXZ");
}
export function parkConvoy(ground:CampaignContext["ground"],fleet:ReturnType<typeof convoyFleet>){
  fleet.roots.forEach((root,i)=>{
    const p=kerbMark(i<3?-3.15:-2.4-(i%2)*1.6,i<3?7-i*6.5:-11-Math.floor((i-3)/2)*2.7);
    restOnRoad(ground,root,p.x,p.z,convoyKerb.yaw,i<3?1.6:.65,i<3?.86:.12);
  });
  fleet.mount.visible=true;
}
const oldKerb={x:650,z:5414};
const bikePaint=[0x423b35,0x79532c,0x412b35,0x254445,0x352e26,0x47483a];

export function convoyFleet(scene:Object3D){
  const lead=raidPickup("lead"),pickup=raidPickup("gun"),art=exhibit();
  const van=art.vehicle("van",0x592f48),bikes=bikePaint.map(color=>art.vehicle("bike",color));
  scene.add(lead.root,pickup.root,art.root);
  const roots=[lead.root,pickup.root,van,...bikes];
  roots.forEach((root,i)=>{root.name=i===0?"Neblina's lead pickup":i===1?"Biel's Patroa pickup":i===2?"Marimbondos van":"Marimbondos bike";});
  const mount=createWeaponArt("minigun");
  mount.position.set(0,2.03,-1.2);mount.rotation.y=Math.PI;mount.visible=false;pickup.root.add(mount);
  return {roots,mount,dispose(){lead.root.removeFromParent();pickup.root.removeFromParent();lead.dispose();pickup.dispose();art.dispose();}};
}

export function convoyRoute(){
  const road=region.route(kerbMark(-3.15,-17),compoundGate);
  if(!road.length)return;
  // The route appends the bell position across the wall approach. Keep the fleet on the road.
  const points=road.slice(0,-1);
  const legs:{x:number;z:number;dx:number;dz:number;start:number;length:number}[]=[];
  let total=0,foot=0,nearestFoot=Infinity;
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z,length=Math.hypot(dx,dz);
    if(length<.01)continue;
    legs.push({x,z,dx:dx/length,dz:dz/length,start:total,length});
    const off=Math.hypot(x-rivalFoot.x,z-rivalFoot.z);
    if(off<nearestFoot){nearestFoot=off;foot=total;}
    total+=length;
  }
  if(!legs.length)return;
  // The last approach leads up Babilônia. Keep both restart points before the gate.
  const halfway=(foot+total)/2;
  return {length:total,gate:total,foot,halfway,at(distance:number){
    const d=Math.max(0,Math.min(total,distance)),leg=legs.find(l=>l.start+l.length>=d)??legs[legs.length-1];
    return {x:leg.x+leg.dx*(d-leg.start),z:leg.z+leg.dz*(d-leg.start),yaw:Math.atan2(leg.dx,leg.dz)};
  }};
}

export function convoyArrival(path=convoyRoute()){
  if(!path)return {...compoundGate,z:compoundGate.z+7,yaw:0};
  const roadside=path.at(path.gate-10),lead=path.at(path.gate);
  const x=roadside.x+Math.cos(roadside.yaw)*1.8,z=roadside.z-Math.sin(roadside.yaw)*1.8;
  return {...compoundGate,x,z,yaw:Math.atan2(lead.x-x,z-lead.z)};
}

type Play=(c:CampaignContext,from:string,through:string,done:()=>void,flags?:Record<string,string>)=>void;
export function createGangConvoy(play:Play){
  let fleet:ReturnType<typeof convoyFleet>|undefined,gun:ReturnType<typeof raidHelicopter>|undefined;
  let run:ReturnType<typeof raidRun>|undefined,path:ReturnType<typeof convoyRoute>;
  let wake:ReturnType<typeof clinicWake>|undefined,wakeLeft=0;
  let distance=0,ready=false,radioLeft=0,radioWait=0,staticDue=false,down=false,grace=0,lossView=false;
  let parked:ReturnType<typeof convoyCrew>|undefined,smoke:ReturnType<typeof raidEffects>|undefined;
  let trafficOwner:CampaignContext|undefined;
  const holdTraffic=(c:CampaignContext)=>{
    if(!trafficOwner){trafficOwner=c;c.hideTraffic?.(true);}
  };
  let flank:ReturnType<typeof exhibit>|undefined,flankCast:{rider:CastPerson;bike:Object3D;velocity:{x:number;z:number}}[]=[];
  let flankTime=0,flankNext=0;
  const queued:string[]=[],heard=new Set<string>();
  const focus=new Vector3();
  const step=(c:CampaignContext)=>c.state.steps.gang??0;
  const queue=(...ids:string[])=>{
    for(const id of ids)if(!heard.has(id)){heard.add(id);queued.push("5.31."+id);}
  };
  function radio(c:CampaignContext,dt:number){
    radioLeft-=dt;
    if(radioLeft>0)return;
    if(staticDue){
      staticDue=false;
      if(c.soundEnabled?.()){
        const output=cityOutput(),audio=output.context;
        const buffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*.18),audio.sampleRate);
        const data=buffer.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.13*(1-i/data.length);
        const burst=audio.createBufferSource();
        burst.buffer=buffer;burst.connect(output);burst.start();
      }
      radioLeft=.42;return;
    }
    if(!queued.length)return;
    // Direct starts can reach the pickup before the story bank loads. Hold
    // the caption with its recording, with a fallback for a missing file.
    if(c.voiceReady?.(queued[0])===false&&(radioWait+=dt)<3)return;
    radioWait=0;
    const id=queued.shift()!;
    radioLeft=(c.sayLine?.(id,undefined,"MARIMBONDOS")??0)+.32;
    if(id!=="5.31.12"){
      c.state.steps.gangRadio=(c.state.steps.gangRadio??0)|(1<<Number(id.slice(-2)));
      c.save();
    }
    staticDue=id==="5.31.09";
  }
  function place(c:CampaignContext,root:Object3D,m:number,lateral=0){
    const {x,z,yaw}=path!.at(m),px=x+lateral*Math.cos(yaw),pz=z-lateral*Math.sin(yaw);
    restOnRoad(c.ground,root,px,pz,yaw,lateral===0?1.6:.65,lateral===0?.86:.12);
  }
  function position(c:CampaignContext){
    fleet!.roots.forEach((root,i)=>{
      if(i<3)place(c,root,distance-i*7);
      else place(c,root,distance-7-(i-3)*2,((i-3)%2?1:-1)*(1.65+.25*Math.sin(distance*.12+i)));
    });
  }
  function clearFlank(keepBodies:boolean){
    for(const {rider} of flankCast)if(!keepBodies||!hasRaidBody(rider))rider.dispose();
    flank?.dispose();flank=undefined;flankCast.length=0;
  }
  function flankers(c:CampaignContext,dt:number){
    const since=distance-(path!.halfway-85);
    if(since<0||since>130){
      if(flank)clearFlank(true);
      return;
    }
    if(!flank){
      flank=exhibit();c.scene.add(flank.root);
      flankTime=0;flankNext=0;
      for(const side of [-1,1]){
        const bike=flank.vehicle("bike",0x66552a);
        const rider=new CastPerson("coruja-rider","coruja",flank.root,side+14);
        raidFighter(rider,"enemy",2);rider.preload=true;bike.visible=false;
        rider.pose="seat";rider.gesture="rifleAim";holdCarbine(rider);
        rider.root.visible=false;
        const velocity={x:0,z:0};
        run!.armBody(rider);carryRaidBody(rider,velocity);
        flankCast.push({rider,bike,velocity});
      }
    }
    flankTime+=dt;

    for(let i=0;i<flankCast.length;i++){
      const {rider,bike,velocity}=flankCast[i];
      if(rider.health<=0){startRaidBody(rider);bike.rotation.z=i?.45:-.45;continue;}
      const arrival=Number(bike.userData.arrival??0);
      const oldX=bike.position.x,oldZ=bike.position.z;
      place(c,bike,distance-43+Math.min(arrival?Math.max(0,flankTime-arrival)*3:0,31)-i*5,(i?1:-1)*2.35);
      if(bike.visible&&dt>0){velocity.x=(bike.position.x-oldX)/dt;velocity.z=(bike.position.z-oldZ)/dt;}
      if(!bike.visible){
        if(flankTime<flankNext||!rider.actor||!raidEntryClear(c,gun!.eye,bike.position))continue;
        bike.add(rider.root);rider.root.position.set(0,.53,0);
        bike.visible=true;revealRaidCast(rider,gun!.eye,bike.position);
        bike.userData.arrival=flankTime;flankNext=flankTime+raidPacing.arrivalGap;
      }
      const engaged=arrival>0&&flankTime-arrival>=1.8;
      rider.gesture=flankTime<(bike.userData.recoilUntil??0)?"rifleFire":"rifleAim";
      rider.raidMarker!.visible=engaged;
      if(engaged && rider.flinch<=0 && Math.floor(flankTime/3.5+i*.5)!==Math.floor((flankTime-dt)/3.5+i*.5)){
        bike.userData.recoilUntil=flankTime+.28;
        c.incoming?.(rider.root.getWorldPosition(new Vector3()).add(new Vector3(0,.8,0)),gun!.eye);
        c.hurt?.(2);gun!.hit();
      }
    }
  }
  function stop(c?:CampaignContext,keepBodies=false){
    clearFlank(keepBodies);
    run?.dispose(keepBodies);gun?.dispose();fleet?.dispose();wake?.dispose();parked?.dispose();smoke?.dispose();
    staticDue=false;
    if(gun||wake)(c??trafficOwner)?.endShot?.();
    trafficOwner?.hideTraffic?.(false);trafficOwner=undefined;
    parked=undefined;smoke=undefined;lossView=false;
    run=undefined;gun=undefined;fleet=undefined;wake=undefined;queued.length=0;heard.clear();radioLeft=radioWait=0;
  }
  function park(c:CampaignContext,atGate=false){
    if(parked)return;
    fleet??=convoyFleet(c.scene);
    holdTraffic(c);
    if(atGate){
      distance=path!.gate;position(c);fleet.mount.visible=true;
      const at=path!.at(distance);
      smoke=raidEffects(c.scene);
      const lead=fleet.roots[0].position;
      smoke.burn({x:lead.x,y:lead.y+1,z:lead.z},20,.45);
      parked=convoyCrew(c.scene,(root,x,z)=>{
        const px=at.x+Math.cos(at.yaw)*(x+2.8)+Math.sin(at.yaw)*(z-5);
        const pz=at.z-Math.sin(at.yaw)*(x+2.8)+Math.cos(at.yaw)*(z-5);
        root.position.set(px,c.ground(px,pz),pz);root.rotation.y=at.yaw;
      });
    }else{
      parkConvoy(c.ground,fleet);
      parked=convoyCrew(c.scene,(root,x,z)=>{
        const p=kerbMark(x,z);
        root.position.set(p.x,c.ground(p.x,p.z),p.z);root.rotation.y=convoyKerb.yaw;
      });
    }
  }
  function begin(c:CampaignContext){
    path??=convoyRoute();
    if(!path)return false;
    stop(c);
    const s=c.state;
    distance=Math.max(24,Math.min(path.halfway,s.steps.raidRunFrom??0));
    grace=distance>24?3.25:0;
    for(let i=1;i<=13;i++)if((s.steps.gangRadio??0)&(1<<i))heard.add(String(i).padStart(2,"0"));
    const at=path.at(distance-7);
    c.travel({...at,name:"Bonde · Biel's pickup"},at.yaw);c.clearHeat?.();c.recoverAtClinic?.();c.clearWounds?.();
    c.armory?.equip?.(0);holdTraffic(c);
    fleet=convoyFleet(c.scene);position(c);
    // The formation keeps its spacing. Size each cone once for the seat camera,
    // including the bikes alongside. The player's pickup only needs its radar dot.
    fleet.roots[1].localToWorld(focus.set(0,2.42,-1.65));
    fleet.roots.forEach((vehicle,i)=>{
      const range=Math.hypot(vehicle.position.x-focus.x,vehicle.position.z-focus.z);
      markRaidVehicle(vehicle,i<3?3.1:2,i===1?0:range*.055);
    });
    gun=raidHelicopter(c,fleet.roots[1]);
    run=raidRun(c,path,()=>fleet?.roots??[],()=>gun?.hit(),{
      residents:false,foot:path.foot,halfway:path.halfway,ally:s.flags.gangAlly,roof:(x,z)=>region.flightFloor(x,z),
      radioBusy:()=>radioLeft>0||queued.length>0,
      bark:event=>queue(event==="launch"?"03":event==="hit"?"04":"05"),
    });
    gun.impact=run.impact;
    queue("01");
    return true;
  }
  function dismount(c:CampaignContext){
    const arrival=convoyArrival(path);
    c.travel(arrival,arrival.yaw);
    c.state.lastPlace=arrival;
    c.armory?.grant("carbine",3);c.armory?.draw?.("carbine");
  }
  function start(c:CampaignContext){
    if(step(c)!==G8.kerb)return;
    path??=convoyRoute();
    if(!path){c.notice("The road to Alto da Coruja is unavailable.");return;}
    const s=c.state;
    s.flags.gangConvoy=true;s.steps.gang=G8.convoy;
    s.steps.raidRunFrom=0;s.steps.raidTank=100;s.steps.gangRadio=0;
    logDecision(s,"gang:convoy","Biel took the wheel. Léo took the Patroa.");
    begin(c);c.save();
  }
  function restart(c:CampaignContext){
    if(step(c)!==G8.convoy||!gangMission(c.state))return false;
    down=false;
    path??=convoyRoute();
    if(!path)return false;
    const steps=c.state.steps;
    steps.raidRunFrom=Math.max(path.foot-30,steps.raidRunFrom??0);
    steps.raidTank=100;
    begin(c);queued.unshift("5.31.12");c.save();c.checkpointLoaded?.("Gang convoy retry");return true;
  }
  return {
    objective(c:CampaignContext):MissionAction|undefined{
      switch(step(c)){
        case 20:return {at:convoyKerb,label:"Walk out to Neblina's crew",radius:4,use(){}};
        case G8.kerb:return {at:convoyKerb,label:"Start the raid",radius:6,use(c){
          if(ready&&c.player.mode==="foot"&&Math.hypot(c.player.x-convoyKerb.x,c.player.z-convoyKerb.z)<6)start(c);
        }};
        case G8.convoy:return {at:compoundGate,label:"Cover Neblina's lead pickup · mouse aim, hold to fire",radius:0,worldMarker:false,use(){}};
        case G8.gate:return {at:compoundGate,label:"Alto da Coruja · the convoy reached the gate",radius:0,use(){}};
      }
    },
    update(c:CampaignContext,dt:number){
      const s=c.state;
      if(s.track!=="gang"||s.ending){stop(c);return;}
      if(wake&&(wakeLeft-=dt)<=0){
        wake.dispose();wake=undefined;c.endShot?.();
        s.flags.gangHospitalWake=true;c.save();
      }
      if(step(c)===20){
        if(s.flags.gangBatismo&&!s.flags.gangHospitalWake&&!wake&&!c.scenePending){
          wake=clinicWake(c);wakeLeft=2.6;
        }
        if(!c.scenePending&&Math.hypot(c.player.x-clinicExit.x,c.player.z-clinicExit.z)<13&&c.streetBlocked?.(c.player.x,c.player.z,.35)){
          c.travel(clinicExit,clinicExit.yaw);c.save();
        }
        if(Math.hypot(c.player.x-convoyKerb.x,c.player.z-convoyKerb.z)<60)park(c);
        else if(fleet&&!wake)stop(c);
        if(!wake&&!c.scenePending&&c.player.mode==="foot"&&Math.hypot(c.player.x-convoyKerb.x,c.player.z-convoyKerb.z)<3.75){
          ready=false;s.steps.gang=G8.kerb;
          parked?.dispose();parked=undefined;fleet?.dispose();fleet=undefined;c.save();
          play(c,"5.30","5.30",()=>{ready=true;s.flags.gangKerbSeen=true;c.travel(convoyKerb,clinicExit.yaw);park(c);c.save();},{gangAlly:s.flags.gangAlly?"1":"0"});
        }
        return;
      }
      if(step(c)===G8.kerb){
        if(!s.flags.gangKerbSeen){s.steps.gang=20;c.travel(clinicExit,clinicExit.yaw);c.save();return;}
        ready=true;
        if(!c.scenePending&&Math.hypot(c.player.x-oldKerb.x,c.player.z-oldKerb.z)<5&&c.streetBlocked?.(c.player.x,c.player.z,.35)){
          c.travel(convoyKerb,clinicExit.yaw);c.save();
        }
        if(Math.hypot(c.player.x-convoyKerb.x,c.player.z-convoyKerb.z)<60)park(c);
        else if(fleet)stop(c);
        return;
      }
      if(step(c)>=G8.gate){
        path??=convoyRoute();
        if(path&&Math.hypot(c.player.x-compoundGate.x,c.player.z-compoundGate.z)<145){
          const arrival=convoyArrival(path);
          if(!parked&&step(c)===G8.gate&&Math.hypot(c.player.x-compoundGate.x,c.player.z-compoundGate.z)<1){
            dismount(c);c.save();
          }
          if(!parked&&Math.hypot(c.player.x-arrival.x,c.player.z-arrival.z)<2)c.armory?.draw?.("carbine");
          park(c,true);if(smoke?.active)smoke.update(dt,c.ground);
          const inYard=!!s.flags.rivalAssault;
          if(parked){
            parked.people[2].root.visible=!inYard;
            parked.people[3].root.visible=!(inYard&&s.flags.gangAlly);
          }
        }else if(fleet)stop(c);
        return;
      }
      if(step(c)!==G8.convoy)return;
      if(!run&&(!begin(c)||!run))return;
      if(down){c.notice("Léo is down · restarting from the checkpoint");restart(c);return;}
      const battle=run;
      if(battle.lost){restart(c);return;}
      if(battle.failing){
        if(!lossView){
          lossView=true;gun!.putAway();
          const pickup=fleet!.roots[0],p=pickup.position,yaw=pickup.rotation.y;
          c.shot?.({x:p.x-Math.sin(yaw)*6+Math.cos(yaw)*2,y:p.y+3.2,z:p.z-Math.cos(yaw)*6-Math.sin(yaw)*2},
            {x:p.x,y:p.y+1,z:p.z},3,undefined,true);
        }
        battle.update(0,distance,gun!.eye,dt);
        return;
      }
      grace=Math.max(0,grace-dt);
      const previousDistance=distance;
      distance=Math.min(battle.advanceLimit,path!.gate,distance+battle.speed(distance)*dt);
      position(c);
      const pickup=fleet!.roots[1].position,yaw=fleet!.roots[1].rotation.y;
      focus.set(pickup.x+Math.sin(yaw)*40,pickup.y+2.42,pickup.z+Math.cos(yaw)*40);
      gun!.update(c,dt,pickup,focus,true);
      battle.update(grace>0?0:dt,distance,gun!.eye,dt);
      if(down)return;
      if(!battle.failing&&grace===0)flankers(c,dt);
      if(down)return;
      c.convoyAudio?.(fleet!.roots,flankCast,dt>0?(distance-previousDistance)/dt:0);
      if(distance>=path!.foot-40)queue("02");
      if(distance>=path!.foot)queue("06");
      if(distance>=path!.halfway-30)queue("07","08");
      if(distance>=path!.gate-115)queue("09","10","11");
      if(distance>=path!.gate-25)queue("13");
      radio(c,dt);
      if(distance>=path!.gate&&!battle.failing){
        if(queued.length||radioLeft>0)return;
        stop(c,true);s.steps.gang=G8.gate;
        (s.notes??={})["Neblina"]="The convoy made it to Alto da Coruja. Kauã went quiet on the radio.";
        logDecision(s,"gang:gate","Reached Alto da Coruja with Neblina's pickup.");
        dismount(c);park(c,true);c.save();
      }
    },
    restart,dispose:stop,
    down(c:CampaignContext){
      if(step(c)!==G8.convoy||!gangMission(c.state))return false;
      down=true;return true;
    },
    inspect:()=>run&&path?{distance,foot:path.foot,halfway:path.halfway,gate:path.gate,failing:run.failing,advanceLimit:run.advanceLimit}:undefined,
  };
}
