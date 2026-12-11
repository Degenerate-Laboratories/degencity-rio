import {Vector3,type Object3D} from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {VenueKit} from "../world/venue-kit";
import {raidFighter} from "./raid-combat";
import {noWings} from "./gang-wounds";

let carbine:ReturnType<typeof createWeaponArt>|undefined;
/** Combatants share the weapon mesh buffers and materials. Each rig owns its transform. */
export const raidCarbine=()=>(carbine??=createWeaponArt("carbine")).clone();
export function holdCarbine(person:CastPerson){
  const before=person.perform;
  let rig:CastPerson["actor"];
  person.perform=(actor,dt)=>{
    if(rig!==actor){rig=actor;actor.hold(raidCarbine());}
    before?.(actor,dt);
  };
}

const crew=[
  ["gilvan-30",-.8,1],["carol",.95,2],["davi-19",-1.1,6],
  ["serginho",.3,-2],["passista-gold",-1.05,-5],
] as const;

export function fitVest(person:CastPerson,width=.34){
  const vest=new VenueKit(),cloth=person.raidSide==="ally"?0x316b45:0x343b31;
  for(const side of [-1,1]){
    vest.part("rounded","paint",cloth,0,-.02,side*.107,width,.33,.055);
    for(const x of [-width*.32,width*.32]){
      vest.box(cloth,x,.16,side*.08,.065,.13,.05,"paint");
      vest.beam(cloth,[x,.215,-.09],[x,.215,.09],.025);
    }
  }
  for(const x of [-width*.34,width*.34])vest.part("rounded","paint",0x58594b,x,-.079,.143,.086,.117,.044);
  vest.box(0x252a23,0,.05,.141,width*.76,.027,.018,"paint");
  const piece=vest.finish({x:0,y:0,z:0,yaw:0});
  const previous=person.perform;
  let fitted:CastPerson["actor"];
  person.perform=(actor,dt)=>{
    previous?.(actor,dt);
    if(fitted===actor)return;
    const chest=actor.bone("chest")??actor.bone("spine"),neck=actor.bone("neck");
    if(!chest||!neck)return;
    fitted=actor;
    piece.group.removeFromParent();
    piece.group.position.copy(chest.getWorldPosition(new Vector3()).lerp(neck.getWorldPosition(new Vector3()),.35));
    piece.group.quaternion.copy(person.root.getWorldQuaternion(piece.group.quaternion));
    chest.attach(piece.group);
  };
  return ()=>{piece.group.removeFromParent();piece.dispose();};
}

/** Shared blocking for the live curb, dialogue coverage and the arrival. */
export function convoyCrew(scene:Object3D,place:(root:Object3D,x:number,z:number)=>void,story=false){
  const people=crew.map(([id,x,z],i)=>{
    const p=new CastPerson(id,story?"story":"campaign",scene,88+i*7);
    p.damageable=false;
    if(!story)raidFighter(p,"ally");
    p.face=id==="davi-19"; // Neblina's speaking rig also ships as his live convoy skin.
    place(p.root,x,z);
    p.root.rotation.y+=i===1?Math.PI:Math.PI/2;
    if(i===4)noWings(p);
    return p;
  });
  const vests=people.map((p,i)=>{
    if(i!==1){
      const slung=raidCarbine();
      slung.position.set(.19,1.08,-.16);slung.rotation.set(0,Math.PI/2,-.73);
      (p.raidArt??p.root).add(slung);
    }
    return fitVest(p,i===0||i===2?.38:.34);
  });
  return {people,dispose(){for(const vest of vests)vest();for(const p of people)p.dispose();}};
}
