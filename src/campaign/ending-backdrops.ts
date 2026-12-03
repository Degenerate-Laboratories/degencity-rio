import {poolWater as water} from "./pool-water";
import * as T from "three/webgpu";
import {VenueKit,random,type Point} from "../world/venue-kit";
import {buildYacht,deckHeight} from "../world/yacht";
import {region} from "../world/regional";
import {pbrSurface} from "../world/surfaces";
import facade from "../world/assets/street/santa-hollow-brick.webp?url";
import upperWalls from "../world/assets/street/santa-turquoise.webp?url";
import {mountainSpan} from "../world/bondinho";

type Kind="pool"|"chair"|"yacht"|"crossing";
const origin={x:0,y:0,z:0,yaw:0};

function hillLights(k:VenueKit, harbor=false){
  const rand=random(185),walls=[0xad7359,0xc59877,0x92765e,0xaba491,0x8b6958];
  if(harbor){k.box(0x424d4c,0,-2.1,-67,120,4,29);
    for(let j=-6;j<=6;j++){const h=5+4*Math.cos(j*.61);
      k.part("ball","mineral",0x384843,j*11,-.9,-85,28,h*2,23);}}
  for(let row=0;row<5;row++)for(let i=-6;i<=6;i++){
    const x=i*(harbor?7.5:3.6)+rand()*1.6, z=(harbor?-54:-14)-row*4-rand()*3;
    const w=2.6+rand()*1.3,h=(harbor?3.4:1.7)+rand()*(harbor?6:2.2);
    const base=harbor?-2:row*1.7+Math.sin(x*.09)*1.5;
    k.box(walls[Math.floor(rand()*walls.length)],x,base+h*.5,z,w,h,3);
    k.box(0x806f61,x,base+h+.06,z,w+.2,.14,3.18);
    for(let floor=0;floor<Math.floor(h);floor++)for(let bay=-1;bay<=1;bay+=2)
      k.box(rand()>.52?0xffd88c:0x38444a,x+w*bay*.24,base+.6+floor,z+1.51,.42,.50,.035,rand()>.75?"light":"paint");
  }
}
function partyLights(k:VenueKit, length:number, y:number,z:number){
  const hues=[0xffb54c,0xed486c,0xffe4a0,0xc24fa0];
  for(let i=0;i<12;i++){
    const x=-length/2+length*i/11, h=y-.38*Math.sin(i*Math.PI/11);
    if(i<11)k.beam(0x373333,[x,h,z],[x+length/11,y-.38*Math.sin((i+1)*Math.PI/11),z],.012);
    k.part("ball","light",hues[i%4],x,h-.06,z,.12,.16,.12);
  }
}
function face(k:VenueKit, material:T.Material, x:number,y:number,z:number,w:number,h:number,repeatX:number,repeatY:number,floor=false){
  const g=new T.PlaneGeometry(w,h),uv=g.getAttribute("uv");
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*repeatX,uv.getY(i)*repeatY);
  const panel=k.custom(g,material,x,y,z);if(floor)panel.rotation.x=-Math.PI/2;
}
function wallPaint(url:string,tint:number){
  const map=new T.TextureLoader().load(url);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  return new T.MeshStandardMaterial({map,color:tint,roughness:.93});
}
function partyLamp(k:VenueKit,x:number,y:number,z:number,color:number,intensity:number){
  const light=new T.PointLight(color,intensity,11,2);light.position.set(x,y,z);k.group.add(light);
}
function drinks(k:VenueKit,x:number,y:number,z:number){
  k.part("column","metal",0xa5aab5,x,y+.16,z,.34,.32,.34);
  for(let i=0;i<4;i++){const a=i*1.65,c=i%2?0x224237:0x79512f;
    const bx=x+.13*Math.sin(a),bz=z+.11*Math.cos(a);
    k.part("column","glass",c,bx,y+.29,bz,.065,.21,.065);
    k.part("column","glass",c,bx,y+.42,bz,.031,.09,.031);
    k.box(0xd4b381,bx,y+.31,bz+.026,.048,.068,.012);
  }
}
function pool(k:VenueKit){
  hillLights(k);
  k.box(0x8bafae,0,-.43,-3.9,17,.45,11);
  k.box(0x279396,0,-.12,-3.75,4.9,.08,3.6,"glass");
  // Walkable terrace wraps the water; the DJ and swimmers' edge share its level.
  for(const [x,z,w,d] of [[0,1.3,17,6.5],[0,-7.8,17,4.4],[-5.45,-3.75,6,3.65],[5.45,-3.75,6,3.65]])
    k.box(0xab987e,x,-.11,z,w,.21,d);
  for(const x of [-2.5,2.5])k.box(0x76c7c4,x,-.012,-3.75,.12,.07,3.75);
  for(const z of [-1.92,-5.58])k.box(0x72bfb8,0,-.012,z,5.12,.07,.14);
  k.box(0xb2886d,0,1.77,-10,12,3.55,2);
  k.box(0x6d5d53,0,3.59,-9.38,12.4,.22,3.6);
  for(const x of [-5,-2.8,.1,2.9,5]){k.box(0x47382f,x,1.4,-8.98,1.3,2.8,.07);k.box(0x6d4d3c,x,4.98,-10.4,1.15,1.8,.16);}
  k.box(0xac8770,0,4.8,-10.75,11.75,2.5,1.3);
  for(let i=-6;i<=6;i++)k.box(0x514741,i*.94,4.1,-7.6,.055,.9,.055);
  k.box(0x4a463e,0,4.55,-7.6,11.6,.07,.07);
  k.box(0x3b3838,0,.52,-7.25,2.5,1.04,.75);
  for(const x of [-1.8,1.8]){k.box(0x272829,x,.76,-7.18,.59,1.5,.62);k.part("ball","metal",0x4b4742,x,.66,-6.86,.42,.42,.06);}
  const tile=pbrSurface("terrazzo_tiles",0xd6b9a2,.62);
  for(const [x,z,w,d] of [[0,1.3,17,6.5],[0,-7.8,17,4.4],[-5.45,-3.75,6,3.65],[5.45,-3.75,6,3.65]])
    face(k,tile,x,.003,z,w,d,w/2.8,d/2.8,true);
  face(k,wallPaint(facade,0xc49b84),0,1.82,-8.989,12,3.48,3,1);
  face(k,wallPaint(upperWalls,0xc1a990),0,4.8,-10.09,11.72,2.47,3,1);
  water(k,0,-.067,-3.75,4.86,3.54);
  for(const x of [-2.63,-2.28]){
    k.beam(0xa5babc,[x,.63,-3.57],[x,.63,-3.08],.032,"metal");
    k.beam(0xa5babc,[x,.63,-3.57],[x,-.04,-3.57],.032,"metal");
    k.beam(0xa5babc,[x,.63,-3.08],[x,-.08,-3.08],.032,"metal");
  }
  for(const x of [-4.65,4.72]){k.plant(x,0,-3.9,1.07,x>0?63:78);
    k.part("column","metal",0x3c3435,x,.54,-1.4,.07,1.05,.07);k.part("column","paint",0x734d3c,x,1.09,-1.4,.8,.07,.8);
    drinks(k,x,1.13,-1.4);}
  for(const x of [-5.3,5.1])k.plant(x,0,-7.5,1.54,x>0?93:20);
  for(const x of [-2.1,2.1]){k.part("column","metal",0x444b48,x,2.77,-7.0,.085,2.7,.085);
    k.part("ball","light",0xdd6b8e,x,4.0,-7.0,.19,.16,.16);}
  for(let i=0;i<5;i++)k.box(0xb3ada2,-1.28+i*.13,1.062,-7.02,.055,.025,.11);
  partyLamp(k,-3,2.35,-.6,0xe96395,38);partyLamp(k,2.1,2.2,-4.1,0x43babe,68);
  partyLights(k,13,3.1,-5.8);partyLights(k,10,5.9,-8.5);
}
export function installStudyFurniture(k:VenueKit){
  // The seat is at a conventional sitting height. Brass tacks and deep tufting catch the rim light.
  k.part("rounded","paint",0x412329,-1.7,.28,.4,1.16,.38,.93);
  k.part("rounded","paint",0x654037,-1.7,.472,.49,1.02,.105,.85);
  k.part("rounded","paint",0x513033,-1.7,.96,-.04,1.24,1.28,.18,-.12);
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){const x=-2.1+i*.24+(j%2)*.09;
    k.part("ball","metal",0x9c7754,x,.67+j*.24,.095-j*.027,.032,.029,.014);}
  for(const x of [-2.28,-1.12])k.part("rounded","paint",0x543137,x,.62,.43,.16,.23,1.0);
  k.box(0x8d897d,2.1,.43,-2.3,2.68,.86,2.14);
  k.box(0x65a9ac,2.1,.86,-2.3,2.48,.05,1.94,"glass");
  for(const x of [.80,3.4])k.box(0xc6b6a0,x,.92,-2.3,.18,.15,2.24);
  for(const z of [-3.31,-1.29])k.box(0xc6b6a0,2.1,.92,z,2.66,.15,.19);
  water(k,2.1,.899,-2.3,2.45,1.88);
  k.plant(4.65,0,-4.76,1.64,91);
  k.plant(-3.71,0,-3.05,1.03,25);
  partyLamp(k,2.1,1.8,-2.34,0x55bbbe,17);partyLamp(k,-3.42,1.53,-1.1,0xffa85a,22);
  const rand=random(64);
  for(let i=0;i<9;i++){const x=3.77+rand()*1.6,z=-3.35+rand()*2.15,w=.22+rand()*.34,h=.12+rand()*.25;
    k.box(i%2?0x923e4c:0xb3946d,x,h*.5+.02,z,w,h,w*.8);k.box(0xdcad57,x,h+.022,z,.06,.015,w*.82);
  }
  for(let i=0;i<12;i++){const a=i*.47;k.part("ball","light",0xf0d086,3.43+.17*Math.cos(a),1.018,-1.59+.08*Math.sin(a),.033,.034,.034);}
  for(const x of [-3.8,5.35]){k.part("column","metal",0x9b7854,x,.76,-2.1,.065,1.5,.065);k.part("column","light",0xefcb89,x,1.55,-2.1,.55,.46,.55);}
}
function mansion(k:VenueKit){
  hillLights(k,true);
  k.box(0x8d7563,0,-.12,0,17,.24,14);
  for(let i=-8;i<=8;i++){k.box(0x6e5e55,i,0,0,.012,.006,14);k.box(0x6e5e55,0,0,i,17,.006,.012);}
  k.box(0x606253,-5,2.85,-3.5,5.1,5.7,.3);
  k.box(0x5a6259,-7.4,2.85,.1,.3,5.7,8);k.box(0x655749,-2.55,2.45,-3.55,.26,4.9,.55);
  for(const x of [-6.9,-5.5,-4.1,-2.9]){k.box(0x938069,x,1.9,-3.32,.035,3.3,.04);}
  for(const y of [.25,3.55])k.box(0x8c7b61,-5,y,-3.32,4.65,.035,.06);
  for(let i=0;i<3;i++){k.box(0x9a784b,-6.12+i*1.22,2.03,-3.27,.93,1.1,.04);k.box(0x4b4d49,-6.12+i*1.22,2.03,-3.22,.78,.93,.04);}
  face(k,pbrSurface("granite_tile_02",0xc2aea0,.45),0,.019,0,17,14,7,6,true);
  face(k,pbrSurface("teak_veneer",0x866444,.6),-5,1.97,-3.34,4.62,3.85,2,1);
  installStudyFurniture(k);
  k.box(0x62838c,0,.84,-6.2,14,.07,.11,"metal");for(const x of [-5,-2,1,4])k.box(0x778380,x,.4,-6.2,.06,.87,.06,"metal");
}
function yacht(k:VenueKit){
  const actual=new VenueKit();buildYacht(actual);
  const built=actual.finish({x:0,y:-deckHeight,z:15.4,yaw:0});
  k.group.add(built.group);
  k.box(0x375967,0,-1.48,0,230,.18,175,"glass");
  hillLights(k,true);
  for(let i=0;i<10;i++){const x=-29+i*6.2,z=-25-(i%3)*6;k.box(0xd9c7af,x,1.9,z,.06,7,.06);k.beam(0x788c8f,[x-1,-.8,z],[x,5.2,z],.018);}
  drinks(k,2.08,.49,-1.62);
  partyLamp(k,-2.3,2.5,-.3,0xe36898,32);partyLamp(k,2.8,2.2,-2.65,0x51b8ce,48);
  partyLights(k,5.5,2.8,-2.0);
  for(const x of [-2.8,2.8])k.box(0x24252a,x,.45,-2.45,.5,.92,.47);
  return built.dispose;
}

function crossing(k:VenueKit){
  const s=mountainSpan,[ax,az]=s.a;
  const local=(p:Point):Point=>[p[0]-ax,p[1],p[2]-az];
  const positions:number[]=[],colors:number[]=[],indices:number[]=[];
  const color=new T.Color(),rand=random(72),n=97,step=38;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i-42)*step,z=(j-49)*step,h=region.terrainHeight(ax+x,az+z);
    positions.push(x,h-.45,z);
    const slope=Math.hypot(region.terrainHeight(ax+x+16,az+z)-h,region.terrainHeight(ax+x,az+z+16)-h)/16;
    color.setHex(h<3?0xb8a581:slope>.62?0x827e72:h>23?0x536e46:0x78876b).multiplyScalar(.88+rand()*.19);
    colors.push(color.r,color.g,color.b);
    if(i<n-1&&j<n-1){const a=j*n+i;indices.push(a,a+n,a+1,a+1,a+n,a+n+1);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
  k.custom(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.98}));
  k.box(0x668c98,0,.05,0,4100,.35,4100,"glass");
  for(const off of [-3.4,3.4]){
    for(let i=0;i<40;i++)k.beam(0x444849,local(s.cable(i/40,off)),local(s.cable((i+1)/40,off)),.15);
  }
  for(const [t,y] of [[0,s.fromY],[1,s.toY]]){
    const [x,,z]=local(s.cable(t,0));k.box(0x98998e,x,y,z,17,1.1,19);k.box(0x6d776c,x,y+5.7,z,17,.8,19);
    for(const dx of [-7.5,7.5])for(const dz of [-7.5,7.5])k.box(0x616861,x+dx,y+2.6,z+dz,.5,5.2,.5);
  }
  const cab=new VenueKit();cab.box(0x486a61,0,1.1,0,3.25,2.2,4.25);cab.box(0xaabec0,0,2,0,3.27,1.06,4.28,"glass");cab.box(0xd6cfad,0,2.65,0,3.48,.24,4.55);
  for(const x of [-1.6,1.6])for(const z of [-2,0,2])cab.box(0x435a54,x,2,z,.09,1.15,.1);
  cab.beam(0x474b43,[-1.1,2.7,0],[0,5.4,0],.10);cab.beam(0x474b43,[1.1,2.7,0],[0,5.4,0],.10);
  const body=cab.finish(origin);k.group.add(body.group);
  function sample(p:number){return s.cabin(.31+.16*p);}
  return {dispose:body.dispose,update(_t:number,p:number){const b=sample(p);body.group.position.set(b.x-ax,b.y,b.z-az);body.group.rotation.y=s.yaw;},
    camera(_t:number,p:number){const b=sample(p), end=s.cabin(.97);
      return {eye:[b.x-ax-s.ux*36+s.nx*17,b.y+9,b.z-az-s.uz*36+s.nz*17] as Point,
        aim:[b.x-ax+s.ux*26,b.y+7+(end.y-b.y)*.055,b.z-az+s.uz*26] as Point};}};
}
export function createEndingBackdrop(kind:Kind){
  const k=new VenueKit();let release:(()=>void)|undefined;
  let scenic:ReturnType<typeof crossing>|undefined;
  if(kind==="crossing")scenic=crossing(k);
  if(kind==="pool")pool(k);
  if(kind==="chair")mansion(k);
  if(kind==="yacht")release=yacht(k);
  const built=k.finish(origin);
  return {group:built.group,camera:scenic?.camera,
    update(time:number,p:number){scenic?.update(time,p);},
    dispose(){scenic?.dispose();release?.();built.dispose();}};
}
