import * as T from "three/webgpu";
import {cableSpans,mountainSpan} from "./bondinho";
import {islandFront} from "./praia-vermelha";
import {Sections,type Point} from "./bondinho-metalwork";

type Terminal=typeof mountainSpan.terminals[number];
const limestone=0xffefcf,green=0x286866,rail=0xc2c9b8,ochre=0xe8a34b;
const uv=(width:number,length:number)=>[0,0,width,0,width,length,0,length];

function platform(e:Terminal,stone:Sections,tiles:Sections,metal:Sections,streetEntrance:boolean,distant=false){
  // A skirt follows the terrain independently at every pier face. The deck stays level.
  function slab(left:number,right:number,rear:number,front:number,ramp=false){
    const level=(z:number)=>ramp?e.ramp(z):0;
    const ring:Point[]=[[left,level(front),front],[right,level(front),front],[right,level(rear),rear],[left,level(rear),rear]];
    tiles.face(ring,uv(right-left,front-rear),0xf2eee0);
    for(const [i,a] of ring.entries()){
      const b=ring[(i+1)%4],len=Math.hypot(a[0]-b[0],a[2]-b[2]);
      const bottom=(p:Point):Point=>[p[0],Math.min(p[1]-.42,e.ground(p[0],p[2])-2.4),p[2]];
      const lo=bottom(a),hi=bottom(b);
      stone.face([lo,hi,b,a],[0,lo[1],len,hi[1],len,b[1],0,a[1]],0xc7baa7);
    }
  }
  slab(-7,7,-10,-3.05);slab(-1.53,1.53,-3.05,islandFront);
  for(const side of [-1,1])slab(side<0?-7:5.27,side<0?-5.27:7,-3.05,6);
  for(let i=1;i<e.rampSections.length;i++)slab(-2.4,2.4,e.rampSections[i],e.rampSections[i-1],true);
  if(distant)return;
  function fence(x0:number,z0:number,x1:number,z1:number,ramp=false){
    const y=(z:number)=>ramp?e.ramp(z):0;
    const length=Math.hypot(x1-x0,z1-z0),n=Math.ceil(length/2.1);
    for(let i=0;i<=n;i++){
      const t=i/n,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t;
      metal.box([x,y(z)+.53,z],[.067,1.06,.067],green);
    }
    for(const h of [.48,1.05])metal.rod([x0,y(z0)+h,z0],[x1,y(z1)+h,z1],h>.5?.048:.026,rail);
  }
  if(!streetEntrance)fence(-1.47,5.9,1.47,5.9);
  for(const side of [-1,1]){
    fence(side*6.93,-9.8,side*6.93,5.9);
    fence(side*6.93,5.9,side*5.36,5.9);
    for(let i=1;i<e.rampSections.length;i++)fence(side*2.33,e.rampSections[i-1],side*2.33,e.rampSections[i],true);
    fence(side*2.5,-9.9,side*6.88,-9.9);
    for(const x of [side*1.47,side*5.35]){
      fence(x,-2.97,x,-1.05);fence(x,1.05,x,5.85);
      const inset=x+(Math.abs(x)>3?side:-side)*.13;
      metal.box([inset,.009,1.46],[.095,.016,8.94],ochre);
    }
    fence(side*1.67,-3.15,side*5.12,-3.15);
  }
}

function roof(metal:Sections,stone:Sections,e:Terminal,kind:"base"|"transfer"|"summit",distant=false){
  // Built-up roof sections share a drip edge and soffit, with a different span at each hill.
  const sections=kind==="transfer"?Array.from({length:13},(_,i)=>{
    const x=(i-6)*1.35;return [x,7.15+2.6*Math.cos(x/8.1*Math.PI/2)];
  }):kind==="base"?[[-8.1,6.75],[-1.8,8.8],[-1.8,7.65],[1,7.65],[8.1,6.75]]:[[-8.6,9.35],[-4.2,7.9],[.7,7.3],[4.7,8.2],[8.6,9.9]];
  const front=kind==="summit"?8.4:6.8,back=-11.8;
  for(let i=1;i<sections.length;i++){
    const [a,ay]=sections[i-1],[b,by]=sections[i],w=Math.hypot(a-b,ay-by);
    metal.face([[a,ay,front],[b,by,front],[b,by,back],[a,ay,back]],uv(w,front-back),kind==="base"?0xa4533d:0xd2ddcf);
    metal.face([[a,ay-.23,back],[b,by-.23,back],[b,by-.23,front],[a,ay-.23,front]],uv(w,front-back),limestone);
    for(const z of [back,front]){
      metal.box([(a+b)/2,(ay+by)/2-.24,z],[w,.45,.18],green,[0,0,Math.atan2(by-ay,b-a)]);
    }
    if(distant)continue;
    for(const z of [-9,-3.3,2.8]){
      metal.box([(a+b)/2,(ay+by)/2-.34,z],[w,.23,.17],kind==="transfer"?0x9e653f:green,[0,0,Math.atan2(by-ay,b-a)]);
    }
  }
  for(const [x,y] of [sections[0],sections[sections.length-1]]){
    metal.box([x,y-.14,(front+back)/2],[.14,.30,front-back],green);
    const side=Math.sign(x);
    for(const z of [-8.6,2.8]){
      const root=side*7.15,bottom=e.ground(root,z)-1.7;
      stone.box([root,(bottom+2.6)/2,z],[.64,2.6-bottom,1.02],0xb4b1a1);
      metal.rod([root,2.55,z],[x,y-.18,z],.18,green);
      const knee=x*.58,j=sections.findIndex(([u])=>u>=knee),[u,low]=sections[j-1],[v,high]=sections[j];
      const soffit=low+(high-low)*(knee-u)/(v-u)-.23;
      metal.rod([root,3.2,z],[knee,soffit,z],.13,green);
    }
  }
}

// The machinery gallery bears on two return walls beside the pedestrian entrance.
// A low wing takes the grade change and houses the workshop behind the platform.
function headhouse(e:Terminal,kind:"base"|"transfer"|"summit",wall:Sections,trim:Sections,distant=false){
  const base=kind==="base",peak=kind==="summit";
  const wingEnd=base?-19:peak?-14.8:-17.2;
  const z=(wingEnd-9.8)/2,length=-9.8-wingEnd,top=base?5.75:peak?6.7:5.25;
  const face=base?0xe5ac86:peak?0xede7cf:0xd1e2d2;
  for(const side of [-1,1]){
    const x=side*5.35,foundation=Math.min(e.ground(x,wingEnd),e.ground(x,-9.8)) - 2;
    wall.box([x,(foundation+top-1.34)/2,z],[5.0,top-1.34-foundation,length],face);
    trim.box([x,top-.78,z],[5.0,1.12,length],0x395a60);
    trim.box([x,top-.16,z],[5.36,.31,length+.44],limestone);
    // The deep beam extends to the sheave's bearing frame.
    trim.box([side*2.74,5.74,-8.55],[.38,.48,5.84],green);
    wall.box([side*2.77,2.82,-10.92],[.66,5.67,1.02],face);
    const outer=side*7.14;
    trim.box([outer,-.27,-2],[.36,.4,16.12],limestone);
    if(distant)continue;
    for(const where of [-8.7,-5.0,-1.2,2.6,5.67]){
      const low=Math.min(-.7,e.ground(outer,where)-1.65);
      wall.box([outer,(low-.46)/2,where],[.38,-.46-low,.34],0xb7aea4);
    }
    for(let along=wingEnd+.55;along< -9.8;along+=.92){
      trim.box([side*7.88,top-.76,along],[.22,1.15,.083],limestone);
      trim.box([side*2.83,top-.76,along],[.18,1.15,.083],limestone);
    }
    for(let w=3.18;w<7.75;w+=.9){
      trim.box([side*w,top-.76,-9.75],[.08,1.16,.17],limestone);
      trim.box([side*w,top-.76,wingEnd-.05],[.08,1.16,.17],limestone);
    }
    trim.box([x,top-1.42,z],[5.16,.14,length+.14],limestone);
    trim.box([x,1.38,wingEnd-.07],[1.42,2.76,.14],green);
    trim.box([x,2.83,wingEnd-.19],[1.73,.13,.41],limestone);
    trim.box([x+side*.47,1.04,wingEnd-.17],[.18,.045,.08],rail);
    // Louvered access panel at the load end of each wing.
    trim.box([side*5.42,1.36,-9.745],[1.5,2.72,.11],green);
    for(let j=0;j<12;j++)trim.box([side*5.42,1.66+.072*j,-9.66],[1.15,.032,.06],rail);
  }
  trim.box([0,5.87,-10.94],[6.24,.55,1.26],green);
  trim.box([0,5.14,-12.1],[6.1,.86,3.6],limestone);
  if(base)for(let z=-11;z<6;z+=1.45)
    trim.box([-1.82,8.23,z],[.15,1.12,.085],green);
}

function driveHouse(m:Sections){
  // The two haul tails turn round one horizontal sheave, under the louvred drive enclosure.
  const z=-5.55,y=5.2;
  for(const side of [-1,1]){
    m.rod([side*3.4,y,0],[side*3.4,y,z],.043,0x3d4647);
    for(const track of [-.49,.49])m.rod([side*3.4+track,5.4,0],[side*3.4+track,5.4,-3.4],.055,0x475256);
  }
  const rim=new T.TorusGeometry(3.4,.16,6,40),texcoords=rim.attributes.uv;
  for(let i=0;i<texcoords.count;i++)texcoords.setXY(i,texcoords.getX(i)*2*Math.PI*3.4,texcoords.getY(i)*2*Math.PI*.16);
  rim.rotateX(Math.PI/2);rim.translate(0,y,z);m.add(rim,ochre);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;m.rod([0,y,z],[Math.sin(a)*3.36,y,z+Math.cos(a)*3.36],.11,green);
  }
  m.rod([0,y-.34,z],[0,6.6,z],.48,green,16);
  m.box([0,6.47,z],[6.96,1.06,3.46],green);
  m.box([0,7.07,z],[7.22,.18,3.7],limestone);
  for(const side of [-1,1])for(let i=0;i<5;i++)
    m.box([0,6.10+i*.165,z+side*1.76],[6.60,.072,.14],rail,[-side*.24,0,0]);
  for(const x of [-2.5,2.5])m.box([x,5.81,-7.8],[.27,.25,5.6],green);
}

function signTexture(name:string,destination:string){
  const c=document.createElement("canvas");c.width=1024;c.height=144;
  const ctx=c.getContext("2d")!;
  ctx.fillStyle="#1d4c4c";ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle="#eac483";ctx.fillRect(18,16,7,111);ctx.font="bold 26px sans-serif";
  ctx.fillText(destination,48,45);
  ctx.fillStyle="#faf0d8";ctx.font="bold 63px sans-serif";ctx.fillText(name,44,112);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
export function createStations(group:T.Group,metal:T.Material,stone:T.Material,tiles:T.Material){
  const levels:{near:T.Group;far:T.Mesh}[]=[],roots:T.Group[]=[],meshes:T.Mesh[]=[],signs:T.MeshBasicMaterial[]=[];
  for(const s of cableSpans)for(const [i,e] of s.terminals.entries()){
    const kind=s===mountainSpan?(i?"summit":"transfer"):(i?"transfer":"base");
    const name=kind==="summit"?"Pão de Açúcar":kind==="base"?"Praia Vermelha":"Morro da Urca";
    const root=new T.Group();root.position.set(e.p[0],e.height,e.p[1]);root.rotation.y=e.yaw;group.add(root);roots.push(root);
    const detail=new T.Group();root.add(detail);
    const slab=new Sections(),deck=new Sections(),enamel=new Sections();
    platform(e,slab,deck,enamel,kind==="base");roof(enamel,slab,e,kind);driveHouse(enamel);headhouse(e,kind,slab,enamel);
    function mesh(g:T.BufferGeometry,m:T.Material,label:string){
      const o=new T.Mesh(g,m);o.name="Bondinho · "+name+" · "+label;detail.add(o);meshes.push(o);return o;
    }
    mesh(slab.finish(),stone,"abutments");mesh(deck.finish(),tiles,"boarding aprons");
    enamel.box([0,4.15,-3.75],[4.1,.64,.16],green);
    for(const x of [-1.77,1.77])enamel.rod([x,4.4,-3.75],[x,6.17,-3.75],.038,rail);
    if(kind==="base"){
      // A hanging sign faces the visitor approaching the island from the kerb.
      enamel.box([0,6.75,6.8],[5.84,.89,.17],green);
      for(const x of [-1.4,1.4])enamel.rod([x,7.18,6.8],[x,7.63,6.8],.04,rail);
    }
    mesh(enamel.finish(),metal,"station ironwork");
    const ink=new T.MeshBasicMaterial({map:signTexture(name,s===mountainSpan?"LINHA 02   /   EMBARQUE":"LINHA 01   /   EMBARQUE")});
    signs.push(ink);
    const labels=new Sections();
    function label(x:number,y:number,z:number,half:number,side:number){
      const h=half*.145;
      labels.face([[x-side*half,y-h,z],[x+side*half,y-h,z],[x+side*half,y+h,z],[x-side*half,y+h,z]],uv(1,1),0xffffff);
    }
    for(const side of [-1,1])label(0,4.15,-3.75+side*.084,2.02,side);
    if(kind==="base")label(0,6.75,6.89,2.85,1);
    // Name the entrance on the uphill lintel as well as the boarding side.
    label(0,5.15,-13.906,2.85,-1);
    mesh(labels.finish(),ink,"wayfinding");
    const proxy=new Sections();
    platform(e,proxy,proxy,proxy,kind==="base",true);roof(proxy,proxy,e,kind,true);headhouse(e,kind,proxy,proxy,true);
    proxy.box([0,6.4,-5.55],[7,1.35,3.7],green);
    const far=mesh(proxy.finish(),metal,"distant terminal");root.add(far);levels.push({near:detail,far});
  }
  return {focus(x:number,z:number){
    for(const {near,far} of levels){
      const origin=far.parent!.position;
      near.visible=Math.hypot(origin.x-x,origin.z-z)<190;far.visible=!near.visible;
    }
  },dispose(){for(const root of roots)root.removeFromParent();
    for(const m of meshes){m.geometry.dispose();m.dispose();}
    for(const ink of signs){ink.map?.dispose();ink.dispose();}
  }};
}
