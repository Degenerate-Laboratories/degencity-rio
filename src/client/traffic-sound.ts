// The traffic heard from the street, synthesised on the shared context: an engine voice for each of the nearest eight
// cars, and a bed of road noise that rises with how much traffic is moving round the listener.
// ponytail: oscillator engines and a noise bed. Swap in recorded loops by type once licensed recordings are chosen.
import { cityOutput, unlockAudio } from "./audio-context";
import type { TrafficCar } from "../world/traffic";
import type { BodyType } from "../world/traffic-fleet";

type Listener = { x: number; z: number; yaw: number };
/** Idle and top-of-gear fundamental in Hz, the speed one gear spans in m/s, the low-pass ceiling under full load and the level of a buzzy second harmonic. */
type Engine = readonly [idle: number, top: number, span: number, ceiling: number, buzz: number];
const hatch: Engine = [32, 150, 9, 1800, 0], sedan: Engine = [28, 130, 10, 1800, 0], diesel: Engine = [18, 70, 7, 1100, 0];
const lorry: Engine = [16, 60, 6, 1000, 0], bike: Engine = [45, 190, 6, 1800, 0.45], supercar: Engine = [40, 260, 14, 1800, 0];
// Every other kind is one of the supercars.
const engines: Partial<Record<BodyType, Engine>> = { hatch, sedan, viatura: sedan, cunha: sedan, van: diesel, bus: diesel, blindado: diesel, bike, cavalo: lorry, carreta: lorry, bau: lorry, bombeiro: lorry, tanque: lorry };
const voices = 8, reach = 60, bedReach = 150, steal = 0.25;
/** Levels: one engine voice at the listener, the tyre roll at 20 m/s, and the bed per unit of the square-root traffic sum. */
const engineLevel = 0.05, rollLevel = 2, bedLevel = 0.04;

export function createTrafficSound() {
  const ctx = unlockAudio(), master = ctx.createGain();
  master.gain.value = 0;
  master.connect(cityOutput());
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const loop = () => { const source = ctx.createBufferSource(); source.buffer = noise; source.loop = true; source.start(0, Math.random() * 2); return source; };
  const filter = (type: BiquadFilterType, frequency: number, q: number) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; return f; };
  const sources: AudioScheduledSourceNode[] = [];

  // The bed: one noise loop split into a low rumble and a band of tyre hiss, both under one level.
  const bedNoise = loop(), bed = ctx.createGain(), low = filter("lowpass", 220, 0.7), band = filter("bandpass", 900, 0.9), bandMix = ctx.createGain();
  bed.gain.value = 0; bandMix.gain.value = 0.35;
  bedNoise.connect(low).connect(bed); bedNoise.connect(band).connect(bandMix).connect(bed); bed.connect(master);
  sources.push(bedNoise);

  // Each voice: a sawtooth fundamental, a square an octave down and a buzz an octave up through a low-pass, plus a noise band for the tyres.
  const pool = Array.from({ length: voices }, () => {
    const saw = ctx.createOscillator(), sub = ctx.createOscillator(), buzz = ctx.createOscillator(), buzzMix = ctx.createGain(), subMix = ctx.createGain();
    const lowpass = filter("lowpass", 500, 1), engine = ctx.createGain(), roll = ctx.createGain(), tyres = loop(), pan = ctx.createStereoPanner();
    saw.type = "sawtooth"; sub.type = "square"; buzz.type = "sawtooth"; subMix.gain.value = 0.6; buzzMix.gain.value = 0; engine.gain.value = 0; roll.gain.value = 0;
    saw.connect(lowpass); sub.connect(subMix).connect(lowpass); buzz.connect(buzzMix).connect(lowpass); lowpass.connect(engine).connect(pan);
    tyres.connect(filter("bandpass", 600, 0.8)).connect(roll).connect(pan); pan.connect(master);
    for (const o of [saw, sub, buzz]) o.start();
    sources.push(saw, sub, buzz, tyres);
    return { saw, sub, buzz, buzzMix, lowpass, engine, roll, pan, car: undefined as TrafficCar | undefined, free: 0, detune: 1 };
  });
  /** The last speed and smoothed load of each voiced car, for its acceleration. */
  const seen = new WeakMap<TrafficCar, { v: number; load: number }>();
  let pick = 0, bedTarget = 0;

  return {
    /** Each frame: the cars traffic.near returns round the listener (150 m), where the listener is and which way it faces. Returns the voices in use. */
    update(dt: number, cars: readonly TrafficCar[], listener: Listener, muted: boolean, duck = false) {
      const now = ctx.currentTime, far = (c: TrafficCar) => Math.hypot(c.x - listener.x, c.z - listener.z);
      master.gain.setTargetAtTime(muted ? 0 : duck ? 0.3 : 1, now, 0.1);   // duck: someone is talking
      // At 10 Hz: the nearest eight within reach keep or take a voice; a voice whose car left fades out before reuse.
      if ((pick -= dt) <= 0) {
        pick = 0.1;
        const chosen = cars.filter(c => far(c) < reach).sort((a, b) => far(a) - far(b)).slice(0, voices);
        for (const v of pool) if (v.car && !chosen.includes(v.car)) { v.car = undefined; v.free = now + steal; v.engine.gain.setTargetAtTime(0, now, steal / 3); v.roll.gain.setTargetAtTime(0, now, steal / 3); }
        for (const car of chosen) {
          if (pool.some(v => v.car === car)) continue;
          const v = pool.find(p => !p.car && p.free <= now);
          if (!v) break;
          v.car = car;
          // Per-car pitch jitter: ±5% so two cars of the same type passing don't sound like clones.
          v.detune = 1 + (Math.random() * 2 - 1) * 0.05;
          if (!seen.has(car)) seen.set(car, { v: car.speed, load: 0.3 });
          const [, , , , buzz] = engines[car.type] ?? supercar;
          v.buzzMix.gain.setValueAtTime(buzz, now);
        }
        let sum = 0;
        for (const c of cars) if (c.speed > 0.4 && far(c) < bedReach) sum += c.speed / 12;
        bedTarget = bedLevel * Math.sqrt(sum);
      }
      bed.gain.setTargetAtTime(bedTarget, now, 0.8);
      const rx = Math.cos(listener.yaw), rz = Math.sin(listener.yaw);
      let used = 0;
      for (const v of pool) {
        const car = v.car;
        if (!car) continue;
        used++;
        const [idle, top, span, ceiling] = engines[car.type] ?? supercar, last = seen.get(car)!;
        // Load from acceleration, smoothed: 0.3 cruising, up to 1 pulling away, down to 0 lifting off.
        const accel = dt ? (car.speed - last.v) / dt : 0;
        last.load += (Math.max(0, Math.min(1, 0.3 + accel / 3)) - last.load) * Math.min(1, dt * 4);
        last.v = car.speed;
        // Revs climb through each gear's span of speed and drop back on the shift.
        const gear = Math.floor(car.speed / span), through = car.speed / span - gear;
        const f = idle + (top - idle) * (gear ? 0.45 + 0.55 * through : through);
        const dx = car.x - listener.x, dz = car.z - listener.z, d = Math.hypot(dx, dz);
        const level = d < reach ? 1 / (1 + (d / 8) ** 1.4) : 0, side = d < 1 ? 0 : Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d));
        const fj = f * v.detune;
        v.saw.frequency.setTargetAtTime(fj, now, 0.06); v.sub.frequency.setTargetAtTime(fj / 2, now, 0.06); v.buzz.frequency.setTargetAtTime(fj * 2, now, 0.06);
        v.lowpass.frequency.setTargetAtTime(500 + (ceiling - 500) * last.load, now, 0.08);
        v.engine.gain.setTargetAtTime(engineLevel * level * (0.5 + 0.5 * last.load), now, 0.05);
        v.roll.gain.setTargetAtTime(rollLevel * level * Math.min(4, (car.speed / 20) ** 2), now, 0.05);
        v.pan.pan.setTargetAtTime(side, now, 0.05);
      }
      return { voices: used, bed: bedTarget };
    },
    dispose() {
      for (const s of sources) s.stop();
      master.disconnect();
    },
  };
}
