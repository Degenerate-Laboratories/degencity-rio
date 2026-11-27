// Bakes the Bloody Mess workshop's procedural interior (ribs, organs, muscle, vessels, cavity lining) for the court cast
// into src/gyms/combat/assets/models/<id>-interior.{json,bin}. Only CPU geometry is read, so the workshop's WebGL page is fine.
//   node scripts/bake-combat-interior.mjs [davi] [lia] [--base http://127.0.0.1:5173] [--check]
// --check bakes in memory and fails unless the files on disk are byte-identical and match the shipped glb.
// What ships is the reduced bake (REDUCTION): about 48k of the workshop's 178k triangles per body. Through the court's
// openings it reads the same as the full one, and the court draws up to 6 wounded bodies.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {Triangle,Vector3} from 'three';
import {MeshoptSimplifier} from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const args=process.argv.slice(2);
const option=name=>{const i=args.indexOf(name);return i<0 ? null : args.splice(i,2)[1];};
const base=option('--base') ?? 'http://127.0.0.1:5173';
const check=args.includes('--check');
const actors=args.filter(a=>!a.startsWith('--'));
if(!actors.length)actors.push('davi','lia');
const models=new URL('../src/gyms/combat/assets/models/',import.meta.url);
const KINDS=['lining','bone','fiber','fascia','heart','lung','liver','gut','supply','return'];
const BUCKETS={lining:['lining'],viscera:['heart','lung','liver','gut'],tissue:['bone','fiber','fascia','supply','return']};
// Mounts: the workshop segment start bone (daemon.js segmentsFromRoles), except the head rides the head bone.
const MOUNT_ROLE={pelvis:'hips',torso:'chest',head:'head',armL:'leftUpperArm',foreL:'leftLowerArm',legL:'leftUpperLeg',shinL:'leftLowerLeg',footL:'leftFoot',
 armR:'rightUpperArm',foreR:'rightLowerArm',legR:'rightUpperLeg',shinR:'rightLowerLeg',footR:'rightFoot'};
const START_ROLE={...MOUNT_ROLE,head:'neck'};
// The reduction drops the feet (the court has no foot links) and decimates each part with meshoptimizer,
// keeping more of what reads through a hole (organs, lining) than of repeated geometry (bones, vessels, muscle).
const REDUCTION={drop:['footL','footR'],targetError:.02,ratio:{lining:.5,bone:.3,fiber:.3,fascia:.4,heart:.6,lung:.6,liver:.6,gut:.6,supply:.3,return:.3}};
// The workshop fits the facial bones to landmarks on the face surface, so orbit rims, cheekbones and jaw stand up to about 3 cm
// proud of the skin (it only ever shows them through holes). The bake tucks the head interior this far under the skin (bind units,
// about 1.1 cm), which also covers the chin skin the neck bone pulls in the idle pose.
const TUCK_CLEARANCE=.012;
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const sanitize=name=>name.replace(/\s/g,'_').replace(/[[\]./:]/g,''); // THREE.PropertyBinding.sanitizeNodeName
const round=x=>Math.round(x*1e6)/1e6;

function glbJson(bytes) {
  assert.equal(bytes.readUInt32LE(0),0x46546c67,'not a glb');
  return JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
}

// Runs in the workshop page: build every segment, return each layer-0 interior mesh in bind space.
function extract({headBone}) {
  const R=window.TS.ragdoll, I=R.interior;
  // three's generateUUID draws Math.random for object ids only; any other caller would make the geometry vary.
  const nativeRandom=Math.random;let randomCalls=0;
  Math.random=()=>{if(!/generateUUID/.test(new Error().stack))randomCalls++;return nativeRandom();};
  try { I.studyAnatomy(); } finally { Math.random=nativeRandom; }
  I.clear(); // organs back to rest, every part visible, no sites
  R.root.updateMatrixWorld(true);
  const V=R.root.position.constructor;
  const skin={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
  R.root.traverse(o=>{
    const b=o.isSkinnedMesh && o.geometry.attributes.dqBind;if(!b)return;
    for(let i=0;i<b.count;i++)for(let k=0;k<3;k++){const x=b.getComponent(i,k);skin.min[k]=Math.min(skin.min[k],x);skin.max[k]=Math.max(skin.max[k],x);}
  });
  // Head shell for the tuck: skin triangles the head segment owns (dominant weight, workshop segOfBone). The skull centre sits
  // over the Head joint, halfway from it to the crown (a bbox centre would follow Lia's hair back).
  const startOf=new Map([...R.segs].map(([key,s])=>[s.startBone,key]));
  const segOf=bone=>{for(let b=bone;b;b=b.parent){const key=startOf.get(b.userData.name)??startOf.get(b.name);if(key)return key;}return 'pelvis';};
  const under=(bone,name)=>{for(let b=bone;b;b=b.parent)if(b.name===name)return true;return false;};
  const shell={tris:[],joint:null,crown:-Infinity};
  R.root.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    const B=o.geometry.attributes.dqBind, S=o.geometry.attributes.skinIndex, W=o.geometry.attributes.skinWeight, index=o.geometry.index;
    const owner=[], head=o.skeleton.bones.findIndex(b=>b.name===headBone);
    shell.joint=o.skeleton.boneInverses[head].clone().invert().elements.slice(12,15);
    for(let i=0;i<B.count;i++){
      let k=0;for(let j=1;j<4;j++)if(W.getComponent(i,j)>W.getComponent(i,k))k=j;
      const bone=o.skeleton.bones[S.getComponent(i,k)];owner.push(segOf(bone)==='head');
      if(under(bone,headBone))shell.crown=Math.max(shell.crown,B.getComponent(i,1));
    }
    for(let t=0;t<index.count;t+=3){
      const v=[index.getX(t),index.getX(t+1),index.getX(t+2)];
      if(v.every(i=>owner[i]))for(const i of v)shell.tris.push(B.getComponent(i,0),B.getComponent(i,1),B.getComponent(i,2));
    }
  });
  const [x,y,z]=shell.joint, headShell={center:[x,(y+shell.crown)/2,z],tris:shell.tris};
  const fixed={'daemon supply vessels':[0xbd353b,.30],'daemon return vessels':[0x54518e,.30]}; // live colour is driven by circulation
  const kindOf=name=>name==='daemon cavity'?'lining':name==='daemon skeleton'?'bone':name==='daemon muscle bundles'?'fiber':name==='daemon fascia'?'fascia':
   name==='daemon heart'?'heart':/^daemon lung /.test(name)?'lung':name==='daemon liver'?'liver':name==='daemon intestinal coil'?'gut':
   name==='daemon supply vessels'?'supply':name==='daemon return vessels'?'return':null;
  const segs=[];let worstBind=0,computedBind=0;
  for(const [key,s] of R.segs) {
    const group=R.frames[key].children.find(c=>c.name===key+' daemon interior');
    if(!group)throw new Error('No interior group for '+key);
    const meshes=[];
    group.traverse(m=>{if(m.isMesh && (m.layers.mask&1)!==0)meshes.push(m);});
    const out=[];
    for(const mesh of meshes) {
      const kind=kindOf(mesh.name);if(!kind)throw new Error('Unknown interior part '+mesh.name+' in '+key);
      const g=mesh.geometry, P=g.attributes.position, N=g.attributes.normal, C=g.attributes.color, B=g.attributes.dqBind;
      if(!N)throw new Error('No normals on '+mesh.name);
      const toBind=(x,y,z)=>R.toBind(key,mesh.localToWorld(new V(x,y,z)));
      const o=toBind(0,0,0), ex=toBind(1,0,0).sub(o), ey=toBind(0,1,0).sub(o), ez=toBind(0,0,1).sub(o);
      // normal matrix = inverse transpose of the linear part [ex ey ez]
      const m=[ex.x,ey.x,ez.x, ex.y,ey.y,ez.y, ex.z,ey.z,ez.z];
      const det=m[0]*(m[4]*m[8]-m[5]*m[7])-m[1]*(m[3]*m[8]-m[5]*m[6])+m[2]*(m[3]*m[7]-m[4]*m[6]);
      if(!(det>0))throw new Error('Mirrored bind transform on '+key+' '+mesh.name+' would flip its winding');
      const cof=[m[4]*m[8]-m[5]*m[7],-(m[3]*m[8]-m[5]*m[6]),m[3]*m[7]-m[4]*m[6],
       -(m[1]*m[8]-m[2]*m[7]),m[0]*m[8]-m[2]*m[6],-(m[0]*m[7]-m[1]*m[6]),
       m[1]*m[5]-m[2]*m[4],-(m[0]*m[5]-m[2]*m[3]),m[0]*m[4]-m[1]*m[3]].map(c=>c/det); // (M^-1)^T
      const n=P.count, position=new Array(n*3), normal=new Array(n*3), color=new Array(n*3);
      if(B) for(const i of [0,n>>1,n-1]) {
        const w=toBind(P.getX(i),P.getY(i),P.getZ(i));
        worstBind=Math.max(worstBind,Math.hypot(w.x-B.getX(i),w.y-B.getY(i),w.z-B.getZ(i)));
      } else computedBind++;
      const [hex,rough]=fixed[mesh.name] ?? [null,mesh.material.roughness];
      const base=hex==null ? mesh.material.color : new mesh.material.color.constructor().setHex(hex);
      for(let i=0;i<n;i++) {
        if(B){position[i*3]=B.getX(i);position[i*3+1]=B.getY(i);position[i*3+2]=B.getZ(i);}
        else{const w=toBind(P.getX(i),P.getY(i),P.getZ(i));position[i*3]=w.x;position[i*3+1]=w.y;position[i*3+2]=w.z;}
        const x=N.getX(i),y=N.getY(i),z=N.getZ(i);
        const nx=cof[0]*x+cof[1]*y+cof[2]*z, ny=cof[3]*x+cof[4]*y+cof[5]*z, nz=cof[6]*x+cof[7]*y+cof[8]*z, l=Math.hypot(nx,ny,nz)||1;
        normal[i*3]=nx/l;normal[i*3+1]=ny/l;normal[i*3+2]=nz/l;
        const vc=C&&mesh.material.vertexColors ? [C.getX(i),C.getY(i),C.getZ(i)] : [1,1,1];
        color[i*3]=base.r*vc[0];color[i*3+1]=base.g*vc[1];color[i*3+2]=base.b*vc[2];
      }
      const index=g.index ? Array.from(g.index.array) : Array.from({length:n},(_,i)=>i);
      out.push({name:mesh.name,kind,back:mesh.material.side===1,roughness:rough,position,normal,color,index});
    }
    segs.push({key,startBone:s.startBone,r:s.r,meshes:out});
  }
  return {segs,skin,headShell,randomCalls,worstBind,computedBind};
}

// Drops vertices no triangle uses (sphere seams and tube caps). Their source normals are zero, so they would decode to NaN.
function compact(data) {
  let dropped=0;
  for(const seg of data.segs)seg.meshes=seg.meshes.map(m=>{
    const map=new Map();for(const i of m.index)if(!map.has(i))map.set(i,map.size);
    const keep=[...map.keys()].sort((a,b)=>a-b);keep.forEach((i,j)=>map.set(i,j));
    dropped+=m.position.length/3-keep.length;
    const pick=a=>keep.flatMap(i=>[a[i*3],a[i*3+1],a[i*3+2]]);
    return {...m,position:pick(m.position),normal:pick(m.normal),color:pick(m.color),index:m.index.map(i=>map.get(i))};
  });
  return dropped;
}

// Queries on the head shell, whose triangles sit in a 2 cm grid. crossing(a,b): the fractions of the segment a->b where it crosses
// the shell (Moller-Trumbore, both faces). outside(v): v is in front of the nearest shell triangle within 4 cm (glTF winding faces out).
function headShell(T) {
  const C=.02, grid=new Map(), cell=x=>Math.floor(x/C), key=(x,y,z)=>(x*4096+y)*4096+z;
  const range=(lo,hi,f)=>{lo=lo.map(cell);hi=hi.map(cell);for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++)f(key(x,y,z));};
  const box=points=>[[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))),[0,1,2].map(k=>Math.max(...points.map(p=>p[k])))];
  const corner=t=>[[T[t],T[t+1],T[t+2]],[T[t+3],T[t+4],T[t+5]],[T[t+6],T[t+7],T[t+8]]];
  for(let t=0;t<T.length;t+=9)range(...box(corner(t)),k=>{if(!grid.has(k))grid.set(k,[]);grid.get(k).push(t);});
  const seen=new Int32Array(T.length/9);let stamp=0;
  const near=(lo,hi,f)=>{stamp++;range(lo,hi,k=>{for(const t of grid.get(k)??[])if(seen[t/9]!==stamp){seen[t/9]=stamp;f(t);}});};
  const crossing=(a,b)=>{
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], hits=[];
    near(...box([a,b]),t=>{
      const e1=[T[t+3]-T[t],T[t+4]-T[t+1],T[t+5]-T[t+2]], e2=[T[t+6]-T[t],T[t+7]-T[t+1],T[t+8]-T[t+2]];
      const q=[d[1]*e2[2]-d[2]*e2[1],d[2]*e2[0]-d[0]*e2[2],d[0]*e2[1]-d[1]*e2[0]], det=e1[0]*q[0]+e1[1]*q[1]+e1[2]*q[2];
      if(Math.abs(det)<1e-14)return;
      const s=[a[0]-T[t],a[1]-T[t+1],a[2]-T[t+2]], u=(s[0]*q[0]+s[1]*q[1]+s[2]*q[2])/det;if(u<0||u>1)return;
      const r=[s[1]*e1[2]-s[2]*e1[1],s[2]*e1[0]-s[0]*e1[2],s[0]*e1[1]-s[1]*e1[0]], v=(d[0]*r[0]+d[1]*r[1]+d[2]*r[2])/det;if(v<0||u+v>1)return;
      const f=(e2[0]*r[0]+e2[1]*r[1]+e2[2]*r[2])/det;if(f>0&&f<1)hits.push(f);
    });
    return hits;
  };
  const tri=new Triangle(), p=new Vector3(), cp=new Vector3(), n=new Vector3();
  const outside=v=>{
    p.fromArray(v);let best=Infinity,side=-1;
    near(v.map(x=>x-.04),v.map(x=>x+.04),t=>{
      tri.a.fromArray(T,t);tri.b.fromArray(T,t+3);tri.c.fromArray(T,t+6);tri.closestPointToPoint(p,cp);
      const d=cp.distanceToSquared(p);if(d<best){best=d;side=tri.getNormal(n).dot(cp.sub(p).negate());}
    });
    return side>0;
  };
  return {crossing,outside};
}

// Every head vertex ends at least TUCK_CLEARANCE under the skin along the ray from the skull centre: an outside vertex measures
// from the last skin crossing before it, an inside one from the first crossing after it. An edge
// between tucked vertices can still leave the skin across a fold (nose, lips); such triangles shrink towards the centre until none
// does. Crossings that stay inside (Lia's hair dips under the scalp) are left alone.
function tuckHead(data) {
  const c=data.headShell.center, {crossing,outside}=headShell(data.headShell.tris), meshes=data.segs.find(s=>s.key==='head').meshes;
  const at=(p,i)=>[p[i],p[i+1],p[i+2]], scale=(p,i,f)=>{for(let k=0;k<3;k++)p[i+k]=c[k]+(p[i+k]-c[k])*f;};
  const leaves=(a,b)=>{const hits=crossing(a,b).sort((x,y)=>x-y);hits.push(1); // midpoints of the pieces between crossings
    return hits.length>1 && hits.some((t,j)=>outside(a.map((x,k)=>x+(b[k]-x)*(t+(hits[j-1]??0))/2)));};
  let moved=0,worst=0;const tucked=new Map(meshes.map(m=>[m,new Set()]));
  for(const m of meshes)for(let i=0,p=m.position;i<p.length;i+=3) {
    const v=at(p,i), L=Math.hypot(v[0]-c[0],v[1]-c[1],v[2]-c[2]);
    const hits=crossing(c,v.map((x,k)=>c[k]+(x-c[k])*(L+1)/L)).map(t=>t*(L+1)); // distances from c, 1 unit past v
    const skin=outside(v) ? Math.max(...hits.filter(h=>h<L)) : Math.min(...hits.filter(h=>h>=L));
    if(!Number.isFinite(skin) || L<=skin-TUCK_CLEARANCE)continue;
    const f=Math.max(0,skin-TUCK_CLEARANCE)/L;
    scale(p,i,f);tucked.get(m).add(i);moved++;worst=Math.max(worst,L*(1-f));
  }
  const cut=[];
  do {
    let n=0;
    for(const m of meshes) {
      const {position:p,index}=m, hot=new Set(), live=tucked.get(m);
      for(let t=0;t<index.length;t+=3) {
        const [a,b,d]=[index[t]*3,index[t+1]*3,index[t+2]*3];
        if((live.has(a)||live.has(b)||live.has(d))&&(leaves(at(p,a),at(p,b))||leaves(at(p,b),at(p,d))||leaves(at(p,d),at(p,a)))){n++;hot.add(a).add(b).add(d);}
      }
      for(const i of hot){scale(p,i,.95);live.add(i);}
    }
    cut.push(n);
  } while(cut.at(-1) && cut.length<40);
  assert.equal(cut.at(-1),0,`head triangles still cut through the skin (per pass ${cut})`);
  return {moved,worst,cut,shellTriangles:data.headShell.tris.length/9};
}

// Collapses edges with meshoptimizer (bundled with three). Kept vertices keep their exact position, normal and colour.
function reduce(data) {
  const segs=data.segs.filter(s=>!REDUCTION.drop.includes(s.key)).map(seg=>({...seg,meshes:seg.meshes.map(m=>{
    const index=Uint32Array.from(m.index), target=Math.floor(index.length*REDUCTION.ratio[m.kind]/3)*3;
    const [kept]=MeshoptSimplifier.simplifyWithAttributes(index,Float32Array.from(m.position),3,Float32Array.from(m.normal),3,[.25,.25,.25],null,target,REDUCTION.targetError);
    const [remap,count]=MeshoptSimplifier.compactMesh(kept);
    const out={...m,position:new Array(count*3),normal:new Array(count*3),color:new Array(count*3),index:Array.from(kept)};
    for(let i=0;i<remap.length;i++){const j=remap[i];if(j===0xffffffff)continue;for(let k=0;k<3;k++){out.position[j*3+k]=m.position[i*3+k];out.normal[j*3+k]=m.normal[i*3+k];out.color[j*3+k]=m.color[i*3+k];}}
    return out;
  })}));
  return {...data,segs};
}

// Quantize and pack one bake. Attributes are structure-of-arrays, each section 4-byte aligned:
// position Int16x3 over bbox, normal Int8x3 (snorm), color Uint8x3 (unorm, linear), tissue Uint8x2 (x roughness unorm, y kind index),
// then one index block per (seg, bucket), local to its vStart, Uint16 when it fits else Uint32.
function pack(page,{id,glbSha256,roles,label}) {
  const segs=[];let vertices=0;
  for(const seg of page.segs) {
    const buckets={};
    for(const [name,kinds] of Object.entries(BUCKETS)) {
      const meshes=seg.meshes.filter(m=>name==='lining' ? m.back : !m.back && kinds.includes(m.kind));
      if(!meshes.length)continue;
      buckets[name]={meshes,vStart:vertices,vCount:meshes.reduce((n,m)=>n+m.position.length/3,0)};
      vertices+=buckets[name].vCount;
    }
    const placed=Object.values(buckets).reduce((n,b)=>n+b.meshes.length,0);
    assert.equal(placed,seg.meshes.length,`every ${seg.key} mesh lands in one bucket`);
    segs.push({seg,buckets});
  }
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const {seg} of segs)for(const m of seg.meshes)for(let i=0;i<m.position.length;i++){const k=i%3;min[k]=Math.min(min[k],m.position[i]);max[k]=Math.max(max[k],m.position[i]);}
  const align=n=>(n+3)&~3;
  const layout={};let offset=0;
  for(const [name,bytes,size] of [['position',2,3],['normal',1,3],['color',1,3],['tissue',1,2]]){layout[name]=offset;offset=align(offset+vertices*bytes*size);}
  let indexBytes=0;
  for(const {buckets} of segs)for(const b of Object.values(buckets)){
    b.indexType=b.vCount>65536?'Uint32':'Uint16';b.iCount=b.meshes.reduce((n,m)=>n+m.index.length,0);
    b.iStart=offset+indexBytes;indexBytes=align(indexBytes+b.iCount*(b.indexType==='Uint32'?4:2));
  }
  const bin=Buffer.alloc(offset+indexBytes);
  const position=new Int16Array(bin.buffer,bin.byteOffset+layout.position,vertices*3);
  const normal=new Int8Array(bin.buffer,bin.byteOffset+layout.normal,vertices*3);
  const color=new Uint8Array(bin.buffer,bin.byteOffset+layout.color,vertices*3);
  const tissue=new Uint8Array(bin.buffer,bin.byteOffset+layout.tissue,vertices*2);
  const decoded=new Float64Array(vertices*3);
  const json={format:'combat-interior-v1',actor:id,variant:label,glbSha256,
   note:'Bind space (skin bindMatrix·position, as dqBind). position Int16 q: p=bbox.min+(q+32768)/65535*(bbox.max-bbox.min). normal Int8/127, color Uint8/255 linear RGB, tissue Uint8 (x=roughness/255, y=kind index into kinds). iStart is a byte offset into the .bin; indices are local to vStart.',
   kinds:KINDS,vertices,bbox:{min:min.map(round),max:max.map(round)},
   attributes:{position:{byteOffset:layout.position,type:'Int16',itemSize:3},normal:{byteOffset:layout.normal,type:'Int8',itemSize:3},
    color:{byteOffset:layout.color,type:'Uint8',itemSize:3},tissue:{byteOffset:layout.tissue,type:'Uint8',itemSize:2}},
   triangles:0,segs:{},workshopR:{}};
  const span=[0,1,2].map(k=>max[k]-min[k]||1);
  for(const {seg,buckets} of segs) {
    const out={mountRole:MOUNT_ROLE[seg.key],mountBone:sanitize(roles[MOUNT_ROLE[seg.key]]),triangles:0,center:null,radius:0,meshes:{},buckets:{}};
    assert.equal(seg.startBone,roles[START_ROLE[seg.key]],`${seg.key} starts at the ${START_ROLE[seg.key]} role`);
    let first=Infinity,last=0;
    for(const [name,b] of Object.entries(buckets)) {
      const indices=b.indexType==='Uint32' ? new Uint32Array(bin.buffer,bin.byteOffset+b.iStart,b.iCount) : new Uint16Array(bin.buffer,bin.byteOffset+b.iStart,b.iCount);
      let v=b.vStart,i=0;
      for(const m of b.meshes) {
        const n=m.position.length/3;
        for(let j=0;j<n;j++,v++) {
          if(!(Math.hypot(m.normal[j*3],m.normal[j*3+1],m.normal[j*3+2])>.5))assert.fail(`${seg.key} ${m.name}: zero normal`);
          for(let k=0;k<3;k++) {
            const q=Math.round((m.position[j*3+k]-min[k])/span[k]*65535)-32768;
            position[v*3+k]=q;decoded[v*3+k]=min[k]+(q+32768)/65535*span[k];
            normal[v*3+k]=Math.round(Math.max(-1,Math.min(1,m.normal[j*3+k]))*127);
            color[v*3+k]=Math.round(Math.max(0,Math.min(1,m.color[j*3+k]))*255);
          }
          tissue[v*2]=Math.round(Math.max(0,Math.min(1,m.roughness))*255);tissue[v*2+1]=KINDS.indexOf(m.kind);
        }
        for(const x of m.index)indices[i++]=x+(v-n)-b.vStart;
        out.meshes[m.name]=(out.meshes[m.name]??0)+m.index.length/3;
      }
      first=Math.min(first,b.vStart);last=Math.max(last,b.vStart+b.vCount);
      out.buckets[name]={vStart:b.vStart,vCount:b.vCount,iStart:b.iStart,iCount:b.iCount,indexType:b.indexType};
      out.triangles+=b.iCount/3;
    }
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let v=first;v<last;v++)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],decoded[v*3+k]);hi[k]=Math.max(hi[k],decoded[v*3+k]);}
    const c=[0,1,2].map(k=>(lo[k]+hi[k])/2);
    for(let v=first;v<last;v++)out.radius=Math.max(out.radius,Math.hypot(decoded[v*3]-c[0],decoded[v*3+1]-c[1],decoded[v*3+2]-c[2]));
    out.center=c.map(round);out.radius=round(out.radius);
    json.segs[seg.key]=out;json.workshopR[seg.key]=round(seg.r);json.triangles+=out.triangles;
  }
  return {json,bin,decoded};
}

await MeshoptSimplifier.ready;
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-webgpu','--mute-audio']});
const report=[];let failed=false;
try {
  for(const id of actors) {
    const glb=await readFile(new URL(`${id}.glb`,models));
    const glbSha256=sha256(glb), roles=glbJson(glb).extras.humanoid;
    const page=await browser.newPage({viewport:{width:640,height:360}});const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(`${base}/gyms/combat/workshop/?actor=${id}`);
    await page.waitForFunction(()=>!!window.TS?.ragdoll?.interior,null,{timeout:60000});
    assert.equal(await page.locator('#player-model').inputValue(),id,`${id}: the workshop loaded another actor`);
    // The page must have loaded the very glb on disk; a stale server copy would bake the wrong body.
    const served=await page.evaluate(async url=>{const r=await fetch(url);return Array.from(new Uint8Array(await r.arrayBuffer()));},`/src/gyms/combat/assets/models/${id}.glb`);
    assert.equal(sha256(Buffer.from(served)),glbSha256,`${id}: served glb differs from the file on disk`);
    const data=await page.evaluate(extract,{headBone:sanitize(roles.head)});
    await page.close();
    assert.deepEqual(errors,[],`${id}: page errors`);
    assert.equal(data.randomCalls,0,`${id}: interior builders called Math.random`);
    assert.equal(data.computedBind,0,`${id}: every interior mesh carries dqBind`);
    assert.ok(data.worstBind<1e-4,`${id}: dqBind agrees with toBind (worst ${data.worstBind})`);
    const unused=compact(data), tuck=tuckHead(data);
    console.log(`${id}: dropped ${unused} unused vertices; tucked ${tuck.moved} head vertices under ${tuck.shellTriangles} skin triangles (worst ${tuck.worst.toFixed(4)}), triangles cutting the skin per pass ${tuck.cut}`);
    const reduced=pack(reduce(data),{id,glbSha256,roles,label:'reduced'});
    reduced.json.reduction=REDUCTION;
    const outputs=[{dir:models,file:`${id}-interior`,...reduced}];
    for(const {dir,file,json,bin,decoded} of outputs) {
      // Containment: every vertex inside the skin bind bbox grown by 2 cm.
      let outside=0;
      for(let v=0;v<decoded.length;v+=3)for(let k=0;k<3;k++){const x=decoded[v+k];if(x<data.skin.min[k]-.02||x>data.skin.max[k]+.02){outside++;break;}}
      const text=JSON.stringify(json,null,1)+'\n';
      const summary={actor:id,file,unused,tuck,triangles:json.triangles,vertices:json.vertices,binBytes:bin.length,outside,worstBind:data.worstBind,
       skinBBox:data.skin,segs:Object.fromEntries(Object.entries(json.segs).map(([k,s])=>[k,{triangles:s.triangles,meshes:s.meshes}])),workshopR:json.workshopR};
      report.push(summary);
      if(outside){console.error(`${file}: ${outside} vertices outside the skin bbox + 2 cm`);failed=true;}
      if(check) {
        const [oldJson,oldBin]=await Promise.all([readFile(new URL(file+'.json',dir),'utf8').catch(()=>''),readFile(new URL(file+'.bin',dir)).catch(()=>Buffer.alloc(0))]);
        const same=oldJson===text && Buffer.compare(oldBin,bin)===0;
        const baked=oldJson && JSON.parse(oldJson).glbSha256;
        console.log(`${file}: ${same?'byte-identical':'DIFFERS from disk'} (bin ${sha256(bin).slice(0,12)})${baked&&baked!==glbSha256?`, stale: baked from glb ${baked.slice(0,12)}, shipped glb is ${glbSha256.slice(0,12)}`:''}`);
        if(!same)failed=true;
      } else {
        await mkdir(dir,{recursive:true});await writeFile(new URL(file+'.json',dir),text);await writeFile(new URL(file+'.bin',dir),bin);
        console.log(`${file}: ${json.triangles} triangles, ${json.vertices} vertices, ${(bin.length/1048576).toFixed(2)} MB, sha256 ${sha256(bin)}`);
      }
    }
  }
} finally { await browser.close(); }
if(process.env.RIO_CAPTURES)await writeFile(`${process.env.RIO_CAPTURES}/result.json`,JSON.stringify(report,null,1));
if(failed)process.exit(1);
