import {BackSide,ConeGeometry,CylinderGeometry,Group,Mesh,MeshBasicMaterial,Vector3} from "three/webgpu";
import type {Object3D} from "three/webgpu";
import type {CastPerson} from "../client/cast-person";
import {setUiText} from "../client/ui-text";
import type {CampaignContext,Point3} from "./types";

export const raidPacing={distance:25,grace:6,opening:60,arrivalGap:1.15};
export const wicketSkins=["davi-19","city-student","serginho"];
export const aurelioSkins=["aurelio","crew-motoboy","crew-boteco","crew-flanelinha","sabia","luz"];

export function raidEye(c:CampaignContext):Point3{
  return {x:c.player.x,y:c.ground(c.player.x,c.player.z)+1.55,z:c.player.z};
}

export function raidEntryClear(c:CampaignContext,eye:Point3,feet:Point3,cover?:()=>boolean){
  if(Math.hypot(feet.x-eye.x,feet.y-eye.y,feet.z-eye.z)<raidPacing.distance)return false;
  if(c.raidInView?.(feet)===false)return true;
  return cover?.()??[.5,1.8,2.7].every(height=>{
    const y=feet.y+height,span=Math.hypot(feet.x-eye.x,feet.z-eye.z);
    for(let d=2;d<span-1;d+=1.5){
      const f=d/span,x=eye.x+(feet.x-eye.x)*f,z=eye.z+(feet.z-eye.z)*f;
      const h=eye.y+(y-eye.y)*f,ground=c.ground(x,z);
      if(h<ground-.25||h<ground+3.2&&c.streetBlocked?.(x,z,.12,h))return true;
    }
    return false;
  });
}

export function revealRaidCast(p:CastPerson,eye:Point3,at:Point3=p.root.position){
  if(import.meta.env.DEV)p.root.userData.raidEntryDistance=Math.hypot(at.x-eye.x,at.y-eye.y,at.z-eye.z);
  p.root.visible=true;p.preload=false;
}

const shape=new ConeGeometry(.32,.50,4).rotateZ(Math.PI);
const borderInk=new MeshBasicMaterial({color:0x14201a,toneMapped:false,side:BackSide});
const bandShape=new CylinderGeometry(.09,.10,.13,16,1,true);
const up=new Vector3(0,1,0);
const palette={ally:0x54f291,enemy:0xff4d58};
const markerMaterials={
  ally:new MeshBasicMaterial({color:palette.ally,toneMapped:false}),
  enemy:new MeshBasicMaterial({color:palette.enemy,toneMapped:false}),
  objective:new MeshBasicMaterial({color:0xffcd38,toneMapped:false}),
};
export function raidMarker(parent:Object3D,side:keyof typeof markerMaterials,height:number){
  const marker=new Mesh(shape,markerMaterials[side]);
  marker.name=side==="ally"?"raid-ally-marker":side==="objective"?"raid-objective-marker":"raid-marker";
  marker.position.y=height;marker.visible=side==="ally";
  const border=new Mesh(shape,borderInk);
  border.scale.setScalar(1.24);border.position.y=.015;
  // An inverted hull keeps the marker readable against the sky and bright walls.
  marker.add(border);
  parent.add(marker);
  return marker;
}
const vehicles=new Set<Object3D>();
const vehiclePosition=new Vector3();
export function raidVehicleDots(scene:Object3D,emit:(x:number,z:number)=>void){
  for(const vehicle of vehicles){
    let ancestor:Object3D|null=vehicle;
    while(ancestor&&ancestor!==scene&&ancestor.visible)ancestor=ancestor.parent;
    if(ancestor===scene){
      vehicle.getWorldPosition(vehiclePosition);
      emit(vehiclePosition.x,vehiclePosition.z);
    }else if(!ancestor)vehicles.delete(vehicle);
  }
}
export function markRaidVehicle(vehicle:Object3D,height:number,scale=1.45){
  vehicles.add(vehicle);
  if(scale>0)raidMarker(vehicle,"ally",height).scale.setScalar(scale);
}
export function raidFighter(p:CastPerson,side:"ally"|"enemy",head=2.45){
  p.raidDetail=true;
  p.raidSide=side;
  if(side==="ally")p.damageable=false;
  if(!p.raidArt){p.raidArt=new Group();p.root.add(p.raidArt);}
  const marker=raidMarker(p.raidArt,side,head);
  p.raidMarker=marker;
  const previous=p.perform;
  const band=new Mesh(bandShape,markerMaterials[side]);
  p.detachRaidBand=()=>band.removeFromParent();
  let fitted:CastPerson["actor"];
  p.perform=(actor,dt)=>{
    previous?.(actor,dt);
    if(fitted===actor)return;
    fitted=actor;
    const arm=actor.bone("leftUpperArm"),elbow=actor.bone("leftLowerArm");
    if(!arm||!elbow)return;
    const axis=arm.worldToLocal(elbow.getWorldPosition(new Vector3()));
    band.position.copy(axis).multiplyScalar(.46);
    band.quaternion.setFromUnitVectors(up,axis.normalize());
    arm.add(band);
  };
  return marker;
}

export function raidOpening(allies:"Marimbondos"|"Aurélio’s crew"|"Police",seconds=7){
  const hud=document.createElement("output");
  hud.className="raid-factions";hud.hidden=true;
  const green=document.createElement("span"),red=document.createElement("span");
  setUiText(green,allies+" · green");setUiText(red,"Corujas · red");
  hud.append(green," / ",red);document.body.append(hud);
  let timer=0;
  return {
    update(dt:number){
      if(timer>=seconds)return;
      timer+=dt;
      const hidden=timer>=seconds;
      if(hud.hidden!==hidden)hud.hidden=hidden;
    },
    dispose(){hud.remove();},
  };
}
