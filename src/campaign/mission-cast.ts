import type {CastSkin} from "../client/street-actor";
import {G4} from "./gang-bucket";
import {G5} from "./gang-boat";
import {G6} from "./gang-baile";
import {G8} from "./gang-convoy";
import {rivalMission} from "./rival-climb";
import type {CampaignState} from "./types";

type Plan={label:string;first:readonly CastSkin[];idle:readonly CastSkin[]};
const plan=(label:string,first:readonly CastSkin[],idle:readonly CastSkin[]):Plan=>({label,first,idle});

const corujas=["coruja-rider","coruja-young","coruja-big","coruja-lieutenant"];
const standoff=[["leo",true],["tome",true],["luana",true]] as const;
const police=plan("police-raid",["police-1","police-2"],["ferraz","chief",...corujas,...standoff]);
const rival=plan("aurelio-raid",["aurelio","crew-boteco"],["crew-motoboy","crew-flanelinha","sabia","luz",...corujas,...standoff]);

const drive=plan("gang-drive",["carol","passista-gold"],[["carol",true],["passista-gold",true],"coruja-rider","leo"]);
const table=["davi-19","carol","passista-gold","gilvan-30","serginho","local-flanelinha"] as const;
const setup=[["davi-19",true],["leo",true],["carol",true],["passista-gold",true],"serginho","gilvan-30","local-flanelinha"] as const;
const bucketWait=plan("gang-bucket-wait",[],setup);
const bucketSetup=plan("gang-bucket",setup.slice(0,4),[...setup.slice(4),...table]);
const liveBucket=plan("gang-bucket-live",[],table);
const boat=plan("gang-boat",["davi-19","gilvan-60","bikini-arpoador"],["faisca","bikini-copacabana","bikini-leme","city-office","rafa"]);
const boatWait=plan("gang-boat-wait",[],boat.first);
const escape=plan("gang-escape",[],[["davi-19",true],["carol",true],["passista-gold",true],"serginho","leo"]);
const party=plan("gang-party",[["leo",true],["gilvan-30",true]],["protester-masked","local-flanelinha",...table]);
const baile=plan("gang-baile",[],table);
const batismo=plan("gang-batismo",["gilvan-30","serginho"],["protester-masked","local-flanelinha","leo"]);
const hospital=plan("gang-hospital",["leo"],[["davi-19",true],["gilvan-30",true],"carol","serginho"]);
const convoy=plan("gang-raid",["davi-19","gilvan-30"],["carol","passista-gold","serginho",...corujas,"protester-masked","city-student"]);
const yard=plan("gang-yard",[],[...corujas,"davi-19","gilvan-30","serginho",...standoff]);

/** Pack only the opening cast before handing over the scene. Later figures can download during idle time. */
export function missionCast(s?:CampaignState):Plan|undefined{
  if(!s||s.ending)return;
  if(s.track==="police"&&(s.steps.raidCheckpoint||s.flags.convoyRiding||s.flags.policeAssault))return police;
  if(s.track==="rival"&&rivalMission(s))return rival;
  if(s.track!=="gang")return;
  const step=s.steps.gang??0;
  if(step>=G8.gate)return yard;
  if(step>=G8.convoy)return convoy;
  if(step>=G6.hospital)return hospital;
  if(step>=G6.batismo)return batismo;
  if(step>=G6.baile)return baile;
  if(step>=G6.golden)return party;
  if(step>=G5.escape)return escape;
  if(step>=G5.ride)return boat;
  if(step===G4.done)return boatWait;
  if(step===G4.branch||step===G4.scene)return bucketSetup;
  if(step===G4.window)return liveBucket;
  if(step===G4.wait)return bucketWait;
  if(step>=2)return drive;
}
