// Optional opening cleanup. Preserve one visible mesh per prop, including top and side faces.
import * as T from "three/webgpu";
import {picture} from "./casa-kit";

/** Screen-printed lid, folded side flaps and finger cutout on a single carton. */
export function pizzaCarton(){
  const geo=new T.BoxGeometry(.36,.045,.36);
  const {uv,normal}=geo.attributes;
  for(let i=0;i<uv.count;i++){
    const v=uv.getY(i),up=normal.getY(i);
    uv.setY(i,up>0 ? .2+.8*v : up<0 ? .15 : .01+.1*v);
  }
  const map=picture(192,240,(c,w,h)=>{
    const paper="#d8c7a0",ink="#b33529";
    c.fillStyle=paper;c.fillRect(0,0,w,h);c.fillStyle=ink;
    for(let i=0;i<24;i++)for(const y of [4,172])c.fillRect(i*8,y+8*(i%2),8,8);
    c.beginPath();c.arc(96,96,61,0,Math.PI*2);c.fill();
    c.strokeStyle=ink;c.lineWidth=2;c.beginPath();c.arc(96,96,65,0,Math.PI*2);c.stroke();
    c.fillStyle="#fff8dc";c.textAlign="center";c.font="900 30px sans-serif";c.fillText("PIZZA",96,96);
    c.font="800 16px sans-serif";c.fillText("DO MORRO",96,117);
    c.fillStyle="#a78560";c.fillRect(0,225,w,2);
    for(const x of [7,183])c.fillRect(x,208,2,32);
    c.fillStyle="#654631";c.beginPath();c.arc(96,225,7,0,Math.PI);c.fill();
  });
  return {geo,material:new T.MeshStandardMaterial({roughness:.9,map})};
}

/** Rolled rims and a recessed top. The three cans share geometry and a citrus label. */
export function sodaCan(){
  const profile=[[0,-60],[26,-60],[28,-59],[29,-56],[33,-51],[33,49],[29,55],[29,60],[27,60],[26,57],[0,57]];
  const geo=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r*.001,h*.001)),16);
  const {position,uv}=geo.attributes;
  for(let i=0;i<uv.count;i++){
    const y=position.getY(i);
    if(i%profile.length>=8)uv.setXY(i,.25+position.getX(i)*8,.75+position.getZ(i)*8);
    else uv.setY(i,.25+y*3.9);
  }
  const map=picture(128,128,(c,w,h)=>{
    c.fillStyle="#cacbca";c.fillRect(0,0,w,h);
    c.fillStyle="#26222a";c.beginPath();c.ellipse(32,22,11,8,0,0,Math.PI*2);c.fill();
    c.lineWidth=4;c.strokeStyle="#716b62";c.beginPath();c.ellipse(32,39,6,10,0,0,Math.PI*2);c.stroke();
    c.fillStyle="#d73932";c.fillRect(0,71,w,51);
    for(const x of [32,96]){
      c.fillStyle="#fffbdc";c.beginPath();c.arc(x,96,14,0,Math.PI*2);c.fill();
      c.fillStyle="#ffad14";for(let i=0;i<6;i++){
        c.beginPath();c.moveTo(x,96);c.arc(x,96,12,(i+.08)*Math.PI/3,(i+.92)*Math.PI/3);c.fill();
      }
    }
  });
  return {geo,material:new T.MeshStandardMaterial({map,metalness:.35,roughness:.38})};
}

/** A pair of wrinkled football shorts. The two hems split below the inseam and the cloth settles at the edges. */
export function footballShorts(){
  const geo=new T.PlaneGeometry(1,1,20,16),index:number[]=[];
  const {position,uv}=geo.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i)*2-1,v=1-uv.getY(i),leg=v>=.5;
    const seam=leg ? Math.sign(u)*Math.max(0,.25-Math.abs(u))*(1-v)*.19 : 0;
    const x=u*(.167+.065*v)+.02*Math.sin(v*4)-seam;
    const z=.396*(v-.48)+.016*Math.sin(u*5)+u*.03;
    const edge=Math.min(1-Math.abs(u),v,1-v,leg?Math.abs(u)-.1:1);
    const fold=.016+.008*Math.sin(17*u+v*5)+.006*Math.sin(29*u-v*3);
    position.setXYZ(i,x,fold*Math.min(1,Math.max(0,edge*9)),z);
    if(i%21<20&&v<1&&(!leg||i%21<9||i%21>10))index.push(i,i+21,i+1,i+1,i+21,i+22);
  }
  geo.setIndex(index);geo.computeVertexNormals();
  const map=picture(128,128,(c,w,h)=>{
    c.fillStyle="#345087";c.fillRect(0,0,w,h);
    c.fillStyle="#192741";c.fillRect(0,0,w,12);
    c.fillStyle="#efebd3";
    for(const x of [4,10,115,121])c.fillRect(x,0,3,h);
    c.fillRect(0,120,w,3);c.strokeStyle="#efebd3";c.lineWidth=2;
    c.beginPath();c.moveTo(59,27);c.quadraticCurveTo(60,19,64,7);c.quadraticCurveTo(69,19,72,24);c.stroke();
  });
  return {geo,material:new T.MeshStandardMaterial({map,roughness:.97,emissive:0x080d18})};
}
