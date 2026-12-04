import survey from "./data/marina-ground.json";

export const marinaShore = survey;
export const quayHeight = 1.4; // Local metres. The marina world origin is 5 cm above chart datum.
export const dockHeight = .47;
export const yachtDeckHeight = 1.35;
export const charterBerth = survey.berth;

export function berthPoint(x:number,z:number) {
  const {x:ox,z:oz,yaw}=charterBerth;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {x:ox+c*x+s*z,z:oz-s*x+c*z};
}

export function berthLocal(x:number,z:number) {
  const dx=x-charterBerth.x,dz=z-charterBerth.z;
  const c=Math.cos(charterBerth.yaw),s=Math.sin(charterBerth.yaw);
  return {x:c*dx-s*dz,z:s*dx+c*dz};
}

export const quayBollards:{x:number;z:number;yaw:number}[]=[];
for(const [ax,az,bx,bz,nx,nz,quay] of survey.banks){
  if(!quay)continue;
  const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);
  for(let s=5;s+3<length;s+=13) {
    const x=ax+dx*s/length-nx*.78,z=az+dz*s/length-nz*.78;
    const near=berthLocal(x,z);
    if(Math.abs(near.x)<6 && Math.abs(near.z)<9)continue;
    if(survey.gangways.some(([gx,gz])=>Math.hypot(x-gx,z-gz)<2.5))continue;
    quayBollards.push({x,z,yaw:Math.atan2(dx,dz)});
  }
}

export function marinaQuayBlocks(x:number,z:number,r:number) {
  for(const [bx,bz,nx,nz] of survey.furniture){
    const dx=x-bx,dz=z-bz;
    const side=dx*nz-dz*nx,forward=dx*nx+dz*nz;
    if(Math.abs(side)<1.02+r && Math.abs(forward)<.29+r)return true;
  }
  return quayBollards.some(b=>(b.x-x)**2+(b.z-z)**2<(.25+r)**2);
}

const gangways=survey.gangways.map(([ax,az,bx,bz])=>{
  const dx=bx-ax,dz=bz-az;
  return {ax,az,dx,dz,length:Math.hypot(dx,dz)};
});
export const gangwayHalfWidth=.75;
export function publicRampHeight(x:number,z:number) {
  for(const {ax,az,dx,dz,length} of gangways) {
    const px=x-ax,pz=z-az;
    const at=(px*dx+pz*dz)/(length*length);
    if(at>=-1e-8 && at<=1+1e-8 && Math.abs(px*dz-pz*dx)<=gangwayHalfWidth*length)
      return quayHeight+(dockHeight-quayHeight)*at;
  }
}

export function marinaBankDistance(x:number,z:number) {
  let near=Infinity;
  for(const [ax,az,bx,bz] of survey.banks){
    const dx=bx-ax,dz=bz-az;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    near=Math.min(near,(x-ax-t*dx)**2+(z-az-t*dz)**2);
  }
  return Math.sqrt(near);
}

export function marinaLandHeight(x:number,z:number,relief:number) {
  // Reclaimed park streets and quay aprons meet one deck elevation. Allow the
  // surveyed relief back inland, capped at a plausible approach grade.
  const run=Math.max(0,marinaBankDistance(x,z)-7);
  return quayHeight+Math.min(Math.max(0,relief)*.42,run*.043,8.5);
}
