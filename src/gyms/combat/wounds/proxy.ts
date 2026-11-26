// Per-link hit proxies: small index-only views of a costume template's bind-space shell,
// so a hit casts against one link and its neighbours instead of all 43k triangles.
import * as THREE from "three/webgpu";

export interface LinkSpec {
  bone: number;   // skeleton index of the link's own bone (segment start a)
  end: number;    // skeleton index of the bone at its far end (b), or -1: the topmost owned vertex (head)
  parent: number; // parent link, -1 at the root
  spread: number; // bitmask of the links a wound on this link may open: the links its proxy holds
}

export interface LinkProxies {
  /** Triangles of the links each link's wounds may open (spread); position is the template's dqBind, normal its normal. */
  geometry: THREE.BufferGeometry[];
  /** Workshop surface radius per link (bind units). */
  r: number[];
  a: THREE.Vector3[];
  b: THREE.Vector3[];
  /** Dominant skeleton bone and owning link per vertex, and each link's vertices. */
  dominant: Uint16Array;
  owner: Int8Array;
  members: Uint32Array[];
  /** The owning link per vertex as a skin attribute (dqLink): an aperture only opens the links its site allows. */
  link: THREE.BufferAttribute;
}

const built = new WeakMap<THREE.BufferGeometry, LinkProxies>();
const RADIUS_PERCENTILE = 0.6; // of owned-vertex distance to the link axis (workshop/daemon.js)

/** Built once per costume template; every opponent wearing it shares the result. */
export function linkProxies(template: THREE.SkinnedMesh, links: LinkSpec[], linkOfBone: (bone: number) => number): LinkProxies {
  const known = built.get(template.geometry);
  if (known) return known;
  const geo = template.geometry, bind = geo.getAttribute("dqBind"), { skinIndex, skinWeight } = geo.attributes;
  if (!bind) throw Error(`${template.name} has no dqBind attribute`);
  const count = bind.count, dominant = new Uint16Array(count), owner = new Int8Array(count);
  const byBone = new Map<number, number>();
  for (let v = 0; v < count; v++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (skinWeight.getComponent(v, k) > skinWeight.getComponent(v, best)) best = k;
    const bone = dominant[v] = skinIndex.getComponent(v, best);
    let link = byBone.get(bone);
    if (link === undefined) byBone.set(bone, link = linkOfBone(bone));
    owner[v] = link;
  }
  // Bind-space link axes: a bone's bind origin is inverse(boneInverse) applied to the origin.
  const origin = (bone: number) => new THREE.Vector3().setFromMatrixPosition(template.skeleton.boneInverses[bone].clone().invert());
  const a = links.map(link => origin(link.bone));
  const b = links.map((link, i) => {
    if (link.end >= 0) return origin(link.end);
    let top = -Infinity;
    for (let v = 0; v < count; v++) if (owner[v] === i) top = Math.max(top, bind.getY(v));
    return new THREE.Vector3(a[i].x, top, a[i].z);
  });
  const line = new THREE.Line3(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const distances: number[][] = links.map(() => []), beyond: number[][] = links.map(() => []);
  const extremity = links.map((link, i) => link.end >= 0 && !links.some(other => other.parent === i));
  for (let v = 0; v < count; v++) {
    line.set(a[owner[v]], b[owner[v]]);
    p.fromBufferAttribute(bind, v);
    const t = line.closestPointToPointParameter(p, false), d = line.closestPointToPoint(p, true, q).distanceTo(p);
    // The court's forearm owns the hand and its shin the foot, past the axis end; the workshop gives
    // those their own segments. Measure an extremity's radius without the vertices beyond its far end.
    (t <= 1 || !extremity[owner[v]] ? distances : beyond)[owner[v]].push(d);
  }
  const r = distances.map((d, i) => {
    if (d.length < 64) d.push(...beyond[i]);
    d.sort((x, y) => x - y);
    const surface = d[Math.floor(d.length * RADIUS_PERCENTILE)] ?? 0.05, length = a[i].distanceTo(b[i]);
    // A short hips-to-chest span can still own a wide pelvic shell.
    return links[i].parent < 0 ? surface : Math.min(surface, length * 0.6);
  });
  // Each triangle joins the links its corners belong to; each proxy then gathers the links its wounds may open.
  const index = geo.index!, own: number[][] = links.map(() => []);
  for (let t = 0; t < index.count; t += 3) {
    const l0 = owner[index.getX(t)], l1 = owner[index.getX(t + 1)], l2 = owner[index.getX(t + 2)];
    own[l0].push(t);
    if (l1 !== l0) own[l1].push(t);
    if (l2 !== l0 && l2 !== l1) own[l2].push(t);
  }
  const view = (triangles: number[]) => {
    const g = new THREE.BufferGeometry(), seen = new Set<number>(), out: number[] = [];
    for (const t of triangles) if (!seen.has(t)) { seen.add(t); out.push(index.getX(t), index.getX(t + 1), index.getX(t + 2)); }
    g.setAttribute("position", bind); g.setAttribute("normal", geo.getAttribute("normal"));
    g.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  };
  const geometry = links.map(link => view(own.flatMap((triangles, j) => link.spread >> j & 1 ? triangles : [])));
  const members = links.map((_, i) => Uint32Array.from(owner.reduce<number[]>((list, link, v) => (link === i && list.push(v), list), [])));
  // Float32 like every attribute of a sever piece (sever-section resamples to Float32), so pieces share pipelines.
  const link = new THREE.Float32BufferAttribute(Float32Array.from(owner), 1);
  const result = { geometry, r, a, b, dominant, owner, members, link };
  built.set(template.geometry, result);
  return result;
}
