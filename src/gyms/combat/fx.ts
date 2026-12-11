// Shot feedback: muzzle flash and light, tracer streaks, surface impacts, bullet marks and ejected brass.
// Everything is pooled, so a long fight never allocates or changes the material set.
import * as THREE from "three/webgpu";
import type { Surface } from "./court";
import type { CombatSim, V3 } from "./sim";

function paint(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const soft = paint(64, (ctx, s) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(0.45, "rgba(255,255,255,0.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
});
const flare = paint(128, (ctx, s) => {
  ctx.translate(s / 2, s / 2);
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, s / 2);
  core.addColorStop(0, "rgba(255,250,225,1)"); core.addColorStop(0.2, "rgba(255,196,96,0.85)"); core.addColorStop(0.55, "rgba(255,120,30,0.2)"); core.addColorStop(1, "rgba(255,90,0,0)");
  ctx.fillStyle = core; ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 7; i++) {
    ctx.rotate(Math.PI * 2 / 7 + 0.35);
    const spike = ctx.createLinearGradient(0, 0, s * 0.48, 0);
    spike.addColorStop(0, "rgba(255,235,180,0.9)"); spike.addColorStop(1, "rgba(255,140,40,0)");
    ctx.fillStyle = spike;
    ctx.beginPath(); ctx.moveTo(0, -s * 0.035); ctx.lineTo(s * (0.3 + 0.18 * ((i * 7) % 3) / 2), 0); ctx.lineTo(0, s * 0.035); ctx.fill();
  }
});
const hole = paint(128, (ctx, s) => {
  ctx.translate(s / 2, s / 2);
  const chip = ctx.createRadialGradient(0, 0, s * 0.08, 0, 0, s * 0.48);
  chip.addColorStop(0, "rgba(26,22,20,0.95)"); chip.addColorStop(0.3, "rgba(60,54,50,0.7)"); chip.addColorStop(0.62, "rgba(190,180,168,0.35)"); chip.addColorStop(1, "rgba(200,190,180,0)");
  ctx.fillStyle = chip;
  ctx.beginPath();
  for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2, r = s * (0.36 + 0.11 * Math.sin(i * 2.7) * Math.cos(i * 1.3)); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.fill();
  ctx.fillStyle = "rgba(8,7,6,1)"; ctx.beginPath(); ctx.arc(0, 0, s * 0.085, 0, Math.PI * 2); ctx.fill();
});

const dustTint: Record<Surface, number> = { concrete: 0xbdb6aa, plaster: 0xdcd2c2, tile: 0xcfc6ba, brick: 0xb07a5c, wood: 0xb99a72, metal: 0x8f8f8f, body: 0x8c8478 };
const markSize: Record<Surface, [number, number]> = { concrete: [0.07, 0.11], plaster: [0.08, 0.13], tile: [0.07, 0.1], brick: [0.07, 0.11], wood: [0.05, 0.08], metal: [0.04, 0.06], body: [0, 0] };
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), s3 = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);
const tint = new THREE.Color();
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

interface Puff { sprite: THREE.Sprite; life: number; span: number; grow: number; drift: THREE.Vector3; peak: number; }
interface Chip { at: THREE.Vector3; vel: THREE.Vector3; life: number; span: number; size: number; spin: number; }
interface Streak { mesh: THREE.Mesh; from: THREE.Vector3; dir: THREE.Vector3; reach: number; travelled: number; }

export class Effects {
  /** Called when a casing strikes the ground, with its position and how hard it landed. */
  onClink: ((at: THREE.Vector3, speed: number) => void) | undefined;
  private readonly puffs: Puff[] = [];
  private readonly chips: Chip[] = [];
  private readonly streaks: Streak[] = [];
  private readonly chipMesh: THREE.InstancedMesh;
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparks: Chip[] = [];
  private readonly marks: THREE.InstancedMesh;
  private readonly brass: THREE.InstancedMesh;
  private readonly magazine: THREE.Mesh;
  private readonly flashes: { sprite: THREE.Sprite; light: THREE.PointLight; life: number; power: number }[];
  private readonly worldFlashes: { sprite: THREE.Sprite; life: number }[];
  private nextFlash = 0;
  private readonly fall: number[] = [];
  private nextPuff = 0; private nextChip = 0; private nextSpark = 0; private nextMark = 0; private nextStreak = 0;

  constructor(scene: THREE.Scene, lights: THREE.PointLight[]) {
    for (let i = 0; i < 28; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, opacity: 0 }));
      sprite.visible = false;
      scene.add(sprite);
      this.puffs.push({ sprite, life: 0, span: 1, grow: 1, drift: new THREE.Vector3(), peak: 0.5 });
    }
    const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      for (let i = 0; i < count; i++) { mesh.setMatrixAt(i, hidden); mesh.setColorAt(i, tint.set(0xffffff)); }
      scene.add(mesh);
      return mesh;
    };
    this.chipMesh = instanced(new THREE.BoxGeometry(1, 0.6, 0.8), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 64);
    this.chipMesh.castShadow = true;
    this.sparkMesh = instanced(new THREE.BoxGeometry(0.008, 0.008, 1), new THREE.MeshBasicMaterial({ color: 0xffd9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }), 48);
    this.marks = instanced(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({
      map: hole, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }), 96);
    this.marks.receiveShadow = true;
    this.brass = instanced(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 8), new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 1, roughness: 0.32 }), 12);
    this.brass.castShadow = true;
    this.magazine = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.04), new THREE.MeshStandardMaterial({ color: 0x1c1d1f, metalness: 0.8, roughness: 0.45 }));
    this.magazine.castShadow = true;
    this.magazine.visible = false;
    scene.add(this.magazine);
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 1), new THREE.MeshBasicMaterial({ color: 0xffe2a8, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6 }));
      mesh.visible = false; mesh.frustumCulled = false;
      scene.add(mesh);
      this.streaks.push({ mesh, from: new THREE.Vector3(), dir: new THREE.Vector3(), reach: 0, travelled: 0 });
    }
    const flashInk = new THREE.SpriteMaterial({ map: flare, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.worldFlashes = Array.from({ length: 4 }, () => {
      const sprite = new THREE.Sprite(flashInk);
      sprite.scale.setScalar(0.67); sprite.visible = false;
      scene.add(sprite);
      return { sprite, life: 0 };
    });
    // Flash 0 rides the first-person rig, 1 the opponent's pistol and 2 the player's own body in the shoulder view.
    this.flashes = [lights[0], lights[1], lights[0]].map(light => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flare, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false }));
      sprite.visible = false;
      return { sprite, light, life: 0, power: 0 };
    });
  }

  /** Mounts a flash on a muzzle node. The player's lives on the scaled rig and the opponent's on its pistol. */
  mountFlash(index: number, muzzle: THREE.Object3D, size: number) {
    const flash = this.flashes[index];
    muzzle.add(flash.sprite);
    flash.sprite.scale.setScalar(size);
  }

  flash(index: number, at: THREE.Vector3, power: number) {
    const flash = this.flashes[index];
    flash.life = 0.05; flash.power = power;
    flash.sprite.visible = true;
    flash.sprite.material.rotation = Math.random() * Math.PI * 2;
    flash.light.position.copy(at);
    flash.light.intensity = power;
  }

  worldFlash(at: V3) {
    const flash = this.worldFlashes[this.nextFlash++ % this.worldFlashes.length];
    flash.sprite.position.set(at.x, at.y, at.z);
    flash.sprite.visible = true;
    flash.life = 0.06;
  }

  tracer(from: V3, to: V3, strong: boolean) {
    const streak = this.streaks[this.nextStreak++ % this.streaks.length];
    streak.from.set(from.x, from.y, from.z);
    streak.dir.set(to.x, to.y, to.z).sub(streak.from);
    streak.reach = streak.dir.length();
    if (streak.reach < 1.2) return;
    streak.dir.normalize();
    streak.travelled = 0.6;
    (streak.mesh.material as THREE.MeshBasicMaterial).opacity = strong ? 0.9 : 0.4;
    streak.mesh.visible = true;
  }

  impact(at: V3, normal: V3, surface: Surface, scale = 1) {
    const point = v.set(at.x, at.y, at.z), out = v2.set(normal.x, normal.y, normal.z);
    const body = surface === "body", metal = surface === "metal";
    for (let i = 0; i < (metal ? 1 : body ? 0 : 3); i++) {
      const puff = this.puffs[this.nextPuff++ % this.puffs.length];
      puff.life = puff.span = 0.5 + Math.random() * 0.45; puff.grow = scale * (body ? 0.45 : 0.75 + Math.random() * 0.5); puff.peak = body ? 0.5 : 0.42;
      puff.sprite.position.copy(point).addScaledVector(out, 0.04);
      puff.drift.copy(out).multiplyScalar(0.5 + Math.random() * 0.9).add(s3.set(Math.random() - 0.5, Math.random() * 0.5 + 0.15, Math.random() - 0.5).multiplyScalar(0.5));
      puff.sprite.material.color.setHex(dustTint[surface]);
      puff.sprite.scale.setScalar(0.08);
      puff.sprite.visible = true;
    }
    const spray = (pool: Chip[], next: number, count: number, speed: number, span: number, size: number) => {
      for (let i = 0; i < count; i++) {
        const chip = pool[(next + i) % pool.length] ??= { at: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, span: 1, size: 0, spin: 0 };
        chip.at.copy(point);
        chip.vel.copy(out).multiplyScalar(0.6 + Math.random()).add(s3.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(1.4)).multiplyScalar(speed);
        chip.life = chip.span = span * (0.6 + Math.random() * 0.6); chip.size = scale * size * (0.6 + Math.random() * 0.8); chip.spin = Math.random() * 20;
      }
    };
    if (metal) {
      this.sparks.length = 48; spray(this.sparks, this.nextSpark, 8 + Math.floor(Math.random() * 5), 5.5, 0.22, 1);
      this.nextSpark += 13;
    } else if (!body) {
      this.chips.length = 64; spray(this.chips, this.nextChip, surface === "wood" ? 7 : 5, 2.4, 0.7, surface === "wood" ? 0.016 : 0.012);
      for (let i = 0; i < 7; i++) this.chipMesh.setColorAt((this.nextChip + i) % 64, tint.setHex(dustTint[surface]).multiplyScalar(0.8));
      this.chipMesh.instanceColor!.needsUpdate = true;
      this.nextChip += 7;
    }
    const [small, large] = markSize[surface];
    if (large) {
      // Marks sit a few millimetres proud of the surface and overwrite the oldest when the pool is full.
      const size = scale * (small + Math.random() * (large - small));
      q.setFromUnitVectors(zAxis, out).multiply(new THREE.Quaternion().setFromAxisAngle(zAxis, Math.random() * Math.PI * 2));
      this.marks.setMatrixAt(this.nextMark, m.compose(point.clone().addScaledVector(out, 0.005), q, s3.set(size, size, 1)));
      this.marks.setColorAt(this.nextMark, tint.setHex(metal ? 0x9aa0a6 : surface === "wood" ? 0xc9a57a : 0xffffff));
      this.marks.instanceMatrix.needsUpdate = true; this.marks.instanceColor!.needsUpdate = true;
      this.nextMark = (this.nextMark + 1) % 96;
    }
  }

  /** Boot draws a muzzle flash, a dust puff and a tracer wherever they are, so the first shot compiles no pipeline. */
  warm(on: boolean) {
    for (const sprite of [...this.flashes.map(flash => flash.sprite), this.puffs[0].sprite]) { sprite.visible = on; sprite.frustumCulled = !on; }
    this.streaks[0].mesh.visible = on;
  }

  clear() {
    for (let i = 0; i < 96; i++) this.marks.setMatrixAt(i, hidden);
    this.marks.instanceMatrix.needsUpdate = true;
    for (const puff of this.puffs) { puff.life = 0; puff.sprite.visible = false; }
    for (const chip of [...this.chips, ...this.sparks]) if (chip) chip.life = 0;
    for (const streak of this.streaks) streak.mesh.visible = false;
    for (const flash of this.worldFlashes) { flash.life = 0; flash.sprite.visible = false; }
    this.fall.length = 0;
  }

  update(dt: number, sim: CombatSim, alpha: number) {
    for (const flash of this.worldFlashes) {
      if (flash.life > 0 && (flash.life -= dt) <= 0) flash.sprite.visible = false;
    }
    for (const flash of this.flashes) {
      if (flash.life <= 0) continue;
      flash.life -= dt;
      flash.light.intensity = flash.power * Math.max(0, flash.life / 0.05);
      if (flash.life <= 0) { flash.sprite.visible = false; flash.light.intensity = 0; }
    }
    for (const puff of this.puffs) {
      if (puff.life <= 0) continue;
      puff.life -= dt;
      const t = 1 - puff.life / puff.span;
      puff.sprite.position.addScaledVector(puff.drift, dt);
      puff.drift.multiplyScalar(Math.exp(-3.5 * dt));
      puff.sprite.scale.setScalar(0.08 + puff.grow * (1 - (1 - t) ** 2));
      puff.sprite.material.opacity = puff.peak * Math.min(1, t * 12) * (1 - t) ** 1.4;
      if (puff.life <= 0) puff.sprite.visible = false;
    }
    const fly = (pool: Chip[], mesh: THREE.InstancedMesh, gravity: number, stretch: boolean) => {
      let live = false;
      for (const [i, chip] of pool.entries()) {
        if (!chip || chip.life <= 0) continue;
        live = true;
        chip.life -= dt;
        chip.vel.y -= gravity * dt;
        chip.at.addScaledVector(chip.vel, dt);
        if (chip.life <= 0) { mesh.setMatrixAt(i, hidden); continue; }
        const fade = Math.min(1, chip.life / chip.span * 2.5);
        if (stretch) q.setFromUnitVectors(zAxis, v.copy(chip.vel).normalize());
        else q.setFromAxisAngle(v.set(0.6, 0.5, 0.62).normalize(), chip.spin * chip.life);
        mesh.setMatrixAt(i, m.compose(chip.at, q, stretch ? s3.set(fade, fade, 0.03 + chip.vel.length() * 0.012) : s3.setScalar(chip.size * fade)));
      }
      if (live) mesh.instanceMatrix.needsUpdate = true;
    };
    fly(this.chips, this.chipMesh, 9.81, false);
    fly(this.sparks, this.sparkMesh, 6, true);
    for (const streak of this.streaks) {
      if (!streak.mesh.visible) continue;
      // The streak leaves the muzzle at pistol velocity and is gone in a few frames.
      const length = Math.min(9, streak.reach - streak.travelled);
      if (length <= 0.2) { streak.mesh.visible = false; continue; }
      streak.mesh.position.copy(streak.from).addScaledVector(streak.dir, streak.travelled + length / 2);
      streak.mesh.quaternion.setFromUnitVectors(zAxis, streak.dir);
      streak.mesh.scale.set(1, 1, length);
      streak.travelled += 380 * dt;
    }
    let shown = false;
    for (const [i, debris] of sim.debris.entries()) {
      if (!debris.live) continue;
      const a = debris.prev, b = debris.now;
      v.set(a[0], a[1], a[2]).lerp(v2.set(b[0], b[1], b[2]), alpha);
      q.set(a[3], a[4], a[5], a[6]).slerp(new THREE.Quaternion(b[3], b[4], b[5], b[6]), alpha);
      if (i === sim.debris.length - 1) { this.magazine.visible = true; this.magazine.position.copy(v); this.magazine.quaternion.copy(q); }
      else { this.brass.setMatrixAt(i, m.compose(v, q, s3.setScalar(1))); shown = true; }
      // A casing rings when its fall turns into a bounce.
      const vy = debris.body.linvel().y;
      if ((this.fall[i] ?? 0) < -0.7 && vy > -0.1) this.onClink?.(v.clone(), -this.fall[i]);
      this.fall[i] = vy;
    }
    if (shown) this.brass.instanceMatrix.needsUpdate = true;
    if (!sim.debris.some(d => d.live)) {
      for (let i = 0; i < 12; i++) this.brass.setMatrixAt(i, hidden);
      this.brass.instanceMatrix.needsUpdate = true;
      this.magazine.visible = false;
    }
  }
}
