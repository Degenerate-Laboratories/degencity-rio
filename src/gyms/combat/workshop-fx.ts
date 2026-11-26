// Bounded court effects based on the shard, floor stain and ballistic drop
// patterns exercised in the DegenQuest Characters Bloody Mess workshop.
import * as THREE from "three/webgpu";
import type { V3 } from "./sim";
import { BloodStreams } from "./wounds/bleed";
import { FloorFilm } from "./wounds/film";
import { strikeSolid, type SolidHit } from "./wounds/solids";

const dropLimit = 180, debrisLimit = 110, stainLimit = 128, waveLimit = 6;
const tile = new THREE.PlaneGeometry(1, 1);
tile.rotateX(-Math.PI / 2);
const round = new THREE.SphereGeometry(1, 8, 6);
const flashShape = new THREE.SphereGeometry(1, 14, 8);
const pose = new THREE.Object3D();
const color = new THREE.Color();
const empty = new THREE.Matrix4().makeScale(0, 0, 0);
const normal = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const basis = new THREE.Matrix4(), side = new THREE.Vector3(), wall = new THREE.Vector3(), fall = new THREE.Vector3(0, -1, 0);
const struck: SolidHit = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, top: false };
/** Decal tones (linear RGB): fresh drops on the floor, a splat on a wall and the run below it, and a dried pool left
 * where a film patch was lent again (the film's own dried colour, wet 0). */
const FRESH = new THREE.Color().setRGB(0.15, 0.005, 0.012, THREE.LinearSRGBColorSpace);
const SPLAT = new THREE.Color().setRGB(0.12, 0.004, 0.01, THREE.LinearSRGBColorSpace);
const DRIED = new THREE.Color().setRGB(0.06, 0.005, 0.004, THREE.LinearSRGBColorSpace);

interface Particle { at: THREE.Vector3; speed: THREE.Vector3; remaining: number; duration: number; size: number; tone: number; }
/** A decal: on the floor (kind 0), a splat on a wall (1, facing nx, nz) or the run below a splat (2: its splat's index,
 * how far it has run and how far it will). */
interface Stain { x: number; y: number; z: number; width: number; depth: number; turn: number; kind: number; nx: number; nz: number;
  splat: number; run: number; reach: number; }

function pool(count: number): Particle[] {
  return Array.from({ length: count }, () => ({ at: new THREE.Vector3(), speed: new THREE.Vector3(), remaining: 0, duration: 0, size: 0, tone: 0 }));
}

export class WorkshopEffects {
  blood = true;
  pressure = 1;
  active = 0;
  pools = 0;
  private readonly drops = pool(dropLimit);
  private readonly fragments = pool(debrisLimit);
  private readonly waves = pool(waveLimit);
  private readonly bloodMesh: THREE.InstancedMesh;
  private readonly fragmentMesh: THREE.InstancedMesh;
  private readonly flash: THREE.InstancedMesh;
  private readonly stains: THREE.InstancedMesh;
  private readonly stainPools: Stain[] = Array.from({ length: stainLimit }, () => ({ x: 0, y: 0, z: 0, width: 0, depth: 0, turn: 0, kind: 0, nx: 0, nz: 0, splat: -1, run: 0, reach: 0 }));
  /** Wound streams (wounds/bleed.ts); their landing parcels pool in the floor film (wounds/film.ts), or in the floor
   * stains where no film patch is free or level. */
  readonly streams: BloodStreams;
  readonly film: FloorFilm;
  private nextDrop = 0;
  private nextFragment = 0;
  private nextWave = 0;
  private nextStain = 0;
  /** Wall runs still spreading down. */
  private running = 0;
  /** Splats on walls and cover since the last clear. */
  splats = 0;

  /** bodies: the most opponents the court runs at once; the floor film lends one patch more. Blood that flies into a
   * wall, cover or prop stops there: a splat on its side, a stain on its top. */
  constructor(scene: THREE.Scene, bodies: number, private readonly collision = strikeSolid) {
    function group(geo: THREE.BufferGeometry, mat: THREE.Material, capacity: number, tinted = true) {
      const mesh = new THREE.InstancedMesh(geo, mat, capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Colour must exist before the first compile: added later, WebGPU keeps the colourless pipeline and draws white.
      if (tinted) {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    }
    this.bloodMesh = group(round, new THREE.MeshStandardMaterial({ roughness: 0.42 }), dropLimit);
    this.fragmentMesh = group(round, new THREE.MeshBasicMaterial(), debrisLimit);
    this.flash = group(flashShape, new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, opacity: 0.37, depthWrite: false }), waveLimit);
    this.stains = group(tile, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false, map: stainMask() }), stainLimit);
    // The oldest dried pool, once its film slot is needed, is left as a dried stain over its cells (a tile's mask spans
    // about 0.72 of its width).
    this.film = new FloorFilm(scene, (x, z, ground, radius) => this.stain({ at: new THREE.Vector3(x, 0, z), size: (2.8 * radius - 0.08) / 4 } as Particle, ground, DRIED), bodies + 1);
    this.streams = new BloodStreams(scene, (at, ground, volume, radius, owner) => {
      if (!this.film.deposit(at.x, at.z, ground, volume, owner)) this.pool(at, ground, radius);
      return true;
    }, (at, normal, _volume, radius) => this.splat(at, normal, radius),collision);
    this.film.bleeding = () => this.streams.bodies();
  }

  impact(at: V3, dir: V3, blade: boolean, lethal = false) {
    if (!this.blood) return;
    const count = (lethal ? 27 : blade ? 13 : 9) * this.pressure;
    for (let i = 0; i < count; i++) {
      const p = this.drops[this.nextDrop++ % dropLimit];
      p.at.set(at.x, at.y, at.z);
      // An outward cone along dir; a downward dir (bleeding) falls.
      const out = 1.2 + Math.random() * 1.2;
      p.speed.set(dir.x * out + (Math.random() - 0.5) * 1.2, dir.y * 2 + 0.3 + Math.random() * 0.9, dir.z * out + (Math.random() - 0.5) * 1.2);
      p.remaining = p.duration = 0.45 + Math.random() * 0.55;
      // Drops of blood, not balls: the lethal burst's largest are 2-3 cm, in the streams' deep red.
      p.size = (lethal && i % 5 === 0 ? 0.022 : 0.011) * (0.5 + Math.random());
      p.tone = i % 3 ? 0x7a0e1c : 0x4a0811;
    }
  }

  blast(at: V3) {
    const wave = this.waves[this.nextWave++ % waveLimit];
    wave.at.set(at.x, at.y, at.z); wave.duration = wave.remaining = 0.23; wave.size = 0.42; wave.tone = 0xffa441;
    for (let i = 0; i < 33; i++) {
      const p = this.fragments[this.nextFragment++ % debrisLimit];
      const y = (i + 1) / 34, azimuth = i * 2.39996323, radius = Math.sqrt(1 - y * y);
      normal.set(radius * Math.cos(azimuth), y, radius * Math.sin(azimuth));
      p.at.copy(wave.at).addScaledVector(normal, 0.08);
      p.speed.copy(normal).multiplyScalar(2.7 + Math.random() * 7);
      p.duration = p.remaining = 0.18 + Math.random() * 0.62;
      p.size = 0.025 + Math.random() * 0.08;
      p.tone = i % 3 === 0 ? 0xe36c2e : i % 3 === 1 ? 0xffd486 : 0x53453c;
    }
  }

  clear() {
    for (const list of [this.drops, this.fragments, this.waves]) for (const p of list) p.remaining = 0;
    for (const mesh of [this.bloodMesh, this.fragmentMesh, this.flash, this.stains]) mesh.count = 0;
    this.nextDrop = this.nextFragment = this.nextWave = this.nextStain = this.active = this.pools = this.running = this.splats = 0;
    this.streams.clear();
    this.film.clear();
  }

  /** Boot: draw the film patches so their pipeline is built before Play. */
  warm(on: boolean) {
    this.film.warm(on);
  }

  update(dt: number, floor: (at: V3) => number) {
    this.active = this.advance(this.drops, this.bloodMesh, dt, 9, (p) => {
      // The step just taken, against the court's solids.
      if (this.collision(p.at.x - p.speed.x * dt, p.at.y - p.speed.y * dt, p.at.z - p.speed.z * dt, p.at.x, p.at.y, p.at.z, struck)) {
        p.at.set(struck.x, struck.y, struck.z);
        if (struck.top) this.stain(p, struck.y, FRESH);
        else if (struck.ny > -0.5) this.splat(p.at, wall.set(struck.nx, struck.ny, struck.nz), p.size);
        p.remaining = 0;
        return;
      }
      if (p.speed.y >= 0) return;
      const ground = floor(p.at);
      if (p.at.y > ground) return;
      this.stain(p, ground, FRESH);
      p.remaining = 0;
    }) + this.advance(this.fragments, this.fragmentMesh, dt, 7) + this.advance(this.waves, this.flash, dt, 0);
    if (this.running) this.runDown(dt);
    this.film.update(dt, floor);
    this.streams.pressure = this.pressure;
    this.active += this.streams.update(dt, floor, this.blood);
  }

  private stain(p: Particle, ground: number, tone: THREE.Color) {
    const index = this.claim();
    Object.assign(this.stainPools[index], { x: p.at.x, y: ground + 0.013 + index * 0.00004, z: p.at.z, width: 0.08 + p.size * 4, depth: 0.07 + p.size * 3.2, turn: Math.random() * Math.PI, kind: 0 });
    this.stains.setColorAt(index, tone);
    this.place(index);
  }

  /** The next decal slot, the oldest given up first. */
  private claim() {
    const index = this.nextStain++ % stainLimit, old = this.stainPools[index];
    if (old.kind === 2 && old.run < old.reach) this.running--;
    old.kind = 0;
    this.pools = this.stains.count = Math.min(stainLimit, this.nextStain);
    this.stains.instanceColor!.needsUpdate = true;
    return index;
  }

  /** Blood that struck the side of a solid at a point (normal: the face's outward normal; size: the drop's radius): a
   * splat there and a run below it that creeps a few centimetres down the face and stops. A splat already near it on
   * the same face grows and runs further instead. */
  private splat(at: THREE.Vector3, normal: THREE.Vector3, size: number) {
    const l = Math.hypot(normal.x, normal.z);
    if (l < 0.5) return;
    const nx = normal.x / l, nz = normal.z / l;
    this.splats++;
    for (let k = 1; k <= Math.min(16, this.stains.count); k++) {
      const index = (this.nextStain - k + stainLimit) % stainLimit, s = this.stainPools[index];
      if (s.kind !== 1 || s.nx * nx + s.nz * nz < 0.9 || Math.hypot(at.x - s.x, at.y - s.y, at.z - s.z) > 0.5 * s.width + 0.02) continue;
      s.width = Math.min(0.34, s.width + size * 0.6);
      s.depth = s.width * 0.8;
      this.place(index);
      const run = this.stainPools[s.splat];
      if (run?.kind === 2 && run.splat === index) {
        if (run.run >= run.reach) this.running++;
        run.reach = Math.min(0.42, run.reach + size * 1.6);
        run.width = s.width * 0.3;
      }
      return;
    }
    const index = this.claim(), s = this.stainPools[index];
    Object.assign(s, { x: at.x + nx * 0.004, y: at.y, z: at.z + nz * 0.004, width: 0.035 + size * 3, turn: 0, kind: 1, nx, nz });
    s.depth = s.width * 0.8;
    this.stains.setColorAt(index, SPLAT);
    this.place(index);
    const below = this.claim(), run = this.stainPools[below];
    Object.assign(run, { x: s.x + nx * 0.001, y: s.y, z: s.z + nz * 0.001, width: s.width * 0.3, depth: 0, turn: 0, kind: 2, nx, nz,
      splat: index, run: 0, reach: 0.03 + size * 5 });
    s.splat = below;
    this.stains.setColorAt(below, SPLAT);
    this.running++;
    this.place(below);
  }

  /** Wall runs creep down, slowing as they near their length. */
  private runDown(dt: number) {
    for (let index = 0; index < Math.min(stainLimit, this.nextStain); index++) {
      const s = this.stainPools[index];
      if (s.kind !== 2 || s.run >= s.reach) continue;
      s.run = Math.min(s.reach, s.run + dt * (0.03 + 0.25 * (1 - s.run / s.reach)));
      if (s.run >= s.reach) this.running--;
      this.place(index);
    }
  }

  /** A stream parcel on the floor spreads a recent stain it lands in, so a stream pools rather than cycling the tiles. */
  private pool(at: THREE.Vector3, ground: number, radius: number) {
    for (let k = 1; k <= Math.min(12, this.stains.count); k++) {
      const index = (this.nextStain - k + stainLimit) % stainLimit, s = this.stainPools[index];
      if (s.kind !== 0 || Math.abs(s.y - ground) > 0.05 || Math.hypot(at.x - s.x, at.z - s.z) > 0.4 * Math.max(s.width, s.depth)) continue;
      s.width = Math.min(0.7, s.width + radius * 0.5);
      s.depth = Math.min(0.6, s.depth + radius * 0.4);
      this.place(index);
      return;
    }
    this.stain({ at, size: radius * 0.6 } as Particle, ground, FRESH);
  }

  private place(index: number) {
    const s = this.stainPools[index];
    if (s.kind) {
      // On a wall: the tile's x along the face, its normal out of the face, its depth running down it.
      side.set(s.nz, 0, -s.nx);
      wall.set(s.nx, 0, s.nz);
      const length = s.kind === 2 ? s.run : s.depth, drop = s.kind === 2 ? s.run / 2 : 0;
      basis.makeBasis(side.multiplyScalar(s.width), wall, fall.set(0, -1, 0).multiplyScalar(Math.max(length, 1e-4)));
      basis.setPosition(s.x, s.y - drop, s.z);
      this.stains.setMatrixAt(index, basis);
    } else {
      pose.position.set(s.x, s.y, s.z);
      pose.rotation.set(0, s.turn, 0);
      pose.scale.set(s.width, 1, s.depth);
      pose.updateMatrix();
      this.stains.setMatrixAt(index, pose.matrix);
    }
    this.stains.instanceMatrix.needsUpdate = true;
  }

  private advance(particles: Particle[], mesh: THREE.InstancedMesh, dt: number, gravity: number, collide?: (particle: Particle) => void) {
    let used = 0;
    for (const p of particles) {
      if (p.remaining <= 0) continue;
      p.remaining -= dt;
      p.speed.y -= gravity * dt;
      p.at.addScaledVector(p.speed, dt);
      collide?.(p);
      if (p.remaining <= 0) continue;
      pose.position.copy(p.at);
      pose.rotation.set(0, 0, 0);
      const ratio = p.remaining / p.duration;
      pose.scale.setScalar(p.size * (gravity ? Math.min(1, ratio * 3) : 1 + (1 - ratio) * 3));
      if (mesh === this.bloodMesh) {
        // Drops stretch along their velocity.
        const speed = p.speed.length(), k = 1 + Math.min(1.8, 0.28 * speed), s = pose.scale.x;
        if (speed > 1e-6) pose.quaternion.setFromUnitVectors(up, normal.copy(p.speed).divideScalar(speed));
        pose.scale.set(s / Math.sqrt(k), s * k, s / Math.sqrt(k));
      }
      pose.updateMatrix();
      mesh.setMatrixAt(used, pose.matrix);
      mesh.setColorAt(used++, color.setHex(p.tone));
    }
    if (mesh.count > used) for (let i = used; i < mesh.count; i++) mesh.setMatrixAt(i, empty);
    mesh.count = used;
    if (used) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
    return used;
  }
}

function stainMask() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  // Solid to its ragged rim with a narrow soft edge, so a stain reads as blood on the floor rather than a shadow.
  const fill = ctx.createRadialGradient(32, 32, 6, 32, 32, 32);
  fill.addColorStop(0, "#fff"); fill.addColorStop(0.72, "#fff"); fill.addColorStop(1, "#fff0");
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const angle = i * Math.PI * 2 / 26, r = 23 + 6 * Math.sin(i * 3.6);
    ctx.lineTo(32 + Math.cos(angle) * r, 32 + Math.sin(angle) * r);
  }
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}
