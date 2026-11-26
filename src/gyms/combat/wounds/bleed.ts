// Blood streams: parcels from wound sites and sever ends, a port of the workshop's emitters, spray and jet strands
// (blood-fluid.js spray/emitter/feed/draw, gore.js's outlet bent toward the floor). One pool serves the whole court;
// each bleeding body may hold an equal share of it, so the last opponent hit still bleeds while the others gush.
// A jet is a chain of parcels: young links are drawn as one tapering strand that necks and breaks into drops, its
// pressure follows the body's heartbeat, and parcels stop at the court's solids (wounds/solids.ts).
import * as THREE from "three/webgpu";
// @ts-expect-error The workshop shares a plain JavaScript fluid module.
import { coupleJetPair } from "../workshop/blood-fluid.js";
import type { V3 } from "../sim";
import { strikeSolid, type SolidHit } from "./solids";

export const PARCEL_LIMIT = 384;
const DT = 1 / 60, GRAVITY = -9.81, JITTER = 0.085, LANDING_BAND = 0.45, MAX_AGE = 4, MAX_CARRY = 5;
/** Heartbeats a second of a bleeding body (about 100 a minute). */
const HEART = 1.65;
/** coupleJetPair's coherence (the workshop's viscosity^0.25 at viscosity 1 is 1): how far apart two linked parcels may
 * drift (5.5 radii x coherence) and how long a link may last (0.33 s x coherence) before the jet breaks. At 1 the jet from
 * a stump jerked about by a falling body broke at birth into short pills. */
const COHERENCE = 2, VISCOSITY = 2;
/** Time constant (s) with which an outlet's emission point follows its anchor. */
const SETTLE = 0.02, CARRY = 0.06;
/** Drawn radius of a jet per parcel radius: a parcel carries a 12.5 mm ball of blood, a jet is a thinner rope. */
const ROPE = 0.55;
/** An outlet within PRESS m of the floor, or within PRESS_FACING m and facing it, is pressed against the floor: it seeps
 * into the pool at SEEP_RATE Hz for at most SEEP s and stops. */
const PRESS = 0.03, PRESS_FACING = 0.09, SEEP = 3, SEEP_RATE = 6;
const UP = new THREE.Vector3(0, 1, 0);
// Arterial blood in the court's light: deep red, darker where it runs thick (linear RGB, the skin blood's range).
const thinRed = new THREE.Color().setRGB(0.15, 0.004, 0.009, THREE.LinearSRGBColorSpace);
const thickRed = new THREE.Color().setRGB(0.04, 0.0012, 0.0035, THREE.LinearSRGBColorSpace), pigment = new THREE.Color();
const pose = new THREE.Object3D(), along = new THREE.Vector3(), link = new THREE.Vector3(), from = new THREE.Vector3();
const at = new THREE.Vector3(), down = new THREE.Vector3(), velocity = new THREE.Vector3(), normal = new THREE.Vector3();
const struck: SolidHit = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, top: false };
/** Parcel volume (m^3) for a size multiplier: a sphere of 12.5 mm x size. */
export const parcelVolume = (size: number) => 4 / 3 * Math.PI * (0.0125 * THREE.MathUtils.clamp(size, 0.28, 3)) ** 3;

/** A body that bleeds: its streams weaken with the blood it has left. */
export interface BleedOwner { bloodRemaining: number }
/** Writes an outlet's world point and outward normal; false once the outlet is gone (reset, healed, cut away). */
export type Anchor = (p: THREE.Vector3, n: THREE.Vector3) => boolean;
/** Where a landing parcel of owner goes: true when taken (the floor film), else the caller's stains take it. */
export type Deposit = (at: THREE.Vector3, ground: number, volume: number, radius: number, owner: BleedOwner) => boolean;
/** A parcel that struck the side of a solid at a point with the face's outward normal. */
export type Splash = (at: THREE.Vector3, normal: THREE.Vector3, volume: number, radius: number) => void;

interface Parcel {
  p: THREE.Vector3; v: THREE.Vector3; radius: number; volume: number; age: number; alive: boolean;
  previous: Parcel | null; trail: null; owner: BleedOwner; ground: number; near: boolean; jet: boolean;
  /** Age at which its strand to the parcel ahead has necked and breaks into drops, and whether that strand was drawn
   * this frame. */
  breaks: number; drawn: boolean;
  /** The outlet id that placed it (NaN for a spray parcel). */
  source: number;
}
interface Emitter {
  owner: BleedOwner; id: number; anchor: Anchor; age: number; life: number; speed: number; bend: number; size: number;
  pulse: number; rate: number;
  /** This frame's outlet point (and the last frame's) and normal, and the outlet's own velocity. */
  at: THREE.Vector3; from: THREE.Vector3; n: THREE.Vector3; carried: THREE.Vector3; primed: boolean; previous: Parcel | null;
  /** Ticks banked toward the next parcel (rate below 60 Hz), seconds pressed against the floor, the floor under the
   * outlet and when it is read next, and whether it lies pressed against the floor now. */
  due: number; pressed: number; ground: number; probe: number; seep: number; flat: boolean;
}
/** life in seconds (Infinity: while the body has blood); speed m/s at full pressure; bend: how far the jet is turned
 * toward the floor (0 = along the outlet normal); size: parcel size multiplier; pulse: how much of its pressure follows
 * the heartbeat (0-1); rate: parcels a second (60: a jet, a few: a drip). */
export interface Outlet { life: number; speed: number; bend: number; size: number; pulse: number; rate: number }

export class BloodStreams {
  readonly parcels: Parcel[] = [];
  readonly emitters: Emitter[] = [];
  /** Parcels placed since the last clear (a jet parcel or a spray parcel), and parcels stopped by a court solid. */
  born = 0;
  struck = 0;
  /** User pressure multiplier (the side panel's Blood pressure). */
  pressure = 1;
  private readonly live = new Map<BleedOwner, number>();
  private readonly beats = new WeakMap<BleedOwner, number>();
  private readonly beads: THREE.InstancedMesh;
  private readonly strands: THREE.InstancedMesh;
  private bank = 0;
  private turn = 0;
  private clock = 0;

  constructor(scene: THREE.Scene, private readonly deposit: Deposit, private readonly splash: Splash, private readonly collision= strikeSolid) {
    // A wet sheen, not a lacquered tube: a rough enough surface spreads the sun's highlight over the rope.
    const material = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0 });
    const instances = (name: string, geometry: THREE.BufferGeometry) => {
      const mesh = new THREE.InstancedMesh(geometry, material, PARCEL_LIMIT);
      mesh.name = name;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Colour must exist before the first compile: added later, WebGPU keeps the colourless pipeline and draws white.
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(PARCEL_LIMIT * 3), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    this.beads = instances("Blood parcels", new THREE.SphereGeometry(1, 8, 6));
    this.strands = instances("Blood jet strands", new THREE.CylinderGeometry(0.8, 1, 1, 7, 1, true));
  }

  /** Start (or, for a known id, refresh) an outlet of owner. */
  emitter(owner: BleedOwner, id: number, anchor: Anchor, outlet: Outlet) {
    let e = this.emitters.find(e => e.owner === owner && e.id === id);
    if (!e) this.emitters.push(e = { owner, id, anchor, age: 0, life: 0, speed: 0, bend: 0, size: 0, pulse: 0, rate: 60, at: new THREE.Vector3(),
      from: new THREE.Vector3(), n: new THREE.Vector3(), carried: new THREE.Vector3(), primed: false, previous: null,
      due: 1, pressed: 0, ground: -Infinity, probe: 0, seep: 0, flat: false });
    Object.assign(e, outlet, { anchor, age: 0 });
  }

  /** End owner's outlet id within seconds (a cut-away piece bleeds out briefly). */
  limit(owner: BleedOwner, id: number, seconds: number) {
    for (const e of this.emitters) if (e.owner === owner && e.id === id) e.life = Math.min(e.life, e.age + seconds);
  }

  /** Bodies that bleed or still have blood in the air. */
  bodies() {
    const bodies = new Set<BleedOwner>();
    for (const [o, n] of this.live) if (n > 0) bodies.add(o);
    for (const e of this.emitters) bodies.add(e.owner);
    return bodies;
  }

  /** A burst out of a fresh wound: a jittered cone on the outward side of n (blood-fluid.js spray). */
  spray(owner: BleedOwner, p: THREE.Vector3, n: THREE.Vector3, count: number, speed: number, size: number) {
    const launch = speed * Math.sqrt(this.pressure), share = this.share(owner);
    for (let i = 0; i < count && this.room(owner, share); i++) {
      velocity.set(Math.random() - 0.5, Math.random() - 0.32, Math.random() - 0.5).multiplyScalar(0.72).add(n);
      const outward = velocity.dot(n);
      if (outward < 0.01) velocity.addScaledVector(n, 0.01 - outward);
      velocity.normalize().multiplyScalar(launch * (0.65 + Math.random() * 0.7));
      this.place(owner, p, velocity, size * (0.55 + Math.random() * 0.77), false);
    }
  }

  /** Live parcels; feeds outlets only while blood effects are on. */
  update(dt: number, floor: (at: V3) => number, feed: boolean) {
    this.clock += dt;
    if (feed && dt > 0) this.track(dt, floor);
    else if (!feed) for (const e of this.emitters) e.primed = false;
    this.bank = Math.min(this.bank + dt, 4 * DT);
    const ticks = Math.floor(this.bank / DT);
    for (let k = 1; k <= ticks; k++) {
      this.bank -= DT;
      if (feed) this.feed(k / ticks);
      this.step(floor);
    }
    this.draw();
    return this.parcels.length;
  }

  release(owner:BleedOwner) {
    for(let i=this.emitters.length-1;i>=0;i--)if(this.emitters[i].owner===owner)this.emitters.splice(i,1);
    this.live.delete(owner);
  }

  clear() {
    for (const d of this.parcels) d.alive = false;
    this.parcels.length = this.emitters.length = 0;
    this.live.clear();
    this.beads.count = this.strands.count = 0;
    this.bank = this.born = this.struck = 0;
  }

  /** A body's fair share of the pool: equal among the bodies that bleed or still have parcels in the air. */
  private share(owner?: BleedOwner) {
    const bodies = this.bodies();
    if (owner) bodies.add(owner);
    return Math.floor(PARCEL_LIMIT / Math.max(1, bodies.size));
  }

  private room(owner: BleedOwner, share: number) {
    return this.parcels.length < PARCEL_LIMIT && (this.live.get(owner) ?? 0) < share;
  }

  private place(owner: BleedOwner, p: THREE.Vector3, v: THREE.Vector3, size: number, jet: boolean, source = NaN) {
    const volume = parcelVolume(size);
    const d: Parcel = { p: p.clone(), v: v.clone(), radius: Math.cbrt(volume * 3 / (4 * Math.PI)), volume, age: 0, alive: true,
      previous: null, trail: null, owner, ground: -Infinity, near: false, jet, breaks: 0.13 + Math.random() * 0.15, drawn: false, source };
    this.parcels.push(d);
    this.live.set(owner, (this.live.get(owner) ?? 0) + 1);
    this.born++;
    return d;
  }

  /** The body's heartbeat, 0-1: a sharp systolic surge and a small second wave, its phase fixed per body. */
  private beat(owner: BleedOwner) {
    let offset = this.beats.get(owner);
    if (offset === undefined) this.beats.set(owner, offset = Math.random());
    const phase = (this.clock * HEART + offset) % 1;
    return Math.exp(-(((phase - 0.1) / 0.075) ** 2)) + 0.3 * Math.exp(-(((phase - 0.38) / 0.07) ** 2));
  }

  /** Once a frame: each outlet's live world point (the body may be walking, falling or cut away) and its velocity, a
   * finite difference over the frame (per tick it alternated between twice the motion and none on uneven frames),
   * smoothed so a limb jolted by the cut does not fling its jet apart. An outlet pressed against the floor seeps into
   * the pool instead and stops. */
  private track(dt: number, floor: (at: V3) => number) {
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i];
      e.age += dt;
      if (e.age > e.life || e.pressed >= SEEP || e.owner.bloodRemaining * this.pressure <= 0 || !e.anchor(at, normal)) { this.emitters.splice(i, 1); continue; }
      // Its direction turns as smoothly as its velocity is averaged.
      if (e.primed) e.n.lerp(normal, 1 - Math.exp(-dt / CARRY)).normalize(); else e.n.copy(normal);
      // The outlet follows its anchor within SETTLE s: a stump shaken by the ragdoll taking over jumped 10-18 cm a
      // frame for its first 0.1 s and flung every parcel off the one before it.
      e.from.copy(e.primed ? e.at : at);
      if (e.primed) e.at.lerp(at, 1 - Math.exp(-dt / SETTLE)); else e.at.copy(at);
      // Its velocity, averaged over CARRY s, is what a parcel inherits: frame to frame the shaken stump alternated
      // between +5 and -5 m/s and pulled every pair of parcels apart a tick after birth.
      if (e.primed) e.carried.lerp(velocity.subVectors(e.at, e.from).divideScalar(dt), 1 - Math.exp(-dt / CARRY)).clampLength(0, MAX_CARRY);
      else e.carried.set(0, 0, 0);
      e.primed = true;
      // The floor under the outlet, read five times a second.
      if ((e.probe -= dt) <= 0) { e.probe = 0.2; e.ground = floor(e.at); }
      const height = e.at.y - e.ground;
      e.flat = height < PRESS || (height < PRESS_FACING && e.n.y < -0.3);
      if (e.flat) {
        e.pressed += dt; e.previous = null;
        if ((e.seep -= dt) <= 0) {
          e.seep = 1 / SEEP_RATE;
          const flow = Math.sqrt(e.owner.bloodRemaining * this.pressure) * (1 - e.pressed / SEEP);
          const volume = parcelVolume(e.size) * flow;
          if (volume > 0) this.deposit(at.set(e.at.x, e.ground, e.at.z), e.ground, volume, Math.cbrt(volume * 3 / (4 * Math.PI)), e.owner);
        }
      }
    }
  }

  /** Every tick each jet places one parcel (a drip fewer), at the point it had reached by then (t: fraction of the
   * frame). At 30 Hz a 4 m/s jet spaced its parcels beyond coupleJetPair's reach and read as a dotted line. */
  private feed(t: number) {
    const count = this.emitters.length, share = this.share();
    this.turn = count ? (this.turn + 1) % count : 0;
    for (let k = 0; k < count; k++) {
      const e = this.emitters[(this.turn + k) % count], pressure = e.owner.bloodRemaining * this.pressure, out = e.n;
      if (e.flat) continue;
      if ((e.due += e.rate * DT) < 1) continue;
      e.due -= 1;
      if (!this.room(e.owner, share)) { e.previous = null; continue; }
      at.lerpVectors(e.from, e.at, t);
      // Bent toward the floor along the surface (gore.js: normal * .42 + downhill * .88).
      down.set(0, -1, 0).addScaledVector(out, out.y);
      const dir = along.copy(out).multiplyScalar(e.bend ? 0.42 : 1).addScaledVector(down, e.bend).normalize();
      // A wound facing the sky (a body on its back) wells over instead of standing up as a fountain.
      const well = e.bend ? 1 - 0.75 * THREE.MathUtils.smoothstep(out.y, 0.45, 0.9) : 1;
      const taper = Number.isFinite(e.life) ? 0.55 + 0.45 * (1 - e.age / e.life) : 1, head = Math.sqrt(pressure) * taper;
      // The heart drives the jet in spurts; as the body runs dry its pressure and its pulse fade together.
      const pulse = e.pulse * Math.min(1, e.owner.bloodRemaining * 1.4), beat = this.beat(e.owner);
      const surge = 1 - 0.6 * pulse + 1.15 * pulse * beat;
      velocity.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(JITTER).add(dir)
        .multiplyScalar(e.speed * head * well * Math.sqrt(Math.max(0.05, surge))).add(e.carried);
      const size = e.size * (0.72 + 0.36 * head) * (0.78 + 0.45 * pulse * beat) * (0.8 + 0.4 * Math.random());
      const d = this.place(e.owner, at, velocity, size, true, e.id);
      if (e.rate >= 30 && e.previous?.alive && e.previous.age < 0.085) d.previous = e.previous;
      e.previous = d;
    }
  }

  /** 60 Hz: jet coupling, gravity, the court's solids and landing. */
  private step(floor: (at: V3) => number) {
    const list = this.parcels;
    for (const d of list) if (d.previous && !coupleJetPair(d, d.previous, DT, VISCOSITY, COHERENCE)) d.previous = null;
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i];
      d.age += DT;
      d.v.y += GRAVITY * DT;
      from.copy(d.p);
      d.p.addScaledVector(d.v, DT);
      // A wall, cover or prop in the way: the top of it is floor, a side takes a splat that runs down it.
      let landed = false, gone = false;
      if (this.collision(from.x, from.y, from.z, d.p.x, d.p.y, d.p.z, struck)) {
        d.p.set(struck.x, struck.y, struck.z);
        this.struck++;
        if (struck.top) { d.ground = struck.y; landed = true; }
        else { if (struck.ny > -0.5) this.splash(d.p, normal.set(struck.nx, struck.ny, struck.nz), d.volume, d.radius); gone = true; }
      } else {
        // The floor is read once at birth (from high above it the ray may miss: 0) and again on entering the band above it.
        if (d.ground === -Infinity) d.ground = floor(d.p);
        if (!d.near && d.v.y < 0 && d.p.y < Math.max(d.ground, 0) + LANDING_BAND) { d.near = true; d.ground = floor(d.p); }
        landed = d.p.y <= d.ground;
      }
      if (!landed && !gone && d.age < MAX_AGE) continue;
      if (landed) this.deposit(d.p, d.ground, d.volume, d.radius, d.owner);
      d.alive = false; d.previous = null;
      this.live.set(d.owner, this.live.get(d.owner)! - 1);
      list[i] = list[list.length - 1]; list.pop();
    }
  }

  /** A young link is a strand of rope that necks as it ages and breaks into drops; a parcel on its own is a drop. */
  private draw() {
    const beads = this.beads, strands = this.strands;
    let b = 0, s = 0;
    for (const d of this.parcels) {
      const linked = !!d.previous?.alive && d.age < d.breaks, rope = d.radius * ROPE * this.neck(d);
      d.drawn = false;
      const speed = d.v.length();
      pose.position.copy(d.p);
      if (linked) {
        // A joint of the rope: round, as thick as the strand.
        pose.quaternion.identity();
        pose.scale.setScalar(rope);
      } else {
        // A free drop, a little drawn out along its flight.
        const stretch = 1 + Math.min(0.6, speed * 0.1), r = d.radius * 0.7 / Math.sqrt(stretch);
        if (speed > 0.001) pose.quaternion.setFromUnitVectors(UP, along.copy(d.v).divideScalar(speed)); else pose.quaternion.identity();
        pose.scale.set(r, d.radius * 0.7 * stretch, r);
      }
      pose.updateMatrix();
      beads.setColorAt(b, pigment.copy(thinRed).lerp(thickRed, THREE.MathUtils.smoothstep(pose.scale.x, 0.003, 0.014)));
      beads.setMatrixAt(b++, pose.matrix);
      if (!linked) continue;
      const ahead = d.previous!;
      link.subVectors(ahead.p, d.p);
      const length = link.length();
      if (length < rope || length > 0.26) continue;
      // The strand runs from this parcel to the one ahead, narrowing toward it (the cylinder's top).
      const width = Math.min(rope, ahead.radius * ROPE * this.neck(ahead));
      pose.position.addScaledVector(link, 0.5);
      pose.quaternion.setFromUnitVectors(UP, link.divideScalar(length));
      pose.scale.set(width, length, width);
      pose.updateMatrix();
      strands.setColorAt(s, pigment.copy(thinRed).lerp(thickRed, THREE.MathUtils.smoothstep(width, 0.003, 0.014)));
      strands.setMatrixAt(s++, pose.matrix);
      d.drawn = true;
    }
    for (const [mesh, used] of [[beads, b], [strands, s]] as const) {
      mesh.count = used;
      if (!used) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  /** How much of a jet parcel's rope is left: it stretches thinner downstream and necks just before it breaks. */
  private neck(d: Parcel) {
    return 1 - 0.3 * Math.min(1, d.age / 0.25) - 0.35 * THREE.MathUtils.smoothstep(d.age, d.breaks * 0.6, d.breaks);
  }
}
