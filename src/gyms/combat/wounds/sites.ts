// Court wound sites: a port of daemon-interior.js damage() (merge, grade, sizes) with the court's
// sizing policy, writing rows of the wound field. Everything is in bind space.
import * as THREE from "three/webgpu";
import { TEAR_LIMIT, type TearSite, type WoundField } from "./field";

/** Every tunable of the court's wounds. Sizes are half-extents in multiples of the link radius r. */
export const COURT_WOUND = {
  // A sidearm-class round (20+) opens a deep hole at once; pellets tear slits; blades and heavy rounds open fully.
  advance: (amount: number, blade: boolean) => blade || amount >= 50 ? 3 : amount >= 20 ? 2 : 1,
  deepFrom: 2,
  sizes: {
    1: [0.57, 0.055], directed1: [0.88, 0.055], 2: [0.45, 0.36], 3: [1.50, 1.25], torso3: [1.70, 1.25], drawn: [1.28, 0.50],
  } as Record<string, [number, number]>,
  /** Merge a hit into a site closer than mergeDist * r whose normal agrees by more than mergeDot. */
  mergeDist: 0.9, mergeDot: 0.35,
  /** Slab depth = reach * r, growing with the distance from the link's middle up to maxReach * r. The workshop's
   * unbounded 1.5 * |p - mid| cut through a waist or a neck from the side; 0.47 * maxReach stays inside the front wall. */
  reach: 1.83, maxReach: 2.2,
  /** Skin stain size = r * (stain[0] + stain[1] * grade). */
  stain: [0.55, 0.25],
};

/** mask: the links (bits of dqLink) a site on this link may open. */
export interface LinkInfo { r: number; a: THREE.Vector3; b: THREE.Vector3; mask: number; }

export interface Site extends TearSite {
  id: number; link: number; bone: number; grade: 1 | 2 | 3; hits: number; directed: boolean;
}

const TORSO = 1;
const OPENING = new THREE.Vector2(0.56, 0.30); // a fresh tear animates open from this fraction of its size

export function createSiteBook(field: WoundField, links: LinkInfo[]) {
  const sites: Site[] = [];
  let nextId = 1;
  const along = new THREE.Vector3(), mid = new THREE.Vector3(), delta = new THREE.Vector3(), side = new THREE.Vector3();

  function animatedExtent(site: Site, out = new THREE.Vector2()) {
    const alpha = THREE.MathUtils.smoothstep(field.time.value - site.started, 0, 0.18);
    return out.copy(site.previous).lerp(site.extent, alpha);
  }

  /** p, n (outward) and dirBind (the hit's travel) are bind space. */
  function add(link: number, bone: number, p: THREE.Vector3, n: THREE.Vector3, dirBind: THREE.Vector3, amount: number, blade: boolean) {
    const { r, a, b, mask } = links[link];
    along.copy(dirBind).addScaledVector(n, -dirBind.dot(n));
    const directed = along.lengthSq() > 0.04;
    if (directed) along.normalize();
    const close = (s: Site) => s.link === link && s.n.dot(n) > COURT_WOUND.mergeDot && s.p.distanceTo(p) < r * COURT_WOUND.mergeDist
      && (!directed || !s.directed || Math.abs(s.t.dot(along)) > 0.6);
    let site = sites.find(close);
    // A full table merges into the nearest site of the link (or of the body): an evicted hole would visibly close.
    if (!site && sites.length >= TEAR_LIMIT) {
      const pool = sites.some(s => s.link === link) ? sites.filter(s => s.link === link) : sites;
      site = pool.reduce((best, s) => s.p.distanceToSquared(p) < best.p.distanceToSquared(p) ? s : best);
    }
    const fresh = !site;
    if (!site) {
      const t = directed ? along.clone() : delta.subVectors(b, a).clone();
      if (Math.abs(t.clone().normalize().dot(n)) > 0.92) t.set(1, 0, 0);
      t.addScaledVector(n, -t.dot(n)).normalize();
      mid.addVectors(a, b).multiplyScalar(0.5);
      site = {
        id: nextId++, link, bone, p: p.clone(), n: n.clone(), t, directed, grade: 1, hits: 0, deep: false,
        extent: new THREE.Vector2(), previous: new THREE.Vector2(), started: field.time.value, links: mask,
        reach: THREE.MathUtils.clamp(p.distanceTo(mid) * 1.5, r * COURT_WOUND.reach, r * COURT_WOUND.maxReach),
      };
    }
    site.hits++;
    const oldSize = animatedExtent(site), advance = COURT_WOUND.advance(amount, blade);
    const grade = (fresh ? Math.min(3, advance) : Math.min(3, site.grade + advance)) as 1 | 2 | 3;
    const changed = fresh || grade !== site.grade;
    if (changed) {
      const key = grade === 3 ? (blade ? "drawn" : link === TORSO ? "torso3" : "3") : grade === 1 && directed ? "directed1" : String(grade);
      const [x, y] = COURT_WOUND.sizes[key];
      const size = new THREE.Vector2(x * r, y * r).max(site.extent); // never shrinks
      site.previous.copy(fresh ? size.clone().multiply(OPENING) : oldSize);
      site.extent.copy(size);
      site.started = field.time.value;
      site.grade = grade;
      site.deep = grade >= COURT_WOUND.deepFrom;
      if (fresh) { if (field.addTear(site)) sites.push(site); }
      else field.setTear(sites.indexOf(site), site);
    }
    return { site, changed, oldSize, size: site.extent.clone() };
  }

  // CPU mirror of the shader aperture test (daemon-interior.js inAperture): deep = interior mode; link = the skin's dqLink.
  const tearEdge = (x: number, y: number, p: THREE.Vector3) => {
    const phase = p.x * 8.7 + p.y * 13.1 + p.z * 6.3;
    const bend = Math.sin(x * 6.1 + phase) * 0.12 + Math.sin(x * 15.3 - phase) * 0.055;
    const width = 1 + Math.sin(x * 11.3 + phase) * 0.105 + Math.sin(x * 23.1 - phase) * 0.052;
    return x * x + Math.abs(y - bend) / width;
  };
  const extent = new THREE.Vector2();
  function inAperture(p: THREE.Vector3, deep: boolean, link?: number) {
    for (const site of sites) {
      if (deep && !site.deep) continue;
      if (link !== undefined && !(site.links >> link & 1)) continue;
      delta.subVectors(p, site.p);
      if (delta.lengthSq() > site.reach * site.reach * 2.5) continue;
      const depth = delta.dot(site.n);
      if (depth < -site.reach * (deep ? 1 : 0.47) || depth > site.reach * 0.4) continue;
      animatedExtent(site, extent);
      const x = delta.dot(site.t) / extent.x, y = delta.dot(side.crossVectors(site.n, site.t)) / extent.y;
      if (Math.abs(x) <= 1.6 && Math.abs(y) <= 1.6 && tearEdge(x, y, site.p) < (deep ? 1.08 : 1)) return true;
    }
    return false;
  }

  return {
    sites, add, inAperture, animatedExtent,
    stainSize: (site: Site) => links[site.link].r * (COURT_WOUND.stain[0] + COURT_WOUND.stain[1] * site.grade),
    clear() { sites.length = 0; },
  };
}

export type SiteBook = ReturnType<typeof createSiteBook>;
