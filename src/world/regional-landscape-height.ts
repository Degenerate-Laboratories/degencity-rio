import survey from "./data/regional-landforms.json";
import stations from "./data/cableway-ground.json";

type Grid = typeof survey.patches[number];
const clamp = (v:number,min=0,max=1) => Math.max(min,Math.min(max,v));
export const landscapeBounds=survey.bounds;
export const peaks=survey.peaks;
export const cableways=survey.cableways;

function bilinear(g:Grid,x:number,z:number){
  const u=clamp((x-g.x)/g.stride,0,g.width-1.000001);
  const v=clamp((z-g.z)/g.stride,0,g.height-1.000001);
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*g.width+i;
  const h=g.values;
  return ((1-a)*h[k]+a*h[k+1])*(1-b)+((1-a)*h[k+g.width]+a*h[k+g.width+1])*b;
}

/** Municipal bare-earth survey at the two mountain stations, joined over 40 m. */
export function cablewayGround(x:number,z:number,base:number){
  for(const g of stations){
    const edge=Math.min(x-g.x,z-g.z,g.x+(g.width-1)*g.stride-x,g.z+(g.height-1)*g.stride-z);
    if(edge<=0)continue;
    const t=Math.min(1,edge/40);
    return base+(bilinear(g,x,z)-base)*t*t*(3-2*t);
  }
  return base;
}

/** Blend the mountain survey only above the built-up valley floor. */
export function mountainHeight(x:number,z:number,base:number){
  if(base<=35)return base;
  for(const g of survey.patches){
    const edge=Math.min(x-g.x,z-g.z,g.x+(g.width-1)*g.stride-x,g.z+(g.height-1)*g.stride-z);
    if(edge<0)continue;
    const amount=clamp(edge/80)*clamp((base-35)/48);
    return cablewayGround(x,z,base+(bilinear(g,x,z)-base)*amount);
  }
  return base;
}
