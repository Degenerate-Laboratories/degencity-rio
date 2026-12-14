import type {CastPerson} from "../client/cast-person";
import {lidoSite,workplaceMark} from "../world/copa-workplaces";
import {evidenceNotes} from "./clues";
import {exhibit,exhibitStreet} from "./evidence-art";
import {threeLeads} from "./rival-places";
import type {CampaignState} from "./types";

// A new game's morning after the kidnapping: Nando's ride is a cutscene, and play opens over breakfast in Copacabana.
// The bar is Farol do Lido (client/interiors.ts), at a terrace table under its awning.
const table=workplaceMark(lidoSite,6.2,10.4,"Farol do Lido · breakfast table");
// Seated eye line, just above Léo’s chair. The terrace tables in interiors.ts
// have seats 72 cm either side of the centre, facing each other along local X.
const eye=workplaceMark(lidoSite,5.35,10.49,"Léo");
const across=workplaceMark(lidoSite,6.92,10.4,"Nando");
const seat=workplaceMark(lidoSite,4.75,10.4,"Farol do Lido · Copacabana");

/** Nando across the table with the food, there until Léo picks a lead. */
export function breakfastTable(){
  let nando:CastPerson|undefined;
  const exhibitSet=exhibitStreet([{at:table,yaw:lidoSite.yaw,height:()=>3.85,show:c=>!c.state.track&&!c.state.ending,build(){
    const e=exhibit();
    for(const x of [-.22,.22]){
      e.cylinder(0xf4efe6,x,.76,0,.13,.13,.015);e.oval(0xd9a04e,x,.8,.02,.08,.045,.06);
      e.cylinder(0xffffff,x,.8,-.2,.035,.028,.085);e.cylinder(0x3b2418,x,.844,-.2,.03,.03,.006);
    }
    e.cylinder(0xf08a1d,0,.84,.22,.045,.035,.17);
    nando=e.actor("nando",.72,0,-Math.PI/2);
    nando.pose="seat";nando.chair={clip:"dining"};
    return e;
  }}]);
  return {...exhibitSet,eye:{...eye,y:5.11},look:{...across,y:4.88},get nando(){return nando;}};
}

/** The campaign state at the breakfast table, with the courier's visor already in hand. */
export function atBreakfast(s:CampaignState){
  s.opening="routes";
  s.flags.copaBreakfast=true;s.flags.nandoRang=true;s.flags.ransomHeard=true;
  s.minutes=100;
  s.clues=["C2"];const notes=s.notes??={};notes.C2=evidenceNotes.C2;
  notes["Three leads"]=threeLeads;
  s.lastPlace={...seat,yaw:Math.atan2(table.x-seat.x,seat.z-table.z)};
  const kerb=workplaceMark(lidoSite,9,15,"kerb"),ahead=workplaceMark(lidoSite,8,14.97,"kerb");s.bikePlace={x:kerb.x,z:kerb.z,yaw:Math.atan2(ahead.x-kerb.x,kerb.z-ahead.z)};
  return s;
}

/** The table talk. Tomé's call and the visor play on the way over (ride-cut.ts). */
export function breakfast(say:(id:string,nando:boolean)=>void){
  for(const i of [1,2,3,4,5,7])say(`5.32.0${i}`,i!==3);
}
