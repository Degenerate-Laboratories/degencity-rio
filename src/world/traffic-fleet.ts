export type BodyType="hatch"|"sedan"|"van"|"bus"|"bike";
export interface TrafficPose {
  x:number; y:number; z:number; yaw:number; pitch:number; roll:number; steer:number; wheelAngle:number;
  type:BodyType; taxi:boolean; paint:number; braking:boolean; signal:number; badge:number;
}
export const dimensions={
  hatch:{length:4.05,width:1.76,radius:.31,axles:2.40},
  sedan:{length:4.55,width:1.8,radius:.32,axles:2.67},
  van:{length:4.8,width:1.88,radius:.34,axles:2.76},
  bus:{length:12.0,width:2.53,radius:.46,axles:6.75},
  bike:{length:2.1,width:.77,radius:.33,axles:1.45},
};
const vans = [0xe2ded1, 0xe2ded1, 0xbec4c4, 0x789093, 0x274e66, 0x91634a, 0x77806b, 0x525860];
const paints=[0xa9b3bd,0xd7d9d5,0xdbd9ce,0x3a4250,0x813c39,0x526777,0xf0e8da,0x7f9792,0x204b71];
export function trafficPaint(seed:number,type:BodyType,taxi:boolean) {
  if(taxi)return 0xf3ba23;
  if(type==="bus")return seed%4?0xe3e2d7:0xc3d4d8;
  if(type==="bike")return [0xb44532,0x354754,0x373938,0xddd2bc][seed%4];
  const palette = type === "van" ? vans : paints;
  return palette[seed % palette.length];
}
