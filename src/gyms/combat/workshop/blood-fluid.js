// Workshop fluid FX. The graphics coefficients describe the look of this
// fictional material. Particle volume transfers into a closed, level floor
// grid on contact. Both stages use the same world metres as the room.
import * as THREE from 'three';
import { createCirculation, MAX_CHANNEL_TEARS, REGULAR_OUTLET_LIMIT } from './circulation.js';
import { createWoundGush } from './wound-gush.js';
import { normalizeBloodSettings } from './blood-settings.js';
import { velocityAt } from './physics.js';
import { ANATOMY_LAYER } from './skeleton-study.js';

const GRID = 192;
const MAX_DROPS = 384;
const MAX_TRAILS = 64;
const DT = 1 / 60;
const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;

function createFloorFilm(game) {
  const half = game.room.HALF;
  const width = 2 * half / GRID;
  const area = width * width;
  const volume = new Float64Array(GRID * GRID);
  const change = new Float64Array(volume.length);
  const fresh = new Float64Array(volume.length);
  const freshChange = new Float64Array(volume.length);
  const bytes = new Uint8Array(volume.length * 2);
  const texture = new THREE.DataTexture(bytes, GRID, GRID, THREE.RGFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const mat = new THREE.ShaderMaterial({
    uniforms: { film: { value: texture }, roomWidth: { value: 2 * half }, texel: { value: 1 / GRID } },
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec3 worldPoint;
      void main() {
        worldPoint = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPoint, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D film;
      uniform float roomWidth, texel;
      varying vec3 worldPoint;
      float depthAt(vec2 uv) { return texture2D(film, uv).r; }
      void main() {
        vec2 uv = worldPoint.xz / roomWidth + 0.5;
        // Subcell roughness breaks up the smooth contact line of small splashes.
        uv += texel * 0.12 * sin(worldPoint.zx * 83.0 + sin(worldPoint.xz * 51.0));
        vec2 coating = texture2D(film,uv).rg;
        float depth = coating.r, wet = coating.g;
        if (depth < 0.026) discard;
        vec2 grad = vec2(
          depthAt(uv + vec2(texel, 0)) - depthAt(uv - vec2(texel, 0)),
          depthAt(uv + vec2(0, texel)) - depthAt(uv - vec2(0, texel))
        );
        vec3 normal = normalize(vec3(-grad.x * 0.7, 1.0, -grad.y * 0.7));
        vec3 viewDir = normalize(cameraPosition - worldPoint);
        float glancing = pow(1.0 - max(0.0, dot(normal, viewDir)), 4.0);
        vec3 reflection = reflect(-viewDir, normal);
        float skylight = smoothstep(-0.12, 0.5, reflection.y);
        vec3 halfway = normalize(viewDir + normalize(vec3(3.0, 7.0, 6.0)));
        float highlight = pow(max(0.0, dot(normal, halfway)), mix(22.,85.,wet));
        float dense = smoothstep(0.10, 0.78, depth);
        vec3 fresh = mix(vec3(.43,.012,.033),vec3(.057,.002,.012),dense);
        vec3 old = mix(vec3(.105,.020,.013),vec3(.035,.005,.007),dense);
        vec3 liquid = mix(old,fresh,wet);
        liquid += vec3(.29,.30,.34) * (.015 + wet*(.065+.70*glancing))*skylight;
        liquid += vec3(.82,.68,.63) * highlight * (.035+.965*wet);
        gl_FragColor = vec4(liquid, smoothstep(0.026, 0.085, depth));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * half, 2 * half), mat);
  mesh.name = 'Blood floor film';
  mesh.layers.enable(ANATOMY_LAYER);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = (game.room.floor?.position.y ?? game.room.pool?.position.y ?? 0) + 0.0015;
  mesh.visible = false;
  game.scene.add(mesh);

  const cell = (x) => clamp(Math.floor((x + half) / width), 0, GRID - 1);
  const center = (i) => (i + 0.5) * width - half;
  let dirty = false;
  let moving = false;
  let wetCells = 0;
  let ageTicks = 0, ageing = 0;

  function deposit(x, z, amount) {
    const index = cell(z) * GRID + cell(x);
    volume[index] += amount;
    fresh[index] += amount;
    ageing = 60;
    moving = dirty = true;
  }

  // Advect the existing deposit with the moving brush. Accumulate a substep's
  // transfers before applying them so deposited fluid is never swept twice.
  function smear(from, to, radius) {
    const dx = to.x - from.x, dz = to.z - from.z;
    const travel = Math.hypot(dx, dz);
    if (travel < 1e-6 || radius <= 0) return;
    const steps = Math.ceil(travel / (width * .9));
    const sx = dx / steps, sz = dz / steps;
    const shiftX = Math.sign(sx), shiftZ = Math.sign(sz);
    const fx = Math.abs(sx / width), fz = Math.abs(sz / width);
    for (let step = 0; step < steps; step++) {
      const px = from.x + sx * (step + .5), pz = from.z + sz * (step + .5);
      const left = cell(px-radius), right = cell(px+radius), back = cell(pz-radius), front = cell(pz+radius);
      for (let z = back; z <= front; z++) for (let x = left; x <= right; x++) {
        const index = z * GRID + x;
        if (!volume[index]) continue;
        const radial = Math.hypot(center(x)-px, center(z)-pz) / radius;
        if (radial >= 1) continue;
        const amount = volume[index] * .86 * (1 - radial * radial);
        const nextX = clamp(x+shiftX, 0, GRID-1), nextZ = clamp(z+shiftZ, 0, GRID-1);
        const alongX = amount * fx * (1-fz), alongZ = amount * fz * (1-fx), diagonal = amount * fx * fz;
        const ratio = fresh[index] / volume[index];
        change[index] -= alongX + alongZ + diagonal;
        change[z*GRID+nextX] += alongX;
        change[nextZ*GRID+x] += alongZ;
        change[nextZ*GRID+nextX] += diagonal;
        freshChange[index] -= (alongX + alongZ + diagonal) * ratio;
        freshChange[z*GRID+nextX] += alongX * ratio;
        freshChange[nextZ*GRID+x] += alongZ * ratio;
        freshChange[nextZ*GRID+nextX] += diagonal * ratio;
        moving = dirty = true;
      }
      for (let z = Math.max(0,back-1); z <= Math.min(GRID-1,front+1); z++) {
        for (let x = Math.max(0,left-1); x <= Math.min(GRID-1,right+1); x++) {
          const index = z*GRID+x;
          volume[index] += change[index];
          fresh[index] += freshChange[index];
          change[index] = 0;
          freshChange[index] = 0;
        }
      }
    }
  }

  function stats() {
    let floorVolume=0, momentX=0, momentZ=0;
    for (let i=0; i<volume.length; i++) {
      if (!volume[i]) continue;
      floorVolume += volume[i];
      momentX += volume[i] * center(i % GRID);
      momentZ += volume[i] * center(Math.floor(i/GRID));
    }
    return { wetCells, floorVolume, centroidX:floorVolume ? momentX/floorVolume : 0,
      centroidZ:floorVolume ? momentZ/floorVolume : 0 };
  }

  // Equal and opposite face transfers preserve volume. Per-face flow stays
  // below one quarter of the donor's contents even with four dry neighbors.
  // A thin film pins once its relative depth falls below the adhesion threshold.
  let pin = area * 0.000085, mobility = 0.17, substeps = 1;
  function setViscosity(viscosity) {
    // Thin films spread in a few smaller steps. Even the thinnest setting
    // transfers less than a quarter of the donor across each of its faces.
    const flow = Math.min(.68, .17 / Math.sqrt(viscosity));
    substeps = Math.ceil(flow / .24);
    mobility = flow / substeps;
    pin = area * .000085 * Math.sqrt(viscosity);
    if (wetCells > 0) moving = true;
  }
  function transfer(a, b) {
    const difference = volume[a] - volume[b];
    if (Math.abs(difference) <= pin) return;
    const flux = mobility * (difference - Math.sign(difference) * pin);
    change[a] -= flux;
    change[b] += flux;
    const donor = flux > 0 ? a : b;
    const freshFlux = flux * fresh[donor] / volume[donor];
    freshChange[a] -= freshFlux;
    freshChange[b] += freshFlux;
    if (Math.abs(flux) > pin * 0.001) moving = true;
  }

  function advance() {
    if (!moving) return;
    moving = false;
    for (let z = 0; z < GRID; z++) {
      for (let x = 0, i = z * GRID; x < GRID; x++, i++) {
        if (x + 1 < GRID) transfer(i, i + 1);
        if (z + 1 < GRID) transfer(i, i + GRID);
      }
    }
    for (let i = 0; i < volume.length; i++) {
      volume[i] += change[i];
      fresh[i] += freshChange[i];
    }
    change.fill(0); freshChange.fill(0);
    dirty = true;
  }

  function flush() {
    if (!dirty) return;
    wetCells = 0;
    for (let i = 0; i < volume.length; i++) {
      const depth = volume[i] / area;
      bytes[2*i] = Math.min(255, Math.round(255 * Math.sqrt(depth / 0.004)));
      // The surface coat of a deep pool can be rewetted by a fresh, shallow track.
      bytes[2*i+1] = volume[i] > 0 ? Math.round(255 * clamp(fresh[i] / Math.min(volume[i], area*.00036),0,1)) : 0;
      if (bytes[2*i] > 6) wetCells++;
    }
    texture.needsUpdate = true;
    mesh.visible = wetCells > 0;
    dirty = false;
  }

  return {
    deposit, smear, flush, stats, setViscosity,
    step() {
      for (let i = 0; i < substeps && moving; i++) advance();
      if (ageing > 0 && ++ageTicks >= 8) {
        const dt = ageTicks * DT * 2;
        ageing -= dt;
        ageTicks = 0;
        const factor = ageing > 0 ? Math.exp(-dt*.15) : 0;
        for (let i=0;i<fresh.length;i++) fresh[i] *= factor;
        dirty = true;
      }
    },
    clear() {
      volume.fill(0); change.fill(0); fresh.fill(0); freshChange.fill(0); bytes.fill(0);
      texture.needsUpdate = true;
      mesh.visible = dirty = moving = false;
      wetCells = ageTicks = ageing = 0;
    },
  };
}

// Adjacent parcels in a fresh strand share a short-range attraction and a
// viscosity impulse. Volume stands for mass at uniform material density.
// Equal/opposite impulses preserve momentum for unequal parcel sizes.
export function coupleJetPair(a, b, dt, viscosity = 1, coherence = Math.pow(viscosity, .25)) {
  if (!b.alive || a.trail || b.trail || a.age > 0.33 * coherence) return false;
  const dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, dz = b.p.z - a.p.z;
  const length = Math.hypot(dx, dy, dz);
  const radius = a.radius + b.radius;
  const reach = radius * 5.5 * coherence;
  if (length >= reach) return false;
  const weight = 1 - length / reach;
  const damping = 1 - Math.exp(-12 * viscosity * dt * weight);
  const spring = clamp((length - radius * 1.15) * 76 * dt, -0.22, 0.22) * weight / Math.max(length, 1e-7);
  const x = dx * spring + (b.v.x - a.v.x) * damping;
  const y = dy * spring + (b.v.y - a.v.y) * damping;
  const z = dz * spring + (b.v.z - a.v.z) * damping;
  const part = b.volume / (a.volume + b.volume);
  a.v.x += x * part; a.v.y += y * part; a.v.z += z * part;
  b.v.x -= x * (1 - part); b.v.y -= y * (1 - part); b.v.z -= z * (1 - part);
  return true;
}

export function createBloodFluid(game, random = Math.random) {
  const ragdoll = game.ragdoll;
  const circulation = createCirculation(ragdoll);
  const frameSegments = new Map([...ragdoll.segs.keys()].map(key => [ragdoll.frames[key], key]));
  const film = createFloorFilm(game);
  let tuning, jetJitter, coherence, wallMobility;
  function setTuning(values) {
    const next = normalizeBloodSettings({ ...tuning, ...values });
    if (tuning?.viscosity !== next.viscosity) {
      film.setViscosity(next.viscosity);
      coherence = Math.pow(next.viscosity, .25);
      wallMobility = .13 / Math.sqrt(next.viscosity);
    }
    jetJitter = .085 * Math.pow(next.dispersion, 1.6);
    circulation.setTuning(next);
    tuning = next;
  }
  setTuning(game.settings.blood);
  const half = game.room.HALF;
  const gravity = game.physics.world.gravity.y;
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24 });
  const thinRed = new THREE.Color(0xc43149), thickRed = new THREE.Color(0x5c0d21), pigment = new THREE.Color();
  const makeInstances = (name, geometry, count, surface) => {
    const mesh = new THREE.InstancedMesh(geometry, surface, count);
    mesh.name = name;
    mesh.layers.enable(ANATOMY_LAYER);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    game.scene.add(mesh);
    return mesh;
  };
  const beads = makeInstances('Blood droplets', new THREE.SphereGeometry(1, 8, 6), MAX_DROPS, material);
  const strands = makeInstances('Connected blood jets', new THREE.CylinderGeometry(0.85, 1, 1, 7), MAX_DROPS, material);
  for (const mesh of [beads,strands]) {
    mesh.setColorAt(0,thinRed);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }
  const streaks = makeInstances('Blood wall trails', new THREE.SphereGeometry(1, 8, 6), MAX_TRAILS,
    new THREE.MeshStandardMaterial({ color: 0x6c1021, roughness: 0.26 }));
  const drops = [];
  const emitters = [];
  // Two channels on either face of a removed joint. These slots are separate
  // from contact wounds, so previous punctures can never starve a new stump.
  const severOutletLimit = () => 4 * (ragdoll.segs.size - 1);
  const trails = [];
  const pose = new THREE.Object3D();
  const worldOrigin = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const link = new THREE.Vector3();
  let elapsed = 0;
  let ticks = 0;
  let emittedVolume = 0;
  let carriedVolume = 0;
  let filmGeneration = 0;
  let wallHits = 0;

  let pairSteps = 0;
  let strandBreaks = 0;
  let outletCursor = 0;
  const nearestFrame = new THREE.Vector3();
  function nearestSegment(p) {
    let best = 'torso', distance = Infinity;
    for (const [frame, seg] of frameSegments) {
      const d = nearestFrame.setFromMatrixPosition(frame.matrixWorld).distanceToSquared(p);
      if (d < distance) { best = seg; distance = d; }
    }
    return best;
  }

  const parcelVolume = size => (4 * Math.PI / 3) * (0.0125 * clamp(size, 0.28, 3)) ** 3;
  function withdraw(requested, seg, kind, count=1) {
    if (!game.settings.gore || drops.length + count > MAX_DROPS) return 0;
    return circulation.withdraw(seg, kind, requested * circulation.volumeMultiplier);
  }
  function place(p, v, volume) {
    const radius = Math.cbrt(volume * 3 / (4 * Math.PI));
    const d = { p: p.clone(), v: v.clone(), radius, volume, age: 0, alive: true, previous: null, trail: null };
    drops.push(d);
    emittedVolume += volume;
    return d;
  }

  function parcel(p, v, requested, seg, kind) {
    const volume = withdraw(requested, seg, kind);
    return volume ? place(p,v,volume) : null;
  }

  // A torn scrap can carry a wet coating into several points along its skid.
  // Debit that coating once when the scrap leaves its source.
  function carryFilm(seg, requested) {
    if (!game.settings.gore || !ragdoll.segs.has(seg) || !Number.isFinite(requested) || requested <= 0) return null;
    const initial = circulation.withdraw(seg, 'return', requested * circulation.volumeMultiplier);
    if (!initial) return null;
    const generation = filmGeneration;
    let left = initial;
    carriedVolume += initial;
    emittedVolume += initial;
    return (x, z, fraction = 1) => {
      if (!left || generation !== filmGeneration || !Number.isFinite(x + z + fraction)) return 0;
      const amount = Math.min(left, Math.max(0, initial * fraction));
      if (amount > 0) {
        film.deposit(x, z, amount);
        carriedVolume = Math.max(0, carriedVolume - amount);
        left -= amount;
      }
      return amount;
    };
  }

  const gushes = createWoundGush(game, circulation, withdraw, place, MAX_DROPS);

  function drop(p, v, size = 1, { seg, kind = 'supply' } = {}) {
    return parcel(p, v, parcelVolume(size), seg ?? nearestSegment(p), kind);
  }

  function spray(p, normal, { count = 8, speed = 2, size = 1, seg, kind = 'supply' } = {}) {
    const region = seg ?? nearestSegment(p);
    const launchSpeed = speed * Math.sqrt(circulation.pressureMultiplier);
    for (let i = 0; i < Math.min(MAX_DROPS, count); i++) {
      velocity.set(random() - 0.5, random() - 0.32, random() - 0.5)
        .multiplyScalar(.72 * tuning.dispersion).add(normal);
      // Keep the widened spray on the outward side of the struck surface.
      const outward = velocity.dot(normal);
      if (outward < .01) velocity.addScaledVector(normal, .01 - outward);
      velocity.normalize().multiplyScalar(launchSpeed * (.65 + random() * .7));
      if (!parcel(p, velocity, parcelVolume(size * (0.55 + random() * 0.77)), region, kind)) break;
    }
  }

  function emitter(frame, localPoint, localNormal, options = {}) {
    if (!game.settings.gore) return null;
    const { deep = false, sever = false, id = null, outletId = null, kind = deep || sever ? 'supply' : 'return' } = options;
    const seg = options.seg ?? frameSegments.get(frame);
    if (!ragdoll.segs.has(seg)) return null;
    const width = Math.max(0.001, options.radius || ragdoll.segs.get(seg).r * 0.065);
    const scale = clamp(width / (ragdoll.segs.get(seg).r * 0.065), 0.35, 2);
    const opening = scale * (sever ? 1.3 : deep ? 1.05 : 0.55);
    const surfaceBleed = options.skinSite != null;
    let used = 0, channelTears = 0;
    for (let i = emitters.length - 1; i >= 0; i--) {
      const old = emitters[i];
      if (old.stopped) { emitters.splice(i, 1); continue; }
      if (old.sever !== sever || old.surfaceBleed !== surfaceBleed) continue;
      if (surfaceBleed && old.skinSite === options.skinSite) {
        old.age = 0;
        return old.stop;
      }
      used++;
      if (old.seg !== seg || old.kind !== kind) continue;
      if (old.id && !old.sever) channelTears++;
      // Boundary/face keys keep neighboring ends distinct even if they meet
      // the same route. Ordinary punctures merge only around their actual site.
      const same = sever && outletId ? old.outletId === outletId : id && id === old.id &&
        old.point.distanceToSquared(localPoint) < (2.5 * Math.max(old.width, width)) ** 2;
      if (!same) continue;
      if (!sever) old.opening = Math.min(2.5, Math.max(old.opening, opening) * 1.2);
      return old.stop;
    }
    const limit = surfaceBleed ? 20 : sever ? severOutletLimit() : REGULAR_OUTLET_LIMIT;
    if (used >= limit) return null;
    if (id && !sever && channelTears >= MAX_CHANNEL_TEARS) return null;
    const e = { frame, point: localPoint.clone(), normal: localNormal.clone().normalize(), seg, kind, width, id, outletId, sever, opening,
      surfaceBleed, skinSite: options.skinSite,
      duration: id || sever ? Infinity : deep ? 3.3 : 1.5, size: sever ? 1.18 : deep ? 1 : 0.68,
      age: 0, credit: 0, previous: null, stopped: false };
    // The stable handle identifies the exact accepted opening for its visual mark.
    e.stop = Object.assign(() => { e.stopped = true; }, { kind, local:e.point, normal:e.normal, radius:width });
    Object.defineProperties(e.stop, {active:{get:()=>!e.stopped}, frame:{get:()=>e.frame}, seg:{get:()=>e.seg}});
    emitters.push(e);
    return e.stop;
  }

  function feed(e) {
    e.age += DT;
    const pressure = circulation.pressure(e.seg, e.kind);
    if (pressure <= 0) return;
    const head = Math.sqrt(pressure);
    // Square-root discharge links current pressure to jet speed and throughput.
    // Only successful parcel births debit storage. A full pool keeps its fluid
    // inside the circuit and discards excess demand for that tick.
    const size = e.size * (0.72 + 0.36 * head);
    const amount = parcelVolume(size);
    const rate = 0.00068 * e.opening ** 2 * head;
    e.credit = Math.min(e.credit + rate * DT, amount * 8);
    if (e.credit < amount) return;
    if (drops.length >= MAX_DROPS) {
      e.credit = Math.min(e.credit, amount);
      return;
    }
    e.frame.updateWorldMatrix(true, false);
    worldOrigin.copy(e.point).applyMatrix4(e.frame.matrixWorld);
    direction.copy(e.normal).transformDirection(e.frame.matrixWorld);
    // A spinning detached piece carries the outlet sideways even if its
    // centre of mass is stationary. Read its point velocity once per batch.
    const carried = velocityAt(game.physics.world, ragdoll.bodies[e.seg], worldOrigin);
    while (e.credit >= amount) {
      e.credit -= amount;
      velocity.set(random() - 0.5, random() - 0.5, random() - 0.5)
        .multiplyScalar(jetJitter).add(direction).multiplyScalar((e.surfaceBleed ? 2 : 4.1) * head).add(carried);
      const d = parcel(worldOrigin, velocity, amount, e.seg, e.kind);
      if (!d) { e.credit = Math.min(e.credit, amount); break; }
      if (e.previous?.alive && e.previous.age < 0.085) d.previous = e.previous;
      e.previous = d;
    }
  }

  function catchWall(d, axis) {
    d.p[axis] = Math.sign(d.p[axis]) * (half - 0.004);
    d.v.multiplyScalar(0.10);
    d.v[axis] = 0;
    wallHits++;
    // The parcel carries its volume down the wall. Its thin mark persists.
    const trail = { x: d.p.x, z: d.p.z, start: d.p.y, end: d.p.y, axis, width: d.radius };
    if (trails.length >= MAX_TRAILS) trails.shift();
    trails.push(trail);
    d.trail = trail;
    d.previous = null;
  }

  function integrate() {
    circulation.step(DT);
    gushes.step(DT, tuning);
    for (let i = emitters.length - 1; i >= 0; i--) {
      if (emitters[i].stopped || emitters[i].age >= emitters[i].duration) {
        emitters[i].stopped = true;
        emitters.splice(i, 1);
      }
    }
    // Rotate priority if many ruptures compete for the bounded parcel pool.
    for (let i = 0; i < emitters.length; i++) feed(emitters[(i + outletCursor) % emitters.length]);
    outletCursor = (outletCursor + 1) % Math.max(1, emitters.length);
    for (const d of drops) {
      if (!d.previous) continue;
      if (coupleJetPair(d, d.previous, DT, tuning.viscosity, coherence)) pairSteps++;
      else { d.previous = null; strandBreaks++; }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += DT;
      d.v.y += gravity * (d.trail ? wallMobility : 1) * DT;
      d.p.addScaledVector(d.v, DT);
      if (d.p.y <= 0) {
        film.deposit(d.p.x, d.p.z, d.volume);
        if (d.trail) d.trail.end = 0;
        d.alive = false;
        d.previous = null;
        drops.splice(i, 1);
        continue;
      }
      if (d.p.y <= game.room.H) {
        if (Math.abs(d.p.x) >= half) catchWall(d, 'x');
        else if (Math.abs(d.p.z) >= half) catchWall(d, 'z');
      }
      if (d.trail) d.trail.end = Math.min(d.p.y, d.trail.start);
    }
    if (++ticks % 2 === 0) film.step();
  }

  function draw() {
    gushes.draw(drops);
    strands.count = 0;
    beads.count = 0;
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      if (d.sheetVisible) continue;
      const speed = d.v.length();
      pose.position.copy(d.p);
      pose.quaternion.identity();
      if (speed > 0.001) pose.quaternion.setFromUnitVectors(UP, direction.copy(d.v).divideScalar(speed));
      const stretch = 1 + Math.min(1.8, speed * 0.28);
      const r = d.radius / Math.sqrt(stretch);
      pose.scale.set(r, d.radius * stretch, r);
      pose.updateMatrix();
      pigment.copy(thinRed).lerp(thickRed,THREE.MathUtils.smoothstep(r,.004,.028));
      beads.setColorAt(beads.count,pigment);
      beads.setMatrixAt(beads.count++, pose.matrix);

      if (!d.previous?.alive || d.age > 0.24 * coherence) continue;
      link.subVectors(d.previous.p, d.p);
      const length = link.length();
      if (length < d.radius || length > 0.26 * coherence) continue;
      pose.position.addScaledVector(link, 0.5);
      pose.quaternion.setFromUnitVectors(UP, link.divideScalar(length));
      const jetRadius = d.radius * (1 - d.age / (0.30 * coherence));
      pose.scale.set(jetRadius, length, jetRadius);
      pose.updateMatrix();
      pigment.copy(thinRed).lerp(thickRed,THREE.MathUtils.smoothstep(jetRadius,.004,.028));
      strands.setColorAt(strands.count,pigment);
      strands.setMatrixAt(strands.count++, pose.matrix);
    }
    beads.instanceMatrix.needsUpdate = strands.instanceMatrix.needsUpdate = true;
    beads.instanceColor.needsUpdate = strands.instanceColor.needsUpdate = true;
    streaks.count = trails.length;
    pose.quaternion.identity();
    for (let i = 0; i < trails.length; i++) {
      const t = trails[i];
      pose.position.set(t.x, (t.start + t.end) / 2, t.z);
      pose.scale.set(t.axis === 'x' ? 0.001 : t.width, (t.start - t.end) / 2 + t.width,
        t.axis === 'z' ? 0.001 : t.width);
      pose.updateMatrix();
      streaks.setMatrixAt(i, pose.matrix);
    }
    streaks.instanceMatrix.needsUpdate = true;
    film.flush();
  }

  function clear() {
    for (const e of emitters) e.stopped = true;
    drops.length = emitters.length = trails.length = 0;
    beads.count = strands.count = streaks.count = 0;
    elapsed = ticks = emittedVolume = carriedVolume = wallHits = 0;
    filmGeneration++;
    pairSteps = strandBreaks = outletCursor = 0;
    gushes.clear();
    circulation.reset();
    film.clear();
  }

  return {
    drop, spray, emitter, carryFilm, gush: gushes.source, clear, circulation, setTuning,
    splitMount(seg, newSeg, station, newFrame) {
      for (const e of emitters) {
        if (e.seg !== seg || e.point.z <= station) continue;
        e.seg = newSeg;
        e.frame = newFrame;
        e.previous = null;
      }
      gushes.splitMount(seg, newSeg, station, newFrame);
    },
    get ruptureCount() {
      let open = 0;
      for (const e of emitters) if (!e.stopped && e.duration === Infinity) open++;
      return open;
    },
    update(dt) {
      elapsed += Math.min(dt, 0.1);
      while (elapsed >= DT - 1e-10) { integrate(); elapsed -= DT; }
      draw();
    },
    smear(from, to, radius) {
      film.smear(from, to, radius);
      film.flush();
    },
    stats() {
      return {
        ...film.stats(), ...gushes.stats(), circulation: circulation.stats(), pairSteps, strandBreaks, drops: drops.length, emitters: emitters.length, wallHits,
        airVolume: drops.reduce((sum, d) => sum + d.volume, carriedVolume), carriedVolume, emittedVolume,
      };
    },
  };
}
