import * as T from "three/webgpu";
import {hash} from "../world/geography";
import {beteSite,lunchKiosk,sabiaSite} from "../world/copa-workplaces";
import {pbrSurface} from "../world/surfaces";
import type {VenueKit} from "../world/venue-kit";
import type {Room} from "./interiors";

const cream=0xe9d9b8,brass=0xb59355,iron=0x364240,wood=0x895732;
function tile(k:VenueKit,w:number,d:number){
  const m=pbrSurface("terrazzo_tiles",0xe4d7bf,.55);
  for(const t of [m.map,m.normalMap,m.aoMap])t?.repeat.set(w/1.8,d/1.8);
  k.custom(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),m,0,.016,0);
}
function pendant(k:VenueKit,x:number,z:number,h:number,ceiling:number){
  k.beam(iron,[x,h,z],[x,ceiling,z],.016);
  k.part("column","paint",iron,x,h,z,.46,.16,.46);
  k.part("column","light",0xffe2ae,x,h-.085,z,.4,.02,.4);
}
function dialSet(k:VenueKit,x:number,y:number,z:number,finish:number){
  k.part("rounded","paint",finish,x,y+.25,z,.9,.5,.32);
  for(let i=0;i<9;i++)k.box(brass,x-.38+i*.042,y+.25,z+.162,.019,.34,.02);
  k.label("84   92   108",x+.18,y+.31,z+.166,.33,.1,"#e6cc8d","#332924");
  for(const dx of [.09,.3])k.part("column","metal",brass,x+dx,y+.16,z+.18,.088,.05,.088,Math.PI/2);
  k.beam(0xb3af9b,[x-.28,y+.47,z],[x-.55,y+1.01,z],.011);
}
function bench(k:VenueKit,x:number,z:number,w:number,d:number,paint:number){
  k.wall(paint,x,.48,z,w,.94,d,"paint");k.box(wood,x,.99,z,w+.12,.09,d+.12,"paint");
  k.box(iron,x,.12,z+d/2+.01,w-.08,.15,.025,"metal");
}
function radioBench(k:VenueKit,back:number){
  bench(k,0,-.55,5.2,1,0x48615b);
  dialSet(k,-.7,1.045,-.4,0x74442c);
  k.label("CONSERTO   •   RETIRADA",1.05,.68,-.035,2.2,.3,"#294940");
  // The bench supply, analogue meter, vents and test leads beside the radio.
  k.part("rounded","metal",0x9a9d89,1.15,1.27,-.58,.73,.45,.41);
  k.label("V    0   •   12",1.07,1.33,-.365,.38,.15,"#d4c9a4","#323c36");
  for(const x of [.98,1.32])k.part("column","paint",0x4f4841,x,1.18,-.35,.09,.04,.09,Math.PI/2);
  for(const [i,color] of [0x963c2a,iron].entries()){
    k.beam(color,[1+i*.31,1.17,-.35],[.87+i*.22,1.055,-.13],.013);
    k.beam(color,[.87+i*.22,1.055,-.13],[.31+i*.09,1.055,-.22],.013);
  }
  k.box(0x754e34,0,2.05,back+.18,6.8,2.65,.17,"paint");
  for(const y of [1.23,2.42]){
    k.box(wood,0,y,back+.51,6.95,.085,.75);
    for(let i=0;i<4;i++)dialSet(k,-2.47+i*1.61,y+.045,back+.57,[0x613e29,0x526b63,0x865542,0x51483c][i]);
  }
  k.label("FUTEBOL   ·   92 FM",0,2.08,back+.29,2.85,.38,"#ead29d","#324d47");
  for(let i=0;i<8;i++)k.box(i%2?0x6f8e84:0x96a69a,-2.36+i*.24,.56,-.032,.19,.25,.035,"metal");
}
function printBench(k:VenueKit,back:number){
  bench(k,-3,-.55,5.35,1.07,0x6e3433);
  // Cast press cheeks, cylinder, bed, flywheel and hand crank.
  k.box(iron,-4.22,1.12,-.56,1.28,.16,.85,"metal");
  for(const x of [-4.71,-3.75]){
    k.part("rounded","metal",0x395552,x,1.43,-.55,.14,.66,.63);
    k.beam(brass,[x,1.45,-.53],[x,1.89,-.68],.06);
  }
  k.part("column","metal",0xb28d66,-4.23,1.58,-.51,.34,.98,.34,0,0,Math.PI/2);
  const wheel=k.custom(new T.TorusGeometry(.28,.034,8,36),new T.MeshStandardMaterial({color:iron,metalness:.53,roughness:.32}),-3.61,1.59,-.52);
  wheel.rotation.y=Math.PI/2;
  for(let i=0;i<5;i++){const a=i*2*Math.PI/5;k.beam(iron,[-3.61,1.59,-.52],[-3.61,1.59+.26*Math.cos(a),-.52+.26*Math.sin(a)],.018);}
  k.beam(wood,[-3.61,1.35,-.52],[-3.41,1.35,-.52],.038);
  for(const [x,n,color,ink] of [[-2.77,"13","#d5a447",0xd7a44b],[-1.78,"31","#96b3ba",0xa1b9b9]] as const){
    for(let i=0;i<7;i++)k.box(ink,x+.008*(i%2),1.05+i*.013,-.46,.65,.012,.44);
    k.label(n,x,.78,.001,.52,.28,color,"#3d322a");
  }
  for(let i=0;i<3;i++){
    const x=-5.45+i*1.58;
    k.box(wood,x,2.23,back+.16,1.37,1.83,.1);
    k.label(["RIFA  •  13","FEIRA DO LIDO","RIFA  •  31"][i],x,2.23,back+.217,1.21,1.65,["#b45b3e","#697e71","#c8a460"][i]);
  }
  // Shallow flat-file drawers keep stock flat. A packing shelf separates the register from the van bay.
  k.wall(0x867058,-3.6,.61,back+.78,5.2,1.22,1.18,"paint");
  for(let i=0;i<6;i++){
    k.box(wood,-3.6,.18+i*.177,back+1.38,5,.15,.05);
    for(const x of [-5,-2.2])k.box(brass,x,.18+i*.177,back+1.42,.26,.04,.04,"metal");
  }
  for(let i=0;i<3;i++)for(let j=0;j<2;j++){
    const x=3+i*1.15,y=.35+j*.7;
    k.wall(0xb49166,x,y,back+1,1.1,.68,1);
    k.box(cream,x,y,back+1.506,.12,.68,.01);
  }
}
function workshop(print:boolean):Room{
  const site=print?beteSite:sabiaSite,{w,d}=site,h=w/2,f=d/2;
  const door=print?-3:0,wide=2.15,accent=print?0x863f3a:0x376457;
  const name=print?"GRÁFICA DA BETE":"RÁDIOS SABIÁ",paper=print?"#71362f":"#234f48";
  return {...site,name,zone:"copa",y:print?7.61:4.39,door,wide,shell:(print?48.8:41.5)-5.05,seed:hash(site.way),dot:paper,spots:{},
    guests:[{id:print?"bia":"city-boteco",kind:"staff",role:print?"bete":"sabia",x:door+.45,z:-1.78,yaw:0,seed:print?27:45}],
    lights:[[door,2.95,-.25,0xffe7c6,28,7],[door,3.05,-3.5,0xffdaab,18,6],[print?5:3,3.15,f-1,0xffefd3,24,8]],
    build(k){
      k.box(cream,0,-.58,0,w,1.16,d);k.floor(0,0,w,d,0);tile(k,w,d);
      k.wall(cream,0,1.95,-f+.13,w,5,.26);
      for(const x of [-h+.12,h-.12])k.wall(cream,x,1.95,0,.24,5,d);
      k.box(cream,0,4.36,0,w,.25,d);
      // A deep shop sign and two recessed display lights shelter the entrance. The print garage shares its lintel.
      const end=print?1.05:h,bay=print?4.45:0;
      for(const [a,b] of [[-h,door-wide/2],[door+wide/2,end]]){
        const x=(a+b)/2,span=b-a;
        k.wall(accent,x,.29,f-.16,span,.82,.3,"paint");
        k.box(brass,x,.73,f-.14,span,.06,.27,"metal");
        const pane=k.custom(new T.BoxGeometry(span,2.13,.04),new T.MeshStandardMaterial({color:0xaac4be,transparent:true,opacity:.15,roughness:.14,depthWrite:false}),x,1.83,f-.19);
        pane.castShadow=false;
        for(const post of [a+.05,x,b-.05])k.box(iron,post,1.84,f-.15,.075,2.24,.13,"metal");
      }
      k.box(accent,(end-h)/2,3.64,f-.05,end+h,1.54,.34,"paint");
      k.label(name,(end-h)/2,3.64,f+.135,end+h-.5,.93,paper,"#ffe8bb");
      k.box(brass,(end-h)/2,3.06,f+.33,end+h,.08,.95,"metal");
      // Folded timber-and-glass entry door held open against its reveal.
      k.wall(iron,door-wide/2+.07,1.31,f-.79,.085,2.62,1.24,"metal");
      k.box(brass,door-wide/2+.14,1.08,f-1.16,.09,.32,.045,"metal");
      if(print){
        k.wall(cream,end+.14,2.1,f-.14,.28,4.2,.28);k.wall(cream,h-.19,2.1,f-.15,.38,4.2,.3);
        k.box(iron,bay,3.63,f-.13,h-end-.4,1.45,.32,"metal");
        for(let i=0;i<5;i++)k.box(0x73847d,bay,3.05+i*.095,f+.04,h-end-.45,.06,.06,"metal");
        k.label("EXPEDIÇÃO",bay,3.92,f+.051,4.2,.52,"#30443f");
      }
      k.inside=true;
      for(const x of [-h+.18,h-.18]){
        k.box(accent,x,.54,0,.06,1.08,d-.32,"paint");k.box(brass,x,1.12,0,.09,.055,d-.32,"metal");
      }
      for(const x of [door-1.8,door+1.8])pendant(k,x,-.5,2.73,4.24);
      if(print)printBench(k,-f);else radioBench(k,-f);
      k.inside=false;
    }};
}

// The same mapped concession and parasol setting as the waterfront instances. An open serving aisle replaces its solid core.
const kiosk:Room={...lunchKiosk,name:"Quiosque da Volta",bare:true,w:5.4,d:5.1,y:3.77,door:.65,wide:1.8,shell:0,seed:1108187508,dot:"#45827d",spots:{},
  guests:[{id:"city-motoboy",kind:"staff",x:1.66,z:-.45,yaw:-1.16,seed:16,role:"courier"},{id:"local-mate-vendor",kind:"staff",x:-.9,z:-1.62,yaw:.35,seed:6}],
  lights:[[0,2.6,-.5,0xffe8c4,14,5]],build(k){
    k.box(0xb7afa0,0,-.16,0,5.4,.32,5.1);k.floor(0,0,5.4,5.1,0);tile(k,5.4,5.1);
    const roof=k.custom(new T.ConeGeometry(3.97,1.06,8),new T.MeshStandardMaterial({color:0x538f86,roughness:.65,side:T.DoubleSide}),0,3.38,0);roof.rotation.y=Math.PI/8;
    for(const x of [-2.48,2.48])for(const z of [-2.23,2.23]){
      k.beam(cream,[x,.02,z],[x,2.91,z],.065);k.block(x,z,.14,.14);k.beam(iron,[x,2.88,z],[0,3.8,0],.04);
    }
    k.box(wood,0,2.81,2.26,5.14,.36,.14);
    k.label("QUIOSQUE DA VOLTA",0,2.82,2.338,4.8,.34,"#295d56");
    bench(k,-.81,-.77,2.95,.79,0x537d75);
    for(let i=0;i<14;i++)k.box(wood,-2.17+i*.21,.48,-.36,.09,.81,.028);
    k.label("MARMITAS   •   RETIRADA",-.88,.79,-.337,2.1,.29,"#eee1b9","#37574e");
    for(let i=0;i<6;i++)k.part("rounded","metal",0xb9c4b8,-1.49+(i%3)*.4,1.10+Math.floor(i/3)*.11,-.67,.38,.1,.27);
    k.wall(0x486c63,-2.17,1.05,-1.71,.58,2.1,.64,"paint");
    k.box(cream,-2.17,1.86,-1.37,.47,.28,.035);pendant(k,-.7,-.6,2.43,3.52);
  }};
export const copaWorkrooms=[workshop(false),workshop(true),kiosk];
