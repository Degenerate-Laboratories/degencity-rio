// The car shop: a panel over the game (opened by the `carshop` QA code) that renders a procedural car on a small
// turntable and lets the player pick the model, its wheels, accessories, tail-lamp colour and paint — each with a
// price that adds to a running total (display only, nothing is spent). "Buy & Spawn" drops the chosen model at the
// player with the chosen paint. Wheels and accessories show live in the preview here; the in-world car wears them in
// a later pass (the city traffic renderer is instanced). Built like the gun-shop panel in venues.ts.
import * as T from "three/webgpu";
import { cars } from "../drive/cars";
import { designOf, type PartFlags } from "../gyms/driving/car-geometry";
import { buildProceduralCar, type CarLook, type WheelStyle } from "../gyms/driving/procedural-car";
import { reais } from "./money";
import { ACCESSORIES, LAMPS, MODEL_INFO, SHOP_MODELS, WHEELS, type ShopModel } from "./car-shop-catalog";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
const carOf = (id: string) => cars.find(c => c.id === id)!;

export interface CarShopHooks {
  /** Drop the chosen model at the player and seat them in it, painted `paint`. True when it spawned. */
  spawn(model: string, paint: number): boolean;
  /** Freeze the player's controls while the menu is up, and restore them on close. */
  setPaused(paused: boolean): void;
}

export function createCarShop(hooks: CarShopHooks) {
  const panel = document.getElementById("carshop") as HTMLDivElement;
  const canvas = document.getElementById("carshop-view") as HTMLCanvasElement;
  const opts = document.getElementById("carshop-opts") as HTMLDivElement;
  const nameTag = document.getElementById("carshop-name") as HTMLDivElement;

  // Configuration state.
  let model: ShopModel = "jaguar";
  let parts = new Set<keyof PartFlags>();
  let wheel: WheelStyle = "star";
  let lamp = LAMPS[0].id;
  let paint = carOf(model).colors[0];
  function reset(to: ShopModel) {
    model = to;
    const avail = MODEL_INFO[to].parts, on = designOf(to)?.parts ?? {};
    parts = new Set(avail.filter(f => on[f]));
    wheel = "star"; lamp = LAMPS[0].id; paint = carOf(to).colors[0];
  }
  reset("jaguar");

  function look(): CarLook {
    const p: Partial<PartFlags> = {};
    for (const a of ACCESSORIES) p[a.flag] = parts.has(a.flag);
    return { parts: p, wheel, lamp, paint };
  }
  function price() {
    let n = MODEL_INFO[model].basePrice;
    for (const a of ACCESSORIES) if (parts.has(a.flag)) n += a.price;
    n += WHEELS.find(w => w.id === wheel)!.price;
    n += LAMPS.find(l => l.id === lamp)!.price;
    return n;
  }

  // ---- Options panel ----------------------------------------------------------------------------------------------
  function draw() {
    const spec = carOf(model), avail = MODEL_INFO[model].parts;
    const chip = (act: string, val: string, label: string, on: boolean, tag = "") =>
      `<button data-act="${act}" data-val="${val}" class="${on ? "on" : ""}">${label}${tag ? `<em>${tag}</em>` : ""}</button>`;
    nameTag.textContent = `${spec.name} · ${spec.cls}`;
    opts.innerHTML = `
      <b>CAR SHOP</b>
      <div class="grp"><label>Model</label><div class="row">${SHOP_MODELS.map(m =>
        chip("model", m, carOf(m).name, m === model, reais(MODEL_INFO[m].basePrice))).join("")}</div></div>
      <div class="grp"><label>Wheels</label><div class="row">${WHEELS.map(w =>
        chip("wheel", w.id, w.label, w.id === wheel, w.price ? reais(w.price) : "incl.")).join("")}</div></div>
      <div class="grp"><label>Paint</label><div class="row swatches">${spec.colors.map(c =>
        `<button data-act="paint" data-val="${c}" class="sw ${c === paint ? "on" : ""}" style="background:${hex(c)}" aria-label="paint"></button>`).join("")}</div></div>
      <div class="grp"><label>Tail lamps</label><div class="row swatches">${LAMPS.map(l =>
        `<button data-act="lamp" data-val="${l.id}" class="sw ${l.id === lamp ? "on" : ""}" style="background:${hex(l.id)}" title="${l.label}${l.price ? " · " + reais(l.price) : ""}" aria-label="${l.label}"></button>`).join("")}</div></div>
      <div class="grp"><label>Accessories</label><div class="row">${ACCESSORIES.filter(a => avail.includes(a.flag)).map(a =>
        chip("acc", a.flag, a.label, parts.has(a.flag), a.price ? reais(a.price) : "free")).join("")}</div></div>
      <div class="total"><span>Total</span><b>${reais(price())}</b></div>
      <button data-act="buy" class="buy">Buy &amp; Spawn</button>
      <small>Price is a quote — nothing is charged · drag the car to spin · Esc closes</small>`;
  }

  function onClick(event: MouseEvent) {
    const b = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!b) return;
    const act = b.dataset.act, val = b.dataset.val;
    if (act === "buy") { hooks.spawn(model, paint); open(false); return; }
    switch (act) {
      case "model": reset(val as ShopModel); break;
      case "wheel": wheel = val as WheelStyle; break;
      case "paint": paint = Number(val); break;
      case "lamp": lamp = Number(val); break;
      case "acc": { const f = val as keyof PartFlags; parts.has(f) ? parts.delete(f) : parts.add(f); break; }
      default: return;
    }
    rebuild(); draw();
    // draw() replaced the buttons; put focus back on the one that was activated so keyboard users keep their place.
    opts.querySelector<HTMLElement>(`[data-act="${act}"][data-val="${val ?? ""}"]`)?.focus();
  }

  // ---- 3D turntable preview ---------------------------------------------------------------------------------------
  let renderer: T.WebGPURenderer | undefined, scene: T.Scene, camera: T.PerspectiveCamera;
  const carGroup = new T.Group();
  let ready: Promise<void> | undefined, running = false, auto = true, dragging = false, lastX = 0, spin = 0;

  function initRenderer() {
    if (ready) return ready;
    renderer = new T.WebGPURenderer({ canvas, forceWebGL: true, antialias: true, alpha: true });
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(32, 1.6, 0.05, 100);
    camera.position.set(3.8, 1.9, 5.0); camera.lookAt(0, 0.5, 0);
    scene.add(new T.HemisphereLight(0xfff0de, 0x30343a, 1.5));
    const key = new T.DirectionalLight(0xffdeb5, 2.3); key.position.set(-4, 6, 5); scene.add(key);
    const rim = new T.DirectionalLight(0xabcfe4, 1.2); rim.position.set(3, 4, -4); scene.add(rim);
    const floor = new T.Mesh(new T.CircleGeometry(4, 48).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ color: 0x15181c, roughness: 0.9 }));
    scene.add(floor, carGroup);
    ready = renderer.init().then(() => { rebuild(); });
    return ready;
  }

  /** Dispose everything the preview car owns, then build it from the current look. */
  function rebuild() {
    for (const node of carGroup.children.slice()) {
      (node as T.Object3D).traverse(o => {
        const m = o as T.Mesh;
        if (!m.isMesh) return;
        m.geometry?.dispose();
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat?.dispose();
      });
    }
    carGroup.clear();
    const spec = carOf(model), kit = buildProceduralCar(spec, look()), design = designOf(model);
    if (kit.chassis) carGroup.add(kit.chassis);
    if (kit.wheel && design) for (const [z, r, , halfTrack] of design.axles) for (const side of [-1, 1]) {
      const w = kit.wheel.clone(true);
      if (side < 0) w.scale.x *= -1;
      w.position.set(side * halfTrack, r, z);
      carGroup.add(w);
    }
  }

  function resize() {
    if (!renderer) return;
    const w = canvas.clientWidth || 480, h = canvas.clientHeight || 300;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  let last = performance.now();
  function frame() {
    if (!running || !renderer) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (auto && !dragging) spin += dt * 0.5;
    carGroup.rotation.y = spin;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => { if (dragging) { spin += (e.clientX - lastX) * 0.01; lastX = e.clientX; } });
  canvas.addEventListener("pointerup", e => { dragging = false; try { canvas.releasePointerCapture(e.pointerId); } catch { /* */ } });

  // ---- Open / close -----------------------------------------------------------------------------------------------
  let shopOpen = false;
  function open(on: boolean) {
    shopOpen = on; panel.hidden = !on;
    hooks.setPaused(on);
    if (on) {
      if (document.pointerLockElement) document.exitPointerLock();
      draw();
      void initRenderer().then(() => {
        if (!shopOpen) return; // closed again before the renderer finished initialising — don't start a hidden loop
        resize(); if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
      });
    } else {
      running = false;
    }
  }
  panel.hidden = true;
  panel.addEventListener("click", onClick);
  // Taken ahead of the game's keys, like the gun shop: Esc would otherwise open the map.
  window.addEventListener("keydown", event => {
    if (!shopOpen || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.code !== "Escape" && event.code !== "Backquote") return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (!event.repeat) open(false);
  }, { capture: true });
  window.addEventListener("resize", () => { if (shopOpen) resize(); });

  return {
    open,
    get busy() { return shopOpen; },
    dispose() {
      running = false; open(false);
      renderer?.dispose();
    },
  };
}
