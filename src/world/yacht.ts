import * as T from "three/webgpu";
import {VenueKit,type Point} from "./venue-kit";
import {pbrSurface} from "./surfaces";

export const stern=-12,deckHeight=1.35;
const length=25.6;
const beamCurve=new T.SplineCurve([[0,2.64],[1.8,3.42],[4.8,3.81],[9.4,3.89],[13.2,3.84],[17.5,3.55],[20.5,2.87],[23.3,1.67],[25.6,.035]].map(([x,y])=>new T.Vector2(x,y)));
// Sample the longitudinal hull curve once. The profile serves the visual sheer,
// deck planking, rail sockets and the walkable surface.
const samples=beamCurve.getPoints(140);
function beam(d:number) {
  let i=1;while(i<samples.length-1&&samples[i].x<d)i++;
  const a=samples[i-1],b=samples[i];return T.MathUtils.lerp(a.y,b.y,T.MathUtils.clamp((d-a.x)/(b.x-a.x),0,1));
}
const rise=(d:number)=>.215*Math.max(0,(d-15)/(length-15))**2;

function cabinSkin(k:VenueKit) {
  const paint=0xe8e6dc,stainless=0xbfcbc8;
  for(const side of [-1,1]){
    // The aft salon opens to the cockpit. Side glass leans inward toward the sweeping roof.
    const positions:number[]=[];
    const stations=[[-19.8,2.58,2.49,3.77],[-21.2,2.70,2.53,3.91],[-24.4,2.72,2.48,3.91],[-27.5,2.56,2.32,3.8],[-29.8,2.11,1.93,3.48]];
    for(let i=0;i<stations.length;i++){
      const [z,w,v,h]=stations[i],foot:Point=[side*w,2.48,z],head:Point=[side*v,h,z];
      k.beam(paint,[side*w,deckHeight,z],foot,.071,"paint");
      k.beam(0x394747,foot,head,.049,"metal");
      if(i===0)continue;
      const [zp,wp,vp,hp]=stations[i-1];
      const a:Point=[side*wp,2.48,zp],b:Point=[side*vp,hp,zp];
      positions.push(...a,...foot,...head,...a,...head,...b);
      k.beam(0x344747,a,foot,.043);k.beam(stainless,b,head,.032);
      k.part("rounded","paint",paint,side*(wp+w)*.5,1.91,(z+zp)*.5,.13,1.10,zp-z+.04,0,side*Math.atan2(wp-w,zp-z));
    }
    const geom=new T.BufferGeometry();geom.setAttribute("position",new T.Float32BufferAttribute(positions,3));geom.computeVertexNormals();
    const window=new T.MeshPhysicalMaterial({color:0x70979a,roughness:.125,metalness:.12,clearcoat:.75,transparent:true,opacity:.54,depthWrite:false,side:T.DoubleSide});
    k.custom(geom,window);
    for(const z of [-22.6,-25.4,-27.9])k.block(side*(z < -27?2.48:2.63),z,.22,2.57);
    for(const z of [-20.2,-24,-27.8]) k.box(0xe9c892,side*2.28,3.73,z,.045,.025,2.18,"light");
    k.beam(stainless,[side*3.06,deckHeight,-14.92],[side*2.64,3.85,-16.18],.045);
  }
  // Rounded laminated roof and raked upper helm avoid the tall flat wall at the transom.
  k.part("rounded","paint",paint,0,3.97,-22.24,6.44,.28,14.61);
  k.part("rounded","mineral",0xa88b63,0,3.817,-19.62,5.86,.047,8.42);
  for(let j=0;j<21;j++)k.box(0x876e53,-2.72+j*.274,3.786,-18.8,.012,.018,5.21,"paint");
  k.part("rounded","glass",0x33535b,0,4.42,-25.68,4.37,.83,5.95,-.065);
  k.part("rounded","paint",paint,0,4.91,-25.44,4.67,.18,6.23);
  const windshield=new T.BufferGeometry();
  windshield.setAttribute("position",new T.Float32BufferAttribute([-2.20,4.02,-29.3,2.20,4.02,-29.3,1.95,4.85,-28.08,-2.20,4.02,-29.3,1.95,4.85,-28.08,-1.95,4.85,-28.08],3));
  windshield.computeVertexNormals();k.custom(windshield,new T.MeshStandardMaterial({color:0x34545b,metalness:.34,roughness:.14,side:T.DoubleSide}));
  for(const s of [-1,1])k.beam(paint,[s*2.2,4.02,-29.3],[s*1.95,4.85,-28.08],.055,"paint");
  k.part("ball","paint",paint,.78,5.41,-24.5,.78,.75,.78);
  k.beam(stainless,[-.25,4.96,-24.91],[-.25,6.16,-24.58],.061);
  k.part("rounded","paint",paint,-.25,6.12,-24.55,1.51,.14,.27);
  k.beam(stainless,[.19,4.94,-23.92],[.21,6.82,-23.62],.018);
  for(const s of [-1,1])k.box(s===1?0x7caa85:0xcd6653,s*2.36,4.79,-25.62,.08,.1,.29,"paint");
}

export function buildYacht(k:VenueKit) {
  const area=36,levels=[[-.53,0],[-.40,.35],[-.23,.64],[-.06,.78],[.073,.85],[.145,.873],[.64,.952],[1.16,.993],[1.24,1],[1.29,.995],[deckHeight,.98]];
  const pos:number[]=[],color:number[]=[],index:number[]=[],tint=new T.Color();
  const tx:number[]=[],uv:number[]=[],idx:number[]=[];
  const add=(d:number,j:number,side:number,co:number)=>{
    const [y,r]=levels[j];pos.push(side*beam(d)*r,y+rise(d),stern-d);tint.setHex(co);color.push(tint.r,tint.g,tint.b);
    return pos.length/3-1;
  };
  for(let i=0;i<area;i++){
    const a=length*i/area,b=length*(i+1)/area,za=stern-a,zb=stern-b;
    for(let j=0;j<levels.length-1;j++)for(const side of [-1,1]){
      const ink=j<3?0x37494d:j===3?0x4c6569:j===4?0x283f4a:j===8?0x58676b:0xe6e3d5;
      const p=add(a,j,side,ink),q=add(b,j,side,ink),r=add(b,j+1,side,ink),s=add(a,j+1,side,ink);
      if(side>0)index.push(p,q,r,p,r,s);else index.push(p,r,q,p,s,r);
    }
    for(const [d,z] of [[a,za],[b,zb]])for(const sign of [-1,1]){
      const x=beam(d)*.982*sign;tx.push(x,deckHeight+rise(d),z);uv.push(x/.84,z/2.62);
    }
    const v=tx.length/3-4;idx.push(v,v+1,v+2,v+1,v+3,v+2);
    k.floor(0,(za+zb)/2,Math.min(beam(a),beam(b))*1.95,b-a+.01,(_x,z)=>deckHeight+rise(stern-z));
  }
  const hull=new T.BufferGeometry();hull.setAttribute("position",new T.Float32BufferAttribute(pos,3));hull.setAttribute("color",new T.Float32BufferAttribute(color,3));
  hull.setIndex(index);hull.computeVertexNormals();const shell=k.custom(hull,new T.MeshPhysicalMaterial({vertexColors:true,roughness:.29,metalness:.08,clearcoat:.69,clearcoatRoughness:.17,side:T.DoubleSide}));shell.castShadow=true;
  const deck=new T.BufferGeometry();deck.setAttribute("position",new T.Float32BufferAttribute(tx,3));deck.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  deck.setIndex(idx);deck.computeVertexNormals();const teak=pbrSurface("teak_veneer",0xe3d4b8,.5);teak.side=T.DoubleSide;k.custom(deck,teak);
  // Flush black caulking follows the narrowing bow and stays inside the measured gunwales.
  for(let x=-3.67;x<3.75;x+=.15) {
    let start=0;while(start<length && Math.abs(x)>beam(start)*.97)start+=.25;
    let end=start;while(end<length && Math.abs(x)<beam(end)*.97)end+=.25;
    for(let a=start;a<end-.05;a+=3.15){
      const b=Math.min(end,a+3.15);k.beam(0x6f604c,[x,deckHeight+.009+rise(a),stern-a],[x,deckHeight+.009+rise(b),stern-b],.006,"paint");
    }
  }
  const claret=0x546e66;
  k.part("rounded","paint",0xdeddd2,0,.67,stern-.08,5.33,1.32,.36);
  k.label("MARÉ ALTA",1.60,.84,stern+.109,1.48,.29,"#465759","#f0e8d4");
  for(const s of [-1,1]){
    k.part("rounded","paint",0x9e8669,s*1.89,.52,stern+.40,1.72,.14,.96);
    k.part("rounded","paint",0xebe5d5,s*2.39,.89,stern+.17,.62,.52,.74);
    for(const d of [1,2.7,4.4,6.1,7.9,9.7,11.5,13.5,15.8,18.2,20.6,22.7,24.8]){
      const w=beam(d)*.96,x=s*w,y=deckHeight+rise(d);
      k.beam(0xc6cdca,[x,y,stern-d],[x,y+.70,stern-d],.021);
    }
    for(let a=0;a<length-.2;a+=.88) {
      const b=Math.min(a+.88,length);
      for(const h of [.37,.71])k.beam(h>.4?0xbac2bc:0x747e79,[s*beam(a)*.96,deckHeight+rise(a)+h,stern-a],[s*beam(b)*.96,deckHeight+rise(b)+h,stern-b],h>.4?.027:.012);
    }
    for(const z of [-18.7,-21.2,-23.7,-26.2,-28.7]) {
      const x=s*beam(stern-z)*.968;
      k.part("rounded","metal",0x97a5a4,x,.76,z,.072,.37,.93);
      k.part("rounded","glass",0x284651,x+s*.034,.76,z,.067,.29,.82);
    }
    k.part("rounded","paint",0xbda68a,s*2.77,deckHeight+.27,-17.15,.91,.54,3.20);
    k.block(s*2.77,-17.15,.91,3.20);
    k.part("rounded","paint",0xe5d8bc,s*3.12,deckHeight+.70,-17.19,.27,.56,3.26);
    for(let j=0;j<3;j++)k.part("rounded","paint",j%2?0xcfc4ab:0xdfd4be,s*2.76,deckHeight+.57,-16.13-j,.69,.16,.985);
    k.part("rounded","paint",claret,s*2.99,deckHeight+.87,-16.72,.22,.44,.47,0,0,s*.22);
  }
  k.beam(0xb3beb5,[1.06,deckHeight+.71,stern],[2.53,deckHeight+.71,stern],.033);
  k.beam(0xb3beb5,[-1.06,deckHeight+.71,stern],[-2.53,deckHeight+.71,stern],.033);
  const stone=pbrSurface("terrazzo_tiles",0xd7d0b8,.35);
  const bar=k.custom(new T.BoxGeometry(.92,.095,3.19),stone,1.68,deckHeight+1.04,-25.15);bar.castShadow=true;
  k.wall(0x8a7155,1.68,deckHeight+.50,-25.15,.74,.97,3.03,"paint");
  for(let j=0;j<6;j++)k.part("column","glass",j%2?0x99854e:0x648d7f,1.69,deckHeight+1.25,-24.10-j*.36,.10,.31,.10);
  k.part("rounded","paint",0xcabca5,-1.63,deckHeight+.39,-24.05,1.07,.69,3.17);k.block(-1.63,-24.05,.98,3.17);
  k.part("rounded","paint",0xddd4bd,-2.12,deckHeight+.82,-24.03,.23,.62,3.23);
  for(const z of [-23.01,-24.03,-25.05])k.part("rounded","paint",0xe1d5bf,-1.63,deckHeight+.79,z,.94,.15,.98);
  k.wall(0xd9d5c7,0,2.47,-29.64,4.23,2.26,.16,"paint");
  cabinSkin(k);
  k.anchor("marina.yacht.reception",0,deckHeight,-16.50);k.anchor("marina.yacht.salon",0,deckHeight,-24);
}
