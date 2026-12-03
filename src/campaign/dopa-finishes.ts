import * as T from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { random, VenueKit } from "../world/venue-kit";

function canvasMap(width:number,height:number,draw:(g:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;draw(canvas.getContext("2d")!);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  return map;
}

export function paintedFinish(tile:boolean){
  const n=256,rnd=random(tile?661:9173);
  const map=canvasMap(n,n,g=>{
    const pixels=g.createImageData(n,n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const idx=(y*n+x)*4;
      const mottle=2.3*Math.sin(x*Math.PI/64+.9*Math.cos(y*Math.PI/128))+1.9*Math.cos((x+y)*Math.PI/128);
      const grain=(rnd()-.5)*(tile?5:13)+mottle;
      const grout=tile&&(x%64<2||y%64<2);
      const base=tile?(grout?[119,136,131]:[118,150,147]):[221,216,200];
      for(let c=0;c<3;c++)pixels.data[idx+c]=base[c]+grain;
      pixels.data[idx+3]=255;
    }
    g.putImageData(pixels,0,0);
    if(tile){
      g.strokeStyle="rgba(230,240,221,.25)";
      for(let i=2.5;i<n;i+=64){g.beginPath();g.moveTo(i,0);g.lineTo(i,n);g.moveTo(0,i);g.lineTo(n,i);g.stroke();}
    }
  });
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:tile?.004:.009,roughness:tile?.42:.91,vertexColors:true});
}

export function bunkLinen(k:VenueKit,x:number,z:number){
  const weave=canvasMap(128,128,g=>{
    g.fillStyle="#d2d1c2";g.fillRect(0,0,128,128);
    const rnd=random(36);
    for(let i=0;i<128;i++){
      g.fillStyle="rgba(62,70,64,"+(.04+rnd()*.12)+")";g.fillRect(i,0,1,128);
      g.fillStyle="rgba(255,250,230,"+(.05+rnd()*.20)+")";g.fillRect(0,i,128,1);
    }
  });
  weave.repeat.set(13,26);
  function cushion(w:number,h:number,d:number,px:number,py:number,pz:number,color:number,pillow:boolean){
    const g=new RoundedBoxGeometry(w,h,d,5,Math.min(h*.47,.10));
    const pos=g.attributes.position;
    for(let i=0;i<pos.count;i++){
      const a=pos.getX(i),b=pos.getY(i),c=pos.getZ(i);
      if(b<=0)continue;
      const edge=Math.max(0,1-(2*a/w)**2)*Math.max(0,1-(2*c/d)**2);
      const pleat=.010*Math.sin(c*53+a*23)*Math.cos(a*18)*Math.exp(-Math.abs(Math.abs(a)-w*.43)*18);
      pos.setY(i,b+(pillow?.06:.018)*edge+pleat);pos.setX(i,a+.01*Math.sin(c*13));
    }
    g.computeVertexNormals();
    const m=k.custom(g,new T.MeshStandardMaterial({color,map:weave,roughness:.97}),px,py,pz);
    if(pillow)m.rotation.y=-.09;
  }
  cushion(.74,.12,1.88,x,.57,z,0x9da698,false);
  cushion(.55,.12,.39,x-.025,.70,z-.62,0xd5d1bc,true);
  // A woven cover drapes over the side rails. The hem follows the same folds.
  const fabric=new T.PlaneGeometry(.85,.80,28,25).rotateX(-Math.PI/2);
  const pos=fabric.attributes.position;
  for(let i=0;i<pos.count;i++){
    const a=pos.getX(i),b=pos.getZ(i),fringe=Math.max(0,Math.abs(a)-.30);
    const folds=.023*Math.cos(b*27+a*9)+.012*Math.sin(34*a-12*b);
    pos.setXYZ(i,a-Math.sign(a)*fringe*.40,.658+folds-fringe*1.42,b+.47+.024*Math.cos(a*8));
  }
  fabric.computeVertexNormals();
  const blanket=canvasMap(128,128,g=>{
    g.fillStyle="#788e89";g.fillRect(0,0,128,128);
    g.fillStyle="#b2b6a4";for(const y of [12,15,20,102,107])g.fillRect(0,y,128,2);
    for(let i=0;i<128;i+=2){g.fillStyle="rgba(40,60,59,.13)";g.fillRect(i,0,1,128);}
  });
  k.custom(fabric,new T.MeshStandardMaterial({map:blanket,roughness:1,side:T.DoubleSide}),x,0,z);
}

export function contactShadows(k:VenueKit){
  const map=canvasMap(96,96,g=>{
    const shade=g.createRadialGradient(48,48,4,48,48,47);
    shade.addColorStop(0,"rgba(40,35,29,.53)");shade.addColorStop(.52,"rgba(45,39,34,.23)");
    shade.addColorStop(1,"rgba(40,35,29,0)");g.fillStyle=shade;g.fillRect(0,0,96,96);
  });
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  for(const [x,z,w,d] of [[-2.1,1,4.7,1.82],[3.61,3.80,3.60,1.42],[-3.76,-2.94,2.50,1.70],
    [-3.97,-3.75,.86,.81],[-3.4,-2.12,.86,.81],[1.11,-3.25,1.49,2.75],[4.79,-3.25,1.49,2.75]]){
    k.custom(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),mat,x,.092,z);
  }
}
