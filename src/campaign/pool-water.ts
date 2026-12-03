import * as T from "three/webgpu";
import {VenueKit,random} from "../world/venue-kit";
export function poolWater(k:VenueKit,x:number,y:number,z:number,w:number,d:number){
  const cv=document.createElement("canvas");cv.width=512;cv.height=256;
  const ctx=cv.getContext("2d")!,rand=random(470);
  const grad=ctx.createLinearGradient(0,0,300,250);grad.addColorStop(0,"#27636b");grad.addColorStop(.55,"#439a9e");grad.addColorStop(1,"#266e78");
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,256);
  for(let i=0;i<275;i++){let px=rand()*520-5,py=rand()*256;
    ctx.strokeStyle=i%3?"rgba(139,227,203,.31)":"rgba(26,92,106,.37)";ctx.lineWidth=.5+rand()*1.2;ctx.beginPath();ctx.moveTo(px,py);
    ctx.bezierCurveTo(px+7,py-2,px+14,py+3,px+11+rand()*22,py-1);ctx.stroke();}
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
  const plane=k.custom(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map,roughness:.30,metalness:.14}),x,y,z);
  plane.rotation.x=-Math.PI/2;
}
