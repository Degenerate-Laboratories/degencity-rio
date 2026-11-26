// The workshop's bind-space tear aperture (daemon-interior.js makeMask) and skin blood
// (skin-blood.js) as node-material hooks for WebGPURenderer. Sites live in uniform arrays,
// so opening or widening a wound writes vectors: the material graph and its pipeline never change.
// Which sites can reach a skin vertex is written on the CPU into vertex attributes when a site is:
// bind space never moves, and a per-vertex loop over every site cost more GPU time than the wounds themselves.
import * as THREE from "three/webgpu";
import {
  Continue, Fn, If, countTrailingZeros, sqrt, uint, uvec2, diffuseColor, frontFacing, output, Loop, abs, atan, attribute, clamp, cos, cross, dot, exp, float, floor, fract, int, length,
  materialRoughness, max, min, mix, positionLocal, pow, select, sin, smoothstep, step, uniform, uniformArray, varying, vec2, vec3,
} from "three/tsl";

type N = any; // TSL typings in @types/three 0.187 do not follow swizzles and Fn arguments well.

/** One u32 cull bitmask per vertex: at most 32 tears and 32 stains per body. */
export const TEAR_LIMIT = 32;
export const WET_LIMIT = 32;
/** The cavity lining is drawn deeper under a deep opening than the rest of the interior (LINING_DEPTH reaches, the
 * workshop's slab is 1) and over a cross-section that widens with depth (by LINING_SPREAD per reach). The workshop
 * mask is a prism along the site normal: looking down into a chest hole, the line of sight reaches the cavity below
 * that prism, where only the shell's own dark inside (Lia's waistband) was left. The lining lies inside the shell,
 * so the extra lining is only ever seen through the hole. */
const LINING_DEPTH = 2.6;
const LINING_SPREAD = 1.5;
/** Radius of a deep site's dark cavity, in multiples of its reach. */
const CAVITY = 3.2;
/** The cull is flat (the provoking vertex decides for its triangle): widen it by a triangle (bind units). */
const MARGIN = 0.05;

export interface TearSite {
  p: THREE.Vector3;        // bind-space centre
  n: THREE.Vector3;        // bind-space outward normal
  t: THREE.Vector3;        // bind-space tangent (long axis of the split)
  extent: THREE.Vector2;   // final half-length / half-width (bind units)
  previous: THREE.Vector2; // extent the opening animates from
  reach: number;           // slab depth (bind units)
  deep: boolean;           // opens to the cavity: interior is revealed
  started: number;         // field time at which the opening began
  links: number;           // bitmask of the skin links (dqLink) the aperture may open
}

// Faithful port of skin-tears.js tearShader dqTearEdge.
const tearEdge = Fn(([uv, p]: N[]) => {
  const x = uv.x;
  const phase = dot(p, vec3(8.7, 13.1, 6.3));
  const bend = sin(x.mul(6.1).add(phase)).mul(0.12).add(sin(x.mul(15.3).sub(phase)).mul(0.055));
  const width = float(1).add(sin(x.mul(11.3).add(phase)).mul(0.105)).add(sin(x.mul(23.1).sub(phase)).mul(0.052));
  return x.mul(x).add(abs(uv.y.sub(bend)).div(width));
});

// Per geometry (a shell or a sever piece): its vertices grouped by dqLink, with each group's bind box.
const cullCache = new WeakMap<THREE.BufferGeometry, { lists: Uint32Array[]; boxes: THREE.Box3[] }>();
function cullData(geometry: THREE.BufferGeometry) {
  const bind = geometry.getAttribute("dqBind").array, link = geometry.getAttribute("dqLink").array;
  let known = cullCache.get(geometry);
  if (!known) {
    const groups: number[][] = [];
    for (let v = 0; v < link.length; v++) (groups[Math.round(link[v])] ??= []).push(v);
    const point = new THREE.Vector3();
    known = { lists: [], boxes: [] };
    groups.forEach((group, i) => {
      known!.lists[i] = Uint32Array.from(group);
      known!.boxes[i] = new THREE.Box3();
      for (const v of group) known!.boxes[i].expandByPoint(point.fromArray(bind, 3 * v));
    });
    cullCache.set(geometry, known);
  }
  return { bind, ...known, cull: geometry.getAttribute("dqCull").array, near: geometry.getAttribute("dqBall").array };
}

export function createWoundField() {
  // 4 vec4 per site: 0 = p.xyz, lateral cull radius^2; 1 = n.xyz, +-reach (negative: deep);
  // 2 = t.xyz, start time; 3 = extent.xy, previous extent.xy. The link mask only enters the CPU cull.
  const tearVectors = Array.from({ length: TEAR_LIMIT * 4 }, () => new THREE.Vector4());
  const tearArray: N = uniformArray(tearVectors, "vec4");
  const fetchTear = (column: number, i: N): N => tearArray.element(i.mul(4).add(column));
  // 3 vec4 per stain: [p, size], [n, last deposit time], [bind down, first deposit time].
  const wetVectors = Array.from({ length: WET_LIMIT * 3 }, () => new THREE.Vector4());
  const wetArray: N = uniformArray(wetVectors, "vec4");
  const fetchWet = (column: number, i: N): N => wetArray.element(i.mul(3).add(column));
  // The links (dqLink bits) each site may open: the interior reads it on the GPU (the skin's cull is on the CPU).
  const tearLinks: N = uniformArray(new Array(TEAR_LIMIT).fill(0), "uint");
  const tearCount = uniform(0, "int");
  const tearBits = uniform(0, "uint"); // one bit per live site: the cull attributes may hold stale bits
  const setTearCount = (n: number) => { tearCount.value = n; tearBits.value = n === 32 ? 0xffffffff : (1 << n) - 1 >>> 0; };
  const wetBits = uniform(0, "uint"); // one bit per live stain
  const setWetCount = (n: number) => { wetBits.value = n === 32 ? 0xffffffff : (1 << n) - 1 >>> 0; };
  const time = uniform(0);
  const visceraGone = uniform(0); // the torso was cut away: its organs fall as bodies, so its interior drops them
  const sites: TearSite[] = [];
  const wetSites: { id: number; values: number[] }[] = [];
  // The geometries drawn with this field's skin material: the shells, and after a sever its pieces.
  let targets: () => Iterable<THREE.BufferGeometry> = () => [];

  // CPU cull of tear i into every target: the vertices whose triangles the aperture can reach (link mask, slab,
  // lateral radius), and each vertex's distance to the nearest deep site in units of CAVITY * reach. Only links
  // whose bind box lies within range are visited.
  function cullTear(i: number, s: TearSite) {
    const ex = Math.max(s.extent.x, s.previous.x), ey = Math.max(s.extent.y, s.previous.y);
    const radius = Math.sqrt(2.56 * (ex * ex + ey * ey)) + MARGIN, lateral = radius * radius;
    const low = -0.47 * s.reach - MARGIN, high = 0.4 * s.reach + MARGIN;
    const ball = CAVITY * s.reach, slot = i >> 4, bit = 1 << (i & 15);
    const range = Math.max(s.deep ? ball : 0, Math.hypot(radius, high, low));
    const { x: px, y: py, z: pz } = s.p, { x: nx, y: ny, z: nz } = s.n;
    for (const geometry of targets()) {
      const { bind, lists, boxes, cull, near } = cullData(geometry);
      lists.forEach((list, link) => {
        // The aperture only opens the links in the site's mask; the cavity ball also darkens the far wall of a
        // link that comes within reach of the site (a sleeve's inside seen through a chest hole).
        const open = s.links >> link & 1;
        if (boxes[link].distanceToPoint(s.p) > (open ? range : s.deep ? s.reach : -1)) return;
        for (let k = 0; k < list.length; k++) {
          const v = list[k];
          const dx = bind[3 * v] - px, dy = bind[3 * v + 1] - py, dz = bind[3 * v + 2] - pz, dd = dx * dx + dy * dy + dz * dz;
          if (s.deep && dd < near[v] * near[v] * ball * ball) near[v] = Math.sqrt(dd) / ball;
          if (!open) continue;
          const depth = dx * nx + dy * ny + dz * nz;
          if (depth < low || depth > high || dd - depth * depth >= lateral) continue;
          cull[4 * v + slot] = cull[4 * v + slot] | bit;
        }
      });
      (geometry.getAttribute("dqCull") as THREE.BufferAttribute).needsUpdate = true;
      (geometry.getAttribute("dqBall") as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  // CPU cull of stain i: the wet disc (|uv| < 1.2) or the downhill rivulet strip, within the stain's slab.
  function cullWet(i: number, values: number[]) {
    const [px, py, pz, size, nx, ny, nz, , dx, dy, dz] = values, m = MARGIN / size, slot = 2 + (i >> 4), bit = 1 << (i & 15);
    const sx = dy * nz - dz * ny, sy = dz * nx - dx * nz, sz = dx * ny - dy * nx; // cross(down, n), as the shader
    const disc = (1.2 + m) ** 2, far = (2 + m) ** 2, centre = new THREE.Vector3(px, py, pz);
    for (const geometry of targets()) {
      const { bind, lists, boxes, cull } = cullData(geometry);
      lists.forEach((list, link) => {
        if (boxes[link].distanceToPoint(centre) > (2 + m) * size) return;
        for (let k = 0; k < list.length; k++) {
          const v = list[k];
          const x = (bind[3 * v] - px) / size, y = (bind[3 * v + 1] - py) / size, z = (bind[3 * v + 2] - pz) / size;
          if (x * x + y * y + z * z >= far || Math.abs(x * nx + y * ny + z * nz) >= 0.64 + m) continue;
          const u = x * sx + y * sy + z * sz, w = x * dx + y * dy + z * dz;
          if (u * u + w * w < disc || (w > -0.05 - m && w < 1.9 + m && Math.abs(u) < 0.76 + m)) cull[4 * v + slot] = cull[4 * v + slot] | bit;
        }
      });
      (geometry.getAttribute("dqCull") as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  // Bind-space position in the fragment stage. Workshop: `attribute vec3 dqBind; varying vec3 dqPos`.
  const bindPosition = (): N => varying(attribute("dqBind", "vec3"), "dqPos");

  // Interior per-vertex cull (the interior is shared by every opponent, so it has no CPU cull): which deep sites
  // whose link mask holds this vertex's link can touch its neighbourhood, so a torso opening never shows an arm's
  // or the head's interior. The varying is flat (provoking vertex only), so the margin must cover every triangle the
  // vertex belongs to: dqSpan, its longest incident edge. Then a triangle with any fragment in an aperture has
  // its bit set on all three corners, and a vertex with no bit can be collapsed (see interiorMaterial).
  // lining: 1 for the cavity lining (see LINING_DEPTH), else 0.
  const nearSites = (lining: N): N => varying(Fn(() => {
    const margin: N = attribute("dqSpan", "float").add(0.01);
    const pos = attribute("dqBind", "vec3"), link = uint(attribute("dqLink", "float"));
    const bits = uint(0).toVar();
    Loop({ start: int(0), end: tearCount, type: "int", condition: "<" }, ({ i }: N) => {
      // The link mask first: most sites cannot open this vertex's link, and it skips their rows.
      If(tearLinks.element(i).shiftRight(link).bitAnd(uint(1)).equal(uint(0)), () => { Continue(); });
      const site = fetchTear(0, i), axis = fetchTear(1, i);
      const delta = pos.sub(site.xyz).toVar();
      const depth: N = dot(delta, axis.xyz).toVar();
      // The lining's cross-section widens with depth: take it a margin deeper, so it covers the whole triangle.
      const widen = float(1).add(lining.mul(LINING_SPREAD).mul(max(0, depth.negate().add(margin).div(abs(axis.w)))));
      const lateral = sqrt(site.w).mul(widen).add(margin);
      const inside = dot(delta, delta).sub(depth.mul(depth)).lessThan(lateral.mul(lateral))
        .and(depth.greaterThan(abs(axis.w).mul(mix(1, LINING_DEPTH, lining)).negate().sub(margin)))
        .and(depth.lessThan(abs(axis.w).mul(0.4).add(margin)));
      If(inside.and(axis.w.lessThan(0)), () => { bits.assign(bits.bitOr(uint(1).shiftLeft(uint(i)))); });
    });
    return bits;
  })(), "dqNearInterior").setInterpolation("flat");

  // The skin's CPU cull as a flat varying: x = tear bits, y = stain bits, each limited to the live count.
  const skinCull = (): N => {
    const c = attribute("dqCull", "vec4");
    const bits: N = varying(uvec2(uint(c.x).bitOr(uint(c.y).shiftLeft(uint(16))), uint(c.z).bitOr(uint(c.w).shiftLeft(uint(16)))), "dqNear")
      .setInterpolation("flat");
    return bits.bitAnd(uvec2(tearBits, wetBits));
  };

  // Port of the dqEdge() loop. interior=true is the workshop's 'interior' mode: deep sites, deeper slab; it returns
  // vec2(edge, depth under the opening that edge belongs to, in reaches).
  const edge = (pos: N, interior: boolean, near: N, lining: N = float(0)): N => Fn(() => {
    const best = float(8).toVar();
    const below = float(0).toVar();
    const site = (i: N) => {
      const site = fetchTear(0, i).toVar();
      const axis = fetchTear(1, i).toVar();
      if (interior) If(axis.w.greaterThan(0), () => { Continue(); });
      const delta = pos.sub(site.xyz).toVar();
      const reach: N = abs(axis.w).toVar();
      const dd: N = dot(delta, delta).toVar();
      const depth: N = dot(delta, axis.xyz).toVar();
      // The interior bounds the reach sphere sideways only, so the lining's far wall can lie deeper (LINING_DEPTH),
      // and the lining's cross-section widens with depth (widen^2 on the lateral tests, widen on uv).
      const widen: N = interior ? float(1).add(lining.mul(LINING_SPREAD).mul(max(0, depth.negate().div(reach)))).toVar() : float(1);
      const lateral: N = interior ? dd.sub(depth.mul(depth)).div(widen.mul(widen)).toVar() : dd.sub(depth.mul(depth));
      // A fragment further from the site's axis than the largest |uv| <= 1.6 box can reach is out.
      If(lateral.greaterThan(site.w), () => { Continue(); });
      If((interior ? lateral : dd).greaterThan(reach.mul(reach).mul(2.5)), () => { Continue(); });
      If(depth.lessThan(reach.mul(interior ? mix(-1, -LINING_DEPTH, lining) : -0.47)).or(depth.greaterThan(reach.mul(0.4))), () => { Continue(); });
      const tangent = fetchTear(2, i).toVar();
      const size = fetchTear(3, i).toVar();
      const age = smoothstep(0, 0.18, time.sub(tangent.w));
      const extent = mix(size.zw, size.xy, age);
      const uv = vec2(dot(delta, tangent.xyz), dot(delta, cross(axis.xyz, tangent.xyz))).div(extent.mul(widen)).toVar();
      If(max(abs(uv.x), abs(uv.y)).greaterThan(1.6), () => { Continue(); });
      const e = tearEdge(uv, site.xyz).toVar();
      if (interior) If(e.lessThan(best), () => { below.assign(depth.negate().div(reach)); });
      best.assign(min(best, e));
    };
    // Visit only the set bits: most skin fragments do zero iterations.
    const bits = near.toVar();
    Loop(bits.notEqual(uint(0)), () => {
      const i = int(countTrailingZeros(bits) as N).toVar();
      bits.assign(bits.bitAnd(bits.sub(uint(1))));
      site(i);
    });
    return interior ? vec2(best, below) : best;
  })();

  // Port of skin-blood.js dqSkinBlood(): x = coverage, y = coverage*freshness, z = coverage*thickness.
  const skinBlood = (p: N, near: N): N => Fn(() => {
    const blood = vec3(0).toVar();
    const bits = near.toVar();
    Loop(bits.notEqual(uint(0)) as N, () => {
      const i = int(countTrailingZeros(bits) as N).toVar();
      bits.assign(bits.bitAnd(bits.sub(uint(1))));
      const centre = fetchWet(0, i).toVar();
      const d = p.sub(centre.xyz).div(centre.w).toVar();
      If(dot(d, d).greaterThan(4.5), () => { Continue(); });
      const axis = fetchWet(1, i).toVar();
      If(abs(dot(d, axis.xyz)).greaterThan(0.64), () => { Continue(); });
      const run = fetchWet(2, i).toVar();
      const down = run.xyz;
      const uv = vec2(dot(d, cross(down, axis.xyz)), dot(d, down)).toVar();
      // Nothing is drawn outside the wet disc with its specks (|uv| < 1.2) and the downhill rivulet strip;
      // each part is only evaluated where it can draw.
      const disc = dot(uv, uv).lessThan(1.44).toVar();
      const strip = uv.y.greaterThan(-0.05).and(uv.y.lessThan(1.9)).and(abs(uv.x).lessThan(0.76)).toVar();
      If(disc.or(strip).not(), () => { Continue(); });
      const seed = abs(dot(centre.xyz, vec3(51, 0, 37))).toVar();
      const mask = float(0).toVar(), rim = float(2).toVar();
      If(disc, () => {
        const angle = atan(uv.y, uv.x.add(0.0001));
        rim.assign(length(uv).add(sin(angle.mul(7).add(seed)).mul(0.09)).add(sin(angle.mul(13)).mul(0.06)));
        mask.assign(float(1).sub(smoothstep(0.2, 0.48, rim)));
        const grid = uv.mul(9);
        const cell = floor(grid);
        const h = fract(sin(dot(cell, vec2(17.17, 91.31)).add(seed)).mul(1483.23)).toVar();
        const speck = length(fract(grid).sub(vec2(h.mul(0.59).add(0.2), sin(h.mul(16)).mul(0.26).add(0.5))));
        // Spatter specks: fewer and closer in than the workshop's, which dotted the whole chest and face at court sizes.
        mask.assign(max(mask, step(0.66, h).mul(float(1).sub(smoothstep(0.04, h.mul(0.16).add(0.07), speck)))
          .mul(float(1).sub(smoothstep(0.45, 1.05, rim)))));
      });
      If(strip, () => {
        const age = clamp(time.sub(run.w).mul(1.45), 0, 1).toVar();
        // Three rivulets grow from the wet rim with unequal lengths and rounded tips.
        Loop({ start: int(0), end: int(3), type: "int", condition: "<", name: "k" } as N, ({ k }: N) => {
          const f = float(k);
          const end = float(0.24).add(age.mul(float(0.9).add(cos(seed.add(f.mul(3))).mul(0.55))));
          const y = clamp(uv.y, 0.04, end);
          const x = f.sub(1).mul(0.42).add(sin(y.mul(6).add(f).add(seed)).mul(0.042))
            .add(sin(y.mul(13).add(seed).add(f)).mul(0.026)).add(y.mul(0.045).mul(sin(seed)));
          // 1.4x the workshop's widths: at court distance its threads vanished on the cloth.
          const width = float(0.014).add(pow(cos(y.mul(5).add(f).add(seed)).mul(0.5).add(0.5), 2).mul(0.046))
            .add(smoothstep(end.sub(0.08), end, y).mul(0.025));
          mask.assign(max(mask, float(1).sub(smoothstep(width, width.add(0.03), length(uv.sub(vec2(x, y)))))));
        });
      });
      const freshness = exp(max(0, time.sub(axis.w)).mul(-0.14));
      const thick = float(1).sub(smoothstep(0.08, 0.53, rim));
      blood.assign(max(blood, vec3(mask, mask.mul(freshness), mask.mul(thick))));
    });
    return blood;
  })();

  /** Turn a classic glTF material into a node material carrying the aperture, rim and blood. */
  function skinMaterial(source: THREE.MeshStandardMaterial) {
    const physical = (source as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial === true;
    const material = physical ? new THREE.MeshPhysicalNodeMaterial() : new THREE.MeshStandardNodeMaterial();
    // The classic copy() carries map, normalMap and normalScale, roughness/metalness maps, color, side and alpha settings.
    (physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial).prototype.copy.call(material as never, source as never);
    material.name = source.name + " (wounded)";
    const pos = bindPosition(), near = skinCull(), ball: N = varying(attribute("dqBall", "float"), "dqBallV");
    const d = edge(pos, false, near.x).toVar("dqD");
    // Kept fragments are outside every aperture. Back faces are always kept: a camera only sees them through
    // an opening, as the inside of the far wall, so a big opening over a thin part (the neck, a lying body seen
    // from above) shows dark cavity instead of the court behind. Shadows keep the plain aperture, so a hole
    // through a hand still lets light through. The MRT prepass uses maskNode as well.
    material.maskNode = frontFacing.not().or(d.greaterThanEqual(1.0));
    material.maskShadowNode = d.greaterThanEqual(1.0);
    // Torn edge: a dark wet lip right at the aperture inside a narrow blood-soaked band. Both reach 0
    // before the |uv| <= 1.6 box clips d (d >= 1.38 there), so no band ends in a hard line.
    const rim = float(1).sub(smoothstep(1.0, 1.13, d));
    const soak = float(1).sub(smoothstep(1.0, 1.36, d));
    const fiber = sin(dot(pos, vec3(80, 120, 53)).add(sin(pos.y.mul(60)).mul(2))).mul(0.5).add(0.5);
    // Through any aperture the inside of the shell is seen: shade back faces near it as a wet cavity wall.
    material.side = THREE.DoubleSide;
    const wet = float(0).toVar("dqWet"), gloss = float(0.5).toVar("dqGloss");
    // Not colorNode: the shadow pass multiplies by colorNode.a and would pull the blood loop into
    // every shadow-map fragment. Hooking setupDiffuseColor keeps it in the colour pass only.
    const setupDiffuseColor = material.setupDiffuseColor.bind(material);
    material.setupDiffuseColor = (builder: N) => {
      setupDiffuseColor(builder);
      // A normal/depth-only MRT prepass (the court's GTAO pass maps 'output' to normalView) needs the
      // aperture (maskNode, already applied above) but none of the colour work.
      const mrt = builder.renderer.getMRT();
      if (mrt !== null && mrt.has("output") && mrt.get("output") !== output) return;
      wet.assign(soak);
      gloss.assign(0.2);
      If(frontFacing, () => {
        let rgb: N = mix(diffuseColor.rgb, mix(vec3(0.10, 0.006, 0.012), vec3(0.20, 0.016, 0.022), fiber), soak.mul(0.8));
        rgb = mix(rgb, mix(vec3(0.030, 0.002, 0.004), vec3(0.11, 0.012, 0.014), fiber), rim.mul(0.95));
        const coat = skinBlood(pos, near.y).toVar("dqCoat");
        const grain = sin(pos.y.mul(156).add(sin(pos.x.mul(78)).mul(4)).add(sin(pos.z.mul(26)).mul(6))).mul(0.5).add(0.5);
        const red = mix(vec3(0.07, 0.010, 0.009),
          mix(vec3(0.22, 0.008, 0.018), vec3(0.050, 0.002, 0.008), clamp(coat.z.add(grain.mul(0.23)), 0, 1)), coat.y);
        rgb = mix(rgb, red, coat.x.mul(0.93));
        diffuseColor.rgb.assign(rgb);
        gloss.assign(mix(0.66, 0.18, max(coat.y, soak)));
        wet.assign(max(coat.x, soak));
      }).Else(() => {
        // Gated to the apertures, so collar and cuff insides keep their cloth. The far wall seen through
        // a deep hole lies outside the skin slab (d = 8) but inside its cavity ball, and goes dark there.
        const cav = max(float(1).sub(smoothstep(1.5, 3.0, d)), float(1).sub(smoothstep(0.6, 1.0, ball))).toVar("dqCavity");
        const wall = mix(vec3(0.09, 0.008, 0.014), vec3(0.26, 0.035, 0.035), fiber);
        // The sun reaches the far wall through the hole as if it were open air: keep the pit nearly black-red.
        const pit = mix(vec3(0.022, 0.0015, 0.003), vec3(0.06, 0.0045, 0.008), fiber);
        const far = smoothstep(1.5, 3.0, d);
        diffuseColor.rgb.assign(mix(diffuseColor.rgb, mix(wall, pit, far), cav));
        // A glossy far wall catches the sun through the hole as a pale sheen: keep the pit matte.
        wet.assign(cav);
        gloss.assign(mix(0.3, 0.85, far));
      });
    };
    material.roughnessNode = mix(materialRoughness, gloss, wet);
    return material;
  }

  /** Interior anatomy (wounds/interior.ts), visible only inside deep apertures: the workshop's 'interior' mode,
   * discard if dqD > 1.08, so it fills the skin's 1.0 hole with no gap at the rim. One material draws every kind:
   * colour is per vertex, x of the tissue attribute is roughness and y its kind. */
  function interiorMaterial() {
    const material = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    material.name = "Wound interior";
    const tissue: N = attribute("tissue", "vec2"), kind = tissue.y.mul(255), pos = bindPosition();
    // The cavity lining (kind 0) shows deeper and wider than the rest (see LINING_DEPTH).
    const lining = float(1).sub(step(0.5, kind));
    const near = nearSites(lining);
    const hit = edge(pos, true, near, lining).toVar("dqInside");
    // Nothing outside every aperture is drawn: collapse those vertices onto one point, so the triangles hidden in
    // the body (nearly all of them) are never rasterized. With 3 bodies' interiors shown and no site, their GPU
    // cost fell from 0.5 to 0.3 ms.
    material.positionNode = select(near.equal(uint(0)), vec3(0), positionLocal);
    // Heart, lungs, liver and gut (kinds 4-7) of a cut-away torso fall as bodies: drop them from its interior.
    const fallen = visceraGone.greaterThan(0.5).and(attribute("dqLink", "float").equal(1)).and(kind.greaterThan(3.5)).and(kind.lessThan(7.5));
    material.maskNode = hit.x.lessThanEqual(1.08).and(fallen.not());
    // A wet wound, not a clean model: blood films everything in soft smears, thickest under the torn edge it runs from
    // and pooled deeper in, and the cavity darkens with depth under the opening and under the overhanging edge.
    const blots = sin(pos.x.mul(97).add(sin(pos.y.mul(41)).mul(1.5))).mul(sin(pos.y.mul(113).add(sin(pos.z.mul(37)).mul(2))))
      .mul(sin(pos.z.mul(101).add(pos.x.mul(31))));
    const speck = sin(dot(pos, vec3(113, -71, 97)).add(sin(pos.x.mul(130)).mul(2))).mul(0.5).add(0.5);
    const edgeBlood = smoothstep(0.45, 1.05, hit.x);
    const smear = smoothstep(-0.35, 0.55, blots.add(speck.sub(0.5).mul(0.6)));
    const film = clamp(float(0.12).add(smear.mul(0.5)).add(edgeBlood.mul(0.55)).add(smoothstep(0.2, 0.9, hit.y).mul(0.25)), 0, 0.92).toVar("dqFilm");
    const blood = mix(vec3(0.13, 0.008, 0.014), vec3(0.3, 0.022, 0.03), speck);
    const shade = mix(1, 0.25, smoothstep(0.05, 0.8, hit.y)).mul(mix(1, 0.5, smoothstep(0.75, 1.08, hit.x)));
    // Wet tissue reads darker than the dry colours the workshop's clearcoat lifts.
    material.colorNode = mix(attribute("color", "vec3").mul(0.82), blood, film).mul(shade);
    // The lining (kind 0) stays matte: a glossy cavity wall catches the sun through the hole as a pale sheen.
    material.roughnessNode = mix(tissue.x.mul(0.8), 0.14, film.mul(step(0.5, kind)));
    return material;
  }

  function setTear(i: number, s: TearSite) {
    const ex = Math.max(s.extent.x, s.previous.x), ey = Math.max(s.extent.y, s.previous.y), row = 4 * i;
    tearVectors[row].set(s.p.x, s.p.y, s.p.z, 2.56 * (ex * ex + ey * ey));
    tearVectors[row + 1].set(s.n.x, s.n.y, s.n.z, s.deep ? -s.reach : s.reach);
    tearVectors[row + 2].set(s.t.x, s.t.y, s.t.z, s.started);
    tearVectors[row + 3].set(s.extent.x, s.extent.y, s.previous.x, s.previous.y);
    tearLinks.array[i] = s.links;
    sites[i] = s;
    cullTear(i, s);
  }

  function upload() {
    sites.forEach((s, i) => setTear(i, s));
    setTearCount(sites.length);
  }

  /** False at the cap: the site book merges into an existing site instead of evicting one. */
  function addTear(site: TearSite) {
    if (sites.length === TEAR_LIMIT) return false;
    setTear(sites.length, site);
    setTearCount(sites.length);
    return true;
  }

  // skin-blood.js deposit(): p/axis/down already in bind space. One id per site, so stains are never evicted.
  function addBlood(id: number, p: THREE.Vector3, axis: THREE.Vector3, down: THREE.Vector3, size: number) {
    const d = down.clone().addScaledVector(axis, -down.dot(axis));
    if (d.lengthSq() < 0.03) {
      d.set(1, 0, 0);
      if (Math.abs(axis.x) > 0.8) d.set(0, 0, 1);
      d.addScaledVector(axis, -d.dot(axis));
    }
    d.normalize();
    const now = time.value, known = wetSites.find(site => site.id === id);
    if (known) { known.values[7] = now; known.values[3] = Math.max(known.values[3], size); } // refresh, as deposit() does
    else {
      if (wetSites.length === WET_LIMIT) return false;
      wetSites.push({ id, values: [p.x, p.y, p.z, size, axis.x, axis.y, axis.z, now, d.x, d.y, d.z, now] });
    }
    wetSites.forEach((site, i) => { for (let k = 0; k < 3; k++) wetVectors[3 * i + k].fromArray(site.values, 4 * k); });
    const i = wetSites.indexOf(known ?? wetSites.at(-1)!);
    cullWet(i, wetSites[i].values);
    setWetCount(wetSites.length);
    return true;
  }

  return {
    time, sites, skinMaterial,
    /** The torso was cut away (or put back): its interior drops (keeps) heart, lungs, liver and gut. */
    dropViscera(on: boolean) { visceraGone.value = on ? 1 : 0; }, interiorMaterial, addTear, setTear, upload, addBlood,
    get wet() { return wetSites.length; },
    update(dt: number) { time.value += dt; },
    /** The geometries this field's skin material draws; read whenever a site or stain is written. */
    track(list: () => Iterable<THREE.BufferGeometry>) { targets = list; this.prepare(); },
    /** Group new geometries (a sever's pieces) by link now rather than on the next hit. */
    prepare() { for (const geometry of targets()) cullData(geometry); },
    clear() {
      sites.length = wetSites.length = 0; setTearCount(0); setWetCount(0);
      for (const geometry of targets()) {
        const cull = geometry.getAttribute("dqCull") as THREE.BufferAttribute, ball = geometry.getAttribute("dqBall") as THREE.BufferAttribute;
        (cull.array as Float32Array).fill(0); (ball.array as Float32Array).fill(8);
        cull.needsUpdate = ball.needsUpdate = true;
      }
    },
  };
}

export type WoundField = ReturnType<typeof createWoundField>;

/** A body's own CPU cull attributes (see createWoundField): x/y = tear bits, z/w = stain bits, 16 per float so a
 * sever piece's Float32 resample keeps them exact; dqBall = distance to the nearest deep site / (CAVITY * reach). */
export function addCullAttributes(geometry: THREE.BufferGeometry) {
  const count = geometry.getAttribute("position").count;
  geometry.setAttribute("dqCull", new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
  geometry.setAttribute("dqBall", new THREE.Float32BufferAttribute(new Float32Array(count).fill(8), 1));
}

/** dqBind = bindMatrix * position: the workshop's shared bind space for every skinned shell. */
export function addBindAttribute(mesh: THREE.SkinnedMesh) {
  // Rebuild as float32: meshopt/quantized glTF positions are normalized int16, which clone() would keep.
  const source = mesh.geometry.getAttribute("position"), v = new THREE.Vector3();
  const attr = new THREE.Float32BufferAttribute(source.count * 3, 3);
  for (let i = 0; i < source.count; i++) attr.setXYZ(i, ...v.fromBufferAttribute(source, i).applyMatrix4(mesh.bindMatrix).toArray());
  mesh.geometry.setAttribute("dqBind", attr);
}
