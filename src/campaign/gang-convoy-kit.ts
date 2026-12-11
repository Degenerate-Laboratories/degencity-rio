import type {Object3D} from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {VenueKit} from "../world/venue-kit";
import {noWings} from "./gang-wounds";

export function holdCarbine(person:CastPerson){
  const before=person.perform;
  let rig:CastPerson["actor"];
  person.perform=(actor,dt)=>{
    if(rig!==actor){rig=actor;actor.hold(createWeaponArt("carbine"));}
    before?.(actor,dt);
  };
}

const crew=[
  ["gilvan-30",-.8,1],["carol",.95,2],["davi-19",-1.1,6],
  ["serginho",.3,-2],["passista-gold",-1.05,-5],
] as const;

/** Shared blocking for the live curb, dialogue coverage and the arrival. */
export function convoyCrew(scene:Object3D,place:(root:Object3D,x:number,z:number)=>void,story=false){
  const people=crew.map(([id,x,z],i)=>{
    const p=new CastPerson(id,story?"story":"campaign",scene,88+i*7);
    p.damageable=false;
    place(p.root,x,z);
    p.root.rotation.y+=i===1?Math.PI:Math.PI/2;
    if(i===4)noWings(p);
    return p;
  });
  const vests=people.map((p,i)=>{
    const w=i===0||i===2?.43:.36;
    const vest=new VenueKit();
    vest.part("rounded","paint",0x343b31,0,1.24,.016,w,.39,.26);
    for(const x of [-w*.32,w*.32]){
      vest.box(0x343b31,x,1.47,.015,.078,.19,.23,"paint");
      vest.part("rounded","paint",0x58594b,x,1.18,.16,.092,.15,.055);
    }
    vest.box(0x202923,0,1.34,.152,w*.78,.028,.025,"paint");
    const piece=vest.finish({x:0,y:0,z:0,yaw:0});
    p.root.add(piece.group);
    if(i!==1){
      const slung=createWeaponArt("carbine");
      slung.position.set(.19,1.08,-.16);slung.rotation.set(0,Math.PI/2,-.73);
      p.root.add(slung);
    }
    return piece;
  });
  return {people,dispose(){for(const vest of vests)vest.dispose();for(const p of people)p.dispose();}};
}
