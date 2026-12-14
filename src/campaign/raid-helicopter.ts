// The mission pilot flies. Léo owns the sight inside the open starboard door.
import * as T from "three/webgpu";
import { cityOutput } from "../client/audio-context";
import { airframe } from "../client/chopper";
import { batuqueModel } from "../gyms/combat/batuque-art";
import { createWeaponArt } from "../gyms/combat/weapon-art";
import type { CampaignContext } from "./types";

const clamp = T.MathUtils.clamp;
const fallbackModel=createWeaponArt("minigun");
export function raidHelicopter(ctx: CampaignContext, pickup?: T.Object3D) {
  const frame = pickup?undefined:airframe(true), body = frame?.g, cradle = new T.Group();
  ctx.scene.add(cradle);
  if(body){body.name = "DOPA raid helicopter";ctx.scene.add(body);}
  const fallback = fallbackModel.clone();
  fallback.scale.setScalar(1.8);fallback.position.y=-.135;
  cradle.add(fallback);
  let rotor = fallback.getObjectByName("rotor"), disposed = false;
  void batuqueModel(true).then(model => {
    if (disposed) return;
    fallback.visible = false;
    cradle.add(model);
    rotor = model.getObjectByName("rotor");
  }).catch(() => {});
  const mounts:T.Mesh[]=[];
  if(frame&&body){
    const mount=new T.Mesh(new T.CylinderGeometry(.065,.10,.62,12),frame.parts[2]);
    const arm=new T.Mesh(new T.BoxGeometry(.56,.07,.09),frame.parts[2]);
    mount.position.set(1.64,-.38,-.09);arm.position.set(1.40,-.64,-.09);
    body.add(mount,arm);mounts.push(mount,arm);
  }
  const flash = new T.Mesh(new T.OctahedronGeometry(.13), new T.MeshBasicMaterial({color:0xffd59b,toneMapped:false}));
  flash.position.z=-1.34;cradle.add(flash);flash.visible=false;
  const brassMat=new T.MeshStandardMaterial({color:0xd5a740,metalness:.7,roughness:.35});
  const shellGeo=new T.CylinderGeometry(.012,.012,.065,8);
  const brass=Array.from({length:12},()=> {
    const mesh=new T.Mesh(shellGeo,brassMat);ctx.scene.add(mesh);mesh.visible=false;
    return {mesh,v:new T.Vector3(),life:0};
  });
  const from=new T.Vector3(),to=new T.Vector3(),dir=new T.Vector3(),muzzle=new T.Vector3(),right=new T.Vector3();
  const canvas=document.querySelector<HTMLCanvasElement>("#view")!;
  const panel=document.createElement("div");panel.className="raid-sight";panel.hidden=true;
  const reticle=document.createElement("i"),readout=document.createElement("output"),meter=document.createElement("meter");
  meter.min=0;meter.max=1;meter.setAttribute("aria-label","Barrel heat");
  readout.append(meter);panel.append(reticle,readout);document.body.append(panel);
  const status=document.createTextNode("");readout.prepend(status);
  const events=new AbortController(),opts={signal:events.signal};
  let seat=false,trigger=false,az=0,elevation=0,spin=0,heat=0,hot=false,cooldown=0,kick=0,time=0,shell=0;
  let motor:OscillatorNode|undefined,level:GainNode|undefined;
  function stopMotor(){
    motor?.stop();motor?.disconnect();level?.disconnect();motor=undefined;level=undefined;
  }
  const release=()=>{trigger=false;};
  const suspend=()=>{release();stopMotor();};
  const canAim=()=>seat&&!document.hidden&&!document.querySelector("dialog[open]");
  canvas.addEventListener("mousedown",e=>{
    if(e.button!==0||!canAim())return;
    trigger=true;
    if(!document.pointerLockElement)canvas.requestPointerLock?.()?.catch(()=>{});
  },opts);
  document.addEventListener("mousemove",e=>{
    if(!canAim() || (!document.pointerLockElement && e.target!==canvas))return;
    az=clamp(az-e.movementX*.002,pickup?-1.70:-1.05,pickup?1.70:1.05);
    elevation=clamp(elevation-e.movementY*.002,-.84,.84);
  },opts);
  window.addEventListener("mouseup",release,opts);
  window.addEventListener("blur",suspend,opts);
  canvas.addEventListener("blur",suspend,opts);
  document.addEventListener("visibilitychange",suspend,opts);
  document.addEventListener("pointerlockchange",()=>{if(!document.pointerLockElement)release();},opts);
  function update(c:CampaignContext,dt:number,position:T.Vector3,focus:T.Vector3,aboard:boolean){
    const vehicle=pickup??body!;
    const dx=focus.x-position.x,dz=focus.z-position.z;
    const facing=Math.atan2(-dz,dx);
    time+=dt;
    if(frame&&body){
      body.position.copy(position);body.rotation.set(0,facing,0,"YXZ");
      frame.restOnGear(c.ground);frame.rotorBlur(aboard?1:0);
      frame.rotor.rotation.y+=dt*(aboard?35:1.5);frame.tail.rotation.x+=dt*(aboard?47:2);
      frame.beacons.forEach((b,i)=>{b.visible=Math.floor(time*4+i)%2===0;});
    }
    vehicle.updateMatrixWorld();
    vehicle.localToWorld(pickup?from.set(0,2.42,-1.65):from.set(1.34,.62,.17));
    const basePitch=Math.atan2(focus.y-from.y,Math.hypot(dx,dz));
    const yaw=facing+(aboard?az:0),pitch=clamp(aboard?basePitch+elevation:-.12,-1.43,pickup?.85:.28);
    dir.set(Math.cos(pitch)*Math.cos(yaw),Math.sin(pitch),-Math.cos(pitch)*Math.sin(yaw));
    right.set(-dir.z,0,dir.x).normalize();
    vehicle.localToWorld(pickup?cradle.position.set(0,2.12,-1.2):cradle.position.set(1.64,-.08,-.09));
    // The sight converges on the centre dot. Pivot the gun on the pedestal under the door.
    to.copy(from).addScaledVector(dir,48);
    cradle.rotation.set(pitch,yaw-Math.PI/2,0,"YXZ");
    if(!aboard)return;
    if(!seat){seat=true;panel.hidden=false;c.shot(from,to,1e6,undefined,true);}
    c.carryPassenger?.(from,yaw);
    const fighting=pickup?aboard:!!c.state.flags.raidGunFree&&!c.state.flags.airYardClear;
    const held=trigger&&fighting&&canAim()&&!hot;
    spin=T.MathUtils.damp(spin,held?1:0,held?5:3,dt);
    if(spin>.04 && c.soundEnabled?.() && canAim()){
      if(!motor){
        const output=cityOutput();
        motor=output.context.createOscillator();motor.type="triangle";
        level=output.context.createGain();level.gain.value=0;
        motor.connect(level).connect(output);motor.start();
      }
      const now=motor.context.currentTime;
      motor.frequency.setTargetAtTime(38+spin*178,now,.04);
      level!.gain.setTargetAtTime(.075*spin,now,.04);
    }else if(motor)stopMotor();
    if(rotor)rotor.rotation.z+=dt*(spin*75);
    kick=Math.max(0,kick-dt*3);
    cooldown-=dt;flash.visible=false;
    if(held&&spin>.82){
      // Limit catch-up work on slow frames. Input and heat follow the game clock.
      cooldown=Math.max(cooldown,-.08);
      cradle.localToWorld(muzzle.set(0,0,-1.32));
      while(cooldown<=0 && !hot){
        cooldown+=.043;
        const landed=c.mountedRound?.(from,dir,muzzle);
        if(landed)api.impact?.(landed);
        const e=brass[shell++%brass.length];e.life=.56;e.mesh.visible=true;
        e.mesh.position.copy(cradle.position);e.v.copy(right).multiplyScalar(1.3+Math.random()).addScaledVector(dir,.2);e.v.y=.65;
        flash.visible=true;heat=Math.min(1,heat+.012);hot=heat>=1;kick=Math.max(.32,kick);
      }
    }else{
      cooldown=0;heat=Math.max(0,heat-dt*(hot ? .25 : .18));
      if(heat<.18)hot=false;
    }
    for(const e of brass)if(e.life>0){
      e.life-=dt;e.v.y-=dt*9;e.mesh.position.addScaledVector(e.v,dt);e.mesh.rotation.z+=dt*18;e.mesh.visible=e.life>0;
    }
    if(kick)to.y+=Math.sin(time*32)*kick*.25;
    meter.value=heat;
    const line=c.state.flags.airYardClear?"Yard clear · landing":!fighting?"Observe the column":hot?"Overheated · cooling":held&&spin<.82?"Spinning up":held?"Firing":(pickup||c.state.flags.airRaid)?"Mouse aim · hold to fire":"Protect the tank · hold to fire";
    status.data=line+"  "; panel.dataset.state=hot?"hot":fighting?"live":"observe";
  }
  const api={update,eye:from,putAway(){suspend();panel.hidden=true;},
    /** Told where each round landed and how many bystanders it hit. */
    impact:undefined as ((at:{x:number;y:number;z:number;bystanders:number})=>void)|undefined,
    restoreView(){seat=false;},blocks:(x:number,z:number,r:number)=>!seat&&(frame?.blocksWalker(x,z,r)??false),roadUsers(out:Pick<T.Vector3,"x"|"y"|"z">[]){if(!seat)frame?.roadUsers(out);},hit(){kick=1;},dispose(){
    disposed=true;stopMotor();events.abort();panel.remove();
    if(seat&&document.pointerLockElement===canvas)document.exitPointerLock();
    for(const e of brass)e.mesh.removeFromParent();shellGeo.dispose();brassMat.dispose();
    flash.geometry.dispose();flash.material.dispose();for(const mesh of mounts)mesh.geometry.dispose();
    cradle.removeFromParent();body?.removeFromParent();
    frame?.dispose();
  }};
  return api;
}
