import {bikeModels,proceduralModels} from "../gyms/driving/car-geometry";
export type BodyType="hatch"|"sedan"|"van"|"bus"|"bike"|WildType;
export interface TrafficPose {
  x:number; y:number; z:number; yaw:number; pitch:number; roll:number; steer:number; wheelAngle:number;
  type:BodyType; taxi:boolean; paint:number; braking:boolean; signal:number; badge:number;
  /** Roof lights of a responding vehicle: 0 dark, 1 and 2 the two sides in turn. */
  flash?:number; driverTaken?:boolean;
  /** The player-driven car is backing up: lights the white reverse lamps. AI traffic never sets it. */
  reversing?:boolean;
}
interface Body {
  length:number; width:number; radius:number; axles:number;
  /** Roof height and mass once a car has knocked it loose. Ordinary traffic is light next to the player's car. */
  height:number; mass:number;
  /** Wheel track of a body prepared by tools/cars, which comes as a body and one wheel. Without it the wheels stay on the body. */
  track?:number;
  /** The packed model this kind draws with, when that is not its own name. */
  model?:string;
}
// Supercars, a wedge pickup, lorries and the vehicles that only turn out when a system calls them.
// Measurements are the ones tools/cars/convert.py reports for each model.
const wild={
  rubi:{length:4.7,width:2.01,radius:.356,axles:2.629,track:1.541,height:1.15,mass:420},
  relampago:{length:4.06,width:1.73,radius:.329,axles:2.307,track:1.322,height:1.04,mass:360},
  cunha:{length:5.68,width:2.23,radius:.424,axles:3.702,track:1.869,height:1.81,mass:900},
  formula:{length:4.4,width:2.14,radius:.33,axles:2.884,track:1.737,height:.97,mass:260},
  vibora:{length:4.46,width:2.06,radius:.355,axles:2.607,track:1.553,height:1.22,mass:400},
  onca:{length:4.69,width:2.12,radius:.353,axles:2.711,track:1.706,height:1.36,mass:460},
  // The hero car, spawnable from the showroom. There is no low-poly wild/trovao.glb, so far off (past the detailed views)
  // it is drawn as the city sedan; driven or parked near it keeps its own GLB body (race-car.ts). Not in wildMix.
  trovao:{length:4.8,width:2.03,radius:.368,axles:2.698,track:1.685,height:1.16,mass:420,model:"sedan"},
  // Modelled in code, not from a GLB (src/gyms/driving/car-geometry.ts). prepared() excludes it so the traffic
  // renderer builds it procedurally instead of reaching for a wild/jaguar.glb that does not exist.
  jaguar:{length:4.64,width:1.95,radius:.345,axles:2.76,track:1.64,height:1.295,mass:460},
  // Code-modelled simplifications of the Jaguar template (car-geometry.ts), offered in the car shop. Not in wildMix:
  // they turn up only when the player spawns one, so prepared() builds them procedurally like the Jaguar.
  copa:{length:4.40,width:1.90,radius:.335,axles:2.616,track:1.60,height:1.26,mass:445},
  rua:{length:4.15,width:1.78,radius:.32,axles:2.468,track:1.50,height:1.24,mass:400},
  garra:{length:4.78,width:2.00,radius:.35,axles:2.843,track:1.68,height:1.33,mass:470},
  barca:{length:4.72,width:1.86,radius:.33,axles:2.82,track:1.60,height:1.40,mass:470},
  perua:{length:4.92,width:1.93,radius:.34,axles:2.96,track:1.64,height:1.85,mass:520},
  imperial:{length:4.45,width:1.82,radius:.34,axles:2.62,track:1.56,height:1.42,mass:475},
  ninho:{length:3.69,width:1.55,radius:.28,axles:2.36,track:1.30,height:1.43,mass:370},
  // Code-modelled motorbike (buildProceduralBike), spawned from the car shop. No track (two baked wheels).
  cavalaque:{length:2.9,width:0.78,radius:0.5,axles:2.15,height:1.22,mass:260},
  sombra:{length:2.45,width:0.84,radius:0.4,axles:1.9,height:1.14,mass:290},
  brasa:{length:4.76,width:1.87,radius:.343,axles:2.669,track:1.49,height:1.33,mass:440},
  mare:{length:5.0,width:2.28,radius:.379,axles:2.983,track:1.844,height:1.48,mass:480},
  cavalo:{length:6.0,width:2.92,radius:.55,axles:3.6,height:3.85,mass:7500},
  carreta:{length:16.5,width:2.84,radius:.55,axles:9.5,height:3.75,mass:16000},
  bau:{length:16.5,width:3.03,radius:.55,axles:9.5,height:4.08,mass:18000},
  viatura:{length:4.55,width:1.8,radius:.32,axles:2.67,height:1.45,mass:520,model:"sedan"},
  // ponytail: drawn as the city van in dark paint until the armoured pickup model is converted (tools/cars/sources.json, `blindado`).
  blindado:{length:4.8,width:1.88,radius:.34,axles:2.76,height:2,mass:4200,model:"van"},
  bombeiro:{length:8.0,width:3.24,radius:.5,axles:4.6,height:2.9,mass:12000},
  tanque:{length:9.0,width:3.87,radius:.5,axles:5.2,height:3.07,mass:45000},
} satisfies Record<string,Body>;
export type WildType=keyof typeof wild;
export const dimensions:Record<BodyType,Body>={
  hatch:{length:4.05,width:1.76,radius:.31,axles:2.40,height:1.45,mass:380},
  sedan:{length:4.55,width:1.8,radius:.32,axles:2.67,height:1.45,mass:420},
  van:{length:4.8,width:1.88,radius:.34,axles:2.76,height:2,mass:560},
  bus:{length:12.0,width:2.53,radius:.46,axles:6.75,height:3.1,mass:7000},
  bike:{length:2.1,width:.77,radius:.33,axles:1.45,height:1.1,mass:90},
  ...wild,
};
/** Roof height in metres above the road for any traffic or race vehicle id. */
export const vehicleHeight=(id:string)=>dimensions[id as BodyType]?.height??(id==="trovao"?1.16:1.3);
// The four city shells have opaque, unbroken glazing and no visible cabin.
// Skip the seated skin there, including the frame switching from a bike pose.
const opaqueCabins=new Set(["sedan","hatch","van","bus"]);
/** Driver seat offset relative to `car.pos` (0.5 m above road) for the `"sit"` clip so heads stay below the roof. */
export function driverSeat(id:string){
  if(id==="bike"||bikeModels.has(id))return {x:0,y:-.18,z:.1,enclosed:false};
  const roof=vehicleHeight(id);
  return {x:id==="formula"?0:-.32,y:Math.min(roof-.14,1.32)-1.72,z:.1,enclosed:opaqueCabins.has(dimensions[id as BodyType]?.model??id)};
}
/** Bodies that come from tools/cars rather than the city's own traffic models. A code-modelled body is neither. */
export const prepared=(type:BodyType)=>type in wild&&!dimensions[type].model&&!proceduralModels.has(type);
/** Never part of ordinary traffic. Police, fire and military turn out only when a system dispatches them. */
export const responders:readonly BodyType[]=["viatura","blindado","bombeiro","tanque"];
/** The wild share of ordinary traffic and how often each turns up. Lorries keep to through roads. */
export const wildMix:readonly [BodyType,number][]=[["brasa",2],["cunha",2],["onca",1.5],["mare",1.5],["rubi",1],["relampago",1],["vibora",1],["formula",.4],["cavalo",1.2],["carreta",1],["bau",1]];
export const lorry=(type:BodyType)=>type==="cavalo"||type==="carreta"||type==="bau";
const vans = [0xe2ded1, 0xe2ded1, 0xbec4c4, 0x789093, 0x274e66, 0x91634a, 0x77806b, 0x525860];
const paints=[0xa9b3bd,0xd7d9d5,0xdbd9ce,0x3a4250,0x813c39,0x526777,0xf0e8da,0x7f9792,0x204b71];
const loud=[0xd8121a,0xffb020,0x39e6ff,0x3ddc4a,0xff2d78,0xf2f4f8,0x111318,0x1b3fbf,0x8c1622];
const service:Partial<Record<BodyType,number>>={viatura:0xe9edf0,blindado:0x20262b,bombeiro:0xb3261e,tanque:0x4d5a3c,cunha:0xb9bec2};
export function trafficPaint(seed:number,type:BodyType,taxi:boolean) {
  if(taxi)return 0xf3ba23;
  if(service[type]!==undefined)return service[type]!;
  if(lorry(type))return vans[seed%vans.length];
  if(type in wild)return loud[seed%loud.length];
  if(type==="bus")return seed%4?0xe3e2d7:0xc3d4d8;
  if(type==="bike")return [0xb44532,0x354754,0x373938,0xddd2bc][seed%4];
  const palette = type === "van" ? vans : paints;
  return palette[seed % palette.length];
}
