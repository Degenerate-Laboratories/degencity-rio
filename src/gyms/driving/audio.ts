// Sound for the gym and city vehicles, all synthesised in the page: per-vehicle engine voices, wind, tyre scrub,
// impacts, shots, pops and beeps.
import type { Car } from "../../drive/car";
import { isBeach } from "../../world/beach-ground";

export interface EngineVoice {
  /** Fundamental frequency multiplier per revolution (`rpm / 60 * cyl`). */
  cyl: number;
  /** Harmonic ratios, mix weights, and waveforms. */
  harmonics: readonly [ratio: number, weight: number, type: OscillatorType][];
  /** Waveshaper drive for exhaust warmth/grit. */
  drive: number;
  /** Exhaust formant resonance [freq Hz, Q, gain dB] that gives each engine its distinct tone body. */
  formant: readonly [freq: number, q: number, db: number];
  /** Dynamic low-pass cutoff range [idle Hz, full-load redline Hz] and resonance Q. */
  cut: readonly [min: number, max: number, q: number];
  /** Exhaust noise rasp centre frequency [idle, peak] and mix level. */
  rasp: readonly [min: number, max: number, level: number];
  /** Firing-rate chop depth (0–0.65) for mechanical chug / diesel clatter / V8 lope. */
  chug: number;
  /** Turbo whine level (0 disables turbo whine). */
  turbo: number;
  /** Optional uneven firing impulse phases (0..1) across one 4-stroke cycle; gives a cross-plane V8 its lope/burble. */
  fireOrder?: readonly number[];
  /** Horn tones: two frequencies (Hz), waveform and level. Omitted = the default city honk. */
  horn?: { a: number; b: number; type: OscillatorType; level: number };
}

// Firing-pattern synthesis: each voice's fireOrder drives the firing pulse as an impulse train at the engine's
// cycle rate, so its spacing (even = smooth/scream, uneven = lope) shapes the exhaust beat. false = old steady pulse.
const UNEVEN_FIRING = true;

export const VOICES: Record<string, EngineVoice> = {
  // High-revving V10: pitched above the muscle V8, with sub-heavy harmonic body, damped pipe warmth and a non-resonant top end.
  hyper: { cyl: 2.75, harmonics: [[0.5, 0.65, "sawtooth"], [1, 0.58, "sawtooth"], [1.5, 0.26, "triangle"], [2, 0.14, "triangle"]],
    drive: 2.3, formant: [580, 1.2, 4], cut: [280, 1650, 0.8], rasp: [380, 1300, 0.14], chug: 0.12, turbo: 0.02,
    fireOrder: [0, 0.2, 0.4, 0.6, 0.8], horn: { a: 500, b: 680, type: "sawtooth", level: 0.15 } },   // V10: five even firings per bank-cycle — a smooth wail
  // Exotic flat-plane V8: tight midrange bite and mild turbo whoosh.
  exotic: { cyl: 2.55, harmonics: [[0.5, 0.55, "sawtooth"], [1, 0.54, "sawtooth"], [1.5, 0.26, "triangle"], [2, 0.14, "triangle"]],
    drive: 2.6, formant: [480, 1.3, 4.5], cut: [250, 1450, 0.85], rasp: [340, 1150, 0.16], chug: 0.16, turbo: 0.025,
    fireOrder: [0, 0.25, 0.5, 0.75], horn: { a: 470, b: 630, type: "sawtooth", level: 0.16 } },   // flat-plane V8: four even firings per bank
  // Classic cross-plane V8 muscle: heavy 0.5x sub + uneven 0.75x lope, chesty 165 Hz exhaust boom, zero turbo.
  muscle: { cyl: 1.95, harmonics: [[0.5, 0.88, "sawtooth"], [0.75, 0.38, "triangle"], [1, 0.5, "sawtooth"], [1.5, 0.22, "square"]],
    drive: 3.6, formant: [165, 2.0, 8], cut: [140, 980, 0.9], rasp: [180, 620, 0.26], chug: 0.38, turbo: 0,
    fireOrder: [0, 0.125, 0.375, 0.625], horn: { a: 330, b: 440, type: "square", level: 0.2 } },
  // Onça: the muscle V8, but blown — prominent turbo air rush spooling early over the cross-plane lope.
  oncaturbo: { cyl: 1.95, harmonics: [[0.5, 0.88, "sawtooth"], [0.75, 0.38, "triangle"], [1, 0.5, "sawtooth"], [1.5, 0.22, "square"]],
    drive: 3.6, formant: [165, 2.0, 8], cut: [140, 980, 0.9], rasp: [180, 620, 0.26], chug: 0.38, turbo: 0.055,
    fireOrder: [0, 0.125, 0.375, 0.625], horn: { a: 330, b: 440, type: "square", level: 0.2 } },
  // Sport 6-cylinder: smooth, balanced midrange growl.
  sport: { cyl: 2.35, harmonics: [[0.5, 0.52, "triangle"], [1, 0.55, "sawtooth"], [1.5, 0.26, "triangle"], [2, 0.15, "triangle"]],
    drive: 2.1, formant: [360, 1.2, 4.5], cut: [210, 1350, 0.8], rasp: [280, 1000, 0.16], chug: 0.15, turbo: 0.015,
    fireOrder: [0, 0.1667, 0.3333, 0.5, 0.6667, 0.8333], horn: { a: 450, b: 600, type: "square", level: 0.15 } },   // inline-6: six even firings — balanced growl
  // Ordinary 4-cylinder street car: soft, quiet, muffled commuter tone.
  street: { cyl: 1.95, harmonics: [[0.5, 0.35, "triangle"], [1, 0.52, "triangle"], [1.5, 0.2, "sawtooth"], [2, 0.22, "sawtooth"], [3, 0.08, "triangle"]],
    drive: 1.9, formant: [280, 1.2, 4], cut: [180, 1150, 0.75], rasp: [260, 900, 0.14], chug: 0.14, turbo: 0,
    fireOrder: [0, 0.25, 0.5, 0.75], horn: { a: 392, b: 494, type: "square", level: 0.15 } },   // inline-4: four even firings — soft commuter
  // Heavy diesel truck/bus: low rumbling sub + strong mechanical clatter + turbo air rush.
  diesel: { cyl: 1.4, harmonics: [[0.5, 0.82, "sawtooth"], [1, 0.45, "square"], [1.5, 0.24, "sawtooth"]],
    drive: 4.0, formant: [115, 1.8, 7], cut: [120, 780, 0.85], rasp: [750, 1250, 0.34], chug: 0.48, turbo: 0.05,
    fireOrder: [0, 0.1667, 0.3333, 0.5, 0.6667, 0.8333], horn: { a: 150, b: 196, type: "sawtooth", level: 0.24 } },   // inline-6 diesel: even, sharp impulses + high chug = clatter; deep air-horn
  // Motorcycle: light sub-body, crisp buzz with 620 Hz exhaust resonance instead of nasal shriek.
  bike: { cyl: 1.95, harmonics: [[0.5, 0.25, "triangle"], [1, 0.55, "square"], [1.5, 0.3, "sawtooth"], [2, 0.22, "triangle"]],
    drive: 2.6, formant: [620, 1.5, 5], cut: [300, 1650, 0.9], rasp: [480, 1500, 0.18], chug: 0.24, turbo: 0,
    fireOrder: [0, 0.25, 0.5, 0.75], horn: { a: 1500, b: 1880, type: "square", level: 0.08 } },   // sportbike inline-4: four even firings — crisp buzz; thin beep
  // Small economy hatch: light, revvy little 3/4-cylinder — higher and thinner than the sedan.
  econo: { cyl: 1.85, harmonics: [[0.5, 0.2, "triangle"], [1, 0.5, "triangle"], [1.5, 0.26, "sawtooth"], [2, 0.16, "triangle"]],
    drive: 1.4, formant: [380, 1.1, 3.5], cut: [190, 1050, 0.75], rasp: [280, 900, 0.11], chug: 0.14, turbo: 0,
    fireOrder: [0, 0.25, 0.5, 0.75], horn: { a: 440, b: 560, type: "square", level: 0.12 } },   // small 4: weak thin honk
  // Van / light truck: torquey low-mid petrol four, lugging and boxy — lower than the sedan, no diesel clatter.
  utility: { cyl: 1.55, harmonics: [[0.5, 0.5, "sawtooth"], [1, 0.5, "triangle"], [1.5, 0.2, "sawtooth"]],
    drive: 2.2, formant: [220, 1.4, 5], cut: [150, 820, 0.8], rasp: [260, 740, 0.14], chug: 0.22, turbo: 0,
    fireOrder: [0, 0.25, 0.5, 0.75], horn: { a: 300, b: 380, type: "square", level: 0.17 } },   // bigger van honk
  // 45° V-twin cruiser (Sombra): uneven potato-potato lope, deep low-mid thump.
  cruiser: { cyl: 1.25, harmonics: [[0.5, 0.72, "sawtooth"], [1, 0.62, "triangle"], [1.5, 0.28, "sawtooth"], [2, 0.16, "triangle"]],
    drive: 3.4, formant: [195, 1.8, 7], cut: [150, 1050, 0.85], rasp: [220, 800, 0.24], chug: 0.46, turbo: 0,
    fireOrder: [0, 0.4375], horn: { a: 420, b: 530, type: "square", level: 0.13 } },
  // Single-cylinder commuter bike: lumpy one-bang-per-cycle thumper.
  motosingle: { cyl: 1.05, harmonics: [[0.5, 0.45, "triangle"], [1, 0.6, "sawtooth"], [1.5, 0.25, "square"], [2, 0.18, "triangle"]],
    drive: 2.5, formant: [340, 1.5, 5.5], cut: [190, 1200, 0.85], rasp: [320, 1050, 0.2], chug: 0.42, turbo: 0,
    fireOrder: [0], horn: { a: 1450, b: 1820, type: "square", level: 0.08 } },
  // Uneven-header flat-4 boxer (Ninho): warm asymmetric warble.
  boxer: { cyl: 1.85, harmonics: [[0.5, 0.55, "triangle"], [1, 0.54, "sawtooth"], [1.5, 0.28, "triangle"], [2, 0.18, "triangle"]],
    drive: 2.3, formant: [290, 1.4, 5.5], cut: [175, 1150, 0.8], rasp: [240, 880, 0.18], chug: 0.26, turbo: 0,
    fireOrder: [0, 0.28, 0.5, 0.78], horn: { a: 440, b: 554, type: "square", level: 0.13 } },
};

export const VEHICLE_VOICE: Record<string, keyof typeof VOICES> = {
  trovao: "hyper", formula: "hyper", relampago: "hyper",
  vibora: "exotic", rubi: "exotic", jaguar: "exotic", imperial: "exotic",
  brasa: "muscle", onca: "oncaturbo", cunha: "muscle",
  mare: "sport", viatura: "sport",
  hatch: "econo", sedan: "street", van: "utility", blindado: "utility",
  bus: "diesel", cavalo: "diesel", carreta: "diesel", bau: "diesel", bombeiro: "diesel", tanque: "diesel",
  // Roster cars that previously fell through to the generic "street" commuter voice.
  garra: "muscle", copa: "sport", rua: "econo", ninho: "boxer", barca: "street", perua: "utility", cavalaque: "bike", sombra: "cruiser",
  bike: "motosingle",
};

export function voiceFor(id: string): EngineVoice {
  return VOICES[VEHICLE_VOICE[id] ?? "street"];
}

function distortionCurve(drive: number) {
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i * 2) / 255 - 1;
    curve[i] = Math.tanh(drive * x + 0.18 * x * x);
  }
  return curve;
}

/** A periodic wave whose one cycle is an impulse train at `phases` (0..1): run at the engine's cycle rate,
 *  its uneven spacing reproduces an uneven-firing exhaust (the muscle V8 lope) instead of an even pulse. */
function firingWave(ctx: AudioContext, phases: readonly number[], harmonics = 12) {
  const real = new Float32Array(harmonics + 1), imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    let re = 0, im = 0;
    for (const p of phases) { re += Math.cos(2 * Math.PI * n * p); im += Math.sin(2 * Math.PI * n * p); }
    real[n] = re; imag[n] = im;
  }
  return ctx.createPeriodicWave(real, imag);
}

/** Layer garage engine stage (Stage 1/2/3) and sport exhaust onto a cloned voice preset without mutating VOICES. */
function tuneVoice(base: EngineVoice, look?: Car["look"]): { voice: EngineVoice; upgradedSporty: boolean; hasExhaust: boolean } {
  const stage = look?.engine;
  const hasExhaust = !!look?.parts?.exhaust;
  if ((!stage || stage === "stock") && !hasExhaust) return { voice: base, upgradedSporty: false, hasExhaust: false };
  const f: [number, number, number] = [...base.formant];
  const c: [number, number, number] = [...base.cut];
  const r: [number, number, number] = [...base.rasp];
  let drive = base.drive, chug = base.chug, turbo = base.turbo;
  if (stage === "stage1") {
    drive *= 1.06; c[1] *= 1.08; r[2] *= 1.15;
  } else if (stage === "stage2") {
    drive *= 1.12; turbo = Math.max(turbo * 1.35, 0.032);
    f[2] = Math.min(12, f[2] + 1.5); c[1] *= 1.14; r[2] *= 1.25;
  } else if (stage === "stage3") {
    drive *= 1.18; chug *= 1.15; turbo = Math.max(turbo * 1.5, 0.04);
    f[2] = Math.min(12, f[2] + 2); c[1] *= 1.18; r[2] *= 1.32;
  }
  if (hasExhaust) {
    f[0] = Math.max(95, f[0] * 0.9); f[2] = Math.min(12, f[2] + 1.5);
    c[1] *= 1.07; r[2] *= 1.3;
  }
  const v: EngineVoice = { ...base, drive, chug, turbo, formant: f, cut: c, rasp: r };
  return { voice: v, upgradedSporty: stage === "stage2" || stage === "stage3" || hasExhaust, hasExhaust };
}

export class GymAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private engine?: {
    osc: OscillatorNode[]; ratios: number[]; oscGain: GainNode[]; weights: number[]; pulse: OscillatorNode; pulseGain: GainNode;
    flutter: OscillatorNode;
    filter: BiquadFilterNode; raspFilter: BiquadFilterNode; raspGain: GainNode; raspSrc: AudioBufferSourceNode;
    gain: GainNode; uneven: boolean; stop(): void;
  };
  private turbo?: { osc: OscillatorNode; oscGain: GainNode; airFilter: BiquadFilterNode; airGain: GainNode };
  private wind?: { gain: GainNode; filter: BiquadFilterNode };
  private scrub?: { gain: GainNode; filter: BiquadFilterNode };
  private brakeSqueal?: { gain: GainNode; filter: BiquadFilterNode };
  private roll?: { gain: GainNode; filter: BiquadFilterNode };
  private pavement?: { gain: GainNode; filter: BiquadFilterNode };
  private hornGain?: GainNode;
  private hornOsc?: OscillatorNode[];
  private activeCar?: Car;
  private voice: EngineVoice = VOICES.hyper;
  private tunedSporty = false;
  /** Bench audition override: when set, setCar uses this voice (a throwaway clone) instead of the car's mapped one,
   * and skips the random jitter so single-parameter A/B comparison is clean. Leave undefined in normal play. */
  voiceOverride?: EngineVoice;
  /** Per-car exhaust nudge (multipliers ~1), rolled in setCar so each car Léo drives varies a little. */
  private jitter = { drive: 1, formant: 1, cut: 1, chug: 1 };
  /** Previous frame's driving state, to fire one-shots (shift, backfire, blow-off, air-brake) on a transition. */
  private prev = { gear: 1, throttle: 0, brake: 0, backfire: 0 };
  private revBeepT = 0;
  private burbleT = 0;
  private lastNow = 0;
  /** How hard the engine is still pulling (0 = holding speed, 1 = accelerating hard), eased; and what it is read from. */
  private effort = 1;
  private lastSpeed = 0;
  private lastTick = 0;
  /** The gear heard last frame, and until when the gear change's dip in the engine note lasts. */
  private lastGear = 1;
  private shiftDipUntil = 0;
  /** Last frame's `running`, to crank the starter when the driver actually gets in (0 → 1). */
  private prevRunning = 0;
  muted = false;
  /** Someone is talking (a call, a spoken line): the whole car drops to about a quarter so the voice reads. */
  duck = false;
  private level = 0.8;
  /** Engine, wind and tyres fade out with this (0 when the driver has left the car); one-shots are unaffected. */
  running = 1;
  /** update() fires the gear/backfire/blow-off one-shots itself (the city path). The race gym fires them per car
   *  — player and rivals, with distance — so it sets this false to keep ownership and avoid a double hit. */
  ownEvents = true;

  /** Silence the engine at once (opening the map): update() only runs while driving, so the running fade never
   * reaches it mid-throttle. Cuts the master gain directly; start()/update() restore it on resume. */
  park() { this.running = 0; if (this.master) this.master.gain.value = 0; }

  /** Rebuild the engine voice on the active car — after a mid-session engine swap, since update() only rebuilds on a new Car. */
  refreshVoice() { if (this.activeCar) this.setCar(this.activeCar); }

  /** Start after a click, as browsers require. The city passes its shared context and limiter; the gym page passes neither. */
  async start(car: Car, shared?: AudioContext, out?: AudioNode) {
    if (this.ctx) return;
    const ctx = this.ctx = shared ?? new AudioContext(), master = this.master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(out ?? ctx.destination);
    const noise = this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const loop = (frequency: number, type: BiquadFilterType, q: number) => {
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      source.buffer = noise; source.loop = true;
      filter.type = type; filter.frequency.value = frequency; filter.Q.value = q;
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(master);
      source.start();
      return { gain, filter };
    };
    // The turbo's boost whoosh: bandpassed air rush blended with a subtle impeller whine.
    const whine = ctx.createOscillator(), oscGain = ctx.createGain();
    whine.type = "sine"; oscGain.gain.value = 0;
    whine.connect(oscGain).connect(master); whine.start();
    const airSrc = ctx.createBufferSource(), airFilter = ctx.createBiquadFilter(), airGain = ctx.createGain();
    airSrc.buffer = noise; airSrc.loop = true;
    airFilter.type = "bandpass"; airFilter.frequency.value = 1800; airFilter.Q.value = 3.6;
    airGain.gain.value = 0;
    airSrc.connect(airFilter).connect(airGain).connect(master); airSrc.start();
    this.turbo = { osc: whine, oscGain, airFilter, airGain };
    this.wind = loop(500, "lowpass", 0.4);
    this.scrub = loop(1500, "bandpass", 2.2);
    this.brakeSqueal = loop(3200, "bandpass", 6);   // high disc squeal as the pads bite at low speed
    this.roll = loop(240, "lowpass", 0.9);           // gritty low roll on sand
    this.pavement = loop(170, "lowpass", 0.7);       // continuous asphalt/tyre rumble at road speed
    this.setCar(car);
  }

  /** Build the engine voice for a car: harmonic oscillators + firing pulse + exhaust rasp through waveshaper & dynamic filter. */
  setCar(car: Car) {
    this.activeCar = car;
    const base = this.voiceOverride ?? voiceFor(car.spec.id);
    const tuned = this.voiceOverride ? { voice: base, upgradedSporty: false, hasExhaust: false } : tuneVoice(base, car.look);
    const voice = this.voice = tuned.voice;
    this.tunedSporty = tuned.upgradedSporty || base === VOICES.muscle || base === VOICES.oncaturbo || base === VOICES.exotic || base === VOICES.hyper || base === VOICES.sport;
    // Per-car exhaust jitter: a small random nudge rolled once when Léo enters a car, so two of the same model
    // don't sound identical. Multipliers only — the shared VOICES preset is never mutated.
    const nudge = (amt: number) => this.voiceOverride ? 1 : 1 + (Math.random() * 2 - 1) * amt;
    const j = this.jitter = { drive: nudge(0.15), formant: nudge(0.06), cut: nudge(0.1), chug: nudge(0.2) };
    const ctx = this.ctx, master = this.master;
    if (!ctx || !master) return;
    this.engine?.stop();
    const gain = ctx.createGain(), driveGain = ctx.createGain();
    gain.gain.value = 0; driveGain.gain.value = 0.7;
    const shaper = ctx.createWaveShaper();
    shaper.curve = distortionCurve(voice.drive * j.drive); shaper.oversample = "2x";
    const dcCut = ctx.createBiquadFilter();
    dcCut.type = "highpass"; dcCut.frequency.value = 30;
    const formant = ctx.createBiquadFilter();
    formant.type = "peaking"; formant.frequency.value = voice.formant[0] * j.formant; formant.Q.value = voice.formant[1]; formant.gain.value = voice.formant[2];
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = voice.cut[0]; filter.Q.value = Math.min(1.0, voice.cut[2]);
    driveGain.connect(shaper).connect(dcCut).connect(formant).connect(filter).connect(gain).connect(master);

    // Short damped exhaust-pipe delay loop gives tailpipe acoustic resonance instead of flat oscillator buzz.
    const pipeDelay = ctx.createDelay(0.02);
    pipeDelay.delayTime.value = Math.max(0.0028, Math.min(0.007, 0.011 / voice.cyl));
    const pipeDamp = ctx.createBiquadFilter();
    pipeDamp.type = "lowpass"; pipeDamp.frequency.value = 950;
    const pipeFb = ctx.createGain(), pipeWet = ctx.createGain();
    pipeFb.gain.value = tuned.hasExhaust ? 0.34 : 0.28; pipeWet.gain.value = tuned.hasExhaust ? 0.34 : 0.26;
    dcCut.connect(pipeDelay);
    pipeDelay.connect(pipeDamp).connect(pipeFb).connect(pipeDelay);
    pipeDamp.connect(pipeWet).connect(formant);

    // Subtle organic cycle-to-cycle pitch flutter (~9 cents) breaks static oscillator phase lock.
    const flutter = ctx.createOscillator(), flutterGain = ctx.createGain();
    flutter.type = "triangle"; flutter.frequency.value = 11.5;
    flutterGain.gain.value = 9;
    flutter.connect(flutterGain);
    flutter.start();

    // Cylinder firing pulse modulates pre-shaper drive for rhythmic idle chug and throttle bark.
    // With an uneven fireOrder (cross-plane V8) the pulse becomes a custom impulse train run at the engine's
    // cycle rate, so the firing asymmetry gives the muscle lope/burble instead of an even chop.
    const pulse = ctx.createOscillator(), pulseGain = ctx.createGain();
    const uneven = UNEVEN_FIRING && !!voice.fireOrder;
    if (uneven) pulse.setPeriodicWave(firingWave(ctx, voice.fireOrder!));
    else pulse.type = "triangle";
    pulse.frequency.value = 22;
    pulseGain.gain.value = voice.chug;
    pulse.connect(pulseGain).connect(driveGain.gain);
    pulse.start();

    // Filtered exhaust/intake noise layer scaled by throttle load.
    const raspSrc = ctx.createBufferSource(), raspFilter = ctx.createBiquadFilter(), raspGain = ctx.createGain();
    raspSrc.buffer = this.noise!; raspSrc.loop = true;
    raspFilter.type = "bandpass"; raspFilter.frequency.value = voice.rasp[0]; raspFilter.Q.value = 1.4;
    raspGain.gain.value = 0;
    raspSrc.connect(raspFilter).connect(raspGain).connect(formant);
    raspSrc.start();

    const osc: OscillatorNode[] = [], ratios: number[] = [], oscGain: GainNode[] = [], weights: number[] = [];
    for (const [ratio, weight, type] of voice.harmonics) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; g.gain.value = weight;
      flutterGain.connect(o.detune);
      o.connect(g).connect(driveGain);
      o.start();
      osc.push(o); ratios.push(ratio); oscGain.push(g); weights.push(weight);
    }
    this.engine = {
      osc, ratios, oscGain, weights, pulse, pulseGain, flutter, filter, raspFilter, raspGain, raspSrc, gain, uneven,
      stop() {
        osc.forEach(o => o.stop());
        pulse.stop();
        flutter.stop();
        raspSrc.stop();
        pipeFb.disconnect();
        gain.disconnect();
      },
    };
    this.prev = { gear: car.gear ?? 1, throttle: 0, brake: 0, backfire: 0 };
    this.lastGear = car.gear ?? 1; this.lastSpeed = car.speed; this.effort = 1; this.shiftDipUntil = 0;
  }

  update(car: Car) {
    const ctx = this.ctx;
    if (!ctx || !this.engine) return;
    if (car !== this.activeCar) this.setCar(car);
    const voice = this.voice;
    this.level += ((this.duck ? 0.2 : 0.8) - this.level) * 0.1;   // eased over about a third of a second
    this.master!.gain.value = this.muted ? 0 : this.level;
    const now = ctx.currentTime, throttle = car.input.throttle, revs = Math.max(0, Math.min(1.05, car.rpm / Math.max(1, car.spec.redline)));
    const e = this.engine, j = this.jitter;
    // Effort: flat out but no longer gaining speed (at the speed cap, or where drag has won) the engine is holding, not
    // pulling. Above 60 % of the redline the note then eases back, so a top-speed run is a cruise and not a held scream.
    // Low revs are left alone: a launch with the wheels spinning gains little speed and must still roar.
    const tick = Math.min(0.1, Math.max(0, now - this.lastTick)); this.lastTick = now;
    const gaining = tick > 0 ? (car.speed - this.lastSpeed) / tick : 0; this.lastSpeed = car.speed;
    this.effort += (Math.max(0, Math.min(1, gaining / 2.5)) - this.effort) * (1 - Math.exp(-3 * tick));
    const high = Math.max(0, Math.min(1, (revs - 0.6) / 0.25));
    const load = throttle * (1 - 0.45 * (1 - this.effort) * high);
    // A gear change cuts the drive for a moment (car.ts holds the torque at zero while it shifts): the note dips with it.
    const gear = (car as { gear?: number }).gear;
    if (gear !== undefined && gear !== this.lastGear) { this.shiftDipUntil = now + 0.14; this.lastGear = gear; }
    const shiftDip = now < this.shiftDipUntil ? 0.55 : 1;
    // Rev limiter: car.ts cuts the fuel on half of each ~14 Hz bounce in top gear; the note stutters in step with it.
    const limiterCut = (car as { limiterCut?: boolean }).limiterCut ? 0.35 : 1;
    const dip = shiftDip * limiterCut;
    e.gain.gain.setTargetAtTime((0.09 + load * 0.33 + (car.nosActive ? 0.1 : 0)) * dip * this.running, now, limiterCut < 1 ? 0.008 : shiftDip < 1 ? 0.02 : 0.05);
    const fundamental = Math.max(18, (car.rpm / 60) * voice.cyl);
    e.osc.forEach((o, i) => o.frequency.setTargetAtTime(fundamental * e.ratios[i], now, 0.035));
    // The upper harmonics thin out toward the redline: a sawtooth at 5x or 6x the firing rate is where the shriek is.
    // From half the redline up they fade by as much as three quarters; the fundamental and the sub stay, so it growls.
    const top = Math.max(0, Math.min(1, (revs - 0.5) / 0.4));
    e.oscGain.forEach((g, i) => g.gain.setTargetAtTime(e.weights[i] * (1 - 0.75 * top * Math.max(0, Math.min(1, (e.ratios[i] - 1) / 1.5))), now, 0.06));
    // Uneven firing runs the impulse-train pulse at the engine cycle rate, fading down at high RPM so it doesn't buzz.
    const chugFade = Math.max(0.14, 1 - revs * 0.86);
    e.pulse.frequency.setTargetAtTime(e.uneven ? Math.max(5, car.rpm / 120) : Math.max(9, fundamental * 0.5), now, 0.04);
    e.pulseGain.gain.setTargetAtTime(voice.chug * j.chug * (0.65 + load * 0.45) * chugFade, now, 0.05);
    // Load-gated cutoff + redline darkening: lifting off closes the throttle into overrun purr; hard pulls stay warm.
    const cutMix = Math.min(1, revs * (0.22 + 0.36 * load) + load * 0.42) * (1 - 0.33 * top);
    const cut = (voice.cut[0] + (voice.cut[1] - voice.cut[0]) * cutMix) * j.cut;
    e.filter.frequency.setTargetAtTime(cut, now, 0.045);
    e.raspFilter.frequency.setTargetAtTime(voice.rasp[0] + (voice.rasp[1] - voice.rasp[0]) * revs, now, 0.05);
    e.raspGain.gain.setTargetAtTime(voice.rasp[2] * (0.12 + load * 0.88) * (0.35 + revs * 0.65) * this.running, now, 0.045);

    const turboThreshold = voice.turbo >= 0.045 ? 0.22 : 0.38;   // heavily-boosted voices (diesel, onça) spool early
    const boost = voice.turbo * throttle * Math.max(0, revs - turboThreshold) * this.running;
    this.turbo!.osc.frequency.setTargetAtTime(1400 + revs * 3200, now, 0.12);
    this.turbo!.oscGain.gain.setTargetAtTime(boost * 0.18, now, throttle ? 0.22 : 0.04);
    this.turbo!.airFilter.frequency.setTargetAtTime(1600 + revs * 2600, now, 0.1);
    this.turbo!.airGain.gain.setTargetAtTime(boost * 2.1, now, throttle ? 0.2 : 0.05);
    this.wind!.gain.gain.setTargetAtTime(Math.min(0.35, (car.speed / 90) ** 2 * 0.4) * this.running, now, 0.1);
    this.wind!.filter.frequency.setTargetAtTime(300 + car.speed * 14, now, 0.1);
    const skid = Math.max(...car.wheels.map(w => w.contact ? w.skid : 0)), flat = car.flats && car.speed > 3 ? 0.18 : 0;
    this.scrub!.gain.gain.setTargetAtTime(Math.min(0.4, skid * 0.34 + flat) * this.running, now, 0.05);
    this.scrub!.filter.frequency.setTargetAtTime(flat ? 420 : 1100 + skid * 900, now, 0.05);

    // Real driving car only: the cinematic stand-in has no brake/gear/pos, so its event sounds stay silent.
    const real = (car.input as { brake?: number }).brake !== undefined;
    const brake = real ? car.input.brake! : 0;
    if (real) {
      const dt = Math.max(0, now - this.lastNow); this.lastNow = now;
      const prev = this.prev;
      // P4: starter crank when the driver actually gets in (running rises 0→1), not when the voice is built, so it
      // replays on re-entering the same car. The gym owns its own startup (ownEvents=false), so it stays silent here.
      if (this.ownEvents && this.prevRunning < 0.5 && this.running > 0.5) this.crank();
      // P3: one-shots the city must fire itself; the gym owns these (ownEvents=false) and handles rivals too.
      if (this.ownEvents) {
        // gear-change snick.
        if (car.gear !== prev.gear) this.shift();
        // backfire pop — car.backfire spikes on an upshift; crackle only for aggressive/upgraded petrol voices.
        const sporty = this.tunedSporty;
        if (car.backfire > 0.6 && prev.backfire <= 0.6 && sporty) this.backfire();
        // turbo blow-off when lifting off boost.
        if (voice.turbo > 0 && prev.throttle > 0.55 && throttle < 0.15 && revs > 0.4) this.blowOff(0.8);
        // subtle exhaust overrun burble when coasting down from high revs on sporty/upgraded voices.
        if ((sporty || voice === VOICES.bike || voice === VOICES.cruiser) && throttle < 0.08 && revs > 0.45 && car.vLong > 8) {
          this.burbleT -= dt;
          if (this.burbleT <= 0) { this.burble(); this.burbleT = 0.14 + Math.random() * 0.16; }
        } else this.burbleT = 0;
      }
      // P6: reverse beep for heavy diesel (bus/truck) rolling backward.
      if (voice === VOICES.diesel && car.vLong < -0.6) { this.revBeepT -= dt; if (this.revBeepT <= 0) { this.beep(1150, 0.16, 0.1); this.revBeepT = 0.65; } } else this.revBeepT = 0;
      // P2: air-brake chuff on releasing a hard brake at low speed (heavy only).
      if (voice === VOICES.diesel && prev.brake > 0.5 && brake < 0.2 && car.speed < 5) this.airBrake();
      this.prev = { gear: car.gear, throttle, brake, backfire: car.backfire };
    }
    // P2: light disc squeal (all cars) — only as the pads bite coming down from speed.
    const squeal = Math.max(0, brake - 0.2) * Math.max(0, Math.min(1, (22 - car.speed) / 18)) * (car.speed > 2 ? 1 : 0);
    this.brakeSqueal!.gain.gain.setTargetAtTime(Math.min(0.13, squeal * 0.2) * this.running, now, 0.03);
    // P5: gritty roll on beach sand + steady asphalt road rumble on paved streets.
    const grounded = (car.grounded ?? 0) > 0;
    const onSand = real && grounded && isBeach(car.pos.x, car.pos.z);
    this.roll!.gain.gain.setTargetAtTime((onSand ? Math.min(0.28, (car.speed / 30) * 0.3) : 0) * this.running, now, 0.08);
    this.pavement!.gain.gain.setTargetAtTime((real && grounded && !onSand ? Math.min(0.22, Math.pow(car.speed / 55, 1.3) * 0.22) : 0) * this.running, now, 0.08);
    this.pavement!.filter.frequency.setTargetAtTime(120 + Math.min(260, car.speed * 3.5), now, 0.08);
    this.prevRunning = this.running;
  }

  private burst(duration: number, frequency: number, volume: number, type: BiquadFilterType = "lowpass", pitchDrop = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), now = ctx.currentTime;
    source.buffer = this.noise;
    source.playbackRate.setValueAtTime(1, now);
    source.playbackRate.exponentialRampToValueAtTime(pitchDrop, now + duration);
    filter.type = type; filter.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter).connect(gain).connect(this.master!);
    source.start(now, Math.random()); source.stop(now + duration);
  }

  /** `near` is 0–1: how close the sound is to the player's car. */
  crash(force01: number, near = 1) { this.burst(0.35, 500, Math.min(0.8, 0.25 + force01 * 0.5) * near); this.burst(0.2, 2600, 0.2 * force01 * near, "bandpass"); }
  thud(near = 1) { this.burst(0.22, 220, 0.5 * near); }
  clatter(near = 1) { this.burst(0.3, 2400, 0.22 * near, "bandpass"); }
  shot(near = 1) { this.burst(0.16, 1800, 0.55 * near, "lowpass", 0.4); this.burst(0.3, 160, 0.5 * near); }
  pop(near = 1) { this.burst(0.5, 900, 0.7 * near, "bandpass", 0.25); }
  backfire() { this.burst(0.12, 700, 0.3); }
  /** Lifting off boost: the valve dumps with a hiss and a flutter. */
  blowOff(near = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), now = ctx.currentTime;
    source.buffer = this.noise;
    filter.type = "bandpass"; filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(5200, now);
    filter.frequency.exponentialRampToValueAtTime(1500, now + 0.42);
    gain.gain.setValueAtTime(0, now);
    for (let i = 0; i < 5; i++) { gain.gain.linearRampToValueAtTime(0.32 * near * (1 - i * 0.16), now + 0.012 + i * 0.07); gain.gain.linearRampToValueAtTime(0.05 * near, now + 0.05 + i * 0.07); }
    gain.gain.linearRampToValueAtTime(0, now + 0.46);
    source.connect(filter).connect(gain).connect(this.master!);
    source.start(now, Math.random()); source.stop(now + 0.5);
  }
  /** A two-note car horn while held, voiced per vehicle class: a bus air-horn, a bike's thin beep, a muscle blare. */
  horn(on: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const h = this.voice.horn ?? { a: 392, b: 494, type: "square" as OscillatorType, level: 0.16 };
    if (!this.hornGain) {
      const gain = this.hornGain = ctx.createGain(), filter = ctx.createBiquadFilter();
      gain.gain.value = 0; filter.type = "lowpass"; filter.frequency.value = 3000;
      this.hornOsc = [ctx.createOscillator(), ctx.createOscillator()];
      for (const o of this.hornOsc) { o.connect(filter); o.start(); }
      filter.connect(gain).connect(this.master);
    }
    if (on && this.hornOsc) {
      this.hornOsc[0].type = h.type; this.hornOsc[1].type = h.type;
      this.hornOsc[0].frequency.setValueAtTime(h.a, ctx.currentTime);
      this.hornOsc[1].frequency.setValueAtTime(h.b, ctx.currentTime);
    }
    this.hornGain.gain.setTargetAtTime(on ? h.level : 0, ctx.currentTime, 0.012);
  }
  /** Starter motor cranking for a beat when Léo turns a car over, before the idle settles. */
  private crank() {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), now = ctx.currentTime;
    src.buffer = this.noise; src.loop = true;
    filter.type = "bandpass"; filter.frequency.value = 85; filter.Q.value = 1.6;
    gain.gain.value = 0;
    for (let i = 0; i < 4; i++) { const t = now + i * 0.11; gain.gain.linearRampToValueAtTime(0.2, t + 0.035); gain.gain.linearRampToValueAtTime(0.03, t + 0.09); }
    gain.gain.linearRampToValueAtTime(0, now + 0.55);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now); src.stop(now + 0.6);
  }
  /** The air tank venting when a heavy vehicle stops: a sharp pssht and a low chuff. */
  private airBrake() { this.burst(0.45, 3000, 0.2, "bandpass"); this.burst(0.18, 180, 0.12); }
  private burble() { this.burst(0.08, 220 + Math.random() * 140, 0.07 + Math.random() * 0.05, "lowpass"); }
  shift() { this.burst(0.06, 220, 0.13, "lowpass"); this.burst(0.04, 1300, 0.05, "bandpass"); }
  beep(frequency: number, duration = 0.14, volume = 0.2) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain(), now = ctx.currentTime;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(this.master!);
    osc.start(now); osc.stop(now + duration);
  }
}
