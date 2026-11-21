import * as T from "three/webgpu";
import { streetTexture } from "./street-detail-materials";

const styles=["copa","lapa","brick","flamengo","turquoise","hollowBrick","salmon","shutter"] as const;
export const facadeTexture=(style:number)=>streetTexture(styles[style]);
export function roadTexture(){
  const texture=streetTexture("asphalt");
  // Street batches use roughly five metres per UV tile. Keep the visible aggregate at centimetre scale.
  texture.repeat.set(5,5);
  return texture;
}
/** Pedra portuguesa: small pale limestone setts with a lattice of black basalt bands, as on Rio's sidewalks.
 * One tile is 1.8 m, the pitch every sidewalk batch already uses. Drawn here, so it ships with no image. */
export function sidewalkTexture(){
  const size=512,stone=16,canvas=document.createElement("canvas");canvas.width=canvas.height=size;
  const c=canvas.getContext("2d")!;
  c.fillStyle="#8d877b";c.fillRect(0,0,size,size);
  let seed=7919;const rnd=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let j=0;j<size/stone;j++)for(let i=0;i<size/stone;i++){
    const x=i*stone,y=j*stone,across=(x+y+stone)%size,along=((x-y)%size+size)%size;
    // Two diagonal bands, one sett wide, cross once in every tile and make a diamond lattice across tiles.
    const dark=Math.min(across,size-across)<stone*.6||Math.min(along,size-along)<stone*.6;
    const shade=(dark?46:214)+Math.round((rnd()-.5)*(dark?22:30)),warm=dark?2:8;
    c.fillStyle=`rgb(${shade+warm},${shade+warm*.6},${shade-warm})`;
    const inset=1+rnd()*1.6,w=stone-inset-rnd()*1.4,h=stone-inset-rnd()*1.4;
    c.beginPath();c.roundRect(x+inset*.5+(rnd()-.5),y+inset*.5+(rnd()-.5),w,h,2.5);c.fill();
  }
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
  return texture;
}
export const waveTexture=()=>streetTexture("shore");

// Eight different two-pane apartment windows across one repeating strip. The
// world-space UV pitch keeps a 25-metre gallery from becoming one sheet of glass.
export function glazingTexture(){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=128;
  const c=canvas.getContext("2d")!;
  const rooms=["#798a88","#8e9790","#74878c","#989a8d","#748582","#899493","#78898c","#9b9c8e"];
  for(let i=0;i<8;i++){
    const x=i*64;
    const gradient=c.createLinearGradient(x,0,x+43,128);
    gradient.addColorStop(0,rooms[i]);gradient.addColorStop(.46,"#6b7d7b");gradient.addColorStop(1,"#506568");
    c.fillStyle=gradient;c.fillRect(x,0,64,128);
    if(i%3===0){
      c.fillStyle="#c5bda9";c.fillRect(x+3,4,27,84-i*5);
      c.fillStyle="#a29a8d";for(let y=7;y<84-i*5;y+=7)c.fillRect(x+3,y,27,2);
    }else if(i%3===1){
      c.fillStyle="#aba99a";c.beginPath();c.moveTo(x+35,3);c.lineTo(x+61,3);c.lineTo(x+61,114);c.lineTo(x+52,115);c.closePath();c.fill();
    }
    c.fillStyle="#414d4b"; c.fillRect(x,0,3,128);c.fillRect(x+31,0,2,128);
    c.fillStyle="#c0bdb1"; c.fillRect(x+3,0,1,128);c.fillRect(x+33,0,1,128);
  }
  c.fillStyle="#444e4b";c.fillRect(0,0,512,5);c.fillRect(0,123,512,5);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=T.RepeatWrapping;texture.anisotropy=4;return texture;
}
