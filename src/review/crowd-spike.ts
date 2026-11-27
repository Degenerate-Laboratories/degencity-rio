// E2 crowd rendering spike: one street skin walking, drawn as the runtime's posed meshes, as a vertex animation
// texture or with instanced skinning from a bone texture. Review only; nothing here is imported by the game.
// `?crowd=posed|vat|skin&n=500|2000|5000` picks the start; `?renderer=webgl2` forces the fallback.
// window.__crowdSpike exposes per-frame CPU and GPU times for scripts/check-crowd-spike.mjs.
import * as T from "three/webgpu";
import {attribute,cos,int,ivec2,mix,normalLocal,positionLocal,sin,textureLoad,time,vec3,vec4} from "three/tsl";
import {createReviewRenderer,rendererLabel} from "./renderer";
import meta from "./crowd-spike/city-office.json";
import dataUrl from "./crowd-spike/city-office.crowd?url";
import "./gym.css";

type Option="posed"|"vat"|"skin";
const options:Record<Option,string>={posed:"Posed meshes (current)",vat:"Vertex animation texture",skin:"Instanced skinning"};
const counts=[500,2000,5000] as const;
const AREA=120, SPEED=1.3;
// TSL's generic node types do not follow swizzles and mixed vector maths; the graph below is checked by the GPU compiler.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V3=any;

async function loadBake(){
  const response=await fetch(new URL(dataUrl,document.baseURI));
  if(!response.ok||!response.body)throw Error("Crowd spike bake unavailable");
  const buffer=await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const view=<A>(name:keyof typeof meta.layout,Kind:new(b:ArrayBuffer,o:number,l:number)=>A)=>new Kind(buffer,meta.layout[name].offset,meta.layout[name].length);
  return {
    index:view("index",Uint16Array),colors:view("colors",Uint8Array),rest:view("rest",Float32Array),restNormal:view("restNormal",Float32Array),
    joints:view("joints",Uint16Array),weights:view("weights",Float32Array),vatPos:view("vatPos",Uint16Array),vatNormal:view("vatNormal",Uint16Array),
    boneRows:view("boneRows",Float32Array),
  };
}
type Bake=Awaited<ReturnType<typeof loadBake>>;

/** A standard lit material whose local position and normal come from an animation graph. */
class CrowdMaterial extends T.MeshStandardNodeMaterial {
  constructor(private animate:()=>{position:V3;normal:V3}) {super({vertexColors:true,roughness:.85});}
  override setupPosition(){
    const {position,normal}=this.animate();
    positionLocal.assign(position);normalLocal.assign(normal);
    return positionLocal;
  }
}

function sharedGeometry(bake:Bake,n:number){
  const g=new T.InstancedBufferGeometry();
  g.setIndex(new T.BufferAttribute(bake.index,1));
  g.setAttribute("position",new T.BufferAttribute(bake.rest,3));
  g.setAttribute("normal",new T.BufferAttribute(bake.restNormal,3));
  g.setAttribute("color",new T.BufferAttribute(bake.colors,3,true));
  g.setAttribute("vid",new T.BufferAttribute(Float32Array.from({length:meta.vertices},(_,i)=>i),1));
  const place=new T.InstancedBufferAttribute(new Float32Array(n*4),4);place.setUsage(T.DynamicDrawUsage);
  g.setAttribute("place",place);
  g.instanceCount=n;
  return {g,place};
}

/** Per instance: (x, y, z, yaw) in place, (cycle phase, cycles per second) in gait. */
function placed(){
  const place=attribute("place","vec4") as V3;
  const c=cos(place.w),s=sin(place.w);
  return (v:V3,translate=true)=>{
    const r=vec3(v.x.mul(c).add(v.z.mul(s)),v.y,v.z.mul(c).sub(v.x.mul(s)));
    return translate?r.add(place.xyz):r;
  };
}
function frames(){
  const gait=attribute("gait","vec2") as V3;
  const frame:V3=(time as V3).mul(gait.y).add(gait.x).fract().mul(meta.frames);
  const f0=frame.floor();
  return {a:frame.sub(f0),y0:int(f0),y1:int(f0.add(1).mod(meta.frames))};
}

function makeVat(bake:Bake,n:number){
  const pos=new T.DataTexture(bake.vatPos,meta.vertices,meta.frames,T.RGBAFormat,T.HalfFloatType);
  const nor=new T.DataTexture(bake.vatNormal,meta.vertices,meta.frames,T.RGBAFormat,T.HalfFloatType);
  for(const t of [pos,nor]){t.needsUpdate=true;t.magFilter=t.minFilter=T.NearestFilter;}
  const {g,place}=sharedGeometry(bake,n);
  const material=new CrowdMaterial(()=>{
    const {a,y0,y1}=frames(),x=int(attribute("vid","float"));
    const rot=placed();
    const p=mix(textureLoad(pos,ivec2(x,y0)).xyz,textureLoad(pos,ivec2(x,y1)).xyz,a) as V3;
    const nn=mix(textureLoad(nor,ivec2(x,y0)).xyz,textureLoad(nor,ivec2(x,y1)).xyz,a) as V3;
    return {position:rot(p),normal:rot(nn,false).normalize() as V3};
  });
  return {g,place,material,textures:[pos,nor]};
}

function makeSkin(bake:Bake,n:number){
  const rows=new T.DataTexture(bake.boneRows,meta.bones*3,meta.frames,T.RGBAFormat,T.FloatType);
  rows.needsUpdate=true;rows.magFilter=rows.minFilter=T.NearestFilter;
  const {g,place}=sharedGeometry(bake,n);
  g.setAttribute("skinIndex",new T.Uint16BufferAttribute(bake.joints,4));
  g.setAttribute("skinWeight",new T.BufferAttribute(bake.weights,4));
  const material=new CrowdMaterial(()=>{
    const {a,y0,y1}=frames();
    const index=attribute("skinIndex","uvec4") as V3,weight=attribute("skinWeight","vec4") as V3;
    const rest=vec4(attribute("position","vec3"),1) as V3,restN=attribute("normal","vec3") as V3;
    let p:V3=vec3(0) as V3,nn:V3=vec3(0) as V3;
    for(const k of ["x","y","z","w"] as const){
      const b=int(index[k]).mul(3),w=weight[k];
      const r=[0,1,2].map(i=>mix(textureLoad(rows,ivec2(b.add(i),y0)),textureLoad(rows,ivec2(b.add(i),y1)),a) as V3);
      p=p.add(vec3(r[0].dot(rest),r[1].dot(rest),r[2].dot(rest)).mul(w)) as V3;
      nn=nn.add(vec3(r[0].xyz.dot(restN),r[1].xyz.dot(restN),r[2].xyz.dot(restN)).mul(w)) as V3;
    }
    const rot=placed();
    return {position:rot(p),normal:rot(nn,false).normalize() as V3};
  });
  return {g,place,material,textures:[rows]};
}

/** The runtime's approach (src/client/cast-lod.ts): four walk poses, one instanced batch each, matrices every frame. */
function makePosed(bake:Bake,n:number){
  const poses=[0,.25,.5,.75].map(at=>{
    const f=Math.round(at*meta.frames)%meta.frames,v=new Float32Array(meta.vertices*3),nn=new Float32Array(meta.vertices*3);
    for(let i=0;i<meta.vertices;i++)for(let k=0;k<3;k++){
      v[i*3+k]=T.DataUtils.fromHalfFloat(bake.vatPos[(f*meta.vertices+i)*4+k]);nn[i*3+k]=T.DataUtils.fromHalfFloat(bake.vatNormal[(f*meta.vertices+i)*4+k]);
    }
    const g=new T.BufferGeometry();g.setIndex(new T.BufferAttribute(bake.index,1));
    g.setAttribute("position",new T.BufferAttribute(v,3));g.setAttribute("normal",new T.BufferAttribute(nn,3));
    g.setAttribute("color",new T.BufferAttribute(bake.colors,3,true));
    return g;
  });
  const material=new T.MeshStandardNodeMaterial({vertexColors:true,roughness:.85});
  return poses.map(g=>{
    const mesh=new T.InstancedMesh(g,material,n);mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    return mesh;
  });
}

export function mountCrowdSpike(container:HTMLElement):()=>void{
  const query=new URLSearchParams(location.search);
  let option:Option=(query.get("crowd") as Option) in options?query.get("crowd") as Option:"vat";
  let count=Number(query.get("n")) || 2000;
  container.innerHTML=`
    <section class="gym-shell" data-review-context="Gym / Crowd spike">
      <header class="gym-heading"><h1>Crowd spike</h1><p>One street skin (${meta.id}, ${meta.triangles} of ${meta.sourceTriangles} triangles) walking ${AREA} m × ${AREA} m, three ways.</p></header>
      <div class="gym-main"><div class="gym-screen" style="height:auto;aspect-ratio:16/9"><canvas class="gym-view" aria-label="Crowd spike view"></canvas></div></div>
      <aside class="gym-panel">
        <fieldset disabled><legend>Method</legend>
          ${Object.entries(options).map(([id,name])=>`<label style="display:block"><input type="radio" name="crowd-option" value="${id}" ${id===option?"checked":""}> ${name}</label>`).join("")}
        </fieldset>
        <fieldset disabled><legend>People</legend>
          ${counts.map(n=>`<label style="display:block"><input type="radio" name="crowd-count" value="${n}" ${n===count?"checked":""}> ${n.toLocaleString("en")}</label>`).join("")}
        </fieldset>
        <dl data-crowd-readout><dt>Status</dt><dd>Loading</dd></dl>
      </aside>
    </section>`;
  const canvas=container.querySelector("canvas")!,screen=container.querySelector<HTMLElement>(".gym-screen")!;
  const readout=container.querySelector<HTMLElement>("[data-crowd-readout]")!;
  const abort=new AbortController(),{signal}=abort;
  const probe={ready:false,option,count,renderer:"",cpu:[] as number[],gpu:[] as number[],gap:[] as number[],draws:0,triangles:0,textureBytes:0,downloadBytes:0};
  (globalThis as unknown as {__crowdSpike:typeof probe}).__crowdSpike=probe;
  let renderer:T.WebGPURenderer|undefined,observer:ResizeObserver|undefined,frame=0,bake:Bake|undefined;
  const scene=new T.Scene();scene.background=new T.Color(0x9fb8c2);
  scene.add(new T.HemisphereLight(0xdfeeff,0x6b5a45,1.6));
  const sun=new T.DirectionalLight(0xfff1dc,2.4);sun.position.set(30,60,20);scene.add(sun);
  const ground=new T.Mesh(new T.PlaneGeometry(AREA*1.6,AREA*1.6).rotateX(-Math.PI/2),new T.MeshStandardNodeMaterial({color:0x8b8478,roughness:1}));
  scene.add(ground);
  const camera=new T.PerspectiveCamera(50,16/9,.5,400);camera.position.set(0,26,AREA*.62);camera.lookAt(0,0,-AREA*.08);

  // Walkers: start, heading and pace. Every option moves the same people on the CPU every frame.
  let walkers:{x:number;z:number;yaw:number;pace:number;phase:number}[]=[];
  let crowd:{update(t:number):void;dispose():void}|undefined;
  const seeded=(seed:number)=>()=>((seed=Math.imul(seed^seed>>>15,0x2c1b3c6d)+0x6d2b79f5|0)>>>0)/4294967296;
  function build(){
    crowd?.dispose();
    const random=seeded(7);
    walkers=Array.from({length:count},()=>({x:(random()-.5)*AREA,z:(random()-.5)*AREA,yaw:random()*Math.PI*2,pace:.85+random()*.3,phase:random()}));
    const wrap=(v:number)=>((v+AREA/2)%AREA+AREA)%AREA-AREA/2;
    const at=(w:typeof walkers[number],t:number)=>{const d=SPEED*w.pace*t;return [wrap(w.x+Math.sin(w.yaw)*d),wrap(w.z+Math.cos(w.yaw)*d)];};
    if(option==="posed"){
      const meshes=makePosed(bake!,count);meshes.forEach(m=>scene.add(m));
      const m=new T.Matrix4(),q=new T.Quaternion(),p=new T.Vector3(),one=new T.Vector3(1,1,1),up=new T.Vector3(0,1,0);
      const fill=[0,0,0,0];
      crowd={update(t){
        fill.fill(0);
        for(const w of walkers){
          const [x,z]=at(w,t),pose=Math.floor((t*w.pace/meta.duration+w.phase)*4)%4;
          meshes[pose].setMatrixAt(fill[pose]++,m.compose(p.set(x,0,z),q.setFromAxisAngle(up,w.yaw),one));
        }
        meshes.forEach((mesh,i)=>{mesh.count=fill[i];mesh.visible=fill[i]>0;mesh.instanceMatrix.needsUpdate=true;});
      },dispose(){for(const mesh of meshes){mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();}}};
      probe.textureBytes=0;probe.downloadBytes=meta.download.posed;
    } else {
      const {g,place,material,textures}=(option==="vat"?makeVat:makeSkin)(bake!,count);
      g.setAttribute("gait",new T.InstancedBufferAttribute(Float32Array.from(walkers.flatMap(w=>[w.phase,w.pace/meta.duration])),2));
      const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;scene.add(mesh);
      const a=place.array as Float32Array;
      crowd={update(t){
        walkers.forEach((w,i)=>{const [x,z]=at(w,t);a[i*4]=x;a[i*4+1]=0;a[i*4+2]=z;a[i*4+3]=w.yaw;});
        place.needsUpdate=true;
      },dispose(){mesh.removeFromParent();g.dispose();material.dispose();textures.forEach(t=>t.dispose());}};
      probe.textureBytes=meta.textureBytes[option];probe.downloadBytes=meta.download[option];
    }
    Object.assign(probe,{option,count,ready:false,cpu:[],gpu:[],gap:[]});
  }

  const write=(rows:[string,string][])=>{readout.innerHTML=rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join("");};
  const recent=(v:number[])=>{const s=v.slice(-120).sort((a,b)=>a-b);return s.length?s[s.length>>1].toFixed(2)+" ms":"n/a";};
  let shown=0,last=0;
  const start=performance.now();
  function render(stamp=0){
    if(!renderer||!crowd)return;
    const a=performance.now();
    if(last)probe.gap.push(stamp-last);last=stamp;
    crowd.update((a-start)/1000);
    renderer.render(scene,camera);
    probe.cpu.push(performance.now()-a);
    const info=renderer.info.render;probe.draws=info.drawCalls;probe.triangles=info.triangles;probe.ready=true;
    void renderer.resolveTimestampsAsync("render" as T.TimestampQuery).then(ms=>{if(ms!==undefined)probe.gpu.push(ms);});
    if(a-shown>500){shown=a;write([["Renderer",probe.renderer],["Draws",String(probe.draws)],["Triangles",probe.triangles.toLocaleString("en")],
      ["CPU (update + submit)",recent(probe.cpu)],["GPU",recent(probe.gpu)],["Animation textures",(probe.textureBytes/1024).toFixed(0)+" KB"],["Download (gzip)",(probe.downloadBytes/1024).toFixed(0)+" KB"]]);}
    frame=requestAnimationFrame(render);
  }
  function resize(){
    if(!renderer)return;
    renderer.setSize(screen.clientWidth,screen.clientHeight,false);
    camera.aspect=screen.clientWidth/Math.max(1,screen.clientHeight);camera.updateProjectionMatrix();
  }
  for(const input of container.querySelectorAll<HTMLInputElement>("input[type=radio]"))input.addEventListener("change",()=>{
    if(input.name==="crowd-option")option=input.value as Option;else count=Number(input.value);
    build();
  },{signal});

  void Promise.all([createReviewRenderer(canvas,true),loadBake()]).then(([instance,data])=>{
    if(signal.aborted){instance.dispose();return;}
    renderer=instance;bake=data;probe.renderer=rendererLabel(renderer);
    observer=new ResizeObserver(resize);observer.observe(screen);resize();
    build();render();
    for(const f of container.querySelectorAll("fieldset"))f.disabled=false;
  }).catch(error=>{
    if(signal.aborted)return;
    write([["Status","Could not open the crowd spike. Reload to retry."]]);console.error("Crowd spike setup failed",error);
  });
  return ()=>{abort.abort();cancelAnimationFrame(frame);observer?.disconnect();crowd?.dispose();renderer?.dispose();};
}
