// Clip rigid workshop interior triangles in the native segment coordinate
// system. Keep the original triangle number for contact-induced bone damage.
import * as THREE from 'three';

function sliceGeometry(source, lo, hi) {
  source.computeBoundingBox();
  if (source.boundingBox.min.z>=lo && source.boundingBox.max.z<=hi) return {geometry:source};
  const attributes=Object.entries(source.attributes);
  const pos=source.attributes.position, ids=[], originalFaces=[], vertices=[];
  const vertexCache=new Map();
  function vertex(a,b=a,t=0) {
    if(a>b){[a,b]=[b,a];t=1-t;}
    const key=a+','+b+','+t;
    if(!vertexCache.has(key)) {
      vertexCache.set(key,vertices.length);
      vertices.push({a,b,t,z:THREE.MathUtils.lerp(pos.getZ(a),pos.getZ(b),t)});
    }
    return vertexCache.get(key);
  }
  function clip(polygon, z, sign) {
    if(!Number.isFinite(z)) return polygon;
    const out=[];
    for(let i=0;i<polygon.length;i++) {
      const a=vertices[polygon[i]], b=vertices[polygon[(i+1)%polygon.length]];
      const da=(a.z-z)*sign, db=(b.z-z)*sign;
      if(da>=0)out.push(polygon[i]);
      if(da*db>=0)continue;
      // Any new crossing on the second parallel plane still lies along
      // one edge of the original triangle. Reuse its initial attributes.
      const edge=[...new Set([a.a,a.b,b.a,b.b])];
      const [start,end]=edge;
      out.push(vertex(start,end,(z-pos.getZ(start))/(pos.getZ(end)-pos.getZ(start))));
    }
    return out;
  }
  const index=source.index;
  for(let f=0;f<index.count;f+=3) {
    const a=index.getX(f), b=index.getX(f+1), c=index.getX(f+2);
    if(Math.max(pos.getZ(a),pos.getZ(b),pos.getZ(c))<lo || Math.min(pos.getZ(a),pos.getZ(b),pos.getZ(c))>hi)continue;
    let polygon=[vertex(a),vertex(b),vertex(c)];
    polygon=clip(clip(polygon,lo,1),hi,-1);
    for(let j=1;j<polygon.length-1;j++) {
      ids.push(polygon[0],polygon[j],polygon[j+1]); originalFaces.push(f/3);
    }
  }
  // Discard out-of-range scratch vertices so bounds also describe this half.
  const used=[...new Set(ids)], remap=new Map(used.map((value,id)=>[value,id]));
  const geometry=new THREE.BufferGeometry();
  for(const [name,attr] of attributes) {
    const stride=attr.itemSize, numbers=new Float32Array(used.length*stride);
    used.forEach((index,i)=>{
      const {a,b,t}=vertices[index];
      for(let k=0;k<stride;k++)numbers[i*stride+k]=THREE.MathUtils.lerp(attr.getComponent(a,k),attr.getComponent(b,k),t);
    });
    geometry.setAttribute(name,new THREE.BufferAttribute(numbers,stride));
  }
  geometry.name=source.name;
  geometry.setIndex(ids.map(i=>remap.get(i)));
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  return {geometry,originalFaces};
}

export function createInteriorSections({build,builds,studyBones,domains,frames,sites,sync}) {
  const sources=new Map(), regions=new Map();
  function applyPart(region, i) {
    const original=region.source.parts[i], current=region.parts[i];
    const mesh=current.mesh, study=current.study;
    const {geometry,originalFaces}=sliceGeometry(original.geometry,region.lo,region.hi);
    region.owned[i]?.dispose();
    region.owned[i]=geometry===original.geometry?null:geometry;
    mesh.geometry=geometry;
    if(study)study.geometry=geometry;
    if(current.key==='bone')region.boneFaces=originalFaces;
  }
  function split(seg,z,key) {
    let owner=regions.get(seg);
    if(!owner) {
      const {parts}=build(seg);
      const original=parts.map(part=>({geometry:part.mesh.geometry,study:part.key==='bone'?studyBones.get(seg):part.study}));
      const source={seg,parts:original};
      sources.set(seg,source);
      owner={seg,source,lo:-Infinity,hi:Infinity,parts:parts.map((part,i)=>({...part,study:original[i].study})),owned:[]};
      regions.set(seg,owner);
    }
    const source=owner.source, group=new THREE.Group();
    group.name=key+' daemon interior';frames[key].add(group);
    const parts=owner.parts.map(part=>{
      const mesh=part.mesh.clone(false);group.add(mesh);
      const study=part.study?.clone(false);
      if(study)frames[key].add(study);
      if(part.key==='bone')studyBones.set(key,study);
      return {...part,mesh,study};
    });
    domains.set(key,domains.get(source.seg));
    builds.set(key,{group,parts});
    const distal={seg:key,source,lo:z,hi:owner.hi,parts,owned:[]};
    owner.hi=z;regions.set(key,distal);
    for(const region of [owner,distal])for(let i=0;i<parts.length;i++)applyPart(region,i);
    for(const site of sites) if(site.seg===seg && site.p.clone().applyMatrix4(domains.get(seg)).z>z)site.seg=key;
    sync();
  }
  function updateBone(seg,geometry) {
    const source=sources.get(seg);
    if(!source)return;
    const i=regions.get(seg).parts.findIndex(part=>part.key==='bone');
    source.parts[i].geometry=geometry;
    for(const region of regions.values())if(region.source===source)applyPart(region,i);
  }
  function reset() {
    for(const region of regions.values()) {
      const {seg,source,parts}=region;
      for(let i=0;i<parts.length;i++) {
        if(seg===source.seg) {
          parts[i].mesh.geometry=source.parts[i].geometry;
          if(parts[i].study)parts[i].study.geometry=source.parts[i].geometry;
        }else parts[i].study?.removeFromParent();
        region.owned[i]?.dispose();
      }
      if(seg===source.seg) continue;
      builds.get(seg).group.removeFromParent();builds.delete(seg);
      studyBones.delete(seg);domains.delete(seg);
    }
    regions.clear();sources.clear();
  }
  function contains(seg,z) {
    const region=regions.get(seg);
    return !region || (z>=region.lo-.00001 && z<=region.hi+.00001);
  }
  function opens(seg,site) {
    if(site.seg===seg)return true;
    const region=regions.get(seg);
    if(!region || regions.get(site.seg)?.source!==region.source)return false;
    const z=site.p.clone().applyMatrix4(domains.get(seg)).z;
    return z+site.reach>=region.lo && z-site.reach<=region.hi;
  }
  return {split,updateBone,reset,contains,opens,originalFace:(seg,i)=>regions.get(seg)?.boneFaces?.[i] ?? i};
}
