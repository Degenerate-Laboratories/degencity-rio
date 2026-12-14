import {mark} from "./coruja-set";
import {dopaSite,dopaPoint} from "../world/dopa-site";
import {raidMusterStreet} from "./place-names";
import type { CampaignState, Place } from "./types";

export const enum Step { Report, Search, Cell, Deal, Truck, ListenOne, ListenTwo, Phone, Choice, ReportBack, Muster, Convoy, Assault, Flight, Party, Betrayal }

export const policeStation: Place = { name: "DOPA · Posto 6", ...dopaPoint(0,0) };
export const stationDesk: Place = { name: "Ferraz’s desk", ...dopaPoint(-2,2.2), arrivalHeading:-dopaSite.yaw };
export const interview: Place = { name: "DOPA · sala de depoimento", ...dopaPoint(-2.25,-2.75), arrivalHeading:-dopaSite.yaw };
export const cell: Place = { name: "Holding cell", ...dopaPoint(2.8,-2), arrivalHeading:Math.PI-dopaSite.yaw };
export const stationExit: Place = { name: "DOPA · entrance", ...dopaPoint(0,6.4), arrivalHeading:-dopaSite.yaw };
// The raid column forms on Rua Gustavo Sampaio in Leme, at the foot of Babilônia: 1.26 km by road to the compound gate.
export const muster: Place = { name: raidMusterStreet+" · the raid column", x: 633, z: 5404 };
export const helicopterDoor: Place = {name:"DOPA helicopter · open side door",x:muster.x,z:muster.z+3.5};
export const policePad: Place = mark(27,-12,"Alto da Coruja helipad");

// Three wheels on the same terrace, with the tail clear of the annex.
export const policeTouchdown: Place = mark(30,-13,"Alto da Coruja · aircraft stand");

/** Traffic's initial fill can run before the helicopter or its stop points exist. */
export function aircraftStandOccupied(s:CampaignState|undefined,x:number,z:number){
  if(!s||s.flags.policeClosed||s.flags.convoyRiding)return false;
  return (s.steps.policeStep===Step.Muster||s.steps.policeStep===Step.Convoy) && Math.hypot(x-muster.x,z-muster.z)<13;
}

// Surveyed from the local avenue centerline. The march occupies the seaside
// promenade, outside the opposing carriageways. Distances are metres marched.
const avenue = [[-849,6610],[-867.2,6642],[-886,6674],[-903.5,6706],[-920.9,6738],
  [-936,6770],[-951.3,6802],[-965.4,6834],[-979.3,6866],[-992.6,6898],[-1005.5,6930],
  [-1018.2,6962],[-1029.1,6994],[-1038.5,7022.4]];
const length: number[] = [0];
for (let i = 1; i < avenue.length; i++) length.push(length[i-1] + Math.hypot(avenue[i][0]-avenue[i-1][0],avenue[i][1]-avenue[i-1][1]));
export const marchLength = length[length.length-1];

export function marchPosition(distance: number, lane = 0) {
  const d = Math.min(marchLength, Math.max(0, distance));
  let i = 1;
  while (i < length.length-1 && d > length[i]) i++;
  const [x,z] = avenue[i-1], segment = length[i]-length[i-1];
  const dx = (avenue[i][0]-x)/segment, dz = (avenue[i][1]-z)/segment;
  const along = d-length[i-1], side = 35.5 + lane;
  return { x: x+dx*along+dz*side, z: z+dz*along-dx*side, yaw: Math.atan2(dx,dz) };
}
export function post(name: string, distance: number, lane: number): Place {
  return { name, ...marchPosition(distance,lane) };
}
export const marchStart = post("Posto 4 · drum truck",35,2);
export const firstPost = post("The coconut cart",101,3.5);
export const secondPost = post("The kiosk delegates",230,3.5);
export const rally = post("Marcha Maré Cheia stage",marchLength-7,4);
export const supportVan = post("The organisers’ support van",marchLength-26,3.6);

/** The event occupies a strip of the promenade, clear of Atlântica's lanes. */
export const marchHalfWidth=5.4;
const promenade=length.map(d=>marchPosition(d,1));
export function marchCrossing(s:CampaignState|undefined,x:number,z:number,r:number){
  const step=s?.steps.policeStep;
  if(!s||s.opening!=="routes"||s.ending||s.flags.policeClosed||step===undefined||
    step<Step.Truck||step>Step.ReportBack||z<6600||z>7070||x< -1040||x> -790)return false;
  for(let i=1;i<promenade.length;i++){
    const a=promenade[i-1],b=promenade[i],dx=b.x-a.x,dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
    if((x-a.x-t*dx)**2+(z-a.z-t*dz)**2<(marchHalfWidth+r)**2)return true;
  }
  return false;
}
