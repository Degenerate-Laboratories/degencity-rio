import {PropMesh,type XYZ} from "./prop-mesh";

const cream=0xf3e9cf, steel=0xbac6c5,wood=0xb38b55;
const stripe=[0xe8a836,0x458b8a,0xc65a46,0x5386a5,0xb5ad60];

function canopy(m:PropMesh,x:number,z:number,h:number,r:number,color:number,awning=false) {
  const panels=awning?18:10;
  const at=(angle:number,reach:number,dy:number):XYZ=>[x+Math.sin(angle)*r*reach,h+dy*r,z+Math.cos(angle)*r*reach];
  for(let i=0;i<panels;i++) {
    const a=i*2*Math.PI/panels,b=(i+1)*2*Math.PI/panels,center=(a+b)/2;
    const peak=at(a,0,.40),ra=at(a,.59,.25),rb=at(b,.59,.25),rm=at(center,.59,.19);
    const ea=at(a,1,.045),eb=at(b,1,.045),em=at(center,.97,-.035);
    const ink=i%2===0?color:awning?color:cream;
    m.surface([...peak,...ra,...rm,...peak,...rm,...rb,...ra,...ea,...em,...ra,...em,...rm,...rm,...em,...eb,...rm,...eb,...rb],ink);
    if(awning||i%2===0){
      const fa=at(a,1,-.06),fb=at(b,1,-.06),fm=at(center,.97,-.13);
      m.surface([...ea,...fa,...fm,...ea,...fm,...em,...em,...fm,...fb,...em,...fb,...eb],ink);
    }
    if(!awning && i%2===0)m.beam([x,h+.18*r,z],ea,.009,steel);
  }
  m.part("sphere",color,[x,h+.405*r,z],[.09,.075,.09]);
}

export function parasolModel(variant:number) {
  const m=new PropMesh(),c=stripe[variant%stripe.length];
  m.part("pole",wood,[0,.97,0],[.042,1.94,.042]);
  canopy(m,0,0,1.64,1.13,c);
  return m.finish("Guarda-sol "+variant);
}

export function chairModel(variant:number) {
  const g=new PropMesh(),c=stripe[variant%stripe.length];
  for(const x of [-.252,.252]) {
    g.beam([x,.025,-.28],[x,.57,.22],.018,steel);g.beam([x,.025,.33],[x,.51,-.21],.017,steel);
    g.beam([x,.31,.14],[x,.86,.35],.017,steel);
    g.part("roundBox",cream,[x,.54,.01],[.065,.04,.39]);
  }
  for(const [y,z] of [[.31,-.23],[.34,.17],[.84,.345]])g.beam([-.249,y,z],[.249,y,z],.015,steel);
  for(let i=0;i<7;i++){
    const x=(i-3)*.064,cloth=i%3?c:cream;
    g.part("box",cloth,[x,.322,-.021],[.065,.019,.398],[-.073,0,0]);
    g.part("box",cloth,[x,.585,.257],[.065,.54,.018],[.324,0,0]);
  }
  return g.finish("Cadeira de praia "+variant);
}

export function coolerModel() {
  const g=new PropMesh();g.part("roundBox",0x567f95,[0,.187,0],[.56,.37,.36]);
  g.part("roundBox",cream,[0,.388,0],[.58,.062,.38]);
  for(const x of [-.28,.28])g.beam([x,.21,0],[x,.47,0],.013,0x505654);
  g.beam([-.28,.47,0],[.28,.47,0],.016,0x505654);
  return g.finish("Caixa térmica");
}

export function kioskModel(variant:number) {
  const g=new PropMesh(),theme=[0x498c86,0x7091a1,0xb46446][variant%3];
  // The counters are partially open, with a central service core and a separate shade roof.
  g.part("pole",0xaaa694,[0,.07,0],[6.1,.14,6.1]);
  g.part("taper",0x82a4a0,[0,.56,0],[3.86,.97,3.86]);
  g.part("pole",0xdcd7c3,[0,1.065,0],[4.12,.12,4.12],[0,0,0],.36);
  for(let i=0;i<36;i++){
    const a=i*Math.PI/18;
    g.part("box",i%3?wood:0x9f7849,[1.92*Math.sin(a),.55,1.92*Math.cos(a)],[.12,.86,.07],[0,a,0]);
  }
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,x=2.24*Math.sin(a),z=2.24*Math.cos(a);
    g.beam([x,.15,z],[x,2.80,z],.055,0xb2bbc0);
    g.beam([x,2.68,z],[0,3.54,0],.047,0x8b9588);
  }
  g.part("roundBox",0xd5ddcd,[.65,1.56,0],[1.15,1.90,1.78]);
  g.part("box",0x426565,[.056,1.72,0],[.032,1.37,1.60],[0,0,0],.20,.22);
  for(const y of [1.24,1.66,2.08]){
    g.part("box",steel,[.027,y,0],[.21,.037,1.52]);
    for(let i=0;i<6;i++)g.part("pole",i%2?0xa89158:0x65816d,[-.02,y+.108,-.60+i*.24],[.085,.20,.085]);
  }
  for(let i=0;i<11;i++)g.part("sphere",i%3?0x649245:0x8f9f53,[-.32+(i%4)*.23,1.2+Math.floor(i/6)*.18,1.39+(Math.floor(i/4)%2)*.21],[.21,.26,.22]);
  canopy(g,0,0,2.72,3.52,theme,true);
  return g.finish("Quiosque da orla "+variant);
}

export function beachBench() {
  const g=new PropMesh();
  for(const z of [-.70,.70])g.part("roundBox",0xa79b89,[0,.23,z],[.61,.46,.22]);
  for(let i=0;i<5;i++)g.part("roundBox",wood,[.24-i*.103,.478,0],[.092,.057,1.94]);
  g.part("roundBox",wood,[-.252,.73,0],[.05,.21,1.94],[-.02,0,-.09]);
  return g.finish("Banco da orla");
}

export function beachLight() {
  const m=new PropMesh();
  m.part("taper",0xc0c4be,[0,4.1,0],[.16,8.2,.16],[0,0,0],.42,.42);
  m.part("taper",0x858f88,[0,.55,0],[.24,1.1,.24]);
  for(const s of [-1,1]) {
    m.beam([0,7.4,0],[s*.68,8.03,0],.045,steel);
    m.beam([s*.68,8.03,0],[s*1.23,8.06,0],.038,steel);
    m.part("roundBox",0xaab4b3,[s*1.36,8.04,0],[.57,.11,.29]);
    m.part("roundBox",0xf6e9d2,[s*1.37,7.982,0],[.49,.019,.23]);
  }
  return m.finish("Iluminação da orla");
}

export function rackModel() {
  const g=new PropMesh(),mat=0x879c9c;
  for(const z of [-.66,0,.66]) {
    g.beam([-.32,.03,z],[-.32,.66,z],.032,mat);g.beam([.32,.03,z],[.32,.66,z],.032,mat);
    for(let i=0;i<6;i++) {
      const p=(j:number):XYZ=>[.32*Math.cos(j*Math.PI/6),.66+.18*Math.sin(j*Math.PI/6),z];
      g.beam(p(i),p(i+1),.032,mat);
    }
  }
  return g.finish("Bicicletário");
}

const digitSegments=[
  [[0,1],[.54,1]],[[.54,1],[.54,.5]],[[.54,.5],[.54,0]],[[0,0],[.54,0]],[[0,0],[0,.5]],[[0,.5],[0,1]],[[0,.5],[.54,.5]]
];
export function postoModel(number:number) {
  const g=new PropMesh(), pool=0xbed3c8;
  g.part("roundBox",0xe4dfcd,[0,1.27,0],[3.9,2.54,7.00]);
  for(let i=0;i<8;i++)g.part("box",0x647d77,[1.973,1.56,-2.92+i*.82],[.06,.70,.65],[0,0,0],.32);
  for(let i=0;i<4;i++)g.part("box",0xa9b7ac,[1.999,1.32+i*.13,0],[.083,.045,6.62]);
  g.part("roundBox",0xe5dcc8,[0,2.68,0],[4.58,.27,7.6]);
  g.part("roundBox",pool,[0,3.13,-1.09],[3,.77,3.1]);
  g.part("roundBox",0x48686c,[0,3.76,-1.09],[2.81,.58,2.92],[0,0,0],.28,.17);
  g.part("roundBox",0xf0ebd6,[0,4.14,-1.08],[3.44,.18,3.51]);
  for(const z of [-1.65,.69])g.beam([-1.9,2.78,z],[-1.9,3.54,z],.027,steel);
  g.beam([-1.9,3.54,-1.65],[-1.9,3.54,.69],.029,steel);
  for(const s of [-1,1]) {
    g.part("box",0x567e7b,[s*1.96,1.39,2.20],[.075,1.64,1.10]);
    for(const i of [[1,2],[0,1,6,4,3],[0,1,2,3,6],[5,6,1,2],[0,5,6,2,3],[0,5,6,4,2,3]][number-1]??[]){
      const [a,b]=digitSegments[i];g.beam([2.012*s,.92+a[1],2.47-a[0]],[2.012*s,.92+b[1],2.47-b[0]],.048,cream,1,0);
    }
  }
  return g.finish("Posto "+number);
}

export function exerciseBars() {
  const m=new PropMesh(),blue=0x41898b;
  for(let i=0;i<3;i++){
    const x=-1.06+i*1.06,h=1.22+i*.42;
    m.beam([x,0,-.54],[x,h,-.54],.044,blue);m.beam([x,0,.54],[x,h,.54],.044,blue);
    m.beam([x,h,-.54],[x,h,.54],.034,steel);
  }
  return m.finish("Aparelhos da praia");
}

export function volleyballNet(){
  const m=new PropMesh(),tape=0xf0e2a5;
  for(const x of [-4.65,4.65]){
    m.beam([x,-.08,0],[x,2.56,0],.054,0x997147,.85,0);
    m.part("pole",0x477d83,[x,.78,0],[.15,1.45,.15]);
  }
  m.part("box",tape,[0,2.37,0],[9.19,.077,.028]);
  m.part("box",tape,[0,1.43,0],[9.19,.038,.024]);
  for(let i=1;i<61;i++)m.part("box",0x606958,[-4.58+i*.15,1.89,0],[.011,.93,.009]);
  for(let i=1;i<6;i++)m.part("box",0x606958,[0,1.43+i*.155,0],[9.11,.011,.009]);
  const corners:XYZ[]=[[-4,.025,-8],[4,.025,-8],[4,.025,8],[-4,.025,8]];
  for(let i=0;i<4;i++)m.beam(corners[i],corners[(i+1)%4],.021,0xdcb865,1,0);
  return m.finish("Rede de vôlei");
}
