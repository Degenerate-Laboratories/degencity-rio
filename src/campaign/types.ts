// Shared by the playable campaign routes. Positions are city metres, as in the map.
import type { Scene } from "three/webgpu";
export type Place = { x: number; z: number; name: string };
export type Ending = "Fetch" | "The Yacht" | "The Chair" | "The Courier";
export type Track = "police" | "rival" | "money";
export interface CampaignState {
  opening: "bike" | "crash" | "briefing" | "routes";
  track?: Track;
  flags: Record<string, boolean>;
  steps: Record<string, number>;
  clues: string[];
  minutes: number; // elapsed game minutes from 06:12 Day 1
  ending?: Ending;
}
export interface CampaignContext {
  state: CampaignState;
  player: { x:number; z:number; mode:"foot"|"drive"; heading:number; speedKmh:number };
  scene: Scene;
  ground(x:number,z:number):number;
  cash():number;
  earn(amount:number):void;
  spend(amount:number):boolean;
  say(speaker:string,text:string):void;
  clue(id:string,note:string):void;
  finish(ending:Ending):void;
  save():void;
}
export interface MissionAction {
  at: Place;
  label: string;
  radius?: number;
  use(ctx:CampaignContext):void;
}
export interface MissionRoute {
  objective(ctx:CampaignContext): MissionAction | undefined;
  actions?(ctx:CampaignContext): MissionAction[];
  update?(ctx:CampaignContext,dt:number):void;
  dispose?():void;
}
