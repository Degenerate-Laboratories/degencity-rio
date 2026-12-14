import {hitBuilding} from "../world/building-damage";
import {buildingCollapse,collapseTime,collapseDuration} from "./building-collapse";
import {aircraftBurst} from "./aircraft-burst";
import {collapseSound} from "./collapse-sound";
import {inDopaBlock} from "../world/dopa-site";
import {playDuel} from "./jet-duel";
import * as T from "three/webgpu";
import {region} from "../world/regional";
import type {aircraftModel} from "../world/sandbox-aircraft";
import {cityOutput} from "./audio-context";
import {gameLocale} from "./locale";

// A filtered rush of air and two spool tones, all on the player's effects channel.
// These sources only exist between boarding and exit.
function turbine(liner:boolean){
  const output=cityOutput(),ctx=output.context;
  const gain=ctx.createGain(),rumble=ctx.createBiquadFilter(),sweep=ctx.createBufferSource();
  gain.gain.value=0;gain.connect(output);
  const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
  const data=noise.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  sweep.buffer=noise;sweep.loop=true;sweep.connect(rumble).connect(gain);sweep.start();
  const tones=[.134,.031].map(level=>{
    const osc=ctx.createOscillator(),tap=ctx.createGain();
    tap.gain.value=level;osc.connect(tap).connect(gain);osc.start();
    return osc;
  });
  let previous=-1;
  return {
    level(t:number){
      if(Math.abs(t-previous)<.012)return;
      previous=t;const now=ctx.currentTime;
      gain.gain.setTargetAtTime(t<0?0:.12+t*.43,now,.09);
      rumble.frequency.setTargetAtTime(270+Math.max(0,t)*(liner?1630:2400),now,.24);
      tones[0].frequency.setTargetAtTime((liner?48:74)+Math.max(0,t)*88,now,.2);
      tones[1].frequency.setTargetAtTime((liner?260:389)+Math.max(0,t)*647,now,.32);
    },
    dispose(){
      const now=ctx.currentTime;
      gain.gain.setTargetAtTime(0,now,.02);
      for(const node of [...tones,sweep])node.stop(now+.12);
      sweep.onended=()=>gain.disconnect();
    }
  };
}

const clamp=T.MathUtils.clamp;
// A lost interceptor chase has its own short shot. It never retires a lot.
function airLoss(parent:T.Object3D,camera:T.PerspectiveCamera,at:T.Vector3){
  const start=camera.position.clone(),offset=start.clone().sub(at).normalize();
  const burst=aircraftBurst(parent,at,at.clone().setY(at.y-140),4,6,false,[],true);
  const sound=collapseSound();
  return {
    update(t:number){
      camera.position.copy(start).addScaledVector(offset,20*(1-Math.exp(-t*1.8)));
      camera.lookAt(at.x,at.y+t,at.z);
      burst.update(t,camera);sound.update(Math.min(.88,t));
    },
    dispose(){burst.dispose();sound.dispose();}
  };
}
export type PilotState={
  position:T.Vector3;heading:number;speed:number;climb:number;bank:number;flying:boolean;
  takeoff:boolean;returnTurn:number;
};
const key=(keys:Set<string>,a:string,b:string)=>Number(keys.has(a)||keys.has(b));

// The longer departure roll and slower landing flare have separate thresholds.
// Throttle holds in cruise. A flare near the ground settles the aircraft.
export function pilotStep(s:PilotState,dt:number,keys:Set<string>,liner:boolean,
  floor:(x:number,z:number)=>number,inside:(x:number,z:number)=>boolean){
  const p=s.position;
  const throttle=key(keys,"KeyW","ArrowUp"),brake=key(keys,"KeyS","ArrowDown");
  const turn=key(keys,"KeyD","ArrowRight")-key(keys,"KeyA","ArrowLeft");
  const lift=key(keys,"Space","KeyR")-key(keys,"KeyC","KeyQ");
  const boost=keys.has("ShiftLeft")||keys.has("ShiftRight");
  const max=liner?74:103,start=liner?31:25,accel=liner?15:24;
  const rotationSpeed=liner?64:59,thrust=s.flying?accel:liner?8:10.6;
  const target=brake?0:throttle||boost?max*(boost?1.38:1):s.flying?clamp(s.speed,start+5,max):0;
  s.speed+=clamp(target-s.speed,-dt*(brake?accel*1.6:accel*.38),thrust*dt);
  if(!s.flying&&s.speed>=rotationSpeed){s.flying=true;s.takeoff=true;}
  if(s.flying)s.speed=Math.max(s.speed,start*.65);
  const steering=s.returnTurn>0?1:turn;
  s.heading+=steering*(s.returnTurn>0?1.53:!s.flying?.41:liner?.53:.96)*dt*clamp(s.speed/8,0,1);
  s.returnTurn=Math.max(0,s.returnTurn-dt);
  const dx=Math.sin(s.heading),dz=-Math.cos(s.heading),x=p.x+dx*s.speed*dt,z=p.z+dz*s.speed*dt;
  if(s.returnTurn===0&&!inside(x+dx*s.speed,z+dz*s.speed))s.returnTurn=Math.PI/1.53;
  if(inside(x,z)){p.x=x;p.z=z;}
  const below=floor(p.x,p.z);
  if(!s.flying){p.y=below;s.climb=0;s.bank=0;return;}
  const alt=p.y-below;
  if(alt>42||lift<0||brake)s.takeoff=false;
  const desired=lift?lift*(liner?19:34):s.takeoff?(liner?11:16):brake?-11:0;
  const bankTarget=clamp(alt/6,0,1)*-steering*(liner?.48:.78);
  s.bank+=(bankTarget-s.bank)*(1-Math.exp(-dt*4));
  s.climb+=(desired-s.climb)*(1-Math.exp(-dt*2.6));
  const clear=s.takeoff||brake&&s.speed<start?0:clamp((s.speed-start)*.35,0,6);
  p.y=clamp(p.y+s.climb*dt,below+clear,Math.max(650,below+10));
  if(p.y<=below+.05&&s.climb<0&&brake&&s.speed<start){
    s.flying=false;s.climb=0;s.bank=0;p.y=below;
  }
}

export function flyAirframe(camera:T.PerspectiveCamera,plane:ReturnType<typeof aircraftModel>,liner:boolean,name:string,
  floor:(x:number,z:number)=>number,land:(x:number,z:number,yaw:number)=>boolean,leave:()=>void,line:{x:number;y:number;z:number;heading:number},contract?:()=>void){
  const events=new AbortController(),options={capture:true,signal:events.signal},keys=new Set<string>();
  const engine=turbine(liner),fov=camera.fov;
  const {position:p}=plane.root;
  // Boarding includes the transfer from the stand to the marked threshold.
  // Exiting before starting the roll returns the player to the same stand.
  p.set(line.x,line.y,line.z);
  plane.root.rotation.y=-line.heading;
  let atStart=true;
  const state:PilotState={position:p,heading:line.heading,speed:0,climb:0,bank:0,flying:false,takeoff:false,returnTurn:0};
  const pt=gameLocale()==="pt-BR",hud=document.createElement("div");
  let duel=liner?undefined:playDuel(plane.root.parent!,camera,pt,contract);
  hud.className="heli-hud";hud.id="aircraft-hud";
  const ctrls=[
    ["W",pt?"Decolar":"Take off"],["A D",pt?"Virar":"Turn"],["Space C",pt?"Subir / descer":"Climb / descend"],
    ["Shift",pt?"Turbo":"Boost"],["S",pt?"Pousar e frear":"Land and brake"],
    ...(duel?[["E",pt?"Atirar / clique":"Fire / left click"],["X","Flares"]]:[]),...(!contract?[["F",pt?"Sair":"Exit"]]:[]),["Esc",pt?"Voltar":"Return"]
  ];
  hud.innerHTML='<div class="heli-foot"><b>'+name+'</b><span data-speed></span><span data-alt></span><b data-hint></b></div>'+
    '<div class="heli-foot">'+ctrls.map(([keys,label])=>'<span><kbd>'+keys+'</kbd> '+label+'</span>').join('')+'</div>';
  document.body.append(hud);
  const speedEl=hud.querySelector("[data-speed]")!,altEl=hud.querySelector("[data-alt]")!,hint=hud.querySelector("[data-hint]")!;
  const duelHints=[...hud.querySelectorAll("kbd")].filter(k=>k.textContent==="E"||k.textContent==="X");
  let warning=0,clock=0,gauge=0,view=line.heading,orbit=0,pitch=.29;
  // Distances are relative to the aircraft's wheels. Tilt the camera slightly down to
  // keep the horizon and the field in frame while leaving clear space above the HUD.
  const floorAt=(x:number,z:number)=>Math.max(.85,floor(x,z),region.flightFloor(x,z));
  // Flight and camera clearance are different. A rooftop must not pull
  // the approaching aircraft up before its nose can meet the façade.
  const flightGround=(x:number,z:number)=>inDopaBlock(x,z)?floorAt(x,z):Math.max(.85,floor(x,z));
  const inside=(x:number,z:number)=>region.inside(x,z);
  const hull=(liner?[[0,2.55,-14],[0,1.45,-5],[0,1.45,6],[-12.5,3.2,4],[12.5,3.2,4],[0,3.5,13]]
    :[[0,1.32,-7.45],[0,1,-2],[0,.9,2],[-5.4,1.8,2],[5.4,1.8,2],[0,1.66,6]]).map(v=>new T.Vector3(...v));
  const probes=hull.map(()=>[new T.Vector3(),new T.Vector3()]);
  // Span the body and each wing as well as sweeping the tips between steps.
  const segments=[...probes,...[0,3,4,5].map(i=>[probes[1][1],probes[i][1]])];
  const before=new T.Vector3();
  let crash:ReturnType<typeof buildingCollapse>|undefined,crashTime=0;
  let intercepted=false;
  function lose(contact?:NonNullable<ReturnType<typeof hitBuilding>>){
    intercepted=!contact;
    engine.level(-1);keys.clear();
    duel?.dispose();duel=undefined;
    plane.root.visible=false;
    hud.dataset.crashed="true";
    hud.innerHTML='<div class="heli-foot"><b></b><span></span></div>';
    hud.querySelector("b")!.textContent=intercepted?(pt?"Jato interceptado":"Jet intercepted"):
      contract?(pt?"Missão falhou":"Job failed"):(pt?"Avião destruído":"Aircraft lost");
    hud.querySelector("span")!.textContent=pt?"Esc · Ir à clínica":"Esc · Go to clinic";
    crash=contact?buildingCollapse(plane.root.parent!,camera,contact.lot,contact.point,liner):
      airLoss(plane.root.parent!,camera,p);
    crash.update(0);
  }
  function attitude(){
    const alt=p.y-flightGround(p.x,p.z);
    const nose=clamp(Math.atan2(state.climb,Math.max(state.speed,1)),-.28,.34)*clamp(alt/3,0,1);
    plane.root.rotation.set(nose,-state.heading,state.bank,"YXZ");
    return nose;
  }
  function sample(side:number){
    for(let i=0;i<hull.length;i++)probes[i][side].copy(hull[i]).applyQuaternion(plane.root.quaternion).add(p);
  }
  let tap=false;
  window.addEventListener("keydown",e=>{
    if(e.metaKey||e.altKey||e.ctrlKey||e.code==="F3")return;
    e.stopImmediatePropagation();e.preventDefault();
    if(e.repeat)return;
    if(e.code==="Escape"){leave();return;}
    if(crash||contract&&e.code==="KeyF")return;
    if(e.code==="KeyX"){if(state.flying)duel?.flaresNow();return;}
    if(e.code==="KeyF"){
      if(atStart){leave();return;}
      if(!state.flying&&state.speed<1.4){
        const c=Math.cos(state.heading),s=Math.sin(state.heading);
        for(const side of [-1,1])for(const f of [3.3,0,-3.3]){
          const d=(liner?6:3)*side,x=p.x+c*d+s*f,z=p.z+s*d-c*f;
          if(Math.abs(floor(x,z)-p.y)<.78&&land(x,z,state.heading)){leave();return;}
        }
      }
      warning=3;return;
    }
    if(e.code==="KeyE"&&duel?.fighting&&state.flying)tap=true;
    keys.add(e.code);
  },options);
  window.addEventListener("keyup",e=>keys.delete(e.code),options);
  if(duel){
    window.addEventListener("mousedown",e=>{
      if(e.button!==0||!duel?.fighting||!state.flying||document.querySelector("dialog[open]"))return;
      e.preventDefault();e.stopImmediatePropagation();keys.add("Mouse0");tap=true;
    },options);
    window.addEventListener("mouseup",e=>{if(e.button===0)keys.delete("Mouse0");},options);
  }
  function release(){keys.clear();tap=false;}
  window.addEventListener("blur",release,options);
  document.addEventListener("visibilitychange",()=>{if(document.hidden){release();engine.level(-1);}},options);
  document.addEventListener("mousemove",e=>{
    if(duel?.fighting&&keys.has("Mouse0"))return;
    if(!document.pointerLockElement&&!e.buttons)return;
    orbit=clamp(orbit+e.movementX*.003,-Math.PI,Math.PI);
    pitch=clamp(pitch+e.movementY*.003,.06,1.11);
  },options);
  return {
    fixedWing:true,get crashed(){return !!crash;},
    groundHit(amount:number){
      duel?.groundHit(amount);
      if(duel?.caught)lose();
    },
    update(dt:number){
      if(crash){
        crashTime+=dt;
        crash.update(intercepted?crashTime:collapseTime(crashTime));
        if(crashTime>=(intercepted?4.65:collapseDuration))leave();
        return p;
      }
      clock+=dt;
      while(clock>=1/60){
        clock-=1/60;
        if(duel?.done)continue;
        const previousClimb=state.climb;
        before.copy(p);sample(0);
        pilotStep(state,1/60,keys,liner,flightGround,inside);
        if(state.speed>0)atStart=false;
        attitude();sample(1);
        const contact=state.speed>0?hitBuilding(segments):undefined;
        if(contact){
          if(!state.flying&&state.speed<14){
            p.copy(before);state.speed=0;continue;
          }
          lose(contact);
          return p;
        }
        duel?.step(state,1/60,tap||keys.has("KeyE")||keys.has("Mouse0"),previousClimb,floorAt);
        tap=false;
        if(duel?.caught){lose();return p;}
        if(duel&&!duel.fighting)for(const hint of duelHints.splice(0))hint.parentElement?.remove();
        if(duel?.cleared){duel.dispose();duel=undefined;}
      }
      const power=state.speed/(liner?102:142),alt=Math.max(0,p.y-flightGround(p.x,p.z));
      const nose=plane.root.rotation.x;
      plane.gear.scale.y=clamp(1-alt/22,.01,1);plane.gear.visible=alt<22;
      plane.gear.position.y=(1-plane.gear.scale.y)*(liner?2.35:1.7);
      view+=(state.heading-view)*(1-Math.exp(-dt*5.8));
      orbit*=Math.exp(-dt*1.3);pitch+= (.29-pitch)*(1-Math.exp(-dt*.9));
      const a=view+orbit,chase=(liner?32:15.9)*(1+.12*power),d=chase*Math.cos(pitch);
      const targetY=p.y+(liner?3.6:1.94),x=p.x-Math.sin(a)*d,z=p.z+Math.cos(a)*d;
      camera.position.set(x,Math.max(targetY+Math.sin(pitch)*chase,floorAt(x,z)+1),z);
      camera.lookAt(p.x+Math.sin(a)*d*.54,targetY+d*(.026+nose*.21),p.z-Math.cos(a)*d*.54);
      const lens=64+power*11;
      if(Math.abs(camera.fov-lens)>.06){camera.fov=lens;camera.updateProjectionMatrix();}
      duel?.paint(state);
      if("power" in plane)plane.power(power);
      engine.level(duel?.done?-1:power);
      warning=Math.max(0,warning-dt);gauge-=dt;
      if(gauge<=0||duel?.done){
        gauge=.09;
        speedEl.textContent=Math.round(state.speed*3.6)+" km/h";
        altEl.textContent=Math.round(alt)+" m";
        hint.textContent=duel?.done?"":state.returnTurn>0?(pt?"Retornando à cidade":"Returning to the city"):
          warning>0?(pt?"Pare em terra firme ou pressione Esc":"Stop on dry ground or press Esc"):
          !duel&&!state.flying&&state.speed<1.4?(pt?"Segure W para decolar":"Hold W to take off"):"";
      }
      return p;
    },
    dispose(){
      events.abort();crash?.dispose();plane.root.visible=true;duel?.dispose();engine.dispose();hud.remove();camera.fov=fov;camera.updateProjectionMatrix();
      if("power" in plane)plane.power(0);
      plane.gear.position.y=0;
    }
  };
}
