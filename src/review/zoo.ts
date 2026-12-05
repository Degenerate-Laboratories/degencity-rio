import {
  ACESFilmicToneMapping,
  Box3,
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Fog,
  Group,
  GridHelper,
  HemisphereLight,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
} from "three/webgpu";
import type { Object3D, Texture } from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { modelCatalog, vehicleDamageThresholds } from "../content/review-models";
import { getRealisticReviewAsset, loadRealisticReviewModel, setRealisticVehicleDamage } from "../content/realistic/models";
import { loadReviewEnvironment } from "../content/realistic/lighting";
import { createReviewRenderer, rendererLabel } from "./renderer";
import { createEngineBench } from "./engine-bench";
import { glbVehicles, type GlbVehicle } from "./glb-vehicles";
import { cars, type CarSpec } from "../drive/cars";
import { buildProceduralCar } from "../gyms/driving/procedural-car";
import { designOf, proceduralModels, JAGUAR } from "../gyms/driving/car-geometry";
import "./zoo.css";

type Asset = (typeof modelCatalog)[number];
type Renderer = Awaited<ReturnType<typeof createReviewRenderer>>;
const reviewCatalog = modelCatalog.filter((entry) => getRealisticReviewAsset(entry.id));

// The roster vehicles that have real procedural geometry (cars + the bike), built in-page from code.
const proceduralVehicles = cars.filter((spec) => proceduralModels.has(spec.model));

/** Assemble a procedural vehicle into one Group the zoo can frame and measure like a loaded model
 *  (body + cloned wheels per axle — the same recipe the car shop preview uses). */
function buildProceduralVehicle(spec: CarSpec): { group: Group; setBrake?: (on: boolean) => void } {
  const group = new Group();
  const kit = buildProceduralCar(spec);
  const design = designOf(spec.model) ?? JAGUAR;
  if (kit.chassis) group.add(kit.chassis);
  if (kit.wheel) for (const [z, r, , halfTrack] of design.axles) for (const side of [-1, 1]) {
    const wheel = kit.wheel.clone(true);
    if (side < 0) wheel.scale.x *= -1;
    wheel.position.set(side * halfTrack, r, z);
    group.add(wheel);
  }
  return { group, setBrake: (kit as { setBrake?: (on: boolean) => void }).setBrake };
}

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
  let selected: Asset | undefined = reviewCatalog.find((entry) => entry.id === initialAssetId) ?? reviewCatalog[0];
  let category = selected?.kind ?? "Character";
  let vehicleSource: "glb" | "proc" = "glb";
  let selectedProc: CarSpec | undefined;
  let selectedGlb: string | undefined; // GLB-backed game vehicles live in the Vehicle/GLB list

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
          <div class="copa-zoo-source-filter" role="group" aria-label="Vehicle source" hidden>
            <button type="button" data-zoo-source-filter="glb" aria-pressed="true">GLB models</button>
            <button type="button" data-zoo-source-filter="proc" aria-pressed="false">Procedural</button>
          </div>
          <div class="copa-zoo-assets" aria-label="Models"></div>
          <div class="copa-zoo-import">
            <label for="copa-zoo-file">Open a local GLB or VRM</label>
            <input id="copa-zoo-file" type="file" accept=".glb,.vrm,model/gltf-binary" disabled>
            <p>The file opens in this browser and stays on your device.</p>
          </div>
        </div>
        <div class="copa-zoo-specimen">
          <p class="copa-zoo-description" data-zoo-description></p>
          <a class="copa-zoo-source" data-zoo-source target="_blank" rel="noreferrer"></a>
          <dl class="copa-zoo-measurements">
            <div><dt>Width</dt><dd data-zoo-width>—</dd></div>
            <div><dt>Height</dt><dd data-zoo-height>—</dd></div>
            <div><dt>Depth</dt><dd data-zoo-depth>—</dd></div>
          </dl>
          <div class="copa-zoo-wear" data-zoo-wear hidden>
            <div class="copa-zoo-wear-heading">
              <label for="copa-zoo-damage">Damage preview</label>
              <output for="copa-zoo-damage" data-zoo-damage-state>Intact</output>
            </div>
            <input type="range" id="copa-zoo-damage" min="0" max="100" value="0" step="1" />
            <div class="copa-zoo-ticks" aria-hidden="true"><span>0%</span><span>100%</span></div>
            <div class="copa-zoo-presets" role="group" aria-label="Damage presets">
              ${damagePresets.map(({ percent, state }) =>
                `<button type="button" data-zoo-damage="${percent}">${state}</button>`).join("")}
            </div>
          </div>
          <div class="copa-zoo-wear" data-zoo-brake hidden>
            <div class="copa-zoo-wear-heading"><span>Tail lamps</span><output data-zoo-brake-state>Running</output></div>
            <div class="copa-zoo-presets" role="group" aria-label="Tail lamp state">
              <button type="button" data-zoo-brake-set="0" aria-pressed="true">Running</button>
              <button type="button" data-zoo-brake-set="1" aria-pressed="false">Braking</button>
            </div>
          </div>
          <div class="copa-zoo-engine" data-zoo-engine hidden></div>
        </div>
      </aside>
    </section>`;

  const stage = container.querySelector<HTMLElement>(".copa-zoo-viewport")!;
  const categoryList = container.querySelector<HTMLElement>(".copa-zoo-categories")!;
  const assets = container.querySelector<HTMLElement>(".copa-zoo-assets")!;
  const sourceFilter = container.querySelector<HTMLElement>(".copa-zoo-source-filter")!;
  const heading = container.querySelector<HTMLElement>("[data-zoo-name]")!;
  const kindLabel = container.querySelector<HTMLElement>("[data-zoo-kind]")!;
  const description = container.querySelector<HTMLElement>("[data-zoo-description]")!;
  const source = container.querySelector<HTMLAnchorElement>("[data-zoo-source]")!;
  const localInput = container.querySelector<HTMLInputElement>("#copa-zoo-file")!;
  const backend = container.querySelector<HTMLElement>("[data-zoo-backend]")!;
  const feedback = container.querySelector<HTMLElement>("[data-zoo-feedback]")!;
  const status = container.querySelector<HTMLElement>("[data-zoo-status]")!;
  const retry = container.querySelector<HTMLButtonElement>("[data-zoo-retry]")!;
  const wear = container.querySelector<HTMLElement>("[data-zoo-wear]")!;
  const engineHost = container.querySelector<HTMLElement>("[data-zoo-engine]")!;
  const brakePanel = container.querySelector<HTMLElement>("[data-zoo-brake]")!;
  const brakeState = container.querySelector<HTMLElement>("[data-zoo-brake-state]")!;
  let setBrake: ((on: boolean) => void) | undefined;
  const applyBrake = (on: boolean) => {
    setBrake?.(on);
    brakeState.textContent = on ? "Braking" : "Running";
    brakePanel.querySelectorAll<HTMLButtonElement>("[data-zoo-brake-set]").forEach((b) =>
      b.setAttribute("aria-pressed", String((b.dataset.zooBrakeSet === "1") === on)));
  };
  const slider = container.querySelector<HTMLInputElement>("#copa-zoo-damage")!;
  const damageOutput = container.querySelector<HTMLOutputElement>("[data-zoo-damage-state]")!;
  const measurements = ["width", "height", "depth"].map((dimension) =>
    container.querySelector<HTMLElement>(`[data-zoo-${dimension}]`)!);
  const cameraButtons = Array.from(container.querySelectorAll<HTMLButtonElement>("[data-zoo-view]"));
  const damageButtons = Array.from(container.querySelectorAll<HTMLButtonElement>("[data-zoo-damage]"));

  const scene = new Scene();
  scene.background = new Color(0x282e31);
  scene.fog = new Fog(0x282e31, 22, 67);
  const camera = new PerspectiveCamera(43, 1, 0.05, 130);
  const lighting = new HemisphereLight(0xe0eeff, 0x7e695d, 0.78);
  const key = new DirectionalLight(0xffedce, 2.25);
  key.position.set(-4, 8, 5);
  const rim = new DirectionalLight(0xc5e0ff, 1.28);
  rim.position.set(5, 4, -5);
  const floor = new Mesh(new PlaneGeometry(200, 200), new MeshStandardMaterial({ color: 0x393d3b, roughness: 0.86, metalness: 0.04 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.022;
  const grid = new GridHelper(80, 80, 0x778987, 0x596360);
  grid.position.y = -0.018;
  grid.material.transparent = true;
  grid.material.opacity = 0.58;
  const shadow = contactShadow();
  scene.add(lighting, key, rim, floor, grid, shadow);

  const bounds = new Box3();
  const target = new Vector3();
  const size = new Vector3();
  const listeners = new AbortController();
  const { signal } = listeners;
  brakePanel.querySelectorAll<HTMLButtonElement>("[data-zoo-brake-set]").forEach((b) =>
    b.addEventListener("click", () => applyBrake(b.dataset.zooBrakeSet === "1"), { signal }));
  const engineBench = createEngineBench(engineHost, signal);
  let model: Group | undefined;
  let renderer: Renderer | undefined;
  let controls: OrbitControls | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let pendingFrame = 0;
  let closing = false;
  let booting = false;
  let currentLoad = 0;
  let loadingModel = true;
  let assetFailed = false;
  let localFile: File | undefined;
  const wearByAsset = new Map<string, number>();

  function showStatus(message: string, canRetry = false) {
    status.textContent = message;
    feedback.hidden = false;
    retry.textContent = "Retry viewer";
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
    localInput.disabled = true;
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
        if (!loadingModel && !assetFailed) feedback.hidden = true;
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
    if (model) setRealisticVehicleDamage(model, value / 100);
    scheduleFrame();
  }

  function resetStage() {
    const request = ++currentLoad;
    setBrake = undefined;
    brakePanel.hidden = true;
    if (model) {
      scene.remove(model);
      disposeObjects(model);
      model = undefined;
    }

    loadingModel = true;
    assetFailed = false;
    status.textContent = "Loading 3D reference…";
    feedback.hidden = false;
    retry.hidden = true;
    shadow.visible = false;
    for (const measurement of measurements) measurement.textContent = "—";
    return request;
  }

  function adoptModel(nextModel: Group, request: number) {
    if (closing || request !== currentLoad) {
      disposeObjects(nextModel);
      return;
    }
    model = nextModel;
    scene.add(nextModel);
    bounds.setFromObject(nextModel, true);
    bounds.getCenter(target);
    bounds.getSize(size);
    shadow.position.x = target.x;
    shadow.position.z = target.z;
    shadow.scale.set(Math.max(0.9, size.x * 1.65), Math.max(0.75, size.z * 1.4), 1);
    shadow.visible = true;
    const formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
    [size.x, size.y, size.z].forEach((measure, index) => {
      measurements[index]!.textContent = `${formatter.format(measure)} m`;
    });
    loadingModel = false;
    if (selected) setWear(wearByAsset.get(selected.id) ?? 0);
    frame("oblique");
  }

  function rejectModel(message: string, request: number) {
    if (closing || request !== currentLoad) return;
    loadingModel = false;
    assetFailed = true;
    status.textContent = message;
    feedback.hidden = false;
    retry.textContent = "Retry model";
    retry.hidden = false;
  }

  function selectAsset(entry: Asset) {
    const asset = getRealisticReviewAsset(entry.id);
    if (!asset) return;
    const request = resetStage();
    localFile = undefined;
    localInput.value = "";
    selected = entry;
    selectedProc = undefined;
    selectedGlb = undefined;
    heading.textContent = asset.name;
    heading.dataset.reviewContext = asset.name;
    kindLabel.textContent = entry.kind;
    description.textContent = asset.description;
    source.hidden = false;
    source.textContent = asset.credit;
    source.href = asset.source;
    wear.hidden = entry.kind !== "Vehicle";
    engineHost.hidden = entry.kind !== "Vehicle";
    setWear(wearByAsset.get(entry.id) ?? 0);
    assets.querySelectorAll<HTMLButtonElement>("[data-zoo-model]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.zooModel === entry.id));
    });
    assets.querySelectorAll<HTMLButtonElement>("[data-zoo-glb]").forEach((button) => {
      button.setAttribute("aria-pressed", "false");
    });
    void loadRealisticReviewModel(entry.id).then((nextModel) => {
      if (!nextModel) throw new Error(`Missing review asset: ${entry.id}`);
      adoptModel(nextModel, request);
    }).catch((error: unknown) => {
      console.error("Zoo reference failed to load", error);
      rejectModel("The 3D reference could not load.", request);
    });
  }

  function selectLocal(file: File) {
    const device = renderer;
    if (!device) return;
    const request = resetStage();
    localFile = file;
    selected = undefined;
    selectedProc = undefined;
    selectedGlb = undefined;
    heading.textContent = file.name;
    heading.dataset.reviewContext = "Local model";
    kindLabel.textContent = "Local model";
    description.textContent = "Neutral-pose inspection of the embedded mesh and materials. This file remains separate from the project collection.";
    source.hidden = true;
    wear.hidden = true;
    engineHost.hidden = true;
    assets.querySelectorAll<HTMLButtonElement>("[data-zoo-model]").forEach((button) => {
      button.setAttribute("aria-pressed", "false");
    });
    void import("../content/realistic/local-model")
      .then(({ loadLocalReviewModel }) => loadLocalReviewModel(file, device))
      .then((nextModel) => adoptModel(nextModel, request))
      .catch((error: unknown) => rejectModel(error instanceof Error ? error.message : "This file could not be previewed.", request));
  }

  function assetButton(label: string, pressed: boolean, onPick: () => void) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copa-zoo-asset";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(pressed));
    button.addEventListener("click", onPick, { signal });
    return button;
  }

  function renderAssets() {
    sourceFilter.hidden = category !== "Vehicle";
    if (category === "Vehicle" && vehicleSource === "proc") {
      assets.replaceChildren(...proceduralVehicles.map((spec) => {
        const button = assetButton(spec.name, spec.id === selectedProc?.id, () => {
          if (spec.id !== selectedProc?.id) selectProcedural(spec);
        });
        button.dataset.zooProc = spec.id;
        return button;
      }));
      if (proceduralVehicles[0] && !selectedProc) selectProcedural(proceduralVehicles[0]);
      return;
    }
    const entries = reviewCatalog.filter((entry) => entry.kind === category);
    const buttons = entries.map((entry) => {
      const button = assetButton(getRealisticReviewAsset(entry.id)!.name, entry.id === selected?.id, () => {
        if (entry.id !== selected?.id) selectAsset(entry);
      });
      button.dataset.zooModel = entry.id;
      return button;
    });
    // The game's own GLB vehicles — hero cars, the traffic and wild fleet, boats and the helicopter — follow the
    // reference models in the Vehicle / GLB list.
    if (category === "Vehicle") for (const vehicle of glbVehicles) {
      const button = assetButton(vehicle.name, vehicle.id === selectedGlb, () => {
        if (vehicle.id !== selectedGlb) selectGlbVehicle(vehicle);
      });
      button.dataset.zooGlb = vehicle.id;
      buttons.push(button);
    }
    assets.replaceChildren(...buttons);
    // Auto-select the first reference asset when the category has no active selection. A selected GLB vehicle only
    // counts as the active selection within the Vehicle category — switching to Characters/Buildings still loads
    // their first asset.
    if (entries[0] && selected?.kind !== category && !(category === "Vehicle" && selectedGlb)) selectAsset(entries[0]);
  }

  function showCategory(nextCategory: Asset["kind"]) {
    category = nextCategory;
    categoryList.querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.zooCategory === category));
    });
    renderAssets();
  }

  function setVehicleSource(next: "glb" | "proc") {
    if (vehicleSource === next) return;
    vehicleSource = next;
    for (const button of sourceFilter.querySelectorAll<HTMLButtonElement>("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.zooSourceFilter === next));
    }
    selected = undefined;
    selectedProc = undefined;
    selectedGlb = undefined;
    renderAssets();
  }

  function selectProcedural(spec: CarSpec) {
    const request = resetStage();
    localFile = undefined;
    localInput.value = "";
    selected = undefined;
    selectedProc = spec;
    selectedGlb = undefined;
    heading.textContent = spec.name;
    heading.dataset.reviewContext = spec.name;
    kindLabel.textContent = "Procedural vehicle";
    description.textContent = `${spec.cls} · procedural model “${spec.model}”, built in-page from code.`;
    source.hidden = true;
    wear.hidden = true;                 // the damage preview is a GLB-only feature
    engineHost.hidden = false;
    engineBench.selectVoiceForCar(spec.id);   // load this car's default in-game engine voice
    assets.querySelectorAll<HTMLButtonElement>("[data-zoo-proc]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.zooProc === spec.id));
    });
    try {
      const built = buildProceduralVehicle(spec);
      setBrake = built.setBrake;
      brakePanel.hidden = !setBrake;
      applyBrake(false);
      adoptModel(built.group, request);
    } catch (error) {
      console.error("Procedural vehicle failed to build", error);
      rejectModel("The procedural vehicle could not be built.", request);
    }
  }

  function selectGlbVehicle(vehicle: GlbVehicle) {
    const request = resetStage();
    localFile = undefined;
    localInput.value = "";
    selected = undefined;
    selectedProc = undefined;
    selectedGlb = vehicle.id;
    heading.textContent = vehicle.name;
    heading.dataset.reviewContext = vehicle.name;
    kindLabel.textContent = "GLB vehicle";
    description.textContent = vehicle.voiceId
      ? "In-game GLB model, assembled with its wheels as the game renders it."
      : "In-game GLB model, shown with its authored materials.";
    source.hidden = true;
    wear.hidden = true;                 // damage preview is a realistic-reference feature
    engineHost.hidden = !vehicle.voiceId;
    if (vehicle.voiceId) engineBench.selectVoiceForCar(vehicle.voiceId);
    assets.querySelectorAll<HTMLButtonElement>("[data-zoo-model]").forEach((button) => {
      button.setAttribute("aria-pressed", "false");
    });
    assets.querySelectorAll<HTMLButtonElement>("[data-zoo-glb]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.zooGlb === vehicle.id));
    });
    vehicle.build()
      .then((nextModel) => adoptModel(nextModel, request))
      .catch((error: unknown) => {
        console.error("GLB vehicle failed to build", vehicle.id, error);
        rejectModel("This vehicle could not be built.", request);
      });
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
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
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
      localInput.disabled = false;
      if (assetFailed) {
        status.textContent = "The 3D reference could not load.";
        retry.textContent = "Retry model";
        retry.hidden = false;
      } else if (loadingModel) {
        status.textContent = "Loading 3D reference…";
      }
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

  for (const button of sourceFilter.querySelectorAll<HTMLButtonElement>("button")) {
    button.addEventListener("click", () => setVehicleSource(button.dataset.zooSourceFilter as "glb" | "proc"), { signal });
  }
  cameraButtons.forEach((button) => {
    button.disabled = true;
    button.addEventListener("click", () => frame(button.dataset.zooView as View), { signal });
  });
  damageButtons.forEach((button) => {
    button.addEventListener("click", () => setWear(Number(button.dataset.zooDamage)), { signal });
  });
  slider.addEventListener("input", () => setWear(slider.valueAsNumber), { signal });
  localInput.addEventListener("change", () => {
    const file = localInput.files?.[0];
    if (file) selectLocal(file);
  }, { signal });
  retry.addEventListener("click", () => {
    if (renderer && localFile) selectLocal(localFile);
    else if (renderer && selected) selectAsset(selected);
    else void startRenderer();
  }, { signal });

  showCategory(category);
  if (selected) selectAsset(selected);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  void startRenderer();
  void loadReviewEnvironment().then((environment) => {
    if (closing) {
      environment.dispose();
      return;
    }
    scene.environment = environment;
    scene.environmentIntensity = 0.64;
    scheduleFrame();
  }).catch((error: unknown) => {
    if (!closing) console.warn("Zoo light probe unavailable", error);
  });

  return () => {
    closing = true;
    listeners.abort();
    engineBench.dispose();
    resizeObserver.disconnect();
    releaseRenderer();
    disposeObjects(scene);
    scene.environment?.dispose();
  };
}
