import {Object3D,Vector3} from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {cityOutput} from "../client/audio-context";
import {region} from "../world/regional";
import {compoundGate} from "./coruja-set";
import {exhibit} from "./evidence-art";
import {clinicExit,clinicWake} from "./gang-clinic";
import {raidPickup} from "./raid-art";
import {raidHelicopter} from "./raid-helicopter";
import {raidRun} from "./raid-run";
import {rivalFoot} from "./rival-climb";
import {hospital} from "./ridge-warning";
import {logDecision} from "./save";
import type {CampaignContext,CampaignState,MissionAction} from "./types";

export const G8={kerb:21,convoy:22,gate:23} as const;
export const gangMission=(s:CampaignState)=>s.track==="gang"&&!!s.flags.gangConvoy;
export const convoyKerb={x:clinicExit.x+7,z:clinicExit.z+2,name:"Hospital do Leme · the crew"};
const bikePaint=[0x423b35,0x79532c,0x412b35,0x254445,0x352e26,0x47483a];

export function convoyFleet(scene:Object3D){
  const lead=raidPickup("lead"),pickup=raidPickup("gun"),art=exhibit();
  const van=art.vehicle("van",0x592f48),bikes=bikePaint.map(color=>art.vehicle("bike",color));
  scene.add(lead.root,pickup.root,art.root);
  const roots=[lead.root,pickup.root,van,...bikes];
  return {roots,dispose(){lead.root.removeFromParent();pickup.root.removeFromParent();lead.dispose();pickup.dispose();art.dispose();}};
}

function convoyRoute(){
  const road=region.route(hospital,compoundGate);
  if(!road.length)return;
  const points=[...road,[compoundGate.x,compoundGate.z]];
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

type Play=(c:CampaignContext,from:string,through:string,done:()=>void,flags?:Record<string,string>)=>void;
export function createGangConvoy(play:Play){
  let fleet:ReturnType<typeof convoyFleet>|undefined,gun:ReturnType<typeof raidHelicopter>|undefined;
  let run:ReturnType<typeof raidRun>|undefined,path:ReturnType<typeof convoyRoute>;
  let wake:ReturnType<typeof clinicWake>|undefined,wakeLeft=0;
  let distance=0,ready=false,radioLeft=0,staticDue=false,down=false;
  let flank:ReturnType<typeof exhibit>|undefined,flankCast:CastPerson[]=[];
  let flankTime=0;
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
    const id=queued.shift()!;
    radioLeft=(c.sayLine?.(id,undefined,"RADIO")??0)+.32;
    staticDue=id==="5.31.09";
  }
  function place(c:CampaignContext,root:Object3D,m:number,lateral=0){
    const {x,z,yaw}=path!.at(m),px=x+lateral*Math.cos(yaw),pz=z-lateral*Math.sin(yaw);
    root.position.set(px,c.ground(px,pz),pz);root.rotation.set(0,yaw,0);
  }
  function position(c:CampaignContext){
    fleet!.roots.forEach((root,i)=>{
      if(i<3)place(c,root,distance-i*7);
      else place(c,root,distance-7-(i-3)*2,((i-3)%2?1:-1)*(1.65+.25*Math.sin(distance*.12+i)));
    });
  }
  function flankers(c:CampaignContext,dt:number){
    const since=distance-(path!.halfway-85);
    if(since<0||since>130){
      if(flank){flank.dispose();flank=undefined;flankCast=[];}
      return;
    }
    if(!flank){
      flank=exhibit();c.scene.add(flank.root);
      flankTime=0;
      for(const side of [-1,1]){
        const bike=flank.vehicle("bike",0x66552a);
        const rider=flank.actor("coruja-rider",0,0,0);
        rider.pose="seat";rider.gesture="rifleAim";
        bike.add(rider.root);rider.root.position.y=.53;
        flankCast.push(rider);
      }
    }
    flankTime+=dt;
    const volley=flankTime>2.4;
    if(volley)flankTime=0;
    flankCast.forEach((rider,i)=>{
      const bike=rider.root.parent!;
      place(c,bike,distance-18+Math.min(since*.7,24)-i*4,(i?1:-1)*2.35);
      if(rider.health<=0){rider.pose="ko";rider.gesture=undefined;bike.rotation.z=i?.45:-.45;return;}
      if(volley){
        c.incoming?.(rider.root.getWorldPosition(new Vector3()).add(new Vector3(0,.8,0)),gun!.eye);
        c.hurt?.(2);gun!.hit();
      }
    });
  }
  function stop(c?:CampaignContext){
    run?.dispose();gun?.dispose();fleet?.dispose();wake?.dispose();flank?.dispose();
    flank=undefined;flankCast=[];staticDue=false;
    if(gun&&c){c.endShot?.();c.hideTraffic?.(false);}
    run=undefined;gun=undefined;fleet=undefined;wake=undefined;queued.length=0;heard.clear();radioLeft=0;
  }
  function begin(c:CampaignContext){
    path??=convoyRoute();
    if(!path)return false;
    stop(c);
    const s=c.state;
    distance=Math.max(24,s.steps.raidRunFrom??0);
    const at=path.at(distance-7);
    c.travel({...at,name:"Bonde · Biel's pickup"},at.yaw);c.clearHeat?.();c.recoverAtClinic?.();c.clearWounds?.();
    c.armory?.equip?.(0);c.hideTraffic?.(true);
    fleet=convoyFleet(c.scene);position(c);
    gun=raidHelicopter(c,fleet.roots[1]);
    run=raidRun(c,path,()=>fleet?.roots??[],()=>gun?.hit(),{
      residents:false,foot:path.foot,halfway:path.halfway,ally:s.flags.gangAlly,roof:(x,z)=>region.flightFloor(x,z),
      bark:event=>queue(event==="launch"?"03":event==="hit"?"04":"05"),
    });
    gun.impact=run.impact;
    queue("01");
    return true;
  }
  function start(c:CampaignContext){
    if(step(c)!==G8.kerb)return;
    path??=convoyRoute();
    if(!path){c.notice("The road to Alto da Coruja is unavailable.");return;}
    const s=c.state;
    s.flags.gangConvoy=true;s.steps.gang=G8.convoy;
    s.steps.raidRunFrom=0;s.steps.raidTank=100;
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
    begin(c);queued.unshift("5.31.12");c.save();return true;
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
      if(wake&&(wakeLeft-=dt)<=0){wake.dispose();wake=undefined;}
      if(step(c)===20){
        if(s.flags.gangBatismo&&!s.flags.gangHospitalWake&&!c.scenePending){
          s.flags.gangHospitalWake=true;
          // The normal batismo handoff already plays the bedside camera.
          if(!s.decisions?.["gang:hospital"]){wake=clinicWake(c);wakeLeft=2.6;}
          c.save();
        }
        if(!c.scenePending&&c.player.mode==="foot"&&Math.hypot(c.player.x-convoyKerb.x,c.player.z-convoyKerb.z)<3.75){
          ready=false;s.steps.gang=G8.kerb;c.save();
          play(c,"5.30","5.30",()=>{ready=true;s.flags.gangKerbSeen=true;c.travel(convoyKerb,clinicExit.yaw);c.save();},{gangAlly:s.flags.gangAlly?"1":"0"});
        }
        return;
      }
      if(step(c)===G8.kerb){
        if(!s.flags.gangKerbSeen){s.steps.gang=20;c.save();return;}
        ready=true;
        if(!fleet&&Math.hypot(c.player.x-convoyKerb.x,c.player.z-convoyKerb.z)<65){
          fleet=convoyFleet(c.scene);path??=convoyRoute();
          if(path){distance=24;position(c);}
        }
        return;
      }
      if(step(c)!==G8.convoy)return;
      if(!run&&(!begin(c)||!run))return;
      if(down){c.notice("Léo is down · restarting from the checkpoint");restart(c);return;}
      const battle=run;
      if(battle.lost){c.notice("Lead pickup lost · restarting from the checkpoint");restart(c);return;}
      if(!battle.failing)distance=Math.min(path!.gate,distance+battle.speed(distance)*dt);
      position(c);
      const pickup=fleet!.roots[1].position,yaw=fleet!.roots[1].rotation.y;
      focus.set(pickup.x+Math.sin(yaw)*40,pickup.y+2.42,pickup.z+Math.cos(yaw)*40);
      gun!.update(c,dt,pickup,focus,true);
      battle.update(battle.failing?0:dt,distance,gun!.eye,dt);
      if(down)return;
      if(!battle.failing)flankers(c,dt);
      if(down)return;
      if(distance>=path!.foot-40)queue("02");
      if(distance>=path!.foot)queue("06");
      if(distance>=path!.halfway-30)queue("07","08");
      if(distance>=path!.gate-115)queue("09","10","11");
      if(distance>=path!.gate-25)queue("13");
      radio(c,dt);
      if(distance>=path!.gate&&!battle.failing){
        if(queued.length||radioLeft>0)return;
        stop(c);s.steps.gang=G8.gate;
        (s.notes??={})["Neblina"]="The convoy made it to Alto da Coruja. Kauã went quiet on the radio.";
        logDecision(s,"gang:gate","Reached Alto da Coruja with Neblina's pickup.");
        c.travel(compoundGate,yaw+Math.PI);c.save();
      }
    },
    restart,dispose:stop,
    down(c:CampaignContext){
      if(step(c)!==G8.convoy||!gangMission(c.state))return false;
      down=true;return true;
    },
    inspect:()=>run&&path?{distance,foot:path.foot,halfway:path.halfway,gate:path.gate,failing:run.failing}:undefined,
  };
}
