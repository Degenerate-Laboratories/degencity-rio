import land from "./data/arcos.json";

// District Lapa uses the same east/south metre grid as the regional aqueduct survey.
const plazas=land.plazas.map(({ring})=>({ring,minX:Math.min(...ring.map(p=>p[0])),maxX:Math.max(...ring.map(p=>p[0])),
  minZ:Math.min(...ring.map(p=>p[1])),maxZ:Math.max(...ring.map(p=>p[1]))}));
export function inOpenPlaza(x:number,z:number,margin=0) {
  for(const p of plazas) {
    if(x<p.minX-margin||x>p.maxX+margin||z<p.minZ-margin||z>p.maxZ+margin)continue;
    let inside=false;
    for(let i=0,j=p.ring.length-1;i<p.ring.length;j=i++){
      const a=p.ring[j],b=p.ring[i],dx=b[0]-a[0],dz=b[1]-a[1];
      if((a[1]>z)!==(b[1]>z)&&x<a[0]+dx*(z-a[1])/dz)inside=!inside;
      if(margin>0) {
        const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
        if((x-a[0]-dx*t)**2+(z-a[1]-dz*t)**2<=margin*margin)return true;
      }
    }
    if(inside)return true;
  }
  return false;
}
