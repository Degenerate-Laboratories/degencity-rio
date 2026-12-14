// Shared by the playable campaign routes. Positions are city metres, as in the map.
import type { Scene } from "three/webgpu";
import type { WeaponId } from "../gyms/combat/weapons";
import type {WorldStage,EndingCutId as Ending} from "./ending-film";
import type {MixConvoy} from "../client/traffic-sound";
import type {Shout} from "../content/city-dialogue";
export type {EndingCutId as Ending} from "./ending-film";
export type Place = { x: number; z: number; name: string; arrivalHeading?: number };
export type RadioChannel = "POLICE" | "CORUJAS" | "MARIMBONDOS" | "AURÉLIO";
export type Point3 = {x:number;y:number;z:number};
export type Track = "police" | "rival" | "money" | "gang";
export type ShotAsset = () => "ready" | "loading" | "failed";
export type WeaponKit = {id:string;ammo:number;reserve:number}[];
export type ResidentState={x:number;z:number;yaw:number;health:number;sheltered:boolean};
export type RivalGuardState={key:string;x:number;y:number;z:number;yaw:number;health:number};
export type RivalRecovery = {campaign:Omit<CampaignState,"rivalRecovery">;cash:number;kit:WeaponKit};
export interface CampaignState {
  runId?: string;
  rivalRecovery?:{foot:RivalRecovery;last:RivalRecovery};
  raidRadio?:{who:string;text:string;channel:RadioChannel}[];
  opening: "bike" | "crash" | "briefing" | "routes";
  track?: Track;
  flags: Record<string, boolean>;
  steps: Record<string, number>;
  clues: string[];
  minutes: number; // elapsed game minutes from 06:12 Day 1
  ending?: Ending;
  decisions?: Record<string,string>;
  notes?: Record<string,string>;
  messages?: Record<string,{who:string;subject:string;lines:string[]}>;
  phone?: PhoneSave;
  bikePlace?: {x:number;z:number;yaw:number};
  lastPlace?: Place & {yaw:number};
  rivalPeople?:ResidentState[];
  rivalGuards?:RivalGuardState[];
}
export type PhoneText = {
  order:number; text:string; kind:"sent"|"text"|"voice"|"missed"|"note"; title?:string; source?:string; read?:boolean;
  reply?:{text:string; at:number};
};
export type PhoneSave = {order:number;threads:Record<string,PhoneText[]>;sources:Record<string,string>;waypoint?:Place};
export interface CampaignContext {
  state: CampaignState;
  readonly filmHour?:number;
  player: { x:number; z:number; mode:"foot"|"drive"; heading:number; speedKmh:number; canExit?:boolean };
  scene: Scene;
  readonly swim?:{swimming:boolean;underwater:boolean;breath:number};
  swell?(x?:number,z?:number):number;
  helm?(boat?:{pose:import("../world/boat-motion").BoatPose;drive(input:import("../world/boat-motion").BoatInput,dt:number):void}):void;
  marinePursuit?(active:boolean,screened?:boolean,stray?:()=>Point3|undefined):void;
  boatObstacles?():readonly import("../world/boat-motion").BoatFootprint[];
  ridingBike?():boolean;
  surfMeters?(spotted?:number,hull?:number):void;
  ground(x:number,z:number):number;
  raidInView?(feet:Point3):boolean;
  raidTargetHeight?():number;
  staticBox?(centre:{x:number;y:number;z:number},size:{x:number;y:number;z:number},yaw?:number): (()=>void)|undefined;
  cash():number;
  earn(amount:number):void;
  spend(amount:number):boolean;
  notice(text:string):void;
  say(speaker:string,text:string,channel?:RadioChannel):void;
  sayNow?(speaker:string,text:string):void;
  offerCall?(id:string,who:string,subject:string,...lines:string[]):void;
  cancelCall?(id:string):void;
  makeCall?(who:string,speak:()=>void):void;
  clue(id:string,note:string):void;
  finish(ending:Ending):void;
  choose(title:string,items:{label:string;pick():void}[],about:string,required?:boolean,decisionId?:string):void;
  readonly scenePending?:boolean;
  holdShot?(seconds:number):void;
  save():void;autosave?(label:string):void;
  travel(at:Place,yaw?:number,parkedBike?:CampaignState["bikePlace"]):void;
  carryPassenger?(at:{x:number;y:number;z:number},yaw:number):void;
  /** Sits Léo in a chair: the feet locked, the eyes at seated height, looking and the gun free. No argument stands him up. */
  seat?(at?:{x:number;y:number;z:number;yaw:number}):void;
  /** Hides the random street traffic, for a cutscene that stages its own. */
  hideTraffic?(hide:boolean):void;
  hurt?(amount:number):void;
  canBeCaptured?():boolean;
  recoverAtClinic?():void;
  recoverHealth?(amount:number):void;
  /** Raise the heat to this many stars; at the same level, the police see the player again (the clock that loses stars restarts). */
  wanted?(stars:number):void;
  clearHeat?():void;
  stars?():number;
  streetBlocked?(x:number,z:number,r:number,y?:number):boolean;
  arm?():void;
  armory?:{kit():WeaponKit;owns(id:WeaponId):boolean;grant(id:WeaponId,spareMagazines?:number):void;buyAmmo(id:WeaponId,mags:number):void;readonly firearm?:boolean;equip?(slot:number):void;draw?(id:WeaponId):void};
  /** Léo's health, 0 to 100. */
  health?():number;
  /** A blow lands on Léo: the view jolts and he grunts (the street brawler's hit, city-gun.ts struck). */
  struck?():void;
  shout?(at:Point3,kind:Shout,reach?:number):void;
  convoyAudio?:MixConvoy;
  /** A round or a blast into a figure: 200 damage unless `amount` is given. */
  blastPerson?(person:import("../client/cast-person").CastPerson,at:Point3,dir:Point3,amount?:number):void;
  /** Wipes the blood and debris rounds have left (a retry in place). */
  clearWounds?():void;
  /** Flash only. The ending mix already contains the report. */
  filmFlash?(at:Point3,liveAudio:boolean):void;
  soundEnabled?():boolean;
  raidTargets?:{eye:Point3;van:Point3;hit():void;officerHit?():Point3|undefined};
  /** One round from the door gun: where it landed and how many bystanders it hit. */
  mountedRound?(eye:Point3,direction:Point3,muzzle:Point3):(Point3&{bystanders:number})|undefined;
  raidOpening?(x:number,y:number,z:number):boolean;
  raidScenery?(origin:Point3,direction:Point3,limit:number):number|undefined;
  /** An explosion's sound and the street's reaction to it. `physical` also throws nearby street furniture and walkers. */
  blastFx?(at:Point3,physical:boolean):void;
  checkpointLoaded?(reason:string):void;
  incoming?(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number}):void;
  endShot?():void;
  compoundDog?:ShotAsset;
  shot(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},seconds:number,asset?:ShotAsset,sceneryOnly?:boolean):void;
  /** Queues a step between lines: a camera cut, a clip, a move. The next line waits until it calls done. */
  cue?(run:(done:()=>void)=>void):void;
  /** Queues an action clip from public/film/cutscenes/, or a card on black when src is empty. */
  clip?(src:string,text:string):void;
  /** Plays screenplay scenes `from` through `through` mid-campaign (the story bridge, main.ts), then calls done. */
  story?(from:string,through:string,done:()=>void,flags?:Record<string,string>):void;
  /** Says one screenplay line by id: its recorded clip and its subtitle. Returns its seconds, 0 when unknown. */
  voiceReady?(id:string):boolean;
  sayLine?(id:string,person?:import("../client/cast-person").CastPerson,channel?:"RADIO"|"MARIMBONDOS"):number;
  queueStoryLine?(id:string,person:()=>import("../client/cast-person").CastPerson|undefined):void;
  /** The car Léo is in, or undefined on foot. */
  car?():{x:number;y:number;z:number;yaw:number;speed:number;model:string}|undefined;
  /** A fresh car of `model` at a pose, with Léo at the wheel. `worn` gives it an ordinary commuter's tune. */
  spawnCar?(model:string,at:{x:number;z:number;yaw:number},paint:number,worn?:boolean):boolean;
  /** Puts the car Léo drives at a pose, stopped. */
  moveCar?(at:{x:number;z:number;yaw:number}):void;
  /** Vehicles a mission draws with the street traffic (chasers, a parked viatura). The mission owns the poses. */
  readonly roadVehicles?:import("../world/traffic-fleet").TrafficPose[];
}
export interface MissionAction {
  at: Place;
  label: string;
  radius?: number;
  /** In range but another physical action must happen before F is available. */
  prerequisite?:string;
  holdSeconds?:number;
  worldMarker?:boolean;
  /** An authored walk where the road network would lead through a wall. */
  footpath?:[number,number][];
  use(ctx:CampaignContext):void;
}
export interface MissionRoute {
  objective(ctx:CampaignContext): MissionAction | undefined;
  actions?(ctx:CampaignContext): MissionAction[];
  fired?(ctx:CampaignContext,from:{x:number;y:number;z:number}):void;
  update?(ctx:CampaignContext,dt:number):void;
  /** This route's ending, played in the world. */
  film?(ctx:CampaignContext):WorldStage;
  roadUsers?(out:{x:number;y:number;z:number}[]):void;
  blocks?(x:number,z:number,r:number,y?:number):boolean;
  heightAt?(x:number,z:number,from?:number):number|undefined;
  dispose?():void;
}
