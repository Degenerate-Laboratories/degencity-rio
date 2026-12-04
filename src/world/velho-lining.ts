import * as T from "three/webgpu";
import {random} from "./venue-kit";

// One eight-metre bay. The low courses pick up tyre spray, and water streaks
// start at the joints in the concrete above the ceramic lining.
export function velhoWallMaterial(){
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=720;
  const g=canvas.getContext("2d")!,rng=random(14520257);
  g.fillStyle="#625f56";g.fillRect(0,0,1024,720);
  const top=288;
  for(let row=0;row<12;row++)for(let col=-1;col<22;col++){
    const x=col*48+(row%2)*24,y=top+row*36,value=Math.floor(rng()*16);
    g.fillStyle=row===1||row===2?`rgb(${76+value},${97+value},${89+value})`:
      `rgb(${176+value},${174+value},${153+value})`;
    g.fillRect(x,y,46.7,34.7);
    g.fillStyle="rgba(247,241,217,.32)";g.fillRect(x+1,y+.5,44,1.5);
  }
  g.fillStyle="#403f38";g.fillRect(0,0,3,top);g.fillRect(512,0,3,top);
  for(let i=0;i<660;i++){
    const x=rng()*1024,y=rng()*top;
    g.fillStyle="rgba(32,32,26,.06)";g.fillRect(x,y,1+rng()*11,6+rng()*85);
  }
  for(let i=0;i<90;i++){
    const x=rng()*1024,y=top-5-rng()*18,h=12+rng()*139;
    const stain=g.createLinearGradient(0,y,0,y+h);stain.addColorStop(0,"rgba(61,53,36,.26)");stain.addColorStop(1,"rgba(64,54,37,0)");
    g.fillStyle=stain;g.fillRect(x,y,1+rng()*7,h);
  }
  const spray=g.createLinearGradient(0,555,0,720);spray.addColorStop(0,"transparent");spray.addColorStop(1,"rgba(32,34,28,.68)");
  g.fillStyle=spray;g.fillRect(0,555,1024,165);
  for(let i=0;i<3000;i++){
    const y=720-rng()**2*119;
    g.fillStyle="rgba(58,52,41,.21)";g.fillRect(rng()*1024,y,1+rng()*3,1+rng()*2);
  }
  const pool=g.createRadialGradient(512,140,20,512,140,525);
  pool.addColorStop(0,"rgba(255,237,185,.20)");pool.addColorStop(1,"rgba(14,19,19,.23)");
  g.fillStyle=pool;g.fillRect(0,0,1024,720);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.anisotropy=8;
  return new T.MeshBasicMaterial({map,side:T.DoubleSide});
}
