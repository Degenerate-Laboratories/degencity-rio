import {Group} from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import type {District} from "./geography";
export function addPlazaVisitors(city:Group,district:District){
  const people=[{id:"local-arpoador-uncle",x:-48.2,z:-249.7,yaw:-1.92},{id:"city-student",x:-49.2,z:-251.2,yaw:-1.01}].map(guest=>{
    const actor=new CastPerson(guest.id,"plaza",city,guest.x);
    actor.root.position.set(guest.x,district.groundHeight(guest.x,guest.z)+.13,guest.z);
    actor.root.rotation.y=guest.yaw;return actor;
  });
  city.addEventListener("removed",()=>people.forEach(p=>p.adopted||p.dispose()));
}
