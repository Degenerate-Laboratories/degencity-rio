import * as T from "three/webgpu";
import {attribute,float,floor,fract,fwidth,hash,interleavedGradientNoise,mix,mx_noise_float,normalWorld,renderGroup,screenCoordinate,smoothstep,step,texture,uniform,uv,vec2,vec3} from "three/tsl";
import { streetTexture } from "./street-detail-materials";

const styles=["copa","lapa","brick","flamengo","turquoise","hollowBrick","salmon","shutter"] as const;
export const facadeTexture=(style:number)=>streetTexture(styles[style]);

/** The day clock drives these: 1 at night, 1 in steady rain. Every façade material reads them, so they sit in the
 * shared render group: one buffer write per render as the clock moves them, not one per draw. */
export const cityNight=uniform(0).setGroup(renderGroup),cityWet=uniform(0).setGroup(renderGroup);
/** 0 by day, ramping to 1 once it is properly dark (cityNight ~0.45): vehicle head and tail lamps scale with it. */
export const lampGlow=smoothstep(.1,.45,cityNight);
// Where the glass of the two windows sits in each half of a bay photograph (u across the half, v up the storey),
// styles 0–3, the share of windows with a blind down (Lapa's sobrados have shutters instead) and the sill's
// underside, where rain streaks start.
const panes=[[.11,.90,.42,.74,.45,.14],[.22,.80,.34,.84,0,.07],[.15,.80,.40,.74,.5,.38],[.10,.87,.39,.81,.5,.38]];
/**
 * A bay façade whose UVs count (bay, storey): one texture tile is one storey of a two-window bay. Each window gets
 * its own glass tint, blind and reflectivity from a hash of its (column, storey) cell, and a share light up at
 * dusk. Builders shift each building's u by a whole number of tiles, so neighbours draw different windows.
 */
export function facadeMaterial(style:number,map=facadeTexture(style)){
  const material=new T.MeshStandardNodeMaterial({map,roughness:.84,side:T.DoubleSide});
  const [x0,x1,y0,y1,blinds,sill]=panes[style],st=uv(),photo=texture(map,st).rgb,paint=attribute("color","vec3");
  const half=vec2(st.x.mul(2),st.y),local=fract(half),cell=floor(half);
  // The paint's red-to-green ratio tells buildings apart; it holds steady up a wall whose colour is shaded by height
  // (the massing darkens toward its foot), where the red channel alone would split windows into bands.
  const seed=cell.x.mul(97).add(cell.y.mul(7919)).add(floor(paint.r.div(paint.g.max(.01)).mul(251)).mul(31));
  const r1=hash(seed),r2=hash(seed.add(1)),r3=hash(seed.add(2)),r4=hash(seed.add(3));
  // Antialiased pane mask; past a few pixels a storey it becomes the pane's share of the tile.
  const fw=fwidth(half).max(.002);
  const inside=(a:number,b:number,t:typeof fw.x,w:typeof fw.x)=>
    smoothstep(a,w.mul(1.5).add(a),t).mul(float(1).sub(smoothstep(w.mul(-1.5).add(b),float(b),t)));
  const sharp=inside(x0,x1,local.x,fw.x).mul(inside(y0,y1,local.y,fw.y));
  const far=smoothstep(.12,.45,fw.y),pane=mix(sharp,float((x1-x0)*(y1-y0)),far);
  // A blind hangs from the head of some windows, slatted, down to a random depth.
  const fromHead=float(y1).sub(local.y).div(y1-y0),drop=step(1-blinds,r2).mul(r3.mul(.75).add(.15));
  const blind=pane.mul(step(fromHead,drop)).mul(float(1).sub(far));
  const slats=step(.82,fract(local.y.mul(46))).mul(-.08).add(1);
  const glass=photo.mul(vec3(r1.mul(.22).add(.86),r4.mul(.12).add(.92),r2.mul(.2).add(.9)));
  // Weathering on walls only (not the massing's roofs): grime rising from the pavement over the first two metres,
  // and rain streaks running down from each sill. Both fade out where a storey is a few pixels.
  const upright=normalWorld.y.abs().oneMinus(),blot=mx_noise_float(vec2(st.x.mul(1.7),st.y.mul(.9))).mul(.5).add(.5);
  const grime=smoothstep(.05,.75,st.y).oneMinus().mul(blot.mul(.5).add(.5)).mul(.42);
  const underSill=inside(x0+.04,x1-.04,local.x,fw.x).mul(step(local.y,float(sill)));
  const runs=hash(floor(local.x.mul(31)).add(seed.mul(7))).mul(step(.35,r4));
  const streak=underSill.mul(runs).mul(local.y.div(sill)).mul(.3).mul(float(1).sub(far));
  const soil=grime.add(streak).mul(upright).min(.6);
  const wall=mix(photo.mul(paint),photo.mul(paint).mul(vec3(.55,.52,.46)),soil).mul(cityWet.mul(upright).mul(-.28).add(1));
  const fabric=mix(vec3(.5,.47,.42),vec3(.42,.46,.43),step(.7,r4)).mul(slats).mul(photo.dot(vec3(.3,.59,.11)).mul(.5).add(.75));
  material.colorNode=mix(mix(wall,glass,pane),fabric,blind);
  const clear=pane.mul(float(1).sub(blind));
  material.roughnessNode=mix(cityWet.mul(-.4).add(.84),r4.mul(.33).add(.12),clear);
  material.metalnessNode=clear.mul(r1.mul(.25).add(.05));
  // About a third of rooms are lit after dark: most warm, some under cool tubes, a blind glows through. Far off,
  // where a window is under a pixel, every pane glows at that share instead of flickering on and off.
  const lit=mix(step(r3,.34),float(.34),far).mul(pane).mul(float(1).sub(blind.mul(.45)));
  // The room's own photograph (curtain, frame, plants) shades the light, so a lit pane is not a flat card.
  const room=photo.dot(vec3(.3,.59,.11)).mul(1.3).add(.15);
  const lamp=mix(vec3(1,.6,.28),vec3(.72,.84,1),step(.8,r1)).mul(r2.mul(.5).add(.55));
  material.emissiveNode=lamp.mul(room).mul(lit).mul(cityNight);
  return material;
}
/** How far a mesh has dissolved in, 0–1, from its userData.dissolve (1 when unset). */
const shown=uniform(1).onObjectUpdate(({object})=>object?.userData.dissolve??1);
/** A copy of a material that draws a screen-space dithered share of each mesh: the pixels whose dither is under
 * the mesh's userData.dissolve, or with `out` the complementary pixels, so a detail mesh fading in and the massing
 * it replaces, given the same value, never overlap and never leave a hole. */
export function dissolving(material:T.NodeMaterial,out=false){
  const copy=material.clone(),dither=interleavedGradientNoise(screenCoordinate.xy);
  copy.maskNode=out?dither.greaterThanEqual(shown):dither.lessThan(shown);
  return copy;
}
export function roadTexture(){
  const texture=streetTexture("asphalt");
  // Street batches use roughly five metres per UV tile. Keep the visible aggregate at centimetre scale.
  texture.repeat.set(5,5);
  return texture;
}
/** Pedra portuguesa: small pale limestone setts with a lattice of black basalt bands, as on Rio's sidewalks.
 * One tile is 1.8 m, the pitch every sidewalk batch already uses. Drawn here, so it ships with no image. */
export function sidewalkTexture(){
  const size=512,stone=16,canvas=document.createElement("canvas");canvas.width=canvas.height=size;
  const c=canvas.getContext("2d")!;
  c.fillStyle="#8d877b";c.fillRect(0,0,size,size);
  let seed=7919;const rnd=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let j=0;j<size/stone;j++)for(let i=0;i<size/stone;i++){
    const x=i*stone,y=j*stone,across=(x+y+stone)%size,along=((x-y)%size+size)%size;
    // Two diagonal bands, one sett wide, cross once in every tile and make a diamond lattice across tiles.
    const dark=Math.min(across,size-across)<stone*.6||Math.min(along,size-along)<stone*.6;
    const shade=(dark?46:214)+Math.round((rnd()-.5)*(dark?22:30)),warm=dark?2:8;
    c.fillStyle=`rgb(${shade+warm},${shade+warm*.6},${shade-warm})`;
    const inset=1+rnd()*1.6,w=stone-inset-rnd()*1.4,h=stone-inset-rnd()*1.4;
    c.beginPath();c.roundRect(x+inset*.5+(rnd()-.5),y+inset*.5+(rnd()-.5),w,h,2.5);c.fill();
  }
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
  return texture;
}
export const waveTexture=()=>streetTexture("shore");

// Eight different two-pane apartment windows across one repeating strip. The
// world-space UV pitch keeps a 25-metre gallery from becoming one sheet of glass.
export function glazingTexture(){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=128;
  const c=canvas.getContext("2d")!;
  const rooms=["#798a88","#8e9790","#74878c","#989a8d","#748582","#899493","#78898c","#9b9c8e"];
  for(let i=0;i<8;i++){
    const x=i*64;
    const gradient=c.createLinearGradient(x,0,x+43,128);
    gradient.addColorStop(0,rooms[i]);gradient.addColorStop(.46,"#6b7d7b");gradient.addColorStop(1,"#506568");
    c.fillStyle=gradient;c.fillRect(x,0,64,128);
    if(i%3===0){
      c.fillStyle="#c5bda9";c.fillRect(x+3,4,27,84-i*5);
      c.fillStyle="#a29a8d";for(let y=7;y<84-i*5;y+=7)c.fillRect(x+3,y,27,2);
    }else if(i%3===1){
      c.fillStyle="#aba99a";c.beginPath();c.moveTo(x+35,3);c.lineTo(x+61,3);c.lineTo(x+61,114);c.lineTo(x+52,115);c.closePath();c.fill();
    }
    c.fillStyle="#414d4b"; c.fillRect(x,0,3,128);c.fillRect(x+31,0,2,128);
    c.fillStyle="#c0bdb1"; c.fillRect(x+3,0,1,128);c.fillRect(x+33,0,1,128);
  }
  c.fillStyle="#444e4b";c.fillRect(0,0,512,5);c.fillRect(0,123,512,5);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=T.RepeatWrapping;texture.anisotropy=4;return texture;
}
