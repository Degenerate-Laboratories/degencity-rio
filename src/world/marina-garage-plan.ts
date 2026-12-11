// Surveyed marina service building way/433148033/0. The use and shutter are fictional.
export const marinaGarage={
  id:"way/433148033/0",x:679.2,z:719.82,y:1.72,yaw:.636,w:6.92,d:11.66,
  doorWidth:3.8,doorHeight:2.68,height:3.4,
};
const sin=Math.sin(marinaGarage.yaw),cos=Math.cos(marinaGarage.yaw);
export function garagePoint(x:number,z:number){
  return {x:marinaGarage.x+cos*x+sin*z,z:marinaGarage.z-sin*x+cos*z};
}
export function garageLocal(x:number,z:number){
  const dx=x-marinaGarage.x,dz=z-marinaGarage.z;
  return {x:dx*cos-dz*sin,z:dx*sin+dz*cos};
}
