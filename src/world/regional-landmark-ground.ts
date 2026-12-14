import land from "./data/arcos.json";
type XY=readonly number[];
const squares=land.plazas.map(p=>({ring:p.ring,x0:Math.min(...p.ring.map(p=>p[0])),x1:Math.max(...p.ring.map(p=>p[0])),
  z0:Math.min(...p.ring.map(p=>p[1])),z1:Math.max(...p.ring.map(p=>p[1]))}));
function distance(x:number,z:number,a:XY,b:XY){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}
// The measured bases of the lower piers share a 10.5 m datum. Grade pedestrian
// paving to that level and blend smoothly into neighbouring public streets.
export function plazaGround(x:number,z:number,absoluteHeight:number,blend=26){
  if(x< -188||x>151||z< -498||z> -57)return absoluteHeight;
  let nearest=distance(x,z,land.centerline[0],land.centerline[1])-4;
  for(const s of squares){
    if(x<s.x0-28||x>s.x1+28||z<s.z0-28||z>s.z1+28)continue;
    let inside=false;
    for(let i=0,j=s.ring.length-1;i<s.ring.length;j=i++){
      const a=s.ring[i],b=s.ring[j];
      if((a[1]>z)!==(b[1]>z)&&x<a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]))inside=!inside;
      nearest=Math.min(nearest,distance(x,z,a,b));
    }
    if(inside)return 10.5;
  }
  const t=Math.max(0,Math.min(1,nearest/blend)),mix=t*t*(3-2*t);
  return 10.5*(1-mix)+absoluteHeight*mix;
}
