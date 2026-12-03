import {cableways} from "./regional-landscape-height";
import {region} from "./regional";

/** The landmark mesh, the moving cabins and the passenger camera use the same two mapped ways. */
export const cableSpans=cableways.map(way=>{
  const a=way.points[0],b=way.points[way.points.length-1];
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/length,uz=(b[1]-a[1])/length;
  const nx=-uz,nz=ux;
  function deck(p:number[]){
    let ground=region.terrainHeight(p[0],p[1])+3.4;
    for(const across of [-7,0,7])for(const along of [-10,0,10]){
      ground=Math.max(ground,region.terrainHeight(p[0]+nx*across+ux*along,p[1]+nz*across+uz*along)+.23);
    }
    return ground;
  }
  const fromY=deck(a),toY=deck(b),yaw=Math.atan2(ux,uz),heading=Math.atan2(ux,-uz);
  function cable(t:number,offset:number):[number,number,number]{
    return [a[0]+ux*length*t+nx*offset,fromY+(toY-fromY)*t+5.4-4*t*(1-t)*length*.042,
      a[1]+uz*length*t+nz*offset];
  }
  function cabin(t:number,offset=3.4){
    const [x,y,z]=cable(t,offset);return {x,y:y-5.4,z};
  }
  function stationDeck(x:number,z:number,r=0){
    for(const [i,p] of [a,b].entries()){
      const dx=x-p[0],dz=z-p[1];
      if(Math.abs(dx*ux+dz*uz)<=10.15-r&&Math.abs(dx*nx+dz*nz)<=7-r)return i===0?fromY:toY;
    }
  }
  return {id:way.id,a,b,length,nx,nz,ux,uz,yaw,heading,fromY,toY,cable,cabin,stationDeck};
});

export const mountainSpan=cableSpans.find(s=>s.id==="way/29189293")!;
export function mountainStationName(x:number,z:number){
  if(Math.abs(x-mountainSpan.a[0])<28&&Math.abs(z-mountainSpan.a[1])<28)return "Morro da Urca";
  if(Math.abs(x-mountainSpan.b[0])<28&&Math.abs(z-mountainSpan.b[1])<28)return "Pão de Açúcar";
}
let passengerProgress:number|undefined;
export function setBondinhoProgress(progress:number|undefined){passengerProgress=progress;}
export function bondinhoProgress(){return passengerProgress;}
