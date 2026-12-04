import * as T from "three/webgpu";
import {pbrSurface} from "../world/surfaces";
import {VenueKit,random} from "../world/venue-kit";

// Signwriter's enamel panel across the lintel. Wear follows its edges and fixing holes.
function paintedSign(k:VenueKit){
  const canvas=document.createElement("canvas");canvas.width=1536;canvas.height=240;
  const g=canvas.getContext("2d")!,rng=random(48);
  g.fillStyle="#255854";g.fillRect(0,0,1536,240);
  g.strokeStyle="#d9bd82";g.lineWidth=5;g.strokeRect(16,14,1504,212);
  g.textAlign="center";g.fillStyle="#f3dfaf";g.font="bold 30px Georgia";
  g.fillText("•    S A N T A   M A R T A    •",768,54);
  g.fillStyle="#163c37";g.font="italic bold 147px Georgia";g.fillText("Bar do Aurélio",772,190);
  g.fillStyle="#ffedc6";g.fillText("Bar do Aurélio",768,185);
  for(let i=0;i<900;i++){
    const x=rng()*1536,y=rng()*240;
    if(y>22&&y<216&&rng()>.15)continue;
    g.fillStyle=rng()<.5?"#89775e":"#b59976";g.globalAlpha=.6;g.fillRect(x,y,1+rng()*7,1+rng()*2);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  k.box(0x805d41,-.7,3.32,.56,5.95,1.01,.14);
  k.custom(new T.PlaneGeometry(5.84,.92),new T.MeshStandardMaterial({map,roughness:.71}),-.7,3.32,.638);
}

// Residential storey over the business, its balcony slab bearing on the side walls below.
export function botecoFrontage(k:VenueKit){
  const ochre=0xca8e64,concrete=0xb5a79a,blue=0x507278,wood=0x765645;
  k.box(ochre,1,4.65,-3.25,9.51,3.05,4.66);
  const render=pbrSurface("plaster_stone_wall_02",0xffca96,.21);
  render.map!.repeat.set(4.7,1.52);render.normalMap!.repeat.copy(render.map!.repeat);
  k.custom(new T.PlaneGeometry(9.5,3.04),render,1,4.65,-.913);
  for(const x of [-2.38,.14,3.98]){
    const balcony=x===.14,h=balcony?1.99:1.06,cy=balcony?4.27:4.65;
    k.box(concrete,x,cy,-.85,1.74,h+.19,.17);
    k.box(wood,x,cy,-.74,1.57,h,.08);
    for(const side of [-1,1]){
      k.box(blue,x+side*.386,cy,-.68,.72,h-.1,.07,"paint");
      for(let j=0;j<8;j++)k.part("box","paint",0x668589,x+side*.386,cy-h*.38+j*h*.105,-.626,.59,.036,.058,-.23);
    }
    k.box(concrete,x,cy-h/2-.06,-.72,1.86,.09,.46);
  }
  // Ceramic breeze blocks ventilate the return wall above the office. Their
  // deep reveals catch the light from the street as the player rounds the bend.
  const side=5.78;
  k.box(0x453d35,side,4.66,-3.28,.09,1.14,2.28);
  for(let i=0;i<=3;i++)k.box(0xc1855f,side+.065,4.13+i*.35,-3.28,.15,.066,2.25);
  for(let i=0;i<=6;i++)k.box(0xc1855f,side+.065,4.66,-4.35+i*.355,.15,1.13,.066);
  for(let i=0;i<6;i++)for(let row=0;row<3;row++){
    const z=-4.18+i*.355,y=4.30+row*.35;
    k.part("box","mineral",0xb77b58,side+.057,y,z,.12,.052,.42,-.78);
  }
  k.box(concrete,side+.07,4.05,-3.28,.29,.086,2.43);
  k.box(0x637168,4.98,1.46,-.63,.44,.60,.16,"metal");
  k.part("column","glass",0xa8b8ae,4.98,1.53,-.527,.205,.065,.205,Math.PI/2);
  k.beam(0x79796e,[4.98,1.78,-.64],[4.98,2.61,-.64],.027);
  k.box(concrete,-.67,3.62,-.24,6.35,.18,1.62);
  for(let i=0;i<=19;i++)k.beam(blue,[-3.76+i*.326,3.71,.49],[-3.76+i*.326,4.55,.49],.018);
  k.beam(blue,[-3.8,4.56,.49],[2.49,4.56,.49],.033);
  for(const x of [-3.77,2.44])k.beam(blue,[x,4.55,.49],[x,4.55,-.89],.029);
  k.plant(1.8,3.72,-.05,.62,102);
  k.box(concrete,1,6.21,-3.22,9.81,.22,4.96);
  k.box(ochre,1,6.42,-.82,9.78,.31,.19);
  k.box(concrete,1,6.58,-.82,9.88,.075,.26);
  // Ribbed water tank with lid, pressure pipe and inspection ladder.
  k.part("column","paint",0x405b72,3.87,6.95,-2.87,1.7,1.26,1.7);
  for(const y of [6.43,6.77,7.11,7.47])k.part("column","paint",0x506c80,3.87,y,-2.87,1.75,.07,1.75);
  k.part("ball","paint",0x394f65,3.87,7.57,-2.87,1.86,.24,1.86);
  for(const x of [4.98,5.35])k.beam(0x70665a,[x,3.4,-.65],[x,6.83,-.65],.025);
  for(let i=0;i<11;i++)k.beam(0x817466,[4.98,3.54+i*.29,-.65],[5.35,3.54+i*.29,-.65],.022);
  k.beam(0xafb7a8,[5.61,.04,-.51],[5.61,6.27,-.51],.053);
  for(const y of [.8,2.6,4.5])k.box(0x666b60,5.61,y,-.53,.15,.045,.13,"metal");
  paintedSign(k);
  // A gooseneck over the sign throws a pool of warm light across the painted letters and the stair.
  k.beam(0x56605a,[-.7,3.83,.58],[-.7,4.06,1.1],.024);
  k.beam(0x56605a,[-.7,4.06,1.1],[-.7,3.98,1.34],.024);
  k.part("ball","metal",0x656f66,-.7,3.94,1.34,.36,.16,.31);
  k.part("column","light",0xffe4bb,-.7,3.89,1.34,.29,.022,.25);
  const signLamp=new T.PointLight(0xffdda1,17,7,2);
  signLamp.position.set(-.7,k.elevation+3.81,1.37);k.group.add(signLamp);
  // Steel shutter drum, nested slats, guide channels and bottom rail.
  k.part("column","metal",0x667476,-1.1,2.82,-.57,.41,2.33,.41,0,0,Math.PI/2);
  for(const x of [-2.21,.01])k.box(0x596465,x,1.39,-.622,.082,2.72,.15,"metal");
  for(let i=0;i<7;i++)k.box(i%2?0xa7afa7:0x849291,-1.1,2.38+i*.052,-.54,2.19,.049,.057,"metal");
  k.box(0x525c57,-1.1,2.34,-.54,2.23,.066,.095,"metal");
  // Monobloc patio chairs with splayed feet, curved rails and an open back.
  const floor=k.elevation;
  for(const [x,z,level,width] of [[-3.28,1.03,-1.28,2.26],[3.34,1.12,-.04,6.3]]){
    k.elevation=floor+level;
    k.box(0xb6a58d,x,-1.44,.93,width,2.3,3.26);
    k.floor(x,.93,width,3.26,-.29);
    // Expansion joints and the worn stone coping at the exposed edge.
    k.box(concrete,x,-.34,2.54,width+.04,.10,.12);
    for(const seam of [.25,1.02,1.79])k.box(0xa49885,x,-.289,seam,width,.007,.014);

    const top=.46,ink=0xe1cda4;
    k.block(x,z,.87,.87);
    k.part("rounded","paint",0xefcd80,x,top,z,.89,.069,.89);
    for(const sx of [-1,1])for(const sz of [-1,1])
      k.beam(ink,[x+sx*.37,-.29,z+sz*.37],[x+sx*.28,top-.03,z+sz*.28],.038,"paint");
    for(const side of [-1,1]){
      const cx=x+side*.77,cz=z+.13,red=0xae5443;
      k.block(cx,cz,.45,.46);
      k.part("rounded","paint",red,cx,.16,cz,.46,.064,.47);
      for(const a of [-1,1])for(const b of [-1,1])
        k.beam(red,[cx+a*.235,-.29,cz+b*.235],[cx+a*.17,.15,cz+b*.16],.029,"paint");
      for(const b of [-1,1]){
        k.beam(red,[cx+side*.16,.15,cz+b*.18],[cx+side*.257,.54,cz+b*.195],.035,"paint");
        k.beam(red,[cx-side*.14,.29,cz+b*.205],[cx+side*.20,.32,cz+b*.205],.025,"paint");
      }
      k.part("rounded","paint",red,cx+side*.24,.49,cz,.059,.145,.43,0,0,-side*.18);
    }
    k.part("column","metal",0xa8a798,x+.22,top+.10,z,.118,.15,.118);
    k.part("box","paint",0xf2e7cb,x+.22,top+.18,z,.085,.10,.031);
  }
  k.elevation=floor;
  // A handrail follows the higher terrace alongside the entrance stair.
  for(const z of [-.37,1.04,2.44])k.beam(0x476b63,[.23,-.34,z],[.23,.54,z],.025);
  k.beam(0x527b6c,[.23,.56,-.37],[.23,.56,2.44],.033);
  for(const x of [-3.48,4.92]){
    k.beam(0x554a3f,[x,2.62,-.68],[x,2.53,.92],.035);
    k.beam(0x554a3f,[x,2.21,-.68],[x,2.53,.92],.025);
  }
  k.box(0x884d37,1,2.61,.1,9.77,.08,1.92);
  for(let i=0;i<25;i++){
    const x=-3.65+i*.388,ink=i%2?0xc67d45:0xf1d49c;
    k.part("box","paint",ink,x,2.64,.12,.388,.077,1.95,.095);
    k.part("rounded","paint",ink,x,2.48,1.08,.39,.17,.068);
  }
  k.label("PRATO FEITO",3.89,1.85,-.65,2,.4,"#45534b");
  k.label("FEIJÃO   •   ARROZ   •   BIFE",3.89,1.53,-.65,2,.26,"#45534b");
  k.plant(5.64,-.29,1.9,.82,79);
}
