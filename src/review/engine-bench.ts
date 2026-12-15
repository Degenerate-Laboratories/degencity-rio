// Engine audition bench for the Zoo review page: play a synthesized engine voice, sweep rpm/throttle,
// and tweak the key tone parameters live to dial in a sound. It drives the game's real GymAudio with a
// mock Car, so what you hear is exactly what the car would sound like. Nothing here ships in the game.
import type { EngineVoice, GymAudio } from "../gyms/driving/audio";
import type { Car } from "../drive/car";

type AudioModule = typeof import("../gyms/driving/audio");

// Mirrors the keys of VOICES in audio.ts. Kept as a literal so the audio module — which pulls in world
// code — stays lazily imported until the user presses Play. If a voice is added there, add it here.
const VOICE_KEYS = ["hyper", "exotic", "muscle", "oncaturbo", "sport", "street", "diesel", "bike", "econo", "utility", "cruiser", "motosingle", "boxer"] as const;

// The default engine voice each roster car plays in game. Mirrors VEHICLE_VOICE in audio.ts (kept as a
// literal here so selecting a car can seed its voice without eagerly importing the audio module, which
// pulls in world code). If a car's mapping changes there, change it here too. Unlisted → "street".
const CAR_VOICE: Record<string, (typeof VOICE_KEYS)[number]> = {
  trovao: "hyper", formula: "hyper", relampago: "hyper",
  vibora: "exotic", rubi: "exotic", jaguar: "exotic", imperial: "exotic",
  brasa: "muscle", onca: "oncaturbo", cunha: "muscle",
  mare: "sport", viatura: "sport", copa: "sport",
  hatch: "econo", rua: "econo", ninho: "boxer",
  sedan: "street", barca: "street",
  van: "utility", blindado: "utility", perua: "utility",
  bus: "diesel", cavalo: "diesel", carreta: "diesel", bau: "diesel", bombeiro: "diesel", tanque: "diesel",
  garra: "muscle", cavalaque: "bike", sombra: "cruiser", bike: "motosingle",
};

// Audition redline for the mock car. revs = rpm / redline drives the cut, rasp and turbo behaviour.
const REDLINE = 8000;

/** A live-tweakable voice parameter. `live` params are re-read by update() every frame (just mutate the
 *  working voice); the others are baked when the oscillator graph is built, so they need a setCar rebuild. */
interface Tunable {
  key: string; label: string; min: number; max: number; step: number; live: boolean; digits: number;
  get(v: EngineVoice): number; set(v: EngineVoice, x: number): void;
}
const TUNABLES: Tunable[] = [
  { key: "cyl", label: "Cylinder pitch (lower = deeper)", min: 1, max: 6, step: 0.05, live: true, digits: 2,
    get: v => v.cyl, set: (v, x) => { (v as { cyl: number }).cyl = x; } },
  { key: "bass", label: "Bass harmonic weight", min: 0, max: 1.5, step: 0.01, live: false, digits: 2,
    get: v => v.harmonics[0][1], set: (v, x) => { (v.harmonics as unknown as number[][])[0][1] = x; } },
  { key: "formantHz", label: "Formant Hz (150–400 boom · 1.2–2k bite)", min: 80, max: 2000, step: 10, live: false, digits: 0,
    get: v => v.formant[0], set: (v, x) => { (v.formant as unknown as number[])[0] = x; } },
  { key: "formantDb", label: "Formant dB", min: 0, max: 14, step: 0.5, live: false, digits: 1,
    get: v => v.formant[2], set: (v, x) => { (v.formant as unknown as number[])[2] = x; } },
  { key: "cutMax", label: "Cut ceiling Hz (lower = darker)", min: 600, max: 4000, step: 50, live: true, digits: 0,
    get: v => v.cut[1], set: (v, x) => { (v.cut as unknown as number[])[1] = x; } },
  { key: "turbo", label: "Turbo whine", min: 0, max: 0.12, step: 0.005, live: true, digits: 3,
    get: v => v.turbo, set: (v, x) => { (v as { turbo: number }).turbo = x; } },
];

export function createEngineBench(host: HTMLElement, signal: AbortSignal): { dispose(): void; selectVoiceForCar(id: string): void } {
  host.innerHTML = `
    <div class="copa-zoo-engine-head">
      <label>Engine <select data-engine-voice>${VOICE_KEYS.map(k => `<option value="${k}">${k}</option>`).join("")}</select></label>
      <button type="button" data-engine-play>Play</button>
    </div>
    <div class="copa-zoo-engine-row">
      <label>RPM <output data-engine-out="rpm">—</output></label>
      <input type="range" data-engine-rpm min="900" max="${REDLINE}" value="900" step="20">
    </div>
    <div class="copa-zoo-engine-row">
      <label>Throttle <output data-engine-out="throttle">—</output></label>
      <input type="range" data-engine-throttle min="0" max="1" value="0.75" step="0.01">
    </div>
    ${TUNABLES.map(t => `
    <div class="copa-zoo-engine-row">
      <label>${t.label} <output data-engine-out="${t.key}">—</output></label>
      <input type="range" data-engine-tune="${t.key}" min="${t.min}" max="${t.max}" value="${t.min}" step="${t.step}">
    </div>`).join("")}
    <div class="copa-zoo-engine-actions">
      <button type="button" data-engine-reset>Reset to preset</button>
      <button type="button" data-engine-copy>Copy voice JSON</button>
    </div>`;

  const q = <T extends HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
  const voiceSel = q<HTMLSelectElement>("[data-engine-voice]");
  const playBtn = q<HTMLButtonElement>("[data-engine-play]");
  const rpmInput = q<HTMLInputElement>("[data-engine-rpm]");
  const throttleInput = q<HTMLInputElement>("[data-engine-throttle]");
  const outputs = new Map(Array.from(host.querySelectorAll<HTMLOutputElement>("[data-engine-out]")).map(o => [o.dataset.engineOut!, o]));
  const tuneInputs = new Map(TUNABLES.map(t => [t.key, q<HTMLInputElement>(`[data-engine-tune="${t.key}"]`)]));

  // GymAudio reads these fields off the car (see audio.ts update()). input.brake is omitted on purpose so
  // the one-shots (shift / backfire / blow-off / crank) stay silent in the bench. Reused across frames so
  // update() never rebuilds the graph on its own (it only rebuilds when the Car identity changes).
  const mock = {
    spec: { id: "bench", redline: REDLINE }, rpm: 900, input: { throttle: 0 },
    nosActive: false, speed: 0, wheels: [{ contact: false, skid: 0 }], flats: 0, gear: 1, backfire: 0,
  } as unknown as Car;

  let mod: AudioModule | undefined;
  let audio: GymAudio | undefined;
  let ctx: AudioContext | undefined;
  let working: EngineVoice | undefined;
  let raf = 0;
  let rebuildAt = 0;
  let rebuildTimer = 0;
  let startToken = 0;   // bumped by stop()/abort so a play() still awaiting its import can bail out

  function show(key: string, value: number, digits: number) {
    const out = outputs.get(key);
    if (out) out.value = value.toFixed(digits);
  }

  function syncSliders() {
    if (!working) return;
    for (const t of TUNABLES) {
      const input = tuneInputs.get(t.key)!;
      const value = t.get(working);
      input.valueAsNumber = value;
      show(t.key, value, t.digits);
    }
  }

  // Build-time params (harmonics/formant) need the oscillator graph rebuilt; throttle it so dragging a
  // slider doesn't click or churn nodes.
  function scheduleRebuild() {
    if (!audio) return;
    const now = performance.now();
    window.clearTimeout(rebuildTimer);
    if (now - rebuildAt > 60) { rebuildAt = now; audio.setCar(mock); }
    else rebuildTimer = window.setTimeout(() => { rebuildAt = performance.now(); audio?.setCar(mock); }, 60);
  }

  function seedVoice() {
    if (!mod || !audio) return;
    working = structuredClone(mod.VOICES[voiceSel.value]);
    audio.voiceOverride = working;
    audio.setCar(mock);
    syncSliders();
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    mock.rpm = rpmInput.valueAsNumber;
    (mock.input as { throttle: number }).throttle = throttleInput.valueAsNumber;
    show("rpm", mock.rpm, 0);
    show("throttle", throttleInput.valueAsNumber, 2);
    audio?.update(mock);
  }

  async function play() {
    if (audio) return;
    const token = ++startToken;
    playBtn.disabled = true;
    try {
      const audioMod = (mod ??= await import("../gyms/driving/audio"));
      if (token !== startToken) return;                     // stopped/aborted while the import was pending
      const context = new AudioContext();                   // must be created inside the click (autoplay policy)
      const engine = new audioMod.GymAudio();
      working = structuredClone(audioMod.VOICES[voiceSel.value]);
      engine.voiceOverride = working;                        // set before start → the first build uses our clone, no jitter
      syncSliders();
      await engine.start(mock, context);
      if (token !== startToken) {                            // stopped/aborted while start was pending
        engine.park();
        void context.close();
        return;
      }
      ctx = context;
      audio = engine;
      frame();
      playBtn.textContent = "Stop";
    } finally {
      playBtn.disabled = false;
    }
  }

  function stop() {
    startToken++;                                            // invalidate any play() still awaiting its import/start
    cancelAnimationFrame(raf); raf = 0;
    window.clearTimeout(rebuildTimer);
    audio?.park();
    void ctx?.close();
    audio = undefined; ctx = undefined; working = undefined;
    playBtn.textContent = "Play";
  }

  playBtn.addEventListener("click", () => { if (audio) stop(); else void play(); }, { signal });
  voiceSel.addEventListener("change", () => { if (audio) seedVoice(); }, { signal });
  for (const t of TUNABLES) {
    tuneInputs.get(t.key)!.addEventListener("input", event => {
      const value = (event.target as HTMLInputElement).valueAsNumber;
      show(t.key, value, t.digits);
      if (working) { t.set(working, value); if (!t.live) scheduleRebuild(); }
    }, { signal });
  }
  q<HTMLButtonElement>("[data-engine-reset]").addEventListener("click", () => { if (audio) seedVoice(); }, { signal });
  q<HTMLButtonElement>("[data-engine-copy]").addEventListener("click", () => {
    if (working) void navigator.clipboard?.writeText(JSON.stringify(working));
  }, { signal });
  signal.addEventListener("abort", stop);

  /** Point the bench at a car's default in-game engine voice (called when a vehicle is selected in the
   *  zoo). Updates the dropdown and, if already playing, reseeds the running engine to that voice. */
  function selectVoiceForCar(id: string) {
    voiceSel.value = CAR_VOICE[id] ?? "street";
    if (audio) seedVoice();
  }

  return { dispose: stop, selectVoiceForCar };
}
