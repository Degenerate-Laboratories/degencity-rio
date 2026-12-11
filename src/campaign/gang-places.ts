// Os Marimbondos' compound on the Copacabana face of the Tabajaras (docs/GANG-ROUTE.md §3). World metres, +x east,
// +z south. Each set has its own frame (VenueKit, rival-boteco.ts style): local +x along the set, local +z out of it.
import type {CampaignState,Place} from "./types";
import {gangCompound} from "../world/geography";

export {gangCompound};
export type Frame={x:number;z:number;yaw:number};
/** A point in a set's frame, in world metres (the same turn as barMark in rival-places.ts). */
export function frameMark(f:Frame,x:number,z:number,name:string):Place{
  const c=Math.cos(f.yaw),s=Math.sin(f.yaw);
  return {x:f.x+x*c+z*s,z:f.z-x*s+z*c,name};
}
/** A heading (TrafficPose / controller yaw, forward = (sin, −cos)) that looks along a set's local +z. */
export const frameHeading=(f:Frame)=>Math.PI-f.yaw;

const {boca,quadra,casa}=gangCompound;
export const bocaFrame:Frame={x:boca.x,z:boca.z,yaw:boca.yaw};
export const quadraFrame:Frame={x:quadra.x,z:quadra.z,yaw:quadra.yaw};
export const casaFrame:Frame={x:casa.x,z:casa.z,yaw:casa.yaw};
/** Four storeys of bare brick: the pool laje's floor above the Casa's ground. */
export const casaRoof=12.4;

export const plumaDoor={x:-1088.2,z:7082.6,name:"Pluma Dourada · Rua Djalma Ulrich",arrivalHeading:-1.78};
/** Where the sedan waits after the sit-down: Rua Djalma Ulrich outside Pluma Dourada, nose to the Atlântica. */
export const plumaKerb={x:-1082,z:7074.8,yaw:1.8,name:"Pluma Dourada · kerb"};
export const quadraGate=frameMark(quadraFrame,4,-9.6,"Quadra · gate on the Ladeira");
/** Where the car pulls in: on the court inside the gate, nose along the road. */
export const quadraKerb={...frameMark(quadraFrame,7,-4.5,"Quadra · inside the gate"),yaw:-1.95};
export const casaGate={...frameMark(casaFrame,5.9,1,"Casa do Neblina · back gate"),arrivalHeading:-Math.PI/2};
export const lurdinha={x:-820,z:5640,name:"Tem de Tudo da Lurdinha"};
export const speedBump={x:-802.9,z:5645.6,name:"Ladeira dos Tabajaras · quebra-mola"};
/** The boca box: crossing it puts the car in the favela, and the police stop (GANG-ROUTE §6 G2). */
export const bocaBox={x:-808,z:5642,r:14};
/** The viatura held below the speed bump, facing uphill, lights on. */
export const viaturaStop={x:-796.5,z:5653.8,yaw:-.661};

/** G2: the guided line from the club to the quadra gate (Atlântica, Figueiredo de Magalhães, Joseph Bloch, Siqueira
 *  Campos, the Ladeira). The car only has to reach the boca box, then the gate. */
export const driveRoute:{x:number;z:number;name:string}[]=[
  {x:-1051,z:7070,name:"Pluma kerb"},
  {x:-564,z:6281,name:"Figueiredo corner"},
  {x:-1018,z:5700,name:"Joseph Bloch"},
  {x:-780,z:5698,name:"Ladeira foot"},
  {x:-879,z:5559,name:"Ladeira lower bend"},
  {x:quadraKerb.x,z:quadraKerb.z,name:"quadra gate"},
];
/** G3: from the quadra gate along the Ladeira, up stair 535846712 to the Casa's back gate. */
export const casaWalk:[number,number][]=[
  [quadraGate.x,quadraGate.z],[-1021,5487],[-1004,5496],[-981,5511],[-978,5508],[-955,5462],[-927,5407],[-933,5401],[casaGate.x,casaGate.z],
];
/** The back route (Neblina's way out): the Ladeira on the boca side up stair 535846707, a new beco west, then up
 *  stair 535846712 to the Casa's back gate. */
export const backRoute:[number,number][]=[[-932,5525],[-933,5492],[-955,5462],[-928,5407],[-938,5398]];

export const gangLead="Pluma Dourada, Av. Atlântica at Djalma Ulrich, before the band packs up. Nando says no.";
export const gangLeadName="Find Neblina";

export function nearCompound(x:number,z:number){
  return x>-1120&&x<-780&&z>5360&&z<5700;
}
export const gangActive=(s:CampaignState)=>s.track==="gang"&&!s.flags.gangClosed&&!s.ending;
