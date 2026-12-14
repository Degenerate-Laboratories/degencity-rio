import {fieldLevel} from "./runways";

// Fictional stand boundaries, separate from the passenger terminal and its
// public roads. Coordinates are relative to each parked jet.
export const bases=[
  {kind:"brisa",x:696,z:1936,y:3.08,name:"Base Brisa"},
  {kind:"coral",x:1556,z:76,y:2.15,name:"Base Coral"},
] as const;
export const perimeter={west:-35,east:29,north:-48,south:21,entry:-3.31};
export function baseAt(x:number,z:number,padding=0){
  const {west,east,north,south}=perimeter;
  for(const b of bases)if(x>=b.x+west-padding&&x<=b.x+east+padding&&z>=b.z+north-padding&&z<=b.z+south+padding)return b;
}
export function baseArrival(site:typeof bases[number]){
  const x=site.x-56,z=site.z+perimeter.entry,yaw=Math.PI/2;
  return {x,z:z+1.8,yaw,bike:{x,z,yaw}};
}

// A player can walk through a fallen panel. Ambient walks and drive-through
// traffic must continue to treat the yards as private after that happens.
export const noCivilianWalks=(x:number,z:number)=>!!baseAt(x,z,1.25)||fieldLevel(x,z)!==undefined;

// The near and far city both need the same clearance around the new yards.
export function overlapsBase(ring:readonly (readonly [number,number])[]){
  for(const [x,z] of ring)if(baseAt(x,z,1))return true;
  return false;
}

export function baseNotice(x:number,z:number,driving:boolean,nearVehicle:boolean){
  const site=baseAt(x,z,26);
  if(!site)return;
  if(baseAt(x,z)){
    if(driving&&Math.hypot(site.x-x,site.z-z)<18)return "E · Get out and approach the jet on foot";
    return;
  }
  if(!driving&&nearVehicle)return "E · Ride · Ram the gate at 20 km/h or faster";
  return driving?"Ram the gate with a vehicle · 20 km/h":"Restricted base · A vehicle can break the fence";
}
