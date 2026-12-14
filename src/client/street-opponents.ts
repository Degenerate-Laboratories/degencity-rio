import type {Mesh,Scene} from "three/webgpu";
import {cars} from "../drive/cars";
import type {Course} from "../drive/course";
import type {Race} from "../drive/race";
import {Rival} from "../drive/rival";
import type {DriveSim} from "../drive/sim";
import {CarView} from "../gyms/driving/carview";
import {buildProceduralCar} from "../gyms/driving/procedural-car";
import type {streetRaceCourse} from "../world/circuits";

const roster=[
  {id:"jaguar",name:"Faísca",speed:65,skill:.99,paint:0x16d6ed,wheel:"split"},
  {id:"garra",name:"Vento",speed:60,skill:.88,paint:0xff920a,wheel:"mesh"},
] as const;
type Grid=ReturnType<typeof streetRaceCourse>["grid"];

/** Put the two rivals in the first row, ahead of the player's chase camera.
 * Offset from the tangent at the actual grid position, including on bends. */
export function gridRivals(sim:DriveSim,race:Race,course:Course,grid:Grid){
  const spread=Math.min(2.35,course.at(0).half*.5);
  return roster.map(({id,name,speed,skill,paint,wheel},i)=>{
    const lane=i===0?-1:1,pose=grid(0,lane),side=lane*spread;
    pose.x+=Math.cos(pose.yaw)*side;
    pose.z+=Math.sin(pose.yaw)*side;
    const base=cars.find(c=>c.id===id)!;
    const driver=sim.addCar({...base,topSpeed:speed},pose);
    const index=race.add(driver,name);
    sim.rivals.push(new Rival(driver,course,skill,i+4,{race,entrant:race.entrants[index],pose}));
    return {driver,paint,wheel};
  });
}

export function addStreetOpponents(scene:Scene,sim:DriveSim,race:Race,course:Course,grid:Grid){
  return gridRivals(sim,race,course,grid).map(({driver,paint,wheel})=>{
    const kit=buildProceduralCar(driver.spec,{paint,wheel});
    const view=new CarView(driver,kit,paint,false,paint);
    // These two models carry solid coachwork under the windows. Tint the glass to keep the paint from showing through.
    view.group.traverse(node=>{
      const mesh=node as Mesh;
      if(mesh.isMesh&&!Array.isArray(mesh.material)&&mesh.material.name==="glass_cabin"){
        mesh.material.transparent=false;
        mesh.material.opacity=1;
        mesh.material.depthWrite=true;
      }
    });
    view.group.name="Street rival · "+driver.spec.name;
    scene.add(view.group);
    return {driver,view,color:"#"+paint.toString(16).padStart(6,"0")};
  });
}
