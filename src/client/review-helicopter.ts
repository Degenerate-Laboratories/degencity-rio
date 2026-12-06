import * as T from "three/webgpu";
import {airframe} from "./chopper";
import {stepHelicopter,helicopterCamera,helicopterAttitude,buttonsForKeys,HELICOPTER_FLIGHT} from "../../vendor/degencity/helicopter-flight.js";
import {region} from "../world/regional";

export function loadPilotHelicopter(){
  const frame=airframe(),scene=new T.Group();
  frame.g.position.y=1.36;frame.g.rotation.y=Math.PI;scene.add(frame.g);
  return {scene,frame};
}

export function reviewHelicopter(scene:T.Scene,camera:T.PerspectiveCamera,model:ReturnType<typeof loadPilotHelicopter>,origin:{x:number;z:number;heading:number},
  floor:(x:number,z:number)=>number,land:(x:number,z:number,yaw:number)=>boolean,leave:()=>void){
  const {scene:body,frame}=model;
  const events=new AbortController(),keys=new Set<string>(),position=body.position;
  const {rotor:main,tail}=frame;
  const state={heading:-origin.heading,velocity:[0,0,0],heli:{tilt:0,bank:0,yawRate:0,rotor:0}};
  body.name="Map review helicopter";position.set(origin.x,floor(origin.x,origin.z),origin.z);
  scene.add(body);
  const fov=camera.fov;camera.fov=76;camera.updateProjectionMatrix();
  // Helicopter HUD: instrument readouts (altitude, ground speed, vertical speed) over a grouped controls strip.
  const hud=document.createElement("div");hud.className="heli-hud";
  hud.innerHTML=`<div class="heli-wrap">`
    +`<div class="heli-inst">`
      +`<div class="alt-gauge"><span class="alt-fill" data-altfill></span><b data-alt>0</b><small>m · alt</small></div>`
      +`<div class="alt-vs"><i data-vsarrow>–</i><b data-vs>0</b><small>m/s climb</small></div>`
      +`<div class="heli-ctl"><span><kbd>Space</kbd><kbd>C</kbd> Climb · descend</span></div>`
    +`</div>`
    +`<div class="heli-inst">`
      +`<div class="cmp"><svg viewBox="-50 -50 100 100" aria-hidden="true">`
        +`<circle class="cmp-ring" cx="0" cy="0" r="44"/>`
        +`<text class="cmp-n" x="0" y="-31">N</text><text x="33" y="2">E</text><text x="0" y="36">S</text><text x="-33" y="2">W</text>`
        +`<g data-needle><path class="cmp-arrow" d="M0,-31 L7,11 L0,3 L-7,11 Z"/></g>`
      +`</svg><b data-spd>0</b><small>km/h</small></div>`
      +`<div class="heli-ctl"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Fly</span><span><kbd>Mouse</kbd> Steer</span><span><kbd>Q</kbd><kbd>E</kbd> Turn</span></div>`
    +`</div>`
  +`</div>`
  +`<div class="heli-foot"><span><kbd>F</kbd> Land &amp; exit · find a flat spot</span><span><kbd>Shift</kbd> Boost</span><span><kbd>Esc</kbd> Return</span></div>`
  +`<p class="heli-hint" data-hint hidden></p>`;
  document.body.append(hud);
  const altEl=hud.querySelector("[data-alt]")!,altFill=hud.querySelector("[data-altfill]") as HTMLElement,vsEl=hud.querySelector("[data-vs]")!,vsArrow=hud.querySelector("[data-vsarrow]") as HTMLElement,spdEl=hud.querySelector("[data-spd]")!,needle=hud.querySelector("[data-needle]")!,hintEl=hud.querySelector("[data-hint]") as HTMLElement;
  let yaw=state.heading,pitch=-.16,hint="",reach=21,clock=0;
  const options={signal:events.signal,capture:true};
  window.addEventListener("keydown",e=>{
    if(document.querySelector("dialog[open]")||e.metaKey||e.altKey)return;
    e.stopImmediatePropagation();e.preventDefault();
    if(e.code==="Escape"&&!e.repeat){leave();return;}
    if(e.code==="KeyF"&&!e.repeat){
      if(position.y<=floor(position.x,position.z)+.7&&Math.hypot(...state.velocity)<2){
        for(const side of [-1,1])for(const fore of [0,-2,2]){
          const x=position.x+Math.cos(state.heading)*3.3*side-Math.sin(state.heading)*fore;
          const z=position.z-Math.sin(state.heading)*3.3*side-Math.cos(state.heading)*fore;
          if(Math.abs(floor(x,z)-position.y)<1.1&&land(x,z,-state.heading)){leave();return;}
        }
      }
      hint="Land and stop on open ground to exit. ";return;
    }
    keys.add(e.code);
  },options);
  window.addEventListener("keyup",e=>keys.delete(e.code),options);
  window.addEventListener("blur",()=>keys.clear(),options);
  document.addEventListener("mousemove",e=>{
    if(document.querySelector("dialog[open]"))return;
    yaw-=e.movementX*.002;pitch=T.MathUtils.clamp(pitch-e.movementY*.002,-1.25,.55);
  },options);
  return {
    update(dt:number){
      clock+=dt;
      while(clock>=1/60){
        const step=1/60,onGround=position.y<=floor(position.x,position.z)+.05;
        yaw+=(Number(keys.has("KeyQ"))-Number(keys.has("KeyE")))*HELICOPTER_FLIGHT.pedal*step;
        stepHelicopter(state,buttonsForKeys(keys),yaw,step,onGround);
        const [vx,vy,vz]=state.velocity,x=position.x+vx*step,z=position.z+vz*step;
        const below=floor(x,z),nextY=position.y+vy*step;
        if(region.inside(x,z)&&below<=Math.max(position.y+.22,nextY)){
          position.x=x;position.z=z;
        }else{state.velocity[0]=0;state.velocity[2]=0;}
        const surface=floor(position.x,position.z);
        position.y=T.MathUtils.clamp(nextY,surface,Math.max(650,surface+20));
        if(position.y<=surface&&vy<0)state.velocity[1]=0;
        clock-=step;
      }
      const [tilt,roll]=helicopterAttitude(state);body.rotation.set(tilt,state.heading+Math.PI,roll,"YXZ");
      frame.rotorBlur(state.heli.rotor);main.rotation.y+=dt*36*state.heli.rotor;tail.rotation.x+=dt*48*state.heli.rotor;
      const {look,direction,unit,length}=helicopterCamera(position.toArray(),yaw,pitch);
      const chase=length*1.55;
      let clear=chase;
      for(let d=1;d<=chase;d+=1){if(look[1]+unit[1]*d<floor(look[0]+unit[0]*d,look[2]+unit[2]*d)+.24){clear=Math.max(.5,d-.75);break;}}
      reach=Math.min(clear,reach+(clear-reach)*(1-Math.exp(-dt*3)));
      camera.position.set(look[0]+unit[0]*reach,look[1]+unit[1]*reach,look[2]+unit[2]*reach);
      camera.lookAt(look[0]+direction[0]*10,look[1]+direction[1]*10,look[2]+direction[2]*10);
      const vs=Math.round(state.velocity[1]),alt=Math.round(position.y-floor(position.x,position.z));
      altEl.textContent=String(alt);
      altFill.style.height=Math.max(0,Math.min(100,alt/150*100))+"%";
      spdEl.textContent=String(Math.round(Math.hypot(state.velocity[0],state.velocity[2])*3.6));
      vsEl.textContent=String(Math.abs(vs));
      vsArrow.textContent=vs>0?"▲":vs<0?"▼":"–";vsArrow.dataset.dir=vs>0?"up":vs<0?"down":"";
      needle.setAttribute("transform","rotate("+Math.round(state.heading*180/Math.PI)+")");
      if((hintEl.textContent||"")!==hint){hintEl.textContent=hint;hintEl.hidden=!hint;}
      return position;
    },
    dispose(){
      events.abort();hud.remove();body.removeFromParent();camera.fov=fov;camera.updateProjectionMatrix();
      frame.dispose();
    }
  };
}
