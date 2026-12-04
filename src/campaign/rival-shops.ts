import {rivalFace} from "./rival-face";
import {CastPerson} from "../client/cast-person";
import {VenueKit} from "../world/venue-kit";
import type {CampaignContext,Place} from "./types";

export const courier={x:-834.59,z:5718.25,yaw:Math.PI*5/12,name:"Rua Tenreiro Aranha · Luz’s kitchen"};
export const radio={x:-1209.71,z:5341.02,yaw:Math.PI*3/4,name:"Ladeira dos Tabajaras · radio repair"};
export const printer={x:-1339.37,z:4955.26,yaw:Math.PI*2/3,name:"Ladeira dos Tabajaras · print shop"};
function local(site:typeof courier,dx:number,dz:number){
  const cs=Math.cos(site.yaw),sn=Math.sin(site.yaw);
  return {x:site.x+dx*cs+dz*sn,z:site.z-dx*sn+dz*cs};
}
export const lunchQueue={...local(courier,2.9,1.6),name:"Luz’s kitchen · lunch queue"};
export type Shop="cart"|"radio"|"print";

export function shopKit(k:VenueKit,kind:Shop){
  const color={cart:0xa14d32,radio:0x4c7065,print:0x405879}[kind];
  k.box(0x9a9486,0,-.33,-1.82,4.36,.85,2.72);
  k.floor(0,-1.82,4.36,2.72,.095);k.elevation=.095;
  const left=-2.08,right=1.9,z=-1.24;
  k.wall(0xb5ab94,0,1.3,-3.08,4.36,2.6,.14);
  k.wall(color,left,1.28,-2.13,.12,2.56,2);
  k.box(0xddd2af,0,2.63,-1.92,4.55,.12,2.93);
  for(const x of [left,right])k.beam(0x5f6258,[x,0,-.58],[x,2.62,-.58],.039);
  k.box(color,0,2.57,-.52,4.42,.48,.21,"paint");
  k.label({cart:"COZINHA DA LUZ",radio:"RÁDIOS  •  SABIÁ",print:"GRÁFICA DA BETE"}[kind],0,2.57,-.407,3.98,.40);
  k.wall(color,-.48,.47,z,3.07,.94,.83);
  k.box(0xc3ae8c,-.48,.99,z,3.2,.10,.93);
  if(kind==="cart"){
    const steel=0xb8b9a6;
    k.part("column","metal",steel,-1.35,1.28,z,.62,.47,.62);
    k.part("column","metal",0x585e54,-1.35,1.53,z,.68,.055,.68);
    k.beam(0x493832,[-1.43,1.56,z],[-1.27,1.56,z],.03);
    for(let i=0;i<7;i++)k.part("column","paint",0xf3e9bc,-.43,1.056+i*.022,z,.39,.02,.39);
    for(let i=0;i<3;i++)k.part("rounded","metal",steel,.31,1.095+i*.10,z,.49,.10,.35);
    k.label("HOJE   •   ARROZ E FEIJÃO",-.6,1.88,-2.996,2.2,.38,"#394a3b");
  }else if(kind==="radio"){
    k.part("rounded","paint",0x76503d,-.35,1.29,z,.92,.49,.31);
    for(let i=0;i<9;i++)k.box(0xb79b6e,-.73+i*.048,1.29,z+.161,.023,.32,.018);
    k.label("84   92   108",-.08,1.38,z+.162,.29,.09,"#d5bd77","#312f26");
    for(const x of [-.19,.04])k.part("column","metal",0xe1c8a7,x,1.23,z+.182,.074,.034,.074,Math.PI/2);
    k.beam(0xa6aaaa,[-.72,1.50,z],[-1.05,2.09,z],.009);
    k.label("FUTEBOL   •   92",-.56,1.98,-2.996,1.68,.32,"#405b4a");
    for(let i=0;i<4;i++){
      k.part("rounded","paint",0x363e3c,.6+i*.28,1.77,-2.93,.23,.35,.1);
      k.box(0xb7a878,.6+i*.28,1.83,-2.87,.16,.06,.015);
    }
  }else{
    k.part("rounded","paint",0x344b48,-1.33,1.28,z,.75,.46,.6);
    for(const x of [-1.59,-1.08])k.beam(0x8d948e,[x,1.42,z],[x,1.75,z-.21],.055);
    k.beam(0xb9b3a0,[-1.64,1.74,z-.21],[-1.01,1.74,z-.21],.07);
    for(const [x,paper] of [[-.3,0xe4cc91],[.46,0xa8bfc3]])for(let i=0;i<6;i++)
      k.box(paper,x+(i%2)*.008,1.046+i*.014,z,.48,.013,.31);
    k.label("RIFA DA COZINHA",.04,1.93,-2.996,2.15,.39,"#7f3630");
    k.label("13",-.3,.83,-.808,.4,.24,"#debd77","#463627");
    k.label("31",.46,.83,-.808,.4,.24,"#9fb9c1","#313944");
  }
}

export function shopPeople(){
  const crowd=new Map<Place,CastPerson[]>();
  function update(c:CampaignContext,site:typeof courier,visible:boolean){
    const here=crowd.get(site);
    if(!visible||Math.hypot(c.player.x-site.x,c.player.z-site.z)>42){
      if(here){here.forEach(p=>p.dispose());crowd.delete(site);}return;
    }
    if(here)return;
    const cast:CastPerson[]=[];
    function person(skin:string,dx:number,dz:number,yaw:number){
      const p=new CastPerson(skin,"campaign",c.scene,dx*5+13),{x,z}=local(site,dx,dz);
      p.root.position.set(x,c.ground(x,z),z);p.root.rotation.y=yaw+site.yaw;cast.push(p);return p;
    }
    const keeper=person(site===courier?"luz":site===radio?"sabia":"dona-bete",site===radio?.63:0,-2.17,0);
    rivalFace(keeper,site===courier?"Luz":site===radio?"Sabiá":"Dona Bete");
    if(site===courier){
      person("crew-motoboy",2.6,.37,-2.5);
      person("city-student",3.2,2.48,-2.8);
      person("crew-flanelinha",3.76,3.54,-2.8);
    }
    crowd.set(site,cast);
  }
  return {update,dispose(){for(const cast of crowd.values())cast.forEach(p=>p.dispose());crowd.clear();}};
}
