// The pin is the pavement outside the entrance. The invented floor plan runs along the contour.
import * as T from "three/webgpu";
import {pbrSurface} from "../world/surfaces";
import {VenueKit} from "../world/venue-kit";

import {botecoFrontage} from "./boteco-frontage";
import {aurelioBar,barYaw} from "./rival-places";
const barFloor=1.57;

export function buildBoteco(ground:number){
  const k=new VenueKit(),cream=0xe2cda2,green=0x285e53,trim=0xc7a262,timber=0x714838;
  const floor=barFloor;
  k.box(0x847971,1,floor-1.5,-3.14,9.6,3,4.9);
  k.floor(1,-3.14,9.6,4.9,floor);
  k.elevation=floor;
  const tile=new T.PlaneGeometry(9.6,4.9).rotateX(-Math.PI/2);
  const uv=tile.getAttribute("uv");
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*4.8,uv.getY(i)*2.45);
  k.custom(tile,pbrSurface("terrazzo_tiles",0xe8ddbf,.38),1,.006,-3.14);
  for(let i=0;i<20;i++)k.box(0x827d72,-3.8+i*.5,.01,-3.14,.009,.006,4.9);
  for(let i=0;i<10;i++)k.box(0x827d72,1,.01,-5.59+i*.5,9.6,.006,.009);
  // Nine risers from the street to one dry, level floor across the slope.
  for(let i=0;i<9;i++){
    const z=-.51+i*.365,h=-(i+1)*.182;
    k.box(0xb6ac99,-1,h-.65,z,2.24,1.3,.37);
    k.box(0xd6c7a9,-1,h-.026,z+.175,2.27,.052,.046);
    k.floor(-1,z,2.24,.38,h);
  }
  k.wall(cream,1,1.5,-5.52,9.6,3,.16);
  for(const x of [-3.73,5.72])k.wall(cream,x,1.5,-3.12,.16,3,4.87);
  const plaster=new T.PlaneGeometry(9.4,2.95);
  const wallUV=plaster.getAttribute("uv");
  for(let i=0;i<wallUV.count;i++)wallUV.setXY(i,wallUV.getX(i)*4.7,wallUV.getY(i)*1.47);
  k.custom(plaster,pbrSurface("plaster_stone_wall_02",cream,.28),1,1.52,-5.429);
  k.wall(cream,2,1.5,-4.6,.15,3,1.8);
  k.wall(cream,2,1.5,-1.04,.15,3,.68);
  k.box(green,2,2.72,-2.54,.19,.55,2.36);
  // Front bay: masonry below the serving window, a raised shutter over the open entrance.
  k.wall(green,-2.99,.52,-.77,1.58,1.04,.17);
  k.wall(green,1.03,.52,-.77,1.9,1.04,.17);
  k.wall(cream,3.91,1.5,-.77,3.8,3,.18);
  for(const x of [-2.24,.05,2])k.wall(green,x,1.5,-.77,.12,3,.19);
  k.box(0xbda582,1,3.09,-3.1,9.85,.18,5.04);
  botecoFrontage(k);
  k.box(green,1,.7,-5.42,9.4,1.4,.05);
  k.box(trim,1,1.41,-5.38,9.4,.055,.05);
  k.wall(green,-1.18,.5,-3.58,4.25,1,.62);
  // Glazed backsplash and grout beneath the timber bottle racks.
  for(let row=0;row<6;row++)for(let col=0;col<17;col++){
    const shade=[0xd7d4b5,0xd2cbb0,0xdbd7b9,0xc8c7aa][(col*3+row*7)%4];
    k.box(row===4?0x699181:shade,-3.5+col*.32,1.51+row*.235,-5.402,.311,.228,.043,"paint");
  }
  for(const x of [-2.96,-.38]){
    k.beam(trim,[x,1.27,-5.39],[x,1.46,-5.05],.019);
    k.beam(trim,[x,1.81,-5.39],[x,2,-5.05],.019);
  }
  for(let i=0;i<13;i++)k.box(0x427c65,-3.12+i*.32,.5,-3.26,.26,.84,.035,"paint");
  k.part("rounded","mineral",0xac9174,-1.18,1.04,-3.58,4.44,.13,.84);
  const stone=new T.PlaneGeometry(4.38,.79).rotateX(-Math.PI/2);
  const granite=pbrSurface("granite_tile_02",0xe0c9ae,.36);granite.map!.repeat.set(2.9,.52);
  k.custom(stone,granite,-1.18,1.109,-3.58);
  k.box(0x91643a,-1.18,1.037,-3.15,4.37,.035,.018,"metal");
  // Glasses on the draining tray and a cut lime beside Aurélio’s board.
  k.part("rounded","metal",0x929a90,-2.68,1.128,-3.61,.92,.036,.38);
  for(let i=0;i<5;i++){
    const x=-2.99+i*.147;
    k.part("column","glass",0xa6c3b9,x,1.22,-3.60,.101,.158,.101);
    k.part("column","glass",0xd9ddd0,x,1.302,-3.60,.108,.014,.108);
  }
  k.part("rounded","mineral",timber,.46,1.139,-3.65,.59,.052,.34);
  for(const x of [.31,.44,.57])k.part("ball","leaf",0xa9bd64,x,1.196,-3.66,.103,.079,.103);
  k.beam(trim,[-3.18,.26,-3.04],[.81,.26,-3.04],.032);
  for(const [x,z] of [[-2.85,-3.01],[-2.04,-3.01],[1.32,-3.61]]){
    k.block(x,z,.42,.42);
    for(const s of [-1,1])for(const t of [-1,1]){
      k.beam(0x525b51,[x+.19*s,.01,z+.17*t],[x+.125*s,.67,z+.12*t],.021);
    }
    k.part("column","paint",0xa95e35,x,.69,z,.45,.085,.45);
  }
  for(const h of [1.48,2.02]){
    k.box(timber,-1.65,h,-5.23,3.55,.07,.38);
    for(let i=0;i<12;i++){
      if(h<2&&i>=7&&i<=9)continue; // his brother’s missing cup
      const x=-3.17+i*.27,b=[0x51724a,0x884c2f,0x708d75,0x685033][i%4],z=-5.2+.025*(i%2);
      k.part("column","glass",b,x,h+.18,z,.124,.29,.124);
      k.part("ball","glass",b,x,h+.32,z,.123,.085,.123);
      k.part("column","glass",b,x,h+.382,z,.055,.095,.055);
      k.part("column","paint",[0xe4c99f,0xcda264,0xcf975d][i%3],x,h+.17,z,.127,.087,.127);
      k.part("column","metal",0xbdab85,x,h+.436,z,.06,.024,.06);
    }
  }
  k.part("rounded","paint",0x343732,.92,2.09,-5.12,1.17,.77,.51);
  const screen=document.createElement("canvas");screen.width=384;screen.height=216;
  const tv=screen.getContext("2d")!;
  for(let stripe=0;stripe<8;stripe++){
    tv.fillStyle=stripe%2?"#457659":"#497f5a";tv.fillRect(stripe*48,0,48,216);
  }
  tv.strokeStyle="#cbd3ab";tv.lineWidth=2;
  tv.strokeRect(15,16,354,184);tv.strokeRect(15,60,54,100);tv.strokeRect(315,60,54,100);
  tv.beginPath();tv.moveTo(192,16);tv.lineTo(192,200);tv.stroke();
  tv.beginPath();tv.arc(192,108,26,0,Math.PI*2);tv.stroke();
  for(let i=0;i<12;i++){
    tv.fillStyle=i%2?"#f1c555":"#dfe6d8";
    tv.fillRect(44+(i*74)%289,40+(i*47)%135,5,9);
  }
  tv.fillStyle="#20362c";tv.fillRect(9,5,144,27);tv.fillStyle="#f1ebce";tv.font="bold 20px sans-serif";tv.fillText("CAS  1–1  VIS",14,26);
  const broadcast=new T.CanvasTexture(screen);broadcast.colorSpace=T.SRGBColorSpace;
  k.custom(new T.PlaneGeometry(.96,.54),new T.MeshBasicMaterial({map:broadcast,toneMapped:false}),.92,2.09,-4.855);
  for(let i=0;i<3;i++)k.box(0x9d9e92,1.22+i*.065,1.765,-4.853,.046,.022,.014,"metal");
  k.label("FIADO SÓ AMANHÃ",-1.66,2.69,-5.365,2.4,.3,"#547760");
  // Back office: table, open book with a blue cloth binding, receipts and pigeonholes.
  k.block(4,-4.21,1.9,.83);
  for(const dx of [-.84,.84])for(const dz of [-.32,.32])
    k.box(timber,4+dx,.36,-4.21+dz,.073,.72,.073);
  k.box(timber,4,.735,-4.21,1.9,.072,.83);
  k.box(0x553f35,4.6,.52,-4.27,.52,.4,.64);
  for(const y of [.42,.62]){
    k.box(timber,4.6,y,-3.94,.5,.183,.045);
    k.beam(trim,[4.53,y,-3.905],[4.67,y,-3.905],.012);
  }
  // The stool fits behind the accounts table. The visitor reads from its open side.
  for(const x of [4.51,4.87])for(const z of [-5.19,-4.87])k.box(timber,x,.205,z,.047,.41,.047);
  k.part("rounded","mineral",timber,4.69,.441,-5.03,.48,.065,.47);
  k.block(4.69,-5.03,.45,.44);
  k.box(0xe5d9b6,3.31,.783,-4.28,.26,.022,.37);
  k.box(0xbfb29b,3.37,.806,-4.27,.25,.018,.33);
  k.part("column","metal",0x635b50,3.23,.801,-4.49,.23,.055,.23);
  k.beam(0x725e44,[3.23,.82,-4.49],[3.23,1.18,-4.49],.017);
  k.beam(0x725e44,[3.23,1.18,-4.49],[3.43,1.29,-4.44],.017);
  k.part("ball","paint",0x607568,3.43,1.26,-4.44,.26,.13,.24);
  k.part("column","light",0xffe2a9,3.43,1.227,-4.44,.21,.018,.2);
  k.box(0x194782,4,.788,-4.18,.69,.047,.48,"paint");
  for(const side of [-1,1]){
    k.box(0xf1dfb1,4+side*.16,.816,-4.18,.303,.025,.436);
    const page=document.createElement("canvas");page.width=320;page.height=440;
    const pen=page.getContext("2d")!;
    pen.fillStyle="#f1e2b8";pen.fillRect(0,0,320,440);
    pen.font="italic 30px Georgia";pen.fillStyle="#293b52";
    const rows=side<0?["Contas • maio","05   F.   pago","05   F.   pago","05   F.   pago"]:["Maré Branca","domingo · 6","cadeiras","Rec. Ferraz"];
    rows.forEach((row,i)=>{const y=56+i*91;pen.fillText(row,18,y);pen.fillRect(16,y+12,278,1);});
    const map=new T.CanvasTexture(page);map.colorSpace=T.SRGBColorSpace;
    k.custom(new T.PlaneGeometry(.30,.435).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map,roughness:.93}),4+side*.16,.831,-4.18);
  }
  k.label("CONTAS DA CASA",4,2.23,-5.426,1.72,.27,"#724733");
  for(let i=0;i<6;i++){
    k.box(timber,3.2+.32*i,1.64,-5.3,.05,.56,.28);
    k.box(0xcfb48d,3.34+.32*i,1.45,-5.28,.17,.18,.19);
  }
  k.box(timber,4,1.34,-5.29,2,.075,.35);
  for(const x of [-1,4]){
    k.box(0x6a6254,x,2.96,-2.92,1.18,.07,.25);
    k.box(0xffe4ab,x,2.9,-2.92,1.06,.06,.18,"light");
  }
  const lamp=new T.PointLight(0xffe4bb,20,9,2);lamp.position.set(-.7,barFloor+2.68,-2.92);k.group.add(lamp);
  const officeLamp=new T.PointLight(0xffdfad,10,5.4,2);
  officeLamp.position.set(4,barFloor+2.75,-2.92);k.group.add(officeLamp);
  crewYard(k);
  return k.finish({...aurelioBar,y:ground,yaw:barYaw});
}

// The crew's yard in front of the bar: block walls on three sides, retaining the bank at the back corners, and a
// 7 m gate to the road with its steel leaf slid open. Plan metres, entrance on +z; the yard floor is level (the pad
// in world/geography.ts), and the walls run 2 m into the ground where the bank rises behind them.
function crewYard(k:VenueKit){
  k.elevation=0;
  // A poured cement floor wall to wall, worn plaster in grey.
  const slab=new T.PlaneGeometry(20,20.1).rotateX(-Math.PI/2),slabUV=slab.getAttribute("uv");
  for(let i=0;i<slabUV.count;i++)slabUV.setXY(i,slabUV.getX(i)*7,slabUV.getY(i)*7);
  k.custom(slab,pbrSurface("plaster_stone_wall_02",0x9d988e,.5),1,.035,4.45);
  const block=0xb9ae9c,cap=0xd8cdb8,steel=0x3d4a45,red=0xa4442e,blue=0x2f5f8f,front=14.5,back=-5.6;
  for(const x of [-9,11]){k.wall(block,x,.4,(front+back)/2,.24,4.8,front-back);k.box(cap,x,2.84,(front+back)/2,.34,.08,front-back);}
  for(const [a,b] of [[-9,-3.8],[5.8,11]]){k.wall(block,(a+b)/2,.9,back,b-a,5.8,.3);k.box(cap,(a+b)/2,3.84,back,b-a+.1,.08,.4);}
  for(const [a,b] of [[-9,-2.5],[4.5,11]]){k.wall(block,(a+b)/2,.4,front,b-a,4.8,.24);k.box(cap,(a+b)/2,2.84,front,b-a+.1,.08,.34);}
  for(const x of [-2.5,4.5])k.wall(cap,x,1.25,front,.42,3.3,.42);
  k.box(steel,-5.9,1.1,front-.35,6.8,2.2,.08,"metal");
  for(let i=0;i<14;i++)k.box(steel,-9.1+i*.5,1.1,front-.42,.05,2.2,.05,"metal");
  // Plastic tables and stools by the bar steps, crates against the side wall.
  for(const [x,z] of [[5,6],[-4.5,7.5]]){
    k.box(red,x,.72,z,.8,.04,.8,"paint");
    for(const [dx,dz] of [[-.35,-.35],[.35,-.35],[-.35,.35],[.35,.35]])k.box(red,x+dx,.36,z+dz,.04,.72,.04,"paint");
    for(const [dx,dz] of [[-.75,0],[.75,0],[0,.75]])k.box(red,x+dx,.23,z+dz,.36,.46,.36,"paint");
    k.block(x,z,1.1,1.1);
  }
  for(let i=0;i<4;i++)k.box(i%2?blue:red,10.4,.16+.32*(i%2),2+i*.62,.4,.3,.58,"paint");
  k.block(10.4,2.9,.5,2.6);
}
