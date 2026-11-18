import { ACESFilmicToneMapping, PerspectiveCamera, Vector3, type WebGPURenderer } from "three/webgpu";
import { vehicleCondition } from "../content/vehicle-damage";
import { createReviewRenderer, rendererLabel } from "./renderer";
import { effectNames, effectsParticleLimit, makeEffectsScene, type EffectPreset } from "./effects-gym/scene";
import "./effects-gym.css";

const descriptions: Record<EffectPreset, string> = {
  grenade: "Follow the throw arc and watch the nearby hatchback register damage.",
  hatchback: "Trigger a vehicle wreck and watch the body settle under lingering smoke.",
  helicopter: "Watch the hovering aircraft lose lift, bank and strike the pad perimeter.",
  cascade: "Run the grenade throw, vehicle wreck and helicopter impact in sequence.",
};

export function mountEffectsGym(container: HTMLElement): () => void {
  container.innerHTML = `
    <section class="effects-gym" data-review-context="Effects / Explosions Lab">
      <header class="effects-heading">
        <h1>Effects / Explosions Lab</h1>
        <a href="#museum/art/effects-court">View visual target</a>
      </header>
      <div class="effects-grid">
        <div>
          <div class="effects-screen">
            <canvas tabindex="0" aria-label="Effects test court. Drag or use arrow keys to orbit. Enter runs the selected test."></canvas>
            <p class="effects-loading" role="status">Opening the test court…</p>
            <div class="effects-monitor" aria-hidden="true"><span data-effects-state>Ready</span><span data-effects-renderer>Checking GPU</span></div>
          </div>
          <p class="effects-controls">Drag or use <kbd>←</kbd> <kbd>→</kbd> to orbit · <kbd>Enter</kbd> runs the test</p>
        </div>
        <aside class="effects-panel">
          <fieldset disabled>
            <legend>Scenario</legend>
            <div class="effects-presets">
              ${Object.entries(effectNames).map(([id, name]) => `<button type="button" data-effects-preset="${id}" aria-pressed="${id === "grenade"}">${name}</button>`).join("")}
            </div>
            <p data-effects-description>${descriptions.grenade}</p>
            <label class="effects-intensity">Visual intensity <output>100%</output><input type="range" min="60" max="150" value="100" step="5"></label>
            <div class="effects-options">
              <label><input type="checkbox" data-effects-guide checked> Throw guide</label>
              <label><input type="checkbox" data-effects-shake> Camera shake</label>
              <label><input type="checkbox" data-effects-slow> Slow motion</label>
            </div>
            <div class="effects-actions">
              <button type="button" data-effects-run>Run test</button>
              <button type="button" data-effects-reset>Reset</button>
            </div>
          </fieldset>
          <div class="effects-readout">
            <dl>
              <div><dt>Hatchback</dt><dd data-effects-car>100% · Intact</dd></div>
              <div><dt>Helicopter</dt><dd data-effects-air>Hovering</dd></div>
              <div><dt>Active particles</dt><dd data-effects-particles>0 / ${effectsParticleLimit}</dd></div>
            </dl>
            <h2>Event log</h2>
            <ol data-effects-log aria-live="polite"><li>Waiting for a test</li></ol>
          </div>
        </aside>
      </div>
    </section>`;
  const root = container.querySelector<HTMLElement>(".effects-gym")!;
  const screen = root.querySelector<HTMLElement>(".effects-screen")!;
  const canvas = root.querySelector("canvas")!;
  const fieldset = root.querySelector("fieldset")!;
  const loading = root.querySelector<HTMLElement>(".effects-loading")!;
  const description = root.querySelector<HTMLElement>("[data-effects-description]")!;
  const readState = root.querySelector<HTMLElement>("[data-effects-state]")!;
  const readRenderer = root.querySelector<HTMLElement>("[data-effects-renderer]")!;
  const readCar = root.querySelector<HTMLElement>("[data-effects-car]")!;
  const readAir = root.querySelector<HTMLElement>("[data-effects-air]")!;
  const readParticles = root.querySelector<HTMLElement>("[data-effects-particles]")!;
  const readLog = root.querySelector<HTMLOListElement>("[data-effects-log]")!;
  const intensity = root.querySelector<HTMLInputElement>('[type="range"]')!;
  const output = root.querySelector("output")!;
  const guide = root.querySelector<HTMLInputElement>("[data-effects-guide]")!;
  const shake = root.querySelector<HTMLInputElement>("[data-effects-shake]")!;
  const slow = root.querySelector<HTMLInputElement>("[data-effects-slow]")!;
  shake.checked = !matchMedia("(prefers-reduced-motion: reduce)").matches;

  const abort = new AbortController();
  const { signal } = abort;
  let renderer: WebGPURenderer | undefined;
  let stage: ReturnType<typeof makeEffectsScene> | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let elapsed = 0;
  let lastTimestamp: number | undefined;
  let preset: EffectPreset = "grenade";
  let yaw = .64;
  let height = 7.6;
  let drag: { id: number; x: number; y: number } | undefined;
  let previousEvents: readonly string[] = [];
  const camera = new PerspectiveCamera(43, 1, .1, 100);
  const aim = new Vector3(0, 1.55, -1.0);
  const write = (node: HTMLElement, value: string) => { if (node.textContent !== value) node.textContent = value; };

  function select(next: EffectPreset) {
    preset = next;
    stage?.reset();
    write(description, descriptions[preset]);
    for (const button of root.querySelectorAll<HTMLButtonElement>("[data-effects-preset]")) {
      button.setAttribute("aria-pressed", String(button.dataset.effectsPreset === preset));
    }
  }

  function runTest() {
    stage?.start(preset, intensity.valueAsNumber / 100);
  }

  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-effects-preset]")) {
    button.addEventListener("click", () => select(button.dataset.effectsPreset as EffectPreset), { signal });
  }
  root.querySelector("[data-effects-run]")!.addEventListener("click", runTest, { signal });
  root.querySelector("[data-effects-reset]")!.addEventListener("click", () => {
    stage?.reset();
    yaw = .64;
    height = 7.6;
  }, { signal });
  intensity.addEventListener("input", () => write(output, `${intensity.value}%`), { signal });
  canvas.addEventListener("keydown", (event) => {
    switch (event.key) {
      case "ArrowLeft": yaw -= .12; break;
      case "ArrowRight": yaw += .12; break;
      case "ArrowUp": height = Math.min(13, height + .6); break;
      case "ArrowDown": height = Math.max(3.5, height - .6); break;
      case "Enter": if (!event.repeat) runTest(); break;
      default: return;
    }
    event.preventDefault();
  }, { signal });
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, { signal });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    yaw -= (event.clientX - drag.x) * .008;
    height = Math.max(3.5, Math.min(13, height + (event.clientY - drag.y) * .055));
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, { signal });
  canvas.addEventListener("lostpointercapture", () => { drag = undefined; }, { signal });

  function resize() {
    if (!renderer) return;
    const { clientWidth, clientHeight } = screen;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / Math.max(1, clientHeight);
    camera.updateProjectionMatrix();
  }

  function render(timestamp: number) {
    if (!renderer || !stage) return;
    const delta = Math.min(.05, (timestamp - (lastTimestamp ?? timestamp)) / 1000);
    lastTimestamp = timestamp;
    elapsed += delta;
    const telemetry = stage.step(delta * (slow.checked ? .35 : 1), preset, guide.checked);
    const kick = shake.checked ? telemetry.shake * .23 : 0;
    const distance = camera.aspect < 1.28 ? 18 * 1.28 / camera.aspect : 17.2;
    camera.position.set(Math.sin(yaw) * distance + Math.sin(elapsed * 111) * kick,
      height + Math.sin(elapsed * 93) * kick, Math.cos(yaw) * distance + Math.sin(elapsed * 75) * kick);
    camera.lookAt(aim);
    renderer.render(stage.scene, camera);
    root.dataset.effectsState = telemetry.state.toLowerCase();
    write(readState, telemetry.state);
    write(readCar, `${100 - telemetry.damage}% · ${telemetry.damage === 100 ? "Wrecked" : vehicleCondition(100 - telemetry.damage)}`);
    write(readAir, telemetry.aircraft);
    write(readParticles, `${telemetry.live} / ${effectsParticleLimit}`);
    if (telemetry.events.length !== previousEvents.length || telemetry.events.some((entry, i) => entry !== previousEvents[i])) {
      previousEvents = [...telemetry.events];
      readLog.replaceChildren(...(previousEvents.length ? previousEvents : ["Waiting for a test"]).map((entry) => {
        const item = document.createElement("li");
        item.textContent = entry;
        return item;
      }));
    }
    frame = requestAnimationFrame(render);
  }

  void createReviewRenderer(canvas).then((instance) => {
    if (signal.aborted) { instance.dispose(); return; }
    renderer = instance;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    stage = makeEffectsScene();
    observer = new ResizeObserver(resize);
    observer.observe(screen);
    resize();
    write(readRenderer, rendererLabel(renderer));
    render(performance.now());
    fieldset.disabled = false;
    loading.hidden = true;
  }).catch((error) => {
    if (signal.aborted) return;
    loading.textContent = "Could not open the test court. Reload to try again.";
    readRenderer.textContent = "Renderer unavailable";
    console.error("Effects lab setup failed", error);
  });

  return () => {
    abort.abort();
    cancelAnimationFrame(frame);
    observer?.disconnect();
    stage?.dispose();
    renderer?.dispose();
  };
}
