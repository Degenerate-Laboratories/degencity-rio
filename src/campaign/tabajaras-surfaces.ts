import * as T from "three/webgpu";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {random, type VenueKit} from "../world/venue-kit";

function paint(width:number,height:number){
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  return canvas.getContext("2d")!;
}
function surface(ctx:CanvasRenderingContext2D){
  const map=new T.CanvasTexture(ctx.canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return new T.MeshStandardMaterial({map,roughness:.87});
}

// Paint in metres, with +z down the canvas. The grout and shade stay on the same
// opaque surface and the walking height stays with the load-bearing slab.
function slab(k:VenueKit,w:number,d:number,y:number,ctx:CanvasRenderingContext2D){
  ctx.setTransform(ctx.canvas.width/w,0,0,ctx.canvas.height/d,ctx.canvas.width/2,ctx.canvas.height/2);
  k.custom(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),surface(ctx),0,y+.006,0);
}
function contact(ctx:CanvasRenderingContext2D,x:number,z:number,w:number,d:number,opacity:number){
  ctx.save();ctx.translate(x,z);ctx.scale(w,d);
  const shade=ctx.createRadialGradient(0,0,.12,0,0,1);
  shade.addColorStop(0,"rgba(32,20,14,"+opacity+")");
  shade.addColorStop(1,"rgba(32,20,14,0)");
  ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
export function terrace(k:VenueKit,w:number,d:number,y:number,pool:boolean){
  const ctx=paint(512,512),rnd=random(109);
  slab(k,w,d,y,ctx);
  ctx.fillStyle=pool?"#877463":"#8c827b";ctx.fillRect(-w/2,-d/2,w,d);
  const n=Math.ceil(w/(pool?.5:1.25)),m=Math.ceil(d/(pool?.5:1.25));
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const x=-w/2+i*w/n,z=-d/2+j*d/m;
    ctx.fillStyle=pool?"hsl(31 28% "+(69+rnd()*7)+"%)":"hsl(20 6% "+(61+rnd()*5)+"%)";
    ctx.fillRect(x,z,w/n-.012,d/m-.012);
    ctx.fillStyle="rgba(255,250,234,.3)";ctx.fillRect(x,z,w/n,.016);
  }
  ctx.strokeStyle="rgba(50,37,23,.12)";
  for(const width of [.26,.44,.68]){
    ctx.lineWidth=width;ctx.strokeRect(-w/2,-d/2,w,d);
  }
  if(pool){
    for(const [x,z] of [[1.6,1.4],[3.2,1.4],[2.4,2.3],[2.4,.5],[4,3.6]])contact(ctx,x,z,.62,.49,.42);
    contact(ctx,2.4,1.4,.85,.85,.5);
    contact(ctx,-1.2,2,3.5,2.4,.76);
    contact(ctx,2.6,-3.6,3.25,1.5,.66);
  }else{
    contact(ctx,-3.2,2,1.8,1,.44);
    contact(ctx,-w/2+1.6,d/2-1.4,1.3,1.3,.7);
  }
}

// A worn painted court, with the touchlines, penalty arcs and centre spot
// registered to the goal mouths. Nothing floats above the player’s shoes.
export function courtPaint(k:VenueKit,w:number,d:number){
  const ctx=paint(1024,512),rnd=random(219);
  slab(k,w,d,0,ctx);
  ctx.fillStyle="#a76146";ctx.fillRect(-w/2,-d/2,w,d);
  const end=w/2-.8,side=d/2-.65;
  ctx.fillStyle="#397878";ctx.fillRect(-end,-side,2*end,2*side);
  ctx.lineWidth=.085;ctx.strokeStyle="#eee1ba";ctx.strokeRect(-end,-side,2*end,2*side);
  for(const sign of [-1,1]){
    ctx.save();ctx.scale(sign,1);
    ctx.beginPath();ctx.moveTo(-end,-4.8);
    ctx.arc(-end,-1.5,3.3,-Math.PI/2,0);ctx.arc(-end,1.5,3.3,0,Math.PI/2);
    ctx.fillStyle="#436278";ctx.fill();ctx.stroke();ctx.restore();
  }
  ctx.beginPath();ctx.arc(0,0,2.15,0,Math.PI*2);ctx.fillStyle="#4a8481";ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(0,-side);ctx.lineTo(0,side);ctx.stroke();
  for(const x of [-end+4.4,0,end-4.4]){
    ctx.beginPath();ctx.arc(x,0,.13,0,Math.PI*2);ctx.fillStyle="#f3d896";ctx.fill();
  }
  for(let i=0;i<950;i++){
    ctx.fillStyle=i%3?"rgba(40,32,29,.08)":"rgba(247,221,180,.13)";
    ctx.fillRect((rnd()-.5)*w,(rnd()-.5)*d,rnd()*.41,.02+rnd()*.055);
  }
  contact(ctx,9.5,-5.5,2.3,1.65,.65);
  for(const x of [-8,8])contact(ctx,x,side-.75,.52,.42,.66);
}

type Panel=[x:number,y:number,z:number,w:number,h:number,yaw:number];
/** Diamond mesh, one draw for the three fence spans. The open gate remains clear. */
export function courtWire(k:VenueKit,panels:Panel[]){
  const ctx=paint(64,64);
  ctx.lineWidth=4;
  for(const [y,tint] of [[0,"#5b6d6c"],[64,"#879693"]] as const){
    ctx.strokeStyle=tint;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(64,64-y);ctx.stroke();
  }
  const material=surface(ctx);
  material.map!.wrapS=material.map!.wrapT=T.RepeatWrapping;
  material.side=T.DoubleSide;material.alphaTest=.38;
  const spans=panels.map(([x,y,z,w,h,yaw])=>{
    const geo=new T.PlaneGeometry(w,h).rotateY(yaw).translate(x,y,z);
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*Math.round(w/.125),uv.getY(i)*Math.round(h/.17));
    return geo;
  });
  k.custom(mergeGeometries(spans),material);
  for(const span of spans)span.dispose();
}

// The east beco faces unrendered clay blocks. Reuse a small running bond
// across all four floors, while the lintels and slab ends keep their depth.
export function clayWall(k:VenueKit,x:number,height:number,width:number){
  const ctx=paint(512,512),rnd=random(932);
  ctx.fillStyle="#b2957b";ctx.fillRect(0,0,512,512);
  for(let row=0;row<12;row++){
    const y=row*512/12;
    for(let col=0;col<8;col++){
      const left=col*64-(row%2)*32;
      const color="hsl("+(13+8*rnd())+" "+(38+13*rnd())+"% "+(41+10*rnd())+"%)";
      for(const px of left<0?[left,left+512]:[left]){
        ctx.fillStyle=color;ctx.fillRect(px+1,y+1,62,40.5);
        ctx.fillStyle="rgba(86,40,30,.24)";ctx.fillRect(px+1,y+1,62,1.6);
        ctx.fillStyle="rgba(252,172,119,.18)";
        for(let t=0;t<6;t++)ctx.fillRect(px+2,y+6+t*6,60,1.35);
      }
    }
  }
  const material=surface(ctx);
  material.map!.wrapS=material.map!.wrapT=T.RepeatWrapping;
  material.map!.repeat.set(width/2.4,height/2.4);
  k.custom(new T.PlaneGeometry(width,height).rotateY(Math.PI/2),material,x+.009,height/2,0);
}
