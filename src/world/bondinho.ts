import {cableways} from "./regional-landscape-height";
import {islandFront,stationPath,stationKerb,stationLanding} from "./praia-vermelha";
import {insideShape,type Point} from "./geography";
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
  // Local +z faces out of the terminal. The centre island and two outer aprons
  // leave clear wells for the cabins. Behind them a ramp meets the surveyed hill.
  const terminals=[a,b].map((p,i)=>{
    const face=i===0?1:-1,height=i===0?fromY:toY;
    const point=(x:number,z:number):[number,number]=>[p[0]+face*(uz*x+ux*z),p[1]+face*(-ux*x+uz*z)];
    const ground=(x:number,z:number)=>region.terrainHeight(...point(x,z))-height;
    const rampSections=[-10,-12,-14,-16,-18,-20,-22,-23];
    const levels=rampSections.map(z=>Math.max(...[-2.4,-1.2,0,1.2,2.4].map(x=>ground(x,z)))+.35);
    levels[0]=0;
    function ramp(z:number){
      const d=Math.min(13,Math.max(0,-10-z)),i=Math.min(6,Math.floor(d/2));
      const t=(d-2*i)/(i===6?1:2);
      return levels[i]+(levels[i+1]-levels[i])*t;
    }
    return {p,height,yaw:yaw+(i?Math.PI:0),face,point,ground,ramp,rampSections};
  });
  function stationDeck(x:number,z:number,r=0){
    for(const e of terminals){
      const dx=x-e.p[0],dz=z-e.p[1],along=(dx*ux+dz*uz)*e.face,across=Math.abs(dx*uz-dz*ux);
      if(along < -10+r && along>=-23+r && across<=2.4-r)return e.height+e.ramp(along);
      if(across>7-r||along < -10+r||along>islandFront-r)continue;
      if(along<=-3.05-r||across<=1.53-r||across>=5.27+r)return e.height;
    }
  }
  return {id:way.id,a,b,length,nx,nz,ux,uz,yaw,heading,fromY,toY,cable,cabin,terminals,stationDeck};
});

export const mountainSpan=cableSpans.find(s=>s.id==="way/29189293")!;
const baseSpan=cableSpans.find(s=>s.id==="way/29189291")!;
const [startX,startZ]=stationPath;
// The stair meets the full width of the boarding island at its front edge.
const dx=stationLanding[0]-startX,dz=stationLanding[1]-startZ;
const length=Math.hypot(dx,dz),ux=dx/length,uz=dz/length,width=3.06;
const lower=region.terrainHeight(startX,startZ)+.09,upper=baseSpan.fromY;
const riseLength=length-2.7,count=Math.ceil((upper-lower)/.17),run=riseLength/count;
const sideX=-baseSpan.uz,sideZ=baseSpan.ux,det=sideX*uz-sideZ*ux;
export const stationStair={startX,startZ,ux,uz,width,lower,upper,length,riseLength,count,run,sideX,sideZ};
export function baseStationHeight(x:number,z:number){
  if(Math.abs(x-baseSpan.a[0])>24||Math.abs(z-baseSpan.a[1])>25)return;
  const along=((z-startZ)*sideX-(x-startX)*sideZ)/det;
  const side=((x-startX)*uz-(z-startZ)*ux)/det;
  // Let the level landing share its last millimetre with the island across the two coordinate frames.
  if(along>=0&&along<=length+.001&&Math.abs(side)<=width/2)
    return lower+(upper-lower)*Math.min(count,1+Math.floor(along/run))/count;
  return baseSpan.stationDeck(x,z);
}
export const atStationEntrance=(x:number,z:number)=>Math.hypot(x-stationKerb[0],z-stationKerb[1])<18 || baseStationHeight(x,z)!==undefined;
export function mountainStationName(x:number,z:number){
  if(atStationEntrance(x,z))return "Bondinho · Praia Vermelha, Urca";
  if(Math.hypot(x-baseSpan.b[0],z-baseSpan.b[1])<28)return "Morro da Urca";
  if(Math.abs(x-mountainSpan.a[0])<28&&Math.abs(z-mountainSpan.a[1])<28)return "Morro da Urca";
  if(Math.abs(x-mountainSpan.b[0])<28&&Math.abs(z-mountainSpan.b[1])<28)return "Pão de Açúcar";
}
let passengerProgress:number|undefined;
export function setBondinhoProgress(progress:number|undefined){passengerProgress=progress;}
export function bondinhoProgress(){return passengerProgress;}

// Interior points in the four mapped terminal buildings. The distant massing file
// retains polygon rings but omits way IDs, so both levels use the same replacement.
const stationBuildings:Point[]=[[1234,4494],[1432,4044],[1598,3969],[2304,3797]];
export function replacesStationBuilding(ring:Point[]){
  return stationBuildings.some(([x,z])=>Math.abs(ring[0][0]-x)<50 && Math.abs(ring[0][1]-z)<50 && insideShape(x,z,[ring]));
}
