// Pointer picking on the posed donor. Bind-space triangle buckets carry local
// bounds for every bone that influences them. Their transformed union contains
// every weighted vertex, including the new fragments after a contact cut.
import * as THREE from 'three';

export function createCutPicker(records, boneOwner, inAperture) {
  const cached = new WeakMap();
  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const crossing = new THREE.Vector3(), bary = new THREE.Vector3();
  const bindPoint = new THREE.Vector3(), bindVertex = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), bounds = new THREE.Box3(), boneBox = new THREE.Box3();
  function indexMesh(mesh) {
    const geometry = mesh.geometry;
    const { position, skinIndex, skinWeight } = geometry.attributes;
    const buckets = new Map(), grid = .22, coordinate = new Float32Array(position.count * 3);
    for (let i=0; i<position.count; i++) {
      p.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix).toArray(coordinate,i*3);
    }
    for (let f=0; f<geometry.index.count; f+=3) {
      const ia=geometry.index.getX(f), ib=geometry.index.getX(f+1), ic=geometry.index.getX(f+2);
      p.fromArray(coordinate,ia*3).add(a.fromArray(coordinate,ib*3)).add(b.fromArray(coordinate,ic*3));
      p.divideScalar(3*grid).floor();
      const key = p.x+','+p.y+','+p.z;
      let group = buckets.get(key);
      if (!group) {
        group = { faces:[], byBone:new Map(), verts:new Set() };
        buckets.set(key,group);
      }
      group.faces.push(ia,ib,ic);
      group.verts.add(ia).add(ib).add(ic);
    }
    for (const group of buckets.values()) {
      for (const i of group.verts) {
        for (let k=0; k<4; k++) {
          if (skinWeight.getComponent(i,k)<=0) continue;
          const id=skinIndex.getComponent(i,k);
          let box=group.byBone.get(id);
          if (!box) group.byBone.set(id,box=new THREE.Box3());
          box.expandByPoint(p.fromArray(coordinate,i*3).applyMatrix4(mesh.skeleton.boneInverses[id]));
        }
      }
      delete group.verts;
    }
    const entry={ groups:[...buckets.values()], positions:new Float32Array(coordinate.length),
      seen:new Uint32Array(position.count), pass:0 };
    cached.set(geometry,entry);
    return entry;
  }

  function posed(mesh,index,i,out) {
    if (index.seen[i]!==index.pass) {
      mesh.getVertexPosition(i,out).applyMatrix4(mesh.matrixWorld).toArray(index.positions,i*3);
      index.seen[i]=index.pass;
    }
    return out.fromArray(index.positions,i*3);
  }
  return function pick(caster) {
    const ray=caster.ray, candidates=[];
    for (const {mesh,covered,tear} of records()) {
      if (!mesh.visible || !mesh.geometry.index?.count) continue;
      const entry=cached.get(mesh.geometry) ?? indexMesh(mesh);
      entry.pass++;
      for (const group of entry.groups) {
        bounds.makeEmpty();
        for (const [id,box] of group.byBone) {
          matrix.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(mesh.skeleton.bones[id].matrixWorld);
          bounds.union(boneBox.copy(box).applyMatrix4(matrix));
        }
        if (!ray.intersectBox(bounds,crossing)) continue;
        const distance=bounds.containsPoint(ray.origin) ? 0 : crossing.distanceTo(ray.origin);
        candidates.push({mesh,group,entry,covered,tear,distance});
      }
    }
    candidates.sort((x,y)=>x.distance-y.distance);
    let result=null, closest=caster.far;
    for(const candidate of candidates) {
      if(candidate.distance>closest+1e-7) break;
      const {mesh,group,entry,covered,tear}=candidate;
      for(let f=0; f<group.faces.length; f+=3) {
        const ia=group.faces[f], ib=group.faces[f+1], ic=group.faces[f+2];
        posed(mesh,entry,ia,a); posed(mesh,entry,ib,b); posed(mesh,entry,ic,c);
        if(!ray.intersectTriangle(a,b,c,false,crossing))continue;
        const distance=crossing.distanceTo(ray.origin);
        if(distance<caster.near || distance>=closest)continue;
        const shares=new Map();
        THREE.Triangle.getBarycoord(crossing,a,b,c,bary);
        const {skinIndex,skinWeight,dqBind}=mesh.geometry.attributes;
        if(!covered && dqBind && inAperture) {
          bindPoint.fromBufferAttribute(dqBind,ia).multiplyScalar(bary.x)
            .addScaledVector(bindVertex.fromBufferAttribute(dqBind,ib),bary.y)
            .addScaledVector(bindVertex.fromBufferAttribute(dqBind,ic),bary.z);
          if(inAperture(bindPoint,false))continue;
        }
        for(const [i,t] of [[ia,bary.x],[ib,bary.y],[ic,bary.z]]) for(let k=0;k<4;k++) {
          const w=t*skinWeight.getComponent(i,k);
          if(w<=0)continue;
          const key=boneOwner(mesh.skeleton.bones[skinIndex.getComponent(i,k)]);
          shares.set(key,(shares.get(key) ?? 0)+w);
        }
        const seg=[...shares.keys()].reduce((best,key)=>shares.get(key)>(shares.get(best) ?? 0)?key:best,null);
        if(!seg)continue;
        const normal=THREE.Triangle.getNormal(a,b,c,new THREE.Vector3());
        if(normal.dot(ray.direction)>0)normal.negate();
        const fold = mesh.geometry.attributes.dqFold;
        const rim = tear && fold && fold.getW(ia) + fold.getW(ib) + fold.getW(ic) < .01;
        result={seg,covered,point:crossing.clone(),normal,distance,tear,lip:rim ? tear : null,
          triangle:{mesh, geometry:mesh.geometry, indices:[ia,ib,ic], barycentric:bary.clone()}};
        closest=distance;
      }
    }
    return result;
  };
}
