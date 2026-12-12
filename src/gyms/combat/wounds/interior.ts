// Exposed anatomy: the Bloody Mess workshop interior (ribs, organs, muscle, vessels, cavity lining), baked per cast in
// bind space by scripts/bake-combat-interior.mjs. Each segment is one SkinnedMesh on the costume skeleton, weighted from
// the skin around it, and the wound field's interior material draws it only inside deep apertures.
import * as THREE from "three/webgpu";
import { assetUrl } from "../assets";
import daviBake from "../assets/models/davi-interior.json";
import liaBake from "../assets/models/lia-interior.json";

interface Bucket { vStart: number; vCount: number; iStart: number; iCount: number; indexType: string }
interface Bake {
  vertices: number; bbox: { min: number[]; max: number[] };
  attributes: Record<"position" | "normal" | "color" | "tissue", { byteOffset: number }>;
  segs: Record<string, { center: number[]; radius: number; buckets: Record<string, Bucket> }>;
}

/** One segment of a cast's interior: geometry shared by every opponent wearing the cast. */
export interface InteriorSegment {
  key: string;
  link: number;               // court link (dqLink) the segment belongs to, set at the first mount
  center: THREE.Vector3;      // bind-space bounds of the segment
  radius: number;
  geometry: THREE.BufferGeometry;
}

const bakes: Record<string, Bake> = { davi: daviBake, lia: liaBake };
const distance2 = (p: Float32Array, a: number, b: number) =>
  (p[3 * a] - p[3 * b]) ** 2 + (p[3 * a + 1] - p[3 * b + 1]) ** 2 + (p[3 * a + 2] - p[3 * b + 2]) ** 2;
const loaded = new Map<string, { segments: InteriorSegment[] }>();

/** Decode a cast's bake into one geometry per segment (buckets merged: the lining's winding is flipped so one
 * front-side draw covers all of it). Called once per cast from loadCostume. */
export async function loadInterior(id: string) {
  if (loaded.has(id)) return;
  const bake = bakes[id];
  if (!bake) throw Error(`No interior bake for ${id}`);
  const response = await fetch(assetUrl(`models/${id}-interior.bin`));
  if (!response.ok) throw Error(`Missing interior for ${id}`);
  const bin = await response.arrayBuffer(), { min, max } = bake.bbox, a = bake.attributes;
  const position = new Int16Array(bin, a.position.byteOffset, bake.vertices * 3), normal = new Int8Array(bin, a.normal.byteOffset, bake.vertices * 3);
  const color = new Uint8Array(bin, a.color.byteOffset, bake.vertices * 3), tissue = new Uint8Array(bin, a.tissue.byteOffset, bake.vertices * 2);
  const segments: InteriorSegment[] = [];
  for (const [key, seg] of Object.entries(bake.segs)) {
    const buckets = Object.entries(seg.buckets), start = Math.min(...buckets.map(([, b]) => b.vStart));
    const count = buckets.reduce((n, [, b]) => n + b.vCount, 0);
    const p = new Float32Array(count * 3), n = new Float32Array(count * 3), c = new Float32Array(count * 3), t = new Float32Array(count * 2);
    const lining = new Uint8Array(count);
    for (const [name, b] of buckets) if (name === "lining") lining.fill(1, b.vStart - start, b.vStart - start + b.vCount);
    for (let v = 0; v < count; v++) for (let k = 0; k < 3; k++) {
      const i = (start + v) * 3 + k;
      p[v * 3 + k] = min[k] + (position[i] + 32768) / 65535 * (max[k] - min[k]);
      n[v * 3 + k] = normal[i] / 127 * (lining[v] ? -1 : 1);
      c[v * 3 + k] = color[i] / 255;
      if (k < 2) t[v * 2 + k] = tissue[(start + v) * 2 + k] / 255;
    }
    const index = new (count > 65535 ? Uint32Array : Uint16Array)(buckets.reduce((n, [, b]) => n + b.iCount, 0));
    let at = 0;
    for (const [name, b] of buckets) {
      const source = b.indexType === "Uint32" ? new Uint32Array(bin, b.iStart, b.iCount) : new Uint16Array(bin, b.iStart, b.iCount);
      const offset = b.vStart - start;
      for (let i = 0; i < b.iCount; i += 3) {
        // The workshop draws the lining BackSide: flip its triangles (and normals, above) to draw it front-side.
        index[at++] = source[i] + offset;
        index[at++] = source[i + (name === "lining" ? 2 : 1)] + offset;
        index[at++] = source[i + (name === "lining" ? 1 : 2)] + offset;
      }
    }
    const geometry = new THREE.BufferGeometry();
    const bind = new THREE.BufferAttribute(p, 3);
    geometry.setAttribute("position", bind);
    geometry.setAttribute("dqBind", bind); // positions are bind space already
    geometry.setAttribute("normal", new THREE.BufferAttribute(n, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(c, 3));
    geometry.setAttribute("tissue", new THREE.BufferAttribute(t, 2));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    // Each vertex's longest incident triangle edge: the interior's cull margin (field.ts nearSites). The decimated
    // bake has 0.29-unit vessel and muscle triangles, far over a fixed margin.
    const span = new Float32Array(count);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      const edge = Math.sqrt(Math.max(distance2(p, a, b), distance2(p, b, c), distance2(p, c, a)));
      span[a] = Math.max(span[a], edge); span[b] = Math.max(span[b], edge); span[c] = Math.max(span[c], edge);
    }
    geometry.setAttribute("dqSpan", new THREE.BufferAttribute(span, 1));
    geometry.computeBoundingSphere();
    segments.push({ key, link: -1, center: new THREE.Vector3().fromArray(seg.center), radius: seg.radius, geometry });
  }
  loaded.set(id, { segments });
}

/** Register the workshop segments in this street skin's bind space. The baked art and its UVs are shared. */
const fittedUsers=new Map<string,number>();
export function fitStreetInterior(id:string, transforms:ReadonlyMap<string,THREE.Matrix4>) {
  fittedUsers.set(id,(fittedUsers.get(id)??0)+1);
  if(loaded.has(id))return;
  const segments=loaded.get("davi")!.segments.map(source=>{
    const matrix=transforms.get(source.key)!;
    const geometry=source.geometry.clone();
    // A workshop shell may already have been skinned. A street actor has a different skeleton.
    geometry.deleteAttribute("skinIndex").deleteAttribute("skinWeight");
    geometry.applyMatrix4(matrix);
    geometry.setAttribute("dqBind",geometry.getAttribute("position"));
    geometry.computeBoundingSphere();
    const radius=geometry.boundingSphere!.radius,center=geometry.boundingSphere!.center.clone();
    const span=geometry.getAttribute("dqSpan");
    for(let i=0;i<span.count;i++)span.setX(i,span.getX(i)*matrix.getMaxScaleOnAxis());
    return {...source,geometry,radius,center};
  });
  loaded.set(id,{segments});
}

export function releaseStreetInterior(id:string) {
  const left=(fittedUsers.get(id)??1)-1;
  if(left){fittedUsers.set(id,left);return;}
  fittedUsers.delete(id);
  loaded.get(id)?.segments.forEach(s=>s.geometry.dispose());
  loaded.delete(id);
}

const CELL = 0.04; // nearest-skin search grid (bind units)
const LIMB_BLEND = 8; // skin vertices a limb's interior vertex blends

/** Nearest-k search over a set of skin vertices (bind space): a counting-sort grid, positions copied in cell order. */
function skinGrid(bind: Float32Array, list: ArrayLike<number>) {
  const lo = [Infinity, Infinity, Infinity], dims = [0, 0, 0];
  for (let i = 0; i < list.length; i++) for (let k = 0; k < 3; k++) lo[k] = Math.min(lo[k], bind[3 * list[i] + k]);
  for (let i = 0; i < list.length; i++) for (let k = 0; k < 3; k++) dims[k] = Math.max(dims[k], Math.floor((bind[3 * list[i] + k] - lo[k]) / CELL) + 1);
  const [nx, ny, nz] = dims, cells = nx * ny * nz, start = new Int32Array(cells + 1);
  const cellOf = (x: number, k: number) => Math.max(0, Math.min(dims[k] - 1, Math.floor((x - lo[k]) / CELL)));
  const home = (v: number) => (cellOf(bind[3 * v + 2], 2) * ny + cellOf(bind[3 * v + 1], 1)) * nx + cellOf(bind[3 * v], 0);
  for (let i = 0; i < list.length; i++) start[home(list[i]) + 1]++;
  for (let c = 0; c < cells; c++) start[c + 1] += start[c];
  const fill = start.slice(0, cells), items = new Uint32Array(list.length), packed = new Float32Array(list.length * 3);
  for (let i = 0; i < list.length; i++) { const v = list[i], s = fill[home(v)]++; items[s] = v; packed.set(bind.subarray(3 * v, 3 * v + 3), 3 * s); }
  const reach = Math.max(nx, ny, nz), distance = new Float64Array(LIMB_BLEND), vertex = new Uint32Array(LIMB_BLEND);
  let x = 0, y = 0, z = 0, k = 1, found = 0;
  const visit = (gx: number, gy: number, gz: number) => {
    if (gx < 0 || gy < 0 || gz < 0 || gx >= nx || gy >= ny || gz >= nz) return;
    const c = (gz * ny + gy) * nx + gx;
    for (let s = start[c], end = start[c + 1]; s < end; s++) {
      const dx = packed[3 * s] - x, dy = packed[3 * s + 1] - y, dz = packed[3 * s + 2] - z, d = dx * dx + dy * dy + dz * dz;
      if (found === k && d >= distance[k - 1]) continue;
      let j = Math.min(found, k - 1); // insertion into the sorted k best
      for (; j > 0 && distance[j - 1] > d; j--) { distance[j] = distance[j - 1]; vertex[j] = vertex[j - 1]; }
      distance[j] = d; vertex[j] = items[s]; found = Math.min(k, found + 1);
    }
  };
  /** Finds the `count` nearest skin vertices to (px, py, pz) and returns how many it found: their squared distances
   * and vertex ids are in `distance` and `vertex`, nearest first. */
  const search = (px: number, py: number, pz: number, count: number) => {
    x = px; y = py; z = pz; k = count; found = 0;
    const cx = cellOf(x, 0), cy = cellOf(y, 1), cz = cellOf(z, 2);
    // Grow cube shells until the k-th best is closer than anything outside the searched cube.
    for (let r = 0; r <= reach; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dy = -r; dy <= r; dy++) {
        if (dz === r || dz === -r || dy === r || dy === -r) for (let dx = -r; dx <= r; dx++) visit(cx + dx, cy + dy, cz + dz);
        else { visit(cx - r, cy + dy, cz + dz); if (r) visit(cx + r, cy + dy, cz + dz); }
      }
      if (found === k && distance[k - 1] <= (r * CELL) ** 2) break; // every unsearched cell is at least r cells away
    }
    return found;
  };
  return { search, distance, vertex };
}

/** Skin weights for a cast's interior, once (plan risk R2: a rigid mount per bone drifted 2-6 cm from the skin).
 * Trunk and head vertices copy the weights of the nearest skin vertex of their own link: a blend there smeared the
 * fast-changing weights of the groin and armpit over the ribs and gut. Limb vertices blend the 8 nearest skin
 * vertices of the links in their `follow` mask (inverse distance, the 4 strongest bones kept): copying the limb's own
 * nearest skin left them up to 3 cm off the skin around them at a bent knee. The bones are kept as the skin has them:
 * the costume's thigh skin carries the other thigh's bones and its hip skin the arms', and dropping those left the
 * anatomy up to 12 cm off its own skin in a ragdoll. Weights may cross a joint: a sever rewrites them (cutInterior). */
function skinWeights(id: string, shell: THREE.SkinnedMesh, members: Uint32Array[], links: readonly string[], follow: readonly number[]) {
  const record = loaded.get(id);
  if (!record) throw Error(`Interior for ${id} was not loaded`);
  // The court has no foot links: a bake that carries feet drops them here.
  record.segments = record.segments.filter(segment => (segment.link = links.indexOf(segment.key)) >= 0);
  // Every attribute of a costume shell is a plain Float32 (skinIndex Uint16) array after loadCostume's unpack().
  const bind = shell.geometry.getAttribute("dqBind").array as Float32Array;
  const skinIndex = shell.geometry.getAttribute("skinIndex").array, skinWeight = shell.geometry.getAttribute("skinWeight").array;
  const limbs = links.map((_, link) => link > 2);
  const blend = new Float64Array(shell.skeleton.bones.length), touched: number[] = [];
  const prepare = (segment: InteriorSegment) => {
    if (segment.geometry.hasAttribute("skinWeight")) return;
    const position = segment.geometry.getAttribute("position").array as Float32Array, count = position.length / 3;
    segment.geometry.setAttribute("dqLink", new THREE.BufferAttribute(new Float32Array(count).fill(segment.link), 1));
    const limb = limbs[segment.link], mask = follow[segment.link];
    const joined = members.filter((_, link) => link === segment.link || (limb && (mask >> link & 1) === 1));
    const { search, distance, vertex } = skinGrid(bind, Uint32Array.from(joined.flatMap(list => [...list])));
    const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const found = search(position[3 * i], position[3 * i + 1], position[3 * i + 2], limb ? LIMB_BLEND : 1);
      for (let n = 0; n < found; n++) {
        const share = 1 / (Math.sqrt(distance[n]) + 0.01), v = vertex[n];
        for (let k = 0; k < 4; k++) {
          const bone = skinIndex[4 * v + k], w = skinWeight[4 * v + k];
          if (!w) continue;
          if (!blend[bone]) touched.push(bone);
          blend[bone] += share * w;
        }
      }
      // The 4 strongest bones, renormalized.
      let total = 0;
      for (let k = 0; k < 4 && touched.length; k++) {
        let best = 0;
        for (let t = 1; t < touched.length; t++) if (blend[touched[t]] > blend[touched[best]]) best = t;
        const bone = touched[best];
        index[4 * i + k] = bone; weight[4 * i + k] = blend[bone]; total += blend[bone];
        blend[bone] = 0; touched[best] = touched[touched.length - 1]; touched.pop();
      }
      for (const bone of touched) blend[bone] = 0;
      touched.length = 0;
      for (let k = 0; k < 4; k++) weight[4 * i + k] /= total;
    }
    segment.geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(index, 4));
    segment.geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weight, 4));
  };
  return { segments: record.segments, prepare };
}

/** One opponent's interior: a SkinnedMesh per segment on its costume skeleton, hidden until a deep wound opens it.
 * Bound with an identity bind matrix in attached mode, so world = sum(w * bone.matrixWorld * boneInverse) * dqBind,
 * the same space the shell's sites use. The caller parents the group outside the costume root, where the sever
 * partitioner (which collects the root's SkinnedMeshes) never sees it. */
export function mountInterior(id: string, shell: THREE.SkinnedMesh, members: Uint32Array[], links: readonly string[], follow: readonly number[], material: THREE.Material) {
  const group = new THREE.Group();
  group.name = "Wound interior";
  const identity = new THREE.Matrix4();
  const skin = skinWeights(id, shell, members, links, follow);
  const parts = skin.segments.map(segment => {
    // The opponent owns its skin weights (cutInterior rewrites them after a sever); every other buffer is shared.
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(segment.geometry.attributes))
      if (!name.startsWith("skin")) geometry.setAttribute(name, attribute);
    // Street collisions usually expose only one or two parts. Fit each just before its first
    // visible frame, using the original bind arrays captured before any cuts. Keep gym warm-up eager.
    const prepare = () => {
      if (geometry.hasAttribute("skinWeight")) return;
      skin.prepare(segment);
      geometry.setAttribute("dqLink", segment.geometry.getAttribute("dqLink"));
      for (const name of ["skinIndex", "skinWeight"]) geometry.setAttribute(name, segment.geometry.getAttribute(name).clone());
    };
    if (!fittedUsers.has(id)) prepare();
    geometry.setIndex(segment.geometry.index);
    geometry.boundingSphere = segment.geometry.boundingSphere;
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = `${segment.key} interior`;
    mesh.bind(shell.skeleton, identity);
    mesh.frustumCulled = false; // a SkinnedMesh's bounds are its bind pose; hidden whenever no deep wound reaches it
    // No shadows either way: the material darkens the cavity with depth itself, the anatomy reads lit like the
    // workshop's, and sampling the shadow map cost 0.25 ms GPU with 3 bodies' interiors on show.
    mesh.castShadow = mesh.receiveShadow = false;
    // After the skin: its depth then rejects the interior's fragments (all behind it but those in a hole) before
    // they are shaded. Measured -0.55 ms GPU with 3 bodies at 32 deep sites each.
    mesh.renderOrder = 1;
    mesh.visible = false;
    group.add(mesh);
    return { ...segment, source: segment.geometry, geometry, mesh, cut: false, prepare };
  });
  return { group, parts };
}

export type InteriorPart = ReturnType<typeof mountInterior>["parts"][number];

/** After a sever: each segment keeps only the bones on its own side of the cut, as the sever partitioner does for the
 * skin, so no interior triangle stretches from the stump to the flying piece. `loose` is the mask of links that left
 * with the piece, `boneLink` the link of every skeleton bone; a vertex left with no weight follows its link's bone. */
export function cutInterior(parts: InteriorPart[], loose: number, boneLink: ArrayLike<number>, linkBone: readonly number[]) {
  for (const part of parts) {
    part.prepare();
    const side = loose >> part.link & 1;
    const index = part.geometry.getAttribute("skinIndex") as THREE.BufferAttribute, weight = part.geometry.getAttribute("skinWeight") as THREE.BufferAttribute;
    const ids = index.array, w = weight.array;
    let changed = false;
    for (let v = 0; v < ids.length; v += 4) {
      let kept = 0, total = 0;
      for (let k = v; k < v + 4; k++) { total += w[k]; if ((loose >> boneLink[ids[k]] & 1) === side) kept += w[k]; }
      if (kept === total) continue;
      changed = true;
      for (let k = v; k < v + 4; k++) w[k] = kept > 0 && (loose >> boneLink[ids[k]] & 1) === side ? w[k] / kept : 0;
      if (kept === 0) { ids[v] = linkBone[part.link]; w[v] = 1; }
    }
    if (!changed) continue;
    index.needsUpdate = weight.needsUpdate = part.cut = true;
  }
}

/** Every segment back on the weights it was mounted with. */
export function restoreInterior(parts: InteriorPart[]) {
  for (const part of parts) {
    if (!part.cut) continue;
    for (const name of ["skinIndex", "skinWeight"]) {
      const attribute = part.geometry.getAttribute(name) as THREE.BufferAttribute;
      attribute.array.set(part.source.getAttribute(name).array);
      attribute.needsUpdate = true;
    }
    part.cut = false;
  }
}
