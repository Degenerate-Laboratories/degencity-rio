import * as T from "three/webgpu";
import {attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,positionGeometry,screenSize,smoothstep,varying,vec4} from "three/tsl";
import plan from "./data/power-lines.json";
import {PropMesh,type XYZ} from "./prop-mesh";

/**
 * Favela power lines (placements baked by tools/world/prepare-power-lines.mjs). The formal city's supply is buried,
 * so this draws nothing there. Each pole is concrete with a crossarm, meter boxes and sometimes a transformer; a
 * bundle of wires hangs between linked poles, every pole carries a tangle of slack loops and coils, and service drops
 * run from the poles to the houses and from house to house. Wires are camera-facing ribbons that never thin below a
 * pixel (as the cable car's ropes), so a far favela reads as a haze of lines rather than flicker. Streamed in 128 m
 * cells within 380 m of the player.
 */
const CELL=128,NEAR=380,FAR=520,POLE=9.2;
const mix=(seed:number,k:number)=>{let h=(seed^Math.imul(k+1,0x9e3779b1))>>>0;h=Math.imul(h^h>>>16,0x85ebca6b);h=Math.imul(h^h>>>13,0xc2b2ae35);return ((h^h>>>16)>>>0)/4294967296;};
interface Pole {i:number;x:number;z:number;y:number;yaw:number;junction:boolean;links:number}
const poles:Pole[]=(plan.poles as number[][]).map(([x,z,y,yaw,j],i)=>({i,x:x/10,z:z/10,y:y/10,yaw:yaw/100,junction:!!j,links:0}));
const spans=(plan.spans as number[][]).map(([a,b,wires,base])=>{poles[a].links++;poles[b].links++;return {a:poles[a],b:poles[b],wires,base:base/10};});
const drops=(plan.drops as number[][]).map(d=>d.map(v=>v/10));
const key=(x:number,z:number)=>Math.floor(x/CELL)+","+Math.floor(z/CELL);
const cells=new Map<string,{poles:Pole[];spans:typeof spans;drops:number[][]}>();
const cell=(x:number,z:number)=>{const k=key(x,z);let c=cells.get(k);if(!c)cells.set(k,c={poles:[],spans:[],drops:[]});return c;};
for(const p of poles)cell(p.x,p.z).poles.push(p);
for(const s of spans)cell((s.a.x+s.b.x)/2,(s.a.z+s.b.z)/2).spans.push(s);
for(const d of drops)cell((d[0]+d[3])/2,(d[1]+d[4])/2).drops.push(d);

/** Wire strands: two vertices a point, pushed apart along tangent × view in the vertex shader. */
class Strands {
  xyz:number[]=[];tangents:number[]=[];widths:number[]=[];indices:number[]=[];
  add(points:XYZ[],width:number){
    const start=this.xyz.length/3;
    for(let j=0;j<points.length;j++){
      const p=points[j],a=points[Math.max(0,j-1)],b=points[Math.min(points.length-1,j+1)];
      for(const side of [-1,1]){this.xyz.push(...p);this.tangents.push(b[0]-a[0],b[1]-a[1],b[2]-a[2]);this.widths.push(side*width);}
      const k=start+j*2;if(j<points.length-1)this.indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
  }
  /** A wire hung between two points: it sags by `sag` and bows sideways by `bow` along `side`. */
  hang(a:XYZ,b:XYZ,sag:number,width:number,steps:number,bow=0,side:[number,number]=[0,0]){
    const out:XYZ[]=[];
    for(let j=0;j<=steps;j++){const t=j/steps,f=4*t*(1-t);
      out.push([a[0]+(b[0]-a[0])*t+side[0]*bow*f,a[1]+(b[1]-a[1])*t-sag*f,a[2]+(b[2]-a[2])*t+side[1]*bow*f]);}
    this.add(out,width);
  }
  /** A quadratic curve through a control point, for slack loops at a pole. */
  loop(a:XYZ,c:XYZ,b:XYZ,width:number,steps=8){
    const out:XYZ[]=[];
    for(let j=0;j<=steps;j++){const t=j/steps,u=1-t;out.push([u*u*a[0]+2*u*t*c[0]+t*t*b[0],u*u*a[1]+2*u*t*c[1]+t*t*b[1],u*u*a[2]+2*u*t*c[2]+t*t*b[2]]);}
    this.add(out,width);
  }
  mesh(material:T.Material){
    if(!this.indices.length)return undefined;
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.xyz,3));g.setAttribute("tangentAxis",new T.Float32BufferAttribute(this.tangents,3));
    g.setAttribute("wireWidth",new T.Float32BufferAttribute(this.widths,1));g.setIndex(this.indices);g.computeBoundingSphere();
    // The ribbon is widened in the shader, so the sphere needs the reach of a pixel at the far edge.
    g.boundingSphere!.radius+=1;
    const m=new T.Mesh(g,material);m.name="Favela wires";m.frustumCulled=true;return m;
  }
}

function wireMaterial(){
  const m=new T.MeshBasicNodeMaterial({color:0x17181a,side:T.DoubleSide,transparent:true,depthWrite:false});
  m.forceSinglePass=true;
  const w=attribute("wireWidth","float"),axis=attribute("tangentAxis","vec3");
  const view=cameraPosition.sub(positionGeometry),depth=cameraViewMatrix.mul(vec4(positionGeometry,1)).z.negate();
  const pixel=depth.max(0).mul(2).div(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(screenSize.y));
  m.positionNode=positionGeometry.add(axis.cross(view).normalize().mul(w.sign()).mul(w.abs().max(pixel.mul(.62))));
  m.opacityNode=smoothstep(.02,.22,varying(w.abs().div(pixel.max(.0005)))).mul(.62).add(.3);
  return m;
}

function drawPole(shape:PropMesh,p:Pole){
  const {x,y,z,yaw}=p,s=Math.round(p.x*10)*7919+Math.round(p.z*10);
  const across:[number,number]=[Math.cos(yaw),Math.sin(yaw)],rot:XYZ=[0,-yaw,0],at=(u:number,h:number,v=0):XYZ=>[x+across[0]*u-across[1]*v,y+h,z+across[1]*u+across[0]*v];
  shape.part("box",0x9d998f,at(0,POLE/2),[.24,POLE,.17],rot,.9);
  shape.part("box",0x8f8b82,at(0,.35),[.3,.7,.23],rot,.92);
  shape.part("box",0x7d7a73,at(0,POLE-.55),[1.7,.11,.11],rot,.8);
  for(const u of [-.7,-.25,.25,.7])shape.part("box",0xd9d6cc,at(u,POLE-.42),[.07,.16,.07],rot,.5);
  // Meter boxes, more of them where wires meet.
  const boxes=2+Math.floor(mix(s,1)*3)+(p.junction?3:0);
  for(let k=0;k<boxes;k++){
    const a=mix(s,10+k)*Math.PI*2,h=2.7+mix(s,20+k)*1.9;
    shape.part("box",mix(s,30+k)<.6?0xd8d6cc:0xa9a79e,[x+Math.cos(a)*.24,y+h,z+Math.sin(a)*.24],[.22,.3,.13],[0,-a+Math.PI/2,0],.7);
  }
  if(p.junction||mix(s,2)<.18){
    shape.part("box",0x5b6062,at(.5,POLE-1.9),[.55,.95,.55],rot,.6,.3);
    shape.part("box",0x474b4d,at(.5,POLE-1.35),[.62,.08,.62],rot,.6,.3);
  }
}

function tangle(wires:Strands,p:Pole){
  const s=Math.round(p.x*10)*7919+Math.round(p.z*10)+17;
  const n=Math.min(64,14+p.links*7+(p.junction?16:0));
  const on=(a:number,h:number):XYZ=>[p.x+Math.cos(a)*.16,p.y+h,p.z+Math.sin(a)*.16];
  for(let k=0;k<n;k++){
    const a0=mix(s,k)*Math.PI*2,a1=a0+(mix(s,k+50)-.5)*2.4,h0=5.2+mix(s,k+100)*2.8,h1=Math.max(4.6,h0+(mix(s,k+150)-.5)*.9);
    const out=.22+mix(s,k+200)*.6,dir=mix(s,k+250)*Math.PI*2,drop=.12+mix(s,k+300)*(mix(s,k+350)<.12?1.8:.7);
    wires.loop(on(a0,h0),[p.x+Math.cos(dir)*out,p.y+Math.min(h0,h1)-drop,p.z+Math.sin(dir)*out],on(a1,h1),.008);
  }
  // Wads: a few heights where dozens of short loops knot together beside the pole.
  for(let w=0;w<1+(p.junction?2:0)+(p.links>1?1:0);w++){
    const h=4.6+mix(s,w+600)*3.2,a=mix(s,w+650)*Math.PI*2,cx=p.x+Math.cos(a)*.35,cz=p.z+Math.sin(a)*.35;
    for(let k=0;k<12;k++){
      const b=mix(s,w*40+k+700)*Math.PI*2,c=b+1+mix(s,w*40+k+760)*2.5,r=.14+mix(s,w*40+k+820)*.3;
      wires.loop([cx+Math.cos(b)*r*.4,p.y+h+(mix(s,k+880)-.5)*.5,cz+Math.sin(b)*r*.4],
        [cx+Math.cos((b+c)/2)*r*1.6,p.y+h-.2-mix(s,k+900)*.6,cz+Math.sin((b+c)/2)*r*1.6],
        [cx+Math.cos(c)*r*.4,p.y+h+(mix(s,k+940)-.5)*.5,cz+Math.sin(c)*r*.4],.007,6);
    }
  }
  // Wire wound round the pole where the drops gather.
  for(let k=0;k<2+(p.junction?2:0);k++){
    const out:XYZ[]=[],start=4.3+mix(s,k+400)*2.2,turns=1.5+mix(s,k+450)*2,r=.17+k*.02;
    for(let j=0;j<=24;j++){const t=j/24,a=t*turns*Math.PI*2+k;out.push([p.x+Math.cos(a)*r,p.y+start+t*.9,p.z+Math.sin(a)*r]);}
    wires.add(out,.007);
  }
}

function bundle(wires:Strands,s:(typeof spans)[number]){
  const {a,b}=s,dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz),side:[number,number]=[-dz/L,dx/L],seed=a.i*7919+b.i;
  for(let k=0;k<s.wires;k++){
    const r=(j:number)=>mix(seed,k*16+j),ha=Math.min(POLE-.35,s.base+(k%6)*.24+r(1)*.2),hb=Math.min(POLE-.35,s.base+(k%6)*.24+r(2)*.2);
    const la=(r(3)-.5)*1.3,lb=(r(4)-.5)*1.3,loose=r(5)<.22;
    const A:XYZ=[a.x+side[0]*la,a.y+ha,a.z+side[1]*la],B:XYZ=[b.x+side[0]*lb,b.y+hb,b.z+side[1]*lb];
    wires.hang(A,B,L*(.022+r(6)*.028)*(loose?1.9:1),.009,14,loose?L*.03*(r(7)-.5):0,side);
  }
}

export function createPowerLines(){
  const group=new T.Group();group.name="Favela power lines";
  const wire=wireMaterial(),concrete=new T.MeshStandardMaterial({vertexColors:true,roughness:.88});
  const live=new Map<string,T.Mesh[]>();
  let lastX=Infinity,lastZ=Infinity;
  function build(k:string){
    const c=cells.get(k)!,wires=new Strands(),shape=new PropMesh(),meshes:T.Mesh[]=[];
    for(const p of c.poles){drawPole(shape,p);tangle(wires,p);}
    for(const s of c.spans)bundle(wires,s);
    for(const [x0,z0,y0,x1,z1,y1] of c.drops){
      const L=Math.hypot(x1-x0,z1-z0),seed=Math.round(x0*31+z1*17);
      wires.hang([x0,y0,z0],[x1,y1,z1],L*(.03+mix(seed,1)*.05),.007,10);
      // A second, slacker wire on a third of the drops: the neighbour's tap.
      if(mix(seed,2)<.33)wires.hang([x0,y0+.15,z0],[x1,y1-.1,z1],L*(.07+mix(seed,3)*.06),.006,10);
    }
    const w=wires.mesh(wire);if(w)meshes.push(w);
    if(c.poles.length){const m=new T.Mesh(shape.finish("Favela poles"),concrete);m.name="Favela poles";m.castShadow=m.receiveShadow=true;meshes.push(m);}
    for(const m of meshes)group.add(m);
    live.set(k,meshes);
  }
  function drop(k:string){for(const m of live.get(k)??[]){m.removeFromParent();m.geometry.dispose();}live.delete(k);}
  return {group,
    update(x:number,z:number){
      if(Math.hypot(x-lastX,z-lastZ)<16)return;
      lastX=x;lastZ=z;
      for(const k of [...live.keys()]){const [i,j]=k.split(",").map(Number);if(Math.hypot((i+.5)*CELL-x,(j+.5)*CELL-z)>FAR)drop(k);}
      // A few cells a call, nearest first, so walking into a favela never builds it all in one frame.
      const want=[...cells.keys()].filter(k=>!live.has(k)).map(k=>{const [i,j]=k.split(",").map(Number);return {k,d:Math.hypot((i+.5)*CELL-x,(j+.5)*CELL-z)};})
        .filter(c=>c.d<NEAR).sort((a,b)=>a.d-b.d);
      for(const c of want.slice(0,3))build(c.k);
      if(want.length>3)lastX=Infinity;
    },
    /** Poles are solid to people and cars. */
    blocks(x:number,z:number,r:number){
      return (cells.get(key(x,z))?.poles??[]).some(p=>Math.hypot(p.x-x,p.z-z)<r+.16);
    },
    dispose(){for(const k of [...live.keys()])drop(k);group.removeFromParent();wire.dispose();concrete.dispose();},
  };
}
