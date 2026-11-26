// Workshop effects. Blood moves from the posed body into a room-space fluid field.
// The public tool API follows ../wumpus-torture-simulator/src/gore.js
// (MIT © 2026 winchxyz). The daemon geometry and fluid implementation are local.
import * as THREE from 'three';
import { includeInAnatomy } from './skeleton-study.js';
import { createTornJoints } from './torn-joints.js';
import { createTissueFragments } from './tissue-fragments.js';
import { TEAR_EDGE_TINT } from './skin-tears.js';
import { velocityAt } from './physics.js';
import { createSkinBlood } from './skin-blood.js';
import { createSkinBruises } from './skin-bruises.js';
import { createOrganPhysics } from './organ-physics.js';
import { createBloodFluid } from './blood-fluid.js';

const V3 = THREE.Vector3;

// Fluid modes — same names as the wumpus reference.
export const MODES = { BLOOD: 0, ACID: 1, SWEAT: 2, DUST: 3, JUICE: 4 };
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- cel ramp
export function toonGradient(dark, light) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 1;
  const g = c.getContext('2d');
  const steps = [dark, dark, dark, light, light, '#ffffff'];
  for (let i = 0; i < steps.length; i++) {
    g.fillStyle = steps[i];
    g.fillRect((i * 64) / steps.length, 0, Math.ceil(64 / steps.length), 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function canvasTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ---------------------------------------------------------------- textures
function makeDecalAtlas() {
  const cells = 8;
  const CS = 128;
  const c = mkCanvas(CS * cells, CS * 3); // ink / fill / gloss layers
  const layers = ['ink', 'fill', 'gloss'];
  const mulberry = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const blobPts = (rng, n, jitter) => {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const r = 0.5 + (rng() - 0.5) * jitter;
      pts.push([0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r]);
    }
    return pts;
  };
  const paintBlob = (g, rng, cols, spikes) => {
    const pts = blobPts(rng, 9, 0.5);
    g.beginPath();
    g.moveTo(pts[0][0] * CS, pts[0][1] * CS);
    for (let i = 0; i <= pts.length; i++) {
      const a = pts[i % pts.length];
      const b = pts[(i + 1) % pts.length];
      g.quadraticCurveTo(a[0] * CS, a[1] * CS, (a[0] + b[0]) / 2 * CS, (a[1] + b[1]) / 2 * CS);
    }
    g.closePath();
    g.fillStyle = cols.fill;
    g.strokeStyle = cols.ink;
    g.lineWidth = CS * 0.06;
    g.lineJoin = 'round';
    g.fill(); g.stroke();
    for (let i = 0; i < spikes; i++) {
      const a = rng() * TAU;
      const r = 0.45 + rng() * 0.2;
      const x = 0.5 + Math.cos(a) * r;
      const y = 0.5 + Math.sin(a) * r;
      g.beginPath();
      g.arc(x * CS, y * CS, CS * (0.03 + rng() * 0.04), 0, TAU);
      g.fill(); g.stroke();
    }
  };
  const cols = {
    blood: { ink: '#5a0a1c', fill: '#d51a35', hi: '#f6647a' },
    acid: { ink: '#1f4a08', fill: '#8fe61a', hi: '#d6ff7a' },
    juice: { ink: '#7a2038', fill: '#f28aa0', hi: '#ffd0dc' },
    dust: { ink: '#5a3a20', fill: '#e8d3a8', hi: '#fff6e0' },
  };
  const colFor = [cols.blood, cols.blood, cols.blood, cols.blood, cols.acid, cols.acid, cols.juice, cols.dust];
  const gInk = c.getContext('2d');
  c._layers = [];
  for (let li = 0; li < 3; li++) {
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, li * CS);
    for (let i = 0; i < cells; i++) {
      g.save();
      g.translate(i * CS, 0);
      const rng = mulberry(31 + i * 7 + li);
      const cl = colFor[i];
      g.clearRect(0, 0, CS, CS);
      if (li === 0) paintBlob(g, mulberry(31 + i * 7), { ink: cl.ink, fill: cl.ink }, 4);
      else if (li === 1) paintBlob(g, rng, { ink: cl.ink, fill: cl.fill }, 4);
      else {
        g.fillStyle = cl.hi;
        g.beginPath(); g.ellipse(CS * 0.4, CS * 0.38, CS * 0.16, CS * 0.08, -0.6, 0, TAU); g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(CS * 0.34, CS * 0.32, CS * 0.03, 0, TAU); g.fill();
        // drip tail
        g.fillStyle = cl.fill;
        g.beginPath();
        g.moveTo(CS * 0.5, CS * 0.62);
        g.quadraticCurveTo(CS * 0.52, CS * 0.85, CS * 0.5 + rng() * 6, CS * 0.95);
        g.quadraticCurveTo(CS * 0.46, CS * 0.85, CS * 0.48, CS * 0.62);
        g.fill();
      }
      g.restore();
    }
    c._layers.push(g);
  }
  void gInk; void layers;
  const tex = canvasTex(c);
  // Geometry UVs select the atlas cell.
  return { tex, cells };
}

// ---------------------------------------------------------------- init
export function init(game) {
  const blood = createBloodFluid(game);
  const fragments = createTissueFragments(game,blood);
  const tornJoints = createTornJoints(game,blood,fragments.release);
  // wumpus called the visual frame tree `wumpus`; here the frames live on the
  // ragdoll itself (src/daemon.js).
  const W = game.ragdoll;
  const R = game.ragdoll;
  const bruises = createSkinBruises(R);
  const skinBlood = createSkinBlood(R);
  const scene = game.scene;
  const V = (x, y, z) => new V3(x, y, z);
  const goreOn = () => game.settings.gore;
  const skin = toonGradient('#6a4a3a', '#c98f6f');
  const muscle = toonGradient('#5a0f1e', '#e04a5a');
  const organ = toonGradient('#7a1a28', '#f07a8a');

  const atlas = makeDecalAtlas();
  // ---------------------------------------------------------------- materials
  const blendMat = (map, opacity = 1) => new THREE.MeshBasicMaterial({
    map, transparent: true, opacity, depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const glowMat = (map) => new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const cellUV = (geo, cell, layer) => {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      // All FX quads are unit subdivisions. Never remap a pooled quad's already packed UV.
      uv.setXY(i, ((i % 2) + cell) / atlas.cells, (1 - Math.floor(i / 2) + 2 - layer) / 3);
    }
    uv.needsUpdate = true;
  };

  // ---------------------------------------------------------------- pools
  const mkPool = (count, factory) => {
    const items = [];
    for (let i = 0; i < count; i++) items.push(factory(i));
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    scene.add(holder);
    for (const it of items) holder.add(it.mesh ?? it.sprite);
    return {
      holder,
      items,
      live: [],
      add(opts) {
        if (!goreOn()) return null;
        const it = items.find((x) => !x.alive);
        if (!it) return null;
        it.alive = true;
        Object.assign(it, opts);
        (it.mesh ?? it.sprite).visible = true;
        this.live.push(it);
        return it;
      },
      clear() {
        for (const it of this.live) { (it.mesh ?? it.sprite).visible = false; it.alive = false; }
        this.live.length = 0;
      },
    };
  };

  const drops = mkPool(140, () => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.04), blendMat(atlas.tex));
    mesh.visible = false;
    return { mesh, alive: false, p: new V3(), v: new V3(), t: 0, life: 1, size: 1, mode: MODES.BLOOD, cell: 0 };
  });
  const puffs = mkPool(24, () => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), glowMat(atlas.tex));
    mesh.visible = false;
    return { mesh, alive: false, p: new V3(), t: 0, life: 0.5, size: 1, mode: MODES.DUST };
  });
  const glow = mkPool(60, () => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), glowMat(atlas.tex));
    mesh.visible = false;
    return { mesh, alive: false, p: new V3(), t: 0, life: 0.6, size: 1, mode: MODES.BLOOD };
  });

  // decals: world-space quads raycast-projected onto room + body
  const decals = mkPool(90, () => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), blendMat(atlas.tex));
    mesh.visible = false;
    return { mesh, alive: false, p: new V3(), n: new V3(), t: 0, life: 60, size: 1, cell: 0 };
  });
  const stains = mkPool(24, () => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), blendMat(atlas.tex));
    mesh.visible = false;
    return { mesh, alive: false, t: 0, life: 40, cell: 0 };
  });

  // ---------------------------------------------------------------- wounds
  const spurts = [];
  const stumps = new Set();
  const stuck = [];
  const melt = [];

  const _ray = new THREE.Raycaster();
  const bodyTargets = () => {
    const t = [];
    // room only: raycasting the skinned body per drop is slow and its bounds go stale
    if (game.room?.root) t.push(game.room.root);
    return t;
  };

  function surfaceAt(p, dir, maxDist = 0.5) {
    _ray.far = maxDist;
    _ray.set(p.clone().addScaledVector(dir, -maxDist), dir);
    const hits = _ray.intersectObjects(bodyTargets(), true);
    const hit = hits.find((h) => h.object.isMesh && h.object.visible);
    if (hit) return { p: hit.point.clone(), n: hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : dir.clone() };
    return { p: p.clone().addScaledVector(dir, 0.12), n: dir.clone() };
  }
  function bodyCenter() {
    const b = R.anchor?.translation?.();
    return b ? V(b.x, b.y, b.z) : V(0, 0.3, 0);
  }

  function paintDecal(p, n, size, mode, cell) {
    if (!goreOn()) return;
    const d = decals.add({ p: p.clone(), n: n.clone(), t: 0, life: 60, size, cell });
    if (!d) return;
    d.mesh.position.copy(p).addScaledVector(n, 0.002);
    d.mesh.lookAt(p.clone().add(n));
    d.mesh.scale.setScalar(size / .1);
    d.mesh.material.opacity = .95;
    cellUV(d.mesh.geometry, cell ?? modeCell(mode), 1);

  }
  const modeCell = (m) => (m === MODES.ACID ? 4 : m === MODES.JUICE ? 6 : m === MODES.DUST ? 7 : Math.floor(Math.random() * 4));
  const modeRGB = (m) => [0xd51a35, 0x8fe61a, 0xffffff, 0xe8d3a8, 0xf28aa0][m] ?? 0xd51a35;

  function sfx(name, gain = 1) {
    game.audio.play(name === 'slash' ? 'slice' : name === 'squish' ? 'squelch' : name, { gain });
  }

  function addStain(frame, local, cell) {
    if (!goreOn()) return;
    const s = stains.add({ t: 0, life: 40, cell: cell ?? 0 });
    if (!s) return;
    s.mesh.geometry = new THREE.PlaneGeometry(0.12, 0.12);
    cellUV(s.mesh.geometry, cell ?? 0, 1);
    s.mesh.scale.setScalar(rand(1.2, 1.8));
    frame.add(s.mesh);
    s.mesh.position.copy(local);
    s._parent = frame;
    s.onDeath = () => { frame.remove(s.mesh); };
  }

  // ---------------------------------------------------------------- blood
  function bleed(p, n, opts = {}) {
    if (!goreOn()) return;
    const { count = 6, speed = 1, dir = n, mode = MODES.BLOOD } = opts;
    if (mode === MODES.BLOOD || mode === MODES.JUICE) {
      blood.spray(p, dir, { count, speed });
      return;
    }
    for (let i = 0; i < count; i++) {
      const v = V(dir.x, dir.y, dir.z).multiplyScalar(rand(0.8, 2.4) * speed)
        .add(V(rand(-0.4, 0.4), rand(0, 0.6), rand(-0.4, 0.4)));
      drops.add({ p: p.clone(), v, t: 0, life: rand(0.9, 1.6), size: rand(0.8, 1.5), mode, cell: modeCell(mode) });
    }
    const surf = surfaceAt(p, n);
    paintDecal(surf.p, surf.n, rand(0.1, 0.18), mode);
    sfx('squish', 0.5);
  }

  function spurt(p, n, { count = 3, mode = MODES.BLOOD } = {}) {
    if (mode === MODES.BLOOD || mode === MODES.JUICE) {
      blood.spray(p, n, { count, speed: 3 });
      return;
    }
    for (let i = 0; i < count; i++) {
      const d = n.clone().add(V(rand(-0.15, 0.15), rand(0.1, 0.3), rand(-0.15, 0.15))).normalize();
      drops.add({ p: p.clone(), v: d.multiplyScalar(rand(2.4, 3.6)), t: 0, life: rand(1.2, 2), size: rand(1, 2), mode, cell: modeCell(mode) });
    }
    spurts.push({ p: p.clone(), n: n.clone(), t: 0, dur: 0.35, mode });
  }

  let lastHit = null;
  const impactCooldown = new Map();

  function lowerLip(site, frame) {
    const mesh = site.lips;
    // Mount on a rendered flesh-side vertex. The same skinned vertex follows
    // the changing aperture and the reacting body while the outlet is active.
    let geometry, selected;
    const sample=V(0,0,0);
    function findEdge() {
      geometry=mesh.geometry;
      const fold=geometry.getAttribute('dqFold');
      selected=-1;
      if (!fold || !geometry.index) return;
      let lowest=Infinity;
      for (const index of new Set(geometry.index.array)) {
        if (Math.abs(fold.getZ(index)-.46)>.01 || fold.getW(index)>.5) continue;
        mesh.localToWorld(mesh.getVertexPosition(index,sample));
        if (sample.y<lowest) { lowest=sample.y; selected=index; }
      }
    }
    findEdge();
    if (selected<0) return null;
    return out => {
      if (!mesh.parent) return;
      if (mesh.geometry!==geometry) findEdge();
      if (selected<0) return;
      frame.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(selected,out)));
    };
  }

  function wound({ seg, p, n, kind = 'cut', size = 0.16, deep = false, strength = 1, direction, stroke, reach, advance, radius, tearId, triangle }) {
    R.react(seg, kind, strength, p);
    if (!goreOn()) return;
    const frame = W.frames[seg];
    if (!frame) return;
    if (kind === 'bruise' || advance === 0) {
      const surface = R.interior.surface(seg, p, n);
      bruises.deposit(seg, surface, n, size, strength);
      lastHit = {kind:'bruise', seg, layers:['skin'], names:[], stage:0};
      return {stage:0, contacts:[], exit:surface};
    }
    const result = R.interior.impact(seg, p, n, {kind, deep, strength, direction, stroke, reach, radius, advance, tearId, triangle});
    const { stage, exit: surface, contacts } = result;
    if (!stage) return result;
    const blunt = ['crush', 'spin', 'blast'].includes(kind);
    if (blunt) bruises.deposit(seg, surface, n, size*1.25, strength);
    let hasOutlet = false;
    for (const port of contacts) {
      if (port.layer === 'vessel') {
        const outlet = blood.emitter(frame, port.local, port.normal, { ...port, deep: true });
        if (outlet) {
          hasOutlet = true;
          R.interior.bindOutlet(result, outlet);
          R.interior.vessels.rupture(port, outlet);
        }
      }
    }
    const local = frame.worldToLocal(surface.clone());
    const normal = n.clone().transformDirection(frame.matrixWorld.clone().invert());
    const width = R.segs.get(seg).r;
    const stainSize = width * (.49 + .23 * stage) * Math.pow(game.settings.blood.volume, .20);
    skinBlood.deposit(result.tearId, seg, surface, n, stainSize);
    if (stage===1 && ['cut','slice','saw','cleaver','grater','chainsaw'].includes(kind)) {
      shedFromPatch(seg,surface,n,stroke,width*.085,width*.037,'fleck',TEAR_EDGE_TINT);
    }
    blood.spray(surface, n, { seg, kind: 'return', count: 6 + stage * 4, size: .52 + stage * .13, speed: .88 + stage * .53 });
    if (stage >= 2) {
      const puncture = kind === 'puncture' || kind === 'throwing knife';
      const cavity = !puncture && stage===3 && R.interior.cavitySites().find(s=>s.id===result.tearId);
      const follow = cavity ? lowerLip(cavity,frame) : null;
      const mouth = puncture && radius > 0 ? radius :
        Math.min(width*(.23+.09*stage),cavity ? result.aperture.y*.55 : Infinity);
      const flowLocal=local.clone(), flowNormal=normal.clone();
      if (follow) {
        follow(flowLocal);
        const down=V(0,-1,0).transformDirection(frame.matrixWorld.clone().invert());
        down.addScaledVector(normal,-down.dot(normal));
        flowNormal.multiplyScalar(.42).addScaledVector(down,.88).normalize();
      }
      blood.gush(frame, flowLocal, flowNormal, { seg, id:'tear-'+result.tearId, radius:mouth, kind:'supply', follow });
    }
    // Reserve a separate short-lived surface flow for breaks between visible vessels.
    if (!hasOutlet) blood.emitter(frame, local, normal, { seg, kind:'return', skinSite:result.tearId });
    lastHit = { kind, seg, layers: ['skin', ...(stage >= 2 ? ['muscle'] : []), ...new Set(contacts.map(c => c.layer))],
      names: contacts.map(c => c.name), stage };
    sfx(kind === 'acid' ? 'sizzle' : 'squelch', deep ? .86 : .52);
    if (contacts.some(port => port.fractured)) sfx('crack', .65);
    return result;
  }

  function makeStump(seg, proximal = R.parentOf(seg)) {
    if (!goreOn() || stumps.has(seg) || !R.isSevered(seg)) return;
    const ends = R.sections.show(seg);
    if (!ends.length) return;
    stumps.add(seg);
    const owners = [proximal, seg];
    const ports = R.interior.vessels.ports(seg, ends, owners);
    const outlets = new Map();
    for (const port of ports) {
      outlets.set(port, blood.emitter(port.frame, port.local, port.normal, { ...port, sever: true }));
    }
    tornJoints.add(ends,ports,outlets);
    for (const [index, end] of ends.entries()) {
      includeInAnatomy(end.cap);
      const owner = owners[index];
      blood.gush(end.frame, end.local, end.normal, {
        seg: owner, id: 'section-' + seg + '-' + index, radius: end.radius * .67, kind:'supply', sever:true,
      });
      blood.spray(end.frame.localToWorld(end.local.clone()), end.normal.clone().transformDirection(end.frame.matrixWorld),
        { seg: owner, kind: 'return', count: 16, size: .88, speed: 2.2 });
    }
    sfx('gush', .8);
    if (!lastHit || lastHit.seg !== seg) {
      lastHit = {kind:'split', seg, layers:['skin','bone','vessel'], names:[], stage:3};
    }
  }

  const organPhysics = createOrganPhysics(game);
  const organs = organPhysics.organs;

  let bellyOpened = false;
  function openBelly() {
    if (!goreOn()) return;
    const p = R.interior.openTorso();
    if (!p || bellyOpened) return p;
    wound({ seg:'torso', p, n:V(0,1,0).transformDirection(R.frames.torso.matrixWorld), kind:'cut', reach:0 });
    bellyOpened = true;
    return p;
  }

  function pickOrgan(caster) {
    let nearest = null;
    for (const organ of organs) {
      if (organ.dead || !organ.mesh.visible) continue;
      organ.mesh.updateWorldMatrix(true, false);
      const [hit] = caster.intersectObject(organ.mesh, false);
      if (!hit || (nearest && nearest.distance <= hit.distance)) continue;
      nearest = {organ, distance:hit.distance, point:hit.point,
        normal:hit.face.normal.clone().transformDirection(organ.mesh.matrixWorld)};
    }
    return nearest;
  }

  function strikeOrgan(o, point, normal, kind, strength = 1) {
    if (!goreOn() || o.dead || !o.mesh.visible) return;
    const dir = normal.clone().negate();
    const hit = R.interior.impactOrgan(o.mesh, point, dir, strength);
    if (!hit) return;
    organPhysics.strike(o,point,dir,strength);
    lastHit = {kind, seg:o.name, layers:['organ'], names:[o.name], stage:hit.grade};
    if (hit.grade >= 3 && !o.torn) {
      const size = o.radius ?? o.mesh.geometry.boundingSphere.radius;
      shedFromPatch(o.seg,hit.point,normal,null,size*.24,size*.12,'organ',o.mesh.material.color,o.body);
      o.torn=true;
    }
    return hit;
  }

  // Released organs carry the shape and pose they had inside the opening.
  // Holding the grab/grater near an exposed site gives one release per interval.
  let squeezeTime = 0;
  function squeeze(pos, power = 1) {
    if (!goreOn()) return;
    for (const o of organs) {
      if (!o.dead && o.p.distanceTo(pos) < o.radius * 2) {
        if (o.stress < .35) { o.stress += power; return; }
        o.stress = 0;
        const outward = pos.clone().sub(o.p);
        if (outward.lengthSq() < 1e-8) outward.copy(o.normal);
        strikeOrgan(o, pos, outward.normalize(), 'squeeze', .55);
        return;
      }
    }
    squeezeTime += power;
    if (squeezeTime < 0.55) return;
    squeezeTime = 0;
    const o=organPhysics.manualRelease(pos);
    if(o)lastHit={kind:'release',seg:o.seg,layers:['organ'],names:[o.name],stage:3};
  }

  // ---------------------------------------------------------------- bursts
  function burst(p, { n = 10, mode = MODES.BLOOD } = {}) {
    for (let i = 0; i < n; i++) {
      const v = V(rand(-1, 1), rand(0.2, 2), rand(-1, 1)).multiplyScalar(rand(1, 3));
      dropAt(p, { v, size: rand(0.8, 1.6), mode });
    }
    if (mode !== MODES.BLOOD && mode !== MODES.JUICE) glow.add({ p: p.clone(), t: 0, life: 0.5, size: rand(1, 2), mode });
  }
  function puff(p, { mode = MODES.DUST, n = 1 } = {}) {
    for (let i = 0; i < n; i++)
      puffs.add({ p: p.clone().add(V(rand(-0.05, 0.05), rand(0, 0.05), rand(-0.05, 0.05))), t: 0, life: rand(0.4, 0.8), size: rand(0.8, 1.6), mode });
  }
  function shedFromPatch(seg,point,normal,stroke,length,width,source,color,body=R.bodies[seg]) {
    const tangent=stroke?.clone() ?? V(1,0,0);
    tangent.addScaledVector(normal,-tangent.dot(normal));
    if(tangent.lengthSq()<1e-6) tangent.crossVectors(normal,V(0,1,0));
    if(tangent.lengthSq()<1e-6) tangent.set(1,0,0);
    tangent.normalize();
    const velocity = body ? new V3().copy(velocityAt(game.physics.world,body,point)) : new V3();
    velocity.addScaledVector(normal,source==='fleck' ? .46 : .24).addScaledVector(tangent,.36);
    fragments.release({seg,point,velocity,tangent,length,width,source,color});
  }
  function dropAt(p, { v = V(0, 0, 0), mode = MODES.BLOOD, size = 1 } = {}) {
    if (mode === MODES.BLOOD || mode === MODES.JUICE) return blood.drop(p, v, size);
    drops.add({ p: p.clone(), v: v.clone(), t: 0, life: rand(1, 2), size, mode, cell: modeCell(mode) });
  }
  function cleanFX(p, { mode = MODES.DUST, n = 6 } = {}) {
    puff(p, { mode, n });
  }
  function smear(from, to, radius) {
    if (!goreOn()) return;
    const delta = to.clone().sub(from);
    if (!delta.lengthSq()) return;
    blood.smear(from, to, radius);
    gore.pushOrgans(from, delta, radius);
  }
  function stick(rec) {
    stuck.push(rec);
  }
  function meltAdd(p, power = 1) {
    melt.push({ p: p.clone(), t: 0, power });
    puff(p, { mode: MODES.ACID, n: 2 });
    for (let i = 0; i < 4; i++)
      drops.add({ p: p.clone(), v: V(rand(-0.6, 0.6), rand(0.5, 1.6), rand(-0.6, 0.6)), t: 0, life: 1, size: 1, mode: MODES.ACID, cell: 4 });
    void modeRGB;
  }

  // ---------------------------------------------------------------- lifecycle
  function clearAll() {
    drops.clear(); glow.clear(); fragments.clear(); puffs.clear(); decals.clear(); stains.clear();
    tornJoints.clear();
    skinBlood.clear();
    organPhysics.reset();
    spurts.length = 0;
    stuck.length = 0;
    melt.length = 0;
    stumps.clear();
    R.sections.hide();
    R.interior.clear();
    blood.clear();
    lastHit = null;
    impactCooldown.clear();
    bruises.clear();
    bellyOpened = false;
    squeezeTime = 0;
  }

  function bind() { /* fresh scene: nothing persistent to reattach yet */ }

  // ---------------------------------------------------------------- update
  function update(dt) {
    blood.circulation.setPumpDrive(R.interior.pumpDrive);
    tornJoints.update(dt);
    blood.update(dt);
    skinBlood.update(dt / Math.sqrt(game.settings.blood.viscosity));
    R.interior.updateCirculation(blood.circulation, dt);
    const gravity = game.physics.world.gravity.y;
    // drops: gravity + fade, floor splat
    for (let i = drops.live.length - 1; i >= 0; i--) {
      const d = drops.live[i];
      if (!d.t) cellUV(d.mesh.geometry, d.cell, 1);
      d.t += dt;
      d.v.y += gravity * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y <= 0.004) {
        paintDecal(V(d.p.x, 0.003, d.p.z), V(0, 1, 0), Math.min(.3, d.size * .025), d.mode);
        d.t = d.life;
      }
      d.mesh.position.copy(d.p);
      d.mesh.scale.setScalar(Math.min(2, d.size * .34) * (1 - (d.t / d.life) * 0.3));
      d.mesh.quaternion.copy(game.camera.quaternion);
      if (d.t >= d.life) { d.alive = false; d.mesh.visible = false; drops.live.splice(i, 1); }
    }
    for (let i = glow.live.length - 1; i >= 0; i--) {
      const it = glow.live[i];
      if (!it.t) cellUV(it.mesh.geometry, modeCell(it.mode), 1);
      it.t += dt;
      it.mesh.position.copy(it.p);
      it.mesh.scale.setScalar((0.05 + it.t * 0.1) * it.size);
      it.mesh.quaternion.copy(game.camera.quaternion);
      if (it.t >= it.life) { it.alive = false; it.mesh.visible = false; glow.live.splice(i, 1); }
    }
    for (let i = puffs.live.length - 1; i >= 0; i--) {
      const it = puffs.live[i];
      if (!it.t) cellUV(it.mesh.geometry, modeCell(it.mode), 1);
      it.t += dt;
      it.mesh.position.copy(it.p);
      it.mesh.scale.setScalar((0.2 + it.t * 0.6) * it.size);
      it.mesh.quaternion.copy(game.camera.quaternion);
      if (it.t >= it.life) { it.alive = false; it.mesh.visible = false; puffs.live.splice(i, 1); }
    }
    fragments.update(dt);
    for (let i = decals.live.length - 1; i >= 0; i--) {
      const d = decals.live[i];
      d.t += dt;
      if (d.t >= d.life) { d.alive = false; d.mesh.visible = false; decals.live.splice(i, 1); }
    }
    for (let i = stains.live.length - 1; i >= 0; i--) {
      const s = stains.live[i];
      s.t += dt;
      if (s.t >= s.life) { s.alive = false; s.mesh.visible = false; s._parent?.remove(s.mesh); s.onDeath?.(); stains.live.splice(i, 1); }
    }
    // spurts keep shooting along their frame
    for (let i = spurts.length - 1; i >= 0; i--) {
      const s = spurts[i];
      s.t += dt;
      if (s.t > s.dur) spurts.splice(i, 1);
      else bleed(s.p, s.n, { count: 2, speed: 2.4, mode: s.mode });
    }
    organPhysics.update(dt);
    // melted acid trails
    for (let i = melt.length - 1; i >= 0; i--) {
      const m = melt[i];
      m.t += dt;
      if (m.t > 0.4) { paintDecal(m.p, V(0, 1, 0), 0.12, MODES.ACID, 4); melt.splice(i, 1); }
    }

  }

  // Impact damage: hard seg-vs-world hits splat blood at the contact point,
  // like the wumpus reference's floor-impact gore.
  game.physics.onContact(({ a, b, speed, point }) => {
    if (!goreOn() || !a || !b || !point) return;
    const segTag = a.seg ? a : b.seg ? b : null;
    const other = segTag === a ? b : a;
    if (!segTag || (other.kind !== 'floor' && other.kind !== 'wall')) return;
    if (speed < 4 || game.time < (impactCooldown.get(segTag.seg) ?? 0)) return;
    impactCooldown.set(segTag.seg, game.time + .55);
    const p = V(point.x, point.y, point.z);
    const n = R.segNormal(segTag.seg, p);
    wound({seg:segTag.seg, p, n, kind:speed > 10 ? 'crush' : 'bruise', advance:speed > 10 ? 1 : 0, strength:Math.min(1.6, speed / 8)});
    sfx('thud', Math.min(1, speed / 12));
  });

  const gore = {
    init,
    bleed, wound, spurt, openBelly, squeeze, stick, makeStump, pickOrgan, strikeOrgan,
    pressOrgan: organPhysics.press, releaseOrganPress: organPhysics.releasePress,
    circulation: blood.circulation, splitMount: blood.splitMount,
    get lastHit() { return lastHit; },
    get ruptureCount() { return blood.ruptureCount; },
    pushOrgans: organPhysics.push,
    organsVisible(v) { for (const o of organs) o.mesh.visible = v; },
    organProps: organs, dropAt, burst, puff, cleanFX, meltAdd,
    addStain, sfx, surfaceAt, bodyCenter, smear,
    get bellyOpened() { return bellyOpened; },
    get chain() { return organs; },
    stats() {
      const fluid = blood.stats(), debris = fragments.stats();
      return {
        fluid, tissue:tornJoints.stats(), bruises:bruises.count, interior: R.interior.stats(), sections: stumps.size,
        drops: drops.live.length + fluid.drops, glow: glow.live.length, chunks: debris.live, fragments: debris,
        puffs: puffs.live.length, decals: decals.live.length, wounds: R.interior.stats().sites, bloodStains: skinBlood.count,
        organs: organs.length, organPhysics:organPhysics.stats(), spurts: spurts.length, bleeders: fluid.emitters, stars: 0, stuck: stuck.length,
      };
    },
    update,
    clearAll, bind,
    MODES,
    toon: { skin, muscle, organ },
    toonGradient, modeRGB,
    inked: (m) => m,
  };
  game.events.on('blood-settings', blood.setTuning);
  game.events.on('reset', clearAll);
  game.events.on('settings', ({ gore }) => {
    if (gore) return;
    game.onUp({});
    R.melee.reset();
    if ([...R.segs.keys()].some((key) => R.isSevered(key))) game.reset();
    else clearAll();
  });
  return gore;
}
