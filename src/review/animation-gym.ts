import {
  AnimationClip, AnimationMixer, Box3, Color, DirectionalLight, GridHelper, Group,
  HemisphereLight, LoopOnce, LoopRepeat, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, SkeletonHelper, SkinnedMesh, Texture, Vector3,
  type AnimationAction, type Object3D, type WebGPURenderer,
} from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { previewActions, rigUrl, type PreviewAction } from "../content/animation-review/clips";
import { createReviewRenderer, rendererLabel } from "./renderer";
import "./animation-gym.css";

type PreviewClip = { clip: AnimationClip; metersPerSecond: number };
type PreviewAsset = { rig: Group; clips: Map<PreviewAction, PreviewClip> };

const actionNames = Object.keys(previewActions) as PreviewAction[];
const controllerKeys = new Set(["w", "a", "s", "d", "arrowup", "arrowleft", "arrowdown", "arrowright", "shift", "c", "e"]);
const travelKeys = ["w", "a", "s", "d", "arrowup", "arrowleft", "arrowdown", "arrowright"];
const cameraViews = {
  threeQuarter: new Vector3(2.55, 1.85, 4.0),
  front: new Vector3(0, 1.35, 4.65),
  side: new Vector3(4.65, 1.35, 0),
};

function stageClip(source: AnimationClip): PreviewClip {
  const clip = source.clone();
  const pelvis = clip.tracks.find(track => track.name === "pelvis.position");
  if (!pelvis || pelvis.getValueSize() !== 3 || pelvis.times.length < 2) {
    return { clip, metersPerSecond: 0 };
  }

  // The vendor armature's root rotates local Z to vertical.
  const lastSample = pelvis.times.length - 1;
  const firstTime = pelvis.times[0];
  const elapsed = pelvis.times[lastSample] - firstTime;
  const deltaX = pelvis.values[lastSample * 3] - pelvis.values[0];
  const deltaY = pelvis.values[lastSample * 3 + 1] - pelvis.values[1];
  if (elapsed <= 0) return { clip, metersPerSecond: 0 };

  for (let sample = 1; sample <= lastSample; sample += 1) {
    const progress = (pelvis.times[sample] - firstTime) / elapsed;
    pelvis.values[sample * 3] -= deltaX * progress;
    pelvis.values[sample * 3 + 1] -= deltaY * progress;
  }
  return { clip, metersPerSecond: Math.hypot(deltaX, deltaY) / elapsed };
}

function disposeMeshes(root: Object3D): void {
  root.traverse(object => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    if (object instanceof SkinnedMesh) object.skeleton.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) value.dispose();
      }
      material.dispose();
    }
  });
}

async function loadAnimationAssets(): Promise<PreviewAsset> {
  const loader = new GLTFLoader();
  const { scene: rig } = await loader.loadAsync(rigUrl);
  try {
    const clips = await Promise.all(actionNames.map(async name => {
      const { animations } = await loader.loadAsync(previewActions[name].url);
      if (animations.length !== 1) throw new Error(`Invalid ${previewActions[name].label} clip`);
      return [name, stageClip(animations[0])] as const;
    }));
    return { rig, clips: new Map(clips) };
  } catch (error) {
    disposeMeshes(rig);
    throw error;
  }
}

export function mountAnimationGym(container: HTMLElement): () => void {
  container.innerHTML = `
    <section class="animation-gym" aria-label="Humanoid animation gym" data-animation-ready="false">
      <div class="animation-gym-heading">
        <div>
          <h2>Animation gym</h2>
          <p>Inspect skeletal poses and crossfades on the CC0 test mannequin.</p>
        </div>
        <a href="https://huggingface.co/datasets/Kinemiq/free-game-animations" target="_blank" rel="noreferrer">Rig and clip source <span aria-hidden="true">↗</span></a>
      </div>
      <div class="animation-gym-workspace">
        <div class="animation-gym-stage">
          <canvas tabindex="0" aria-label="Animated humanoid. Drag to orbit. Keyboard gait mode uses WASD, Shift, C, and E." data-animation-viewport></canvas>
          <p class="animation-gym-status" role="status" data-animation-status>Loading the rig and animation clips…</p>
          <div class="animation-gym-views" aria-label="Camera views">
            <button type="button" data-animation-view="threeQuarter" aria-pressed="true">¾</button>
            <button type="button" data-animation-view="front" aria-pressed="false">Front</button>
            <button type="button" data-animation-view="side" aria-pressed="false">Side</button>
          </div>
        </div>
        <fieldset class="animation-gym-panel" disabled>
          <legend class="animation-gym-visually-hidden">Animation controls</legend>
          <label>Preview mode
            <select data-animation-mode>
              <option value="clips">Clip inspector</option>
              <option value="controller">Keyboard gait</option>
            </select>
          </label>
          <label>Animation
            <select data-animation-clip>
              ${actionNames.map(name => `<option value="${name}">${previewActions[name].label}</option>`).join("")}
            </select>
          </label>
          <p class="animation-gym-keys" data-animation-keys hidden>Focus the viewport. WASD or arrows preview travel in place, Shift sprints, C crouches, and E interacts.</p>
          <div class="animation-gym-transport">
            <button type="button" data-animation-toggle>Pause</button>
            <button type="button" data-animation-restart>Restart clip</button>
          </div>
          <label><span>Timeline <output data-animation-time>0.00 / 0.00 s</output></span>
            <input type="range" min="0" max="1000" value="0" aria-label="Animation timeline" data-animation-seek>
          </label>
          <label><span>Playback speed <output data-animation-rate-label>1.00×</output></span>
            <input type="range" min="0.25" max="2" step="0.05" value="1" data-animation-rate>
          </label>
          <label><span>Crossfade <output data-animation-fade-label>0.22 s</output></span>
            <input type="range" min="0" max="0.65" step="0.01" value="0.22" data-animation-fade>
          </label>
          <div class="animation-gym-flags">
            <label><input type="checkbox" checked data-animation-loop> Loop clip</label>
            <label><input type="checkbox" data-animation-skeleton> Show bones</label>
          </div>
          <dl class="animation-gym-stats">
            <div><dt>Active</dt><dd data-animation-state>—</dd></div>
            <div><dt>Joints</dt><dd data-animation-joints>—</dd></div>
            <div><dt>Source travel</dt><dd data-animation-travel>—</dd></div>
            <div><dt>Renderer</dt><dd data-animation-renderer>—</dd></div>
          </dl>
        </fieldset>
      </div>
    </section>`;

  const section = container.querySelector<HTMLElement>(".animation-gym")!;
  const canvas = section.querySelector<HTMLCanvasElement>("canvas")!;
  const status = section.querySelector<HTMLElement>("[data-animation-status]")!;
  const panel = section.querySelector<HTMLFieldSetElement>("fieldset")!;
  const mode = section.querySelector<HTMLSelectElement>("[data-animation-mode]")!;
  const select = section.querySelector<HTMLSelectElement>("[data-animation-clip]")!;
  const transport = section.querySelector<HTMLButtonElement>("[data-animation-toggle]")!;
  const timeline = section.querySelector<HTMLInputElement>("[data-animation-seek]")!;
  const rate = section.querySelector<HTMLInputElement>("[data-animation-rate]")!;
  const fade = section.querySelector<HTMLInputElement>("[data-animation-fade]")!;
  const loop = section.querySelector<HTMLInputElement>("[data-animation-loop]")!;
  const showBones = section.querySelector<HTMLInputElement>("[data-animation-skeleton]")!;
  const time = section.querySelector<HTMLOutputElement>("[data-animation-time]")!;
  const state = section.querySelector<HTMLElement>("[data-animation-state]")!;
  const viewButtons = section.querySelectorAll<HTMLButtonElement>("[data-animation-view]");
  const abort = new AbortController();
  const listenerOptions = { signal: abort.signal };
  let cleanup = () => {};

  async function start(): Promise<void> {
    const [rendererResult, assetResult] = await Promise.allSettled([createReviewRenderer(canvas), loadAnimationAssets()]);
    if (abort.signal.aborted || rendererResult.status === "rejected" || assetResult.status === "rejected") {
      if (rendererResult.status === "fulfilled") rendererResult.value.dispose();
      if (assetResult.status === "fulfilled") disposeMeshes(assetResult.value.rig);
      if (!abort.signal.aborted) {
        const error = rendererResult.status === "rejected" ? rendererResult.reason
          : assetResult.status === "rejected" ? assetResult.reason : "Unknown error";
        status.textContent = `Animation gym could not start. ${error instanceof Error ? error.message : String(error)}`;
        status.dataset.error = "true";
      }
      return;
    }
    connect(rendererResult.value, assetResult.value);
  }

  function connect(renderer: WebGPURenderer, { rig, clips }: PreviewAsset): void {
    const scene = new Scene();
    scene.background = new Color("#152129");
    const camera = new PerspectiveCamera(35, 1, 0.05, 80);
    camera.position.copy(cameraViews.threeQuarter);
    const orbit = new OrbitControls(camera, canvas);
    orbit.target.set(0, 0.95, 0);
    orbit.enableDamping = true;
    orbit.minDistance = 1.3;
    orbit.maxDistance = 13;
    orbit.maxPolarAngle = Math.PI * 0.55;
    orbit.update();

    const stage = new Group();
    scene.add(stage);
    stage.add(rig);
    rig.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(rig);
    if (!bounds.isEmpty()) rig.position.y -= bounds.min.y;

    scene.add(new HemisphereLight("#def0ff", "#374b47", 2.15));
    const key = new DirectionalLight("#fff0d5", 2.6);
    key.position.set(-3, 4, 5);
    scene.add(key);
    const rim = new DirectionalLight("#66a1d7", 2.1);
    rim.position.set(1, 3, -4);
    scene.add(rim);

    const floor = new Mesh(new PlaneGeometry(24, 24), new MeshBasicMaterial({ color: "#1e3037" }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.012;
    const grid = new GridHelper(22, 44, "#68888a", "#36565b");
    grid.position.y = -0.006;
    scene.add(floor, grid);

    const skeleton = new SkeletonHelper(rig).setColors(new Color("#8ce6d4"), new Color("#f2cc82"));
    skeleton.visible = false;
    scene.add(skeleton);
    const bones = new Set<string>();
    rig.traverse(object => {
      if (object instanceof SkinnedMesh) {
        for (const bone of object.skeleton.bones) bones.add(bone.name);
      }
    });

    const mixer = new AnimationMixer(rig);
    const pressed = new Set<string>();
    let active: AnimationAction | undefined;
    let activeName: PreviewAction = "idle";
    let outgoing: AnimationAction | undefined;
    let fadeRemaining = 0;
    let playing = true;
    let controllerMode = false;
    let finished = false;
    let animationFrame = 0;
    let lastFrame = performance.now();
    let previousTime = "";
    let stride: "walk" | "jog" = "jog";

    function applyLoop(): void {
      if (!active) return;
      const repeat = !previewActions[activeName].once && (controllerMode || loop.checked);
      active.setLoop(repeat ? LoopRepeat : LoopOnce, repeat ? Infinity : 1);
      active.clampWhenFinished = !repeat;
    }

    function stopFade(): void {
      outgoing?.stop();
      outgoing = undefined;
      fadeRemaining = 0;
      active?.stopFading().setEffectiveWeight(1);
    }

    function activate(name: PreviewAction, immediate = false): void {
      if (!immediate && name === activeName && active) return;
      const data = clips.get(name);
      if (!data) return;
      stopFade();
      const previous = active;
      activeName = name;
      active = mixer.clipAction(data.clip);
      active.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
      applyLoop();
      const blend = fade.valueAsNumber;
      if (previous && previous !== active) {
        if (playing && !immediate && blend > 0) {
          previous.fadeOut(blend);
          active.fadeIn(blend);
          outgoing = previous;
          fadeRemaining = blend;
        } else {
          previous.stop();
        }
      }
      mixer.update(0);
      section.dataset.animationActive = name;
      state.textContent = previewActions[name].label;
      select.value = name;
      section.querySelector<HTMLElement>("[data-animation-travel]")!.textContent = `${data.metersPerSecond.toFixed(2)} m/s`;
      refreshTime();
    }

    function refreshTime(): void {
      if (!active) return;
      const duration = active.getClip().duration;
      const label = `${active.time.toFixed(2)} / ${duration.toFixed(2)} s`;
      if (label === previousTime) return;
      previousTime = label;
      time.value = label;
      timeline.value = String(Math.round(active.time / duration * 1000));
    }

    function setPlaying(next: boolean): void {
      playing = next;
      transport.textContent = next ? "Pause" : "Play";
      section.dataset.animationPlaying = String(next);
    }

    function seek(value: number): void {
      if (!active) return;
      stopFade();
      active.stopWarping();
      active.paused = false;
      active.enabled = true;
      active.time = active.getClip().duration * value;
      mixer.update(0);
      refreshTime();
    }

    function gait(): PreviewAction {
      const moving = travelKeys.some(keyName => pressed.has(keyName));
      if (pressed.has("c")) return moving ? "crouch-walk" : "crouch";
      if (!moving) return "idle";
      return pressed.has("shift") ? "sprint" : stride;
    }

    function keyboardState(): void {
      if (controllerMode && activeName !== "interact") activate(gait());
    }

    function reset(): void {
      activate(activeName, true);
      setPlaying(true);
    }

    mixer.addEventListener("finished", ({ action }) => {
      if (action === active) finished = true;
    });

    canvas.addEventListener("keydown", event => {
      const name = event.key.toLowerCase();
      if (!controllerMode || !controllerKeys.has(name)) return;
      event.preventDefault();
      if (name === "e" && !event.repeat) {
        activate("interact");
        setPlaying(true);
      } else if (name !== "e") {
        pressed.add(name);
        keyboardState();
      }
    }, listenerOptions);
    canvas.addEventListener("keyup", event => {
      const name = event.key.toLowerCase();
      if (!pressed.delete(name)) return;
      event.preventDefault();
      keyboardState();
    }, listenerOptions);
    canvas.addEventListener("blur", () => {
      pressed.clear();
      keyboardState();
    }, listenerOptions);

    mode.addEventListener("change", () => {
      controllerMode = mode.value === "controller";
      select.disabled = controllerMode;
      loop.disabled = controllerMode;
      section.querySelector<HTMLElement>("[data-animation-keys]")!.hidden = !controllerMode;
      pressed.clear();
      if (controllerMode) {
        activate("idle", true);
        setPlaying(true);
        canvas.focus();
      }
      applyLoop();
    }, listenerOptions);

    select.addEventListener("change", () => {
      const name = select.value as PreviewAction;
      if (name === "walk" || name === "jog") stride = name;
      activate(name);
    }, listenerOptions);
    transport.addEventListener("click", () => {
      if (!playing && active && active.time >= active.getClip().duration) seek(0);
      setPlaying(!playing);
    }, listenerOptions);
    section.querySelector<HTMLButtonElement>("[data-animation-restart]")!.addEventListener("click", reset, listenerOptions);
    timeline.addEventListener("input", () => {
      setPlaying(false);
      seek(timeline.valueAsNumber / 1000);
    }, listenerOptions);
    rate.addEventListener("input", () => {
      section.querySelector<HTMLOutputElement>("[data-animation-rate-label]")!.value = `${rate.valueAsNumber.toFixed(2)}×`;
    }, listenerOptions);
    fade.addEventListener("input", () => {
      section.querySelector<HTMLOutputElement>("[data-animation-fade-label]")!.value = `${fade.valueAsNumber.toFixed(2)} s`;
    }, listenerOptions);
    loop.addEventListener("change", applyLoop, listenerOptions);
    showBones.addEventListener("change", () => {
      skeleton.visible = showBones.checked;
    }, listenerOptions);

    for (const button of viewButtons) {
      button.addEventListener("click", () => {
        const view = button.dataset.animationView as keyof typeof cameraViews;
        camera.position.copy(cameraViews[view]);
        orbit.target.set(0, 0.95, 0);
        orbit.update();
        for (const option of viewButtons) option.setAttribute("aria-pressed", String(option === button));
      }, listenerOptions);
    }

    function resize(): void {
      const width = Math.max(canvas.clientWidth, 1);
      const height = Math.max(canvas.clientHeight, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }

    function render(timestamp: number): void {
      const delta = Math.min(Math.max((timestamp - lastFrame) / 1000, 0), 0.05);
      lastFrame = timestamp;
      if (playing) {
        const step = delta * rate.valueAsNumber;
        mixer.update(step);
        if (outgoing) {
          fadeRemaining -= step;
          if (fadeRemaining <= 0) stopFade();
        }
        if (finished) {
          finished = false;
          if (controllerMode) activate(gait());
          else setPlaying(false);
        }
        refreshTime();
      }
      orbit.update();
      renderer.render(scene, camera);
      animationFrame = requestAnimationFrame(render);
    }

    const observer = new ResizeObserver(resize);
    cleanup = () => {
      cleanup = () => {};
      cancelAnimationFrame(animationFrame);
      observer.disconnect();
      orbit.dispose();
      mixer.stopAllAction();
      mixer.uncacheRoot(rig);
      skeleton.dispose();
      grid.dispose();
      disposeMeshes(stage);
      disposeMeshes(floor);
      renderer.dispose();
    };
    observer.observe(canvas);
    resize();
    activate("idle", true);
    setPlaying(true);
    section.querySelector<HTMLElement>("[data-animation-joints]")!.textContent = String(bones.size);
    section.querySelector<HTMLElement>("[data-animation-renderer]")!.textContent = rendererLabel(renderer);
    renderer.render(scene, camera);
    panel.disabled = false;
    status.hidden = true;
    section.dataset.animationReady = "true";
    animationFrame = requestAnimationFrame(render);
  }

  void start().catch(error => {
    cleanup();
    if (abort.signal.aborted) return;
    status.textContent = `Animation gym could not start. ${error instanceof Error ? error.message : String(error)}`;
    status.dataset.error = "true";
  });
  return () => {
    abort.abort();
    cleanup();
  };
}
