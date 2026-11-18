import { ACESFilmicToneMapping, PerspectiveCamera, type WebGPURenderer } from "three/webgpu";
import { cashCuts, CashGymSimulation, cashStepSeconds, type CashCut } from "../sim/cash-gym";
import { createReviewRenderer, rendererLabel } from "./renderer";
import { makeCashScene } from "./cash-gym/scene";
import "./cash-gym.css";

const controls = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "ShiftLeft", "ShiftRight",
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
]);

const money = new Intl.NumberFormat("pt-BR", {
  currency: "BRL",
  style: "currency",
  maximumFractionDigits: 0,
});

const payout = money.format(cashCuts.quiet.cash);
const cutButtons = Object.entries(cashCuts).map(([id, cut]) => `
  <button type="button" data-cash-route="${id}" aria-pressed="${id === "quiet"}" disabled>
    <strong>${cut.name}</strong>
    <span>${cut.heat} stars · ${cut.window} seconds · ${cut.releasesGate ? "Gate opens with the drawer" : "Open the gate yourself"}</span>
  </button>
`).join("");

const markup = `
  <section class="cash-gym" data-review-context="Cash Only">
    <header class="cash-heading">
      <h1>Cash Only</h1>
      <p>Davi's drug money is in the Maré Alta cash room. Take it and get clear.</p>
      <a href="#museum/art/cash-only-target">View visual target</a>
    </header>
    <div class="cash-grid">
      <div>
        <div class="cash-screen">
          <canvas class="cash-view" tabindex="0" aria-label="First-person service court. W A S D to walk. Arrow keys or drag to look. E to interact."></canvas>
          <div class="cash-display" aria-label="Run score">
            <span data-cash-value>R$ 0</span>
            <span data-cash-stars aria-label="Heat 0 of 5">☆☆☆☆☆</span>
            <span data-cash-clock hidden></span>
          </div>
          <div class="cash-crosshair" aria-hidden="true"></div>
          <p class="cash-action" data-cash-action hidden></p>
          <p class="cash-loading" data-cash-loading role="status">Opening the service court…</p>
        </div>
        <div class="cash-toolbar">
          <button type="button" data-cash-command="capture" disabled>Capture mouse</button>
          <button type="button" data-cash-command="interact" disabled>Interact</button>
          <button type="button" data-cash-command="reset" disabled>Restart run</button>
          <span data-cash-renderer>Checking GPU</span>
        </div>
        <p class="cash-controls">Focus court · <b>WASD</b> move · <b>Shift</b> sprint · <b>E</b> interact · <b>Arrows</b> or drag to look · <b>Esc</b> release mouse</p>
        <p class="cash-controls" data-cash-mouse-hint role="status" hidden>Mouse capture is unavailable. Drag on the court or use arrow keys to look.</p>
      </div>
      <aside class="cash-panel">
        <fieldset class="cash-routes">
          <legend>Choose your cut</legend>
          ${cutButtons}
        </fieldset>
        <div class="cash-result" aria-live="polite">
          <h2 data-cash-status>Approach the drawer</h2>
          <p data-cash-detail>Both cuts pay ${payout}. When you take the cash, the clock starts.</p>
        </div>
        <div class="cash-exits">
          <h2>Escape routes</h2>
          <p><strong>Green gate.</strong> Leave on foot to shed a star.</p>
          <p><strong>Hatchback.</strong> Leave from the driver's door and carry an extra star.</p>
        </div>
      </aside>
    </div>
  </section>
`;

export function mountCashGym(container: HTMLElement): () => void {
  container.innerHTML = markup;
  const root = container.querySelector<HTMLElement>(".cash-gym")!;
  const screen = root.querySelector<HTMLElement>(".cash-screen")!;
  const canvas = root.querySelector<HTMLCanvasElement>(".cash-view")!;
  const loading = root.querySelector<HTMLElement>("[data-cash-loading]")!;
  const value = root.querySelector<HTMLElement>("[data-cash-value]")!;
  const clock = root.querySelector<HTMLElement>("[data-cash-clock]")!;
  const stars = root.querySelector<HTMLElement>("[data-cash-stars]")!;
  const status = root.querySelector<HTMLElement>("[data-cash-status]")!;
  const detail = root.querySelector<HTMLElement>("[data-cash-detail]")!;
  const action = root.querySelector<HTMLElement>("[data-cash-action]")!;
  const renderStatus = root.querySelector<HTMLElement>("[data-cash-renderer]")!;
  const mouseHint = root.querySelector<HTMLElement>("[data-cash-mouse-hint]")!;
  const capture = root.querySelector<HTMLButtonElement>('[data-cash-command="capture"]')!;
  const interact = root.querySelector<HTMLButtonElement>('[data-cash-command="interact"]')!;
  const reset = root.querySelector<HTMLButtonElement>('[data-cash-command="reset"]')!;
  const routes = root.querySelectorAll<HTMLButtonElement>("[data-cash-route]");
  const abort = new AbortController();
  const { signal } = abort;
  const pressed = new Set<string>();
  const camera = new PerspectiveCamera(56, 1, .06, 95);
  camera.rotation.order = "YXZ";

  let renderer: WebGPURenderer | undefined;
  let simulation: CashGymSimulation | undefined;
  let stage: ReturnType<typeof makeCashScene> | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let yaw = -0.029;
  let pitch = -.036;
  let actionQueued = false;
  let drag: { id: number; x: number; y: number } | undefined;
  let restartFrame = false;

  function write(node: HTMLElement, next: string) {
    if (node.textContent !== next) node.textContent = next;
  }

  function hasLock() {
    return document.pointerLockElement === canvas;
  }

  function look(x: number, y: number) {
    yaw = Math.atan2(Math.sin(yaw - x * .0033), Math.cos(yaw - x * .0033));
    pitch = Math.min(1.26, Math.max(-1.31, pitch - y * .0028));
  }

  function clear() {
    actionQueued = false;
    pressed.clear();
    drag = undefined;
  }

  function updateHUD(sim: CashGymSimulation) {
    root.dataset.cashState = sim.phase;
    root.dataset.cashHeat = String(sim.heat);
    root.dataset.cashExit = sim.escape ?? "";
    root.dataset.cashCut = sim.cut;
    write(value, money.format(sim.cash));
    write(stars, "★".repeat(sim.heat) + "☆".repeat(5 - sim.heat));
    stars.setAttribute("aria-label", `Heat ${sim.heat} of 5`);
    clock.hidden = sim.phase !== "escape";
    if (!clock.hidden) write(clock, `${sim.remainingWholeSeconds}s to clear`);
    for (const route of routes) {
      route.disabled = sim.phase !== "approach";
      route.setAttribute("aria-pressed", String(route.dataset.cashRoute === sim.cut));
    }
    interact.disabled = !sim.action;
    const label = sim.action ? {
      drawer: "Take Davi's cash",
      gate: "Open the green gate",
      car: "Leave in the hatchback",
    }[sim.action] : "";
    action.hidden = !label;
    if (label) write(action, `E · ${label}`);
    switch (sim.phase) {
      case "approach":
        write(status, "Approach the drawer");
        write(detail, `${cashCuts[sim.cut].name} · Both cuts pay ${payout}. The clock starts when you take it.`);
        break;
      case "escape":
        write(status, "Get out");
        write(detail, sim.gateOpen ? "The gate is open. Take it on foot or leave in the hatchback." : "Open the green gate or leave in the hatchback.");
        break;
      case "cleared":
        write(status, "You got away");
        write(detail, `${money.format(sim.cash)} kept · ${sim.heat} ${sim.heat === 1 ? "star" : "stars"} · ${sim.escape === "street" ? "street exit" : "hatchback exit"}`);
        break;
      case "failed":
        write(status, "You ran out of time");
        write(detail, "The money is gone. Restart to compare another route.");
        break;
    }
  }

  capture.addEventListener("click", async () => {
    canvas.focus();
    if (hasLock()) {
      document.exitPointerLock();
      return;
    }
    try {
      await canvas.requestPointerLock();
    } catch {
      if (!signal.aborted) mouseHint.hidden = false;
    }
  }, { signal });
  interact.addEventListener("click", () => {
    if (!simulation) return;
    simulation.interact();
    updateHUD(simulation);
    canvas.focus();
  }, { signal });
  reset.addEventListener("click", () => {
    if (!simulation) return;
    simulation.reset();
    clear();
    yaw = -.029;
    pitch = -.036;
    restartFrame = true;
    updateHUD(simulation);
    canvas.focus();
  }, { signal });
  for (const button of routes) {
    button.addEventListener("click", () => {
      if (!simulation) return;
      simulation.chooseCut(button.dataset.cashRoute as CashCut);
      updateHUD(simulation);
    }, { signal });
  }

  window.addEventListener("keydown", (event) => {
    if (!simulation || (!hasLock() && document.activeElement !== canvas) || !controls.has(event.code)
      || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    if (event.code === "KeyE" && !event.repeat) actionQueued = true;
    pressed.add(event.code);
  }, { signal });
  window.addEventListener("keyup", (event) => pressed.delete(event.code), { signal });
  window.addEventListener("blur", clear, { signal });
  canvas.addEventListener("blur", clear, { signal });
  document.addEventListener("visibilitychange", clear, { signal });
  document.addEventListener("pointerlockchange", () => {
    capture.textContent = hasLock() ? "Release mouse" : "Capture mouse";
    if (hasLock()) mouseHint.hidden = true;
    else clear();
  }, { signal });
  document.addEventListener("pointerlockerror", () => { mouseHint.hidden = false; }, { signal });
  document.addEventListener("mousemove", (event) => {
    if (hasLock()) look(event.movementX, event.movementY);
  }, { signal });

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || hasLock()) return;
    canvas.focus();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  }, { signal });
  canvas.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    look(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX;
    drag.y = event.clientY;
  }, { signal });
  canvas.addEventListener("lostpointercapture", () => { drag = undefined; }, { signal });

  async function start() {
    const results = await Promise.allSettled([createReviewRenderer(canvas), CashGymSimulation.create()]);
    const view = results[0].status === "fulfilled" ? results[0].value : undefined;
    const sim = results[1].status === "fulfilled" ? results[1].value : undefined;
    if (signal.aborted || !view || !sim) {
      view?.dispose();
      sim?.destroy();
      if (!signal.aborted) write(loading, "Cash Only needs a working 3D renderer and physics context. Reload to retry.");
      return;
    }
    renderer = view;
    simulation = sim;
    view.toneMapping = ACESFilmicToneMapping;
    view.toneMappingExposure = 1.13;
    const currentStage = makeCashScene();
    stage = currentStage;
    await currentStage.ready;
    if (signal.aborted) return;
    const resize = () => {
      const { width, height } = screen.getBoundingClientRect();
      if (width < 1 || height < 1) return;
      view.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    observer = new ResizeObserver(resize);
    observer.observe(screen);
    resize();

    write(renderStatus, rendererLabel(view));
    loading.hidden = true;
    root.dataset.cashReady = "true";
    reset.disabled = false;
    capture.disabled = false;
    updateHUD(sim);

    let previous = performance.now();
    let accumulator = 0;
    let hudAt = 0;
    function draw(now: number) {
      const elapsed = Math.min(.14, Math.max(0, (now - previous) / 1000));
      previous = now;
      if (restartFrame) {
        accumulator = 0;
        restartFrame = false;
      }
      accumulator = Math.min(cashStepSeconds * 4, accumulator + elapsed);
      while (accumulator >= cashStepSeconds) {
        const lookX = Number(pressed.has("ArrowRight")) - Number(pressed.has("ArrowLeft"));
        const lookY = Number(pressed.has("ArrowDown")) - Number(pressed.has("ArrowUp"));
        if (lookX || lookY) look(lookX * 12, lookY * 12);
        sim!.step({
          yaw,
          move: Number(pressed.has("KeyW")) - Number(pressed.has("KeyS")),
          strafe: Number(pressed.has("KeyD")) - Number(pressed.has("KeyA")),
          sprint: pressed.has("ShiftLeft") || pressed.has("ShiftRight"),
          interact: actionQueued,
        });
        actionQueued = false;
        accumulator -= cashStepSeconds;
      }
      const eye = sim!.eye;
      camera.rotation.set(pitch, yaw, 0);
      camera.position.set(eye.x, eye.y, eye.z);
      currentStage.update(sim!, elapsed || 1 / 60);
      view!.render(currentStage.scene, camera);
      if (now >= hudAt) {
        updateHUD(sim!);
        hudAt = now + 72;
      }
      frame = requestAnimationFrame(draw);
    }
    draw(previous);
  }

  void start().catch((error: unknown) => {
    if (signal.aborted) return;
    console.error("Cash Only court initialization failed", error);
    write(loading, "The service court could not start. Reload to retry.");
    loading.hidden = false;
  });

  return () => {
    abort.abort();
    if (hasLock()) document.exitPointerLock();
    cancelAnimationFrame(frame);
    observer?.disconnect();
    stage?.dispose();
    renderer?.dispose();
    simulation?.destroy();
  };
}
