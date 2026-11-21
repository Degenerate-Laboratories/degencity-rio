// Effects that sell contact: tyre marks, smoke, sparks, tracers, muzzle light and the checkpoint markers.
import * as THREE from "three/webgpu";
import type { Car } from "../../drive/car";
import type { V3 } from "../../drive/math";
import type { Gate } from "../../drive/race";
import { paint } from "./assets";


export class Effects {
  readonly group = new THREE.Group();
  /** One light for every muzzle flash. It always exists, so firing never recompiles materials. */
  readonly flash = new THREE.PointLight(0xffc27a, 0, 14, 1.8);
  private readonly marks: THREE.InstancedMesh;
  private markAt = 0;
  private readonly last = new Map<object, THREE.Vector3>();
  private readonly puffs: { sprite: THREE.Sprite; v: THREE.Vector3; life: number; span: number; grow: number; peak: number }[] = [];
  private puffAt = 0;
  private readonly sparks: THREE.InstancedMesh;
  private readonly sparkState: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private sparkAt = 0;
  private readonly tracers: { mesh: THREE.Mesh; life: number }[] = [];
  private tracerAt = 0;
  private readonly gates: THREE.Group[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private time = 0;

  constructor() {
    this.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x0b0b0c, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 1600);
    this.marks.frustumCulled = false;
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.marks.count; i++) this.marks.setMatrixAt(i, hide);
    const soft = paint(64, (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(0.5, "rgba(255,255,255,0.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    }, false);
    for (let i = 0; i < 72; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, opacity: 0, depthWrite: false }));
      sprite.visible = false;
      this.puffs.push({ sprite, v: new THREE.Vector3(), life: 0, span: 1, grow: 1, peak: 0.5 });
      this.group.add(sprite);
    }
    this.sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 0.22), new THREE.MeshBasicMaterial({ color: 0xffc46b, toneMapped: false }), 160);
    this.sparks.frustumCulled = false;
    for (let i = 0; i < this.sparks.count; i++) { this.sparks.setMatrixAt(i, hide); this.sparkState.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 }); }
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, toneMapped: false }));
      mesh.visible = false;
      this.tracers.push({ mesh, life: 0 });
      this.group.add(mesh);
    }
    // Checkpoints in the old street-race style: a ring on the road and a pillar of light you can see down the block.
    for (const [color, opacity] of [[0xffd23c, 0.5], [0xffd23c, 0.16]] as const) {
      const gate = new THREE.Group(), material = (o: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
      gate.add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), material(opacity)));
      gate.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 60, 10, 1, true).translate(0, 30, 0), material(opacity * 0.8)));
      gate.visible = false;
      this.gates.push(gate);
      this.group.add(gate);
    }
    this.group.add(this.marks, this.sparks, this.flash);
  }

  /** Show the next gate bright and the one after it faint. */
  showGates(next?: Gate, after?: Gate, viewer?: V3) {
    [next, after].forEach((gate, i) => {
      const marker = this.gates[i];
      marker.visible = !!gate;
      if (!gate) return;
      marker.position.set(gate.x, gate.y, gate.z);
      marker.children[0].scale.set(gate.half * 0.9, 2.6 + Math.sin(this.time * 4) * 0.25, gate.half * 0.9);
      // Fade the ring as the car arrives, so driving through it does not wash the picture out.
      const away = viewer ? Math.hypot(gate.x - viewer.x, gate.z - viewer.z) : 99;
      ((marker.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (i ? 0.1 : 0.34) * Math.min(1, Math.max(0, (away - 14) / 40));
    });
  }

  puff(at: V3, color: number, size = 1.2, life = 0.9, velocity?: V3, peak = 0.45) {
    const puff = this.puffs[this.puffAt = (this.puffAt + 1) % this.puffs.length];
    puff.sprite.position.set(at.x, at.y, at.z);
    puff.sprite.material.color.set(color);
    puff.sprite.visible = true;
    puff.v.set(velocity?.x ?? 0, velocity?.y ?? 0.6, velocity?.z ?? 0);
    Object.assign(puff, { life, span: life, grow: size, peak });
  }

  burst(at: V3, count: number, speed: number, direction?: V3) {
    for (let i = 0; i < count; i++) {
      const spark = this.sparkState[this.sparkAt = (this.sparkAt + 1) % this.sparkState.length];
      spark.p.set(at.x, at.y, at.z);
      spark.v.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(speed);
      if (direction) spark.v.add(this.s.set(direction.x, direction.y, direction.z).multiplyScalar(speed * 0.6));
      spark.life = 0.25 + Math.random() * 0.45;
    }
  }

  tracer(from: V3, to: V3) {
    const tracer = this.tracers[this.tracerAt = (this.tracerAt + 1) % this.tracers.length];
    tracer.mesh.position.set(from.x, from.y, from.z);
    tracer.mesh.lookAt(to.x, to.y, to.z);
    tracer.mesh.scale.z = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    tracer.mesh.visible = true;
    tracer.life = 0.07;
    this.flash.position.set(from.x, from.y, from.z);
    this.flash.intensity = 60;
  }

  /** Tyre marks, smoke and rim sparks for one car this frame. */
  car(car: Car) {
    for (const w of car.wheels) {
      const previous = this.last.get(w);
      if (!w.contact || (w.skid < 0.3 && !w.flat)) { if (previous) this.last.delete(w); continue; }
      const point = new THREE.Vector3(w.point.x, w.point.y + 0.02, w.point.z);
      if (w.flat) {
        // Running on the rim: sparks, and a scrape rather than a clean mark.
        if (car.speed > 6 && Math.random() < 0.5) this.burst(w.point, 2, 3 + car.speed * 0.05, { x: -car.forward.x, y: 0.4, z: -car.forward.z });
        if (w.skid < 0.3) { this.last.delete(w); continue; }
      }
      if (previous && previous.distanceToSquared(point) > 0.09) {
        const length = previous.distanceTo(point);
        if (length < 4) {
          this.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.s.subVectors(point, previous).normalize());
          this.marks.setMatrixAt(this.markAt = (this.markAt + 1) % this.marks.count, this.m.compose(previous.clone().lerp(point, 0.5), this.q, this.s.set(0.2, 1, length + 0.02)));
          this.marks.instanceMatrix.needsUpdate = true;
        }
        this.last.set(w, point);
        if (Math.random() < w.skid * 0.5) this.puff(w.point, 0xe9e6e0, 1.6 + w.skid, 1.1, { x: car.vel.x * 0.15, y: 0.9, z: car.vel.z * 0.15 }, 0.3);
      } else if (!previous) this.last.set(w, point);
    }
  }

  update(dt: number) {
    this.time += dt;
    for (const puff of this.puffs) {
      if (puff.life <= 0) continue;
      puff.life -= dt;
      const t = 1 - Math.max(0, puff.life) / puff.span;
      puff.sprite.position.addScaledVector(puff.v, dt);
      puff.sprite.scale.setScalar(puff.grow * (0.4 + t * 1.6));
      puff.sprite.material.opacity = puff.peak * (1 - t) * Math.min(1, t * 8);
      puff.sprite.visible = puff.life > 0;
    }
    this.sparkState.forEach((spark, i) => {
      if (spark.life <= 0) return;
      spark.life -= dt;
      spark.v.y -= 16 * dt;
      spark.p.addScaledVector(spark.v, dt);
      if (spark.p.y < 0.03) { spark.p.y = 0.03; spark.v.y *= -0.35; }
      this.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.s.copy(spark.v).normalize());
      this.sparks.setMatrixAt(i, spark.life > 0 ? this.m.compose(spark.p, this.q, this.s.set(1, 1, 1)) : this.m.makeScale(0, 0, 0));
    });
    this.sparks.instanceMatrix.needsUpdate = true;
    for (const tracer of this.tracers) { tracer.life -= dt; tracer.mesh.visible = tracer.life > 0; }
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 900);

  }
}
