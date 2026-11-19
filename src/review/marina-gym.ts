import { loadRealisticReviewModel } from "../content/realistic/models";
import * as T from "three/webgpu";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { createReviewRenderer, rendererLabel } from "./renderer";
import { batch, box, clearFinishes, guest, oval, pole, speedboat, yacht } from "./marina-gym/models";
import { loadMarinaVessel } from "./marina-gym/vessels";
import skyFile from "./gym/surfaces/sky-light.hdr?url";
import "./marina-gym.css";

const stops = [{ x: -9, z: 15, label: "Pass the outer channel buoys" }, {
  x: 4,
  z: -7,
  label: "Turn through the inner channel",
}, { x: 7, z: -24, label: "Ease alongside the party yacht below 3 knots" }];
export function mountMarinaGym(container: HTMLElement): () => void {
  container.innerHTML =
    `<section class="marina-gym" data-review-context="Marina"><header><div><h2>Marina Gym</h2><p>Marina da Glória · Guanabara Bay</p></div><a href="#museum/art/marina-party">View visual target</a><button data-view>Party camera</button><button data-reset>Restart</button></header><div class="marina-stage"><canvas tabindex="0" aria-label="Speedboat helm. W or up arrow accelerates, S or down arrow brakes or reverses, A and D steer, C changes camera, R restarts."></canvas><span class="marina-speed">0 kn</span><div class="marina-objective" role="status">Preparing the bay…</div></div><footer><span>W/S throttle &amp; brake · A/D steer · C camera · R restart</span><div aria-label="Helm controls"><button data-key="a" aria-label="Steer port">←</button><button data-key="w">Throttle</button><button data-key="s">Brake / reverse</button><button data-key="d" aria-label="Steer starboard">→</button></div></footer></section>`;
  const get = <E extends HTMLElement>(s: string) => container.querySelector<E>(s)!;
  const canvas = get<HTMLCanvasElement>("canvas"),
    status = get(".marina-objective"),
    speedLabel = get(".marina-speed"),
    view = get("button[data-view]");
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x8297a3, .0051);
  const camera = new T.PerspectiveCamera(51, 1, .15, 650);
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 128;
  skyCanvas.height = 64;
  const ctx = skyCanvas.getContext("2d")!, gradient = ctx.createLinearGradient(0, 0, 0, 64);
  gradient.addColorStop(0, "#4d6c92");
  gradient.addColorStop(.59, "#98aeb9");
  gradient.addColorStop(1, "#d1ac96");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 64);
  const sky = new T.CanvasTexture(skyCanvas);
  sky.colorSpace = T.SRGBColorSpace;
  scene.background = sky;
  scene.add(new T.HemisphereLight(0xd7e6fb, 0x819297, .92));
  const sun = new T.DirectionalLight(0xffdcbb, 2.2);
  sun.position.set(-55, 31, -30);
  scene.add(sun);
  const ripples = windRippleTexture();
  const reflectedSky = sky.clone();
  reflectedSky.mapping = T.EquirectangularReflectionMapping;
  reflectedSky.needsUpdate = true;
  scene.environment = reflectedSky;
  scene.environmentIntensity = .48;
  const waterGeo = new T.PlaneGeometry(480, 480, 80, 80);
  waterGeo.rotateX(-Math.PI / 2);
  const sea = new T.Mesh(
    waterGeo,
    new T.MeshStandardMaterial({
      color: 0x24444d,
      roughness: .33,
      metalness: .23,
      normalMap: ripples,
      normalScale: new T.Vector2(.42, .42),
    }),
  );
  scene.add(sea);
  const world = new T.Group();
  scene.add(world);
  for (let i = 0; i < 12; i++) {
    const ridge = oval(
      world,
      i % 2 ? 0x849793 : 0x788a89,
      (i - 5.5) * 31,
      -6,
      -189 + i % 3 * 5,
      37,
      23 + 12 * Math.sin(i * 1.88),
      23,
    );
    ridge.rotation.z = .18 * Math.sin(i * 2.2);
  }
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 30;
    oval(
      world,
      0x58706a,
      x,
      -3,
      -137 - Math.cos(i) * 15,
      30 + i % 3 * 6,
      13 + Math.sin(i * 1.8) * 8,
      26,
    );
  }
  oval(world, 0x56695f, 53, -5, -114, 16, 32, 20);
  oval(world, 0x66796c, 34, -3, -109, 18, 15, 15);
  box(world, 0x948c75, -51, .78, -9, 16, 1.6, 152);
  for (let i = 0; i < 20; i++) {
    const h = 5 + (Math.sin(i * 34.12) + 1) * 4, z = 56 - i * 6.3;
    const facade = -50.5 - i % 3 * 2;
    const cladding = [0xb8b0a4, 0xb3babe, 0x9c9e94][i % 3];
    box(world, cladding, facade - 3.5, h / 2, z, 7, h, 5);
    box(world, cladding, facade - 3.5, h, z, 7.15, .19, 5.12);
    for (let floor = 2, row = 0; floor < h - .6; floor += 2.4, row++) {
      for (let bay = -1; bay <= 1; bay++) {
        const offset = z + bay * 1.39;
        const lit = (i * 13 + row * 7 + bay) % 31 < 4;
        box(world, lit ? 0xb89b76 : 0x536b73, facade + .035, floor, offset, .09, 1.03, .99);
        box(world, 0x848884, facade + .11, floor - .55, offset, .26, .095, 1.17);
      }
      if (i % 3 !== 2) {
        box(world, cladding, facade + .31, floor - .68, z, .66, .14, 4.8);
        box(world, 0x6a7778, facade + .65, floor - .3, z, .05, .05, 4.8);
      }
    }
  }
  const tenderDocks: T.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const z = 26 - i * 17;
    box(world, 0xa48867, -34, .8, z, 19, .36, 1.6);
    for (const x of [-42, -34, -26]) pole(world, 0x504c3f, x, .48, z, .19, 1.65);
    const tender = new T.Group();
    tender.add(speedboat(i % 2 ? 0x7c4137 : 0x345766));
    tender.scale.setScalar(.89);
    tender.position.set(-31, 0, z - 2.25);
    tender.rotation.y = Math.PI / 2;
    scene.add(tender);
    tenderDocks.push(tender);
  }
  for (const stop of stops.slice(0, 2)) {
    for (const side of [-1, 1]) {
      const x = stop.x + side * 4.4;
      pole(world, side < 0 ? 0xcc503c : 0x206652, x, .46, stop.z, .38, .97);
      pole(world, 0xeae6cf, x, 1.05, stop.z, .2, .23);
    }
  }
  batch(world);
  const party = yacht();
  party.position.set(0, 0, -29);
  scene.add(party);
  const moored = new T.Group();
  const mooredProxy = yacht();
  mooredProxy.scale.setScalar(.77);
  moored.add(mooredProxy);
  moored.rotation.y = .32;
  moored.position.set(29, 0, -42);
  scene.add(moored);
  const guests = Array.from({ length: 3 }, (_, i) => {
    const person = guest(i);
    person.g.position.set(i - 1, 1.65, 4 + (i % 2) * 1.5);
    person.g.rotation.y = .5 + i * 1.9;
    mooredProxy.add(person.g);
    return person;
  });
  const table = new T.Group();
  pole(table, 0x9a704d, 0, 2.54, 6.9, .46, .085);
  pole(table, 0x6a6156, 0, 2.1, 6.9, .064, .85);
  for (const [x, z] of [[-.17, 6.82], [.08, 7.09], [.21, 6.8]]) {
    pole(table, 0xbd9c62, x, 2.67, z, .046, .18);
  }
  batch(table);
  party.add(table);
  const partyCast = [
    { id: "lia", x: -.76, z: 6.42, yaw: .96, height: 1.69 },
    { id: "davi", x: .82, z: 6.46, yaw: -1.12, height: 1.80 },
    { id: "renata", x: .65, z: 8.12, yaw: -2.52, height: 1.71 },
    { id: "bia", x: -1.22, z: 8.25, yaw: 2.13, height: 1.74 },
  ].map((slot) => ({ ...slot, pivot: new T.Group() }));
  const practical = new T.PointLight(0xffc18a, 17, 8, 2);
  practical.position.set(-1.7, 4.25, 5);
  party.add(practical);

  const boat = new T.Group();
  boat.add(speedboat());
  scene.add(boat);
  const shade = waterContactTexture();
  const contact = [
    { vessel: boat, beam: 4, length: 8 },
    { vessel: party, beam: 9.4, length: 24 },
    { vessel: moored, beam: 5.2, length: 13 },
  ].map(({ vessel, beam, length }) => {
    const geometry = new T.PlaneGeometry(beam, length, 6, 12);
    geometry.rotateX(-Math.PI / 2);
    const patch = new T.Mesh(geometry, new T.MeshBasicMaterial({
      color: 0x071822, map: shade, depthWrite: false, transparent: true, opacity: .34,
    }));
    scene.add(patch);
    return { vessel, patch };
  });
  const marker = new T.Mesh(
    new T.TorusGeometry(2.3, .1, 8, 48),
    new T.MeshBasicMaterial({ color: 0xffcc65 }),
  );
  marker.rotation.x = Math.PI / 2;
  scene.add(marker);
  const foam = wakeFoamTexture();
  const wakeGeo = new T.PlaneGeometry(1, 1);
  const wakePool = Array.from({ length: 38 }, () => {
    const m = new T.Mesh(
      wakeGeo,
      new T.MeshBasicMaterial({ color: 0xdcf0ef, map: foam, transparent: true, opacity: 0, depthWrite: false }),
    );
    m.rotation.order = "YXZ";
    m.rotation.x = -Math.PI / 2;
    scene.add(m);
    return { m, age: 9, side: 1, angle: 0, force: 0 };
  });
  let speed = 0,
    heading = 0,
    step = 0,
    cameraIndex = 0,
    t = 0,
    last = 0,
    trail = 0,
    wakeIdx = 0,
    dead = false;
  let castCount = 0;
  void new HDRLoader().loadAsync(skyFile).then((texture) => {
    if (dead) {
      texture.dispose();
      return;
    }
    texture.mapping = T.EquirectangularReflectionMapping;
    scene.environment = texture;
  }).catch(() => { /* The colored sky remains available for reflections. */ });
  void loadMarinaVessel("speedboat").then((model) => {
    if (dead) {
      releaseModel(model);
      return;
    }
    for (const anchor of tenderDocks) {
      anchor.children[0].visible = false;
      anchor.add(model.clone(true));
    }
    boat.children[0].visible = false;
    boat.add(model);
    canvas.dataset.speedboat = "loaded";
  }).catch(() => { canvas.dataset.speedboat = "fallback"; });
  void loadMarinaVessel("cruiser").then((model) => {
    if (dead) {
      releaseModel(model);
      return;
    }
    mooredProxy.visible = false;
    moored.add(model);
    canvas.dataset.cruiser = "loaded";
  }).catch(() => { canvas.dataset.cruiser = "fallback"; });
  canvas.dataset.partyCast = "0";
  for (const slot of partyCast) {
    const { pivot } = slot;
    pivot.position.set(slot.x, 1.645, slot.z);
    pivot.rotation.y = slot.yaw;
    party.add(pivot);
    void loadRealisticReviewModel(slot.id).then((model) => {
      if (!model) return;
      if (dead) {
        releaseModel(model);
        return;
      }
      const bounds = new T.Box3().setFromObject(model, true);
      model.scale.setScalar(slot.height / (bounds.max.y - bounds.min.y));
      pivot.add(model);
      canvas.dataset.partyCast = String(++castCount);
    }).catch(() => {
      if (!dead) canvas.dataset.partyAssetError = slot.id;
    });
  }
  let renderer: T.WebGPURenderer | undefined;
  const keys = new Set<string>(), abort = new AbortController(), opts = { signal: abort.signal };
  function objective() {
    const stop = stops[step];
    status.textContent = stop ? `${step + 1}/3 · ${stop.label}` : "Berthed · Welcome aboard";
    marker.visible = !!stop;
    if (stop) marker.position.set(stop.x, .24, stop.z);
  }
  const cameras = ["Helm camera", "Party camera", "Yacht exterior"];
  function setView(index: number) {
    cameraIndex = index % cameras.length;
    view.textContent = cameras[(cameraIndex + 1) % cameras.length];
    canvas.dataset.camera = ["helm", "party", "yacht"][cameraIndex];
  }
  function switchView() {
    setView(cameraIndex + 1);
  }
  function reset() {
    boat.position.set(-15, 0, 35);
    heading = -.29;
    speed = 0;
    step = 0;
    boat.rotation.set(0, heading, 0);
    keys.clear();
    wakePool.forEach((w) => {
      w.age = 9;
      w.m.visible = false;
    });
    setView(0);
    objective();
    camera.position.set(-18, 5, 44);
    camera.lookAt(boat.position);
  }
  reset();
  canvas.focus({ preventScroll: true });
  view.onclick = switchView;
  get("[data-reset]").onclick = () => {
    reset();
    canvas.focus();
  };
  function key(e: KeyboardEvent, down: boolean) {
    const k = e.key.toLowerCase();
    if (!["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "r", "c"].includes(k)) {
      return;
    }
    e.preventDefault();
    if (down) {
      keys.add(k);
      if (!e.repeat && k === "r") reset();
      if (!e.repeat && k === "c") switchView();
    } else keys.delete(k);
  }
  container.addEventListener("keydown", (e) => key(e, true), opts);
  window.addEventListener("keyup", (e) => {
    keys.delete(e.key.toLowerCase());
  }, opts);
  window.addEventListener("blur", () => keys.clear(), opts);
  container.querySelectorAll<HTMLButtonElement>("[data-key]").forEach((b) => {
    const k = b.dataset.key!;
    b.addEventListener("pointerdown", (e) => {
      b.setPointerCapture(e.pointerId);
      keys.add(k);
    }, opts);
    b.addEventListener("lostpointercapture", () => keys.delete(k), opts);
    b.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        keys.add(k);
      }
    }, opts);
    b.addEventListener("keyup", () => keys.delete(k), opts);
  });
  const desired = new T.Vector3(), look = new T.Vector3();
  function frame(now: number) {
    if (dead || !renderer) return;
    const dt = Math.min(.06, (now - last) / 1000);
    last = now;
    t += dt;
    const forward = keys.has("w") || keys.has("arrowup"),
      brake = keys.has("s") || keys.has("arrowdown"),
      steer = Number(keys.has("a") || keys.has("arrowleft")) -
        Number(keys.has("d") || keys.has("arrowright"));
    speed += ((forward ? 5.2 : 0) - (brake ? (speed > 0 ? 9 : 2) : 0) - speed * .29) * dt;
    speed = T.MathUtils.clamp(speed, -2.4, 14);
    heading += steer * Math.sign(speed) * Math.min(Math.abs(speed) * .21, 1.25) * dt;
    const x = boat.position.x - Math.sin(heading) * speed * dt,
      z = boat.position.z - Math.cos(heading) * speed * dt;
    const blocked = Math.abs(x) < 4.4 && Math.abs(z + 29) < 12.7 ||
      Math.abs(x - 29) < 4.5 && Math.abs(z + 42) < 10 || x < -24 || Math.abs(x) > 71 || z < -77 ||
      z > 58;
    if (blocked) speed *= -.22;
    else boat.position.set(x, swellHeight(x, z, t), z);
    boat.rotation.set(Math.sin(t * 2.5) * .008 + speed * .004, heading, -steer * speed * .011, "YXZ");
    const stop = stops[step];
    if (
      stop &&
      Math.hypot(boat.position.x - stop.x, boat.position.z - stop.z) < (step === 2 ? 3.4 : 4.45) &&
      (step !== 2 || Math.abs(speed) * 1.944 < 3)
    ) {
      step++;
      objective();
    }
    marker.position.y = .26 + Math.sin(t * 3) * .05;
    speedLabel.textContent = `${Math.round(Math.abs(speed) * 1.944)} kn`;
    party.rotation.z = .009 * Math.sin(t * .72);
    party.position.y = swellHeight(party.position.x, party.position.z, t) * .65;
    moored.rotation.z = .012 * Math.cos(t * .67);
    partyCast.forEach(({ pivot, yaw }, i) => {
      const phase = t * 1.13 + i * 1.7;
      pivot.rotation.y = yaw + .09 * Math.sin(phase);
      pivot.rotation.z = .012 * Math.sin(phase * .8);
      pivot.rotation.x = .014 * Math.cos(phase * 1.37);
    });
    guests.forEach(({ g, arms }, i) => {
      const beat = t * 2.7 + i * 1.4;
      g.rotation.z = .07 * Math.sin(beat);
      g.position.y = 1.65 + .055 * Math.abs(Math.sin(beat));
      arms.forEach((arm, j) => {
        arm.rotation.z = (j ? 1 : -1) * (.66 + .6 * Math.sin(beat + j));
        arm.rotation.x = -.45 + .38 * Math.cos(beat + j);
      });
    });
    ripples.offset.set((t * .012) % 1, (t * .005) % 1);
    const pos = waterGeo.attributes.position, normals = waterGeo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const swell = x * .16 + z * .21 + t * .85, cross = x * .27 - z * .12 + t * 1.03;
      pos.setY(i, .11 * Math.sin(swell) + .065 * Math.sin(cross));
      const dx = .0176 * Math.cos(swell) + .01755 * Math.cos(cross);
      const dz = .0231 * Math.cos(swell) - .0078 * Math.cos(cross);
      normals.setXYZ(i, -dx, 1, -dz);
    }
    pos.needsUpdate = true;
    normals.needsUpdate = true;
    for (const { vessel, patch } of contact) {
      const { x, z } = vessel.position;
      const yaw = vessel.rotation.y;
      const sine = Math.sin(yaw), cosine = Math.cos(yaw);
      patch.position.set(x, 0, z);
      patch.rotation.y = yaw;
      const points = patch.geometry.attributes.position;
      for (let i = 0; i < points.count; i++) {
        const u = points.getX(i), v = points.getZ(i);
        points.setY(i, swellHeight(x + u * cosine + v * sine, z - u * sine + v * cosine, t) + .088);
      }
      points.needsUpdate = true;
    }
    trail += dt;
    if (trail > .105 && Math.abs(speed) > 1) {
      trail = 0;
      for (const side of [-1, 1]) {
        const w = wakePool[wakeIdx++ % wakePool.length];
        w.age = 0;
        w.side = side;
        w.angle = heading;
        w.force = Math.min(1, Math.abs(speed) / 7);
        w.m.position.set(
          boat.position.x + Math.sin(heading) * 2.94 + side * .65 * Math.cos(heading),
          .12,
          boat.position.z + Math.cos(heading) * 2.94 - side * .65 * Math.sin(heading),
        );
        w.m.rotation.y = heading + side * .43;
      }
    }
    for (const w of wakePool) {
      w.age += dt;
      w.m.visible = w.age < 1.72;
      if (!w.m.visible) continue;
      w.m.position.x += dt * w.side * Math.cos(w.angle);
      w.m.position.z -= dt * w.side * Math.sin(w.angle);
      w.m.position.y = swellHeight(w.m.position.x, w.m.position.z, t) + .063;
      w.m.scale.set(.82 + w.age * .69, 2.15 + w.age * .85, 1);
      w.m.material.opacity = .78 * w.force * (1 - w.age / 1.72);
    }
    if (cameraIndex === 1) {
      desired.set(3.33, 3.61, -17.8);
      look.set(0, 2.95, -22.0);
    } else if (cameraIndex === 2) {
      desired.set(17, 5.5, -13.3);
      look.set(.2, 2, -29);
    } else {
      desired.set(boat.position.x + Math.sin(heading) * 8 + Math.cos(heading) * 2.15, 3.9,
        boat.position.z + Math.cos(heading) * 8 - Math.sin(heading) * 2.15);
      look.set(boat.position.x - Math.sin(heading) * 4, 1, boat.position.z - Math.cos(heading) * 4);
    }
    camera.position.lerp(desired, 1 - Math.exp(-dt * 5));
    camera.lookAt(look);
    renderer.render(scene, camera);
  }
  function resize() {
    if (!renderer) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  void createReviewRenderer(canvas).then((r) => {
    if (dead) {
      r.dispose();
      return;
    }
    renderer = r;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.06;
    canvas.dataset.renderer = rendererLabel(r);
    canvas.dataset.ready = "true";
    resize();
    last = performance.now();
    void r.setAnimationLoop(frame);
  }).catch(() => {
    if (!dead) {
      status.textContent = "The marina requires WebGPU or WebGL 2. Check browser graphics settings.";
    }
  });
  return () => {
    dead = true;
    abort.abort();
    observer.disconnect();
    if (renderer) {
      void renderer.setAnimationLoop(null);
      renderer.dispose();
    }
    releaseModel(scene);
    clearFinishes();
    if (scene.environment !== reflectedSky) scene.environment?.dispose();
    reflectedSky.dispose();
    sky.dispose();
    container.replaceChildren();
  };
}

function swellHeight(x: number, z: number, time: number) {
  return .11 * Math.sin(x * .16 + z * .21 + time * .85) +
    .065 * Math.sin(x * .27 - z * .12 + time * 1.03);
}

function waterContactTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 12, 32, 32, 32);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(.63, "#ffffff78");
  gradient.addColorStop(1, "#ffffff00");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(canvas);
}

function wakeFoamTexture() {
  const size = 96;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (2 * x - size) / size;
      const v = (2 * y - size) / size;
      const wash = Math.max(0, 1 - Math.hypot(u * 1.12 + .19 * Math.sin(v * 7), v));
      const streak = .53 + .47 * Math.sin(x * 1.39 + Math.sin(y * .39) * 2.4);
      const i = (y * size + x) * 4;
      pixels.set([255, 255, 255, Math.round(255 * wash * wash * streak)], i);
    }
  }
  const texture = new T.DataTexture(pixels, size, size);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function releaseModel(root: T.Object3D) {
  const textures = new Set<T.Texture>(),
    materials = new Set<T.Material>(),
    geometries = new Set<T.BufferGeometry>();
  root.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
      for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value);
    }
    if (object instanceof T.SkinnedMesh) object.skeleton.dispose();
  });
  textures.forEach((texture) => {
    texture.dispose();
    const bitmap = texture.source.data;
    if (typeof ImageBitmap !== "undefined" && bitmap instanceof ImageBitmap) bitmap.close();
  });
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}

function windRippleTexture() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  // Integer frequencies make this layered normal field seamless in both axes.
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x * Math.PI * 2 / size, v = y * Math.PI * 2 / size;
      const wind = Math.cos(2 * u + 7 * v + .72 * Math.sin(u + 2 * v));
      const cross = Math.cos(4 * u - 9 * v + .6 * Math.sin(3 * u - v));
      const fine = Math.cos(5 * u + 16 * v + Math.sin(u - v));
      const nx = .1 * wind + .13 * cross + .055 * fine;
      const ny = .27 * wind - .22 * cross + .18 * fine;
      const length = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
      pixels[i] = 127.5 + 127.5 * nx / length;
      pixels[i + 1] = 127.5 + 127.5 * ny / length;
      pixels[i + 2] = 127.5 + 127.5 / length;
      pixels[i + 3] = 255;
    }
  }
  const map = new T.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.repeat.set(51, 39);
  map.needsUpdate = true;
  return map;
}
