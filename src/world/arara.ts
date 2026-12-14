// Arara 06 and 23 share the same silhouette and animated gear. Units are metres,
// with a common ground origin and the pilot looking down local -Z.
import * as T from "three/webgpu";
import {araraPaint,livery} from "./arara-livery";

type P=[number,number,number];
type Ring=[number,number,number,number]; // Z, half-width, half-height, centre Y
const {sin,cos,PI}=Math;
const steel=0x8296a1,polished=0xd2d9db,rubber=0x14171f,carbon=0x253340,inset=0x0e1720,gunmetal=0x3b434d;
const tau=PI*2,white=0xffffff;

class Surface{
  private position:number[]=[];
  private uv:number[]=[];
  private colour:number[]=[];
  private index:number[]=[];
  private c=new T.Color();
  // Joined cross sections share normals along smooth bends. Start a new
  // strip for each hard break (lips, section changes, trailing edges).
  strip(rows:P[][],paint:number|((i:number,j:number)=>number),closed=true,
    uv?:(p:P,i:number,j:number)=>number[]){
    const n=rows[0].length,first=this.position.length/3;
    for(let j=0;j<rows.length;j++)for(let i=0;i<n;i++){
      const pt=rows[j][i],tex=uv?.(pt,i,j)??livery.white;
      this.position.push(...pt);
      this.uv.push(tex[0]/1536,1-tex[1]/1024);
      const c=this.c.setHex(typeof paint==="number"?paint:paint(i,j));
      this.colour.push(c.r,c.g,c.b);
      if(j>0&&(closed||i+1<n)){
        const a=first+(j-1)*n+i,b=first+(j-1)*n+(i+1)%n;
        this.index.push(a,b,b+n,a,b+n,a+n);
      }
    }
  }
  shell(x:number,rings:Ring[],paint:number|((i:number,j:number)=>number),n=18,panel?:number[]){
    const rows=rings.map(([z,w,h,y])=>Array.from({length:n},(_,i):P=>[x+w*sin(tau*i/n),y+h*cos(tau*i/n),z]));
    if(!panel){this.strip(rows,paint);return;}
    const [u,v,w,h]=panel,[start,length]=panel===livery.hull?[-7.45,12.7]:[-1.8,5.69];
    this.strip(rows,paint,true,([,,z],i)=>[u+(z-start)/length*w,v+Math.min(i,n-i)*2/n*h]);
  }
  rod(a:P,b:P,r:number,paint:number,n=7){
    const d=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize();
    const u=d.clone().cross(Math.abs(d.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).setLength(r);
    const v=d.clone().cross(u);
    this.strip([a,b].map(p=>Array.from({length:n},(_,i):P=>{
      const t=tau*i/n;
      return [p[0]+cos(t)*u.x+sin(t)*v.x,p[1]+cos(t)*u.y+sin(t)*v.y,p[2]+cos(t)*u.z+sin(t)*v.z];
    })),paint);
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.position,3));
    g.setAttribute("color",new T.Float32BufferAttribute(this.colour,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.index);g.computeVertexNormals();
    return g;
  }
}

// Rounded leading edge with a fine, flat trailing edge. Artwork follows the
// actual surface, including the fold at the root and the upturned tips.
function foils(s:Surface,sign:number){
  const profiles=[
    [[.53,1.96,-2.59,3.08,.204],[1.24,1.98,-1.9,3.13,.19],[1.6,1.98,-1.38,3.05,.155],
      [4.77,1.79,1.44,3.02,.086],[5.33,1.82,1.9,2.98,.06],[5.4,1.84,2.02,2.93,.028]],
    [[.45,1.62,3.18,5.58,.104],[.92,1.59,3.36,5.65,.11],[2.8,1.46,4.92,5.85,.052],[2.85,1.46,5.04,5.82,.023]],
    [[.68,1.86,1.23,5,.142],[.79,2.31,1.94,5.17,.132],[.94,2.62,2.67,5.24,.114],
      [1.34,4.4,4.12,5.51,.046],[1.39,4.51,4.28,5.44,.02]]
  ];
  for(const [k,profile] of profiles.entries()){
    const fin=k===2;
    const [u,v,w,h]=k===0?livery.wing:k===1?livery.tail:sign<0?livery.port:livery.starboard;
    const section=(points:number[][])=>profile.map(([x,y,z,end,r])=>points.map(([t,d]):P=>
      [sign*(x+(fin?d*r:0)),y+(fin?0:d*r),z+t*(end-z)]));
    const top=section([[0,0],[.012,.4],[.06,.72],[.21,1],[.41,.87],[.78,.36],[1,0]]);
    const bottom=section([[0,0],[.022,-.43],[.21,-.62],[.78,-.21],[1,0]]);
    const uv=([x,y,z]:P)=>fin?[u+w*(z-1.23)/4.28,v+h*(4.51-y)/2.65]:
      k===0?[u+w*(Math.abs(x)-.53)/4.87,v+h*(z+2.59)/5.72]:[u+w*(Math.abs(x)-.45)/2.4,v+h*(z-3.18)/2.67];
    s.strip(top,white,false,uv);
    // The opposing face gets the opposite hand of the registration.
    const inner=sign<0?livery.starboard:livery.port;
    s.strip(bottom,fin?white:0xa4b5be,false,fin?p=>{
      const [x,y]=uv(p);return [x-u+inner[0],y];
    }:undefined);
    const cap=top.at(-1)!.concat(bottom.at(-1)!.slice(1,-1).reverse());
    s.strip([cap,cap.map(()=>cap[2])],steel);
    // Narrow metal leading lip.
    const lip=section([[.009,.37],[0,0],[.009,-.2]]);
    s.strip(lip,steel,false);
  }
}

function canopy(s:Surface,glass:Surface){
  const arches:Ring[]=[
    [-4.36,.14,.075,2.02],[-4,.31,.33,2.1],[-3.58,.446,.56,2.165],
    [-3.22,.518,.69,2.224],[-2.71,.553,.766,2.31],[-2.03,.559,.783,2.358],
    [-1.49,.54,.707,2.41],[-.9,.481,.54,2.482],[-.31,.431,.317,2.534],[.17,.38,.098,2.59]
  ];
  function arc([z,w,h,y]:Ring,offset=0){
    return Array.from({length:15},(_,i):P=>[(w+offset)*cos(i*PI/14),y+(h+offset)*sin(i*PI/14),z]);
  }
  glass.strip(arches.map(a=>arc(a)),(i)=>i===0||i===14?0x263943:i===7?0xa9d6df:0x72abc4,false);
  // Continuous rails and split windscreen frame with a polished top edge.
  for(const side of [-1,1]){
    s.strip(arches.map(([z,w,,y]):P[]=>[[side*(w-.04),y+.025,z],[side*(w+.025),y+.035,z],
      [side*(w+.036),y-.052,z],[side*(w*.75),y-.19,z]]),i=>[steel,carbon,inset,carbon][i],false);
  }
  for(const i of [0,3,8]){
    const [z,w,h,y]=arches[i];
    s.strip([arc([z-.03,w,h,y],.008),arc(arches[i],.026),arc([z+.053,w,h,y],.025)],(_,j)=>j===1?steel:carbon,false);
  }
  // Deck, glare shield, upholstery and headrest. The well hides the continuation
  // of the fuselage paint that would otherwise show inside the cockpit.
  s.strip(arches.map(([z,w,,y]):P[]=>[[-w,y,z],[0,y+.108,z],[w,y,z]]),inset,false);
  s.shell(0,[[-3.89,.21,.13,2.15],[-3.31,.444,.31,2.26],[-3.26,.36,.034,2.22]],carbon,12);
  s.shell(0,[[-2.33,.1,.081,2.44],[-2.17,.302,.217,2.503],[-1.82,.342,.29,2.54],
    [-1.53,.34,.262,2.549],[-1.36,.187,.13,2.477]],0x30353b,12);
  s.shell(0,[[-2,.09,.086,2.74],[-1.937,.193,.162,2.798],[-1.7,.209,.172,2.822],[-1.58,.14,.102,2.752]],inset,12);
  for(const x of [-.14,.14]){
    s.rod([x,2.46,-2.261],[x,2.743,-2.02],.038,0xb6945a);
    s.rod([x,2.747,-2.02],[x,2.75,-1.624],.029,0x7a6a52);
  }
  s.shell(0,[[-1.365,.13,.082,2.516],[-1.1,.317,.202,2.523],[-.63,.377,.167,2.562],[.22,.365,.078,2.61]],carbon,12);
}

function fuselage(s:Surface,glass:Surface){
  s.shell(0,[[-7.45,.009,.009,1.32],[-7.21,.084,.103,1.354],[-6.75,.215,.215,1.395],[-6.04,.315,.341,1.442],
    [-5.14,.441,.425,1.524],[-4.36,.531,.48,1.585],[-3.22,.646,.578,1.668],[-2.58,.72,.66,1.696],
    [-1.6,.826,.768,1.721],[-.26,1.026,.857,1.765],[.86,1.111,.83,1.734],[2.29,1.082,.787,1.721],
    [3.4,.96,.728,1.702],[4.27,.818,.674,1.678],[5.25,.652,.614,1.67]],white,24,livery.hull);
  canopy(s,glass);
  s.shell(0,[[-.74,.286,.24,2.453],[.11,.394,.271,2.402],[1.85,.421,.268,2.355],[3.56,.35,.253,2.21],[5.14,.211,.137,2.125]],white,16,livery.hull);
  for(const sign of [-1,1]){
    const x=.955*sign;
    // Recessed ducts with curved cheek fairings and separate bright rims.
    s.shell(x,[[-1.88,.01,.01,1.57],[-1.85,.339,.382,1.58],[-1.902,.4,.439,1.59]],inset,16);
    s.shell(x,[[-1.902,.4,.439,1.59],[-1.953,.421,.47,1.59],[-1.937,.462,.508,1.59],[-1.8,.491,.542,1.59]],polished,16);
    s.shell(x,[[-1.8,.491,.542,1.59],[-.966,.547,.588,1.551],[.94,.571,.553,1.566],
      [2.18,.433,.471,1.597],[3.27,.243,.364,1.665],[3.89,.057,.099,1.706]],
      white,16,sign<0?livery.leftDuct:livery.rightDuct);
    foils(s,sign);
    s.shell(sign*5.344,[[1.95,.02,.023,1.828],[2.03,.056,.067,1.839],
      [2.215,.056,.068,1.839],[2.42,.006,.006,1.836]],sign<0?0xf43227:0x3ae8ce,8);
  }
}

function tail(s:Surface){
  s.shell(0,[[4.93,.717,.663,1.67],[5.18,.69,.647,1.67],[5.24,.677,.637,1.67],
    [5.33,.638,.606,1.67],[5.99,.543,.52,1.67],[6.06,.539,.515,1.67],
    [6.06,.53,.511,1.67],[5.44,.41,.389,1.67],[5.4,.01,.01,1.67]],
    (_,j)=>[steel,gunmetal,polished,steel,inset,steel,steel,inset,inset][j],28);
  for(let i=0;i<16;i++){
    const p=(u:number,r:number,z:number):P=>[sin((i+u)*PI/8)*r,1.67+cos((i+u)*PI/8)*r*.959,z];
    s.strip([[p(.018,.69,5.31),p(.982,.69,5.31)],[p(.018,.649,5.66),p(.982,.649,5.66)],
      [p(.06,.58,6.07),p(.94,.58,6.07)],[p(.12,.53,6.09),p(.88,.53,6.09)]],
      (_,j)=>[polished,0x645f62,0x66524b,polished][j],false);
  }
}

function undercarriage(s:Surface){
  for(const sign of [0,-1,1]){
    const front=!sign,x=sign*1.62,z=front?-3.9:1.76,r=front?.259:.34;
    const join:P=front?[0,1.23,-3.76]:[sign*.986,1.605,1.53];
    s.rod([x,r,z],[x,r*1.97,z-.05],.071,polished);
    s.rod([x,r*1.92,z-.05],join,.084,steel);
    s.rod([x,r*1.95,z],front?[0,1.295,-3.24]:[sign*1.28,1.639,2.23],.042,steel);
    s.rod([x-.19,r,z],[x+.19,r,z],.066,carbon);
    s.rod([x,r*1.86,z-.047],[x,r*2.09,z-.05],.094,carbon);
    s.rod([x,r*1.93,z-.047],[x,r*2.02,z-.05],.096,polished);
    for(const side of [-1,1]){
      const cx=x+side*(front?.118:.146);
      const profile=[[.36,.01],[.36,.176],[.286,.206],[.29,.411],[.381,.464],[.386,.49],[.388,.503],[.4,.78],[.29,.965],[.15,1],[-.19,1],[-.29,.956],[-.306,.01]];
      s.strip(profile.map(([a,b])=>Array.from({length:16},(_,i):P=>
        [cx+side*a*r,r+r*b*cos(i*PI/8),z+r*b*sin(i*PI/8)])),
        (i,j)=>j===0?steel:j===1||j===4||j===5?polished:j===2||j===3?(i%2?inset:steel):j===8?0x2b3037:rubber);
    }
  }
}

function tailLight(){
  // Cross a few soft ribbons through the lit throat. The end-on discs
  // brighten the core in the chase view without adding another scene light.
  const plume=new Surface();
  const radial=(_:P,i:number,j:number)=>[i*1536,j*1024];
  for(let k=0;k<4;k++){
    const a=k*PI/4,dx=cos(a)*.5,dy=sin(a)*.5;
    plume.strip([0,1].map((z):P[]=>[[-dx,1.67-dy,z],[dx,1.67+dy,z]]),
      (_,j)=>j?0x38130a:0xf98538,false,(_,i,j)=>[i*1536,j*500+524]);
  }
  for(const [z,r,col] of [[.045,1.05,0xfe6725],[.05,.59,0xffc550],[.1,.51,0xfffda8],[.35,.36,0xff9f49]]){
    plume.strip([1,-1].map((sign):P[]=>[[-r,1.67+sign*r,z],[r,1.67+sign*r,z]]),col,false,radial);
  }
  const side=64,rgb=new Uint8Array(side*side*4);
  for(let i=0;i<side*side;i++){
    const x=(i%side+.5)*2/side-1,y=(Math.floor(i/side)+.5)*2/side-1;
    const v=Math.max(0,1-x*x-y*y)**2*255;
    rgb.set([v,v,v,255],4*i);
  }
  const map=new T.DataTexture(rgb,side,side);
  map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
  const m=new T.MeshBasicMaterial({map,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,side:T.DoubleSide});
  m.forceSinglePass=true;
  const mesh=new T.Mesh(plume.geometry(),m);mesh.position.z=6.05;mesh.visible=false;
  return mesh;
}

export function arara(police:boolean){
  const s=new Surface(),w=new Surface(),g=new Surface();
  fuselage(s,g);tail(s);undercarriage(w);
  const map=araraPaint(police);
  const body=new T.Mesh(s.geometry(),new T.MeshStandardMaterial({map,vertexColors:true,metalness:.25,roughness:.39,side:T.DoubleSide}));
  const gear=new T.Mesh(w.geometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.11,side:T.DoubleSide}));
  const glass=new T.Mesh(g.geometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.094,metalness:.38,transparent:true,opacity:.68,side:T.FrontSide}));
  const glow=tailLight();
  body.name="Arara · shell";gear.name="Arara · gear";glass.name="Arara · canopy";glow.name="Arara · jet wash";
  body.castShadow=body.receiveShadow=gear.castShadow=gear.receiveShadow=true;
  const root=new T.Group();root.name="Arara · jet";root.add(body,gear,glass,glow);
  return {root,gear,power(amount:number){
    glow.visible=amount>.035;
    glow.scale.z=.12+amount*amount*2.81;
    glow.material.opacity=.25+.65*amount;
  },dispose(){
    root.removeFromParent();map?.dispose();glow.material.map?.dispose();
    for(const m of [body,gear,glass,glow]){m.geometry.dispose();m.material.dispose();m.dispose();}
  }};
}
