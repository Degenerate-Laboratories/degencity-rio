import {PointLight} from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {dressWound} from "./gang-wounds";
import {VenueKit} from "../world/venue-kit";
import {frameMark} from "./gang-places";
import {hospital} from "./ridge-warning";
import type {CampaignContext} from "./types";

const frame={...hospital,yaw:Math.PI-hospital.yaw};
export const clinicExit={...frameMark(frame,0,-2.6,hospital.name),yaw:hospital.yaw};

export function clinicSign(c:CampaignContext){
  const k=new VenueKit(),y=c.ground(hospital.x,hospital.z);
  k.box(0x174448,0,2.48,.28,3.1,.54,.08,"paint");
  k.label("HOSPITAL DO LEME",0,2.48,.231,3,.48,"#174448","#f1f8f5",true).rotation.y=Math.PI;
  const sign=k.finish({...frame,y});
  c.scene.add(sign.group);
  return sign;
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
  dressWound(leo,"shoulder",()=>!!c.state.flags.gangShoulder);
  c.shot?.({...frameMark(frame,1.66,.85,""),y:y+1.45},{...frameMark(frame,.3,-.63,""),y:y+1.15},2.6,undefined,true);
  return {dispose(){leo.dispose();room.dispose();}};
}
