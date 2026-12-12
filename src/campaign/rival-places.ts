import type {CampaignState} from "./types";
import {tabajarasYard} from "../world/geography";

const fiveCrew=["crew-boteco","crew-motoboy","crew-flanelinha","sabia","luz"];
const sixCrew=[...fiveCrew,"dona-bete"];
const offDuty:readonly string[]=[];
export function crewAtVans(state?:CampaignState):readonly string[]{
  if(state?.track!=="rival"||state.steps.rival!==8||state.flags.rivalConvoy||state.flags.rivalClosed||state.ending)return offDuty;
  return state.flags.rivalSix?sixCrew:fiveCrew;
}

// World metres. The crew's yard is a terrace cut into the hill at the top hairpin of the Ladeira dos Tabajaras
// (world/geography.ts, tabajarasYard). The boteco stands at the back of the yard against the bank, its entrance
// facing east across the yard to the gate and the road.
export const aurelioBar={x:tabajarasYard.x-4.5,z:tabajarasYard.z,name:"Bar do Aurélio · Ladeira dos Tabajaras"};
/** The set's turn: three.js rotation.y of the boteco, whose plan has its entrance on local +z. */
export const barYaw=Math.PI/2;
/** A heading written for the set's first plan (entrance facing north, yaw π), turned to the set as it stands. */
export const barHeading=(yaw:number)=>yaw-(barYaw-Math.PI);
/** A point in the boteco's plan (rival-boteco.ts), in metres: x along the frontage, z out of the entrance, so
 *  negative z is indoors. */
export function barMark(x:number,z:number,name:string){
  const c=Math.cos(barYaw),s=Math.sin(barYaw);
  return {x:aurelioBar.x+x*c+z*s,z:aurelioBar.z-x*s+z*c,name};
}
export const barCounter=barMark(-1,-2.2,"Bar do Aurélio · balcão");
export const ledgerDesk=barMark(4,-3.2,"Bar do Aurélio · escritório");
export const barParking={...barMark(-5.8,4.15,"Ladeira dos Tabajaras · yard"),yaw:barHeading(1.95)};
/** The rival lead's directions, shared by the opening's notes and the lead's card. */
export const rivalLead="Find Seu Aurélio at his bar at the top of the Ladeira dos Tabajaras.";
export const threeLeads="I saved the police, paid work and Neblina in Maps. Open your phone with P and tap Maps, or press M. Tap a lead and follow the gold line. You can switch without losing your progress.";
export function nearBoteco(x:number,z:number){
  return Math.hypot(x-aurelioBar.x,z-aurelioBar.z)<9;
}
