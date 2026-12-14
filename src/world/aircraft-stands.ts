import {bases} from "./base-zones";
import {region} from "./regional";
import {airlineStand} from "./venue-airport";
import type {AircraftKind} from "./sandbox-aircraft";

type Point={x:number;z:number};
export type Stand=Point & {kind:AircraftKind;y:number;name:string};
const terminal=region.offset("airport");
export const sites:Stand[]=[
  ...bases,
  {kind:"azul",x:terminal.x+airlineStand.x,z:terminal.z+airlineStand.z,y:2.68,name:"Santos Dumont"},
];
export const planeName=(s:Stand)=>s.kind==="azul"?"Maré 71":"Arara "+(s.kind==="brisa"?"06":"23 DOPA");
export const boardingPoint=(s:Stand)=>s.kind==="azul"?{x:s.x-6.9,z:s.z-9.34}:{x:s.x-2.42,z:s.z-3.31};
export const airfieldStops=()=>sites.map(s=>({...boardingPoint(s),name:s.name+" · "+planeName(s)}));
export const policeJet=airfieldStops()[sites.findIndex(s=>s.kind==="coral")];
