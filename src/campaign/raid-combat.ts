import {ConeGeometry,CylinderGeometry,Group,Mesh,MeshBasicMaterial,Vector3} from "three/webgpu";
import type {Object3D} from "three/webgpu";
import type {CastPerson} from "../client/cast-person";
import {setUiText} from "../client/ui-text";
import type {CampaignContext,Point3} from "./types";

export const raidPacing={distance:25,grace:6,opening:60,arrivalGap:1.15};
export const wicketSkins=["protester-masked","city-student","serginho"];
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

const shape=new ConeGeometry(.26,.42,4).rotateZ(Math.PI);
const bandShape=new CylinderGeometry(.09,.10,.13,16,1,true);
const up=new Vector3(0,1,0);
const palette={ally:0x54f291,enemy:0xff4d58};
const markerMaterials={
  ally:new MeshBasicMaterial({color:palette.ally,toneMapped:false}),
  enemy:new MeshBasicMaterial({color:palette.enemy,toneMapped:false}),
};
function raidMarker(parent:Object3D,side:"ally"|"enemy",height:number){
  const marker=new Mesh(shape,markerMaterials[side]);
  marker.name=side==="ally"?"raid-ally-marker":"raid-marker";
  marker.position.y=height;marker.visible=side==="ally";
  parent.add(marker);
  return marker;
}
export function markRaidVehicle(vehicle:Object3D,height:number){
  raidMarker(vehicle,"ally",height).scale.setScalar(1.45);
}
export function raidFighter(p:CastPerson,side:"ally"|"enemy",head=2.45){
  p.raidDetail=true;
  p.raidSide=side;
  if(side==="ally")p.damageable=false;
  if(!p.raidArt){p.raidArt=new Group();p.root.add(p.raidArt);}
  const marker=raidMarker(p.raidArt,side,head);
  const previous=p.perform;
  let fitted:CastPerson["actor"];
  p.perform=(actor,dt)=>{
    previous?.(actor,dt);
    if(fitted===actor)return;
    fitted=actor;
    const arm=actor.bone("leftUpperArm"),elbow=actor.bone("leftLowerArm");
    if(!arm||!elbow)return;
    const axis=arm.worldToLocal(elbow.getWorldPosition(new Vector3()));
    const band=new Mesh(bandShape.clone(),markerMaterials[side].clone());
    band.position.copy(axis).multiplyScalar(.46);
    band.quaternion.setFromUnitVectors(up,axis.normalize());
    arm.add(band);
  };
  return marker;
}

export function raidOpening(allies:"Marimbondos"|"Aurélio’s crew"|"Police"){
  const hud=document.createElement("output");
  hud.className="raid-factions";hud.hidden=true;
  const green=document.createElement("span"),red=document.createElement("span");
  setUiText(green,allies+" (green)");setUiText(red,"Corujas (red)");
  hud.append(green," · ",red);document.body.append(hud);
  let timer=0;
  return {
    update(dt:number){timer+=dt;hud.hidden=timer>=7;},
    dispose(){hud.remove();},
  };
}
