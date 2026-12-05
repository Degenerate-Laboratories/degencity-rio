import {CastPerson} from "../../client/cast-person";
// What a race car looks like: its prepared model with four copies of its wheel, or a painted box on four cylinders
// when the model is missing.
import * as THREE from "three/webgpu";
import type { Car } from "../../drive/car";
import type { CarSpec } from "../../drive/cars";
import type { Gunner } from "../../drive/gunner";
import { carUrl, loadGlb, paint } from "./assets";
import { buildProceduralCar, proceduralModels } from "./procedural-car";

export interface CarKit { chassis?: THREE.Object3D; wheel?: THREE.Object3D }
const kits = new Map<string, Promise<CarKit>>();

/**
 * Load a car's prepared model once. tools/cars/convert.py has already turned its nose to -Z, stood it on y = 0,
 * put its origin midway between the axles and split off one right-hand wheel centred on its axle.
 */
export function loadCarKit(spec: CarSpec): Promise<CarKit> {
  const cached = kits.get(spec.id);
  if (cached) return cached;
  let kit: Promise<CarKit>;
  if (proceduralModels.has(spec.model)) {
    // Built in code, not loaded from assets/cars — see procedural-car.ts.
    kit = Promise.resolve(buildProceduralCar(spec));
  } else {
    const body = carUrl(spec.model), rim = carUrl(spec.model + "_wheel");
    kit = !body ? Promise.resolve({}) : Promise.all([loadGlb(body), rim ? loadGlb(rim) : undefined])
      .then(([chassis, wheel]) => ({ chassis, wheel })).catch(error => { console.warn(`Car model ${spec.model} failed to load`, error); return {}; });
  }
  kits.set(spec.id, kit);
  return kit;
}

/** Show-car paint: metallic base under a mirror-smooth clearcoat, so the sky and the street slide over the body. */
function gloss(source: THREE.MeshStandardMaterial, color?: number) {
  const material = (source as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial ? source.clone() as THREE.MeshPhysicalMaterial : new THREE.MeshPhysicalMaterial({
    color: source.color, map: source.map, normalMap: source.normalMap, roughnessMap: source.roughnessMap, metalnessMap: source.metalnessMap,
    emissive: source.emissive, emissiveMap: source.emissiveMap, emissiveIntensity: source.emissiveIntensity, roughness: source.roughness, metalness: source.metalness,
  });
  material.name = source.name;
  if (color !== undefined) { material.color.set(color); material.map = null; Object.assign(material, { metalness: 0.85, roughness: 0.28 }); }
  Object.assign(material, { clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2 });
  return material;
}

let glowMap: THREE.Texture | undefined, flareMap: THREE.Texture | undefined;
/** A soft-edged slab of light for the ground under a car, and a round flare for lamps. */
const glowTexture = () => glowMap ??= paint(128, (ctx, size) => {
  ctx.filter = `blur(${size * 0.11}px)`;
  ctx.fillStyle = "#fff";
  ctx.fillRect(size * 0.2, size * 0.14, size * 0.6, size * 0.72);
}, false);
const flareTexture = () => flareMap ??= paint(64, (ctx, size) => {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,0.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
}, false);

const figure = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.8 }), skin = new THREE.MeshStandardMaterial({ color: 0xb98562, roughness: 0.7 });
const steel = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.35, metalness: 0.8 });

export class CarView {
  readonly group = new THREE.Group();
  private readonly wheels: { pivot: THREE.Group; spin: THREE.Group }[] = [];
  private readonly brake: THREE.MeshBasicMaterial;
  private readonly flame: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly glow: THREE.MeshBasicMaterial;
  private readonly heads: THREE.SpriteMaterial;
  private readonly tails: THREE.SpriteMaterial;
  private readonly backing: THREE.SpriteMaterial;
  /** A code-modelled car's own tail-bar materials (named "lamp-tail"), brightened under braking. */
  private readonly procBrake: THREE.MeshStandardMaterial[] = [];
  /** A code-modelled car's own white reverse lamps (named "lamp-reverse"), lit only in reverse. */
  private readonly procReverse: THREE.MeshStandardMaterial[] = [];
  /** 0 by day, 1 at night. The neon and the headlamp flares only show after dark. The gym leaves it lit. */
  night = 1;
  /** Seconds of exhaust flame left from a lift-off pop. */
  private popping = 0;
  private readonly passenger = new THREE.Group();
  private readonly from = new THREE.Vector3();
  private readonly fromQ = new THREE.Quaternion();
  private readonly to = new THREE.Vector3();
  private readonly toQ = new THREE.Quaternion();

  constructor(readonly car: Car, kit: CarKit, paintColor: number, shadows: boolean, glowColor = 0x39e6ff, cityPassenger?:string) {
    const s = car.spec, body = new THREE.Group();
    // The sim's origin rides half a metre above the road at rest. Models are built with their wheels on y = 0.
    body.position.y = -0.5;
    this.group.add(body);
    if (kit.chassis) {
      const chassis = kit.chassis.clone(true);
      // The model's origin is midway between its axles. The sim's origin is the centre of mass.
      chassis.position.z = s.wheelbase * (2 * s.weightFrontBias - 1) / 2;
      chassis.traverse(node => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = shadows;
        // The converter names the materials this page restyles: paint takes the driver's colour under a clearcoat,
        // glass goes dark and mirror-like. A car painted by one baked texture gets the clearcoat over all of it.
        const all = Array.isArray(mesh.material) ? mesh.material : [mesh.material], baked = all.length === 1 && !!(all[0] as THREE.MeshStandardMaterial).map;
        const materials = all.map(source => {
          if (source.name.startsWith("paint_")) return gloss(source as THREE.MeshStandardMaterial, paintColor);
          if (baked) return gloss(source as THREE.MeshStandardMaterial);
          const material = source.clone() as THREE.MeshStandardMaterial;
          if (source.name.startsWith("glass_")) {
            Object.assign(material, { transparent: true, opacity: 0.5, roughness: 0.02, metalness: 0.9, envMapIntensity: 2.4, depthWrite: false });
            material.color.set(0x0c0f16);
          } else material.envMapIntensity = 1.4;
          if (source.name === "lamp-tail") this.procBrake.push(material);
          if (source.name === "lamp-reverse") this.procReverse.push(material);
          return material;
        });
        mesh.material = materials.length === 1 ? materials[0] : materials;
      });
      body.add(chassis);
    } else {
      const shell = new THREE.Mesh(new THREE.BoxGeometry(s.width, 0.5, s.length), new THREE.MeshStandardMaterial({ color: paintColor, metalness: 0.5, roughness: 0.3 }));
      shell.position.y = 0.55;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(s.width * 0.8, 0.36, s.length * 0.42), new THREE.MeshStandardMaterial({ color: 0x11141c, roughness: 0.1, metalness: 0.3 }));
      cabin.position.set(0, 0.96, 0.2);
      shell.castShadow = cabin.castShadow = shadows;
      body.add(shell, cabin);
    }
    // A model whose wheels could not be split off keeps them on its body, and they do not turn.
    for (const w of kit.chassis && !kit.wheel ? [] : car.wheels) {
      const pivot = new THREE.Group(), spin = new THREE.Group();
      const tyre = kit.wheel ? kit.wheel.clone(true) : new THREE.Mesh(new THREE.CylinderGeometry(s.wheelR, s.wheelR, 0.26, 18).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.9 }));
      // Mirror the left side so the rim's face points out.
      if (w.side < 0) tyre.scale.x *= -1;
      tyre.traverse(node => { node.castShadow = shadows; });
      spin.add(tyre); pivot.add(spin); this.group.add(pivot);
      this.wheels.push({ pivot, spin });
    }
    // Tail lamps: a red bar each side that brightens under braking, with a flare that reads from the chase camera,
    // and a white reversing lamp beside it.
    this.brake = new THREE.MeshBasicMaterial({ color: 0xff1b0a, transparent: true, opacity: 0, toneMapped: false });
    this.tails = new THREE.SpriteMaterial({ map: flareTexture(), color: 0xff2410, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.backing = new THREE.SpriteMaterial({ map: flareTexture(), color: 0xf4f6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), this.brake);
      lamp.position.set(side * s.width * 0.3, 0.24, s.length / 2 + 0.04);
      const flare = new THREE.Sprite(this.tails), white = new THREE.Sprite(this.backing);
      flare.position.set(side * s.width * 0.3, 0.24, s.length / 2 + 0.1); flare.scale.setScalar(1.1);
      white.position.set(side * s.width * 0.16, 0.2, s.length / 2 + 0.1); white.scale.setScalar(0.6);
      this.group.add(lamp, flare, white);
    }
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.5, 8).rotateX(Math.PI / 2).translate(0, 0, 0.75),
      new THREE.MeshBasicMaterial({ color: 0x55b8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.flame.position.set(0, -0.12, s.length / 2);
    this.group.add(this.flame);
    // Neon under the sills: a slab of light on the road that follows the car and fades as the wheels leave it.
    this.glow = new THREE.MeshBasicMaterial({ map: glowTexture(), color: glowColor, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(s.width * 2.1, s.length * 1.55).rotateX(-Math.PI / 2), this.glow);
    slab.position.y = -0.46;
    slab.renderOrder = 2;
    this.group.add(slab);
    // Headlamps as two flares on the nose.
    const lamp = this.heads = new THREE.SpriteMaterial({ map: flareTexture(), color: 0xfff1d6, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const side of [-1, 1]) {
      const flare = new THREE.Sprite(lamp);
      flare.position.set(side * s.width * 0.33, 0.12, -s.length / 2 + 0.12);
      flare.scale.setScalar(0.75);
      this.group.add(flare);
    }

    // The passenger: torso, head and a gun arm that come out of the right-hand window.
    if(cityPassenger){
      const person=new CastPerson(cityPassenger,"passenger",this.passenger);
      person.pose="seat";person.root.rotation.y=Math.PI;person.root.position.y=-.4;
      const gun=new THREE.Mesh(new THREE.BoxGeometry(.045,.13,.2),steel);
      gun.position.set(.14,.31,-.72);this.passenger.add(gun);
      this.group.addEventListener("removed",()=>person.dispose());
    } else {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.24), figure), head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), skin);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.62).translate(0, 0, -0.31), skin), gun = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.2), steel);
    torso.position.y = 0.2; head.position.y = 0.58; arm.position.set(0.14, 0.34, -0.05); gun.position.set(0.14, 0.31, -0.72);
    this.passenger.add(torso, head, arm, gun);
    }
    this.passenger.name = "arm";
    this.group.add(this.passenger);
    this.snap();
  }

  /** Keep the last two sim poses so the picture can sit between ticks. */
  capture() {
    this.from.copy(this.to); this.fromQ.copy(this.toQ);
    const p = this.car.body.translation(), q = this.car.body.rotation();
    this.to.set(p.x, p.y, p.z); this.toQ.set(q.x, q.y, q.z, q.w);
  }
  snap() { this.capture(); this.capture(); }

  /** Light the exhaust for a moment: a lift-off pop or a shift. */
  pop(seconds = 0.22) { this.popping = seconds; }

  update(alpha: number, gunner: Gunner, aim?: THREE.Vector3, dt = 1 / 60) {
    const car = this.car;
    this.group.position.lerpVectors(this.from, this.to, alpha);
    this.group.quaternion.slerpQuaternions(this.fromQ, this.toQ, alpha);
    car.wheels.forEach((w, i) => {
      if (!this.wheels[i]) return;
      const local = car.wheelLocal(w), { pivot, spin } = this.wheels[i];
      pivot.position.set(local.x, local.y - (w.flat ? 0.08 : 0), local.z);
      pivot.rotation.y = w.front ? -car.steer : 0;
      spin.rotation.x = -w.spin;
      // A flat sits on its rim.
      spin.scale.set(1, w.flat ? 0.8 : 1, w.flat ? 0.8 : 1);
    });
    // Tail lamps glow dimly after dark and brighten under braking. Reversing shows white.
    const reversing = car.vLong < -0.5 && car.input.brake > 0.3;
    this.brake.opacity = Math.max(reversing ? 0 : car.brakeLight, 0.35 * this.night);
    this.tails.opacity = (reversing ? 0 : car.brakeLight) * 0.9 + 0.25 * this.night;
    this.backing.opacity = reversing ? 0.85 : 0;
    // A code-modelled car's own tail bar: dim as a tail light, surging bright when braking (killed while reversing),
    // and its white reverse lamps lit only when backing up.
    for (const m of this.procBrake) m.emissiveIntensity = reversing ? 0.1 : 0.18 + car.brakeLight * 3.4;
    for (const m of this.procReverse) m.emissiveIntensity = reversing ? 3 : 0;
    this.heads.opacity = 0.9 * this.night;
    this.popping = Math.max(0, this.popping - dt);
    this.flame.visible = car.nosActive || car.backfire > 0.3 || this.popping > 0;
    this.flame.material.color.set(car.nosActive ? 0x55b8ff : 0xff9a3c);
    this.flame.scale.setScalar(car.nosActive ? 0.55 + Math.random() * 0.3 : 0.3 + Math.random() * 0.3);
    this.flame.material.opacity = car.nosActive ? 0.55 : 0.8;
    this.glow.opacity = 0.8 * this.night * car.grounded / 4 * (0.9 + Math.sin(car.speed * 0.6) * 0.1);
    // They rise out of the window and point the arm at whoever they are shooting.
    const out = gunner.out;
    this.passenger.visible = out > 0.02;
    this.passenger.position.set(car.spec.width / 2 - 0.3 + out * 0.42, 0.18 + out * 0.2, 0.2);
    this.passenger.rotation.set(0, 0, -out * 0.55);
    if (aim && out > 0.3) {
      const local = this.group.worldToLocal(aim.clone()).sub(this.passenger.position);
      this.passenger.rotation.y = Math.atan2(-local.x, -local.z);
    }
  }
}
