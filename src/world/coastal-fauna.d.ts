import type { Group } from "three";
import type { Region } from "./regional";
export function createFauna(region:Region,native:boolean):{
  group:Group; update(dt:number,x:number,z:number):void; dispose():void;
};
