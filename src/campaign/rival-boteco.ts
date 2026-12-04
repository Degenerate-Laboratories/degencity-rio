// The pin is the pavement outside the entrance. The invented floor plan runs along the contour.
import * as T from "three/webgpu";
import {pbrSurface} from "../world/surfaces";
import {VenueKit} from "../world/venue-kit";

export const aurelioBar={x:-1172.9,z:5190.79,name:"Bar do Aurélio · Ladeira dos Tabajaras"};
export function barMark(x:number,z:number,name:string){
  return {x:aurelioBar.x-x,z:aurelioBar.z-z,name};
}
export const barCounter=barMark(-1,-2.2,"Bar do Aurélio · balcão");
export const ledgerDesk=barMark(4,-3.2,"Bar do Aurélio · escritório");
const barFloor=.47;

export function buildBoteco(ground:number){
  const k=new VenueKit(),cream=0xe2cda2,green=0x285e53,trim=0xc7a262,timber=0x714838;
  const floor=barFloor;
  k.box(0x847971,1,floor-.65,-3.14,9.6,1.3,4.9);
  k.floor(1,-3.14,9.6,4.9,floor);
  k.elevation=floor;
  const tile=new T.PlaneGeometry(9.6,4.9).rotateX(-Math.PI/2);
  const uv=tile.getAttribute("uv");
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*4.8,uv.getY(i)*2.45);
  k.custom(tile,pbrSurface("terrazzo_tiles",0xe8ddbf,.38),1,.006,-3.14);
  for(let i=0;i<20;i++)k.box(0x827d72,-3.8+i*.5,.01,-3.14,.009,.006,4.9);
  for(let i=0;i<10;i++)k.box(0x827d72,1,.01,-5.59+i*.5,9.6,.006,.009);
  // Two shallow terrazzo steps facing the pavement.
  for(let i=0;i<2;i++){
    const z=-.52+i*.38,h=-.15-i*.15;
    k.box(0xb7ac92,-.9,h-.23,z,2.6,.46,.4);
    k.floor(-.9,z,2.6,.4,h);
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
  for(let i=0;i<5;i++)k.box(0x87948a,-1.1,2.44+i*.1,-.75,2.15,.08,.18,"metal");
  k.box(timber,1,3.1,-3.05,9.85,.22,5.25);
  k.box(green,1,2.98,-.52,9.8,.49,.3,"paint");
  k.box(green,-1,3.15,.39,4.3,.52,.08,"paint");
  k.label("BAR DO AURÉLIO",-1,3.15,.435,4,.41,"#244d42");
  for(let i=0;i<24;i++){
    const x=-3.64+i*.4,ink=i%2?0xbf703d:0xe5c78b;
    k.part("box","paint",ink,x,2.61,-.08,.4,.055,.96,.14);
    k.box(ink,x,2.48,.38,.4,.19,.055,"paint");
  }
  k.box(green,1,.7,-5.42,9.4,1.4,.05);
  k.box(trim,1,1.41,-5.38,9.4,.055,.05);
  k.wall(green,-1.18,.5,-3.58,4.25,1,.62);
  for(let i=0;i<13;i++)k.box(0x427c65,-3.12+i*.32,.5,-3.26,.26,.84,.035,"paint");
  k.part("rounded","mineral",0xc7b09a,-1.18,1.04,-3.58,4.44,.13,.84);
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
      const x=-3.17+i*.27,b=i%3?0x477752:0x9c6536,z=-5.2;
      k.part("column","glass",b,x,h+.18,z,.124,.29,.124);
      k.part("ball","glass",b,x,h+.32,z,.123,.085,.123);
      k.part("column","glass",b,x,h+.382,z,.055,.095,.055);
      k.part("column","paint",0xe8cea2,x,h+.17,z,.127,.087,.127);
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
  k.label("FIADO SÓ AMANHÃ",-1.66,2.69,-5.42,2.4,.3,"#547760");
  // Back office: table, open book with a blue cloth binding, receipts and pigeonholes.
  k.wall(timber,4,.38,-4.21,1.9,.76,.83);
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
  return k.finish({...aurelioBar,y:ground,yaw:Math.PI});
}
