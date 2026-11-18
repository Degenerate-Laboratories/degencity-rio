import { ACESFilmicToneMapping, PerspectiveCamera, Vector3 } from "three/webgpu";
import type { WebGPURenderer } from "three/webgpu";
import { vehicleCondition } from "../content/vehicle-damage";
import { GymSimulation, gymDefaults, gymStepTime, idleGymInput } from "../sim/gym";
import { createReviewRenderer, rendererLabel } from "./renderer";
import { makeGymScene, paintGymMap } from "./gym/scene";
import type { RioLight } from "./gym/environment";
import "./gym.css";

const lookDefaults = { fov: 72, sensitivity: 0.24, invertLook: false };
const lookScale = Math.PI / 180;
const capturedKeys = new Set([
  "Digit1", "Digit2", "KeyR", "KeyX", "KeyW", "KeyA", "KeyS", "KeyD", "KeyC", "KeyQ", "KeyE", "KeyH", "KeyV", "Space",
  "ShiftLeft", "ShiftRight", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);

const tuneControls = [
  { setting: "walkSpeed", label: "Walk speed", min: 2, max: 6.5, step: 0.1, unit: " m/s" },
  { setting: "sprintSpeed", label: "Sprint speed", min: 4, max: 10, step: 0.1, unit: " m/s" },
  { setting: "crouchSpeed", label: "Crouch speed", min: 1, max: 4, step: 0.05, unit: " m/s" },
  { setting: "jumpPower", label: "Jump", min: 3.2, max: 6.5, step: 0.1, unit: " m/s" },
  { setting: "steerRate", label: "Steering", min: 0.8, max: 3, step: 0.05, unit: "" },
  { setting: "acceleration", label: "Acceleration", min: 3, max: 14, step: 0.5, unit: " m/s²" },
  { setting: "heatTime", label: "Search time", min: 0.25, max: 1.5, step: 0.05, unit: "×" },
  { setting: "fov", label: "Vertical FOV", min: 55, max: 95, step: 1, unit: "°" },
  { setting: "sensitivity", label: "Mouse sensitivity", min: 0.08, max: 0.45, step: 0.01, unit: "°/px" },
] as const;

const gymMarkup = `
  <div class="gym-shell" data-review-context="Systems gym">
    <header class="gym-heading"><h1>Systems gym</h1><p>Practice movement, cover and combat on a Copa street. Two crew lookouts hold the far side of the wall.</p></header>
    <div class="gym-main">
      <div class="gym-screen">
        <canvas class="gym-view" tabindex="0" aria-label="Interactive 3D test court. Focus the court and use WASD to move. Use arrow keys or mouse to look."></canvas>
        <div class="gym-hud">
          <div class="gym-hud-badge"><span data-gym-pose>ON FOOT</span><strong data-gym-speed>0 km/h</strong></div>
          <div class="gym-hud-badge"><span data-gym-weapon></span><strong data-gym-health></strong></div>
          <div class="gym-hud-badge gym-heat"><span data-gym-stars>☆☆☆☆☆</span><strong data-gym-phase>Clear</strong></div>
        </div>
        <span class="gym-reticle" aria-hidden="true"></span>
        <canvas class="gym-map" width="224" height="180" aria-label="Court map. The ivory arrow marks your position, yellow marks the car and orange marks the last reported area."></canvas>
        <div class="gym-overlay" role="status"><span>Starting the test court…</span></div>
        <div class="gym-prompt"><strong data-gym-prompt>Test court</strong><span data-gym-action></span></div>
      </div>
      <div class="gym-toolbar" aria-label="Court controls">
        <button type="button" data-gym-command="capture" disabled>Capture mouse</button>
        <button type="button" data-gym-command="reset" disabled>Reset court</button>
        <label class="gym-light-control">Lighting
          <select id="gym-light" disabled><option value="day">Daylight</option><option value="dusk" selected>Blue hour</option><option value="night">Night</option></select>
        </label>
        <label class="gym-light-control gym-grid-control"><input id="gym-grid" type="checkbox" disabled> Show grid</label>
        <span data-gym-renderer class="gym-renderer">Checking GPU</span>
      </div>
      <div class="gym-controls">
        <p><b>On foot</b> WASD move · Shift sprint · C crouch · Space jump · Q cover · E board</p>
        <p><b>Combat</b> 1 sidearm · 2 carbine · R reload · X holster · approach or hit a lookout to start the encounter</p>
        <p><b>Driving</b> WASD drive · Space brake · V camera · E exit below 6 km/h</p>
        <p><b>Camera</b> Drag or use arrow keys to look · Scroll in for first person, out for chase · Right click to aim · Click to fire · H dispatch report · Esc releases the mouse</p>
      </div>
    </div>
    <aside class="gym-panel" aria-label="Simulation controls">
      <section class="gym-drill">
        <h2>Drills</h2>
        <p data-gym-notice role="status">Loading movement and collision…</p>
        <div class="gym-drill-controls">
          <button type="button" data-gym-command="report" disabled>Dispatch report</button>
          <button type="button" data-gym-command="clear" disabled>Clear heat</button>
          <button type="button" data-gym-command="impact" disabled>Apply impact</button>
          <button type="button" data-gym-command="repair" disabled>Repair car</button>
        </div>
        <p class="gym-aim-results">Aim probe hits <output data-gym-aim>0 / 0</output></p>
        <label class="gym-range-label" for="gym-integrity">Car integrity <output id="gym-integrity-value" for="gym-integrity">100 · Intact</output></label>
        <input id="gym-integrity" type="range" min="0" max="100" value="100" disabled>
      </section>
      <details class="gym-tuning" open>
        <summary>Live tuning</summary>
        <div class="gym-settings">
          ${tuneControls.map(({ setting, label, min, max, step }) => `
            <label class="gym-range-label" for="gym-tune-${setting}">${label} <output for="gym-tune-${setting}"></output></label>
            <input id="gym-tune-${setting}" type="range" min="${min}" max="${max}" step="${step}" disabled>
          `).join("")}
          <label class="gym-checkbox"><input type="checkbox" id="gym-invert-look" disabled> Invert vertical look</label>
        </div>
        <div class="gym-tuning-actions">
          <button type="button" data-gym-command="defaults" disabled>Restore defaults</button>
          <button type="button" data-gym-command="copy" disabled>Copy tuning</button>
        </div>
        <textarea class="gym-export" aria-label="Tuning JSON" readonly hidden></textarea>
      </details>
    </aside>
  </div>
`;

export function mountGym(container: HTMLElement): () => void {
  container.innerHTML = gymMarkup;
  const root = container.querySelector<HTMLElement>(".gym-shell")!;
  const screen = root.querySelector<HTMLElement>(".gym-screen")!;
  const canvas = root.querySelector<HTMLCanvasElement>(".gym-view")!;
  const map = root.querySelector<HTMLCanvasElement>(".gym-map")!;
  const aimCount = root.querySelector<HTMLOutputElement>("[data-gym-aim]")!;
  const overlay = root.querySelector<HTMLElement>(".gym-overlay")!;
  const pose = root.querySelector<HTMLElement>("[data-gym-pose]")!;
  const speed = root.querySelector<HTMLElement>("[data-gym-speed]")!;
  const stars = root.querySelector<HTMLElement>("[data-gym-stars]")!;
  const phase = root.querySelector<HTMLElement>("[data-gym-phase]")!;
  const prompt = root.querySelector<HTMLElement>("[data-gym-prompt]")!;
  const action = root.querySelector<HTMLElement>("[data-gym-action]")!;
  const notice = root.querySelector<HTMLElement>("[data-gym-notice]")!;
  const rendererStatus = root.querySelector<HTMLElement>("[data-gym-renderer]")!;
  const lightSelect = root.querySelector<HTMLSelectElement>("#gym-light")!;
  const gridToggle = root.querySelector<HTMLInputElement>("#gym-grid")!;
  const integrityRange = root.querySelector<HTMLInputElement>("#gym-integrity")!;
  const integrityValue = root.querySelector<HTMLOutputElement>("#gym-integrity-value")!;
  const invertLook = root.querySelector<HTMLInputElement>("#gym-invert-look")!;
  const capture = root.querySelector<HTMLButtonElement>('[data-gym-command="capture"]')!;
  const tuningExport = root.querySelector<HTMLTextAreaElement>(".gym-export")!;

  const scope = new AbortController();
  const { signal } = scope;
  const camera = new PerspectiveCamera(lookDefaults.fov, 1, 0.045, 155);
  camera.rotation.order = "YXZ";
  const settings = { ...lookDefaults };
  const keys = new Set<string>();
  const taps = new Set<string>();
  const chase = new Vector3();
  const chaseTarget = new Vector3();
  let renderer: WebGPURenderer | undefined;
  let sim: GymSimulation | undefined;
  let stage: ReturnType<typeof makeGymScene> | undefined;
  let resize: ResizeObserver | undefined;
  let frame = 0;
  let yaw = 0;
  let pitch = -0.025;
  let rightButton = false;
  let triggerHeld = false;
  let zoom = 3.6;
  let firstPerson = false;
  const weapon = root.querySelector<HTMLElement>("[data-gym-weapon]")!;
  const health = root.querySelector<HTMLElement>("[data-gym-health]")!;
  let hood = false;
  let wasDriving = false;
  let cameraReady = false;
  let drag: { pointer: number; x: number; y: number; moved: number } | undefined;

  function write(node: HTMLElement, string: string) {
    if (node.textContent !== string) node.textContent = string;
  }

  function clearKeys() {
    keys.clear();
    taps.clear();
    drag = undefined;
    rightButton = false;
    triggerHeld = false;
  }

  function look(x: number, y: number) {
    yaw = Math.atan2(Math.sin(yaw - x * settings.sensitivity * lookScale), Math.cos(yaw - x * settings.sensitivity * lookScale));
    pitch = Math.max(-1.26, Math.min(1.47, pitch - y * settings.sensitivity * lookScale * (settings.invertLook ? -1 : 1)));
  }

  function updateSettings() {
    if (!sim) return;
    for (const { setting, unit } of tuneControls) {
      const slider = root.querySelector<HTMLInputElement>(`#gym-tune-${setting}`)!;
      const output = root.querySelector<HTMLOutputElement>(`output[for="gym-tune-${setting}"]`)!;
      const value = setting in sim.settings ? sim.settings[setting as keyof typeof gymDefaults] : settings[setting as "fov" | "sensitivity"];
      slider.value = String(value);
      output.value = `${value}${unit}`;
    }
    invertLook.checked = settings.invertLook;
  }

  function readSettings() {
    if (!sim) return;
    for (const { setting, unit } of tuneControls) {
      const slider = root.querySelector<HTMLInputElement>(`#gym-tune-${setting}`)!;
      const value = slider.valueAsNumber;
      if (setting in sim.settings) sim.settings[setting as keyof typeof gymDefaults] = value;
      else settings[setting as "fov" | "sensitivity"] = value;
      root.querySelector<HTMLOutputElement>(`output[for="gym-tune-${setting}"]`)!.value = `${value}${unit}`;
    }
    settings.invertLook = invertLook.checked;
  }

  function updateHud(state: GymSimulation) {
    write(pose, state.driving ? "Driving" : state.inCover ? "In cover" : state.isCrouched ? "Crouched" : state.isGrounded ? "On foot" : "Airborne");
    write(speed, `${Math.round(state.driving ? state.kmh : state.playerSpeed * 3.6)} km/h`);
    write(stars, state.heatStars ? "★".repeat(state.heatStars) + "☆".repeat(5 - state.heatStars) : "☆☆☆☆☆");
    write(phase, state.heatPhase === "Cooling" ? `Cooling · ${Math.ceil(state.searchRemaining)}s` : state.heatPhase);
    write(notice, state.notice);
    write(weapon, state.holstered ? "Holstered" : (state.weapon ? "Maré carbine" : "Sol sidearm") + " · " + (state.reloadTime ? "Reloading" : state.ammo[state.weapon] + " / " + (state.weapon ? 18 : 12)));
    write(health, state.health + " HP · " + state.enemies.filter(e => e.hp > 0).length + " lookouts");
    root.dataset.gymCamera = state.driving ? (hood ? "hood" : "chase") : firstPerson ? "first" : "third";
    root.classList.toggle("gym-under-fire", state.health > 0 && state.incoming > 0);
    root.classList.toggle("gym-firing", state.health > 0 && state.flash > 0);
    aimCount.value = `${state.aimHits} / ${state.aimAttempts}`;
    integrityRange.value = String(state.integrity);
    integrityValue.value = `${state.integrity} · ${vehicleCondition(state.integrity)}`;
    root.dataset.gymState = state.driving ? "driving" : state.inCover ? "cover" : state.isCrouched ? "crouch" : "foot";
    root.dataset.gymHeat = state.heatPhase.toLowerCase();
    root.classList.toggle("gym-is-driving", state.driving);

    if (!state.health || state.enemies.every(enemy => enemy.hp === 0)) {
      write(prompt, state.health ? "Court cleared" : "Downed");
      write(action, "Reset court to retry");
    } else if (state.driving) {
      write(prompt, vehicleCondition(state.integrity) === "Stalled" ? "Engine stalled" : `Review car · ${vehicleCondition(state.integrity)}`);
      write(action, state.kmh > 6 ? "Space brake" : "E exit");
    } else if (state.inCover) {
      write(prompt, "Move along the wall");
      write(action, "A / D strafe · Q leave");
    } else if (state.canCover) {
      write(prompt, "Low wall");
      write(action, "Q enter cover");
    } else if (state.nearCar) {
      write(prompt, "Review car");
      write(action, "E board");
    } else if (state.enemies.some(enemy => enemy.alert)) {
      write(prompt, state.incoming > 0 ? "Taking fire" : "Spotted by the lookouts");
      write(action, "Move behind the low wall to break sight");
    } else {
      write(prompt, "Movement court");
      write(action, document.pointerLockElement === canvas ? "H simulate dispatch" : "Drag to look");
    }
    paintGymMap(map, state, yaw);
  }

  function reset() {
    sim?.reset();
    clearKeys();
    yaw = 0;
    pitch = -0.025;
    zoom = 3.6;
    firstPerson = false;
    hood = false;
    wasDriving = false;
    cameraReady = false;
    canvas.focus();
  }

  function mouseLocked() {
    return document.pointerLockElement === canvas;
  }

  function useLookFallback() {
    if (!sim) return;
    sim.notice = "Mouse lock unavailable. Drag on the court or use the arrow keys to look.";
    updateHud(sim);
  }

  for (const element of root.querySelectorAll<HTMLElement>("[data-gym-command]")) {
    element.addEventListener("click", async () => {
      if (!sim) return;
      switch (element.dataset.gymCommand) {
        case "capture":
          if (mouseLocked()) {
            document.exitPointerLock();
            return;
          }
          canvas.focus();
          try {
            if (typeof canvas.requestPointerLock === "function") await canvas.requestPointerLock();
            else useLookFallback();
          } catch {
            useLookFallback();
          }
          break;
        case "reset": reset(); break;
        case "report": sim.report(); break;
        case "clear":
          sim.clearHeat();
          sim.notice = "Dispatch cleared.";
          break;
        case "impact": sim.applyImpact(28); break;
        case "repair": sim.repairCar(); break;
        case "defaults":
          Object.assign(sim.settings, gymDefaults);
          Object.assign(settings, lookDefaults);
          updateSettings();
          sim.notice = "Tuning defaults restored.";
          break;
        case "copy": {
          const json = JSON.stringify({ ...sim.settings, ...settings }, null, 2);
          try {
            await navigator.clipboard.writeText(json);
            if (!signal.aborted) sim.notice = "Tuning copied.";
          } catch {
            if (signal.aborted) return;
            tuningExport.hidden = false;
            tuningExport.value = json;
            tuningExport.focus();
            tuningExport.select();
          }
          break;
        }
      }
      if (!signal.aborted) updateHud(sim);
    }, { signal });
  }

  lightSelect.addEventListener("change", () => {
    stage?.setLight(lightSelect.value as RioLight);
    root.dataset.gymLight = lightSelect.value;
  }, { signal });
  gridToggle.addEventListener("input", () => stage?.setGrid(gridToggle.checked), { signal });
  root.querySelector(".gym-settings")!.addEventListener("input", readSettings, { signal });
  integrityRange.addEventListener("input", () => {
    if (!sim) return;
    sim.setIntegrity(integrityRange.valueAsNumber);
    updateHud(sim);
  }, { signal });
  window.addEventListener("keydown", (event) => {
    if (!sim || (!mouseLocked() && document.activeElement !== canvas) || !capturedKeys.has(event.code)
      || event.metaKey || event.altKey || event.ctrlKey) return;
    event.preventDefault();
    if (!keys.has(event.code) && !event.repeat) taps.add(event.code);
    keys.add(event.code);
  }, { signal });
  window.addEventListener("keyup", (event) => { keys.delete(event.code); }, { signal });
  window.addEventListener("blur", clearKeys, { signal });
  canvas.addEventListener("blur", clearKeys, { signal });
  document.addEventListener("visibilitychange", clearKeys, { signal });
  document.addEventListener("pointerlockchange", () => {
    capture.textContent = mouseLocked() ? "Release mouse" : "Capture mouse";
    if (!mouseLocked()) clearKeys();
  }, { signal });
  document.addEventListener("pointerlockerror", useLookFallback, { signal });
  canvas.addEventListener("wheel", event => {
    if (!sim || sim.driving) return;
    event.preventDefault();
    zoom = Math.max(0, Math.min(5.5, zoom + Math.sign(event.deltaY) * 0.9));
    if (zoom < 0.1) zoom = 0;
  }, { signal, passive: false });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
  canvas.addEventListener("pointerdown", (event) => {
    canvas.focus();
    if (event.button === 2) rightButton = true;
    if (event.button !== 0) return;
    if (mouseLocked()) {
      triggerHeld = true;
      taps.add("AimProbe");
      return;
    }
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: 0 };
    canvas.setPointerCapture(event.pointerId);
  }, { signal });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointer !== event.pointerId || mouseLocked()) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    look(x, y);
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: drag.moved + Math.hypot(x, y) };
  }, { signal });
  canvas.addEventListener("lostpointercapture", () => { drag = undefined; }, { signal });
  window.addEventListener("pointerup", (event) => {
    if (event.button === 0) triggerHeld = false;
    if (event.button === 2) rightButton = false;
    if (drag?.pointer === event.pointerId) {
      if (drag.moved < 5) taps.add("AimProbe");
      drag = undefined;
    }
  }, { signal });
  document.addEventListener("mousemove", (event) => {
    if (mouseLocked()) look(event.movementX, event.movementY);
  }, { signal });

  function pushInputs(state: GymSimulation) {
    look((Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"))) * 10,
      (Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"))) * 10);
    if (!state.driving && state.health) {
      if (taps.has("Digit1") || taps.has("Digit2")) {
        state.weapon = Number(taps.has("Digit2"));
        state.holstered = false;
        state.reloadTime = 0;
      }
      if (taps.has("KeyX")) state.holstered = !state.holstered;
      if (taps.has("KeyR")) state.reload();
    }
    if (taps.has("KeyH")) state.report();
    if (taps.has("KeyV") && state.driving) {
      hood = !hood;
      cameraReady = false;
    }
    const drivingBefore = state.driving;
    state.step({
      ...idleGymInput,
      move: Number(keys.has("KeyW")) - Number(keys.has("KeyS")),
      strafe: Number(keys.has("KeyD")) - Number(keys.has("KeyA")),
      yaw,
      sprint: keys.has("ShiftLeft") || keys.has("ShiftRight"),
      crouch: keys.has("KeyC"),
      jump: taps.has("Space"),
      cover: taps.has("KeyQ"),
      interact: taps.has("KeyE"),
      brake: keys.has("Space"),
    });
    if (taps.has("AimProbe") || (triggerHeld && state.weapon === 1)) state.testAim(yaw, pitch);
    if (drivingBefore && !state.driving) {
      yaw = state.carPose.yaw;
      pitch = -0.025;
    }
    taps.clear();
  }

  function updateCamera(state: GymSimulation, seconds: number) {
    const driving = state.driving;
    if (wasDriving !== driving) {
        cameraReady = false;
      wasDriving = driving;
    }
    const desiredFov = driving ? settings.fov : rightButton ? settings.fov * 0.78 : settings.fov;
    if (desiredFov !== camera.fov) {
      camera.fov = desiredFov;
      camera.updateProjectionMatrix();
    }
    if (driving) {
      const car = state.carPose;
      const directionX = -Math.sin(car.yaw);
      const directionZ = -Math.cos(car.yaw);
      if (hood) {
        chase.set(car.x + directionX * 1.1, 1.59, car.z + directionZ * 1.1);
        chaseTarget.set(car.x + directionX * 12, 1.42, car.z + directionZ * 12);
      } else {
        chase.set(car.x - directionX * 5.4, 3.65, car.z - directionZ * 5.4);
        chaseTarget.set(car.x + directionX * 2.4, 0.88, car.z + directionZ * 2.4);
      }
      if (cameraReady) camera.position.lerp(chase, 1 - Math.exp(-seconds * 13));
      else camera.position.copy(chase);
      if (!hood) {
        const clear = state.clipChaseCamera({ x: car.x, y: 1.34, z: car.z }, camera.position);
        camera.position.set(clear.x, clear.y, clear.z);
      }
      camera.lookAt(chaseTarget);
    } else {
      const eye = state.eye;
      const aim = state.sight(yaw, pitch).point;
      const shoulder = Math.min(1, zoom) * 0.58;
      chase.set(eye.x + Math.sin(yaw) * Math.cos(pitch) * zoom + Math.cos(yaw) * shoulder,
        eye.y - Math.sin(pitch) * zoom + Math.min(1, zoom) * 0.54,
        eye.z + Math.cos(yaw) * Math.cos(pitch) * zoom - Math.sin(yaw) * shoulder);
      const clear = state.clipChaseCamera(eye, chase);
      camera.position.set(clear.x, clear.y, clear.z);
      firstPerson = camera.position.distanceTo(new Vector3(eye.x, eye.y, eye.z)) < 0.4;
      if (firstPerson) {
        // Lean the eye past the shoulders on steep downward looks so the legs enter the frame.
        const down = Math.max(0, Math.min(1, (-pitch - 0.30) / 0.96));
        const forwardX = -Math.sin(yaw);
        const forwardZ = -Math.cos(yaw);
        // Keep nearby floor and wall hits in front of the camera.
        const aimDistance = (aim.x - eye.x) * forwardX + (aim.z - eye.z) * forwardZ;
        const reach = Math.min(0.14 + 0.29 * down * down * (3 - 2 * down), Math.max(0, aimDistance - 0.04));
        const front = state.clipChaseCamera(eye, {
          x: eye.x + forwardX * reach, y: eye.y, z: eye.z + forwardZ * reach,
        });
        camera.position.copy(front);
      }
      camera.lookAt(aim.x, aim.y, aim.z);
    }
    cameraReady = true;
  }

  async function start() {
    const prepared = await Promise.allSettled([createReviewRenderer(canvas), GymSimulation.create()]);
    const sceneRenderer = prepared[0].status === "fulfilled" ? prepared[0].value : undefined;
    const simulation = prepared[1].status === "fulfilled" ? prepared[1].value : undefined;
    if (signal.aborted) {
      sceneRenderer?.dispose();
      simulation?.destroy();
      return;
    }
    renderer = sceneRenderer;
    sim = simulation;
    if (!sceneRenderer || !simulation) {
      rendererStatus.textContent = !sceneRenderer ? "3D renderer unavailable" : "Physics unavailable";
      overlay.textContent = !sceneRenderer
        ? "The court needs WebGPU or WebGL2. Reload in a desktop browser with hardware acceleration enabled."
        : "The movement and collision system could not start. Reload the court to try again.";
      return;
    }

    sceneRenderer.shadowMap.enabled = true;
    sceneRenderer.toneMapping = ACESFilmicToneMapping;
    sceneRenderer.toneMappingExposure = 1.04;
    overlay.textContent = "Loading street materials and vehicle…";
    stage = makeGymScene();
    await stage.ready;
    if (signal.aborted) return;
    root.dataset.gymVehicle = stage.vehicleLoaded ? "loaded" : "collision-marker";
    root.dataset.gymLight = lightSelect.value;
    const updateSize = () => {
      const { width, height } = screen.getBoundingClientRect();
      if (width < 1 || height < 1) return;
      sceneRenderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      sceneRenderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize = new ResizeObserver(updateSize);
    resize.observe(screen);
    updateSize();
    updateSettings();
    rendererStatus.textContent = rendererLabel(sceneRenderer);
    let last = performance.now();
    let held = 0;
    let hudAt = 0;
    const draw = (now: number) => {
      const seconds = Math.min(0.15, Math.max(0, (now - last) / 1000));
      last = now;
      held = Math.min(gymStepTime * 4, held + seconds);
      while (held >= gymStepTime) {
        pushInputs(simulation);
        held -= gymStepTime;
      }
      updateCamera(simulation, seconds);
      stage!.update(simulation, now / 1000, yaw, pitch, firstPerson);
      sceneRenderer.render(stage!.scene, camera);
      if (now >= hudAt) {
        updateHud(simulation);
        hudAt = now + 85;
      }
      frame = requestAnimationFrame(draw);
    };
    draw(last);
    updateHud(simulation);
    root.dataset.gymReady = "true";
    overlay.hidden = true;
    for (const input of root.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>("input, button, select")) input.disabled = false;
  }

  void start().catch((error: unknown) => {
    if (signal.aborted) return;
    console.error("Could not start the gym", error);
    overlay.textContent = "The court could not draw. Reload the page to try again.";
  });

  return () => {
    scope.abort();
    if (mouseLocked()) document.exitPointerLock();
    cancelAnimationFrame(frame);
    resize?.disconnect();
    stage?.destroy();
    renderer?.dispose();
    sim?.destroy();
    root.remove();
  };
}
