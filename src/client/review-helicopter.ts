import * as T from "three/webgpu";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import helicopterUrl from "../review/effects-gym/assets/lofted-helicopter.glb?url";
import {stepHelicopter,helicopterCamera,helicopterAttitude,buttonsForKeys,HELICOPTER_FLIGHT} from "../../vendor/degencity/helicopter-flight.js";
import {region} from "../world/regional";

export const loadPilotHelicopter=()=>new GLTFLoader().loadAsync(helicopterUrl);

export function reviewHelicopter(scene:T.Scene,camera:T.PerspectiveCamera,body:T.Group,origin:{x:number;z:number;heading:number},
  floor:(x:number,z:number)=>number,land:(x:number,z:number,yaw:number)=>boolean,leave:()=>void){
  const events=new AbortController(),keys=new Set<string>(),position=body.position;
  const main=body.getObjectByName("MainRotor")!,tail=body.getObjectByName("TailRotor")!;
  const state={heading:-origin.heading,velocity:[0,0,0],heli:{tilt:0,bank:0,yawRate:0,rotor:0}};
  body.name="Map review helicopter";position.set(origin.x,floor(origin.x,origin.z),origin.z);
  body.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=true;});scene.add(body);
  const fov=camera.fov;camera.fov=76;camera.updateProjectionMatrix();
  const overlay=document.createElement("output");overlay.className="flight-controls";document.body.append(overlay);
  let yaw=state.heading,pitch=-.16,hint="",reach=13,clock=0;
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
      main.rotation.y+=dt*36*state.heli.rotor;tail.rotation.x+=dt*48*state.heli.rotor;
      const {look,direction,unit,length}=helicopterCamera(position.toArray(),yaw,pitch);
      let clear=length;
      for(let d=1;d<=length;d+=1){if(look[1]+unit[1]*d<floor(look[0]+unit[0]*d,look[2]+unit[2]*d)+.24){clear=Math.max(.5,d-.75);break;}}
      reach=Math.min(clear,reach+(clear-reach)*(1-Math.exp(-dt*3)));
      camera.position.set(look[0]+unit[0]*reach,look[1]+unit[1]*reach,look[2]+unit[2]*reach);
      camera.lookAt(look[0]+direction[0]*55,look[1]+direction[1]*55,look[2]+direction[2]*55);
      const label=hint+Math.round(position.y-floor(position.x,position.z))+" m · "+Math.round(Math.hypot(state.velocity[0],state.velocity[2])*3.6)+" km/h · WASD fly · Mouse steer · Q/E turn · Space/C rise/descend · Shift boost · F exit · Esc return";
      if(overlay.textContent!==label)overlay.textContent=label;
      return position;
    },
    dispose(){
      events.abort();overlay.remove();body.removeFromParent();camera.fov=fov;camera.updateProjectionMatrix();
      const materials=new Set<T.Material>(),textures=new Set<T.Texture>();
      body.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();for(const m of [o.material].flat())materials.add(m);}});
      for(const m of materials){for(const value of Object.values(m))if(value instanceof T.Texture)textures.add(value);m.dispose();}
      textures.forEach(t=>t.dispose());
    }
  };
}
