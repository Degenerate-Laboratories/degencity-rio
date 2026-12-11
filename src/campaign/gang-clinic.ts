import {BoxGeometry,Mesh,MeshStandardMaterial,PointLight,Vector3} from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {dressWound,reach} from "./gang-wounds";
import {VenueKit} from "../world/venue-kit";
import {frameMark} from "./gang-places";
import {hospital} from "./ridge-warning";
import type {CampaignContext} from "./types";

const frame={...hospital,yaw:Math.PI-hospital.yaw};
// Rua Gustavo Sampaio, on the hospital side of the graded carriageway.
export const clinicExit={x:640,z:5403.2,name:hospital.name,yaw:-1.97};

export function clinicSign(c:CampaignContext){
  const k=new VenueKit(),x=642.2,z=5405.9,y=c.ground(x,z);
  k.box(0xdbe6e1,0,1.4,.06,3.5,2.8,.17,"paint");
  k.box(0x486362,0,1.05,.16,1.48,2.1,.07,"glass");
  k.box(0xdbe6e1,0,1.05,.215,.035,2.1,.06,"metal");
  k.box(0x174448,0,2.54,.45,3.55,.24,.84,"paint");
  k.label("HOSPITAL DO LEME",0,2.42,.885,3.26,.37,"#174448","#f1f8f5",true);
  const sign=k.finish({x,y,z,yaw:Math.PI+.4});
  c.scene.add(sign.group);
  return sign;
}

const browPad=new BoxGeometry(.063,.023,.009);
const browTape=new MeshStandardMaterial({color:0xe4ded0,roughness:1});

/** Small gauze dressing after the batismo, following the head in either camera. */
export function dressClinicBrow(person:CastPerson){
  const before=person.perform;
  let rig:CastPerson["actor"];
  person.perform=(actor,dt)=>{
    before?.(actor,dt);
    if(rig===actor)return;
    rig=actor;
    const head=actor.bone("head");
    if(!head)return;
    const pad=new Mesh(browPad,browTape);
    pad.position.set(.041,.111,.091);pad.rotation.z=-.25;
    actor.root.localToWorld(pad.position);
    const base=head.getWorldPosition(new Vector3());
    pad.position.add(base).sub(actor.root.getWorldPosition(new Vector3()));
    pad.quaternion.premultiply(actor.root.getWorldQuaternion(pad.quaternion.clone()));
    head.attach(pad);
  };
}

/** A brief bedside view. Control returns at the signed clinic exit. */
export function clinicWake(c:CampaignContext){
  const k=new VenueKit(),y=c.ground(hospital.x,hospital.z)+36;
  k.box(0xb9c4c4,0,-.05,0,4,.1,5);
  k.box(0xe1e5dc,0,2.6,0,4,.12,5);
  for(const x of [-2,2])k.box(0xe1e5dc,x,1.3,0,.1,2.6,5);
  for(const z of [-2.5,2.5])k.box(0xe1e5dc,0,1.3,z,4,2.6,.1);
  k.box(0xa5adaf,0,.54,-.65,.86,.09,2,"metal");
  k.part("rounded","paint",0xbedad4,0,.63,-.65,.86,.16,2);
  k.part("rounded","paint",0xe5efeb,0,.74,-1.43,.65,.12,.35);
  for(const x of [-.43,.43])k.beam(0x99a9ae,[x,.95,-.6],[x,.95,.4],.02);
  k.beam(0x99a9ae,[.8,0,-.65],[.8,1.95,-.65],.018);
  k.part("rounded","paint",0xc5e6df,.8,1.69,-.65,.17,.23,.07);
  k.box(0xfaf5db,0,2.53,0,.75,.04,.4,"light");
  k.label("HOSPITAL DO LEME",0,1.64,2.44,1.55,.27,"#174448","#fff",true).rotation.y=Math.PI;
  const room=k.finish({...frame,y});
  const lamp=new PointLight(0xfff5df,24,6,2);
  lamp.position.set(0,2.48,0);room.group.add(lamp);
  c.scene.add(room.group);
  const leo=new CastPerson("leo","campaign",room.group,403);
  leo.root.position.set(.39,.01,-.48);leo.root.rotation.y=Math.PI/2;
  leo.forced=true;leo.pose="seat";leo.gesture="hospital";
  const hands=[new Vector3(.15,.8,.26),new Vector3(-.15,.8,.26)];
  leo.perform=actor=>{
    reach(actor,"left",leo.root.localToWorld(hands[0].clone()));
    reach(actor,"right",leo.root.localToWorld(hands[1].clone()));
  };
  dressClinicBrow(leo);
  dressWound(leo,"shoulder",()=>!!c.state.flags.gangShoulder);
  c.shot?.({...frameMark(frame,1.66,.85,""),y:y+1.45},{...frameMark(frame,.3,-.63,""),y:y+1.15},2.6,undefined,true);
  return {dispose(){leo.dispose();room.dispose();}};
}
