// Mesh-space workshop impacts. Strength, indentation and separation are art
// controls for the fictional daemon; contact is measured on rendered triangles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const vec=()=>new THREE.Vector3();
const bruise=new THREE.Color(.30,.13,.17);
const boneBruise=new THREE.Color(.54,.36,.30);
const marrow=new THREE.Color(.45,.19,.12);

export function enableContactColor(g) {
  if (!g.hasAttribute('color')) {
    const values=new Float32Array(g.getAttribute('position').count*3);
    values.fill(1);
    g.setAttribute('color',new THREE.BufferAttribute(values,3));
  }
  return g;
}

// Split only the primitive actually intersected by the incoming ray. The
// newly exposed faces join its real triangle/plane crossings. Other ribs or
// digits sharing the same draw call retain their indices and skinning frame.
function fracture(source, point, incoming) {
  source.computeBoundingBox();
  const box=source.boundingBox;
  const size=box.getSize(vec());
  const axis=vec().setComponent(size.x>size.y && size.x>size.z ? 0 : size.y>size.z ? 1 : 2,1);
  const extent=Math.abs(size.dot(axis)), cross=Math.max(extent*.036,Math.min(size.x,size.y,size.z));
  const center=box.getCenter(vec());
  const station=THREE.MathUtils.clamp(point.clone().sub(center).dot(axis),-.37*extent,.37*extent);
  const cutOrigin=center.addScaledVector(axis,station);
  const normal=axis.clone().addScaledVector(incoming,.28).normalize();
  const shear=incoming.clone().addScaledVector(normal,-incoming.dot(normal));
  const position=source.getAttribute('position'), normals=source.getAttribute('normal');
  const tex=source.getAttribute('uv'), colors=source.getAttribute('color');
  const pos=[],norm=[],uv=[],rgb=[],ids=[];
  const cuts=[[],[]];
  const read=i=>({p:vec().fromBufferAttribute(position,i),n:vec().fromBufferAttribute(normals,i),
    u:new THREE.Vector2().fromBufferAttribute(tex,i),c:new THREE.Color().fromBufferAttribute(colors,i)});
  const blend=(a,b,t)=>({p:a.p.clone().lerp(b.p,t),n:a.n.clone().lerp(b.n,t).normalize(),
    c:a.c.clone().lerp(b.c,t),u:a.u.clone().lerp(b.u,t)});
  const push=(v,offset)=>{
    const p=v.p.clone().add(offset);
    pos.push(p.x,p.y,p.z);norm.push(v.n.x,v.n.y,v.n.z);
    uv.push(v.u.x,v.u.y);rgb.push(v.c.r,v.c.g,v.c.b);
    return pos.length/3-1;
  };
  const signed=p=>p.clone().sub(cutOrigin).dot(normal);
  const displacement=side=>normal.clone().multiplyScalar(side*cross*.072)
    .addScaledVector(shear,side*cross*.105);
  const index=source.index;
  for(let i=0;i<index.count;i+=3){
    const tri=[read(index.getX(i)),read(index.getX(i+1)),read(index.getX(i+2))];
    const d=tri.map(v=>signed(v.p));
    for(const sign of [-1,1]){
      const out=[],edge=[];
      for(let k=0;k<3;k++) {
        const n=(k+1)%3;
        if(d[k]*sign>=0)out.push(tri[k]);
        if((d[k]>=0)!==(d[n]>=0)){
          const hit=blend(tri[k],tri[n],d[k]/(d[k]-d[n]));
          out.push(hit);edge.push(hit.p);
        }
      }
      if(out.length<3)continue;
      const off=displacement(sign);
      const base=out.map(v=>push(v,off));
      for(let j=1;j<base.length-1;j++)ids.push(base[0],base[j],base[j+1]);
      if(edge.length===2)cuts[sign===1?1:0].push(edge);
    }
  }
  const weld=p=>[p.x,p.y,p.z].map(v=>Math.round(v*1e6)).join(',');
  let caps=0;
  for(let side=0;side<2;side++){
    const sign=side?1:-1, edges=cuts[side];
    const graph=new Map();
    for(const [a,b] of edges) {
      const ka=weld(a), kb=weld(b);
      if(ka===kb)continue;
      if(!graph.has(ka))graph.set(ka,{p:a,links:new Set()});
      if(!graph.has(kb))graph.set(kb,{p:b,links:new Set()});
      graph.get(ka).links.add(kb);graph.get(kb).links.add(ka);
    }
    for(const [start,first] of graph) {
      while(first.links.size){
        let k=start;
        const loop=[];
        do {
          const current=graph.get(k);
          loop.push(current.p);
          const next=current.links.values().next().value;
          if(next===undefined)break;
          current.links.delete(next);
          graph.get(next).links.delete(k);
          k=next;
        } while(k!==start && loop.length<=edges.length);
        if(k!==start || loop.length<3)continue;
        const capN=normal.clone().multiplyScalar(-sign);
        const tangent=(Math.abs(capN.y)<.9?vec().set(0,1,0):vec().set(1,0,0)).cross(capN).normalize();
        const bitangent=vec().crossVectors(capN,tangent);
        const flat=loop.map(p=>new THREE.Vector2(p.dot(tangent),p.dot(bitangent)));
        const fc=THREE.ShapeUtils.triangulateShape(flat,[]);
        const off=displacement(sign);
        const ring=loop.map((p,j)=>push({p,n:capN,u:flat[j],c:marrow},off));
        for(const [a,b,c] of fc)ids.push(ring[a],ring[b],ring[c]);
        if(fc.length)caps++;
      }
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [name,arr,stride] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',rgb,3]])
    g.setAttribute(name,new THREE.Float32BufferAttribute(arr,stride));
  g.setIndex(ids);
  g.name=source.name;
  return {geometry:g,caps};
}

// Apply a bounded depression and discoloration to nearby vertices. The
// contacted triangle participates even on a sparsely tessellated joint.
const restShapes = new WeakMap();
function dent(geometry,p,direction,radius,grade,layer,triangle) {
  const pos=geometry.getAttribute('position'),color=geometry.getAttribute('color');
  const marked=new Set(triangle);
  let rest=restShapes.get(geometry);
  if (!rest) {
    rest={position:pos.array.slice(), maxOffset:0};
    restShapes.set(geometry,rest);
  }
  rest.maxOffset=Math.max(rest.maxOffset,radius*(layer==='bone'?.11:.42));
  let changed=0;
  const v=vec(),origin=vec(),c=new THREE.Color();
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i);
    const frac=Math.max(0,1-v.distanceTo(p)/radius);
    const weight=Math.max(frac*frac,marked.has(i)?.12:0);
    if(weight===0)continue;
    origin.fromArray(rest.position,i*3);
    v.addScaledVector(direction,radius*(layer==='bone'?.038:.18)*weight)
      .sub(origin).clampLength(0,rest.maxOffset).add(origin);
    pos.setXYZ(i,v.x,v.y,v.z);
    c.fromBufferAttribute(color,i).lerp(layer==='bone'?boneBruise:bruise,Math.min(.94,(.55+.13*grade)*weight));
    color.setXYZ(i,c.r,c.g,c.b);
    changed++;
  }
  pos.needsUpdate=true; color.needsUpdate=true;
  geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  return changed;
}

export function createContactModel() {
  const boneRegions=new Map(), organRecords=new Map();
  const markedSegments=new Set();
  let boneHits=0, organHits=0, fractures=0;
  function registerBone(seg,parts,apply){
    // Immutable authored pieces retain their names and triangle ownership when
    // batched. A changed primitive is copied only when it first takes damage.
    for(const g of parts)enableContactColor(g);
    const records=parts.map(base=>({base,geometry:base,grade:0,broken:false}));
    boneRegions.set(seg,{records,apply,original:null,active:null});
  }
  function installOriginal(seg, g) { boneRegions.get(seg).original=g; }
  function partAt(seg,faceIndex) {
    let start=0;
    for(const part of boneRegions.get(seg).records) {
      const count=part.geometry.index.count/3;
      if(faceIndex<start+count)return {part,face:faceIndex-start};
      start+=count;
    }
    return null;
  }
  function triangle(g,f) { return [0,1,2].map(i=>g.index.getX(f*3+i)); }
  function strikeBone(seg,hit,p,dir,radius,strength) {
    const region=boneRegions.get(seg);
    const selected=partAt(seg,hit.faceIndex);
    if(!selected)return null;
    const {part,face}=selected;
    if(part.geometry===part.base)part.geometry=part.base.clone();
    part.grade=Math.min(3,part.grade+strength);
    const changed=dent(part.geometry,p,dir,radius,part.grade,'bone',triangle(part.geometry,face));
    let caps=0;
    if(part.grade>=3 && !part.broken) {
      const split=fracture(part.geometry,p,dir);
      if(split.caps>=2) {
        part.geometry.dispose();part.geometry=split.geometry;
        part.broken=true;fractures++;caps=split.caps;
      }else split.geometry.dispose();
    }
    const merged=mergeGeometries(region.records.map(r=>r.geometry));
    region.apply(merged);
    region.active?.dispose();
    region.active=merged;
    markedSegments.add(seg);boneHits++;
    return {layer:'bone',name:part.base.name||'bone',grade:part.grade,fractured:part.broken,caps,changed};
  }
  function strikeOrgan(mesh,hit,p,dir,radius,strength) {
    const g=mesh.geometry;
    let rec=organRecords.get(g);
    if(!rec) {
      rec={position:g.getAttribute('position').array.slice(), normal:g.getAttribute('normal').array.slice(),
        color:g.getAttribute('color').array.slice(), grade:0};
      organRecords.set(g,rec);
    }
    rec.grade=Math.min(3,rec.grade+strength);
    const changed=dent(g,p,dir,radius,rec.grade,'organ',triangle(g,hit.faceIndex));
    organHits++;
    return {layer:'organ',name:mesh.name.replace(/^daemon /,''),grade:rec.grade,changed};
  }
  function clear(){
    for(const seg of markedSegments){
      const region=boneRegions.get(seg);
      for(const r of region.records) {
        if(r.geometry!==r.base)r.geometry.dispose();
        r.geometry=r.base;r.grade=0;r.broken=false;
      }
      region.apply(region.original);region.active.dispose();region.active=null;
    }
    markedSegments.clear();
    for(const [g,rec] of organRecords) {
      const p=g.getAttribute('position'),c=g.getAttribute('color');
      p.array.set(rec.position);p.needsUpdate=true;
      c.array.set(rec.color);c.needsUpdate=true;
      const n=g.getAttribute('normal');
      n.array.set(rec.normal);n.needsUpdate=true;
      g.computeBoundingBox();g.computeBoundingSphere();
    }
    organRecords.clear();boneHits=0;organHits=0;fractures=0;
  }
  function inheritOrgan(source,clone) {
    const prior=organRecords.get(source);
    if (!prior) return;
    organRecords.set(clone,{
      position:clone.getAttribute('position').array.slice(), normal:clone.getAttribute('normal').array.slice(),
      color:clone.getAttribute('color').array.slice(), grade:prior.grade,
    });
  }
  return {registerBone,installOriginal,strikeBone,strikeOrgan,clear,inheritOrgan,
    organGrade:g=>organRecords.get(g)?.grade ?? 0, forgetOrgan:g=>organRecords.delete(g),stats:()=>({boneHits,organHits,fractures})};
}
