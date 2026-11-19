import * as T from "three/webgpu";
import { VenueKit, random, type Point } from "./venue-kit";
import {buildLapaShop} from "./lapa-sobrados";
import { FacadePanels, streetTexture } from "./street-detail-materials";

// Nine flights and a landing after each flight fill the first 45 m of the mapped approach.
const flights = 9, count = 8, rise = .16, going = .44, landing = 1.48, width = 4.8;
const run = count * going + landing;

function stairHeight(distance: number) {
  const flight = Math.min(flights - 1, Math.max(0, Math.floor(distance / run)));
  const tread = Math.min(count, Math.max(1, Math.floor((distance-flight*run) / going) + 1));
  return (flight*count + tread)*rise;
}

function ceramic(red: boolean) {
  const map=streetTexture(red ? "red" : "tiles");
  map.repeat.set(red ? 3.1 : 1.95,red ? 1.55 : 1.32);
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:red?.017:.009,roughness:red?.37:.40,side:T.DoubleSide});
}

class TiledFaces {
  private positions: number[] = [];
  private texcoords: number[] = [];
  face(a: Point,b: Point,c: Point,d: Point, u: number,v: number,w: number,h: number) {
    for (const p of [a,b,c,a,c,d]) this.positions.push(...p);
    this.texcoords.push(u,v,u+w,v,u+w,v+h,u,v,u+w,v+h,u,v+h);
  }
  geometry() {
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(this.positions,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(this.texcoords,2)); geo.computeVertexNormals();
    return geo;
  }
}

function stucco() {
  const canvas=document.createElement("canvas"), tile=256;
  canvas.width=tile*4; canvas.height=tile*2;
  const ctx=canvas.getContext("2d")!, rnd=random(9273);
  const bases=["#ceb48e","#c6997a","#aeaea0","#d5c7ac","#ba9877","#a2ae9d","#d1b482","#ba9f94"];
  for(let panel=0;panel<8;panel++) {
    ctx.save(); ctx.translate(panel%4*tile,Math.floor(panel/4)*tile);
    ctx.beginPath();ctx.rect(0,0,tile,tile);ctx.clip();
    ctx.fillStyle=bases[panel];ctx.fillRect(0,0,tile,tile);
    for(let j=0;j<1100;j++) {
      const x=rnd()*tile,y=rnd()*tile,r=1+rnd()*11;
      ctx.fillStyle=rnd()>.45?"rgba(72,65,54,.035)":"rgba(245,233,198,.055)";
      ctx.fillRect(x,y,r,.5+rnd()*r*.5);
    }
    // Fine vertical run-off gathers below the eaves and at street level.
    const grime=ctx.createLinearGradient(0,0,0,tile);
    grime.addColorStop(0,"rgba(67,60,48,.32)");grime.addColorStop(.13,"rgba(74,68,55,0)");
    grime.addColorStop(.77,"rgba(75,70,47,0)");grime.addColorStop(1,"rgba(62,65,49,.53)");
    ctx.fillStyle=grime;ctx.fillRect(0,0,tile,tile);
    for(let j=0;j<75;j++) {
      const x=rnd()*tile, y=rnd()>.55?0:tile*.74+rnd()*tile*.26;
      ctx.fillStyle="rgba(88,78,59,.14)";ctx.fillRect(x,y,.6+rnd()*1.9,4+rnd()*47);
    }
    for(let j=0;j<5;j++){
      let x=rnd()*tile,y=rnd()*tile;
      ctx.strokeStyle="rgba(91,80,62,.37)";ctx.lineWidth=.55;
      ctx.beginPath();ctx.moveTo(x,y);
      for(let q=0;q<8;q++){x+=(rnd()-.5)*5;y+=rnd()*4;ctx.lineTo(x,y);}
      ctx.stroke();
    }
    for(let j=0;j<3;j++){
      const x=rnd()*tile,y=tile*(.68+rnd()*.29), w=4+rnd()*23,h=2+rnd()*8;
      ctx.beginPath();
      for(let a=0;a<12;a++){const theta=a*Math.PI/6,r=.55+rnd()*.44;ctx.lineTo(x+w*r*Math.cos(theta),y+h*r*Math.sin(theta));}
      ctx.closePath();ctx.fillStyle="rgba(145,107,76,.62)";ctx.fill();
    }
    ctx.restore();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshStandardMaterial({map,roughness:.95,side:T.DoubleSide});
}

function frontage(k: VenueKit, plaster: TiledFaces, side: number, bay: number) {
  const rnd = random(196 + bay*39 + side);
  const z = -2.45 - bay*5, floor = stairHeight(-z);
  const setback = 3.12 + rnd()*.3;
  const x = side*(setback+1.1);
  const h = [4.5,5.9,7.3,4.1,6.7][(bay*3+(side+1))%5] + rnd()*.66, d = 3.9 + rnd()*.6;
  const wall = [0xbda67e,0xc2ae96,0xa5b3a6,0xb78965,0xc4a698,0xc3bdaa][(bay + (side+1))%6];
  k.wall(wall,x,floor+h/2-.25,z,2.2,h+.5,d);
  const surface=side*(setback-.004), front=z+d/2+.004, back=z-d/2;
  const outer=side*(setback+2.2), lower=floor-.50, upper=floor+h;
  const panel=(bay*3+(side+1))%8, u=(panel%4+.006)/4,v=(Math.floor(panel/4)+.008)/2;
  plaster.face([surface,lower,front],[surface,lower,back],[surface,upper,back],[surface,upper,front],u,v,.247,.492);
  plaster.face([surface,lower,front],[outer,lower,front],[outer,upper,front],[surface,upper,front],u,v,.247,.492);
  k.box(0x7e705f,x,floor+.3,z,2.23,.6,d+.02);
  k.box(0xdaae83,x,floor+h+.09,z,2.48,.18,d+.24);
  const faceX = side*(setback-.035);
  for (const dz of [-.86,.85]) {
    k.box(0xd2c0a5,faceX,floor+2.81,z+dz,.12,1.65,1.24);
    k.box(0x314d4b,faceX-side*.07,floor+2.81,z+dz,.055,1.47,1.06);
    k.box(0xb8a994,faceX-side*.11,floor+2.81,z+dz,.04,.055,1.03);
    k.box(0xa89e8a,faceX-side*.12,floor+2.81,z+dz,.04,1.44,.05);
    k.box(0x978270,faceX-side*.12,floor+2.04,z+dz,.3,.1,1.33);
  }
  if ((bay+side+2)%3===0) {
    const ledge=faceX-side*.32;
    k.box(0xa99880,ledge,floor+2.01,z,.72,.115,3.26);
    for(const dz of [-1.54,0,1.54]) k.beam(0x514e40,[ledge-side*.33,floor+2.04,z+dz],[ledge-side*.33,floor+2.88,z+dz],.027);
    for(const dy of [2.39,2.82]) k.beam(0x514e40,[ledge-side*.33,floor+dy,z-1.54],[ledge-side*.33,floor+dy,z+1.54],.025);
    k.plant(ledge-side*.06,floor+2.09,z+.97,.52,bay*95+21);
  } else if ((bay+side+2)%3===1) {
    for(const dz of [-1.52,-.21,.20,1.52]) {
      k.box(0x617568,faceX-side*.1,floor+2.86,z+dz,.08,1.49,.29,"paint");
      for(let j=0;j<6;j++) k.box(0x3c544e,faceX-side*.15,floor+2.24+j*.23,z+dz,.028,.041,.25);
    }
  } else {
    const material=[0x984f3e,0x496c60,0xb48a51][Math.abs(bay+side)%3];
    k.part("box","paint",material,faceX-side*.41,floor+2.11,z-.66,.96,.09,1.87,0,0,side*.21);
    k.box(material,faceX-side*.88,floor+1.92,z-.66,.065,.21,1.88);
  }
  k.box(0x52483c,faceX-side*.06,floor+.99,z-.5,.06,1.96,.92);
  for (const dz of [-.3,0,.3]) k.box(0x716151,faceX-side*.11,floor+.99,z-.5+dz,.025,1.73,.025);
  if (bay%3===1) {
    k.box(0xbbb6a9,faceX-side*.17,floor+2.25,z+1.63,.45,.53,.72);
    for(let j=0;j<4;j++) k.box(0x726c60,faceX-side*.41,floor+2.09+j*.08,z+1.63,.02,.02,.57);
  }
  if (bay%3===2) {
    k.part("column","paint",0x486372,x,floor+h+.74,z-.74,1.17,1.25,1.17);
    k.part("column","paint",0x334a5b,x,floor+h+1.39,z-.74,1.3,.14,1.3);
  }
  k.box(0x5c5448,side*(setback-.08),floor+h*.5,z-d*.47,.09,h,.09,"metal");
}

export function buildStairs(k: VenueKit) {
  const field = new TiledFaces(), wall = new TiledFaces(), plaster = new TiledFaces(), rnd = random(516);
  const half = width/2;
  for (let flight=0;flight<flights;flight++) {
    const frontDistance = flight*run;
    for (let i=0;i<count;i++) {
      const n=flight*count+i, y=(n+1)*rise, front=-(frontDistance+i*going), back=front-going;
      const u=rnd()*2, v=rnd();
      const redFace=(i===0 || i===4 || i===7) && flight%3!==2;
      (redFace ? wall : field).face([-half,y-rise,front],[half,y-rise,front],[half,y,front],[-half,y,front],u,v,width/3.2,rise/1.6);
      field.face([-half,y,front],[half,y,front],[half,y,back],[-half,y,back],u,v+.1,width/3.2,going/1.6);
      k.box(redFace?0xa53e29:0xaa9781,0,y+.004,front-.019,width,.012,.032);
      // Hand-set borders punctuate the patterned risers in cobalt, jade and saffron.
      if(i===2 || i===5) {
        const palette=[0x255890,0x287f67,0xdca339,0xc5452f];
        const hue=palette[(flight+i)%palette.length];
        for(let col=0;col<20;col++) {
          const cell=width/20;
          const tint=col%5===0?palette[(flight+i+1)%4]:hue;
          k.box(tint,-half+(col+.5)*cell,y-rise*.55,front+.004,cell-.009,rise*.63,.015,"paint");
        }
      }
      for (const side of [-1,1]) {
        const x=side*(half+.21), top=y+(side===1 ? 1.19 + (flight%3)*.20 + (count-1-i)*.052 : .53 + (flight%2)*.16);
        k.box(0xb4442e,x,top/2-.1,front-going/2,.42,top+.2,going+.006);
        const inside=side*(half-.003);
        const outer=side*(half+.423), lip=front+.003;
        wall.face([inside,y-rise,lip],[outer,y-rise,lip],[outer,top,lip],[inside,top,lip],flight/6,i/12,.145,.74);
        wall.face([inside,top+.045,front],[outer,top+.045,front],[outer,top+.045,back],[inside,top+.045,back],flight/3,i/9,.15,.28);
        wall.face([inside,y,front],[inside,y,back],[inside,top,back],[inside,top,front],
          (n*going)/3.2,flight/8,going/3.2,(top-y)/1.6);
        k.box(0xc56240,x,top+.019,front-going/2,.45,.045,going);
      }
    }
    const z=-(frontDistance+count*going+landing/2), y=(flight+1)*count*rise;
    k.box(0xa69d8d,0,y-.045,z,width,.09,landing);
    for(const side of [-1,1]) {
      k.box(0xb43e2c,side*(half+.21),y+.33,z,.42,.66,landing);
      if ((flight+side)%3===0) k.plant(side*(half+.14),y+.68,z,.79,flight*78+side);
    }
    if(flight>0){frontage(k,plaster,-1,flight);frontage(k,plaster,1,flight);}
    // Taller inset tile panels break the right retaining wall into terraced planters.
    if (flight%2===0) {
      const high=y+1.52+(flight%3)*.23, x=half+.199;
      k.box(0xb8442a,x,high-.67,z,.64,1.34,landing+.12);
      wall.face([x-.324,high-1.32,z+landing/2],[x-.324,high-1.32,z-landing/2],
        [x-.324,high,z-landing/2],[x-.324,high,z+landing/2],.17*flight,0,landing/3.2,.84);
      k.plant(x,high+.013,z,1.09,816+flight);
    }
    if(flight===2 || flight===6) {
      const x=-4.12, branch=y+6.7;
      k.beam(0x685740,[x,y+2,z],[x+.39,branch,z+.19],.145);
      for(let n=0;n<15;n++) {
        const a=n*2.4, r=1.18*Math.sqrt(n/15);
        k.part("ball","leaf",[0x516947,0x3d6045,0x697b4b][n%3],x+Math.sin(a)*r,branch+.3+.48*rnd(),z+Math.cos(a)*r,1.28,.93,1.32);
      }
    }
    if (flight%3===0) {
      const mid: Point=[.2,y+5.28,z-.2];
      k.beam(0x423d33,[-3.2,y+5.87,z+1.5],mid,.016);
      k.beam(0x423d33,mid,[3.2,y+5.7,z-1.4],.016);
    }
  }
  const shops=new FacadePanels(), upper=new FacadePanels();
  buildLapaShop(k,shops,upper,-1); buildLapaShop(k,shops,upper,1);
  k.custom(shops.geometry(),new T.MeshStandardMaterial({map:streetTexture("storefront"),roughness:.81}));
  k.custom(upper.geometry(),new T.MeshStandardMaterial({map:streetTexture("lapa"),roughness:.82}));
  const paving=new TiledFaces();
  paving.face([-6.1,.115,7.5],[6.1,.115,7.5],[6.1,.115,.02],[-6.1,.115,.02],0,0,7.82,4.96);
  const pavingMap=streetTexture("calcada");
  k.custom(paving.geometry(),new T.MeshStandardMaterial({map:pavingMap,roughness:.87,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-2}));
  for(const side of [-1,1]){
    for(const z of [1.1,3.2,5.3]){
      const x=side*5.93;
      k.part("column","mineral",0xa79e88,x,.43,z,.26,.61,.26);
      k.part("ball","mineral",0xaba18e,x,.74,z,.27,.14,.27);
    }
  }
  for(let j=0;j<22;j++)k.box(j%2 ? 0x55564a:0x77756a,-.97+j*.09,.127,.22,.056,.014,.13,"metal");
  const wire:[number,number,number]=[0,4.55,1.8];
  k.beam(0x534c43,[-5.2,5.08,.17],wire,.014);k.beam(0x534c43,wire,[5.8,5.31,.34],.014);
  k.custom(plaster.geometry(),stucco());
  k.custom(field.geometry(),ceramic(false));
  k.custom(wall.geometry(),ceramic(true));
  k.floor(0,-flights*run/2,width,flights*run,(_x,z)=>stairHeight(-z));
  k.block(-half-.21,-flights*run/2,.42,flights*run); k.block(half+.21,-flights*run/2,.42,flights*run);
  k.anchor("lapa.steps.foot",0,0,1);
  k.anchor("lapa.steps.landing",0,4*count*rise,-19.3);
  k.anchor("lapa.steps.overlook",0,flights*count*rise,-44.4);
}
