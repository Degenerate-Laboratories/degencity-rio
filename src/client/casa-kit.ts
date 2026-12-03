// What a house up the hill is built of, for Léo and Luana's home (casa.ts): surfaces painted in code (hollow brick,
// patched render, ceramic, burnished cement, the underside of a precast slab), walls with their openings cut, and the
// furniture, each piece a recipe of kit parts facing +z that `turned` places any way round.
import * as T from "three/webgpu";
import {random,type Point,type VenueKit} from "../world/venue-kit";

type Finish="mineral"|"paint"|"metal"|"glass"|"light"|"leaf";
type Shape="box"|"column"|"ball"|"blade"|"rounded";
type V3=[number,number,number];
type Ctx=CanvasRenderingContext2D;
/** The part of a VenueKit a recipe draws with. */
export interface Kit{
  part(shape:Shape,finish:Finish,color:number,x:number,y:number,z:number,w:number,h:number,d:number,rx?:number,ry?:number,rz?:number):void;
  box(color:number,x:number,y:number,z:number,w:number,h:number,d:number,finish?:Finish):void;
  beam(color:number,a:Point,b:Point,r:number,finish?:Finish):void;
  block(x:number,z:number,w:number,d:number):void;
  floor(x:number,z:number,w:number,d:number,height:number):void;
}
/** The kit turned `yaw` about (ox, oz): a recipe drawn facing +z comes out facing that way. Blocks keep to quarter turns. */
export function turned(k:Kit,ox:number,oz:number,yaw:number):Kit{
  const c=Math.cos(yaw),s=Math.sin(yaw),q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw),side=Math.abs(Math.round(s))===1;
  const at=(x:number,z:number):[number,number]=>[ox+c*(x-ox)+s*(z-oz),oz-s*(x-ox)+c*(z-oz)];
  const kit:Kit={
    part(shape,finish,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
      const [X,Z]=at(x,z),e=new T.Euler().setFromQuaternion(q.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz))));
      k.part(shape,finish,color,X,y,Z,w,h,d,e.x,e.y,e.z);
    },
    box(color,x,y,z,w,h,d,finish="mineral"){kit.part("box",finish,color,x,y,z,w,h,d);},
    beam(color,a,b,r,finish="metal"){const [ax,az]=at(a[0],a[2]),[bx,bz]=at(b[0],b[2]);k.beam(color,[ax,a[1],az],[bx,b[1],bz],r,finish);},
    block(x,z,w,d){const [X,Z]=at(x,z);k.block(X,Z,side?d:w,side?w:d);},
    floor(x,z,w,d,height){const [X,Z]=at(x,z);k.floor(X,Z,side?d:w,side?w:d,height);},
  };
  return kit;
}

// ---- Surfaces ----
const rgb=(r:number,g:number,b:number,a=1)=>`rgba(${r|0},${g|0},${b|0},${a})`;
/** A square painted tile that repeats, `metres` across. */
function tile(px:number,metres:number,seed:number,draw:(c:Ctx,s:number,r:()=>number)=>void){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=px;draw(canvas.getContext("2d")!,px,random(seed));
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;map.userData.metres=metres;
  return map;
}
/** A picture of its own: a poster, a screen, a box lid. */
export function picture(w:number,h:number,draw:(c:Ctx,w:number,h:number)=>void){
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;draw(canvas.getContext("2d")!,w,h);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
/** Soft blotches, drawn round the edges as well so the tile repeats without a seam. */
function mottle(c:Ctx,s:number,r:()=>number,n:number,size:number,alpha:number,light=.4){
  for(let i=0;i<n;i++){
    const x=r()*s,y=r()*s,rad=size*(.4+r()),v=r()<light?255:0,a=alpha*(.4+r()*.6);
    for(const ox of [-s,0,s])for(const oy of [-s,0,s]){
      if(x+ox+rad<0||x+ox-rad>s||y+oy+rad<0||y+oy-rad>s)continue;
      const g=c.createRadialGradient(x+ox,y+oy,0,x+ox,y+oy,rad);g.addColorStop(0,rgb(v,v,v,a));g.addColorStop(1,rgb(v,v,v,0));
      c.fillStyle=g;c.fillRect(x+ox-rad,y+oy-rad,rad*2,rad*2);
    }
  }
}
function cracks(c:Ctx,s:number,r:()=>number,n:number,alpha:number){
  c.lineWidth=1.1;c.strokeStyle=rgb(30,24,20,alpha);
  for(let i=0;i<n;i++){let x=s*(.1+r()*.8),y=s*(.1+r()*.8),a=r()*6.28;c.beginPath();c.moveTo(x,y);
    for(let j=0;j<9;j++){a+=(r()-.5)*1.1;x+=Math.cos(a)*s*.03;y+=Math.sin(a)*s*.03;c.lineTo(x,y);}c.stroke();}
}
/** Tijolo baiano laid bare: ribbed hollow blocks, the mortar squeezed out of the joints and never struck. */
const brickTile=()=>tile(512,1.2,11,(c,s,r)=>{
  c.fillStyle="#989286";c.fillRect(0,0,s,s);mottle(c,s,r,70,30,.14);
  const bw=s/4,bh=s/6;
  for(let row=0;row<6;row++){
    const tone=[0,1,2,3].map(()=>r());
    for(let i=-1;i<4;i++){
      const t=tone[(i+4)%4],R=156+t*26,G=88+t*18,B=62+t*14,x=i*bw+(row%2)*bw/2+3,y=row*bh+3,w=bw-6,h=bh-6;
      c.fillStyle=rgb(R,G,B);c.fillRect(x,y,w,h);
      for(let g=1;g<5;g++){c.fillStyle=rgb(R-40,G-28,B-20,.5);c.fillRect(x,y+h*g/5-1,w,2);c.fillStyle=rgb(R+26,G+18,B+12,.35);c.fillRect(x,y+h*g/5+1,w,1);}
      c.fillStyle=rgb(255,235,210,.10);c.fillRect(x,y,w,2);c.fillStyle=rgb(40,16,8,.18);c.fillRect(x,y+h-2,w,2);
    }
  }
  // Mortar squeezed over the joints.
  for(let i=0;i<150;i++){
    const row=Math.floor(r()*6),along=r()<.7,x=along?r()*s:(Math.floor(r()*4)*bw+(row%2)*bw/2),y=along?row*bh:row*bh+r()*bh,v=150+r()*24;
    c.fillStyle=rgb(v,v-4,v-12,.8);c.beginPath();c.ellipse(x,y,along?5+r()*13:3+r()*3,along?2.5+r()*3.5:5+r()*10,0,0,6.3);c.fill();
  }
  mottle(c,s,r,40,80,.10,.6);
});
/** Painted render, white for the material's colour to tint: trowel marks, damp, drips under nothing in particular. */
const renderTile=()=>tile(512,2.4,23,(c,s,r)=>{
  c.fillStyle="#e6e3db";c.fillRect(0,0,s,s);mottle(c,s,r,90,70,.075);mottle(c,s,r,500,5,.07);
  for(let i=0;i<16;i++){const x=r()*s,y=r()*s*.6,len=40+r()*150,g=c.createLinearGradient(0,y,0,y+len);
    g.addColorStop(0,rgb(60,50,40,.10));g.addColorStop(1,rgb(60,50,40,0));c.fillStyle=g;c.fillRect(x,y,2+r()*5,len);}
  cracks(c,s,r,1,.14);
});
/** Ceramic floor laid a room at a time from whatever the depot had: beige, with the odd one out and a few cracked. */
const ceramicTile=()=>tile(1024,3.6,37,(c,s,r)=>{
  c.fillStyle="#6b6253";c.fillRect(0,0,s,s);
  const n=8,t=s/n,odd:Record<number,[number,number,number]>={9:[176,112,78],27:[210,200,184],38:[168,150,118],52:[150,170,172]};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const [R,G,B]=odd[j*n+i]??[198+r()*10,180+r()*10,148+r()*10];
    c.fillStyle=rgb(R,G,B);c.fillRect(i*t+2,j*t+2,t-4,t-4);
    for(let d=0;d<26;d++){c.fillStyle=rgb(90,70,50,.05+r()*.07);c.fillRect(i*t+3+r()*(t-8),j*t+3+r()*(t-8),1+r()*2.5,1+r()*2.5);}
    const g=c.createLinearGradient(i*t,j*t,i*t+t,j*t+t);g.addColorStop(0,rgb(255,255,255,.07));g.addColorStop(1,rgb(0,0,0,.06));c.fillStyle=g;c.fillRect(i*t+2,j*t+2,t-4,t-4);
  }
  cracks(c,s,r,4,.5);mottle(c,s,r,40,90,.06,.2);
});
/** A poured floor: grey as it sets, or burnished with red oxide and wax (vermelhão). */
const cementTile=(R:number,G:number,B:number,seed:number)=>tile(512,2.4,seed,(c,s,r)=>{
  c.fillStyle=rgb(R,G,B);c.fillRect(0,0,s,s);mottle(c,s,r,110,60,.09);
  for(let i=0;i<1400;i++){const v=r()<.5?255:0;c.fillStyle=rgb(v,v,v,.03+r()*.05);c.fillRect(r()*s,r()*s,1+r()*2,1+r()*2);}
  cracks(c,s,r,5,.35);
});
/** Small wall tiles, white with a pale blue one here and there. */
const bathTile=()=>tile(256,.6,41,(c,s,r)=>{
  c.fillStyle="#8f928c";c.fillRect(0,0,s,s);
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){const blue=(i*3+j*5)%7===0,v=r()*8;
    c.fillStyle=blue?rgb(150+v,196+v,208+v):rgb(226+v,230+v,226+v);c.fillRect(i*64+2,j*64+2,60,60);
    c.fillStyle=rgb(255,255,255,.18);c.fillRect(i*64+2,j*64+2,60,5);}
});
/** Under a precast slab: concrete joists, and the clay blocks laid between them. */
const lajeTile=()=>tile(512,1.26,53,(c,s,r)=>{
  const m=s/3;
  for(let i=0;i<3;i++){
    c.fillStyle="#a39f95";c.fillRect(i*m,0,m,s);
    for(let j=0;j<7;j++){const t=r(),y=j*s/6.3;c.fillStyle=rgb(150+t*20,98+t*14,74+t*12);c.fillRect(i*m+40,y+2,m-42,s/6.3-4);
      c.fillStyle=rgb(60,30,18,.25);for(let g=1;g<4;g++)c.fillRect(i*m+40+(m-42)*g/4,y+2,2,s/6.3-4);}
  }
  for(let i=0;i<70;i++){const v=165+r()*30;c.fillStyle=rgb(v,v,v-8,.55);c.beginPath();c.ellipse(r()*s,r()*s,3+r()*10,2+r()*6,r()*3,0,6.3);c.fill();}
  mottle(c,s,r,90,70,.14,.7);
});
/** Fibre-cement roofing sheet, weathered. */
const sheetTile=()=>tile(256,.88,61,(c,s,r)=>{
  for(let x=0;x<s;x++){const v=150+46*Math.cos(x*Math.PI*2/32);c.fillStyle=rgb(v,v,v-6);c.fillRect(x,0,1,s);}
  mottle(c,s,r,50,40,.16,.25);
  for(let i=0;i<10;i++){const x=r()*s;c.fillStyle=rgb(40,46,30,.10);c.fillRect(x,0,3+r()*8,s);}
});
/** Chita, the flowered cotton sold by the metre. */
const chitaTile=()=>tile(256,.7,71,(c,s,r)=>{
  c.fillStyle="#b9242f";c.fillRect(0,0,s,s);
  const inks=["#f3c63c","#f6efe2","#f08fb0","#35b3a6"];
  for(let i=0;i<9;i++){
    const x=r()*s,y=r()*s,size=18+r()*14,ink=inks[i%4],turn=r()*6;
    for(const ox of [-s,0,s])for(const oy of [-s,0,s]){
      c.fillStyle="#2f7d4a";for(let l=0;l<3;l++){c.beginPath();c.ellipse(x+ox+Math.cos(turn+l*2.1)*size*1.25,y+oy+Math.sin(turn+l*2.1)*size*1.25,size*.55,size*.24,turn+l*2.1,0,6.3);c.fill();}
      c.fillStyle=ink;for(let p=0;p<6;p++){c.beginPath();c.arc(x+ox+Math.cos(turn+p*1.047)*size*.6,y+oy+Math.sin(turn+p*1.047)*size*.6,size*.42,0,6.3);c.fill();}
      c.fillStyle="#7a3a12";c.beginPath();c.arc(x+ox,y+oy,size*.3,0,6.3);c.fill();
    }
  }
});
/** Oilcloth for the kitchen table: blue check. */
const checkTile=()=>tile(64,.1,81,(c,s)=>{c.fillStyle="#f1efe6";c.fillRect(0,0,s,s);c.fillStyle="rgba(46,92,160,.55)";c.fillRect(0,0,s/2,s);c.fillRect(0,0,s,s/2);});

/** The house's surfaces, one material each, made once. */
export function surfaces(azulejo:T.Texture,facade:T.Texture){
  azulejo.userData.metres=.9;facade.userData.metres=3.1;
  const m=(map:T.Texture,color=0xffffff,roughness=.9)=>new T.MeshStandardMaterial({map,color,roughness});
  const render=renderTile(),brick=brickTile(),grey=cementTile(142,138,128,91);
  return {
    brick:m(brick),facade:m(facade),azulejo:m(azulejo,0xffffff,.5),
    cream:m(render,0xe8dcb8),aqua:m(render,0x5fae9f),yellow:m(render,0xe2c36e),ochre:m(render,0xb98a3c),rose:m(render,0xd7907c),white:m(render,0xe9ece6),raw:m(render,0x9a968c),
    ceramic:m(ceramicTile(),0xffffff,.42),cement:m(grey,0xffffff,.8),oxide:m(cementTile(128,46,36,97),0xffffff,.32),
    bath:m(bathTile(),0xffffff,.3),laje:m(lajeTile(),0xcfc8be,.95),sheet:m(sheetTile(),0xffffff,.8),
    chita:m(chitaTile(),0xffffff,.85),check:m(checkTile(),0xffffff,.45),
    // Painted shade: where a wall meets the floor or the slab, and under what stands on the floor.
    edge:soft(picture(4,64,(c,w,h)=>{const g=c.createLinearGradient(0,h,0,0);g.addColorStop(0,"rgba(0,0,0,.5)");g.addColorStop(.45,"rgba(0,0,0,.14)");g.addColorStop(1,"rgba(0,0,0,0)");c.fillStyle=g;c.fillRect(0,0,w,h);})),
    pool:soft(picture(64,64,(c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,"rgba(0,0,0,.6)");g.addColorStop(.6,"rgba(0,0,0,.3)");g.addColorStop(1,"rgba(0,0,0,0)");c.fillStyle=g;c.fillRect(0,0,w,h);})),
  };
}

const soft=(map:T.Texture)=>new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});

/** Flat faces gathered by material and drawn as one mesh each, their texture laid in metres. */
export class Skins{
  elevation=0;
  private sets=new Map<T.Material,{xyz:number[];uv:number[]}>();
  /** A rectangle from `o` along edges `u` and `v`, seen from the side u × v points to. */
  quad(m:T.Material,o:V3,u:V3,v:V3,uo=0,vo=0){
    let set=this.sets.get(m);if(!set)this.sets.set(m,set={xyz:[],uv:[]});
    const size=((m as T.MeshStandardMaterial).map?.userData.metres as number|undefined)??1,lu=Math.hypot(...u),lv=Math.hypot(...v);
    const p=[o,[o[0]+u[0],o[1]+u[1],o[2]+u[2]],[o[0]+u[0]+v[0],o[1]+u[1]+v[1],o[2]+u[2]+v[2]],[o[0]+v[0],o[1]+v[1],o[2]+v[2]]];
    const t=[[uo,vo],[uo+lu,vo],[uo+lu,vo+lv],[uo,vo+lv]];
    for(const i of [0,1,2,0,2,3]){set.xyz.push(p[i][0],p[i][1]+this.elevation,p[i][2]);set.uv.push(t[i][0]/size,t[i][1]/size);}
  }
  /** The same, the whole picture fitted to it once. */
  fit(m:T.Material,o:V3,u:V3,v:V3){
    let set=this.sets.get(m);if(!set)this.sets.set(m,set={xyz:[],uv:[]});
    const p=[o,[o[0]+u[0],o[1]+u[1],o[2]+u[2]],[o[0]+u[0]+v[0],o[1]+u[1]+v[1],o[2]+u[2]+v[2]],[o[0]+v[0],o[1]+v[1],o[2]+v[2]]],t=[[0,0],[1,0],[1,1],[0,1]];
    for(const i of [0,1,2,0,2,3]){set.xyz.push(p[i][0],p[i][1]+this.elevation,p[i][2]);set.uv.push(...t[i]);}
  }
  /** Shade round the edges of a room, on its floor and under its slab. */
  room(edge:T.Material,x0:number,z0:number,x1:number,z1:number,floor:number,ceiling:number,reach=.5){
    for(const y of [floor,ceiling]){
      this.fit(edge,[x0,y,z0],[x1-x0,0,0],[0,0,reach]);this.fit(edge,[x0,y,z1],[x1-x0,0,0],[0,0,-reach]);
      this.fit(edge,[x0,y,z0],[0,0,z1-z0],[reach,0,0]);this.fit(edge,[x1,y,z0],[0,0,z1-z0],[-reach,0,0]);
    }
  }
  /** Facing up at y, from (x0, z0) to (x1, z1). */
  floor(m:T.Material,x0:number,z0:number,x1:number,z1:number,y:number){this.quad(m,[x0,y,z1],[x1-x0,0,0],[0,0,z0-z1],x0,-z1);}
  /** Facing down. */
  ceiling(m:T.Material,x0:number,z0:number,x1:number,z1:number,y:number){this.quad(m,[x0,y,z0],[x1-x0,0,0],[0,0,z1-z0],x0,z0);}
  /** A box's four sides and top, as a pier or a course of bare wall. */
  block(m:T.Material,x:number,y0:number,z:number,w:number,h:number,d:number,top?:T.Material){
    const a=x-w/2,b=x+w/2,e=z-d/2,f=z+d/2;
    this.quad(m,[a,y0,f],[w,0,0],[0,h,0],a,y0);this.quad(m,[b,y0,e],[-w,0,0],[0,h,0],-b,y0);
    this.quad(m,[b,y0,f],[0,0,-d],[0,h,0],-f,y0);this.quad(m,[a,y0,e],[0,0,d],[0,h,0],e,y0);
    if(top)this.floor(top,a,e,b,f,y0+h);
  }
  flush(k:VenueKit,shadow=false){
    for(const [m,set] of this.sets){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute("position",new T.Float32BufferAttribute(set.xyz,3));geometry.setAttribute("uv",new T.Float32BufferAttribute(set.uv,2));
      geometry.computeVertexNormals();k.custom(geometry,m).castShadow=shadow;
    }
    this.sets.clear();
  }
}

/** One face's finish: a material, or one up to a height and another above it (the barrado). */
export type Coat=T.Material|[T.Material,number,T.Material];
type Side={skins:Skins;coat:Coat}|undefined;
/** An opening along a wall: from, to, and its foot and head. One that starts at the floor is walked through. */
export type Hole=[number,number,number,number];
/**
 * A straight wall `t` thick and `h` high, running along x (at z = c) or along z (at x = c) from a0 to a1, with its
 * openings cut: solid to people and sight where it stands, a sill under a window, a lintel over every opening, and a
 * finish on each side (`plus` the side facing +z or +x).
 */
export function wall(k:VenueKit,axis:"x"|"z",c:number,a0:number,a1:number,t:number,h:number,holes:Hole[],plus:Side,minus:Side,body=0x9c968a){
  const piece=(solid:boolean,from:number,to:number,y0:number,y1:number)=>{
    if(to-from<.001||y1-y0<.001)return;
    const m=(from+to)/2,w=to-from,y=(y0+y1)/2;
    if(axis==="x")(solid?k.wall:k.box).call(k,body,m,y,c,w,y1-y0,t);else (solid?k.wall:k.box).call(k,body,c,y,m,t,y1-y0,w);
    for(const [side,sign] of [[plus,1],[minus,-1]] as [Side,number][]){
      if(!side)continue;
      const bands:[T.Material,number,number][]=Array.isArray(side.coat)?[[side.coat[0],-9,side.coat[1]],[side.coat[2],side.coat[1],99]]:[[side.coat,-9,99]];
      for(const [mat,b0,b1] of bands){
        const lo=Math.max(y0,b0),hi=Math.min(y1,b1),off=c+sign*(t/2+.004);if(hi<=lo)continue;
        // The face reads left to right from the side that looks at it.
        if(axis==="x")sign>0?side.skins.quad(mat,[from,lo,off],[w,0,0],[0,hi-lo,0],from,lo):side.skins.quad(mat,[to,lo,off],[-w,0,0],[0,hi-lo,0],-to,lo);
        else sign>0?side.skins.quad(mat,[off,lo,to],[0,0,-w],[0,hi-lo,0],-to,lo):side.skins.quad(mat,[off,lo,from],[0,0,w],[0,hi-lo,0],from,lo);
      }
    }
  };
  let at=a0;
  for(const [from,to,y0,y1] of [...holes].sort((p,q)=>p[0]-q[0])){
    piece(true,at,from,0,h);piece(true,from,to,0,y0);piece(false,from,to,y1,h);at=to;
  }
  piece(true,at,a1,0,h);
}

// ---- Furniture: each drawn facing +z, its back to a wall behind it at -z ----
/** A cream fridge from two owners ago. */
export function fridge(kit:Kit,x:number,z:number){
  const cream=0xe3deca,dark=0x464a46,chrome=0xa5a8a0;
  kit.box(dark,x,.055,z,.63,.11,.59,"metal");
  kit.part("rounded","paint",cream,x,.93,z,.69,1.76,.61);
  kit.box(dark,x,.95,z+.302,.668,1.69,.026,"paint");
  kit.part("rounded","paint",cream,x,.70,z+.33,.677,1.17,.058);
  kit.part("rounded","paint",0xdedbc9,x,1.54,z+.33,.677,.478,.058);
  for(const [y,h] of [[1.12,.22],[1.48,.16]]){
    for(const end of [-1,1])kit.box(dark,x-.245,y+end*h/2,z+.382,.025,.029,.052,"paint");
    kit.part("column","metal",chrome,x-.245,y,z+.406,.025,h+.025,.025);
  }
  // Magnets and a bill held under one.
  kit.part("box","paint",0xeee5c5,x+.12,1.50,z+.361,.114,.144,.003,0,0,-.09);
  for(const [dx,y,c] of [[.112,1.58,0x31766b],[-.02,1.62,0xd0452c],[.2,1.42,0xe7b62c],[.05,1.0,0x2d5fa8],[.16,.86,0xd0452c]])kit.part("column","paint",c,x+dx,y,z+.364,.03,.008,.03,Math.PI/2);
  kit.block(x,z+.04,.69,.70);
}
/** The kitchen sink: a stone counter on two masonry cheeks, a steel bowl, and a flowered curtain where a door would go. */
export function sink(kit:Kit,x:number,z:number,curtain:(x:number,y:number,z:number,w:number,h:number)=>void){
  const stone=0xa9a393,rim=0xb8beb9,steel=0x868e8b,width=1.25,depth=.58;
  for(const s of [-1,1])kit.box(0xbfb7a7,x+s*.55,.422,z,.092,.844,depth-.04);
  kit.box(stone,x-.3775,.866,z,.495,.06,depth);kit.box(stone,x+.5525,.866,z,.145,.06,depth);
  for(const s of [-1,1])kit.box(stone,x+.175,.866,z+s*.256,.61,.06,.068);
  const sx=x+.175;
  kit.box(steel,sx,.706,z,.608,.018,.443,"metal");
  for(const s of [-1,1]){
    kit.box(steel,sx+s*.299,.787,z,.014,.164,.443,"metal");kit.box(steel,sx,.787,z+s*.215,.608,.164,.014,"metal");
    kit.box(rim,sx+s*.308,.893,z,.025,.014,.46,"metal");kit.box(rim,sx,.893,z+s*.225,.64,.014,.025,"metal");
  }
  for(let n=0;n<5;n++)kit.box(0x958e82,x-.525+n*.066,.897,z,.006,.003,.34);
  kit.beam(rim,[sx,.897,z-.255],[sx,1.14,z-.255],.014);kit.beam(rim,[sx,1.14,z-.255],[sx,1.14,z-.068],.014);kit.beam(rim,[sx,1.14,z-.068],[sx,1.106,z-.068],.014);
  curtain(x,.44,z+depth/2-.03,1.0,.78);
  kit.block(x,z,width,depth);
}
/** A four-ring enamel range with the pressure cooker on it, and its gas bottle on the floor beside. */
export function stove(kit:Kit,x:number,z:number){
  const enamel=0xe9e5d8,black=0x232325,chrome=0xa9acab;
  for(const [dx,dz] of [[-.24,-.24],[.24,-.24],[-.24,.24],[.24,.24]])kit.part("column","metal",black,x+dx,.05,z+dz,.04,.1,.04);
  kit.part("rounded","paint",enamel,x,.48,z,.56,.78,.56);
  kit.box(black,x,.875,z,.55,.02,.55,"metal");
  kit.box(enamel,x,1.0,z-.265,.56,.24,.025,"paint");
  for(const [dx,dz] of [[-.14,-.13],[.14,-.13],[-.14,.14],[.14,.14]]){
    kit.part("column","metal",0x3a3a3c,x+dx,.89,z+dz,.17,.012,.17);kit.part("column","metal",black,x+dx,.9,z+dz,.07,.02,.07);
    for(const a of [0,Math.PI/2])kit.part("box","metal",black,x+dx,.905,z+dz,.2,.012,.016,0,a);
  }
  kit.box(0x1b1c1e,x,.42,z+.283,.42,.34,.008,"glass");kit.beam(chrome,[x-.2,.68,z+.31],[x+.2,.68,z+.31],.012);
  for(let i=0;i<5;i++)kit.part("column","paint",black,x-.2+i*.1,.8,z+.29,.035,.03,.035,Math.PI/2);
  // The pressure cooker.
  kit.part("column","metal",0xb9bcba,x-.14,.975,z+.14,.2,.13,.2);kit.part("column","metal",0xa6a9a7,x-.14,1.045,z+.14,.21,.015,.21);
  kit.part("column","paint",black,x-.14,1.07,z+.14,.03,.04,.03);kit.box(black,x-.14,1.02,z+.29,.03,.025,.12,"paint");
  kit.block(x,z,.58,.58);
}
/** A 13 kg gas bottle. */
export function gasBottle(kit:Kit,x:number,z:number,color=0x5d7f96){
  kit.part("column","paint",0x4a4d50,x,.03,z,.3,.06,.3);
  kit.part("ball","paint",color,x,.16,z,.36,.26,.36);kit.part("column","paint",color,x,.3,z,.36,.3,.36);kit.part("ball","paint",color,x,.44,z,.36,.24,.36);
  kit.part("column","paint",0x4a4d50,x,.575,z,.2,.07,.2);kit.part("column","metal",0xb08a3a,x,.58,z,.05,.1,.05);
  kit.block(x,z,.34,.34);
}
/** The white plastic chair every bar, laje and funeral in Brazil has. */
export function plasticChair(kit:Kit,x:number,z:number,color=0xf1f1ec){
  kit.part("rounded","paint",color,x,.43,z,.46,.035,.44);
  kit.part("rounded","paint",color,x,.67,z-.225,.44,.44,.03,-.16);
  for(const [dx,dz,rx,rz] of [[-.2,-.19,-.1,.07],[.2,-.19,-.1,-.07],[-.21,.19,.08,.07],[.21,.19,.08,-.07]])kit.part("column","paint",color,x+dx,.21,z+dz,.035,.44,.035,rx,0,rz);
  for(const s of [-1,1]){kit.part("rounded","paint",color,x+s*.245,.63,z-.02,.04,.03,.4);kit.part("column","paint",color,x+s*.245,.53,z+.17,.03,.2,.03);}
}
/** A kitchen chair in dark wood. */
export function woodChair(kit:Kit,x:number,z:number,color=0x6a4630){
  kit.part("rounded","paint",color,x,.45,z,.4,.035,.4);
  for(const [dx,dz] of [[-.17,-.17],[.17,-.17],[-.17,.17],[.17,.17]])kit.box(color,x+dx,dz<0?.47:.22,z+dz,.035,dz<0?.94:.44,.035,"paint");
  for(const y of [.62,.8])kit.box(color,x,y,z-.17,.34,.07,.02,"paint");
}
/** A two-seat sofa, older than the lease. */
export function sofa(kit:Kit,x:number,z:number,color=0x5a3c33){
  const dark=0x4a3029;
  kit.part("rounded","mineral",dark,x,.2,z,1.5,.3,.84);
  kit.part("rounded","mineral",color,x,.62,z-.31,1.5,.66,.24,-.1);
  for(const s of [-1,1]){kit.part("rounded","mineral",color,x+s*.66,.36,z,.2,.62,.84);kit.part("rounded","mineral",0x664439,x+s*.3,.42,z+.06,.56,.16,.6,0,0,s*.02);}
  kit.block(x,z,1.5,.8);
}
/** A plastic drinks crate, upside down for a table. */
export function crate(kit:Kit,x:number,z:number,y=0,color=0xc4322b){
  kit.box(color,x,y+.15,z,.44,.3,.33,"paint");
  for(const s of [-1,1])for(const i of [-1,0,1]){kit.box(0x7a1c18,x+i*.13,y+.13,z+s*.166,.09,.16,.004,"paint");}
  for(const s of [-1,1])kit.box(0x7a1c18,x+s*.221,y+.22,z,.004,.05,.14,"paint");
}
/** The television on its rack, a set-top box under it. */
export function tvRack(kit:Kit,x:number,z:number,screen:(x:number,y:number,z:number,w:number,h:number)=>void){
  const wood=0x7b5a3c,black=0x161718;
  for(const y of [.06,.34,.62])kit.box(wood,x,y,z,1.0,.03,.42,"paint");
  for(const s of [-1,1])kit.box(wood,x+s*.49,.33,z,.03,.62,.42,"paint");
  kit.box(black,x-.2,.38,z,.3,.05,.22,"paint");kit.box(0x2b2d33,x+.28,.44,z,.16,.17,.16,"paint");
  kit.box(black,x,.66,z,.3,.02,.18,"paint");kit.box(black,x,.71,z,.05,.1,.04,"paint");
  kit.part("rounded","paint",black,x,.98,z,.86,.5,.045);screen(x,.98,z+.026,.8,.45);
  kit.block(x,z,1.0,.42);
}
/** A pedestal fan: the cage a ring of wire, three blades behind it. */
export function fan(kit:Kit,x:number,z:number){
  const grey=0x3f4246,wire=0xb9bcbf,y=1.2,f=z+.06;
  kit.part("column","paint",grey,x,.02,z,.4,.04,.4);kit.part("column","metal",0x9a9d9f,x,.6,z,.035,1.14,.035);
  kit.part("ball","paint",grey,x,y,z-.06,.15,.15,.2);kit.part("column","paint",grey,x,y,f,.09,.03,.09,Math.PI/2);
  for(let i=0;i<3;i++){const a=i*2.094+.4;kit.part("rounded","paint",0xd9dcde,x+Math.cos(a)*.1,y+Math.sin(a)*.1,z+.02,.17,.085,.012,0,.25,a);}
  for(let i=0;i<14;i++){
    const a=i*Math.PI/7,b=(i+1)*Math.PI/7,P=(t:number,r:number,d:number):[number,number,number]=>[x+Math.cos(t)*r,y+Math.sin(t)*r,d];
    kit.beam(wire,P(a,.21,f),P(b,.21,f),.006);kit.beam(wire,P(a,.21,z-.03),P(b,.21,z-.03),.006);kit.beam(wire,P(a,.04,f),P(a,.21,f),.003);
  }
}
/** A three-door wardrobe with a mirror in the middle and the suitcase on top. */
export function wardrobe(kit:Kit,x:number,z:number){
  const wood=0x8a6748,edge=0x5c4530;
  kit.box(wood,x,.98,z,1.5,1.9,.5,"paint");kit.box(edge,x,.03,z,1.46,.06,.46,"paint");
  for(const dx of [-.25,.25])kit.box(edge,x+dx,1.0,z+.252,.012,1.8,.004,"paint");
  kit.box(0xc7d0d2,x,1.15,z+.254,.4,1.3,.004,"metal");
  for(const dx of [-.3,.3])kit.part("column","metal",0xb9a36a,x+dx,1.0,z+.265,.02,.12,.02);
  kit.part("rounded","paint",0x2f4a66,x-.3,2.06,z,.7,.24,.42);kit.box(0xb89364,x+.42,2.08,z-.02,.5,.3,.4);
  kit.block(x,z,1.5,.5);
}
/** A double bed, its foot to +z: printed cover, two pillows. */
export function bed(kit:Kit,x:number,z:number){
  const wood=0x63473a,edge=0x7e5c45,sheet=0xe3d5bb,cover=0x537b74,band=0x8ba299,accent=0xb88c6e;
  const part=(shape:Shape,finish:Finish,color:number,dx:number,y:number,dz:number,w:number,h:number,d:number,yaw=0)=>kit.part(shape,finish,color,x+dx,y,z+dz,w,h,d,0,yaw);
  for(const side of [-1,1]){part("box","paint",wood,side*.64,.20,.83,.075,.40,.075);part("box","paint",wood,side*.64,.415,-.94,.075,.83,.075);}
  part("rounded","paint",wood,0,.30,0,1.42,.14,1.96);part("rounded","paint",edge,0,.68,-.947,1.38,.27,.075);part("box","paint",wood,0,.81,-.947,1.36,.027,.079);
  part("rounded","mineral",sheet,0,.453,.015,1.366,.185,1.908);part("rounded","mineral",cover,0,.542,.215,1.395,.065,1.52);part("rounded","mineral",cover,0,.482,.968,1.367,.177,.043);
  for(const side of [-1,1]){
    part("rounded","mineral",cover,side*.689,.49,.225,.027,.145,1.47);part("rounded","mineral",sheet,side*.34,.585,-.657,.57,.128,.43,side*.07);
    part("box","mineral",band,side*.689,.498,.781,.030,.112,.031);
  }
  part("box","mineral",band,0,.574,.782,1.35,.003,.063);part("box","mineral",accent,0,.575,.741,1.35,.002,.015);part("box","mineral",band,0,.441,.990,1.32,.023,.003);
  kit.block(x,z+.004,1.42,1.98);
}
/** A toilet, the cistern against the wall at wallZ. */
export function toilet(kit:Kit,x:number,wallZ:number){
  const ceramic=0xdedcd2,lid=0xefebe0,shade=0xaaa8a0,chrome=0x999d99;
  const part=(shape:Shape,finish:Finish,color:number,y:number,dz:number,w:number,h:number,d:number)=>kit.part(shape,finish,color,x,y,wallZ+dz,w,h,d);
  part("rounded","paint",ceramic,.61,.118,.416,.315,.196);part("rounded","paint",lid,.776,.118,.430,.048,.204);part("column","metal",chrome,.803,.123,.042,.011,.032);
  part("rounded","paint",ceramic,.042,.354,.267,.084,.449);part("ball","paint",ceramic,.173,.309,.24,.335,.374);part("ball","paint",ceramic,.307,.437,.371,.232,.521);
  part("column","paint",ceramic,.406,.427,.373,.047,.551);part("column","paint",shade,.436,.430,.355,.014,.535);part("ball","paint",lid,.444,.430,.354,.056,.535);
  for(const side of [-1,1])kit.part("rounded","paint",shade,x+side*.117,.439,wallZ+.211,.043,.033,.068);
  kit.block(x,wallZ+.118,.43,.204);kit.block(x,wallZ+.430,.373,.545);
}
/** The shower: a tiled pan, a drain, and the electric shower head on its wire. */
export function shower(kit:Kit,x:number,wallZ:number,width=1.36,depth=1.25){
  const chrome=0xafb4b3,nozzle=0x565a58,enamel=0xdddcd2,pan=wallZ+.012+(depth-.012)/2;
  kit.box(0x9a9585,x,-.024,pan,width,.058,depth-.012);
  const tiles=[0xb9aa96,0xbdb09b,0xc0b39f,0xbfaf9b];
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    const w=width/4,d=(depth-.012)/4;
    kit.box(tiles[(col+row*3)%4],x-width/2+(col+.5)*w,.004,wallZ+.012+(row+.5)*d,w-.004,.004,d-.004);
  }
  const drain=wallZ+depth*.69;
  kit.part("column","metal",chrome,x,.008,drain,.106,.004,.106);kit.part("column","mineral",nozzle,x,.01,drain,.087,.003,.087);
  // The head, its arm from the wall, and the wire run up to the ceiling as they all are.
  kit.part("column","metal",chrome,x,1.94,wallZ+.013,.075,.017,.075,Math.PI/2);
  kit.beam(chrome,[x,1.94,wallZ+.017],[x,1.94,wallZ+.218],.014);kit.beam(chrome,[x,1.94,wallZ+.218],[x,1.875,wallZ+.258],.014);
  kit.part("ball","paint",enamel,x,1.851,wallZ+.259,.186,.090,.190);kit.part("column","metal",nozzle,x,1.819,wallZ+.259,.146,.012,.147);
  kit.beam(0x2a2a2c,[x+.05,1.9,wallZ+.25],[x+.12,2.55,wallZ+.03],.006,"paint");
  kit.part("column","metal",chrome,x,1.088,wallZ+.015,.071,.02,.071,Math.PI/2);kit.part("rounded","paint",enamel,x,1.088,wallZ+.063,.076,.031,.021);
}
/** A wall-hung basin with its mirror over it. */
export function basin(kit:Kit,x:number,wallZ:number){
  const ceramic=0xdedcd2;
  kit.part("rounded","paint",ceramic,x,.8,wallZ+.2,.46,.14,.38);kit.part("ball","paint",0xb9b8b0,x,.86,wallZ+.22,.34,.06,.26);
  kit.part("column","paint",ceramic,x,.4,wallZ+.12,.1,.7,.1);
  kit.beam(0xafb4b3,[x,.87,wallZ+.05],[x,.99,wallZ+.05],.012);kit.beam(0xafb4b3,[x,.99,wallZ+.05],[x,.97,wallZ+.15],.012);
  kit.box(0xc9d3d6,x,1.45,wallZ+.012,.4,.52,.008,"metal");kit.box(0xd8693c,x,1.45,wallZ+.008,.44,.56,.008,"paint");
  kit.block(x,wallZ+.2,.46,.4);
}
/** The concrete wash tank every laundry corner has, a basin and a bucket by it. */
export function tanque(kit:Kit,x:number,z:number){
  const stone=0xa7a297;
  for(const s of [-1,1])kit.box(stone,x+s*.24,.33,z,.07,.66,.42);
  kit.part("rounded","mineral",stone,x,.76,z,.62,.26,.52);kit.box(0x7f7b72,x,.885,z+.03,.5,.012,.36);
  for(let i=0;i<6;i++)kit.box(0x8d897f,x,.9,z-.14+i*.05,.46,.012,.018);
  kit.beam(0xafb4b3,[x,.89,z-.24],[x,1.12,z-.24],.012);kit.beam(0xafb4b3,[x,1.12,z-.24],[x,1.1,z-.13],.012);
  kit.block(x,z,.62,.52);
}
/** The little twin-tub washer. */
export function washer(kit:Kit,x:number,z:number){
  kit.part("rounded","paint",0xe9ebea,x,.4,z,.5,.78,.48);kit.part("rounded","paint",0x3d78b8,x,.81,z,.5,.05,.48);
  kit.part("column","paint",0x2a2c30,x+.12,.845,z-.14,.07,.03,.07);
  kit.block(x,z,.5,.48);
}
/** A clay water filter, as on every kitchen counter. */
export function waterFilter(kit:Kit,x:number,y:number,z:number){
  const clay=0xb46a44;
  kit.part("column","mineral",clay,x,y+.13,z,.24,.26,.24);kit.part("column","mineral",0xa55f3c,x,y+.39,z,.22,.26,.22);
  kit.part("ball","mineral",clay,x,y+.53,z,.2,.08,.2);kit.part("ball","mineral",0x8a4c2f,x,y+.58,z,.05,.05,.05);
  kit.part("column","paint",0xe8e8e2,x,y+.1,z+.13,.025,.03,.05,Math.PI/2);
}
/** A blue water tank on its stand. */
export function waterTank(kit:Kit,x:number,y:number,z:number,size=1){
  const blue=0x2f6db3;
  kit.box(0x8f8a7f,x,y+.15,z,1.1*size,.3,1.1*size);
  kit.part("column","paint",blue,x,y+.3+.42*size,z,1.15*size,.84*size,1.15*size);kit.part("column","paint",0x2a61a0,x,y+.3+.87*size,z,1.2*size,.07*size,1.2*size);
  kit.part("ball","paint",blue,x,y+.3+.9*size,z,1.0*size,.3*size,1.0*size);
}
/** A satellite dish on a short mast, turned `yaw` to its bird. */
export function dish(kit:Kit,x:number,y:number,z:number,yaw=0){
  const grey=0xb9bcbd,c=Math.cos(yaw),s=Math.sin(yaw);
  kit.part("column","metal",0x7b7e80,x,y+.3,z,.04,.6,.04);
  kit.part("ball","paint",grey,x+s*.08,y+.72,z+c*.08,.7,.7,.1,-.75,yaw);
  kit.beam(0x7b7e80,[x+s*.1,y+.62,z+c*.1],[x+s*.42,y+.95,z+c*.42],.01);kit.part("ball","paint",0x55585a,x+s*.42,y+.95,z+c*.42,.07,.07,.07);
}
/** Starter bars left standing out of a column for the floor that will go on top one day. */
export function rebar(kit:Kit,x:number,y:number,z:number,seed:number,height=.8){
  const r=random(seed);
  kit.box(0x9c968a,x,y+.12,z,.22,.24,.22);
  for(const [dx,dz] of [[-.07,-.07],[.07,-.07],[-.07,.07],[.07,.07]])
    kit.beam(0x6b3a22,[x+dx,y+.2,z+dz],[x+dx+(r()-.5)*.14,y+.2+height*(.7+r()*.5),z+dz+(r()-.5)*.14],.007);
}
/** A line of washing between two points, hung with whatever was washed. */
export function washing(kit:Kit,a:V3,b:V3,seed:number,count=5){
  const r=random(seed),cloth=[0xd9d2c0,0x2d5fa8,0xc23b32,0xe7b62c,0x2f8d6b,0xe9e7e0,0x30323a,0xd97aa0];
  const yaw=Math.atan2(b[0]-a[0],b[2]-a[2])+Math.PI/2,sag=(t:number)=>-.12*Math.sin(t*Math.PI);
  for(let i=0;i<6;i++){const t0=i/6,t1=(i+1)/6,p=(t:number):V3=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+sag(t),a[2]+(b[2]-a[2])*t];kit.beam(0xd8d8d0,p(t0),p(t1),.004,"paint");}
  for(let i=0;i<count;i++){
    const t=(i+.6+r()*.3)/(count+.4),x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t+sag(t),z=a[2]+(b[2]-a[2])*t,color=cloth[Math.floor(r()*cloth.length)];
    if(r()<.55){
      // A shirt, pegged by the hem.
      kit.part("box","mineral",color,x,y-.3,z,.42,.56,.012,0,yaw,(r()-.5)*.08);
      for(const s of [-1,1])kit.part("box","mineral",color,x+Math.cos(yaw)*s*.27,y-.52,z-Math.sin(yaw)*s*.27,.16,.2,.012,0,yaw,s*.5);
    }else if(r()<.5)kit.part("box","mineral",color,x,y-.36,z,.6+r()*.3,.7,.012,0,yaw,(r()-.5)*.05);
    else kit.part("box","mineral",color,x,y-.2,z,.34,.38,.012,0,yaw,(r()-.5)*.1);
  }
}
/** A wire hung between two points, sagging. */
export function wire(kit:Kit,a:V3,b:V3,sag:number,r=.007){
  const n=7,p=(t:number):V3=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sag*Math.sin(t*Math.PI),a[2]+(b[2]-a[2])*t];
  for(let i=0;i<n;i++)kit.beam(0x17181a,p(i/n),p((i+1)/n),r,"paint");
}
