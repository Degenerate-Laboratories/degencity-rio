// TSL spike: the workshop's bind-space tear aperture (daemon-interior.js makeMask)
// and skin blood (skin-blood.js) as node-material hooks for WebGPURenderer.
// Sites live in float DataTextures, so adding or widening a wound is a texel
// upload: the material graph and its pipeline never change.
import * as THREE from "three/webgpu";
import {
  Continue, Fn, If, countTrailingZeros, sqrt, uint, diffuseColor, frontFacing, output, Loop, abs, atan, attribute, clamp, cos, cross, dot, exp, float, floor, fract, int, ivec2, length,
  materialRoughness, max, min, mix, pow, sin, smoothstep, step, textureLoad, uniform, uniformArray, varying, vec2, vec3,
} from "three/tsl";

type N = any; // TSL typings in @types/three 0.187 do not follow swizzles and Fn arguments well.

export const TEAR_LIMIT = 24;
export const WET_LIMIT = 20;

export interface TearSite {
  p: THREE.Vector3;        // bind-space centre
  n: THREE.Vector3;        // bind-space outward normal
  t: THREE.Vector3;        // bind-space tangent (long axis of the split)
  extent: THREE.Vector2;   // final half-length / half-width (m)
  previous: THREE.Vector2; // extent the opening animates from
  reach: number;           // slab depth (m)
  deep: boolean;           // stage 3: opens to the cavity, interior is revealed
  started: number;         // dqTearTime at which the opening began
}

function floatTable(width: number, rows: number) {
  const texture = new THREE.DataTexture(new Float32Array(width * rows * 4), width, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

// Faithful port of skin-tears.js tearShader dqTearEdge.
const tearEdge = Fn(([uv, p]: N[]) => {
  const x = uv.x;
  const phase = dot(p, vec3(8.7, 13.1, 6.3));
  const bend = sin(x.mul(6.1).add(phase)).mul(0.12).add(sin(x.mul(15.3).sub(phase)).mul(0.055));
  const width = float(1).add(sin(x.mul(11.3).add(phase)).mul(0.105)).add(sin(x.mul(23.1).sub(phase)).mul(0.052));
  return x.mul(x).add(abs(uv.y.sub(bend)).div(width));
});

export function createWoundField({ store = "texture", cull = "vertex" }: { store?: "texture" | "uniform"; cull?: "vertex" | "none" } = {}) {
  const tears = floatTable(4, TEAR_LIMIT);
  // Alternative storage: one uniform buffer of 4 vec4 per site, refreshed by three every render.
  const tearVectors = Array.from({ length: TEAR_LIMIT * 4 }, () => new THREE.Vector4());
  const tearArray: N = uniformArray(tearVectors, "vec4");
  const fetchTear = (column: number, i: N): N => store === "uniform"
    ? tearArray.element(i.mul(4).add(column)) : textureLoad(tears, ivec2(column, i));
  const wet = floatTable(3, WET_LIMIT);
  const wetVectors = Array.from({ length: WET_LIMIT * 3 }, () => new THREE.Vector4());
  const wetArray: N = uniformArray(wetVectors, "vec4");
  const fetchWet = (column: number, i: N): N => store === "uniform"
    ? wetArray.element(i.mul(3).add(column)) : textureLoad(wet, ivec2(column, i));
  const tearCount = uniform(0, "int");
  const wetCount = uniform(0, "int");
  const time = uniform(0);
  const debugBind = uniform(0); // 1: show bind-space stripes instead of the skin texture
  const sites: TearSite[] = [];
  const wetSites: { id: number; values: number[] }[] = [];

  // Bind-space position in the fragment stage. Workshop: `attribute vec3 dqBind; varying vec3 dqPos`.
  const bindPosition = (): N => varying(attribute("dqBind", "vec3"), "dqPos");

  // Per-vertex cull: which sites can touch this vertex's neighbourhood. 24 sites fit one u32; the
  // varying is flat, so the margin must cover a triangle (provoking vertex only).
  const nearSites = (interior: boolean, margin: number): N => varying(Fn(() => {
    const pos = attribute("dqBind", "vec3");
    const bits = uint(0).toVar();
    Loop({ start: int(0), end: tearCount, type: "int", condition: "<" }, ({ i }: N) => {
      const site = fetchTear(0, i), axis = fetchTear(1, i);
      const delta = pos.sub(site.xyz).toVar();
      const depth = dot(delta, axis.xyz).toVar();
      const reach = abs(axis.w);
      const lateral = sqrt(max(0, dot(delta, delta).sub(depth.mul(depth))));
      const inside = lateral.lessThan(sqrt(site.w).add(margin))
        .and(depth.greaterThan(reach.mul(interior ? -1.0 : -0.47).sub(margin)))
        .and(depth.lessThan(reach.mul(0.4).add(margin)));
      If(interior ? inside.and(axis.w.lessThan(0)) : inside, () => { bits.assign(bits.bitOr(uint(1).shiftLeft(uint(i)))); });
    });
    return bits;
  })(), interior ? "dqNearInterior" : "dqNear").setInterpolation("flat");

  // Port of the dqEdge() loop. interior=true is the workshop's 'interior' mode.
  const edge = (pos: N, interior: boolean): N => Fn(() => {
    const best = float(8).toVar();
    const site = (i: N) => {
      // Texel layout (differs from the workshop's): 0 = p.xyz, lateral cull radius^2; 1 = n.xyz, +-reach;
      // 2 = t.xyz, start time; 3 = extent.xy, previous extent.xy.
      const site = fetchTear(0, i).toVar();
      const axis = fetchTear(1, i).toVar();
      if (interior) If(axis.w.greaterThan(0), () => { Continue(); });
      const delta = pos.sub(site.xyz).toVar();
      const reach = abs(axis.w).toVar();
      const dd = dot(delta, delta).toVar();
      const depth = dot(delta, axis.xyz).toVar();
      // Added cull: a fragment further from the site's axis than the largest |uv| <= 1.6 box can reach is out.
      If(dd.sub(depth.mul(depth)).greaterThan(site.w), () => { Continue(); });
      If(dd.greaterThan(reach.mul(reach).mul(2.5)), () => { Continue(); });
      If(depth.lessThan(reach.mul(interior ? -1.0 : -0.47)).or(depth.greaterThan(reach.mul(0.4))), () => { Continue(); });
      const tangent = fetchTear(2, i).toVar();
      const size = fetchTear(3, i).toVar();
      const age = smoothstep(0, 0.18, time.sub(tangent.w));
      const extent = mix(size.zw, size.xy, age);
      const uv = vec2(dot(delta, tangent.xyz), dot(delta, cross(axis.xyz, tangent.xyz))).div(extent).toVar();
      If(max(abs(uv.x), abs(uv.y)).greaterThan(1.6), () => { Continue(); });
      best.assign(min(best, tearEdge(uv, site.xyz)));
    };
    if (cull === "vertex") {
      // Visit only the set bits: most skin fragments do zero iterations.
      const bits = nearSites(interior, interior ? 0.08 : 0.05).toVar();
      Loop(bits.notEqual(uint(0)), () => {
        const i = int(countTrailingZeros(bits) as N).toVar();
        bits.assign(bits.bitAnd(bits.sub(uint(1))));
        site(i);
      });
    } else Loop({ start: int(0), end: tearCount, type: "int", condition: "<" }, ({ i }: N) => site(i));
    return best;
  })();

  // Port of skin-blood.js dqSkinBlood(): x = coverage, y = coverage*freshness, z = coverage*thickness.
  const skinBlood = (p: N): N => Fn(() => {
    const blood = vec3(0).toVar();
    const visit = (body: (i: N) => void) => {
      if (cull !== "vertex") return Loop({ start: int(0), end: wetCount, type: "int", condition: "<" }, ({ i }: N) => body(i));
      // Vertex stage marks the stains whose disc (|d|^2 <= 4.5 in stain units) reaches this vertex.
      const bits = varying(Fn(() => {
        const pos = attribute("dqBind", "vec3"), near = uint(0).toVar();
        Loop({ start: int(0), end: wetCount, type: "int", condition: "<" }, ({ i }: N) => {
          const centre = fetchWet(0, i);
          If(length(pos.sub(centre.xyz)).lessThan(centre.w.mul(2.13).add(0.05)), () => { near.assign(near.bitOr(uint(1).shiftLeft(uint(i)))); });
        });
        return near;
      })(), "dqNearWet").setInterpolation("flat").toVar();
      Loop(bits.notEqual(uint(0)) as N, () => {
        const i = int(countTrailingZeros(bits) as N).toVar();
        bits.assign(bits.bitAnd(bits.sub(uint(1))));
        body(i);
      });
    };
    visit((i: N) => {
      const centre = fetchWet(0, i).toVar();
      const axis = fetchWet(1, i).toVar();
      const run = fetchWet(2, i).toVar();
      const d = p.sub(centre.xyz).div(centre.w).toVar();
      If(dot(d, d).greaterThan(4.5).or(abs(dot(d, axis.xyz)).greaterThan(0.64)), () => { Continue(); });
      const down = run.xyz;
      const uv = vec2(dot(d, cross(down, axis.xyz)), dot(d, down)).toVar();
      const age = clamp(time.sub(run.w).mul(1.45), 0, 1).toVar();
      const freshness = exp(max(0, time.sub(axis.w)).mul(-0.14));
      const seed = abs(dot(centre.xyz, vec3(51, 0, 37))).toVar();
      const angle = atan(uv.y, uv.x.add(0.0001));
      const rim = length(uv).add(sin(angle.mul(7).add(seed)).mul(0.09)).add(sin(angle.mul(13)).mul(0.06)).toVar();
      const mask = float(1).sub(smoothstep(0.2, 0.48, rim)).toVar();
      // Three rivulets grow from the wet rim with unequal lengths and rounded tips.
      Loop({ start: int(0), end: int(3), type: "int", condition: "<", name: "k" } as N, ({ k }: N) => {
        const f = float(k);
        const end = float(0.24).add(age.mul(float(0.9).add(cos(seed.add(f.mul(3))).mul(0.55))));
        const y = clamp(uv.y, 0.04, end);
        const x = f.sub(1).mul(0.42).add(sin(y.mul(6).add(f).add(seed)).mul(0.042))
          .add(sin(y.mul(13).add(seed).add(f)).mul(0.026)).add(y.mul(0.045).mul(sin(seed)));
        const width = float(0.010).add(pow(cos(y.mul(5).add(f).add(seed)).mul(0.5).add(0.5), 2).mul(0.033))
          .add(smoothstep(end.sub(0.08), end, y).mul(0.018));
        mask.assign(max(mask, float(1).sub(smoothstep(width, width.add(0.026), length(uv.sub(vec2(x, y)))))));
      });
      const grid = uv.mul(9);
      const cell = floor(grid);
      const h = fract(sin(dot(cell, vec2(17.17, 91.31)).add(seed)).mul(1483.23)).toVar();
      const speck = length(fract(grid).sub(vec2(h.mul(0.59).add(0.2), sin(h.mul(16)).mul(0.26).add(0.5))));
      mask.assign(max(mask, step(0.54, h).mul(float(1).sub(smoothstep(0.05, h.mul(0.23).add(0.11), speck)))
        .mul(float(1).sub(smoothstep(0.56, 1.48, rim)))));
      const thick = float(1).sub(smoothstep(0.08, 0.53, rim));
      blood.assign(max(blood, vec3(mask, mask.mul(freshness), mask.mul(thick))));
    });
    return blood;
  })();

  /** Turn a classic glTF material into a node material carrying the aperture, rim and blood. */
  function skinMaterial(source: THREE.MeshStandardMaterial) {
    const physical = (source as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial === true;
    const material = physical ? new THREE.MeshPhysicalNodeMaterial() : new THREE.MeshStandardNodeMaterial();
    // Use the classic copy(): it carries map, normalMap, roughness/metalness maps, color, side, alpha settings.
    (physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial).prototype.copy.call(material as never, source as never);
    material.name = source.name + " (wounded)";
    const pos = bindPosition();
    const d = edge(pos, false).toVar("dqD");
    // Kept fragments are outside every aperture. The same node drives the shadow and MRT prepasses.
    material.maskNode = d.greaterThanEqual(1.0);
    const rim = float(1).sub(smoothstep(1.01, 1.19, d));
    const fiber = sin(dot(pos, vec3(80, 120, 53)).add(sin(pos.y.mul(60)).mul(2))).mul(0.5).add(0.5);
    // Through any aperture the inside of the shell is seen: shade back faces as a wet cavity wall.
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
      wet.assign(rim);
      gloss.assign(0.18);
      If(frontFacing, () => {
        let rgb: N = mix(diffuseColor.rgb, mix(vec3(0.072, 0.004, 0.008), vec3(0.255, 0.032, 0.028), fiber), rim.mul(0.95));
        const coat = skinBlood(pos).toVar("dqCoat");
        const grain = sin(pos.y.mul(156).add(sin(pos.x.mul(78)).mul(4)).add(sin(pos.z.mul(26)).mul(6))).mul(0.5).add(0.5);
        const red = mix(vec3(0.086, 0.012, 0.010),
          mix(vec3(0.37, 0.012, 0.029), vec3(0.065, 0.002, 0.011), clamp(coat.z.add(grain.mul(0.23)), 0, 1)), coat.y);
        rgb = mix(rgb, red, coat.x.mul(0.93));
        rgb = mix(rgb, vec3(fract(pos.mul(12)).step(0.5)).mul(0.8).add(0.1), debugBind);
        diffuseColor.rgb.assign(rgb);
        gloss.assign(mix(0.66, 0.18, max(coat.y, rim)));
        wet.assign(max(coat.x, rim));
      }).Else(() => {
        diffuseColor.rgb.assign(mix(vec3(0.09, 0.008, 0.014), vec3(0.32, 0.045, 0.045), fiber));
        wet.assign(1);
        gloss.assign(0.3);
      });
    };
    material.roughnessNode = mix(materialRoughness, gloss, wet);
    return material;
  }

  /** Interior anatomy: visible only inside deep apertures (workshop 'interior' mode, discard if dqD > 1.08). */
  function interiorMaterial(color: THREE.ColorRepresentation, roughness: number, side: THREE.Side = THREE.FrontSide) {
    const material = new THREE.MeshPhysicalNodeMaterial({ color, roughness, metalness: 0, clearcoat: 0.28, clearcoatRoughness: 0.24, side });
    material.maskNode = edge(bindPosition(), true).lessThanEqual(1.08);
    return material;
  }

  function uploadTears() {
    const data = tears.image.data as Float32Array;
    sites.forEach((s, i) => {
      const ex = Math.max(s.extent.x, s.previous.x), ey = Math.max(s.extent.y, s.previous.y);
      data.set([
        s.p.x, s.p.y, s.p.z, 2.56 * (ex * ex + ey * ey),
        s.n.x, s.n.y, s.n.z, s.deep ? -s.reach : s.reach,
        s.t.x, s.t.y, s.t.z, s.started,
        s.extent.x, s.extent.y, s.previous.x, s.previous.y,
      ], 16 * i);
    });
    for (let k = 0; k < sites.length * 4; k++) tearVectors[k].fromArray(data, 4 * k);
    tearCount.value = sites.length;
    tears.needsUpdate = true;
  }

  function addTear(site: Omit<TearSite, "started">) {
    if (sites.length === TEAR_LIMIT) sites.shift();
    sites.push({ ...site, started: time.value });
    uploadTears();
  }

  // skin-blood.js deposit(): p/axis/down already in bind space.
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
      if (wetSites.length === WET_LIMIT) wetSites.shift();
      wetSites.push({ id, values: [p.x, p.y, p.z, size, axis.x, axis.y, axis.z, now, d.x, d.y, d.z, now] });
    }
    const data = wet.image.data as Float32Array;
    wetSites.forEach((site, i) => data.set(site.values, 12 * i));
    for (let k = 0; k < wetSites.length * 3; k++) wetVectors[k].fromArray(data, 4 * k);
    wetCount.value = wetSites.length;
    wet.needsUpdate = true;
  }

  return {
    time, debugBind, sites, skinMaterial, interiorMaterial, addTear, addBlood,
    update(dt: number) { time.value += dt; },
    get deep() { return sites.some(s => s.deep); },
    clear() { sites.length = wetSites.length = 0; tearCount.value = wetCount.value = 0; },
  };
}

/** dqBind = bindMatrix * position: the workshop's shared bind space for every skinned shell. */
export function addBindAttribute(mesh: THREE.SkinnedMesh) {
  // Rebuild as float32: meshopt/quantized glTF positions can be normalized int16, which clone() would keep.
  const source = mesh.geometry.getAttribute("position"), v = new THREE.Vector3();
  const attr = new THREE.Float32BufferAttribute(source.count * 3, 3);
  for (let i = 0; i < source.count; i++) attr.setXYZ(i, ...v.fromBufferAttribute(source, i).applyMatrix4(mesh.bindMatrix).toArray());
  mesh.geometry.setAttribute("dqBind", attr);
}
