import {
  Box3,
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Fog,
  GridHelper,
  HemisphereLight,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
} from "three/webgpu";
import type { Group, Object3D, Texture } from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createReviewModel,
  modelCatalog,
  setReviewModelDamage,
  vehicleDamageThresholds,
} from "../content/review-models";
import { createReviewRenderer, rendererLabel } from "./renderer";
import "./zoo.css";

type Asset = (typeof modelCatalog)[number];
type Renderer = Awaited<ReturnType<typeof createReviewRenderer>>;

const views = {
  oblique: new Vector3(0.82, 0.38, 1).normalize(),
  front: new Vector3(0, 0.1, 1).normalize(),
  side: new Vector3(1, 0.1, 0).normalize(),
};
type View = keyof typeof views;

const labels = {
  Character: "Characters",
  Vehicle: "Vehicles",
  Building: "Buildings",
};

function disposeObjects(root: Object3D) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  root.traverse((object) => {
    if (object instanceof InstancedMesh) object.dispose();
    const drawable = object as Object3D & {
      geometry?: BufferGeometry;
      material?: Material | Material[];
    };
    if (drawable.geometry) geometries.add(drawable.geometry);
    if (drawable.material) {
      const objectMaterials = Array.isArray(drawable.material) ? drawable.material : [drawable.material];
      objectMaterials.forEach((material) => materials.add(material));
    }
  });
  materials.forEach((material) => {
    for (const value of Object.values(material)) {
      if (value?.isTexture) textures.add(value);
    }
    material.dispose();
  });
  textures.forEach((texture) => texture.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}

function contactShadow() {
  const size = 48;
  const pixels = new Uint8Array(size * size * 4);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.hypot((x + 0.5) / size * 2 - 1, (z + 0.5) / size * 2 - 1);
      pixels[(z * size + x) * 4 + 3] = Math.round(Math.max(0, 1 - radius) ** 1.6 * 105);
    }
  }
  const texture = new DataTexture(pixels, size, size);
  texture.needsUpdate = true;
  const shadow = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.005;
  return shadow;
}

function fitDistance(box: Box3, target: Vector3, direction: Vector3, camera: PerspectiveCamera) {
  const right = new Vector3(0, 1, 0).cross(direction).normalize();
  const up = direction.clone().cross(right);
  const vertical = Math.tan(camera.fov * Math.PI / 360) * 0.83;
  const horizontal = vertical * camera.aspect;
  const corner = new Vector3();
  let distance = 0.5;

  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        corner.set(x, y, z).sub(target);
        const depth = direction.dot(corner);
        const margin = Math.max(Math.abs(right.dot(corner)) / horizontal, Math.abs(up.dot(corner)) / vertical);
        distance = Math.max(distance, depth + margin);
      }
    }
  }
  return distance;
}

const damagePresets = [
  { percent: 0, state: "Intact" },
  ...vehicleDamageThresholds.map((threshold, index) => ({
    percent: Math.round(threshold * 100),
    state: ["Dented", "Limping", "Stalled"][index],
  })),
];

function damageState(percent: number) {
  return damagePresets.findLast((preset) => percent >= preset.percent)?.state ?? "Intact";
}

export function mountZoo(container: HTMLElement): () => void {
  const initialAssetId = location.hash.split("/")[1];
  let selected = modelCatalog.find((entry) => entry.id === initialAssetId) ?? modelCatalog[0];
  let category = selected?.kind ?? "Character";

  container.innerHTML = `
    <section class="copa-zoo" aria-label="Model zoo">
      <div class="copa-zoo-stage">
        <header class="copa-zoo-stage-header">
          <div>
            <p class="copa-zoo-kicker" data-zoo-kind></p>
            <h1 data-zoo-name></h1>
          </div>
          <span class="copa-zoo-backend" data-zoo-backend hidden></span>
        </header>
        <div class="copa-zoo-viewport">
          <div class="copa-zoo-feedback" data-zoo-feedback>
            <p role="status" data-zoo-status>Starting the 3D viewer…</p>
            <button type="button" data-zoo-retry hidden>Retry viewer</button>
          </div>
          <span class="copa-zoo-grid-label" aria-hidden="true">1 m grid</span>
        </div>
        <div class="copa-zoo-tools">
          <div class="copa-zoo-angles" role="group" aria-label="Camera views">
            <button type="button" data-zoo-view="front">Front</button>
            <button type="button" data-zoo-view="side">Side</button>
            <button type="button" data-zoo-view="oblique">Reset view</button>
          </div>
          <p id="copa-zoo-help">Drag to orbit · Scroll to zoom</p>
        </div>
      </div>
      <aside class="copa-zoo-drawer" aria-label="Model collection">
        <div class="copa-zoo-catalog">
          <h2>Collection</h2>
          <div class="copa-zoo-categories" role="group" aria-label="Model families"></div>
          <div class="copa-zoo-assets" aria-label="Models"></div>
        </div>
        <div class="copa-zoo-specimen">
          <p class="copa-zoo-description" data-zoo-description></p>
          <dl class="copa-zoo-measurements">
            <div><dt>Width</dt><dd data-zoo-width>—</dd></div>
            <div><dt>Height</dt><dd data-zoo-height>—</dd></div>
            <div><dt>Depth</dt><dd data-zoo-depth>—</dd></div>
          </dl>
          <div class="copa-zoo-wear" data-zoo-wear hidden>
            <div class="copa-zoo-wear-heading">
              <label for="copa-zoo-damage">Vehicle damage</label>
              <output for="copa-zoo-damage" data-zoo-damage-state>Intact</output>
            </div>
            <input type="range" id="copa-zoo-damage" min="0" max="100" value="0" step="1" />
            <div class="copa-zoo-ticks" aria-hidden="true"><span>0%</span><span>100%</span></div>
            <div class="copa-zoo-presets" role="group" aria-label="Damage presets">
              ${damagePresets.map(({ percent, state }) =>
                `<button type="button" data-zoo-damage="${percent}">${state}</button>`).join("")}
            </div>
          </div>
        </div>
      </aside>
    </section>`;

  const stage = container.querySelector<HTMLElement>(".copa-zoo-viewport")!;
  const categoryList = container.querySelector<HTMLElement>(".copa-zoo-categories")!;
  const assets = container.querySelector<HTMLElement>(".copa-zoo-assets")!;
  const heading = container.querySelector<HTMLElement>("[data-zoo-name]")!;
  const kindLabel = container.querySelector<HTMLElement>("[data-zoo-kind]")!;
  const description = container.querySelector<HTMLElement>("[data-zoo-description]")!;
  const backend = container.querySelector<HTMLElement>("[data-zoo-backend]")!;
  const feedback = container.querySelector<HTMLElement>("[data-zoo-feedback]")!;
  const status = container.querySelector<HTMLElement>("[data-zoo-status]")!;
  const retry = container.querySelector<HTMLButtonElement>("[data-zoo-retry]")!;
  const wear = container.querySelector<HTMLElement>("[data-zoo-wear]")!;
  const slider = container.querySelector<HTMLInputElement>("#copa-zoo-damage")!;
  const damageOutput = container.querySelector<HTMLOutputElement>("[data-zoo-damage-state]")!;
  const measurements = ["width", "height", "depth"].map((dimension) =>
    container.querySelector<HTMLElement>(`[data-zoo-${dimension}]`)!);
  const cameraButtons = Array.from(container.querySelectorAll<HTMLButtonElement>("[data-zoo-view]"));
  const damageButtons = Array.from(container.querySelectorAll<HTMLButtonElement>("[data-zoo-damage]"));

  const scene = new Scene();
  scene.background = new Color(0x9aaca8);
  scene.fog = new Fog(0x9aaca8, 22, 67);
  const camera = new PerspectiveCamera(43, 1, 0.05, 130);
  const lighting = new HemisphereLight(0xebf8ff, 0xa58465, 2.05);
  const key = new DirectionalLight(0xffedce, 2.1);
  key.position.set(-4, 8, 5);
  const rim = new DirectionalLight(0xcee8f1, 0.95);
  rim.position.set(5, 4, -5);
  const floor = new Mesh(new PlaneGeometry(200, 200), new MeshBasicMaterial({ color: 0xb9bcb1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.022;
  const grid = new GridHelper(80, 80, 0x526d68, 0x798e84);
  grid.position.y = -0.018;
  grid.material.transparent = true;
  grid.material.opacity = 0.37;
  const shadow = contactShadow();
  scene.add(lighting, key, rim, floor, grid, shadow);

  const bounds = new Box3();
  const target = new Vector3();
  const size = new Vector3();
  const listeners = new AbortController();
  const { signal } = listeners;
  let model: Group | undefined;
  let renderer: Renderer | undefined;
  let controls: OrbitControls | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let pendingFrame = 0;
  let closing = false;
  let booting = false;
  const wearByAsset = new Map<string, number>();

  function showStatus(message: string, canRetry = false) {
    status.textContent = message;
    feedback.hidden = false;
    retry.hidden = !canRetry;
    backend.hidden = true;
  }

  function releaseRenderer() {
    cancelAnimationFrame(pendingFrame);
    pendingFrame = 0;
    controls?.dispose();
    controls = undefined;
    const oldRenderer = renderer;
    renderer = undefined;
    oldRenderer?.dispose();
    canvas?.remove();
    canvas = undefined;
    cameraButtons.forEach((button) => { button.disabled = true; });
  }

  function failedToRender(message: string) {
    releaseRenderer();
    showStatus(message, true);
  }

  function scheduleFrame() {
    if (pendingFrame || closing || !renderer) return;
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      try {
        renderer?.render(scene, camera);
        feedback.hidden = true;
      } catch (error) {
        console.error("Zoo rendering failed", error);
        failedToRender("The 3D viewer stopped rendering.");
      }
    });
  }

  function frame(view: View) {
    if (!controls || !model) return;
    const distance = fitDistance(bounds, target, views[view], camera);
    controls.target.copy(target);
    controls.minDistance = Math.max(0.25, size.length() * 0.36);
    controls.maxDistance = Math.max(4, size.length() * 5);
    camera.position.copy(target).addScaledVector(views[view], distance);
    controls.update();
    scheduleFrame();
  }

  function resize() {
    if (!renderer) return;
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    if (controls && model) {
      const offset = camera.position.clone().sub(target);
      const distance = offset.length();
      if (distance > 0) {
        const direction = offset.divideScalar(distance);
        const previousFit = fitDistance(bounds, target, direction, camera);
        camera.aspect = width / height;
        const nextFit = fitDistance(bounds, target, direction, camera);
        camera.position.copy(target).addScaledVector(direction, nextFit * distance / previousFit);
        controls.update();
      }
    }
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    scheduleFrame();
  }

  function setWear(value: number) {
    if (selected?.kind !== "Vehicle") return;
    wearByAsset.set(selected.id, value);
    slider.value = String(value);
    slider.style.setProperty("--zoo-damage", `${value}%`);
    const state = damageState(value);
    slider.setAttribute("aria-valuetext", `${state}, ${value}% damage`);
    damageOutput.value = state;
    damageButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(damageState(Number(button.dataset.zooDamage)) === state));
    });
    if (model) setReviewModelDamage(model, value / 100);
    scheduleFrame();
  }

  function selectAsset(entry: Asset) {
    if (model) {
      scene.remove(model);
      disposeObjects(model);
    }

    selected = entry;
    heading.textContent = entry.name;
    heading.dataset.reviewContext = entry.name;
    kindLabel.textContent = entry.kind;
    description.textContent = entry.description;
    wear.hidden = entry.kind !== "Vehicle";
    const nextModel = createReviewModel(entry.id);
    model = nextModel;
    scene.add(nextModel);
    bounds.setFromObject(nextModel, true);
    bounds.getCenter(target);
    bounds.getSize(size);
    shadow.position.x = target.x;
    shadow.position.z = target.z;
    shadow.scale.set(Math.max(0.9, size.x * 1.65), Math.max(0.75, size.z * 1.4), 1);
    const formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
    [size.x, size.y, size.z].forEach((measure, index) => {
      measurements[index]!.textContent = `${formatter.format(measure)} m`;
    });
    setWear(wearByAsset.get(entry.id) ?? 0);
    frame("oblique");
    assets.querySelectorAll<HTMLButtonElement>("[data-zoo-model]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.zooModel === entry.id));
    });
  }

  function showCategory(nextCategory: Asset["kind"]) {
    category = nextCategory;
    categoryList.querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.zooCategory === category));
    });

    const entries = modelCatalog.filter((entry) => entry.kind === category);
    assets.replaceChildren(...entries.map((entry) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.zooModel = entry.id;
      button.className = "copa-zoo-asset";
      button.textContent = entry.name;
      button.setAttribute("aria-pressed", String(entry.id === selected?.id));
      button.addEventListener("click", () => {
        if (entry.id !== selected?.id) selectAsset(entry);
      }, { signal });
      return button;
    }));
    if (entries[0] && selected?.kind !== category) selectAsset(entries[0]);
  }

  function keyboardOrbit(event: KeyboardEvent) {
    if (!controls) return;
    const step = Math.PI / 12;
    switch (event.key) {
      case "ArrowLeft": controls.rotateLeft(step); break;
      case "ArrowRight": controls.rotateLeft(-step); break;
      case "ArrowUp": controls.rotateUp(step); break;
      case "ArrowDown": controls.rotateUp(-step); break;
      case "+":
      case "=": controls.dollyIn(0.87); break;
      case "-": controls.dollyOut(0.87); break;
      case "Home": frame("oblique"); break;
      default: return;
    }
    event.preventDefault();
  }

  async function startRenderer() {
    if (closing || booting) return;
    booting = true;
    showStatus("Starting the 3D viewer…");
    const nextCanvas = document.createElement("canvas");
    nextCanvas.tabIndex = 0;
    nextCanvas.setAttribute("aria-label", "3D model preview. Arrow keys orbit, plus and minus zoom, Home resets.");
    nextCanvas.setAttribute("aria-describedby", "copa-zoo-help");
    nextCanvas.addEventListener("keydown", keyboardOrbit);
    canvas = nextCanvas;
    stage.prepend(nextCanvas);
    try {
      const nextRenderer = await createReviewRenderer(nextCanvas);
      if (closing) {
        nextRenderer.dispose();
        return;
      }
      renderer = nextRenderer;
      renderer.onDeviceLost = () => {
        if (!closing && renderer === nextRenderer) failedToRender("The graphics device was disconnected.");
      };
      camera.aspect = Math.max(1, stage.clientWidth) / Math.max(1, stage.clientHeight);
      camera.position.set(2, 2, 4);
      controls = new OrbitControls(camera, nextCanvas);
      controls.enablePan = false;
      controls.maxPolarAngle = Math.PI / 2 - 0.03;
      controls.minPolarAngle = 0.18;
      controls.addEventListener("change", scheduleFrame);
      frame("oblique");
      resize();
      cameraButtons.forEach((button) => { button.disabled = false; });
      backend.textContent = rendererLabel(renderer);
      backend.hidden = false;
    } catch (error) {
      if (closing) return;
      console.error("Zoo initialization failed", error);
      failedToRender("A WebGPU or WebGL 2 graphics context is required for the model preview.");
    } finally {
      booting = false;
    }
  }

  for (const family of Object.keys(labels) as Array<Asset["kind"]>) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.zooCategory = family;
    button.textContent = labels[family];
    button.addEventListener("click", () => {
      if (family !== category) showCategory(family);
    }, { signal });
    categoryList.append(button);
  }

  cameraButtons.forEach((button) => {
    button.disabled = true;
    button.addEventListener("click", () => frame(button.dataset.zooView as View), { signal });
  });
  damageButtons.forEach((button) => {
    button.addEventListener("click", () => setWear(Number(button.dataset.zooDamage)), { signal });
  });
  slider.addEventListener("input", () => setWear(slider.valueAsNumber), { signal });
  retry.addEventListener("click", () => { void startRenderer(); }, { signal });

  showCategory(category);
  if (selected) selectAsset(selected);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  void startRenderer();

  return () => {
    closing = true;
    listeners.abort();
    resizeObserver.disconnect();
    releaseRenderer();
    disposeObjects(scene);
  };
}
