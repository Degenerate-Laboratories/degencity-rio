import { loadRealisticReviewModel } from "../content/realistic/models";
import * as T from "three/webgpu";
import { createReviewRenderer, rendererLabel } from "./renderer";
import { batch, box, clearFinishes, guest, oval, pole, speedboat, yacht } from "./marina-gym/models";
import "./marina-gym.css";

const stops = [{ x: -9, z: 15, label: "Pass the outer channel buoys" }, {
  x: 4,
  z: -7,
  label: "Turn through the inner channel",
}, { x: 7, z: -24, label: "Ease alongside the party yacht below 3 knots" }];
export function mountMarinaGym(container: HTMLElement): () => void {
  container.innerHTML =
    `<section class="marina-gym"><header><div><h2>Marina Gym</h2><p>Marina da Glória · Guanabara Bay</p></div><a href="#museum/art/marina-party">View visual target</a><button data-view>Party camera</button><button data-reset>Restart</button></header><div class="marina-stage"><canvas tabindex="0" aria-label="Speedboat helm. W or up arrow accelerates, S or down arrow brakes or reverses, A and D steer, C changes camera, R restarts."></canvas><span class="marina-speed">0 kn</span><div class="marina-objective" role="status">Preparing the bay…</div></div><footer><span>W/S throttle &amp; brake · A/D steer · C camera · R restart</span><div aria-label="Helm controls"><button data-key="a" aria-label="Steer port">←</button><button data-key="w">Throttle</button><button data-key="s">Brake / reverse</button><button data-key="d" aria-label="Steer starboard">→</button></div></footer></section>`;
  const get = <E extends HTMLElement>(s: string) => container.querySelector<E>(s)!;
  const canvas = get<HTMLCanvasElement>("canvas"),
    status = get(".marina-objective"),
    speedLabel = get(".marina-speed"),
    view = get("button[data-view]");
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xc1c9bc, .0062);
  const camera = new T.PerspectiveCamera(54, 1, .15, 650);
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 128;
  skyCanvas.height = 64;
  const ctx = skyCanvas.getContext("2d")!, gradient = ctx.createLinearGradient(0, 0, 0, 64);
  gradient.addColorStop(0, "#628996");
  gradient.addColorStop(.61, "#cbd1be");
  gradient.addColorStop(1, "#edc69c");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 64);
  const sky = new T.CanvasTexture(skyCanvas);
  sky.colorSpace = T.SRGBColorSpace;
  scene.background = sky;
  scene.add(new T.HemisphereLight(0xfff5de, 0x93acaa, 1.85));
  const sun = new T.DirectionalLight(0xffdfb3, 2.5);
  sun.position.set(-55, 48, -30);
  scene.add(sun);
  const ripples = windRippleTexture();
  const reflectedSky = sky.clone();
  reflectedSky.mapping = T.EquirectangularReflectionMapping;
  reflectedSky.needsUpdate = true;
  const waterGeo = new T.PlaneGeometry(480, 480, 80, 80);
  waterGeo.rotateX(-Math.PI / 2);
  const sea = new T.Mesh(
    waterGeo,
    new T.MeshStandardMaterial({
      color: 0x356168,
      roughness: .26,
      metalness: .29,
      normalMap: ripples,
      normalScale: new T.Vector2(.66, .66),
      envMap: reflectedSky,
      envMapIntensity: .88,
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
    box(world, [0xc6beb0, 0xd0cec2, 0xa4aaa1][i % 3], -54 - i % 3 * 2, h / 2, z, 7, h, 5);
    for (let j = 2; j < h; j += 2.4) box(world, 0x637675, -50.46 - i % 3 * 2, j, z, .12, .75, 4.4);
  }
  for (let i = 0; i < 4; i++) {
    const z = 26 - i * 17;
    box(world, 0xa48867, -34, .8, z, 19, .36, 1.6);
    for (const x of [-42, -34, -26]) pole(world, 0x504c3f, x, .48, z, .19, 1.65);
    const tender = speedboat(i % 2 ? 0x7c4137 : 0x345766);
    tender.position.set(-31, 0, z - 2.25);
    tender.rotation.y = Math.PI / 2;
    scene.add(tender);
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
  const moored = yacht();
  moored.scale.setScalar(.77);
  moored.rotation.y = .32;
  moored.position.set(29, 0, -42);
  scene.add(moored);
  const guests = Array.from({ length: 3 }, (_, i) => {
    const person = guest(i);
    person.g.position.set(i - 1, 1.65, 4 + (i % 2) * 1.5);
    person.g.rotation.y = .5 + i * 1.9;
    moored.add(person.g);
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

  const boat = speedboat();
  scene.add(boat);
  const marker = new T.Mesh(
    new T.TorusGeometry(2.3, .1, 8, 48),
    new T.MeshBasicMaterial({ color: 0xffcc65 }),
  );
  marker.rotation.x = Math.PI / 2;
  scene.add(marker);
  const wakePool = Array.from({ length: 38 }, () => {
    const m = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ color: 0xe8f6ec, transparent: true, opacity: 0, depthWrite: false }),
    );
    m.rotation.order = "YXZ";
    m.rotation.x = -Math.PI / 2;
    scene.add(m);
    return { m, age: 9, side: 1, angle: 0 };
  });
  let speed = 0,
    heading = 0,
    step = 0,
    partyCam = false,
    t = 0,
    last = 0,
    trail = 0,
    wakeIdx = 0,
    dead = false,
    backend = "";
  let castCount = 0;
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
  function switchView() {
    partyCam = !partyCam;
    view.textContent = partyCam ? "Helm camera" : "Party camera";
    view.setAttribute("aria-pressed", String(partyCam));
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
    if (partyCam) switchView();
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
    else boat.position.set(x, Math.sin(t * 2.5) * .04, z);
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
    trail += dt;
    if (trail > .105 && Math.abs(speed) > 1) {
      trail = 0;
      for (const side of [-1, 1]) {
        const w = wakePool[wakeIdx++ % wakePool.length];
        w.age = 0;
        w.side = side;
        w.angle = heading;
        w.m.position.set(
          boat.position.x + Math.sin(heading) * 2.25 + side * .65 * Math.cos(heading),
          .2,
          boat.position.z + Math.cos(heading) * 2.25 - side * .65 * Math.sin(heading),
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
      w.m.scale.set(.28 + w.age * .45, 1 + w.age * .48, 1);
      w.m.material.opacity = .7 * (1 - w.age / 1.72);
    }
    if (partyCam) {
      desired.set(2.95, 3.63, -17.7);
      look.set(-.1, 2.84, -21.85);
    } else {
      desired.set(boat.position.x + Math.sin(heading) * 8, 4.3, boat.position.z + Math.cos(heading) * 8);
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
    backend = rendererLabel(r);
    canvas.dataset.renderer = backend;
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
    sky.dispose();
    container.replaceChildren();
  };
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
      const ny = .46 * wind - .23 * cross + .19 * fine;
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
