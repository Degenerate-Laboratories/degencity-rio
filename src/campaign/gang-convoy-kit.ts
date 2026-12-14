import type {Object3D} from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {fitVest} from "./crew-vest";
import {raidFighter} from "./raid-combat";
import {noWings} from "./gang-wounds";
export {fitVest};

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
