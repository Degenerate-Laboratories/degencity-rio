// Cut the daemon workshop's rendered skin at the interpolated boundary between
// the two joint subtrees. All positions, outlines and section extents come from
// the loaded daemon GLTF. Interior colors, relief and branching bone shapes are
// original fantasy art, specified as fractions of the measured section.
import * as THREE from 'three';
import { createCutPicker } from './cut-picking.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const shellMaterials = new Set([
  'Demon-Face',
  'Demon-Torso',
  'Demon-Legs',
  'Demon-Arms',
  'Mouth-1',
  'EyeSocket-1',
  'Fingernails-1',
  'Toenails-1',
]);
const TAU = Math.PI * 2;
const lerp = THREE.MathUtils.lerp;

function meshes(scenes) {
  const result = [];
  for (const scene of scenes) {
    scene.traverse((mesh) => {
      if (mesh.isSkinnedMesh) result.push(mesh);
    });
  }
  return result;
}

// Each vertex reference is either an existing vertex or a shared edge crossing.
// Interpolate every rendered attribute, including bind-space damage coordinates
// and morph targets. A border vertex binds rigidly to its own side's frame.
function makeGeometry(source, refs, indices, mapBone, borderBone) {
  const geometry = new THREE.BufferGeometry();
  const { skinIndex, skinWeight } = source.attributes;
  function resample(attribute) {
    const size = attribute.itemSize;
    const values = new Float32Array(refs.length * size);
    for (let i = 0; i < refs.length; i++) {
      const { a, b, t } = refs[i];
      for (let c = 0; c < size; c++) {
        const v = attribute.getComponent(a, c);
        values[i * size + c] = a === b ? v : lerp(v, attribute.getComponent(b, c), t);
      }
    }
    return new THREE.BufferAttribute(values, size);
  }
  for (const [name, attribute] of Object.entries(source.attributes)) {
    // The standard Three.js skin shader consumes the primary four influences.
    if (name !== 'skinIndex' && name !== 'skinWeight' && !/^(joints|weights)_\d+$/i.test(name)) {
      geometry.setAttribute(name, resample(attribute));
    }
  }
  for (const [name, attrs] of Object.entries(source.morphAttributes)) {
    geometry.morphAttributes[name] = attrs.map(resample);
  }
  geometry.morphTargetsRelative = source.morphTargetsRelative;
  const ids = new Uint16Array(refs.length * 4);
  const weights = new Float32Array(refs.length * 4);
  for (let i = 0; i < refs.length; i++) {
    const { a, b } = refs[i];
    let total = 0;
    if (a === b) {
      for (let j = 0; j < 4; j++) {
        const id = skinIndex.getComponent(a, j);
        const mapped = mapBone(id);
        if (mapped < 0) continue;
        ids[4 * i + j] = mapped;
        weights[4 * i + j] = skinWeight.getComponent(a, j);
        total += weights[4 * i + j];
      }
    }
    if (total > 0) {
      for (let j = 0; j < 4; j++) weights[4 * i + j] /= total;
    } else {
      ids[4 * i] = borderBone;
      weights[4 * i] = 1;
    }
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(ids, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  geometry.setIndex(indices);
  return geometry;
}

function partition(mesh, boneKeys, subtree, segment, parent, edges, empty, station) {
  const source = mesh.geometry;
  const { position, skinWeight, skinIndex } = source.attributes;
  if (!source.index.count) return [empty, empty];
  const boneSide = boneKeys.map((k) => subtree.has(k) ? 1 : 0);
  const field = new Float32Array(position.count);
  const projected = new THREE.Vector3();
  const relative = station && station.inverseBind.clone().multiply(mesh.bindMatrix);
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < position.count; i++) {
    let child = 0, total = 0, shaft = 0;
    for (let j = 0; j < 4; j++) {
      const weight = skinWeight.getComponent(i, j);
      total += weight;
      const id = skinIndex.getComponent(i, j);
      child += weight * boneSide[id];
      if (station && boneKeys[id] === segment) shaft += weight;
    }
    const share = total ? child / total : 0;
    let signed = share - .500003;
    if (station) {
      // Vertices belonging to the struck segment cross the geometric plane.
      // Other skin islands are classified by the branch they already follow.
      const z = projected.fromBufferAttribute(position,i).applyMatrix4(relative).z - station.z;
      signed = shaft > 0 ? z : (share > .5 ? 1 : -1) * Math.max(Math.abs(z),1e-9);
    }
    field[i] = signed;
    min = Math.min(min,signed);
    max = Math.max(max,signed);
  }
  // A primitive can lie completely on one side of the majority-weight
  // contour and still blend bones from both islands (clothing often does).
  if (max <= 0 && (station || max <= -.500003)) return [source, empty];
  if (min > 0 && !station && min >= 1-.500003) return [empty, source];

  const buffers = [0, 1].map(() => ({ refs: [], ids: new Map(), indices: [] }));
  const originals = Array.from({ length: position.count }, (_, a) => ({ a, b: a, t: 0 }));
  const crossings = new Map();
  const crossing = (a, b) => {
    if (a > b) [a, b] = [b, a];
    const key = a * position.count + b;
    if (!crossings.has(key)) crossings.set(key, { a, b, t: field[a] / (field[a] - field[b]) });
    return crossings.get(key);
  };
  const worldBind = ({ a, b, t }) =>
    new THREE.Vector3().fromBufferAttribute(position, a)
      .lerp(new THREE.Vector3().fromBufferAttribute(position, b), t).applyMatrix4(mesh.bindMatrix);
  const vertexId = (out, ref) => {
    if (!out.ids.has(ref)) {
      out.ids.set(ref, out.refs.length);
      out.refs.push(ref);
    }
    return out.ids.get(ref);
  };
  const isShell = mesh.userData.chamberSkin ?? shellMaterials.has(mesh.material.name);
  const tri = [];
  for (let i = 0; i < source.index.count; i += 3) {
    for (let j = 0; j < 3; j++) tri[j] = source.index.getX(i + j);
    const side = field[tri[0]] > 0 ? 1 : 0;
    if ((field[tri[1]] > 0) === !!side && (field[tri[2]] > 0) === !!side) {
      const out = buffers[side];
      for (const a of tri) out.indices.push(vertexId(out, originals[a]));
      continue;
    }
    const polygons = [[], []], seam = [];
    for (let j = 0; j < 3; j++) {
      const a = tri[j], b = tri[(j + 1) % 3];
      const keep = field[a] > 0 ? 1 : 0;
      polygons[keep].push(originals[a]);
      if ((field[b] > 0) === !!keep) continue;
      const edge = crossing(a, b);
      polygons[0].push(edge);
      polygons[1].push(edge);
      if (isShell) seam.push(worldBind(edge));
    }
    if (seam.length === 2) edges.push(seam);
    for (let k = 0; k < 2; k++) {
      const out = buffers[k], poly = polygons[k].map((ref) => vertexId(out, ref));
      for (let j = 1; j < poly.length - 1; j++) out.indices.push(poly[0], poly[j], poly[j + 1]);
    }
  }
  return buffers.map(({ refs, indices }, k) =>
    indices.length
      ? makeGeometry(source, refs, indices, id => {
        if (station && boneKeys[id] === segment) return k ? station.bone : id;
        return boneSide[id] === k ? id : -1;
      }, station ? (k ? station.bone : boneKeys.indexOf(segment)) : boneKeys.indexOf(k ? segment : parent))
      : empty
  );
}

// UV and material boundaries duplicate vertices. First keep the precise edge
// graph; only bridge open endpoints separated by a tiny compression seam.
function sectionLoops(edges) {
  const key = p => [p.x,p.y,p.z].map(n=>Math.round(n*1e6)).join(',');
  const points = new Map(), neighbors = new Map();
  const link = (a,b) => {
    if(!neighbors.has(a)) neighbors.set(a,new Set());
    neighbors.get(a).add(b);
  };
  const bounds = new THREE.Box3();
  for(const [a,b] of edges) {
    const ka=key(a),kb=key(b);
    if(ka===kb)continue;
    points.set(ka,a);points.set(kb,b);bounds.expandByPoint(a);bounds.expandByPoint(b);
    link(ka,kb);link(kb,ka);
  }
  const tolerance=Math.max(1e-6,bounds.getSize(new THREE.Vector3()).length()*.003);
  const ends=[...neighbors.keys()].filter(key=>neighbors.get(key).size===1);
  const used=new Set();
  for(const a of ends) {
    if(used.has(a))continue;
    let next=null,distance=tolerance*tolerance;
    for(const b of ends) {
      if(a===b||used.has(b)||neighbors.get(a).has(b))continue;
      const d=points.get(a).distanceToSquared(points.get(b));
      if(d<distance){distance=d;next=b;}
    }
    if(next!==null){link(a,next);link(next,a);used.add(a);used.add(next);}
  }
  // Remove dangling seam spurs before walking. Starting on a closed contour
  // and following one such spur would otherwise consume half the valid ring.
  const leaves=[...neighbors.keys()].filter(id=>neighbors.get(id).size===1);
  for(let i=0;i<leaves.length;i++) {
    const leaf=leaves[i], links=neighbors.get(leaf);
    for(const next of links) {
      neighbors.get(next).delete(leaf);
      if(neighbors.get(next).size===1)leaves.push(next);
    }
    links.clear();
  }
  const loops=[];
  // A doubled UV seam can leave a short spur on an otherwise closed ring.
  // Extract each cycle when the walk revisits any vertex, not only its start.
  for(const [start,remaining] of neighbors) while(remaining.size) {
    const trail=[start], visited=new Map([[start,0]]);let at=start;
    while(true) {
      const next=neighbors.get(at).values().next().value;
      if(next===undefined)break;
      neighbors.get(at).delete(next);neighbors.get(next).delete(at);
      const seen=visited.get(next);
      if(seen!==undefined) {
        const ring=trail.slice(seen).map(id=>points.get(id));
        if(ring.length>2)loops.push(ring);
        for(const id of trail.splice(seen+1))visited.delete(id);
      } else {visited.set(next,trail.length);trail.push(next);}
      at=next;
    }
  }
  return loops;
}

function facetMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide });
  // Object-space fibers on both cut faces share their coordinates across the seam.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 sectionUv;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nsectionUv = uv;');
    shader.fragmentShader = 'varying vec2 sectionUv;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 p = sectionUv;
      float striae = sin(p.x * 148. + 4. * sin(p.y * 12. + p.x * 8.));
      float grain = sin(p.x * 57. - p.y * 46.) * sin(p.y * 73. + p.x * 29.);
      // Pale seams separate darker bundles in a warped cellular pattern.
      vec2 q = vec2(p.x * 3.6 + .28 * sin(p.y * 5.), p.y * 2.5 + .25 * sin(p.x * 8.));
      vec2 cell = floor(q), f = fract(q);
      float first = 8., second = 8.;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(x, y), id = cell + o;
        vec2 seed = fract(sin(vec2(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3))))*437.5453);
        vec2 d = o + .2 + .6 * seed - f;
        float d2 = dot(d,d);
        second = min(second,max(first,d2));
        first = min(first,d2);
      }
      float tissue = 1. - smoothstep(.19,.40,diffuseColor.g / max(diffuseColor.r,.001));
      float seam = tissue * (1. - smoothstep(.0,.028,second-first));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.37,.13,.10),seam * .65);
      diffuseColor.rgb *= .89 + .13 * smoothstep(-.8, .8, striae) + .10 * grain;
    `,
      );
  };
  return mat;
}

// A section is drawn in its bind-pose plane and then placed on the owning
// physics frame. The outermost vertices keep all three measured coordinates,
// including the depth variation of the donor's irregular weight contour.
function cutFace(loop, direction, ownerInverse, piece, paired, material) {
  const center = loop.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(loop.length);
  const normal = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < loop.length; i++) {
    a.copy(loop[i]).sub(center);
    b.copy(loop[(i + 1) % loop.length]).sub(center);
    normal.add(a.cross(b));
  }
  if (normal.lengthSq() < 1e-16) return null;
  normal.normalize();
  if (normal.dot(direction) < 0) normal.negate();
  const u = new THREE.Vector3().subVectors(loop[0], center);
  u.addScaledVector(normal, -u.dot(normal)).normalize();
  const v = new THREE.Vector3().crossVectors(normal, u);
  const flat = loop.map((p) => {
    a.copy(p).sub(center);
    return new THREE.Vector2(a.dot(u), a.dot(v));
  });
  const radius = Math.sqrt(Math.abs(THREE.ShapeUtils.area(flat)) / Math.PI);
  if (radius < 1e-5) return null;
  const indices = [], positions = [], colors = [], uv = [];
  const clr = new THREE.Color();
  function put(x, y, z, color, light = 1) {
    const p = a.copy(center).addScaledVector(u, x).addScaledVector(v, y).addScaledVector(normal, z);
    p.applyMatrix4(ownerInverse);
    positions.push(p.x, p.y, p.z);
    uv.push(x / radius, y / radius);
    clr.setHex(color).multiplyScalar(light);
    colors.push(clr.r, clr.g, clr.b);
    return colors.length / 3 - 1;
  }
  function join(rim, inner) {
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length;
      indices.push(rim[i], rim[j], inner[j], rim[i], inner[j], inner[i]);
    }
  }
  const sign = piece ? -1 : 1;
  let prev = null;
  for (
    const [scale, relief, color] of [
      [1, 0, 0x612130],
      [.967, .04, 0xbe5553],
      [.92, .015, 0xc69962],
      [.87, -.035, 0x76252d],
      [.72, -.04, 0xa13c42],
      [.53, -.055, 0x7d2935],
      [.31, -.065, 0x8c3239],
    ]
  ) {
    const ring = flat.map((p, i) => {
      const angle = Math.atan2(p.y, p.x);
      const variation = Math.sin(5 * angle + .3) * Math.cos(3 * angle + scale * 4);
      const s = scale + (1 - scale) * .07 * variation;
      const depth = b.copy(loop[i]).sub(center).dot(normal) * s;
      return put(
        p.x * s,
        p.y * s,
        depth + sign * relief * radius * (1 + .22 * variation),
        color,
        1 + (1 - scale) * .48 * variation,
      );
    });
    if (prev) join(prev, ring);
    prev = ring;
  }
  // Folds stay rooted to the measured skin boundary. Each narrows at its
  // free end and curls independently on its own side of the separation.
  const lengths=[0];
  for(let i=0;i<loop.length;i++) lengths.push(lengths[i]+loop[i].distanceTo(loop[(i+1)%loop.length]));
  const perimeter=lengths.at(-1);
  function rimPoint(fraction) {
    const distance=((fraction%1)+1)%1*perimeter;
    const i=lengths.findIndex((value,j)=>j>0 && value>=distance)-1;
    const t=(distance-lengths[i])/(lengths[i+1]-lengths[i]);
    return loop[i].clone().lerp(loop[(i+1)%loop.length],t).sub(center);
  }
  for(let k=0;k<7;k++) {
    const at=(k+.21*Math.sin(k*5.4)+(piece ? .24 : 0))/7;
    const width=.023+.014*(.5+.5*Math.cos(k*2.1));
    const reach=radius*(.13+.20*(.5+.5*Math.sin(k*4.6)));
    let previous;
    for(const [lift,curl,span,color] of [[0,.996,1,0x674047],[.36,1.04,.78,0xa24b50],[.83,1.01,.43,0xb75654],[1,.94,.07,0x781e2e]]) {
      const row=[-1,1].map(side=>{
        const pos=rimPoint(at+lift*.013+side*width*span);
        return put(pos.dot(u)*curl,pos.dot(v)*curl,pos.dot(normal)+sign*lift*reach,color);
      });
      if(previous)indices.push(previous[0],previous[1],row[0],row[0],previous[1],row[1]);
      previous=row;
    }
  }
  const counterclockwise = THREE.ShapeUtils.area(flat) > 0;
  for (const triangle of THREE.ShapeUtils.triangulateShape(flat, [])) {
    if (!counterclockwise) triangle.reverse();
    indices.push(...triangle.map((j) => prev[j]));
  }

  // Original daemon bone art: a broken ivory wall around a darker porous core.
  // The widths and depths below are art ratios of this cut's measured area.
  const firstBoneIndex = indices.length;
  for (const offset of paired ? [-.25, .24] : [0]) {
    let last;
    const n = 16, width = radius * (paired ? .15 : .225);
    for (
      const [s, z, color] of [
        [1, -.12, 0x782e36],
        [1.04, .06, 0xb77d65],
        [.91, .21, 0xe7caa3],
        [.62, .22, 0xecd9b6],
        [.54, .16, 0xa58068],
        [.24, .14, 0x754b43],
      ]
    ) {
      const ring = [];
      for (let i = 0; i < n; i++) {
        const angle = TAU * i / n, splinter = Math.sin(angle * 3 + offset) * Math.cos(angle * 7);
        const r = s * width * (1 + .11 * Math.cos(angle * 3 + offset));
        ring.push(
          put(
            radius * offset + r * Math.cos(angle),
            r * .80 * Math.sin(angle),
            sign * radius * (z + (z > 0 ? .055 * splinter : 0)),
            color,
            1 + .10 * splinter,
          ),
        );
      }
      if (last) join(last, ring);
      last = ring;
    }
    const core = put(radius * offset, 0, sign * radius * .13, 0x602d36);
    for (let i = 0; i < n; i++) indices.push(last[i], last[(i + 1) % n], core);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Align the majority of triangles with the intended outer face. DoubleSide
  // also keeps steep relief on the nonplanar opening visible from either side.
  for (let i = 0; i < indices.length; i += 3) {
    const isCCW = i >= firstBoneIndex || counterclockwise;
    if (isCCW === piece) [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]];
  }
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  return {
    mesh,
    radius,
    rim: loop.map(point => point.clone().applyMatrix4(ownerInverse)),
    local: center.applyMatrix4(ownerInverse),
    normal: normal.multiplyScalar(sign).transformDirection(ownerInverse),
  };
}

export function createSeverSections({ donors, bindFrame, frames, segs, segOfBone, interior }) {
  const cuts = new Map();
  const pieces = [];
  const originalParents = new Map([...segs].map(([key,s])=>[key,s.parent]));
  const parents = new Map(originalParents);
  const shaftCuts = new Map();
  const boneOwners = new WeakMap();
  const skinKey = bone => boneOwners.get(bone) ?? segOfBone(bone);
  // Mutable workshop skeletons share the original animated bones. A newly
  // opened shaft needs one extra influence bound to its new physical frame.
  const skeletons = new Map();
  function extendedSkeleton(mesh, frame, distalKey, sourceBind) {
    let record = skeletons.get(mesh.skeleton);
    if (!record) {
      const original = mesh.skeleton;
      const skeleton = new THREE.Skeleton([...original.bones],[...original.boneInverses]);
      record = {skeleton, indices:new Map()};
      skeletons.set(original,record);
      skeletons.set(skeleton,record);
    }
    const {skeleton,indices} = record;
    if (!indices.has(distalKey)) {
      const bone = new THREE.Bone();
      bone.name = distalKey + ' cut skin';
      frame.add(bone);
      bone.updateWorldMatrix(true,false);
      boneOwners.set(bone,distalKey);
      indices.set(distalKey,skeleton.bones.length);
      skeleton.bones.push(bone);
      skeleton.boneInverses.push(sourceBind.clone().invert());
      skeleton.dispose();
      skeleton.init();
    }
    return record;
  }
  function descendants(segment) {
    const out = new Set();
    for (const key of parents.keys()) for (let k=key;k;k=parents.get(k)) {
      if(k===segment){out.add(key);break;}
    }
    return out;
  }
  function ownerKeys(mesh) {
    const keys = mesh.skeleton.bones.map(skinKey), {skinIndex,skinWeight}=mesh.geometry.attributes;
    const owners=new Set();
    for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++)
      if(skinWeight.getComponent(i,j)>0)owners.add(keys[skinIndex.getComponent(i,j)]);
    return [...owners];
  }
  const generated = new Set();
  const material = facetMaterial();
  const empty = new THREE.BufferGeometry();
  empty.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  empty.setIndex([]);

  // Cache which segments each primitive actually uses. This avoids a visit to
  // every horn and eye vertex each time a hand, knee or ankle is separated.
  const coverage = new Set(meshes(donors.slice(1)));
  const sourceMeshes = meshes(donors);
  // Covered draws omit the skin beneath the underwear. Retain its exact
  // triangles for contour measurement, including subsequent cuts to a piece.
  // Hidden meshes share the same driven skeleton and never enter picking.
  for (const mesh of [...sourceMeshes]) {
    const removed = mesh.geometry.chamberMaskedIndices;
    if (!removed?.length || !mesh.userData.chamberSkin) continue;
    const hidden = mesh.clone(false);
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position','skinIndex','skinWeight']) {
      geometry.setAttribute(name, mesh.geometry.getAttribute(name));
    }
    geometry.setIndex(new THREE.BufferAttribute(removed,1));
    hidden.geometry = geometry;
    hidden.visible = false;
    hidden.name = mesh.name + ' covered contour';
    hidden.userData.chamberContour = true;
    mesh.parent.add(hidden);
    sourceMeshes.push(hidden);
  }
  const surfaces = sourceMeshes.map((mesh) => {
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const boneKeys = mesh.skeleton.bones.map(segOfBone);
    const used = new Set();
    for (let i = 0; i < skinIndex.count; i++) {
      for (let j = 0; j < 4; j++) {
        if (skinWeight.getComponent(i, j) > 0) used.add(boneKeys[skinIndex.getComponent(i, j)]);
      }
    }
    const originalOwners = [...used];
    return { mesh, covered:mesh.userData.chamberCoverage || coverage.has(mesh), original: mesh.geometry, originalSkeleton:mesh.skeleton, boneKeys, originalOwners, owners: originalOwners };
  });

  // A tear can straddle a joint. Partition its skinned lips using the same
  // influence contour as the donor, then draw both independent pieces together.
  const partitions=new Map();
  function clipLips(mesh,split,subtree) {
    const source=mesh.geometry, shaft=shaftCuts.get(split);
    const boneKeys=mesh.skeleton.bones.map(skinKey);
    if(shaft && !boneKeys.includes(shaft.seg)) return;
    const record=shaft && extendedSkeleton(mesh,frames[split],split,shaft.bind);
    const station=record && {inverseBind:shaft.bind.clone().invert(),z:shaft.z,bone:record.indices.get(split)};
    const halves=partition(mesh,boneKeys,subtree,shaft?.seg ?? split,parents.get(split),[],empty,station);
    if (record) mesh.skeleton=record.skeleton;
    const pieces=halves.filter(g=>g!==empty);
    if(pieces.length===1 && pieces[0]===source) return;
    if(!pieces.length)return;
    mesh.geometry=pieces.length===1?pieces[0]:mergeGeometries(pieces);
    source.dispose();
    if(pieces.length>1)for(const g of pieces)g.dispose();
  }
  interior?.onTearFitted(mesh=>{
    for(const [split,subtree] of partitions)clipLips(mesh,split,subtree);
  });

  function split(seg) {
    const s = segs.get(seg);
    const subtree = descendants(seg);
    const parent = parents.get(seg);
    const edges = [];
    // A previously released piece can still span several joined segments.
    // Traverse the current fragments once, including the ones on the floor.
    for (const surface of [...surfaces, ...pieces]) {
      const { mesh, owners } = surface;
      const boneKeys=mesh.skeleton.bones.map(skinKey);
      const loose = owners.filter((key) => subtree.has(key));
      if (!loose.length || loose.length === owners.length) continue;
      const remaining = owners.filter((key) => !subtree.has(key));
      const before = mesh.geometry;
      const [retained, detached] = partition(mesh, boneKeys, subtree, seg, parent, edges, empty);
      mesh.geometry = retained;
      surface.owners = remaining;
      for (const geometry of [retained, detached]) {
        if (geometry !== before && geometry !== empty) generated.add(geometry);
      }
      if (before !== retained && before !== detached && generated.delete(before)) before.dispose();
      if (detached.index.count === 0) continue;

      // Both halves share the donor skeleton. Every surviving influence is on
      // its side of the cut; Rapier moves the two bone subtrees independently.
      // A sibling shares the source mesh's parent transform and coverage state.
      const piece = mesh.clone(false);
      piece.geometry = detached;
      piece.customDepthMaterial = mesh.customDepthMaterial;
      piece.customDistanceMaterial = mesh.customDistanceMaterial;
      piece.name = mesh.name + ' cut ' + seg;
      mesh.parent.add(piece);
      pieces.push({mesh:piece, owners:loose, covered:surface.covered});
    }
    const direction = new THREE.Vector3().subVectors(s.b,s.a).normalize();
    const loops=sectionLoops(edges);
    mountCaps(seg,parent,seg,loops,direction,bindFrame[parent] ?? shaftCuts.get(parent)?.bind,bindFrame[seg]);
    partitions.set(seg,subtree);
    interior?.forEachTear(mesh=>clipLips(mesh,seg,subtree));
  }
  function mountCaps(id, proximal, distal, loops, direction, proximalBind, distalBind) {
    const ends=[];
    for(const [index,key] of [proximal,distal].entries()) {
      const frame=frames[key], cap=new THREE.Group();
      const inverse=(index ? distalBind : proximalBind).clone().invert();
      cap.name='Section '+id+(index?' distal':' proximal');
      let main;
      for(const loop of loops) {
        const face=cutFace(loop,direction,inverse,index===1,/^(fore|shin)/.test(shaftCuts.has(id)?proximal:distal),material);
        if(!face)continue;
        cap.add(face.mesh);
        if(!main || face.radius>main.radius) main=face;
      }
      if(!main)continue;
      frame.add(cap);
      cap.visible=false;
      ends.push({frame,cap,surface:main.mesh,local:main.local,normal:main.normal,radius:main.radius,rim:main.rim});
    }
    cuts.set(id,ends);
    return ends;
  }
  function splitAt(seg,z,distalKey) {
    const bind=bindFrame[seg] ?? shaftCuts.get(seg)?.bind;
    if(!bind || !frames[distalKey] || cuts.has(distalKey) || !Number.isFinite(z))return [];
    const inverseBind=bind.clone().invert();
    const subtree=descendants(seg);
    subtree.delete(seg);
    const edges=[], proposed=[];
    for(const surface of [...surfaces,...pieces]) {
      if(!surface.owners.includes(seg))continue;
      const mesh=surface.mesh, keys=mesh.skeleton.bones.map(skinKey);
      const prior=skeletons.get(mesh.skeleton);
      const bone=prior?.skeleton.bones.length ?? keys.length;
      const station={z,inverseBind,bone};
      const halves=partition(mesh,keys,subtree,seg,seg,edges,empty,station);
      if(halves[1]!==empty)proposed.push({surface,halves});
    }
    const loops=sectionLoops(edges);
    if(!loops.length) {
      for(const {surface,halves} of proposed)for(const g of halves)
        if(g!==empty && g!==surface.mesh.geometry)g.dispose();
      return [];
    }
    for(const {surface,halves:[retained,distal]} of proposed) {
      const mesh=surface.mesh, before=mesh.geometry;
      const record=extendedSkeleton(mesh,frames[distalKey],distalKey,bind);
      mesh.skeleton=record.skeleton;
      mesh.geometry=retained;
      const fragment=mesh.clone(false);
      fragment.geometry=distal;
      fragment.customDepthMaterial=mesh.customDepthMaterial;
      fragment.customDistanceMaterial=mesh.customDistanceMaterial;
      fragment.name=mesh.name+' cut '+distalKey;
      mesh.parent.add(fragment);
      surface.owners=retained===empty?[]:ownerKeys(mesh);
      pieces.push({mesh:fragment,owners:ownerKeys(fragment),covered:surface.covered});
      if(retained!==empty && retained!==before)generated.add(retained);
      generated.add(distal);
      if(before!==retained && before!==distal && generated.delete(before))before.dispose();
    }
    // Both frames have the same origin and orientation at the instant of the
    // cut. A previous distal-facing section belongs with this newly loose side.
    for(const ends of cuts.values())for(const end of ends) {
      if(end.frame!==frames[seg] || end.local.z<=z)continue;
      end.frame=frames[distalKey];
      end.frame.add(end.cap);
    }
    for(const [key,parent] of parents) if(parent===seg)parents.set(key,distalKey);
    parents.set(distalKey,seg);
    shaftCuts.set(distalKey,{seg,z,bind});
    partitions.set(distalKey,subtree);
    interior?.forEachTear(mesh=>clipLips(mesh,distalKey,subtree));
    interior?.shaftArt.split(seg,z,distalKey);
    return mountCaps(distalKey,seg,distalKey,loops,new THREE.Vector3(0,0,1).transformDirection(bind),bind,bind);
  }
  function show(seg) {
    const ends = cuts.get(seg) ?? [];
    for (const end of ends) end.cap.visible = true;
    return ends;
  }
  function hide() {
    for (const ends of cuts.values()) for (const { cap } of ends) cap.visible = false;
  }
  function reset() {
    interior?.shaftArt.reset();
    for (const surface of surfaces) {
      surface.mesh.geometry = surface.original;
      surface.mesh.skeleton = surface.originalSkeleton;
      surface.owners = surface.originalOwners;
    }
    for (const piece of pieces) piece.mesh.removeFromParent();
    pieces.length = 0;
    for (const geometry of generated) geometry.dispose();
    for (const ends of cuts.values()) {
      for (const { cap } of ends) {
        cap.removeFromParent();
        for (const mesh of cap.children) mesh.geometry.dispose();
      }
    }
    for(const {skeleton,indices} of new Set(skeletons.values())) {
      for(const id of indices.values())skeleton.bones[id].removeFromParent();
      skeleton.dispose();
    }
    skeletons.clear();
    parents.clear();
    for(const [key,parent] of originalParents)parents.set(key,parent);
    shaftCuts.clear();
    generated.clear();
    cuts.clear();
    partitions.clear();
  }
  const skinPick=createCutPicker(()=>{
    const records=[...surfaces,...pieces];
    interior?.forEachTear((mesh,tear)=>records.push({mesh,tear,covered:false}));
    return records;
  },skinKey,interior?.inAperture);
  function pick(caster) {
    let result=skinPick(caster), closest=result?.distance ?? caster.far;
    for(const [seg,ends] of cuts)for(const end of ends) {
      if(!end.cap.visible)continue;
      const hit=caster.intersectObjects(end.cap.children,false)[0];
      if(!hit || hit.distance>=closest)continue;
      const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if(normal.dot(caster.ray.direction)>0)normal.negate();
      const owner=end.frame===frames[seg]?seg:parents.get(seg);
      result={seg:owner,point:hit.point,normal,distance:hit.distance,covered:false};
      closest=hit.distance;
    }
    return interior?.pickInterior(caster,closest) ?? result;
  }
  return { pick, split, splitAt, parentOf:seg=>parents.get(seg), show, hide, reset };
}
