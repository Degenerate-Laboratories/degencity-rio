import * as T from "three/webgpu";
import {random,VenueKit} from "../world/venue-kit";
import {bay,exits,links,operationsCenter,type Runway} from "../world/runways";
import {surfaceColor} from "../world/surfaces";

const chalk=0xe4e1ce,ink=0x293238,amber=0xf4b532,blue=0x2a5261;
function pavement(r:Runway){
  // Paint and rubber follow the length of this strip. Scale markings in metres
  // and mip them together so the thin stripes stay steady during climb-out.
  const canvas=document.createElement("canvas");
  canvas.width=384;canvas.height=8192;
  const g=canvas.getContext("2d")!,rnd=random(625);
  const pixels=g.createImageData(canvas.width,canvas.height),data=new Uint32Array(pixels.data.buffer);
  for(let i=0;i<data.length;i++){
    const v=60+Math.floor(rnd()*28);
    data[i]=0xff000000|(v+5)<<16|(v+3)<<8|v;
  }
  g.putImageData(pixels,0,0);
  const {width:w,length:n}=r;
  g.scale(canvas.width/w,canvas.height/n);g.translate(w/2,0);
  for(let i=-w/2;i<w/2;i+=3.65){
    g.fillStyle="rgba(205,198,180,"+rnd()*.063+")";g.fillRect(i,0,3.62,n);
    g.fillStyle="#18182167";g.fillRect(i,0,.075,n);
  }
  for(let i=0;i<n;i+=7.8){
    g.fillStyle="#26223057";g.fillRect(-w/2,i,w,.08);
    if(rnd()<.18)g.fillRect((rnd()-.5)*w,i,1+rnd()*6,1.1+rnd()*8);
  }
  g.fillStyle="#ebe9de";
  for(let i=72;i<n-78;i+=30)g.fillRect(-.36,i,.72,16);
  for(const [end,number] of [r.far,r.near].entries()){
    g.fillStyle="#e6e3d5";g.fillRect(-w/2+1,5,w-2,1.5);
    for(const sign of [-1,1]){
      g.fillRect(sign*(w/2-1)-.25,0,.5,n/2+.1);
      const count=Math.floor((w/2-2)/2.8);
      for(let i=0;i<count;i++)g.fillRect(sign*(2.7+i*2.8)-.9,11,1.8,22);
      g.fillRect(sign*10-2.6,205,5.2,37);
      for(const [at,pairs] of [[107,3],[310,2],[417,1]])
        for(let i=0;i<pairs;i++)g.fillRect(sign*(7.4+i*2.1)-.7,at,1.4,15);
      for(let j=0;j<460;j++){
        const x=sign*(1.25+rnd()*3.6),y=65+rnd()**2*186;
        g.fillStyle="rgba(19,18,23,"+(.012+rnd()*.071)+")";
        g.fillRect(x,y,.06+rnd()*.29,4+rnd()**2*158);
      }
      g.fillStyle="#e6e3d5";
    }
    g.save();g.translate(0,61);g.scale(-1,-1.55);
    g.textAlign="center";g.font="900 15px Arial, sans-serif";g.fillText(number,0,0,19);g.restore();
    g.translate(0,n);g.rotate(Math.PI);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return new T.MeshStandardMaterial({map,roughness:.9});
}

// Landside structures sit beyond the parallel taxi lane and face the strip.
function operations(k:VenueKit,r:Runway){
  const hub=r===bay,sign=Math.sign(r.taxi),offset=sign*105;
  const z=-operationsCenter(r);
  const theme=hub?0x23607a:0xa75129;
  const tower=offset-sign*15;
  k.box(0x979593,offset,-3.08,z-55,76,6,378);
  // Slab joints, safety striping and lanes for the rolling stock.
  for(let i=0;i<42;i++)k.box(0x6f6a67,offset,-.075,z+125-i*9,76,.015,.093);
  for(let i=0;i<8;i++)k.box(0x777270,offset+sign*(i*9-31),-.075,z-55,.093,.015,377);
  for(const x of [70,81])k.box(chalk,sign*x,-.056,z-55,.24,.022,367,"paint");
  for(let j=0;j<44;j++)k.box(chalk,sign*75.5,-.056,z+121-j*8,.17,.022,3.4,"paint");
  for(const d of [-157,-91,81]){
    k.box(amber,sign*74,-.038,z+d,41,.024,.4,"paint");
    k.box(0x797677,sign*66.5,-.17,z+d,5,.21,24);
  }
  k.block(tower,z,7.2,8);
  k.box(0xaba699,tower,10,z,7.2,20,8);
  for(let i=0;i<5;i++){
    k.box(blue,tower-sign*3.61,3.6+i*3.1,z,.2,1.44,3.7,"glass");
    k.box(ink,tower-sign*3.84,4.41+i*3.1,z,.73,.16,4.33,"metal");
  }
  for(const s of [-1,1])k.box(theme,tower-sign*3.64,10,z+s*3.7,.25,20,.62,"paint");
  for(const [y,width,h,color] of [[18.7,8.2,1.2,theme],[19.5,12,.55,ink],[20,11,.62,chalk],[23.6,13.1,.42,ink],[24,12,.53,chalk]]){
    k.part("column","paint",color,tower,y,z,width,h,width);
  }
  // Slanted panoramic panes with an overhanging roof and a perimeter rail.
  for(let j=0;j<12;j++){
    const a=Math.PI*j/6,s=Math.sin(a),c=Math.cos(a);
    k.part("box","glass",j%4===1?0x588796:0x315966,tower+s*5.34,21.85,z+c*5.34,2.91,3.15,.19,.22,a);
    k.part("box","metal",0x253039,tower+s*5.34+c*1.41,21.85,z+c*5.34-s*1.41,.14,3.28,.28,.22,a);
    k.box(ink,tower+s*5.92,20.19,z+c*5.92,.064,1.1,.064);
    k.part("box","metal",ink,tower+s*5.72,20.7,z+c*5.72,3.13,.09,.09,0,a);
  }
  for(const [d,h] of [[-.8,5.5],[2,3],[-2.4,2.2]]){
    k.box(ink,tower+d,24+h/2,z,.15,h,.15);
    k.box(0xff4a18,tower+d,24.1+h,z,.31,.26,.31,"light");
  }
  // Separate maintenance bays with arched standing-seam roofs.
  for(const [index,d] of [-157,-91,81].entries()){
    const az=z+d,x=offset+sign*9,front=x-sign*21;
    k.wall(0xc1c4bd,x,6,az,42,12,51);
    for(let j=-5;j<=5;j++){
      const a=j*.104;
      k.part("box","metal",j%2?0x858b8a:0x909693,x,12+46*(Math.cos(a)-.86),az+46*Math.sin(a),44,1.2,5.1,a);
      k.box(0xadaba2,front,11.8+23*(Math.cos(a)-.86),az+46*Math.sin(a),.6,1.3+46*(Math.cos(a)-.86),4.94);
    }
    for(let j=0;j<20;j++){
      const px=x-20+j*2.1;
      for(const side of [-1,1]){
        k.box(0xa7a89f,px,6,az+side*25.55,.22,11.8,.19,"metal");
        k.box(blue,px+.96,9.27,az+side*25.55,1.83,1.74,.09,"glass");
      }
    }
    k.box(theme,front-sign*.44,11,az,.36,1.83,51,"paint");
    k.box(ink,front-sign*.45,4.91,az,.5,9.82,41);
    for(let j=-4;j<=4;j++){
      const p=az+j*4.41;
      k.box(0x838582,front-sign*.8,4.87,p,.27,9.43,4.29,"metal");
      k.box(blue,front-sign*.95,7.62,p,.18,1.39,4.1,"glass");
      k.box(amber,front-sign*.96,.53,p,.18,.28,4.1,"paint");
    }
    k.label((hub?"MARÉ   •   ":"BRISA   •   ")+"0"+(index+1),front-sign*.82,11,az,12,1.76,"#203947","#fff6cb").rotation.y=-sign*Math.PI/2;
    k.box(amber,front-sign*10,.015,az,17,.025,.19,"paint");
  }
  // High-mast apron floods and service carts.
  for(const dz of [-186,-61,41,116]){
    const x=offset-sign*29,p=z+dz;
    k.wall(ink,x,7,p,.28,14,.28,"metal");
    k.box(ink,x,14,p,.68,.66,4);
    for(let i=-1;i<=1;i++)k.box(chalk,x-sign*.36,14,p+i*1.2,.11,.5,1.05,"light");
    for(let i=0;i<3;i++){
      const cz=p+i*3.25,cx=x+sign*8;
      k.wall(i?0xc1bbb1:amber,cx,.99,cz,1.56,1.28,2.64,"metal");
      k.box(ink,cx,.39,cz,1.69,.42,2.71);
      k.box(i?0xaaaa9f:blue,cx,1.44,cz,1.61,.56,1.97,"glass");
    }
  }
}

function routeLights(k:VenueKit,r:Runway){
  const colors:number[]=[],points:number[]=[];
  function lamp(x:number,z:number,color:number,y=.26){
    k.box(ink,x,y/2,z,.28,y,.28,"metal");
    points.push(x,y+.05,z);colors.push(color);
  }
  for(const sign of [-1,1]){
    for(let t=12;t<r.length;t+=28)lamp(sign*(r.width/2+1.1),-t,t>r.length-245?0xffbc41:0xfff4db);
    for(let t=60;t<r.length-45;t+=32)lamp(r.taxi+sign*10.9,-t,0x508fff);
    for(let t=1.5;t<r.width/2;t+=3){
      lamp(sign*t,-3,0x36efa2,.08);lamp(sign*t,-r.length+3,0xff4231,.08);
    }
    for(let i=0;i<4;i++)lamp(sign*(r.width/2+7+i*1.18),-255,i<2?0xff4332:0xfff5dd,.65);
  }
  for(const end of [0,r.length]){
    for(let i=1;i<=6;i++){
      const z=-end+(end?-1:1)*i*12;
      k.box(ink,0,-2.13,z,.22,4.7,.22,"metal");
      const wide=i===3?8:2;
      k.box(ink,0,.22,z,wide*2+.45,.17,.2,"metal");
      for(let j=-wide;j<=wide;j+=2)lamp(j,z,0xffdfaa,.4);
    }
  }
  const lamps=new T.InstancedMesh(new T.BoxGeometry(.42,.21,.4),new T.MeshBasicMaterial({toneMapped:false}),colors.length);
  const mat=new T.Matrix4();
  colors.forEach((v,i)=>{
    lamps.setMatrixAt(i,mat.makeTranslation(points[3*i],points[3*i+1],points[3*i+2]));
    lamps.setColorAt(i,new T.Color(v));
  });
  k.group.add(lamps);
}

export function runwayScene(r:Runway){
  const k=new VenueKit(),n=r.length,w=r.width,sign=Math.sign(r.taxi);
  k.group.name="Runway · "+r.title;
  // A reclaimed verge with stone revetments down to the bay.
  const full=122,mid=sign*14;
  k.box(0x666762,mid,-3.34,-n/2,full,6,n+30);
  const grass=surfaceColor("leafy_grass");grass.repeat.set(6,n/19);
  k.custom(new T.PlaneGeometry(full,n+30).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:grass,color:0x9eaa7b,roughness:1}),mid,-.32,-n/2);
  for(const side of [-1,1])k.part("box","mineral",0x716d66,mid+side*full/2,-3.5,-n/2,6,4,n+30,0,0,-side*.54);
  k.box(0x5f5c56,0,-.52,-n/2,w+6,.94,n+28);
  k.custom(new T.PlaneGeometry(w,n).rotateX(-Math.PI/2),pavement(r),0,0,-n/2);
  k.box(0x797772,r.taxi,-.32,-n/2,24,.64,n-88);
  k.box(amber,r.taxi,.019,-n/2,.24,.023,n-112,"paint");
  for(const side of [-1,1]){
    for(let t=50;t<n-54;t+=9)k.box(0x565657,r.taxi+side*5.7,.003,-t,11,.009,.064);
    k.box(amber,r.taxi+side*10.1,.013,-n/2,.18,.023,n-102,"paint");
  }
  for(const [i,t] of exits(r).entries()){
    const x=sign*(w/2+.1),len=Math.abs(r.taxi-x);
    k.box(0x727170,(x+r.taxi)*.5,-.33,-t,len+.32,.64,23.8);
    k.box(amber,(x+r.taxi)*.5,.024,-t,len,.025,.26,"paint");
    for(let j=0;j<3;j++)k.box(amber,x+sign*(6+j*.56),.019,-t,.23,.021,18,"paint");
    k.box(ink,x+sign*8,.64,-t-14,4.8,1.27,.43);
    k.label("A"+(i+1)+"   "+r.near+" →",x+sign*8,.68,-t-13.77,4.65,1.09,"#202325","#ffdf60",true);
    // Swept yellow lead-in to the centreline.
    for(let j=0;j<14;j++){
      const a=Math.PI/2*(j+.5)/14;
      k.part("box","paint",amber,x*(1-Math.cos(a)),.044,-t-Math.abs(x)*(1-Math.sin(a)),.24,.026,Math.abs(x)*.116,0,sign*a);
    }
  }
  const c=Math.cos(r.heading),s=Math.sin(r.heading);
  for(const l of links.filter(l=>l.strip===r)){
    const dx=l.endX-l.x,dz=l.endZ-l.z,dy=r.y-l.y,len=Math.hypot(dx,dz);
    const ax=l.x+dx/2-r.x,az=l.z+dz/2-r.z,x=c*ax+s*az,z=c*az-s*ax;
    const a=Math.atan2(dx,dz)+r.heading,pitch=-Math.atan2(dy,len);
    // Slope along the link, including its painted centreline.
    const link=(color:number,height:number,width:number,depth:number)=>{
      const box=new T.BoxGeometry(width,depth,Math.hypot(len,dy));
      box.rotateX(pitch);box.rotateY(a);
      k.custom(box,new T.MeshStandardMaterial({color,roughness:.9}),x,height-dy/2,z);
    };
    link(0x89867f,-1.51,l.width,3);link(amber,.012,.27,.022);
  }
  operations(k,r);routeLights(k,r);
  return k.finish({...r,yaw:-r.heading});
}
