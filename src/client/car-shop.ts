// The showroom garage (opened by the `carshop` QA code): a full-screen dealership floor with every shop model (procedural and GLB) on
// its own plinth, in class order, and a frosted panel on the right. Three steps:
//   home   — the whole floor from the mezzanine; the panel lists the classes.
//   floor  — the camera walks the row of cars; ‹ › (or the arrow keys) step model to model, across classes.
//   garage — the chosen car on its turntable; paint & finish, rims, glass tint, engine stage and accessories.
// Every model keeps one saved build (garage-loadout.ts). Changes preview on the car on the floor; Cancel restores the
// saved build, Factory previews the defaults, Fit & Assign saves the build and drops the car at the player to drive.
// The car on the road is restyled by the same car-finish.ts restyle the preview uses, and its engine stage is applied
// to the spawned car's simulation (city-fleet.ts). Prices are a quote only: nothing is taken from the wallet.
import * as T from "three/webgpu";
import { reflector } from "three/tsl";
import { cars, cityBikeTune, type CarSpec } from "../drive/cars";
import { restyleMaterial } from "../gyms/driving/car-finish";
import { designOf, type PartFlags } from "../gyms/driving/car-geometry";
import { bikeModels, buildProceduralCar, type CarLook, type WheelStyle } from "../gyms/driving/procedural-car";
import { reais } from "./money";
import { loadCarKit } from "../gyms/driving/carview";
import { loadTraffic } from "../gyms/driving/assets";
import { ACCESSORIES, accessoryLabel, BRAKES, GLB_MODELS, STREET_BIKE, CALIPERS, CLASSES, ENGINES, FINISHES, FLOOR, LAMPS, MODEL_INFO, PAINTS, PAINT_PRICE, TINTS, WHEELS,
  brakesOf, classOfModel, engineOf, slotsFor, tuneBrakes, tuneSpec, type ShopModel } from "./car-shop-catalog";
import { garageStorage, openGarage, type Garage, type Loadout } from "./garage-loadout";
import { localizeMarkup, setUiText, uiText } from "./ui-text";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
const showroomCars = cars.map(c => bikeModels.has(c.id) ? {...c, ...cityBikeTune(c.id, c.mass)} : c);
const carOf = (id: string) => id === "bike" ? STREET_BIKE : showroomCars.find(c => c.id === id)!;
const isBike = (m: ShopModel) => m === "bike" || bikeModels.has(m);

export interface CarShopHooks {
  /** Drop the chosen model at the player and seat them in it, painted `paint`. True when it spawned. */
  spawn(model: string, paint: number, look?: CarLook): boolean;
  /** Freeze the player's controls while the menu is up, and restore them on close. */
  setPaused(paused: boolean): void;
}

// ---- Loadout ↔ look ------------------------------------------------------------------------------------------------
const garages = new Map<ShopModel, Garage>();
function garageOf(m: ShopModel) {
  let g = garages.get(m);
  if (!g) garages.set(m, g = openGarage(garageStorage, m, slotsFor(m, carOf(m), isBike(m))));
  return g;
}
function lookOf(m: ShopModel, l: Loadout): CarLook {
  const parts: Partial<PartFlags> = {};
  for (const a of ACCESSORIES) if (MODEL_INFO[m].parts.includes(a.flag)) parts[a.flag] = l["acc." + a.flag] === "on";
  return {
    // A slot the model does not offer (a GLB body has no lamp lens, the Trovão no paint) stays undefined, not NaN.
    parts, paint: l.paint ? parseInt(l.paint, 16) : undefined, lamp: l.lamp ? parseInt(l.lamp, 16) : undefined, finish: l.finish as CarLook["finish"],
    wheel: l.wheel as WheelStyle | undefined, tint: l.tint as CarLook["tint"], engine: l.engine,
    brakes: l.brakes, caliper: l.caliper ? parseInt(l.caliper, 16) : undefined,
  };
}
/** Quote: the base price plus every non-factory choice (factory-fitted parts are included). */
function quote(m: ShopModel, l: Loadout, g: Garage) {
  const spec = carOf(m);
  let n = MODEL_INFO[m].basePrice;
  if (l.paint && !spec.colors.includes(parseInt(l.paint, 16))) n += PAINT_PRICE;
  n += FINISHES.find(f => f.id === l.finish)?.price ?? 0;
  n += l.lamp ? LAMPS.find(x => x.id === parseInt(l.lamp, 16))?.price ?? 0 : 0;
  n += engineOf(l.engine).price;
  n += brakesOf(l.brakes).price;
  if (l.caliper) n += CALIPERS.find(c => c.id === parseInt(l.caliper, 16))!.price;
  if (l.wheel && !g.isFactory("wheel")) n += WHEELS.find(w => w.id === l.wheel)!.price;
  if (l.tint) n += TINTS.find(t => t.id === l.tint)!.price;
  for (const a of ACCESSORIES) if (l["acc." + a.flag] === "on") n += a.price;
  return n;
}

// ---- Stats (bars normalised across the showroom) -------------------------------------------------------------------
const statDefs: { id: string; label: string; of: (s: CarSpec) => number }[] = [
  { id: "power", label: "Power", of: s => s.torque / s.mass },
  { id: "top", label: "Top speed", of: s => s.topSpeed },
  { id: "grip", label: "Grip", of: s => (s.gripFront + s.gripRear) / 2 },
  { id: "brake", label: "Braking", of: s => s.brakeForce * (s.brakeBoost ?? 1) * (s.brakeBite ?? 1) / s.mass },
];
const range = statDefs.map(d => { const v = FLOOR.map(m => d.of(carOf(m))); return [Math.min(...v), Math.max(...v)]; });
const bar = (i: number, v: number) => Math.min(1, 0.14 + 0.86 * (v - range[i][0]) / Math.max(1e-6, range[i][1] - range[i][0]));
function statsHtml(m: ShopModel, l: Loadout) {
  const base = carOf(m), tuned = tuneBrakes(tuneSpec({ ...base }, l.engine), l.brakes);
  return `<div class="gs-stats">${statDefs.map((d, i) => {
    const a = bar(i, d.of(base)), b = bar(i, d.of(tuned));
    return `<div class="gs-stat"><span>${d.label}</span><i><b style="width:${(a * 100).toFixed(1)}%"></b>${b > a + 0.001 ? `<u style="left:${(a * 100).toFixed(1)}%;width:${((b - a) * 100).toFixed(1)}%"></u>` : ""}</i></div>`;
  }).join("")}<div class="gs-stat-line">${uiText("{0} km/h top", Math.round(tuned.topSpeed * 3.6))} · ${Math.round(tuned.torque)} N·m · ${Math.round(base.mass)} kg</div></div>`;
}

// ---- Canvas textures -----------------------------------------------------------------------------------------------
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
/** Polished cream porcelain, 2×2 tiles per texture with faint grout and a little tile-to-tile variation. */
const tileTex = (rx: number, ry: number) => canvasTex(512, 512, c => {
  for (let i = 0; i < 4; i++) {
    const v = 232 + Math.round((Math.sin(i * 12.9) * 0.5 + 0.5) * 8);
    c.fillStyle = `rgb(${v},${v - 3},${v - 9})`; c.fillRect((i % 2) * 256, (i >> 1) * 256, 256, 256);
  }
  c.strokeStyle = "#cdc6ba"; c.lineWidth = 3;
  for (const p of [1.5, 256, 510.5]) { c.beginPath(); c.moveTo(p, 0); c.lineTo(p, 512); c.moveTo(0, p); c.lineTo(512, p); c.stroke(); }
}, [rx, ry]);
/** White wall cladding: vertical boards with soft shadowed grooves, like the reference showroom. */
const panelTex = (rx: number) => canvasTex(256, 64, c => {
  c.fillStyle = "#f3f1ec"; c.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 32) { c.fillStyle = "#d9d5cd"; c.fillRect(x, 0, 2, 64); c.fillStyle = "#ffffff"; c.fillRect(x + 2, 0, 2, 64); }
}, [rx, 1]);
/** What the tall windows look out on: a bright coastal sky, a granite morro, green hills and a few palms. */
const viewTex = () => canvasTex(2048, 512, c => {
  const sky = c.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, "#8ec9f2"); sky.addColorStop(0.7, "#d9efff"); sky.addColorStop(1, "#f4fbff");
  c.fillStyle = sky; c.fillRect(0, 0, 2048, 512);
  c.fillStyle = "#9cb7a8";
  c.beginPath(); c.moveTo(0, 400); for (let x = 0; x <= 2048; x += 32) c.lineTo(x, 360 - 50 * Math.sin(x / 260) - 30 * Math.sin(x / 97)); c.lineTo(2048, 512); c.lineTo(0, 512); c.fill();
  c.fillStyle = "#7f8c88"; // a rounded granite dome on the skyline
  c.beginPath(); c.moveTo(1180, 420); c.bezierCurveTo(1200, 150, 1330, 120, 1370, 240); c.bezierCurveTo(1390, 300, 1420, 380, 1440, 420); c.fill();
  c.fillStyle = "#5d8a5f";
  c.beginPath(); c.moveTo(0, 470); for (let x = 0; x <= 2048; x += 24) c.lineTo(x, 430 - 22 * Math.sin(x / 140 + 1) - 12 * Math.sin(x / 41)); c.lineTo(2048, 512); c.lineTo(0, 512); c.fill();
  c.strokeStyle = "#3f5a3c"; c.fillStyle = "#3f5a3c"; c.lineWidth = 6;
  for (const px of [160, 420, 760, 1560, 1880]) {
    c.beginPath(); c.moveTo(px, 512); c.quadraticCurveTo(px + 14, 400, px + 6, 300); c.stroke();
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; c.beginPath(); c.ellipse(px + 6 + Math.cos(a) * 34, 300 + Math.sin(a) * 12, 38, 7, a, 0, Math.PI * 2); c.fill(); }
  }
});
/** The info totem's screen beside each plinth. */
function totemTex(m: ShopModel) {
  const spec = carOf(m);
  return canvasTex(256, 512, c => {
    c.fillStyle = "#fbfaf7"; c.fillRect(0, 0, 256, 512);
    c.fillStyle = "#d61f2c"; c.fillRect(0, 0, 256, 120);
    c.fillStyle = hex(spec.colors[0]); c.fillRect(24, 150, 208, 120);
    c.fillStyle = "#ffffff"; c.font = "700 22px system-ui,sans-serif"; c.fillText(uiText(classOfModel(m).label).toUpperCase(), 22, 70, 212);
    c.fillStyle = "#16181b"; c.font = "800 44px Anton,Impact,sans-serif"; c.fillText(spec.name.toUpperCase(), 22, 330);
    c.font = "500 20px system-ui,sans-serif"; c.fillStyle = "#4b4f55";
    c.fillText(uiText("Top speed {0} km/h", Math.round(spec.topSpeed * 3.6)), 22, 372, 212);
    c.fillText(`${Math.round(spec.torque)} N·m · ${spec.mass} kg`, 22, 402);
    c.fillStyle = "#16181b"; c.font = "800 30px system-ui,sans-serif"; c.fillText(reais(MODEL_INFO[m].basePrice), 22, 462);
  });
}
const shadowTex = () => canvasTex(128, 128, c => {
  const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(0,0,0,0.85)"); g.addColorStop(0.55, "rgba(0,0,0,0.45)"); g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
});

// ---- The floor plan ------------------------------------------------------------------------------------------------
const SPACING = 7.4, ROW_X = (i: number) => i * SPACING, ROW_END = ROW_X(FLOOR.length - 1);
const HALL = { x0: -14, x1: ROW_END + 14, z0: -11, z1: 34, h: 9.6 };
/** The showroom pose: nose toward the aisle, three-quarter front to the visitor. */
const DISPLAY_YAW = Math.PI - 0.62;

type Step = "home" | "floor" | "garage";
type Tab = "body" | "wheels" | "brakes" | "glass" | "engine" | "parts";
/** Garage camera per tab: turntable yaw (null = free spin), what to aim at, and the camera's offset from it. */
const VIEWS: Record<Tab, { yaw: number | null; aim: "car" | "wheel" | "glass" | "rear"; off: [number, number, number] }> = {
  body: { yaw: null, aim: "car", off: [0.6, 1.5, 7.6] },
  wheels: { yaw: -Math.PI / 2 + 0.45, aim: "wheel", off: [0.8, 0.25, 3.1] },
  glass: { yaw: -Math.PI / 2 - 0.15, aim: "glass", off: [0.2, 0.55, 5.4] },
  // The brake inspector: square-on to the front wheel and close, so the disc and caliper read through the spokes.
  brakes: { yaw: -Math.PI / 2 + 0.2, aim: "wheel", off: [0.25, 0.12, 2.1] },
  engine: { yaw: Math.PI - 0.5, aim: "car", off: [0.4, 1.3, 6.4] },
  parts: { yaw: 0.65, aim: "rear", off: [0.2, 1.6, 6.9] },
};

export function createCarShop(hooks: CarShopHooks) {
  const panel = document.getElementById("carshop") as HTMLDivElement;
  const canvas = document.getElementById("carshop-view") as HTMLCanvasElement;
  const opts = document.getElementById("carshop-opts") as HTMLElement;
  const strip = document.getElementById("carshop-strip") as HTMLElement;
  const hint = document.getElementById("carshop-hint") as HTMLElement;

  let step: Step = "home", tab: Tab = "body", focus = 0, auto = true, error = "";
  /** On the floor: true while the camera frames the whole class just picked, false once one model has the focus. */
  let overview = false;
  const classIdx = () => classOfModel(model()).models.map(x => FLOOR.indexOf(x));
  const model = () => FLOOR[focus];

  // ---- 3D showroom -------------------------------------------------------------------------------------------------
  let renderer: T.WebGPURenderer | undefined, ready: Promise<void> | undefined;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 1.6, 0.1, 200);
  const camPos = new T.Vector3(ROW_END / 2, 7, 26), camAim = new T.Vector3(ROW_END / 2, 1, 0);
  const wantPos = camPos.clone(), wantAim = camAim.clone();
  interface Stand { root: T.Group; table: T.Group; car: T.Group; ring: T.MeshBasicMaterial; wheel: T.Object3D; glass: T.Object3D; rear: T.Object3D; totem: T.Object3D; yaw: number; token?: number }
  const stands: Stand[] = [];
  const keyLight = new T.SpotLight(0xfff4e6, 900, 22, 0.5, 0.65, 2), fillLight = new T.SpotLight(0xe6f0ff, 380, 20, 0.6, 0.8, 2);

  /** The painted city behind the glazing. Kept out of the environment bake: its green hills tinted every paint. */
  let hallView: T.Object3D | undefined;
  /** The front wall, behind the camera. A class of three framed whole can need the camera past it; then it is hidden. */
  let frontWall: T.Object3D | undefined;
  function buildHall() {
    const { x0, x1, z0, z1, h } = HALL, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const white = new T.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.75 });
    const clad = new T.MeshStandardMaterial({ map: panelTex(w / 3), roughness: 0.7 });
    const steel = new T.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.35, metalness: 0.85 });
    const chrome = new T.MeshStandardMaterial({ color: 0xd9dce0, roughness: 0.15, metalness: 1 });
    const gold = new T.MeshStandardMaterial({ color: 0xc99a45, roughness: 0.25, metalness: 1 });
    const glassRail = new T.MeshStandardMaterial({ color: 0xcfe6ea, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false });
    const lamp = new T.MeshBasicMaterial({ color: new T.Color(0xfff6e8).multiplyScalar(5) });
    const box = (sx: number, sy: number, sz: number, mat: T.Material, x: number, y: number, z: number) => {
      const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); scene.add(m); return m;
    };
    // Floor (its mirror sheen is added after the environment map is baked), ceiling, walls.
    const floor = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshStandardNodeMaterial({ map: tileTex(w / 2.4, d / 2.4), roughness: 0.16, metalness: 0 }));
    floor.position.set(cx, 0, cz); scene.add(floor);
    box(w, 0.2, d, white, cx, h + 0.1, cz);
    box(w, 4.4, 0.3, clad, cx, 2.2, z0);                                        // back wall, ground floor
    box(w, 1.2, 0.3, white, cx, h - 0.6, z0);                                   // back wall, header over the glazing
    const view = new T.Mesh(new T.PlaneGeometry(w + 30, (w + 30) / 4), new T.MeshBasicMaterial({ map: viewTex() }));
    view.position.set(cx, 6.6, z0 - 14); scene.add(view);                       // the city through the upper glazing
    hallView = view;
    for (let x = x0; x <= x1; x += 4) box(0.12, h - 5.6, 0.16, steel, x, 6.6, z0 + 0.05); // mullions
    for (const x of [x0, x1]) box(0.3, h, d, clad, x, h / 2, cz);              // end walls
    frontWall = box(w, h, 0.3, white, cx, h / 2, z1);                           // front wall (behind the camera)
    // The mezzanine along the back: slab, gold-railed glass balustrade, and its columns.
    const mz = z0 + 4.2;
    box(w, 0.4, 4.2, white, cx, 4.6, z0 + 2.1);
    box(w, 0.06, 4.0, new T.MeshStandardMaterial({ color: 0xe9e6e0, roughness: 0.3 }), cx, 4.83, z0 + 2.1);
    box(w, 1.05, 0.04, glassRail, cx, 5.35, mz);
    box(w, 0.06, 0.08, gold, cx, 5.9, mz);
    for (let x = x0 + 6; x < x1; x += 1.6) box(0.04, 1.05, 0.04, chrome, x, 5.35, mz);
    for (let x = x0 + 8; x < x1 - 2; x += 14.8) box(0.7, 4.4, 0.7, white, x, 2.2, mz - 0.6);
    // Recessed downlights under the mezzanine and in the ceiling, and long strip lights over the row (these are what
    // glossy paint reflects: the env map is baked from this room).
    const disc = new T.CircleGeometry(0.16, 20).rotateX(Math.PI / 2);
    for (let x = x0 + 3; x < x1; x += 3.2) {
      const a = new T.Mesh(disc, lamp); a.position.set(x, 4.39, z0 + 2.1); scene.add(a);
      for (const z of [8, 15, 22, 29]) { const b = new T.Mesh(disc, lamp); b.position.set(x, h - 0.01, z); scene.add(b); }
    }
    for (const z of [-2.6, 2.6]) for (let x = x0 + 4; x < x1 - 4; x += 9) {
      box(7.2, 0.08, 0.5, lamp, x + 3.6, h - 0.32, z);
      box(7.4, 0.14, 0.6, steel, x + 3.6, h - 0.22, z);
    }
    // Truss rails with track spots aimed at the plinths.
    for (const z of [-0.2, 6.2]) {
      box(w - 6, 0.18, 0.18, steel, cx, h - 1.4, z);
      for (let x = x0 + 5; x < x1 - 4; x += 3.7) {
        const can = new T.Mesh(new T.CylinderGeometry(0.13, 0.17, 0.42, 16), steel);
        can.position.set(x, h - 1.75, z); can.rotation.x = z > 0 ? 0.5 : -0.5; scene.add(can);
        const lens = new T.Mesh(new T.CircleGeometry(0.12, 16), lamp);
        lens.position.set(0, -0.215, 0); lens.rotation.x = Math.PI / 2; can.add(lens);
        box(0.04, 1.2, 0.04, steel, x, h - 0.8, z);
      }
    }
    scene.add(new T.HemisphereLight(0xfff8ee, 0xcfc6b8, 1.4));
    const sun = new T.DirectionalLight(0xfff1dc, 1.4); sun.position.set(cx - 20, 30, -30); scene.add(sun);
    scene.add(keyLight, keyLight.target, fillLight, fillLight.target);
    return floor;
  }

  function buildStand(i: number): Stand {
    const m = FLOOR[i], root = new T.Group(), table = new T.Group(), car = new T.Group();
    root.position.set(ROW_X(i), 0, 0);
    const ring = new T.MeshBasicMaterial({ color: new T.Color(0x9fd8ff).multiplyScalar(1.6) });
    const plinth = new T.Mesh(new T.CylinderGeometry(3.0, 3.08, 0.18, 64), new T.MeshStandardMaterial({ color: 0xf8f8f6, roughness: 0.22, metalness: 0.05 }));
    plinth.position.y = 0.09;
    const led = new T.Mesh(new T.TorusGeometry(3.05, 0.025, 6, 96).rotateX(Math.PI / 2), ring); led.position.y = 0.05;
    const shadow = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.75 }));
    const spec = carOf(m); shadow.scale.set(spec.width * 1.35, 1, spec.length * 1.15); shadow.position.y = 0.185;
    car.position.y = 0.18;
    table.add(plinth, shadow, car); table.rotation.y = DISPLAY_YAW;
    root.add(table, led);
    // The totem beside the plinth: white post, red header, the model's card.
    const totem = new T.Group();
    const part = (geo: T.BufferGeometry, mat: T.Material, y: number, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(0, y, z); totem.add(m); };
    part(new T.BoxGeometry(0.9, 1.75, 0.1), new T.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.4 }), 1.05);
    part(new T.PlaneGeometry(0.8, 1.6), new T.MeshBasicMaterial({ map: totemTex(m) }), 1.05, 0.052);
    part(new T.BoxGeometry(0.6, 0.18, 0.4), new T.MeshStandardMaterial({ color: 0xe9e9e6, roughness: 0.4 }), 0.09);
    // Front-left of its own plinth, clear of the neighbour's (so a car and its card frame together).
    totem.position.set(-2.9, 0, 3.3); totem.rotation.y = 0.35;
    root.add(totem);
    const wheel = new T.Object3D(), glass = new T.Object3D(), rear = new T.Object3D();
    glass.position.set(0, 1.1, 0); rear.position.set(0, 0.7, spec.length * 0.3);
    car.add(wheel, glass, rear);
    scene.add(root);
    return { root, table, car, ring, wheel, glass, rear, totem, yaw: DISPLAY_YAW };
  }

  /** Dispose a stand's car and build it again from a loadout. Same restyle as CarView on the road. */
  /** Take a stand's car off its turntable. A procedural car owns its meshes and materials; a GLB car's geometry and
   *  wheel materials belong to the shared kit cache (the road car may use them too), so only its restyled clones go. */
  function undress(s: Stand) {
    for (const node of s.car.children.slice()) {
      if (node === s.wheel || node === s.glass || node === s.rear) continue;
      const shared = node.userData.glb as "body" | "wheel" | undefined, seen = new Set<T.Material>();
      if (shared !== "wheel") node.traverse(o => {
        const mesh = o as T.Mesh; if (!mesh.isMesh) return;
        if (!shared) mesh.geometry?.dispose();
        for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (mat && !seen.has(mat)) { seen.add(mat); mat.dispose(); }
      });
      s.car.remove(node);
    }
  }

  /** A GLB car on its stand: the cached kit's body restyled (paint, finish, tint, as on the road), its own wheel on all
   *  four corners from the spec's track and wheelbase, the left pair mirrored. The load is async: a newer dress of the
   *  same stand wins, so quick clicks never stack two cars. */
  function dressGlb(s: Stand, spec: CarSpec, look: CarLook) {
    const token = s.token = (s.token ?? 0) + 1;
    void loadCarKit(spec).then(kit => {
      if (s.token !== token || !kit.chassis) return;
      undress(s);
      const body = kit.chassis.clone(true);
      body.userData.glb = "body";
      body.traverse(o => {
        const mesh = o as T.Mesh; if (!mesh.isMesh) return;
        const all = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const baked = all.length === 1 && !!(all[0] as T.MeshStandardMaterial).map;
        const next = all.map(src => restyleMaterial(src, look.paint ?? spec.colors[0], look, baked));
        mesh.material = next.length === 1 ? next[0] : next;
      });
      s.car.add(body);
      if (kit.wheel) for (const side of [-1, 1]) for (const end of [-1, 1]) {
        const w = kit.wheel.clone(true);
        w.userData.glb = "wheel";
        if (side < 0) w.scale.x *= -1;
        w.position.set(side * spec.wheelTrack / 2, spec.wheelR, end * spec.wheelbase / 2);
        s.car.add(w);
      }
    });
    s.wheel.position.set(spec.wheelTrack / 2, spec.wheelR, -spec.wheelbase / 2);
  }

  /** A traffic model (Léo's commuter bike) on its stand: loaded once, turned nose to −Z and stood on its wheels at the
   *  turntable's centre, its `coachwork` taking the paint as the traffic renderer does on the road. Same stale-load
   *  guard as dressGlb; the cached geometry is never disposed. */
  const trafficBodies = new Map<string, Promise<T.Object3D>>();
  function dressTraffic(s: Stand, m: string, spec: CarSpec, look: CarLook) {
    const token = s.token = (s.token ?? 0) + 1;
    let load = trafficBodies.get(m);
    if (!load) trafficBodies.set(m, load = loadTraffic(m).then(scene => {
      const box = new T.Box3().setFromObject(scene), c = box.getCenter(new T.Vector3());
      scene.position.set(-c.x, -box.min.y, -c.z);
      const turned = new T.Group(); turned.rotation.y = Math.PI; turned.add(scene); // traffic faces +Z
      return turned;
    }));
    void load.then(src => {
      if (s.token !== token) return;
      undress(s);
      const body = src.clone(true);
      body.userData.glb = "body";
      body.traverse(o => {
        const mesh = o as T.Mesh; if (!mesh.isMesh) return;
        const all = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const next = all.map(x => {
          const mat = x.clone() as T.MeshStandardMaterial;
          if (x.name === "coachwork") { mat.color.setHex(look.paint ?? spec.colors[0]); mat.roughness = 0.3; mat.metalness = 0.5; }
          return mat;
        });
        mesh.material = next.length === 1 ? next[0] : next;
      });
      s.car.add(body);
    }).catch(error => {
      if (trafficBodies.get(m) === load) trafficBodies.delete(m);
      console.warn("Showroom bike unavailable", error);
    });
    s.wheel.position.set(0.2, spec.wheelR, -spec.wheelbase / 2);
  }

  function dress(i: number, l: Loadout) {
    const m = FLOOR[i], s = stands[i], spec = carOf(m), look = lookOf(m, l);
    if (GLB_MODELS[m]?.traffic) { dressTraffic(s, m, spec, look); return; }
    if (GLB_MODELS[m]) { dressGlb(s, spec, look); return; }
    undress(s);
    const kit = buildProceduralCar(spec, look);
    if (kit.chassis) {
      const originals = new Set<T.Material>();
      kit.chassis.traverse(o => {
        const mesh = o as T.Mesh; if (!mesh.isMesh) return;
        const all = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        all.forEach(x => originals.add(x));
        const next = all.map(src => restyleMaterial(src, look.paint ?? spec.colors[0], look));
        mesh.material = next.length === 1 ? next[0] : next;
      });
      originals.forEach(x => x.dispose());
      s.car.add(kit.chassis);
    }
    const design = designOf(m);
    if (kit.wheel && design) {
      for (const [z, r, , halfTrack] of design.axles) for (const side of [-1, 1]) {
        const w = kit.wheel.clone(true);
        if (kit.brake) w.add(kit.brake.disc.clone(true), kit.brake.caliper.clone(true));
        if (side < 0) w.scale.x *= -1;
        w.position.set(side * halfTrack, r, z);
        s.car.add(w);
      }
      const [fz, fr, , ht] = design.axles[0];
      s.wheel.position.set(ht, fr, fz);
    } else s.wheel.position.set(0.4, spec.wheelR, -spec.wheelbase / 2);
  }

  async function init() {
    if (ready) return ready;
    renderer = new T.WebGPURenderer({ canvas, forceWebGL: true, antialias: true });
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
    ready = renderer.init().then(async () => {
      try { await document.fonts.ready; } catch { /* */ }
      const floor = buildHall();
      // Bake the room into the environment map first, so every finish reflects the strip lights and white walls.
      const pmrem = new T.PMREMGenerator(renderer!);
      // The backdrop is hidden for the bake: paint should mirror the white room and its lights, not the green hillside.
      if (hallView) hallView.visible = false;
      scene.environment = pmrem.fromScene(scene, 0.03).texture; scene.environmentIntensity = 0.9;
      if (hallView) hallView.visible = true;
      scene.background = new T.Color(0xf1efea);
      pmrem.dispose();
      // Then give the porcelain its mirror sheen (a reflection of the room and the cars on it).
      const mirror = reflector({ resolutionScale: 0.5, bounces: false });
      floor.add(mirror.target); mirror.target.rotation.x = -Math.PI / 2;
      (floor.material as T.MeshStandardNodeMaterial).emissiveNode = mirror.rgb.mul(0.2);
      for (let i = 0; i < FLOOR.length; i++) { stands.push(buildStand(i)); dress(i, garageOf(FLOOR[i]).saved()); }
    });
    return ready;
  }

  /** Solve wantAim/wantPos so the stands' plinths, cars and cards fill the free part of the screen (left of the panel,
   *  or above it in portrait; above the model strip), seen from the usual front-right angle. False before the stands
   *  exist. A few passes: project the outline, scale the distance to fit, slide the aim to centre it. */
  const fitCam = new T.PerspectiveCamera(), fitDir = new T.Vector3(0.22, 0.17, 1).normalize(), fitRight = new T.Vector3(), fitUp = new T.Vector3();
  function fitFloor(ids: number[]): boolean {
    const pts: T.Vector3[] = [], box = new T.Box3(), c = new T.Vector3();
    for (const i of ids) {
      const st = stands[i]; if (!st) return false;
      const x = ROW_X(i);
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; pts.push(new T.Vector3(x + Math.cos(a) * 3.1, 0.15, Math.sin(a) * 3.1)); }
      pts.push(new T.Vector3(x, 1.7, 0));
      st.root.updateMatrixWorld(true); box.setFromObject(st.totem);
      for (const bx of [box.min.x, box.max.x]) for (const by of [box.min.y, box.max.y]) for (const bz of [box.min.z, box.max.z]) pts.push(new T.Vector3(bx, by, bz));
    }
    // The free window in normalised device coordinates, with a small margin.
    const cv = renderer!.domElement.getBoundingClientRect(), pr = opts.getBoundingClientRect(), sr = strip.getBoundingClientRect();
    const side = pr.width > 0 && pr.left > cv.left + cv.width * 0.4;
    const nx = (px: number) => (px - cv.left) / cv.width * 2 - 1, ny = (py: number) => 1 - (py - cv.top) / cv.height * 2;
    const wx0 = -0.94, wx1 = (side ? nx(pr.left) : 1) - 0.06, wy1 = 0.8;
    const wy0 = Math.max(sr.height ? ny(sr.top) : -1, !side && pr.height ? ny(pr.top) : -1) + 0.06;
    for (const p of pts) c.add(p);
    const aim = c.divideScalar(pts.length);
    // The real projection, view offset included (resize shifts the frustum away from the panel).
    fitCam.projectionMatrix.copy(camera.projectionMatrix); fitCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    const tanV = Math.tan(T.MathUtils.degToRad(camera.fov) / 2), tanH = tanV * camera.aspect;
    let d = 10;
    for (let pass = 0; pass < 5; pass++) {
      fitCam.position.copy(aim).addScaledVector(fitDir, d); fitCam.lookAt(aim); fitCam.updateMatrixWorld(true);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of pts) { const q = p.clone().project(fitCam); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      const s = Math.max((x1 - x0) / (wx1 - wx0), (y1 - y0) / (wy1 - wy0));
      fitRight.setFromMatrixColumn(fitCam.matrixWorld, 0); fitUp.setFromMatrixColumn(fitCam.matrixWorld, 1);
      aim.addScaledVector(fitRight, ((x0 + x1) / 2 - (wx0 + wx1) / 2) * d * tanH).addScaledVector(fitUp, ((y0 + y1) / 2 - (wy0 + wy1) / 2) * d * tanV);
      d *= s;
    }
    wantAim.copy(aim); wantPos.copy(aim).addScaledVector(fitDir, d);
    return true;
  }

  function placeCamera(snap = false) {
    const s = stands[focus], at = s?.root.position ?? new T.Vector3(ROW_X(focus), 0, 0);
    if (step === "home") {
      wantAim.set(ROW_END / 2, 0.8, -2); wantPos.set(ROW_END / 2 + 3, 7.4, 31);
    } else if (step === "floor") {
      // The car in focus (or every car of the class) with its plinth and card, framed in the screen the panel and the
      // model strip leave free.
      if (!fitFloor(overview ? classIdx() : [focus])) {
        const xs = (overview ? classIdx() : [focus]).map(ROW_X), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        wantAim.set(cx, 0.8, 0); wantPos.set(cx + 2.2, 2.4, 9.2 + (Math.max(...xs) - Math.min(...xs)) * 0.95);
      }
    }
    // The garage view is solved every frame (it follows the turntable); see frame().
    if (snap) { camPos.copy(wantPos); camAim.copy(wantAim); }
    // Key and fill follow the car in focus: a broad overhead key, a cool kicker from the aisle.
    keyLight.position.set(at.x - 1.5, HALL.h - 0.4, 3.5); keyLight.target.position.set(at.x, 0.4, 0);
    fillLight.position.set(at.x + 5, 3.2, 8); fillLight.target.position.set(at.x, 0.6, 0);
    // Plinth rings: gold under the car in focus, warm under the rest of its class, cool elsewhere.
    const mates = step === "home" ? [] : classIdx();
    stands.forEach((st, i) => {
      const lit = step !== "home" && i === focus && !(step === "floor" && overview), mate = mates.includes(i);
      st.ring.color.set(lit ? 0xffc21a : mate ? 0xffe39a : 0x9fd8ff).multiplyScalar(lit ? 2.2 : mate ? 1.7 : 1.4);
    });
  }

  const tmp = new T.Vector3();
  function solveGarageView(dt: number) {
    const s = stands[focus], v = VIEWS[tab];
    if (v.yaw === null || !auto) { if (auto && !dragging) s.yaw += dt * 0.32; }
    else s.yaw += Math.atan2(Math.sin(v.yaw - s.yaw), Math.cos(v.yaw - s.yaw)) * (1 - Math.exp(-4 * dt));
    s.table.rotation.y = s.yaw;
    s.root.updateMatrixWorld(true);
    const anchor = v.aim === "wheel" ? s.wheel : v.aim === "glass" ? s.glass : v.aim === "rear" ? s.rear : undefined;
    if (anchor) anchor.getWorldPosition(tmp); else tmp.set(s.root.position.x, 0.62, 0);
    if (v.aim === "rear") tmp.set(s.root.position.x, 0.7, 0);
    wantAim.copy(tmp);
    wantPos.set(tmp.x + v.off[0], tmp.y + v.off[1], tmp.z + v.off[2] * zoom);
  }

  // ---- Render loop and input ---------------------------------------------------------------------------------------
  let running = false, last = 0, dragging = false, lastX = 0, zoom = 1;
  function frame() {
    if (!running || !renderer) return;
    const now = performance.now(), real = Math.min(0.3, (now - last) / 1000), dt = Math.min(0.05, real); last = now;
    if (step === "garage") solveGarageView(dt);
    else for (const s of stands) { s.yaw += Math.atan2(Math.sin(DISPLAY_YAW - s.yaw), Math.cos(DISPLAY_YAW - s.yaw)) * (1 - Math.exp(-3 * dt)); s.table.rotation.y = s.yaw; }
    const k = 1 - Math.exp(-3.2 * real); // camera eases on wall time, so a slow frame rate never leaves it lagging
    camPos.lerp(wantPos, k); camAim.lerp(wantAim, k);
    camera.position.copy(camPos); camera.lookAt(camAim);
    if (frontWall) frontWall.visible = camPos.z < HALL.z1 - 0.4;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  let lastW = 0, lastH = 0, lastDpr = 0;
  function resize() {
    if (!renderer) return;
    // The canvas's own CSS box, not the window: they differ with scrollbars, mobile toolbars and zoom, and a drawing
    // buffer sized to one but shown in the other renders the cars stretched.
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    if (w === lastW && h === lastH && devicePixelRatio === lastDpr) return;
    lastW = w; lastH = h; lastDpr = devicePixelRatio;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Preserve enough horizontal field of view to frame two stands inside the hall.
    // On phones the strip and panel sit below the car, so shift the projection up.
    const side = w > 820 || w > h ? Math.min(460, w * 0.36) : 0;
    camera.fov = Math.max(38, 2 * T.MathUtils.radToDeg(Math.atan(0.4 / camera.aspect)));
    camera.setViewOffset(w, h, side / 2, side ? 0 : h * 0.28, w, h);
    camera.updateProjectionMatrix();
  }
  canvas.addEventListener("pointerdown", e => {
    if (step !== "garage") return;
    dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId);
    if (auto) { auto = false; draw(); }
  });
  canvas.addEventListener("pointermove", e => { if (dragging) { stands[focus].yaw += (e.clientX - lastX) * 0.01; lastX = e.clientX; } });
  canvas.addEventListener("pointerup", e => { dragging = false; try { canvas.releasePointerCapture(e.pointerId); } catch { /* */ } });
  canvas.addEventListener("wheel", e => { if (step === "garage") { zoom = Math.min(1.5, Math.max(0.6, zoom * (1 + Math.sign(e.deltaY) * 0.08))); e.preventDefault(); } }, { passive: false });

  // ---- Panel -------------------------------------------------------------------------------------------------------
  const chip = (act: string, val: string, label: string, on: boolean, tag = "", note = "") =>
    `<button data-act="${act}" data-val="${val}" class="gs-chip${on ? " on" : ""}"><span>${label}${note ? `<small>${note}</small>` : ""}</span>${tag ? `<em>${tag}</em>` : ""}</button>`;
  const price = (n: number) => n ? reais(n) : "incl.";

  /** Draw the panel for the current step, then translate it (ui-text) like the rest of the game's menus. */
  function draw() { drawPanel(); localizeMarkup(opts); }
  function drawPanel() {
    const m = model(), spec = carOf(m), cls = classOfModel(m);
    setUiText(hint, step === "home" ? "Choose a class · Esc leaves the showroom"
      : step === "floor" && overview ? "Pick a model · ← → browse the floor · Esc back to classes"
      : step === "floor" ? "← → browse the floor · Enter to customize · Esc back"
      : auto ? "Drag to turn the car · scroll to zoom · Esc back" : "Turntable stopped · drag to turn · Esc back");
    strip.hidden = step === "home";
    strip.innerHTML = `<button data-act="prev" class="gs-arrow" aria-label="Previous model">‹</button><div class="gs-row">${FLOOR.map((x, i) =>
      `<button data-act="go" data-val="${i}" class="${i === focus && !overview ? "on" : classOfModel(x) === classOfModel(model()) ? "mate" : ""}"><small>${classOfModel(x).label}</small>${carOf(x).name}</button>`).join("")}</div><button data-act="next" class="gs-arrow" aria-label="Next model">›</button>`;
    localizeMarkup(strip);
    if (!strip.hidden) strip.querySelector<HTMLElement>('[data-act="go"][data-val="' + focus + '"]')?.scrollIntoView({inline:"center",block:"nearest"});
    if (step === "home") {
      opts.innerHTML = `
        <div class="gs-kicker">Leblon · Showroom</div>
        <h2>DEGEN MOTORS</h2>
        <p class="gs-lede">${uiText("{0} cars on the floor. Pick a class to walk the row.", FLOOR.length)}</p>
        <div class="gs-classes">${CLASSES.map(c => `<button data-act="class" data-val="${c.id}">
          <span><b>${c.label}</b><small>${c.blurb}</small></span>
          <em>${c.models.length} model${c.models.length > 1 ? "s" : ""}<br>from ${reais(Math.min(...c.models.map(x => MODEL_INFO[x].basePrice)))}</em></button>`).join("")}</div>
        <button data-act="close" class="gs-link">Leave showroom</button>`;
      return;
    }
    const g = garageOf(m), l = g.value();
    const alert = error ? `<p class="gs-error" role="alert">${error}</p>` : "";
    if (step === "floor") {
      const custom = Object.keys(l).some(k => !g.isFactory(k));
      const list = cls.models.length > 1 ? `<div class="gs-models">${cls.models.map(x => {
        const i = FLOOR.indexOf(x), on = i === focus && !overview;
        return `<button data-act="model" data-val="${i}" class="${on ? "on" : ""}"><span><b>${carOf(x).name}</b><small>${carOf(x).cls}</small></span><em>${reais(MODEL_INFO[x].basePrice)}</em></button>`;
      }).join("")}</div>` : "";
      if (overview && cls.models.length > 1) {
        opts.innerHTML = `
          <button data-act="back" class="gs-back">‹ Classes</button>
          <div class="gs-kicker">${cls.label} · ${cls.models.length} models</div>
          <h2>${uiText(cls.label).toUpperCase()}</h2>
          <p class="gs-lede">${uiText("{0}. Pick a model to step up to it.", cls.blurb)}</p>
          ${list}`;
        return;
      }
      opts.innerHTML = `
        <button data-act="back" class="gs-back">‹ ${uiText(cls.models.length > 1 ? cls.label : "Classes")}</button>
        <div class="gs-kicker">${cls.label} · ${focus + 1} / ${FLOOR.length}</div>
        <h2>${spec.name.toUpperCase()}</h2>
        <p class="gs-lede">${spec.cls} · ${custom ? "your saved build" : "factory spec"}</p>
        ${list}
        ${statsHtml(m, l)}
        <div class="gs-total"><span>${custom ? "Your build" : "From"}</span><b>${reais(quote(m, l, g))}</b></div>
        <button data-act="customize" class="gs-primary">Customize</button>
        ${alert}
        <button data-act="assign" class="gs-secondary">Take it out</button>`;
      return;
    }
    const bike = isBike(m);
    // Only the tabs whose slots this model offers (a GLB body has no rims, lamps or parts; the Trovão no paint either).
    const slots = slotsFor(m, spec, bike);
    const tabs = ([["body", "Body", !!slots.paint || !!slots.lamp], ["wheels", "Wheels", !!slots.wheel], ["brakes", "Brakes", true],
      ["glass", "Glass", !!slots.tint], ["engine", "Engine", true], ["parts", "Parts", MODEL_INFO[m].parts.length > 0]] as [Tab, string, boolean][])
      .filter(t => t[2]).map(([id, label]) => [id, label] as [Tab, string]);
    if (!tabs.some(([id]) => id === tab)) tab = tabs[0][0];
    const paintId = l.paint ? parseInt(l.paint, 16) : NaN, paints = (slots.paint ?? []).map(x => parseInt(x, 16));
    const paintName = (c: number) => PAINTS.find(p => p.id === c)?.label ?? (spec.colors.includes(c) ? uiText("{0} factory {1}", spec.name, spec.colors.indexOf(c) + 1) : hex(c));
    let body = "";
    if (tab === "body") body = (!slots.paint ? "" : `
      <div class="gs-grp"><label>Paint <span>${paintName(paintId)}${spec.colors.includes(paintId) ? "" : " · " + reais(PAINT_PRICE)}</span></label>
        <div class="gs-swatches">${paints.map(c => `<button data-act="paint" data-val="${c.toString(16)}" class="gs-sw${c === paintId ? " on" : ""}" style="--c:${hex(c)}" title="${paintName(c)}" aria-label="${paintName(c)}"></button>`).join("")}</div></div>
      `) + (!slots.finish ? "" : `
      ${bike ? '<p class="gs-note">On bikes, finish and lamp colour are showroom previews only.</p>' : ''}
      <div class="gs-grp"><label>Finish</label><div class="gs-chips">${FINISHES.map(f => chip("finish", f.id, f.label, f.id === l.finish, price(f.price), f.note)).join("")}</div></div>`) + (!slots.lamp ? "" : `
      <div class="gs-grp"><label>Tail lamps <span>${LAMPS.find(x => x.id === parseInt(l.lamp, 16))!.label}</span></label><div class="gs-swatches">${LAMPS.map(x =>
        `<button data-act="lamp" data-val="${x.id.toString(16)}" class="gs-sw lamp${x.id === parseInt(l.lamp, 16) ? " on" : ""}" style="--c:${hex(x.id)}" title="${x.label}${x.price ? " · " + reais(x.price) : ""}" aria-label="${x.label}"></button>`).join("")}</div></div>`);
    else if (tab === "wheels") body = `
      <div class="gs-grp"><label>Rims</label><div class="gs-chips">${WHEELS.map(w => chip("wheel", w.id, w.label, w.id === l.wheel,
        slots.wheel?.[0] === w.id ? "factory" : reais(w.price))).join("")}</div></div>`;
    else if (tab === "brakes") {
      const cal = l.caliper ? parseInt(l.caliper, 16) : undefined, calName = CALIPERS.find(c => c.id === cal)?.label ?? "";
      body = `
      <div class="gs-grp"><label>Brake kit</label><div class="gs-chips">${BRAKES.map(b => chip("brakes", b.id, b.label, b.id === l.brakes, price(b.price), b.note)).join("")}</div></div>
      ${cal === undefined ? "" : `<div class="gs-grp"><label>Calipers <span>${calName}</span></label><div class="gs-swatches">${CALIPERS.map(c =>
        `<button data-act="caliper" data-val="${c.id.toString(16)}" class="gs-sw${c.id === cal ? " on" : ""}" style="--c:${hex(c.id)}" title="${c.label}${c.price ? " · " + reais(c.price) : ""}" aria-label="${c.label}"></button>`).join("")}</div></div>`}
      ${statsHtml(m, l)}
      ${!bike && l.wheel === "stock" ? `<p class="gs-note">The steel hubcap covers the brakes — open-spoke rims show them off.</p>` : ""}`;
    }
    else if (tab === "glass") body = `
      <div class="gs-grp"><label>Window tint</label><div class="gs-chips">${TINTS.map(t => chip("tint", t.id, t.label, t.id === l.tint, price(t.price), `${t.note} light`)).join("")}</div></div>`;
    else if (tab === "engine") body = `
      <div class="gs-grp"><label>Engine stage</label><div class="gs-chips">${ENGINES.map(e => chip("engine", e.id, e.label, e.id === l.engine, price(e.price), e.note)).join("")}</div></div>
      ${statsHtml(m, l)}`;
    else body = `
      <div class="gs-grp"><label>Accessories</label><div class="gs-chips two">${ACCESSORIES.filter(a => MODEL_INFO[m].parts.includes(a.flag)).map(a =>
        chip("acc", a.flag, accessoryLabel(m, a), l["acc." + a.flag] === "on", reais(a.price))).join("")}</div></div>`;
    opts.innerHTML = `
      <button data-act="back" class="gs-back">‹ The floor</button>
      <div class="gs-kicker">${cls.label} · Garage bay</div>
      <h2>${spec.name.toUpperCase()}</h2>
      <div class="gs-tabs">${tabs.map(([id, label]) => `<button data-act="tab" data-val="${id}" class="${id === tab ? "on" : ""}">${label}</button>`).join("")}</div>
      <div class="gs-body">${body}</div>
      <div class="gs-foot">
        <div class="gs-total"><span>${g.dirty ? "Quote · unsaved" : "Quote · saved build"}</span><b>${reais(quote(m, l, g))}</b></div>
        ${alert}
        <button data-act="assign" class="gs-primary">Fit &amp; assign</button>
        <div class="gs-actions"><button data-act="factory" class="gs-link">Factory</button><button data-act="cancel" class="gs-link" ${g.dirty ? "" : "disabled"}>Cancel changes</button>
        <button data-act="spin" class="gs-link">${auto ? "Stop turntable" : "Start turntable"}</button></div>
        <small>Prices are a quote · nothing is charged</small>
      </div>`;
  }

  function setFocus(i: number) {
    const n = FLOOR.length;
    // Leaving a car resets its unsaved preview back to its saved build.
    if (i !== focus) { const g = garageOf(model()); if (g.dirty && stands[focus]) dress(focus, g.cancel()); }
    focus = ((i % n) + n) % n;
  }
  function preview() { if (stands[focus]) dress(focus, garageOf(model()).value()); }

  function act(a: string, val?: string) {
    const m = model(), g = garageOf(m);
    error = "";
    switch (a) {
      case "close": open(false); return;
      case "class": { const c = CLASSES.find(x => x.id === val)!; setFocus(FLOOR.indexOf(c.models[0])); step = "floor"; overview = c.models.length > 1; break; }
      case "model": setFocus(Number(val)); overview = false; break;
      case "prev": setFocus(focus - 1); overview = false; if (step === "garage") tab = "body"; break;
      case "next": setFocus(focus + 1); overview = false; if (step === "garage") tab = "body"; break;
      // Picking a car on the carousel leaves the garage and shows that car whole on the floor (an unsaved draft of the
      // previous car is dropped by setFocus, as Back would).
      case "go": setFocus(Number(val)); overview = false; tab = "body"; step = "floor"; break;
      case "customize": step = "garage"; overview = false; tab = "body"; auto = true; zoom = 1; break;
      case "back":
        if (step === "garage") { if (g.dirty) dress(focus, g.cancel()); step = "floor"; }
        // From one model of a bigger class, step back out to the whole class first.
        else if (!overview && classOfModel(m).models.length > 1) overview = true;
        else { step = "home"; overview = false; }
        break;
      case "tab": tab = val as Tab; if (VIEWS[tab].yaw !== null) auto = true; break;
      case "paint": case "finish": case "wheel": case "tint": case "lamp": case "engine": case "brakes": case "caliper": g.select(a, val!); preview(); break;
      case "acc": g.select("acc." + val, g.value()["acc." + val] === "on" ? "off" : "on"); preview(); break;
      case "factory": g.factory(); preview(); break;
      case "cancel": g.cancel(); preview(); break;
      case "spin": auto = !auto; break;
      case "assign": {
        let saved: Loadout;
        try { saved = g.save(); } catch { error = "Couldn't save this build — your changes are still here. Try again."; break; }
        const look = lookOf(m, saved);
        if (hooks.spawn(m, look.paint ?? carOf(m).colors[0], look)) { open(false); return; }
        error = "Saved. The car can't be dropped here — step out onto the street and try again.";
        break;
      }
      default: return;
    }
    draw(); placeCamera();   // the panel first: the floor framing measures it
    // Enter should customize the displayed model, even after browsing with the arrow keys.
    const next = error ? '[data-act="assign"]'
      : step === "floor" && !overview ? '[data-act="customize"]'
      : val === undefined ? `[data-act="${a}"]:enabled:not(.gs-back)` : `[data-act="${a}"][data-val="${val}"]`;
    const target = opts.querySelector<HTMLElement>(next) ?? opts.querySelector<HTMLElement>("[data-act]:enabled:not(.gs-back)");
    target?.focus({ preventScroll: true });
    if (error) opts.querySelector(".gs-error")?.scrollIntoView({ block: "nearest" });
  }
  function onClick(event: MouseEvent) {
    const b = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (b && !(b as HTMLButtonElement).disabled) act(b.dataset.act!, b.dataset.val);
  }

  // ---- Open / close ------------------------------------------------------------------------------------------------
  let shopOpen = false;
  function open(on: boolean) {
    if (!on && shopOpen) { const g = garageOf(model()); if (g.dirty && stands[focus]) dress(focus, g.cancel()); }
    shopOpen = on; panel.hidden = !on;
    hooks.setPaused(on);
    if (on) {
      if (document.pointerLockElement) document.exitPointerLock();
      step = "home"; error = "";
      panel.classList.add("loading");
      setUiText(panel.querySelector(".gs-loading")!, "Opening the showroom…");
      draw();
      void init().then(() => {
        panel.classList.remove("loading");
        if (!shopOpen) return; // closed again before the showroom finished building — don't start a hidden loop
        resize(); placeCamera(true);
        opts.querySelector<HTMLElement>('[data-act="class"]')?.focus({ preventScroll: true });
        if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
      }).catch(err => {
        // Leave a way out instead of a stuck loading screen.
        console.error("Showroom failed to open", err);
        setUiText(panel.querySelector(".gs-loading")!, "The showroom couldn't open · Esc to go back");
        ready = undefined;
      });
    } else running = false;
  }
  panel.hidden = true;
  panel.addEventListener("click", onClick);
  // Taken ahead of the game's keys, like the gun shop: Esc would otherwise open the map.
  window.addEventListener("keydown", event => {
    if (!shopOpen || event.altKey || event.metaKey || event.ctrlKey) return;
    const k = event.code;
    // Arrows only walk the floor: in the garage a stray press would leave the car and drop its unsaved changes.
    const nav = step === "floor" && (k === "ArrowLeft" || k === "ArrowRight");
    const enter = step === "floor" && (k === "Enter" || k === "NumpadEnter") && !(document.activeElement as HTMLElement)?.closest?.("#carshop-opts,#carshop-strip");
    if (k !== "Escape" && k !== "Backquote" && !nav && !enter) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.repeat && !nav) return;
    if (k === "Backquote") open(false);
    else if (k === "Escape") act(step === "home" ? "close" : "back");
    else if (nav) act(k === "ArrowLeft" ? "prev" : "next");
    else act(overview && classOfModel(model()).models.length > 1 ? "model" : "customize", overview ? String(focus) : undefined);
  }, { capture: true });
  // Resize whenever the canvas box changes (window, devtools, toolbars, the panel layout), not only on window resize.
  const onResize = () => { if (shopOpen && renderer) { resize(); placeCamera(); } };
  window.addEventListener("resize", onResize);
  new ResizeObserver(onResize).observe(canvas);

  return {
    open,
    get busy() { return shopOpen; },
    dispose() { running = false; open(false); renderer?.dispose(); },
  };
}
