import type {CastSkin} from "../client/street-actor";
import {G4} from "./gang-bucket";
import {G5} from "./gang-boat";
import {G6} from "./gang-baile";
import {G8} from "./gang-convoy";
import {rivalMission} from "./rival-climb";
import type {CampaignState} from "./types";

const corujas=["coruja-rider","coruja-young","coruja-big","coruja-lieutenant"];
const standoff=[["leo",true],["tome",true],["luana",true]] as const;
const marimbondos=["davi-19","carol","passista-gold","gilvan-30","serginho"];
const precinct=["police-1","police-2","ferraz","chief"];
const aurelioCrew=["aurelio","crew-boteco","crew-motoboy","crew-flanelinha","sabia","luz"];

/** Combat archetypes and named cast shared by a mission's entry and recovery points. */
export function missionCast(s?:CampaignState):{label:string;skins:readonly CastSkin[]}|undefined{
  if(!s||s.ending)return;
  if(s.track==="police"&&(s.steps.raidCheckpoint||s.flags.convoyRiding||s.flags.policeAssault)){
    return {label:"police-raid",skins:[...precinct,...corujas,...standoff]};
  }
  if(s.track==="rival"&&rivalMission(s)){
    return {label:"aurelio-raid",skins:[...aurelioCrew,...corujas,...standoff]};
  }
  if(s.track!=="gang")return;
  const step=s.steps.gang??0;
  if(step>=G8.kerb)return {label:"gang-raid",skins:[...marimbondos,...corujas,...standoff,"protester-masked","city-student"]};
  if(step>=G6.golden)return {label:"gang-baile",skins:[...marimbondos,"leo"]};
  if(step>=G5.ride)return {label:"gang-boat",skins:["davi-19",["passista-gold",true],"gilvan-60","faisca","bia","joana","serginho","leo"]};
  if(step>=G4.wait)return {label:"gang-bucket",skins:[...marimbondos,"local-flanelinha"]};
  if(step>=2)return {label:"gang-drive",skins:[["carol",true],["passista-gold",true],"carol","passista-gold","coruja-rider","leo"]};
}
