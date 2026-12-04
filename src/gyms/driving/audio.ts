// Sound for the gym and city vehicles, all synthesised in the page: per-vehicle engine voices, wind, tyre scrub,
// impacts, shots, pops and beeps.
import type { Car } from "../../drive/car";

interface EngineVoice {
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
}

const VOICES: Record<string, EngineVoice> = {
  // High-revving V10/V12 screamer: soaring pitch, bright 1.45 kHz intake formant, crisp upper harmonics.
  hyper: { cyl: 4.3, harmonics: [[0.5, 0.25, "triangle"], [1, 0.55, "sawtooth"], [1.5, 0.38, "sawtooth"], [2, 0.34, "sawtooth"], [3, 0.16, "triangle"]],
    drive: 2.5, formant: [1450, 1.8, 7], cut: [420, 3200, 1.6], rasp: [600, 2200, 0.2], chug: 0.1, turbo: 0.03 },
  // Exotic flat-plane V8: tight midrange bite and turbo whistle.
  exotic: { cyl: 3.3, harmonics: [[0.5, 0.35, "sawtooth"], [1, 0.52, "sawtooth"], [1.5, 0.35, "sawtooth"], [2, 0.24, "square"]],
    drive: 3.0, formant: [720, 2.0, 6], cut: [320, 2300, 1.9], rasp: [420, 1500, 0.24], chug: 0.16, turbo: 0.035 },
  // Classic cross-plane V8 muscle: heavy 0.5x sub + uneven 0.75x lope, chesty 165 Hz exhaust boom, zero turbo.
  muscle: { cyl: 1.95, harmonics: [[0.5, 0.85, "sawtooth"], [0.75, 0.38, "triangle"], [1, 0.5, "sawtooth"], [1.5, 0.26, "square"]],
    drive: 4.2, formant: [165, 2.4, 9], cut: [150, 1150, 2.5], rasp: [180, 680, 0.3], chug: 0.38, turbo: 0 },
  // Sport 6-cylinder: smooth, balanced midrange growl.
  sport: { cyl: 2.7, harmonics: [[0.5, 0.4, "triangle"], [1, 0.55, "sawtooth"], [1.5, 0.28, "triangle"], [2, 0.2, "sawtooth"]],
    drive: 2.2, formant: [480, 1.6, 5], cut: [260, 1750, 1.4], rasp: [340, 1200, 0.18], chug: 0.15, turbo: 0.015 },
  // Ordinary 4-cylinder street car: soft, quiet, muffled commuter tone.
  street: { cyl: 1.8, harmonics: [[0.5, 0.35, "triangle"], [1, 0.45, "triangle"], [2, 0.16, "sawtooth"]],
    drive: 1.1, formant: [310, 1.0, 2], cut: [180, 760, 0.9], rasp: [220, 650, 0.09], chug: 0.12, turbo: 0 },
  // Heavy diesel truck/bus: low rumbling sub + strong mechanical clatter + prominent turbo whistle.
  diesel: { cyl: 1.4, harmonics: [[0.5, 0.8, "sawtooth"], [1, 0.45, "square"], [1.5, 0.28, "sawtooth"]],
    drive: 4.5, formant: [115, 2.2, 8], cut: [130, 880, 1.8], rasp: [950, 1450, 0.42], chug: 0.48, turbo: 0.05 },
  // Motorcycle: zero sub-bass, sharp square/saw buzz with nasal 950 Hz exhaust resonance.
  bike: { cyl: 2.1, harmonics: [[1, 0.55, "square"], [1.5, 0.34, "sawtooth"], [2, 0.3, "square"], [3, 0.18, "sawtooth"]],
    drive: 3.1, formant: [950, 2.8, 9], cut: [460, 2700, 2.4], rasp: [650, 2100, 0.22], chug: 0.26, turbo: 0 },
};

const VEHICLE_VOICE: Record<string, keyof typeof VOICES> = {
  trovao: "hyper", formula: "hyper", relampago: "hyper",
  vibora: "exotic", rubi: "exotic",
  brasa: "muscle", onca: "muscle", cunha: "muscle",
  mare: "sport", viatura: "sport",
  hatch: "street", sedan: "street", van: "street", blindado: "street",
  bus: "diesel", cavalo: "diesel", carreta: "diesel", bau: "diesel", bombeiro: "diesel", tanque: "diesel",
  bike: "bike",
};

function voiceFor(id: string): EngineVoice {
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

export class GymAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private engine?: {
    osc: OscillatorNode[]; ratios: number[]; pulse: OscillatorNode; pulseGain: GainNode;
    filter: BiquadFilterNode; raspFilter: BiquadFilterNode; raspGain: GainNode; raspSrc: AudioBufferSourceNode;
    gain: GainNode; stop(): void;
  };
  private turbo?: { osc: OscillatorNode; gain: GainNode };
  private wind?: { gain: GainNode; filter: BiquadFilterNode };
  private scrub?: { gain: GainNode; filter: BiquadFilterNode };
  private hornGain?: GainNode;
  private activeCar?: Car;
  private voice: EngineVoice = VOICES.hyper;
  muted = false;
  /** Engine, wind and tyres fade out with this (0 when the driver has left the car); one-shots are unaffected. */
  running = 1;

  /** Silence the engine at once (opening the map): update() only runs while driving, so the running fade never
   * reaches it mid-throttle. Cuts the master gain directly; start()/update() restore it on resume. */
  park() { this.running = 0; if (this.master) this.master.gain.value = 0; }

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
    // The turbo's whine: a thin sine that climbs with revs under load.
    const whine = ctx.createOscillator(), whineGain = ctx.createGain();
    whine.type = "sine"; whineGain.gain.value = 0;
    whine.connect(whineGain).connect(master); whine.start();
    this.turbo = { osc: whine, gain: whineGain };
    this.wind = loop(500, "lowpass", 0.4);
    this.scrub = loop(1500, "bandpass", 2.2);
    this.setCar(car);
  }

  /** Build the engine voice for a car: harmonic oscillators + firing pulse + exhaust rasp through waveshaper & dynamic filter. */
  setCar(car: Car) {
    this.activeCar = car;
    const voice = this.voice = voiceFor(car.spec.id);
    const ctx = this.ctx, master = this.master;
    if (!ctx || !master) return;
    this.engine?.stop();
    const gain = ctx.createGain(), driveGain = ctx.createGain();
    gain.gain.value = 0; driveGain.gain.value = 0.7;
    const shaper = ctx.createWaveShaper();
    shaper.curve = distortionCurve(voice.drive); shaper.oversample = "2x";
    const dcCut = ctx.createBiquadFilter();
    dcCut.type = "highpass"; dcCut.frequency.value = 30;
    const formant = ctx.createBiquadFilter();
    formant.type = "peaking"; formant.frequency.value = voice.formant[0]; formant.Q.value = voice.formant[1]; formant.gain.value = voice.formant[2];
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = voice.cut[0]; filter.Q.value = voice.cut[2];
    driveGain.connect(shaper).connect(dcCut).connect(formant).connect(filter).connect(gain).connect(master);

    // Cylinder firing pulse modulates pre-shaper drive for rhythmic idle chug and throttle bark.
    const pulse = ctx.createOscillator(), pulseGain = ctx.createGain();
    pulse.type = "triangle"; pulse.frequency.value = 22;
    pulseGain.gain.value = voice.chug;
    pulse.connect(pulseGain).connect(driveGain.gain);
    pulse.start();

    // Filtered exhaust/intake noise layer scaled by throttle load.
    const raspSrc = ctx.createBufferSource(), raspFilter = ctx.createBiquadFilter(), raspGain = ctx.createGain();
    raspSrc.buffer = this.noise!; raspSrc.loop = true;
    raspFilter.type = "bandpass"; raspFilter.frequency.value = voice.rasp[0]; raspFilter.Q.value = 1.6;
    raspGain.gain.value = 0;
    raspSrc.connect(raspFilter).connect(raspGain).connect(formant);
    raspSrc.start();

    const osc: OscillatorNode[] = [], ratios: number[] = [];
    for (const [ratio, weight, type] of voice.harmonics) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; g.gain.value = weight;
      o.connect(g).connect(driveGain);
      o.start();
      osc.push(o); ratios.push(ratio);
    }
    this.engine = {
      osc, ratios, pulse, pulseGain, filter, raspFilter, raspGain, raspSrc, gain,
      stop() {
        osc.forEach(o => o.stop());
        pulse.stop();
        raspSrc.stop();
        gain.disconnect();
      },
    };
  }

  update(car: Car) {
    const ctx = this.ctx;
    if (!ctx || !this.engine) return;
    if (car !== this.activeCar) this.setCar(car);
    const voice = this.voice;
    this.master!.gain.value = this.muted ? 0 : 0.8;
    const now = ctx.currentTime, load = car.input.throttle, revs = Math.max(0, Math.min(1.2, car.rpm / Math.max(1, car.spec.redline)));
    const e = this.engine;
    e.gain.gain.setTargetAtTime((0.15 + load * 0.28 + (car.nosActive ? 0.1 : 0)) * this.running, now, 0.05);
    const fundamental = Math.max(18, (car.rpm / 60) * voice.cyl);
    e.osc.forEach((o, i) => o.frequency.setTargetAtTime(fundamental * e.ratios[i], now, 0.035));
    e.pulse.frequency.setTargetAtTime(Math.max(9, fundamental * 0.5), now, 0.04);
    e.pulseGain.gain.setTargetAtTime(voice.chug * (0.65 + load * 0.5), now, 0.05);
    const cut = voice.cut[0] + (voice.cut[1] - voice.cut[0]) * Math.min(1, revs * 0.65 + load * 0.38);
    e.filter.frequency.setTargetAtTime(cut, now, 0.045);
    e.raspFilter.frequency.setTargetAtTime(voice.rasp[0] + (voice.rasp[1] - voice.rasp[0]) * revs, now, 0.05);
    e.raspGain.gain.setTargetAtTime(voice.rasp[2] * (0.18 + load * 0.82) * (0.4 + revs * 0.6) * this.running, now, 0.045);

    this.turbo!.osc.frequency.setTargetAtTime(1600 + revs * 4600, now, 0.12);
    const turboThreshold = voice === VOICES.diesel ? 0.22 : 0.38;
    this.turbo!.gain.gain.setTargetAtTime(voice.turbo * load * Math.max(0, revs - turboThreshold) * this.running, now, load ? 0.22 : 0.04);
    this.wind!.gain.gain.setTargetAtTime(Math.min(0.35, (car.speed / 90) ** 2 * 0.4) * this.running, now, 0.1);
    this.wind!.filter.frequency.setTargetAtTime(300 + car.speed * 14, now, 0.1);
    const skid = Math.max(...car.wheels.map(w => w.contact ? w.skid : 0)), flat = car.flats && car.speed > 3 ? 0.18 : 0;
    this.scrub!.gain.gain.setTargetAtTime(Math.min(0.4, skid * 0.34 + flat) * this.running, now, 0.05);
    this.scrub!.filter.frequency.setTargetAtTime(flat ? 420 : 1100 + skid * 900, now, 0.05);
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
  /** A two-note car horn while held. */
  horn(on: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (!this.hornGain) {
      const gain = this.hornGain = ctx.createGain(), filter = ctx.createBiquadFilter();
      gain.gain.value = 0; filter.type = "lowpass"; filter.frequency.value = 2400;
      for (const f of [392, 494]) { const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = f; o.connect(filter); o.start(); }
      filter.connect(gain).connect(this.master);
    }
    this.hornGain.gain.setTargetAtTime(on ? 0.16 : 0, ctx.currentTime, 0.012);
  }
  shift() { this.burst(0.05, 1800, 0.08, "bandpass"); }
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
