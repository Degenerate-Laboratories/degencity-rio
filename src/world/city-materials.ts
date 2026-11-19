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
export const sidewalkTexture=()=>streetTexture("calcada");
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
