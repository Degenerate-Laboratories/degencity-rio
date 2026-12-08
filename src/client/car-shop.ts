import {localizeMarkup,setUiText} from "./ui-text";
// The car shop: a panel over the game (opened by the `carshop` QA code) that renders a procedural car on a small
// turntable and lets the player pick the model, its wheels, accessories, tail-lamp colour and paint — each with a
// price that adds to a running total (display only, nothing is spent). "Buy & Spawn" drops the chosen model at the
// player with the chosen paint. Wheels and accessories show live in the preview here; the in-world car wears them in
// a later pass (the city traffic renderer is instanced). Built like the gun-shop panel in venues.ts.
import * as T from "three/webgpu";
import { cars } from "../drive/cars";
import { designOf, type PartFlags } from "../gyms/driving/car-geometry";
import { bikeModels, buildProceduralCar, type CarLook, type WheelStyle } from "../gyms/driving/procedural-car";
import { reais } from "./money";
import { ACCESSORIES, CLASSES, LAMPS, MODEL_INFO, WHEELS, type ShopModel } from "./car-shop-catalog";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
const carOf = (id: string) => cars.find(c => c.id === id)!;

export interface CarShopHooks {
  /** Drop the chosen model at the player and seat them in it, painted `paint`. True when it spawned. */
  spawn(model: string, paint: number, look?: CarLook): boolean;
  /** Freeze the player's controls while the menu is up, and restore them on close. */
  setPaused(paused: boolean): void;
}

export function createCarShop(hooks: CarShopHooks) {
  const panel = document.getElementById("carshop") as HTMLDivElement;
  const canvas = document.getElementById("carshop-view") as HTMLCanvasElement;
  const opts = document.getElementById("carshop-opts") as HTMLDivElement;
  const nameTag = document.getElementById("carshop-name") as HTMLDivElement;

  // Wizard state: pick a class, then a model, then customise it.
  type Step = "class" | "model" | "custom";
  let step: Step = "class";
  let cls = CLASSES[0].id;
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
  const classOf = (id: string) => CLASSES.find(c => c.id === id) ?? CLASSES[0];
  reset("jaguar");

  function look(): CarLook {
    const p: Partial<PartFlags> = {};
    for (const a of ACCESSORIES) p[a.flag] = parts.has(a.flag);
    return { parts: p, wheel, lamp, paint };
  }
  function price() {
    let n = MODEL_INFO[model].basePrice;
    for (const a of ACCESSORIES) if (parts.has(a.flag)) n += a.price;
    if (!bikeModels.has(model)) n += WHEELS.find(w => w.id === wheel)!.price;
    n += LAMPS.find(l => l.id === lamp)!.price;
    return n;
  }

  // ---- Options panel (a three-step wizard: class → model → customise) ---------------------------------------------
  const chip = (act: string, val: string, label: string, on: boolean, tag = "", cn = "") =>
    `<button data-act="${act}" data-val="${val}" class="${cn}${on ? " on" : ""}">${label}${tag ? `<em>${tag}</em>` : ""}</button>`;

  function draw() {
    const spec = carOf(model), avail = MODEL_INFO[model].parts, group = classOf(cls);
    if (step === "class") {
      setUiText(nameTag, "Choose a class");
      opts.innerHTML = `
        <b>CAR SHOP</b>
        <div class="crumb">Step 1 of 3 · Class</div>
        <div class="grp"><label>Class</label><div class="row pick">${CLASSES.map(c =>
          chip("class", c.id, c.label, c.id === cls, `${c.models.length} model${c.models.length > 1 ? "s" : ""}`)).join("")}</div></div>
        <small>Pick a class, then a model, then paint &amp; accessories · Esc closes</small>`;
      localizeMarkup(opts);
      return;
    }
    if (step === "model") {
      setUiText(nameTag, `${group.label} · ${spec.name}`);
      opts.innerHTML = `
        <b>CAR SHOP</b>
        <button data-act="back" class="back">‹ Classes</button>
        <div class="crumb">Step 2 of 3 · ${group.label} model</div>
        <div class="grp"><label>Model</label><div class="row pick">${group.models.map(m =>
          chip("model", m, carOf(m).name, m === model, reais(MODEL_INFO[m].basePrice))).join("")}</div></div>
        <small>Choose a model to customise it · Esc closes</small>`;
      localizeMarkup(opts);
      return;
    }
    setUiText(nameTag, `${spec.name} · ${spec.cls}`);
    opts.innerHTML = `
      <b>CAR SHOP</b>
      <button data-act="back" class="back">‹ ${group.label} models</button>
      <div class="crumb">Step 3 of 3 · ${spec.name}</div>
      ${bikeModels.has(model) ? "" : `<div class="grp"><label>Wheels</label><div class="row">${WHEELS.map(w =>
        chip("wheel", w.id, w.label, w.id === wheel, w.price ? reais(w.price) : "incl.")).join("")}</div></div>`}
      <div class="grp"><label>Paint</label><div class="row swatches">${spec.colors.map(c =>
        `<button data-act="paint" data-val="${c}" class="sw ${c === paint ? "on" : ""}" style="background:${hex(c)}" aria-label="paint"></button>`).join("")}</div></div>
      <div class="grp"><label>Tail lamps</label><div class="row swatches">${LAMPS.map(l =>
        `<button data-act="lamp" data-val="${l.id}" class="sw ${l.id === lamp ? "on" : ""}" style="background:${hex(l.id)}" title="${l.label}${l.price ? " · " + reais(l.price) : ""}" aria-label="${l.label}"></button>`).join("")}</div></div>
      ${avail.length ? `<div class="grp"><label>Accessories</label><div class="row">${ACCESSORIES.filter(a => avail.includes(a.flag)).map(a =>
        chip("acc", a.flag, a.label, parts.has(a.flag), a.price ? reais(a.price) : "free")).join("")}</div></div>` : ""}
      <div class="total"><span>Total</span><b>${reais(price())}</b></div>
      <button data-act="buy" class="buy">Buy &amp; Spawn</button>
      <button data-act="spin" class="spin">${auto ? "⟳ Auto-spin: on" : "✋ Manual — drag to turn"}</button>
      <small>Price is a quote — nothing is charged · drag the car to spin · Esc closes</small>`;
    localizeMarkup(opts);
  }

  function onClick(event: MouseEvent) {
    const b = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!b) return;
    const act = b.dataset.act, val = b.dataset.val;
    if (act === "buy") { hooks.spawn(model, paint, look()); open(false); return; }
    if (act === "spin") { auto = !auto; draw(); opts.querySelector<HTMLElement>('[data-act="spin"]')?.focus(); return; }
    switch (act) {
      case "back": step = step === "custom" ? "model" : "class"; break;
      case "class": cls = val!; reset(classOf(val!).models[0]); step = "model"; break;
      case "model": reset(val as ShopModel); step = "custom"; break;
      case "wheel": wheel = val as WheelStyle; break;
      case "paint": paint = Number(val); break;
      case "lamp": lamp = Number(val); break;
      case "acc": { const f = val as keyof PartFlags; parts.has(f) ? parts.delete(f) : parts.add(f); break; }
      default: return;
    }
    rebuild(); draw();
    // draw() replaced the buttons. For an in-place change (paint/wheel/lamp/accessory) the same button is still there,
    // so refocus it; a step change (class/model/back) removes it, so focus the new step's first control instead.
    const same = opts.querySelector<HTMLElement>(`[data-act="${act}"][data-val="${val ?? ""}"]`);
    (same ?? opts.querySelector<HTMLElement>("[data-act]"))?.focus();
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

  canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); if (auto) { auto = false; draw(); } });
  canvas.addEventListener("pointermove", e => { if (dragging) { spin += (e.clientX - lastX) * 0.01; lastX = e.clientX; } });
  canvas.addEventListener("pointerup", e => { dragging = false; try { canvas.releasePointerCapture(e.pointerId); } catch { /* */ } });

  // ---- Open / close -----------------------------------------------------------------------------------------------
  let shopOpen = false;
  function open(on: boolean) {
    shopOpen = on; panel.hidden = !on;
    hooks.setPaused(on);
    if (on) {
      if (document.pointerLockElement) document.exitPointerLock();
      step = "class"; // always start the wizard at class selection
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
