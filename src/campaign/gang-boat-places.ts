export const sand={x:-982,z:7050,name:"Sorriso · Posto 5"};
export const surf={x:-939,z:7050,name:"Wait past the breakers",arrivalHeading:-Math.PI/2};
export const offshore={x:-915,z:7040,name:"Peixe’s boat"};
export const colony={x:-1046,z:7480,name:"Blue boats · Posto 6"};
export const landing={x:-1010,z:7480,name:"Run the boat onto the sand"};
export const departure={x:-1004,z:7480,name:"Peixe’s boat · Posto 6"};
export const approach=[{x:-975,z:7420},{x:-920,z:7100},offshore];

export const patrolSpawns=[
  {x:offshore.x+68,z:offshore.z-64},
  {x:offshore.x+24,z:offshore.z+151},
];
export const patrolVolleyInterval=2.2;
export const patrolGrace=5;
export function patrolFlank(patrol:{x:number;z:number},skiff:{x:number;z:number},lane:number){
  const close=Math.hypot(patrol.x-skiff.x,patrol.z-skiff.z)<21;
  return close
    ?{at:{x:patrol.x+55,z:patrol.z},speed:13}
    :{at:{x:skiff.x+(lane===0?39:17),z:skiff.z+(lane===0?-24:47)},speed:21};
}
export function patrolVolleyDamage(distance:number){
  return distance<32?8:distance<93?5:0;
}

export function surfaceExposure(toBreakers:number,toSorriso:number,toWaterline:number){
  if(toSorriso<32&&toWaterline<20)return .32;
  return toBreakers<11?.11:0;
}
