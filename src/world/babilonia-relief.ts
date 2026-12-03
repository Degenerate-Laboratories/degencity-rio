import grid from "./data/babilonia-relief.json";

const bytes=Uint8Array.from(atob(grid.decimetres),c=>c.charCodeAt(0));
const heights=new Int16Array(bytes.buffer);
const clearance=atob(grid.clearance);
const right=grid.x+(grid.width-1)*grid.stride, bottom=grid.z+(grid.height-1)*grid.stride;
const rawScale=typeof location==="undefined"?null:new URLSearchParams(location.search).get("reliefScale");
const requested=rawScale?.trim()?Number(rawScale):1;
const scale=Number.isFinite(requested)?Math.min(1.25,Math.max(.75,requested)):1;

export function inBabiloniaSurvey(x:number,z:number){
  return x>grid.x&&x<right&&z>grid.z&&z<bottom;
}

/** 2019 IPP bare-earth LiDAR resampled to 8 m. A 64 m feather joins the older survey.
 * Review exaggeration scales relief above 120 m and fades out beside mapped buildings and roads. */
export function babiloniaGround(x:number,z:number,previous:number){
  if(!inBabiloniaSurvey(x,z))return previous;
  const u=(x-grid.x)/grid.stride,v=(z-grid.z)/grid.stride,i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;
  const a=j*grid.width+i,b=a+grid.width,w0=(1-f)*(1-g),w1=f*(1-g),w2=(1-f)*g,w3=f*g;
  if(heights[a]===-32768||heights[a+1]===-32768||heights[b]===-32768||heights[b+1]===-32768)return previous;
  let measured=(heights[a]*w0+heights[a+1]*w1+heights[b]*w2+heights[b+1]*w3)*.1;
  if(scale!==1&&measured>120){
    const free=(clearance.charCodeAt(a)*w0+clearance.charCodeAt(a+1)*w1+
      clearance.charCodeAt(b)*w2+clearance.charCodeAt(b+1)*w3)/255;
    measured+=(measured-120)*(scale-1)*free;
  }
  const t=Math.min(1,Math.min(x-grid.x,z-grid.z,right-x,bottom-z)/64);
  return previous+(measured-previous)*t*t*(3-2*t);
}
