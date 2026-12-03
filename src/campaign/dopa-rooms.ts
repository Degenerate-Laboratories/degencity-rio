import * as T from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { VenueKit, type Point } from "../world/venue-kit";
import { pbrSurface } from "../world/surfaces";

import { bunkLinen, contactShadows, paintedFinish } from "./dopa-finishes";

const steel = 0x5c696c, enamel = 0x516569, biscuit = 0xd3caba;
export const serviceWindow = {x:-2.1, y:1.84, z:1.23, width:3.45, height:1.48, depth:.055};
export const cellGate = {closed:2.51, open:1.19, z:-.78, width:1.38};

function meshMaterial(k:VenueKit, geometry:T.BufferGeometry, color:number, x:number,y:number,z:number, roughness=.62) {
  return k.custom(geometry,new T.MeshStandardMaterial({color,roughness}),x,y,z);
}

// Scale the UVs in metres so each surface keeps the size of its aggregate or grain.
type Face = "front"|"back"|"left"|"right"|"floor";
function panel(x:number,y:number,z:number,w:number,h:number,
  face:Face,tile:number) {
  const g=new T.PlaneGeometry(w,h,6,4), uv=g.attributes.uv;
  const colors:number[]=[];
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    uv.setXY(i,u*w/tile,v*h/tile);
    const edge=Math.min(u,1-u,v,1-v);
    const tone=.82+.18*Math.min(1,edge*10);
    colors.push(tone,tone,tone);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors,3));
  if(face==="floor")g.rotateX(-Math.PI/2);
  if(face==="back")g.rotateY(Math.PI);
  if(face==="left")g.rotateY(Math.PI/2);
  if(face==="right")g.rotateY(-Math.PI/2);
  return g.translate(x,y,z);
}

export function stationSurfaces(k:VenueKit){
  const batches=new Map<T.Material,T.BufferGeometry[]>();
  function skin(material:T.Material,x:number,y:number,z:number,w:number,h:number,face:Face,tile:number){
    const group=batches.get(material)??[];
    group.push(panel(x,y,z,w,h,face,tile));batches.set(material,group);
  }
  const plaster=paintedFinish(false), tiles=paintedFinish(true);
  const flooring=pbrSurface("terrazzo_tiles",0xc9c5b7,.35);
  const wood=pbrSurface("teak_veneer",0xc0a078,.5);
  for(const mat of [plaster,flooring,wood])mat.vertexColors=true;
  skin(flooring,0,.083,0,11,9.7,"floor",2.85);
  skin(plaster,0,1.84,-4.596,10.63,3.52,"front",3.35);
  skin(plaster,-5.295,1.84,0,9.13,3.52,"left",3.35);
  skin(plaster,5.295,1.84,0,9.13,3.52,"right",3.35);
  for(const x of [-3.5,3.5]){
    skin(plaster,x,3.06,4.80,3.89,1.075,"front",3.35);
    for(const dx of [-1.72,1.72])skin(plaster,x+dx,1.85,4.80,.45,1.35,"front",3.35);
  }
  skin(plaster,0,1.82,-4.805,10.98,3.56,"back",3.35);
  skin(plaster,5.505,1.82,0,9.54,3.56,"left",3.35);
  skin(plaster,-5.505,1.82,0,9.54,3.56,"right",3.35);
  skin(plaster,-3.38,1.81,-1.105,3.86,3.46,"front",3.35);
  skin(plaster,-3.38,1.81,-1.258,3.86,3.46,"back",3.35);
  for(const x of [.55,3.22]){
    skin(plaster,x+.070,1.81,-2.73,3.85,3.45,"left",2.38);
    skin(plaster,x-.070,1.81,-2.73,3.85,3.45,"right",2.38);
    skin(tiles,x+.074,.66,-2.73,3.85,1.15,"left",.76);
    skin(tiles,x-.074,.66,-2.73,3.85,1.15,"right",.76);
  }
  skin(tiles,0,.66,-4.54,10.6,1.15,"front",.76);
  skin(tiles,-5.245,.66,0,9.12,1.15,"left",.76);
  skin(tiles,5.245,.66,0,9.12,1.15,"right",.76);
  skin(tiles,-3.38,.66,-1.263,3.86,1.15,"back",.76);
  skin(tiles,-3.38,.66,-1.102,3.86,1.15,"front",.76);
  for(const x of [-3.50,3.50])skin(tiles,x,.56,4.849,3.87,.98,"front",.76);
  contactShadows(k);
  skin(wood,-3.76,.857,-2.94,1.48,.79,"floor",1.75);
  skin(wood,-2.10,.66,1.421,3.22,.7,"front",2.1);
  for(const [material,panels] of batches){
    k.custom(mergeGeometries(panels),material);
    panels.forEach(p=>p.dispose());
  }
}

// Ribbing, the talk-through grille and the tray make the pane readable at eye level.
export function serviceGlass(k:VenueKit){
  const w=serviceWindow;
  const pane=k.custom(new T.BoxGeometry(w.width,w.height,w.depth),
    new T.MeshPhysicalMaterial({color:0xc0e6df,metalness:.12,roughness:.13,transparent:true,
      opacity:.17,depthWrite:false,clearcoat:.85}),w.x,w.y,w.z);
  pane.name="DOPA · laminated service window";
  for(const x of [w.x-w.width/2,w.x+.73,w.x+w.width/2])
    k.box(steel,x,w.y,w.z,.055,w.height+.08,.09,"metal");
  for(const y of [w.y-w.height/2,w.y+w.height/2]){
    k.box(steel,w.x,y,w.z,w.width+.08,.06,.092,"metal");
    k.box(0x719b95,w.x,y+.035,w.z+.026,w.width,.012,.022,"glass");
  }
  k.part("column","metal",0x889a99,-2.14,1.69,1.273,.215,.054,.215,Math.PI/2);
  for(let row=-2;row<=2;row++)for(let col=-2;col<=2;col++){
    if(row*row+col*col>5)continue;
    k.part("column","paint",0x354244,-2.14+col*.028,1.69+row*.028,1.303,.012,.003,.012,Math.PI/2);
  }
  k.box(steel,-2.18,1.131,1.22,.57,.021,.33,"metal");
  k.box(0x586764,-2.18,1.145,1.23,.49,.010,.25);
  k.label("GUICHÊ 01",-3.16,2.40,1.275,.90,.15,"#254957");
}

function tube(k:VenueKit, points:Point[],radius:number,color:number) {
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,"centripetal");
  const tube=new T.TubeGeometry(curve,20,radius,8,false);
  k.custom(tube,new T.MeshStandardMaterial({color,metalness:.61,roughness:.39}));
}

// One pressed seat shell follows a swept side profile. The rolled edges and
// tubular sled frame also read from the doorway, in profile.
function chair(k:VenueKit,x:number,z:number,turn:number){
  const c=Math.cos(turn),s=Math.sin(turn);
  const at=(a:number,b:number,d:number):Point=>[x+a*c+d*s,b,z-a*s+d*c];
  const profile=[[.235,.49],[.18,.46],[-.05,.45],[-.17,.47],[-.215,.56],[-.245,.77],[-.29,.88]];
  const xyz:number[]=[],indices:number[]=[];
  for(const [depth,y] of profile)for(let i=0;i<7;i++){
    const across=(i-3)/3;
    xyz.push(...at(across*.24,y+.033*across*across,depth+.015*across*across));
  }
  for(let row=0;row<profile.length-1;row++)for(let i=0;i<6;i++){
    const a=row*7+i;indices.push(a,a+1,a+7,a+1,a+8,a+7);
  }
  const shell=new T.BufferGeometry();shell.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  shell.setIndex(indices);shell.computeVertexNormals();
  k.custom(shell,new T.MeshStandardMaterial({color:0x586c69,roughness:.59,side:T.DoubleSide}));
  for(const a of [-.20,.20]){
    tube(k,[at(a,.46,.16),at(a,.38,.19),at(a,.12,.20),at(a,.105,.13),at(a,.105,-.20),at(a,.14,-.24),at(a,.46,-.16)],.014,steel);
  }
  k.block(x,z,.51,.58);
}

export function interviewRoom(k:VenueKit){
  k.wall(biscuit,-3.38,1.8,-1.18,3.86,3.6,.14);
  k.wall(biscuit,-1.45,1.8,-1.57,.14,3.6,.89);
  k.wall(biscuit,-1.45,1.8,-4.14,.14,3.6,1.02);
  k.box(biscuit,-1.45,2.97,-2.83,.14,1.26,1.70);
  for(const z of [-2.01,-3.63])k.box(steel,-1.44,1.21,z,.18,2.30,.06,"metal");
  k.box(steel,-1.44,2.35,-2.82,.18,.07,1.69,"metal");
  k.label("‹   DEPOIMENTOS",-.44,2.57,-4.53,1.62,.26,"#254957");
  k.box(0x47595c,-3.76,.81,-2.94,1.5,.085,.81,"paint");
  for(const dx of [-.64,.64])for(const dz of [-.31,.31])
    k.part("column","metal",steel,-3.76+dx,.44,-2.94+dz,.045,.74,.045);
  k.block(-3.76,-2.94,1.50,.81);
  chair(k,-3.97,-3.75,0);
  chair(k,-3.40,-2.12,Math.PI);
  k.box(0xb49364,-3.80,.868,-2.85,.36,.018,.27);
  k.box(0xe5dfcb,-3.80,.884,-2.83,.31,.012,.22);
  for(let i=0;i<5;i++)k.box(0x98a2a1,-3.80,.892,-2.90+i*.028,.22,.002,.004);
  k.part("rounded","metal",0x313d41,-4.21,.89,-3.03,.17,.065,.10);
  k.box(0x9dbeaf,-4.21,.925,-3.04,.07,.005,.035,"glass");
  k.box(0xc75443,-4.15,.925,-3.04,.012,.006,.012,"light");
  k.label("SALA DE DEPOIMENTO",-3.43,2.04,-4.53,2.12,.29,"#415c61");
  // A suspended task light gives the paperwork its own pool of warm light.
  for(const x of [-4.23,-3.31])k.beam(steel,[x,3.51,-2.94],[x,2.72,-2.94],.009);
  k.part("rounded","metal",steel,-3.77,2.67,-2.94,1.38,.11,.25);
  k.box(0xffe4b6,-3.77,2.609,-2.94,1.29,.02,.19,"light");
}

export function grille(k:VenueKit,x:number,z:number,width:number){
  const count=Math.max(2,Math.ceil(width/.145));
  for(let i=0;i<count;i++)
    k.part("column","metal",steel,x-width/2+.035+i*(width-.07)/(count-1),1.285,z,.034,2.42,.034);
  for(const y of [.14,1.06,2.46])k.box(steel,x,y,z,width,.055,.066,"metal");
}

function bunk(k:VenueKit,x:number,z:number){
  k.box(steel,x,.48,z,.77,.08,1.91,"metal");
  bunkLinen(k,x,z);
  for(const dx of [-.31,.31])for(const dz of [-.86,.86])
    k.part("column","metal",steel,x+dx,.27,z+dz,.04,.39,.04);
  k.block(x,z,.77,1.91);
}

function basin(k:VenueKit,x:number,z:number){
  // Revolve the outer lip and concave bowl as one ceramic profile.
  const profile=[[.065,0],[.078,.045],[.17,.115],[.218,.141],[.235,.14],[.233,.122],[.166,.052],[.056,-.032]];
  const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),28);
  g.scale(1,1,.86);
  const bowl=meshMaterial(k,g,0xe0e1d7,x,.81,z,.31);
  (bowl.material as T.MeshStandardMaterial).side=T.DoubleSide;
  k.part("column","metal",steel,x,.809,z,.038,.008,.038);
  tube(k,[[x,.79,z],[x,.63,z],[x,.55,z-.05],[x,.55,z-.23]],.025,steel);
  tube(k,[[x,.94,z-.21],[x,1.05,z-.20],[x,1.055,z-.10],[x,1.02,z-.092]],.012,steel);
  k.block(x,z,.46,.40);
}

export function custody(k:VenueKit){
  for(const x of [.55,3.22])k.wall(biscuit,x,1.81,-2.73,.13,3.48,3.87);
  const fixedWidth=1.25, fixedX=1.18;
  grille(k,fixedX,-.84,fixedWidth);k.block(fixedX,-.84,fixedWidth,.07);
  grille(k,4.78,-.81,.98);k.block(4.78,-.81,.98,.07);
  k.box(steel,2.92,2.53,-.79,4.78,.11,.11,"metal");
  k.label("CUSTÓDIA   /   01",1.84,2.73,-.70,2.55,.29,"#344f5b");
  k.label("02",4.70,2.73,-.70,.50,.29,"#344f5b");
  for(const [bedX,basinX] of [[1.11,2.67],[4.79,3.71]]){
    bunk(k,bedX,-3.25);basin(k,basinX,-4.27);
    k.box(steel,bedX,2.55,-4.54,.76,.36,.055,"metal");
    for(let i=0;i<5;i++)k.part("box","paint",0x929b93,bedX,2.418+i*.063,-4.497,.69,.030,.052,-.34);
    k.part("rounded","metal",steel,bedX,2.96,-4.47,.90,.18,.19);
    k.part("rounded","light",0xffe2b2,bedX,2.95,-4.368,.78,.12,.045);
  }
  k.box(0x526261,2.41,1.74,-4.52,1.17,.54,.06,"metal");
  k.label("EVIDÊNCIA 7714",2.41,1.83,-4.477,1.08,.21,"#344f5b");
  k.beam(0xbd965b,[2.41,1.62,-4.48],[2.41,1.58,-4.34],.022);
  k.beam(0xbd965b,[2.41,1.58,-4.34],[2.41,1.65,-4.33],.022);
}
