import type {WeaponId} from "../gyms/combat/weapons";

/** What the gun shop sells, under its own names. Ammunition is two magazines for about an eighth of the price. */
export const stock:{id:WeaponId;name:string;price:number}[]=[
  {id:"knife",name:"Kitchen Knife",price:120},{id:"sidearm",name:".40 Sentinel Pistol",price:400},
  {id:"compact",name:"Mosquito SMG",price:1200},{id:"pump",name:"Thunder Shotgun",price:1800},
  {id:"carbine",name:"Patrol Rifle",price:3500},{id:"marksman",name:"Long Rifle",price:5000},
  {id:"launcher",name:"Rocket Launcher",price:12000},
];
export const ammoPrice=(price:number)=>Math.round(price*.012)*10;
