import * as T from "three/webgpu";
import {attribute,int,ivec2,mix,normalLocal,positionLocal,positionPrevious,sRGBTransferEOTF,textureLoad,varying,vec3,vec4,vertexIndex} from "three/tsl";
import url from "./assets/crowd/cast-lod.rio?url";
import {unpack} from "./unpack";
import wardrobe from "./assets/crowd/swimwear.json";
import {uploadFirst} from "../world/instance-upload";

// Bake layout (tools/cast/bake-crowd-lod.mjs): idle, eight walk, eight jog, seated, then water frames for swimwear only.
const SLOTS=52,CYCLE=8,FRAMES=2+2*CYCLE,W=1024;
const start={idle:0,walk:1,jog:1+CYCLE,seat:1+2*CYCLE,swim:FRAMES,tread:FRAMES+CYCLE,waterDive:FRAMES+2*CYCLE};
const swimSkins=new Set([...wardrobe.trunks,...wardrobe.women]);
export type LodClip=keyof typeof start;
// TSL's generic node types do not follow swizzles and mixed vector maths; the graph below is checked by the GPU compiler.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V=any;
const skins=new Map<string,{index:number;row:number}>();
let crowd:{corners:number;material:T.MeshStandardNodeMaterial}|undefined;
let loading: Promise<void> | undefined;

function texture(data:Float32Array,width:number,format:T.PixelFormat=T.RGBAFormat){
  const t=new T.DataTexture(data,width,data.length/width/(format===T.RGBAFormat?4:1),format,T.FloatType);
  t.magFilter=t.minFilter=T.NearestFilter;t.needsUpdate=true;return t;
}

/** One standard lit material that skins every street skin from bone textures: the whole distance crowd is one draw. */
class CrowdMaterial extends T.MeshStandardNodeMaterial {
  constructor(private skinned:{position:V;normal:V},color:V) {super({roughness:.85});this.colorNode=varying(color) as V;}
  override setupPosition(builder:T.NodeBuilder){
    positionLocal.assign(this.skinned.position);normalLocal.assign(this.skinned.normal);
    // Motion vectors: the instancing applies last frame's matrix to this; the pose's own motion reads as still.
    if((builder as V).needsPreviousData())positionPrevious.assign(this.skinned.position);
    return super.setupPosition(builder);
  }
}

/**
 * Every street skin simplified, skinned to the humanoid bones, with its albedo baked to vertices. A person draws the
 * longest skin's corner count: corner c of skin k reads its vertex from `corner`, the vertex's rest place, normal,
 * colour, bones and weights from `vert` (four texels), and two bone frames from `bone`, blended.
 */
export function loadCastLods() {
  return loading ??= (async()=>{
    const response=await fetch(url);
    if(!response.ok || !response.body)throw Error("City crowd geometry unavailable");
    const bytes=new Uint8Array(await unpack(response));
    const data=new DataView(bytes.buffer), decoder=new TextDecoder();
    const list=[];
    let at=0,vertices=0,corners=0,totalFrames=0;
    while(at<bytes.length) {
      const length=data.getUint8(at++), count=data.getUint16(at,true), indices=data.getUint16(at+2,true);at+=4;
      const id=decoder.decode(bytes.subarray(at,at+length));at+=length;
      const frameCount=swimSkins.has(id)?FRAMES+3*CYCLE+1:FRAMES;
      const skin={id,count,base:vertices,row:totalFrames,colors:bytes.subarray(at,at+=count*3),index:new Uint16Array(bytes.slice(at,at+=indices*2).buffer),
        rest:new Int16Array(bytes.slice(at,at+=count*6).buffer),normal:new Int8Array(bytes.buffer,at,count*3),skin:bytes.subarray(at+=count*3,at+=count*8),
        rows:new Int16Array(frameCount*SLOTS*12)};
      // Rows come slot, element, frame outermost first, as deltas from the frame before, low bytes then high bytes.
      const n=skin.rows.length,lo=at,hi=at+n;let k=0;
      for(let s=0;s<SLOTS;s++)for(let e=0;e<12;e++)for(let f=0,v=0;f<frameCount;f++,k++)skin.rows[(f*SLOTS+s)*12+e]=v=(v+(bytes[lo+k]|bytes[hi+k]<<8))<<16>>16;
      at+=n*2;
      skins.set(id,{index:list.length,row:totalFrames});totalFrames+=frameCount;list.push(skin);vertices+=count;corners=Math.max(corners,indices);
    }
    const vert=new Float32Array(Math.ceil(vertices/(W/4))*W*4),corner=new Float32Array(Math.ceil(list.length*corners/W)*W);
    const bone=new Float32Array(totalFrames*SLOTS*12);
    list.forEach((s,k)=>{
      for(let i=0;i<s.count;i++){
        const o=(s.base+i)*16,c=s.colors;
        for(let j=0;j<3;j++){vert[o+j]=s.rest[i*3+j]/4096;vert[o+4+j]=s.normal[i*3+j]/127;}
        vert[o+3]=c[i*3]*65536+c[i*3+1]*256+c[i*3+2];
        for(let j=0;j<4;j++){vert[o+8+j]=s.skin[i*8+j];vert[o+12+j]=s.skin[i*8+4+j]/255;}
      }
      // Corners past a skin's own index repeat its first vertex: zero-area triangles the rasterizer drops.
      for(let c=0;c<corners;c++)corner[k*corners+c]=s.base+(c<s.index.length?s.index[c]:0);
      for(let i=0;i<s.rows.length;i++)bone[s.row*SLOTS*12+i]=s.rows[i]/4096;
    });
    const vt=texture(vert,W),ct=texture(corner,W,T.RedFormat),bt=texture(bone,SLOTS*3);
    const look=attribute("look","vec4") as V;
    const t=int(look.x).mul(corners).add(int(vertexIndex)) as V;
    const v=int(textureLoad(ct,ivec2(t.mod(W),t.div(W))).x) as V;
    const texel=(j:number)=>textureLoad(vt,ivec2(v.mod(W/4).mul(4).add(j),v.div(W/4))) as V;
    const a=texel(0),nn=texel(1),joints=texel(2),weights=texel(3);
    const rest=vec4(a.xyz,1) as V,restN=nn.xyz;
    let p:V=vec3(0),n:V=vec3(0);
    for(const k of ["x","y","z","w"] as const){
      const b=int(joints[k]).mul(3),w=weights[k];
      const r=[0,1,2].map(i=>mix(textureLoad(bt,ivec2(b.add(i),int(look.y))),textureLoad(bt,ivec2(b.add(i),int(look.z))),look.w) as V);
      p=p.add(vec3(r[0].dot(rest),r[1].dot(rest),r[2].dot(rest)).mul(w));
      n=n.add(vec3(r[0].xyz.dot(restN),r[1].xyz.dot(restN),r[2].xyz.dot(restN)).mul(w));
    }
    const c=a.w;
    const color=sRGBTransferEOTF(vec3(c.div(65536).floor(),c.div(256).floor().mod(256),c.mod(256)).div(255));
    crowd={corners,material:new CrowdMaterial({position:p,normal:n.normalize()},color)};
  })().catch(error=>{loading=undefined;throw error;});
}

export function castBatches(scene:T.Scene) {
  const {corners,material}=crowd!;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.BufferAttribute(new Float32Array(corners*3),3));
  geometry.setAttribute("normal",new T.BufferAttribute(new Float32Array(corners*3),3));
  let mesh:T.InstancedMesh,look:T.InstancedBufferAttribute,n=0;
  const grow=(size:number)=>{
    mesh?.removeFromParent();mesh?.dispose();
    look=new T.InstancedBufferAttribute(new Float32Array(size*4),4);geometry.setAttribute("look",look);
    mesh=new T.InstancedMesh(geometry,material,size);
    mesh.name="Rio cast distance mesh";mesh.frustumCulled=false;mesh.receiveShadow=true;scene.add(mesh);
  };
  // One placed out of sight, so the boot compile builds the crowd's pipeline.
  grow(512);mesh!.setMatrixAt(0,new T.Matrix4().makeScale(0,0,0));mesh!.count=1;
  return {
    /** `cycle` is the progress in cycles; waterDive plays once, idle and seat ignore it. */
    add(id:string,clip:LodClip,cycle:number,matrix:T.Matrix4){
      const skin=skins.get(id);if(!skin||start[clip]>=FRAMES&&!swimSkins.has(id))return;
      if(n===look.count){
        const old=mesh,was=look.array;grow(n*2);
        mesh.instanceMatrix.array.set(old.instanceMatrix.array);look.array.set(was);
      }
      const loop=clip!=="idle"&&clip!=="seat"&&clip!=="waterDive";
      const dive=clip==="waterDive",f=loop?(cycle%1+1)%1*CYCLE:dive?T.MathUtils.clamp(cycle,0,1)*CYCLE:0;
      const a=Math.floor(f),row=skin.row+start[clip],next=loop?(a+1)%CYCLE:dive?Math.min(a+1,CYCLE):0;
      mesh.setMatrixAt(n,matrix);look.setXYZW(n,skin.index,row+a,row+next,f-a);n++;
    },
    draw(){
      mesh.visible=n>0;mesh.count=n;
      uploadFirst(mesh.instanceMatrix,n);uploadFirst(look,n);
      n=0;
    }
  };
}

