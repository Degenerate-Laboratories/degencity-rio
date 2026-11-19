import {
  AmbientLight, BoxGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, FogExp2, Group,
  HemisphereLight, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  PointLight, RepeatWrapping, RingGeometry, Scene, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, type Material,
  type Object3D,
} from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import concreteAlbedo from "../gym/surfaces/concrete-albedo.jpg";
import concreteRoughness from "../gym/surfaces/concrete-roughness.jpg";
import { loadRealisticReviewModel, setRealisticVehicleDamage } from "../../content/realistic/models";
import helicopterModel from "./assets/lofted-helicopter.glb?url";

export type EffectPreset = "grenade" | "hatchback" | "helicopter" | "cascade";
export const effectNames: Record<EffectPreset, string> = {
  grenade: "Grenade", hatchback: "Hatchback", helicopter: "Helicopter", cascade: "Cascade",
};

const carSite = new Vector3(-3.1, .65, 1.1);
const padSite = new Vector3(4, .1, -3.6);
const tossStart = new Vector3(7.1, 1.45, 5.7);
const tossEnd = new Vector3(1.1, .15, 1.5);
export const effectsParticleLimit = 200;

export function makeEffectsScene() {
  const scene = new Scene();
  scene.background = new Color(0x151d26);
  scene.fog = new FogExp2(0x151d26, .029);
  scene.add(new HemisphereLight(0x9ebfe2, 0x746056, 2.4), new AmbientLight(0xa6bdc1, .25));
  const sky = new DirectionalLight(0xc3d8fa, 2);
  sky.position.set(-9, 13, -8);
  scene.add(sky);
  const flash = new PointLight(0xff792c, 0, 22);
  scene.add(flash);

  const paint = (color: number, roughness = .76) => new MeshStandardMaterial({ color, roughness });
  const concrete = paint(0x626b70);
  const dark = paint(0x222a2f);
  const yellow = paint(0xc99a43);
  const white = paint(0x8495a0);
  const gloss = paint(0x18272e, .21);
  const light = new MeshBasicMaterial({ color: 0xffd297 });
  const rock = new BoxGeometry(1, 1, 1);
  function box(parent: Group | Scene, material: Material, width: number, height: number, depth: number, x: number, y: number, z: number) {
    const mesh = new Mesh(rock, material);
    mesh.scale.set(width, height, depth);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  box(scene, dark, 66, .2, 64, 0, -.18, 0);
  const court = paint(0x8a8e8c, .85);
  if (typeof document !== "undefined") {
    const loader = new TextureLoader();
    const map = loader.load(concreteAlbedo);
    const roughness = loader.load(concreteRoughness);
    for (const texture of [map, roughness]) {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.repeat.set(6, 5);
    }
    map.colorSpace = SRGBColorSpace;
    court.map = map;
    court.roughnessMap = roughness;
  }
  const pavement = new Mesh(new PlaneGeometry(19, 14), court);
  pavement.rotation.x = -Math.PI / 2;
  scene.add(pavement);
  for (let i = -9; i <= 9; i += 3) box(scene, dark, .026, .015, 14, i, -.006, 0);
  for (let i = -6; i <= 6; i += 3) box(scene, dark, 19, .015, .022, 0, -.007, i);
  for (const x of [-9.2, 9.2]) box(scene, yellow, .09, .019, 13.5, x, -.005, 0);
  for (const z of [-6.8, 6.8]) box(scene, yellow, 18.4, .019, .09, 0, -.005, z);
  for (let i = -8; i <= 8; i += 2) box(scene, white, 1.3, .02, .09, i, 0, -7.9);

  const pad = new Mesh(new RingGeometry(2.5, 2.56, 64), white);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(padSite.x, .007, padSite.z);
  scene.add(pad);
  for (const dx of [-.54, .54]) box(scene, white, .11, .015, 1.3, padSite.x + dx, 0, padSite.z);
  box(scene, white, 1.08, .015, .11, padSite.x, 0, padSite.z);
  for (let index = 0; index < 10; index++) {
    const x = index * 3.6 - 16.2;
    const height = 3.5 + (index * 13 % 7) * .72;
    box(scene, paint(index % 2 ? 0x373e44 : 0x464a49), 3.36, height, 4, x, height / 2, -14);
    for (let floor = 1; floor < height - .7; floor += 1.32) {
      for (const offset of [-.87, .87]) box(scene, (index + Math.round(floor) + Number(offset > 0)) % 4 ? gloss : light,
        .58, .52, .03, x + offset, floor, -11.98);
    }
  }
  for (const x of [-9.8, 9.8]) {
    box(scene, dark, .13, 5.8, .13, x, 2.9, -6.7);
    box(scene, dark, .95, .12, .18, x + Math.sign(x) * -.42, 5.8, -6.7);
    box(scene, light, .57, .07, .29, x + Math.sign(x) * -.71, 5.74, -6.7);
    const fixture = new PointLight(0xffba69, 27, 11);
    fixture.position.set(x, 5.5, -6.7);
    scene.add(fixture);
  }
  for (let index = 0; index < 12; index++) {
    const x = -8 + index * 1.48;
    box(scene, concrete, 1.37, .64, .45, x, .32, -8.9);
    box(scene, yellow, 1.3, .075, .05, x, .43, -8.66);
  }

  const car = new Group();
  car.position.set(carSite.x, 0, carSite.z);
  car.rotation.y = .48;
  scene.add(car);
  const proxy = new Group();
  const carPaint = paint(0xd2bb78, .37);
  box(proxy, carPaint, 1.72, .67, 3.66, 0, .64, 0);
  box(proxy, gloss, 1.49, .56, 1.88, 0, 1.11, -.3);
  box(proxy, carPaint, 1.5, .12, 1.85, 0, 1.43, -.34);
  for (const x of [-.79, .79]) for (const z of [-1.11, 1.11]) {
    const tyre = new Mesh(new CylinderGeometry(.34, .34, .21, 16), dark);
    tyre.position.set(x, .33, z);
    tyre.rotation.z = Math.PI / 2;
    proxy.add(tyre);
  }
  car.add(proxy);
  let detailed: Group | null = null;
  let disposed = false;
  function disposeGroup(group: Group | Scene) {
    const geometries = new Set<Mesh["geometry"]>();
    const materials = new Set<Material>();
    group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      geometries.add(object.geometry);
      for (const material of [object.material].flat()) materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    const textures = new Set<{ dispose(): void }>();
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
  }
  void loadRealisticReviewModel("hatchback").then((model) => {
    if (!model) return;
    if (disposed) { disposeGroup(model); return; }
    detailed = model;
    proxy.visible = false;
    car.add(model);
  }).catch(() => { /* The local proxy remains interactive. */ });

  const aircraft = new Group();
  scene.add(aircraft);
  const aircraftProxy = new Group();
  aircraft.add(aircraftProxy);
  const shell = paint(0x60716b, .46);
  const body = new Mesh(new SphereGeometry(1, 20, 14), shell);
  body.scale.set(.81, .77, 1.64);
  aircraftProxy.add(body);
  const cockpit = new Mesh(new SphereGeometry(1, 20, 12), gloss);
  cockpit.scale.set(.76, .59, .83);
  cockpit.position.set(0, .13, .98);
  aircraftProxy.add(cockpit);
  box(aircraftProxy, shell, .065, .32, .72, 0, .58, 1.11);
  const boom = new Mesh(new CylinderGeometry(.12, .28, 2.54, 10), shell);
  boom.position.set(0, .11, -2.23);
  boom.rotation.x = -1.72;
  aircraftProxy.add(boom);
  const fin = new Mesh(new ConeGeometry(.39, .96, 4), shell);
  fin.position.set(0, .48, -3.35);
  aircraftProxy.add(fin);
  for (const side of [-1, 1]) {
    const x = side * .7;
    box(aircraftProxy, dark, .08, .08, 2.8, x, -.9, .04);
    for (const z of [-.62, .62]) box(aircraftProxy, dark, .08, .52, .08, x, -.72, z).rotation.z = side * .43;
    box(aircraftProxy, yellow, .07, .22, .89, side * .78, -.14, -.18);
  }
  const nav = new Mesh(new SphereGeometry(.09, 8, 7), new MeshBasicMaterial({ color: 0xff5448 }));
  nav.position.set(-.8, -.1, -.06);
  aircraft.add(nav);
  const rotor = new Group();
  rotor.position.y = 1.06;
  aircraftProxy.add(rotor);
  box(aircraftProxy, dark, .14, .43, .14, 0, .92, 0);
  for (const rotation of [0, Math.PI / 2]) {
    const blade = new Group();
    blade.rotation.y = rotation;
    rotor.add(blade);
    box(blade, dark, 6.6, .035, .145, 0, 0, 0);
    for (const x of [-3.2, 3.2]) box(blade, yellow, .18, .038, .148, x, 0, 0);
  }
  const tail = new Group();
  tail.position.set(.13, .38, -3.42);
  aircraftProxy.add(tail);
  box(tail, dark, .055, .8, .092, 0, 0, 0);
  box(tail, dark, .055, .092, .8, 0, 0, 0);
  let detailedRotors: { main: Object3D; tail: Object3D } | undefined;
  if (typeof document !== "undefined") {
    void new GLTFLoader().loadAsync(helicopterModel).then(({ scene: model }) => {
      const main = model.getObjectByName("MainRotor");
      const tailRotor = model.getObjectByName("TailRotor");
      if (disposed || !main || !tailRotor) {
        disposeGroup(model);
        return;
      }
      model.scale.setScalar(.72);
      model.position.y = -.92;
      main.rotation.y = rotor.rotation.y;
      tailRotor.rotation.x = tail.rotation.x;
      aircraft.add(model);
      detailedRotors = { main, tail: tailRotor };
      aircraftProxy.visible = false;
    }).catch(() => { /* Keep the local rotorcraft proxy active. */ });
  }
  const vehicleShadow = new Mesh(new PlaneGeometry(2, 3.9), new MeshBasicMaterial({ color: 0x14181a, transparent: true, opacity: .27, depthWrite: false }));
  vehicleShadow.rotation.x = -Math.PI / 2;
  vehicleShadow.rotation.z = -.48;
  vehicleShadow.position.set(carSite.x, .008, carSite.z);
  scene.add(vehicleShadow);
  const aircraftShadow = new Mesh(new SphereGeometry(1, 16, 10), new MeshBasicMaterial({ color: 0x10161b, transparent: true, opacity: .22, depthWrite: false }));
  aircraftShadow.scale.set(1.6, .016, 2.25);
  scene.add(aircraftShadow);

  const markerGeometry = new SphereGeometry(.045, 8, 6);
  const guide = new Group();
  const orb = new Mesh(new IcosahedronGeometry(.13), paint(0xaeb557, .35));
  scene.add(guide, orb);
  const markers = Array.from({ length: 20 }, () => {
    const mesh = new Mesh(markerGeometry, light);
    guide.add(mesh);
    return mesh;
  });
  const fracture = new Group();
  const bentPanel = box(fracture, carPaint, .82, .046, .5, carSite.x - 1.67, .22, carSite.z - 1.45);
  bentPanel.rotation.set(.45, 1.2, -.37);
  box(fracture, dark, .52, .061, .38, carSite.x + 1.23, .045, carSite.z + 1.15).rotation.y = .8;
  box(fracture, dark, .37, .075, .46, carSite.x - 1.4, .046, carSite.z + 2.05).rotation.y = -.7;
  scene.add(fracture);
  const waveMaterial = new MeshBasicMaterial({ color: 0xffc388, transparent: true, opacity: 0, depthWrite: false });
  const wave = new Mesh(new RingGeometry(.95, 1, 64), waveMaterial);
  wave.rotation.x = -Math.PI / 2;
  scene.add(wave);
  const flare = new Mesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({
    color: 0xffe2a1, transparent: true, opacity: 0, depthWrite: false,
  }));
  scene.add(flare);
  const particleShape = new IcosahedronGeometry(1, 0);
  const dirt = paint(0x242121);
  const particles = Array.from({ length: effectsParticleLimit }, (_, index) => {
    const kind = index % 4;
    const material = kind === 0 ? dirt : new MeshBasicMaterial({
      color: kind === 1 ? 0xffcd70 : kind === 2 ? 0xff6c31 : 0x8b7870,
      transparent: true, opacity: 0, depthWrite: false,
    });
    const mesh = new Mesh(particleShape, material);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, kind, velocity: new Vector3(), life: 0, total: 1, size: 1 };
  });

  let cursor = 0;
  let waveTime = 0;
  let flashTime = 0;
  let flight = 0;
  let run = 0;
  let time = 0;
  let damage = 0;
  let shake = 0;
  let active: EffectPreset | undefined;
  let burst = 0;
  let carBurn = 0;
  let airBurn = 0;
  let strength = 1;
  let events: string[] = [];

  function throwPoint(t: number, point: Vector3) {
    point.lerpVectors(tossStart, tossEnd, t);
    point.y += 2.75 * 4 * t * (1 - t);
    return point;
  }
  for (const [index, marker] of markers.entries()) throwPoint(index / (markers.length - 1), marker.position);

  let smokeCursor = 0;
  function emit(origin: Vector3, power: number, smokeOnly = false) {
    const particle = smokeOnly
      ? particles[(smokeCursor++ * 4 + 3) % particles.length]
      : particles[cursor++ % particles.length];
    const { mesh } = particle;
    mesh.visible = true;
    mesh.position.copy(origin);
    const heading = Math.random() * Math.PI * 2;
    const force = (.28 + Math.random() * .72) * power;
    particle.velocity.set(Math.cos(heading) * force, Math.random() * force + .5, Math.sin(heading) * force);
    particle.total = particle.life = (particle.kind === 3 ? 2.25 : 1.15) + Math.random() * 1.1;
    particle.size = particle.kind === 1 ? .04 : particle.kind === 3 ? .28 : .105;
    mesh.rotation.set(heading, Math.random() * 6, 0);
    mesh.scale.setScalar(particle.size);
  }

  function detonate(origin: Vector3, name: string, power = 1) {
    for (let n = 0; n < Math.round(64 * strength * power); n++) emit(origin, 5 * strength * power);
    flash.position.copy(origin);
    flare.position.copy(origin);
    flashTime = 1;
    wave.position.set(origin.x, .016, origin.z);
    waveTime = 1;
    burst = power;
    shake = Math.max(shake, power * strength);
    events.push(name);
  }

  function reset() {
    active = undefined;
    events = [];
    cursor = smokeCursor = 0;
    waveTime = flashTime = shake = damage = carBurn = airBurn = 0;
    run = time = flight = 0;
    for (const particle of particles) {
      particle.life = 0;
      particle.mesh.visible = false;
    }
  }

  function start(preset: EffectPreset, intensity: number) {
    reset();
    active = preset;
    strength = intensity;
  }

  const wreck = new Vector3(padSite.x + .75, .7, padSite.z + 1.6);
  function step(dt: number, preview: EffectPreset, showGuide: boolean) {
    time += dt;
    const previous = run;
    if (active) run += dt;
    const grenade = active === "grenade" || active === "cascade";
    const helicopter = active === "helicopter" || active === "cascade";
    const descent = active === "cascade" ? 2.24 : .25;
    const carEvent = active === "cascade" ? 1.62 : .22;
    const hasCarEvent = active === "hatchback" || active === "cascade";
    const fireAt = (instant: number) => previous < instant && run >= instant;
    flight = helicopter ? Math.max(0, (run - descent) / 1.34) : 0;
    const glide = Math.min(1, flight);
    aircraft.position.set(
      padSite.x + .75 * glide + Math.sin(time * .9) * .33 * (1 - glide),
      .92 + 3.48 * (1 - glide * glide) + Math.sin(time * 1.7) * .12 * (1 - glide),
      padSite.z + 1.6 * glide + Math.cos(time * .8) * .37 * (1 - glide),
    );
    aircraft.rotation.set(.31 * Math.sin(glide * Math.PI) + .14 * glide, -.56 + .43 * glide, -.72 * glide);
    rotor.rotation.y += dt * (24 * Math.max(0, 1 - flight) + (flight ? 0 : .6));
    tail.rotation.x += dt * 37 * Math.max(0, 1 - flight);
    if (detailedRotors) {
      detailedRotors.main.rotation.y = rotor.rotation.y;
      detailedRotors.tail.rotation.x = tail.rotation.x;
    }
    nav.visible = flight < 1 && time % 1.2 < .55;
    aircraftShadow.position.set(aircraft.position.x, .025, aircraft.position.z);
    aircraftShadow.material.opacity = .18 + .18 * glide;

    if (grenade && fireAt(1.12)) {
      detonate(tossEnd, "Grenade burst", .8);
      damage = 26;
    }
    if (hasCarEvent && fireAt(carEvent)) {
      detonate(carSite, "Hatchback wreck", 1.1);
      damage = 100;
    }
    if (helicopter && fireAt(descent + 1.34)) detonate(wreck, "Helicopter impact", 1.16);

    guide.visible = showGuide && !active && (preview === "grenade" || preview === "cascade");
    orb.visible = grenade && run < 1.12;
    if (orb.visible) {
      throwPoint(Math.min(1, run / 1.12), orb.position);
      orb.rotation.x = run * 9;
      orb.rotation.z = run * 5;
    }
    car.position.y = hasCarEvent && run >= carEvent ? .35 * Math.sin(Math.min(1, (run - carEvent) * 1.5) * Math.PI) : 0;
    car.rotation.z = damage === 100 ? -.16 : damage * -.0012;
    car.rotation.x = damage === 100 ? .042 : 0;
    fracture.visible = damage === 100;
    carPaint.color.set(damage === 100 ? 0x45362d : 0xd2bb78);
    if (detailed) setRealisticVehicleDamage(detailed, damage / 100);

    flashTime = Math.max(0, flashTime - dt * 2.5);
    flash.intensity = flashTime ** 3 * 420 * burst * strength;
    flare.visible = flashTime > .55;
    flare.material.opacity = Math.max(0, (flashTime - .55) * 2);
    flare.scale.setScalar((1.08 - flashTime) * 3.7 * burst * strength);
    waveTime = Math.max(0, waveTime - dt * 1.65);
    wave.visible = waveTime > 0;
    wave.scale.setScalar(.4 + (1 - waveTime) * strength * 6 * burst);
    waveMaterial.opacity = waveTime * .55;
    shake = Math.max(0, shake - dt * 1.45);
    if (damage === 100) {
      carBurn += dt;
      if (carBurn > .07) {
        carBurn = 0;
        emit(carSite, .75, true);
      }
    }
    if (flight >= 1) {
      airBurn += dt;
      if (airBurn > .08) {
        airBurn = 0;
        emit(wreck, .94, true);
      }
    }
    let live = 0;
    for (const particle of particles) {
      if (particle.life <= 0) continue;
      particle.life -= dt;
      const { mesh, kind, velocity, total, life, size } = particle;
      mesh.visible = life > 0;
      if (!mesh.visible) continue;
      live++;
      mesh.position.addScaledVector(velocity, dt);
      if (kind === 0 || kind === 1) {
        velocity.y -= dt * 8;
        if (mesh.position.y < .035) {
          mesh.position.y = .035;
          velocity.multiplyScalar(.57);
          velocity.y = Math.abs(velocity.y) * .5;
        }
      } else {
        velocity.y = Math.min(1.3, velocity.y + dt * .7);
        velocity.x *= 1 - dt * 1.1;
        velocity.z *= 1 - dt * 1.1;
      }
      const age = 1 - life / total;
      mesh.rotation.x += dt * 1.7;
      mesh.scale.setScalar(size * (kind === 3 ? .55 + age * 2.8 : .85 + (kind === 2 ? age * 2 : 0)));
      if (mesh.material instanceof MeshBasicMaterial) {
        mesh.material.opacity = kind === 3 ? (1 - age) * .38 : Math.max(0, 1 - age * (kind === 2 ? 2.8 : 1.15));
      }
    }
    const state = !active ? "Ready" : run < ({ grenade: 1.12, hatchback: .22, helicopter: 1.59, cascade: 3.58 }[active]) ? "Running" : "Complete";
    return { damage, shake, live, events, state, aircraft: flight >= 1 ? "Down" : flight > 0 ? "Descending" : "Hovering" };
  }

  return { scene, start, reset, step, dispose() { disposed = true; disposeGroup(scene); } };
}
