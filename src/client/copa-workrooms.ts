import * as T from "three/webgpu";
import {hash} from "../world/geography";
import {beteSite,lunchKiosk,sabiaSite} from "../world/copa-workplaces";
import {pbrSurface,surfaceColor} from "../world/surfaces";
import type {VenueKit} from "../world/venue-kit";
import type {Room} from "./interiors";

const cream=0xe9d9b8,brass=0xb59355,iron=0x364240,wood=0x895732;
function tile(k:VenueKit,w:number,d:number){
  const m=pbrSurface("terrazzo_tiles",0xe4d7bf,.55);
  for(const t of [m.map,m.normalMap,m.aoMap])t?.repeat.set(w/1.8,d/1.8);
  k.custom(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),m,0,.016,0);
}
// The same two-colour master appears on the drying line, proof piles and street display.
function proof(k:VenueKit,x:number,y:number,z:number,w:number,h:number,ticketNumber:number){
  const c=document.createElement("canvas");c.width=512;c.height=352;
  const g=c.getContext("2d")!,blue=ticketNumber===31,ink=blue?"#18434d":"#783325",paper=blue?"#bed1c3":"#e8bc6d";
  g.fillStyle=paper;g.fillRect(0,0,512,352);g.fillStyle=ink;
  g.strokeStyle=ink;g.lineWidth=4;g.strokeRect(15,15,482,322);g.fillRect(29,36,454,4);
  g.font="bold 29px Georgia";g.fillText("RIFA DA COZINHA",34,84);
  g.font="18px sans-serif";g.fillText("ALMOÇO   •   FAROL DO LIDO",34,113);
  g.fillRect(30,130,450,2);g.font="bold 166px Georgia";g.fillText(String(ticketNumber),214,284);
  // Two ink plates: a lighthouse with a striped tower and the waves below its foot.
  g.beginPath();g.moveTo(70,260);g.lineTo(85,172);g.lineTo(105,172);g.lineTo(122,260);g.fill();
  g.fillRect(80,161,30,8);g.fillRect(85,151,20,9);g.fillStyle=paper;g.fillRect(81,204,28,10);
  g.fillStyle=ink;
  for(let i=0;i<3;i++){g.beginPath();g.moveTo(37,266+i*7);g.bezierCurveTo(76,251+i*7,113,282+i*7,169,265+i*7);g.stroke();}
  g.fillRect(30,297,450,2);g.font="15px sans-serif";g.fillText("GRÁFICA DA BETE    /    COPACABANA",34,322);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return k.custom(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,roughness:.92}),x,y,z);
}
function fascia(k:VenueKit,x:number,y:number,z:number,width:number,title:string,print:boolean){
  const canvas=document.createElement("canvas");canvas.width=1536;canvas.height=203;
  const g=canvas.getContext("2d")!,ink=print?"#edcca0":"#f6e4ac";
  g.fillStyle=print?"#6c3532":"#2a5246";g.fillRect(0,0,1536,203);
  g.strokeStyle=ink;g.lineWidth=3;g.strokeRect(9,9,1518,185);g.lineWidth=1;g.strokeRect(17,17,1502,169);
  g.fillStyle=ink;g.textAlign="center";
  g.font=print?"bold 104px Georgia,serif":"italic bold 108px Georgia,serif";
  g.fillText(title,768,128,1150);
  g.font="600 24px sans-serif";g.fillText(print?"TIPOGRAFIA     •     ENCADERNAÇÃO":"OFICINA DE SOM     •     ONDAS CURTAS",768,169);
  for(const x of [115,1421]){
    g.save();g.translate(x,101);g.lineWidth=3;
    for(const radius of [41,49]){g.beginPath();g.arc(0,0,radius,0,Math.PI*2);g.stroke();}
    g.font=print?"bold italic 45px Georgia":"36px Georgia";g.fillText(print?"Gb":"AM",0,13);g.restore();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  k.custom(new T.PlaneGeometry(width,1.17),new T.MeshStandardMaterial({map,roughness:.65,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.25}),x,y,z);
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
  const grain=surfaceColor("teak_veneer");grain.repeat.set(w/2,d/2);
  k.custom(new T.PlaneGeometry(w+.12,d+.12).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:grain,roughness:.62}),x,1.036,z);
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
  // Repair tickets hang from individual pigeonholes; larger jobs wait on the low shelf below.
  const sx=-4.35;
  k.wall(0x6c513d,sx,.6,-2.7,1.14,1.2,4.9,"paint");
  for(let row=0;row<3;row++)for(let col=0;col<6;col++){
    const y=1.49+row*.41,z=-4.67+col*.78;
    k.box(wood,sx,y-.17,z,1.05,.055,.78);
    k.box(wood,sx,y,z-.37,1.05,.39,.045);
    k.part("rounded","metal",col%2?0x676b62:0x767064,sx+.12,y-.015,z,.68,.25,.5);
    k.box(0xecd8a8,sx+.47,y,z,.018,.13,.24);
  }
  k.box(wood,sx,2.56,-2.72,1.14,.08,4.94);
  for(const x of [-2.73,2.73]){
    k.box(iron,x,.23,back+.57,.11,.46,.11);
    k.box(iron,x,.89,back+.57,.11,1.24,.11);
  }
  k.wall(0x587265,0,.51,back+.6,6.8,.98,.84,"paint");
  for(let i=0;i<6;i++){
    const x=-2.8+i*1.12;
    k.box(0x657d6c,x,.53,back+1.045,1.05,.76,.034,"paint");
    k.box(brass,x+.32,.72,back+1.08,.19,.038,.06,"metal");
  }
  // A hinged task lamp lets Sabiá swing light over the open set.
  k.part("column","metal",iron,2.08,1.075,-.82,.29,.06,.29);
  k.beam(iron,[2.08,1.1,-.82],[2.21,1.66,-.89],.025);
  k.beam(brass,[2.21,1.66,-.89],[1.90,1.94,-.68],.025);
  k.part("rounded","paint",iron,1.84,1.91,-.65,.30,.15,.22);
  k.box(cream,1.84,1.83,-.65,.25,.018,.18,"light");
  k.box(0x754e34,0,2.05,back+.36,6.8,2.65,.17,"paint");
  for(const y of [1.23,2.42]){
    k.box(wood,0,y,back+.51,6.95,.085,.75);
    for(let i=0;i<4;i++)dialSet(k,-2.47+i*1.61,y+.045,back+.57,[0x613e29,0x526b63,0x865542,0x51483c][i]);
  }
  k.label("FUTEBOL   ·   92 FM",0,2.08,back+.452,2.85,.38,"#ead29d","#324d47");
  // An open receiver on a service mat. Valves, coils and the soldering iron remain at the technician’s end.
  k.box(0x334943,-1.96,1.045,-.57,.96,.022,.69);
  k.box(0x858b77,-1.96,1.10,-.61,.73,.092,.4,"metal");
  for(let i=0;i<3;i++){
    const x=-2.19+i*.18;
    k.part("column","metal",brass,x,1.175,-.64,.093,.06,.093);
    k.part("rounded","glass",0x956649,x,1.28,-.64,.09,.16,.09);
  }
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
    proof(k,x,1.136,-.46,.64,.43,Number(n)).rotation.x=-Math.PI/2;
  }
  k.beam(iron,[-6.65,2.95,back+.42],[-.15,2.95,back+.42],.019);
  for(let i=0;i<4;i++){
    const x=-5.88+i*1.58;
    proof(k,x,2.43,back+.42,1.39,.96,i%2?31:13);
    for(const dx of [-.48,.48])k.box(brass,x+dx,2.91,back+.435,.053,.17,.05,"metal");
  }
  // A wheeled paper trolley between the press and the dispatch stock. Rolled posters rest on its lower rack.
  for(const x of [-7.54,-6.72])for(const z of [-1.62,.38]){
    k.part("column","paint",iron,x,.135,z,.22,.09,.22,0,0,Math.PI/2);
    k.beam(iron,[x,.23,z],[x,1.37,z],.03);
  }
  for(const y of [.32,.96])k.box(wood,-7.13,y,-.62,1.03,.075,2.18);
  k.block(-7.13,-.62,1.05,2.2);
  for(let i=0;i<8;i++){
    const x=-7.44+(i%4)*.205,y=.461+Math.floor(i/4)*.18;
    k.part("column","mineral",i%3?0xe1c79a:0xc3b49a,x,y,-.62,.18,1.91,.18,Math.PI/2);
    k.part("column","paint",0x7a6041,x,y,.34,.097,.016,.097,Math.PI/2);
  }
  for(let i=0;i<5;i++){
    const z=-1.36+i*.36;
    k.part("column","metal",0xb1b2aa,-7.14,1.14,z,.25,.28,.25);
    k.part("column","paint",[0x994644,0x337d80,0xc2a048,iron,0xdbccab][i],-7.14,1.29,z,.26,.03,.26);
  }
  // Run-in and delivery tables flank the cylinder. The paper passes below the two ink rollers.
  for(const x of [-4.7,-3.76])k.part("rounded","metal",iron,x,1.68,-.79,.13,.33,.59);
  for(const z of [-.72,-.94])k.part("column","paint",0x3b3933,-4.23,1.77,z,.17,.97,.17,0,0,Math.PI/2);
  k.box(0xbeb7a1,-4.25,1.29,-.08,1.19,.07,.47,"metal");
  proof(k,-4.21,1.334,-.12,.64,.42,13).rotation.x=-Math.PI/2;
  // The stamp is face-down on the ink pad, its handle fitting the printer’s palm.
  k.box(iron,-1.02,1.07,-.58,.36,.07,.28);
  k.box(wood,-1.02,1.14,-.58,.26,.08,.18);
  k.part("column","paint",0x513225,-1.02,1.24,-.58,.08,.15,.08);
  k.part("ball","paint",0x513225,-1.02,1.33,-.58,.14,.12,.14);
  // Shallow flat-file drawers keep stock flat.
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
  k.label("SAÍDA DE PEDIDOS",4.2,2.42,back+.275,4.2,.53,"#355752");
  k.label("AIRES SALDANHA   /   COPA",4.2,1.94,back+.275,3.36,.28,"#daccb4","#374a43");
  for(const x of [2.6,5.3])k.label("PAPEL   ↑",x+.38,.97,back+1.508,.58,.19,"#b59870","#493c31");

}
function workshop(print:boolean):Room{
  const site=print?beteSite:sabiaSite,{w,d}=site,h=w/2,f=d/2;
  const door=print?-3:0,wide=2.15,accent=print?0x863f3a:0x376457;
  const name=print?"GRÁFICA DA BETE":"RÁDIOS SABIÁ",paper=print?"#71362f":"#234f48";
  return {...site,name,zone:"copa",y:print?7.61:4.39,door,wide,shell:(print?48.8:41.5)-5.05,seed:hash(site.way),dot:paper,spots:{},
    guests:[{id:print?"dona-bete":"sabia",kind:"staff",speaker:print?"Dona Bete":"Sabiá",role:print?"bete":"sabia",x:door+.45,z:-1.78,yaw:0,seed:print?27:45}],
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
      for(const x of [-h+1.9,door+wide/2+1.26]){
        const z=f-.79;
        k.wall(wood,x,.52,z,1.55,1.04,.54,"paint");
        if(print){
          k.box(wood,x,1.57,z,1.22,1,.06);
          proof(k,x,1.57,z+.035,1.14,.85,x<door?13:31);
        }else{
          dialSet(k,x,1.04,z,0x86492f);
          k.label("ONDAS CURTAS",x,1.016,z+.275,1.08,.16,"#eee0c2","#305447");
        }
      }
      k.box(accent,(end-h)/2,3.64,f-.05,end+h,1.54,.34,"paint");
      fascia(k,(end-h)/2,3.67,f+.135,end+h-.36,name,print);
      k.box(brass,(end-h)/2,3.06,f+.33,end+h,.08,.95,"metal");
      for(const x of [-h+.8,end-.8]){
        k.box(brass,x,3.99,f+.43,.28,.07,.9,"metal");k.box(iron,x,3.93,f+.81,.46,.11,.21);
        k.box(cream,x,3.865,f+.79,.38,.018,.17,"light");
      }
      k.box(brass,(end-h)/2,4.28,f+.10,end+h-.12,.045,.08,"metal");
      // The open metal shop door lies back against its reveal.
      k.wall(iron,door-wide/2+.07,1.31,f-.79,.085,2.62,1.24,"metal");
      k.box(brass,door-wide/2+.14,1.08,f-1.16,.09,.32,.045,"metal");
      if(print){
        k.wall(cream,end+.14,2.1,f-.14,.28,4.2,.28);k.wall(cream,h-.19,2.1,f-.15,.38,4.2,.3);
        k.box(iron,bay,3.63,f-.13,h-end-.4,1.45,.32,"metal");
        for(let i=0;i<5;i++)k.box(0x73847d,bay,3.05+i*.095,f+.04,h-end-.45,.06,.06,"metal");
        k.label("EXPEDIÇÃO",bay,3.92,f+.051,4.2,.52,"#30443f");
      }
      k.inside=true;
      for(const x of [-h+.255,h-.255]){
        k.box(accent,x,.54,0,.06,1.08,d-.32,"paint");k.box(brass,x,1.12,0,.09,.055,d-.32,"metal");
      }
      for(const x of [door-1.8,door+1.8])pendant(k,x,-.5,2.73,4.24);
      if(print)printBench(k,-f);else radioBench(k,-f);
      k.inside=false;
    }};
}

// The same mapped concession and parasol setting as the waterfront instances. An open serving aisle replaces its solid core.
const kiosk:Room={...lunchKiosk,name:"Quiosque da Volta",bare:true,w:5.4,d:5.1,y:3.77,door:.65,wide:1.8,shell:0,seed:1108187508,dot:"#45827d",spots:{},
  guests:[{id:"crew-motoboy",kind:"staff",speaker:"Courier",x:1.66,z:-.45,yaw:-1.16,seed:16,role:"courier"},{id:"local-mate-vendor",kind:"staff",x:-.9,z:-1.62,yaw:.35,seed:6}],
  lights:[[0,2.6,-.5,0xffe8c4,14,5]],build(k){
    k.box(0xb7afa0,0,-.16,0,5.4,.32,5.1);k.floor(0,0,5.4,5.1,0);tile(k,5.4,5.1);
    const roof=k.custom(new T.ConeGeometry(3.97,1.06,8,1,true),new T.MeshStandardMaterial({color:0x538f86,flatShading:true,roughness:.78,side:T.DoubleSide}),0,3.38,0);roof.rotation.y=Math.PI/8;
    for(const x of [-2.48,2.48])for(const z of [-2.23,2.23]){
      k.beam(cream,[x,.02,z],[x,2.91,z],.065);k.block(x,z,.14,.14);k.beam(iron,[x,2.88,z],[0,3.8,0],.04);
    }
    for(let i=0;i<8;i++){
      const a=Math.PI/8+i*Math.PI/4,b=a+Math.PI/4;
      const x=3.9*Math.sin(a),z=3.9*Math.cos(a);
      k.beam(wood,[x,2.87,z],[0,3.88,0],.05);
      k.beam(wood,[x,2.87,z],[3.9*Math.sin(b),2.87,3.9*Math.cos(b)],.067);
    }
    k.box(wood,0,2.63,2.26,5.14,.36,.14);
    k.label("QUIOSQUE DA VOLTA",0,2.63,2.338,4.8,.34,"#295d56");
    bench(k,-.81,-.77,2.95,.79,0x537d75);
    for(let i=0;i<14;i++)k.box(wood,-2.17+i*.21,.48,-.36,.09,.81,.028);
    k.label("MARMITAS   •   RETIRADA",-.88,.79,-.337,2.1,.29,"#eee1b9","#37574e");
    for(let i=0;i<6;i++)k.part("rounded","metal",0xb9c4b8,-1.49+(i%3)*.4,1.10+Math.floor(i/3)*.11,-.67,.38,.1,.27);
    // The insulated display case has two bottle shelves and a gasket around its glazed door.
    k.wall(0x486c63,-2.17,1.05,-1.71,.68,2.1,.64,"paint");
    k.box(0x2f4743,-2.17,1.26,-1.375,.61,.94,.035);
    for(const y of [.86,1.24]){
      k.box(cream,-2.17,y,-1.33,.55,.025,.12);
      for(let i=0;i<4;i++){
        const x=-2.37+i*.13;
        k.part("column","glass",i%2?0x929d4d:0xcc9a50,x,y+.108,-1.31,.076,.18,.076);
        k.part("column","glass",0xa1a582,x,y+.22,-1.31,.035,.057,.035);
      }
    }
    k.beam(brass,[-1.84,1.02,-1.32],[-1.84,1.48,-1.32],.017);
    // A half-door into the work aisle, pinned open under the counter return.
    k.wall(0x427268,-2.18,.45,-.18,.09,.9,1.06,"paint");
    for(let i=0;i<6;i++)k.box(wood,-2.126,.47,-.62+i*.175,.023,.71,.12);

    k.label("GELADO",-2.17,1.89,-1.375,.46,.17,"#e4d6ad","#3d655c");
    for(let i=0;i<4;i++)k.box(0xabbaac,-2.17,.25+i*.115,-1.37,.45,.035,.026,"metal");
    for(let i=0;i<4;i++)k.part("ball","leaf",0x78804c,-.56+(i%2)*.19,1.17,-.74+Math.floor(i/2)*.2,.21,.26,.21);
    pendant(k,-.7,-.6,2.43,3.52);
  }};
export const copaWorkrooms=[workshop(false),workshop(true),kiosk];
