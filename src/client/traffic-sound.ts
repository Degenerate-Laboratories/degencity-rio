// The traffic heard from the street, synthesised on the shared context: an engine voice for each of the nearest eight
// cars, and a bed of road noise that rises with how much traffic is moving round the listener.
// ponytail: oscillator engines and a noise bed. Swap in recorded loops by type once licensed recordings are chosen.
import { cityOutput, unlockAudio } from "./audio-context";
import type { TrafficCar } from "../world/traffic";
import type { BodyType } from "../world/traffic-fleet";

type ConvoyVehicle = { position: { x: number; y: number; z: number }; visible: boolean };
export type MixConvoy = (
  vehicles: readonly ConvoyVehicle[],
  flanks: readonly { bike: ConvoyVehicle; rider: { health: number } }[],
  speed: number,
) => void;
type Motor = Pick<TrafficCar, "x" | "y" | "z" | "type" | "speed"> & { role?: "pickup" | "escort" | "passing" };
type Listener = { x: number; z: number; yaw: number };
/** Idle and top-of-gear fundamental in Hz, the speed one gear spans in m/s, the low-pass ceiling under full load and the level of a buzzy second harmonic. */
type Engine = readonly [idle: number, top: number, span: number, ceiling: number, buzz: number];
const hatch: Engine = [32, 150, 9, 1800, 0], sedan: Engine = [28, 130, 10, 1800, 0], diesel: Engine = [18, 70, 7, 1100, 0];
const pickup: Engine = [37, 94, 8, 920, 0.1];
const lorry: Engine = [16, 60, 6, 1000, 0], bike: Engine = [45, 190, 6, 1800, 0.45], supercar: Engine = [40, 260, 14, 1800, 0];
// Every other kind is one of the supercars.
const engines: Partial<Record<BodyType, Engine>> = { hatch, sedan, viatura: sedan, cunha: sedan, van: diesel, bus: diesel, blindado: diesel, bike, cavalo: lorry, carreta: lorry, bau: lorry, bombeiro: lorry, tanque: lorry };
const engineFor = (car: Motor) => car.role === "pickup" ? pickup : engines[car.type] ?? supercar;
const voices = 8, reach = 60, bedReach = 150, steal = 0.25;
/** Levels: one engine voice at the listener, the tyre roll at 20 m/s, and the bed per unit of the square-root traffic sum. */
const engineLevel = 0.05, rollLevel = 2, bedLevel = 0.04;

export function createTrafficSound() {
  // G8 hides ordinary traffic. Use the same pool, giving the two approaching
  // bikes room by voicing only the front pair of the six bikes in formation.
  const formation: Motor[] = [], mounts = new WeakMap<ConvoyVehicle, Motor>();
  function follow(vehicle: ConvoyVehicle, type: BodyType, role: Motor["role"], speed: number) {
    if (!vehicle.visible) return;
    let motor = mounts.get(vehicle);
    if (!motor) {
      motor = { x: 0, y: 0, z: 0, speed, type, role };
      mounts.set(vehicle, motor);
    }
    const p = vehicle.position;
    motor.x = p.x; motor.y = p.y; motor.z = p.z; motor.speed = speed;
    formation.push(motor);
  }
  const convoy: MixConvoy = (vehicles, flanks, speed) => {
    formation.length = 0;
    for (let i = 0; i < Math.min(5, vehicles.length); i++) {
      follow(vehicles[i], i < 3 ? "van" : "bike", i === 1 ? "pickup" : "escort", speed);
    }
    for (const { bike, rider } of flanks) if (rider.health > 0) follow(bike, "bike", "passing", speed);
  };
  const ctx = unlockAudio(), master = ctx.createGain();
  master.gain.value = 0;
  master.connect(cityOutput("ambience"));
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
    return { saw, sub, buzz, buzzMix, lowpass, engine, roll, pan, car: undefined as Motor | undefined, free: 0, detune: 1,
      last: { x: 0, y: 0, z: 0, speed: 0, load: 0.3 } };
  });

  let pick = 0, bedTarget = 0, aboard = false;

  return {
    convoy,
    /** Each frame: the cars traffic.near returns round the listener (150 m), where the listener is and which way it faces. Returns the voices in use. */
    update(dt: number, traffic: readonly TrafficCar[], listener: Listener, muted: boolean, duck = false) {
      // Each frame consumes one formation. Pause, dismount and retry drop it
      // automatically, even if the last pickup object still exists in the scene.
      const inConvoy = formation.length > 0, leaving = aboard && !inConvoy;
      if (inConvoy !== aboard) { pick = 0; aboard = inConvoy; }
      const cars: readonly Motor[] = aboard ? formation : traffic;
      const now = ctx.currentTime, far = (c: Motor) => Math.hypot(c.x - listener.x, c.z - listener.z);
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
          v.last.speed = car.speed; v.last.load = 0.3;
          v.last.x = car.x; v.last.y = car.y; v.last.z = car.z;
          const [, , , , buzz] = engineFor(car);
          v.buzzMix.gain.setValueAtTime(buzz, now);
        }
        let sum = 0;
        for (const c of cars) if (c.speed > 0.4 && far(c) < bedReach) sum += c.speed / 12;
        const target = bedLevel * Math.sqrt(sum);
        // Release road noise quickly at dismount, even with no street traffic.
        if (target !== bedTarget || leaving) bed.gain.setTargetAtTime(target, now, leaving ? 0.08 : aboard ? 0.22 : 0.8);
        bedTarget = target;
      }
      formation.length = 0;
      const rx = Math.cos(listener.yaw), rz = Math.sin(listener.yaw);
      let used = 0;
      for (const v of pool) {
        const car = v.car;
        if (!car) continue;
        used++;
        const onboard = car.role === "pickup", passing = car.role === "passing";
        const [idle, top, span, ceiling] = engineFor(car), last = v.last;
        // Biel keeps a steady pace through the climb. The engine works harder
        // on the grade, and the overtaking bikes rev as they close the gap.
        const speed = passing && dt ? Math.min(18, Math.hypot(car.x - last.x, car.z - last.z) / dt) : car.speed;
        const grade = onboard && dt && speed > 1 ? (car.y - last.y) / (speed * dt) : 0;
        const accel = dt ? (speed - last.speed) / dt : 0;
        last.load += (Math.max(0, Math.min(1, 0.3 + accel / 3 + grade * 3)) - last.load) * Math.min(1, dt * 4);
        last.speed = speed; last.x = car.x; last.y = car.y; last.z = car.z;
        // Revs climb through each gear's span of speed and drop back on the shift.
        const gear = Math.floor(speed / span), through = speed / span - gear;
        const f = idle + (top - idle) * (gear ? 0.45 + 0.55 * through : through);
        const dx = car.x - listener.x, dz = car.z - listener.z, d = Math.hypot(dx, dz);
        const level = d < reach ? 1 / (1 + (d / 8) ** 1.4) : 0, side = d < 1 ? 0 : Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d));
        const fj = f * v.detune * (car.role ? 1 + last.load * 0.08 + 0.017 * Math.sin(now * 5 * v.detune) : 1);
        const engineGain = onboard ? 1.25 : passing ? 1.15 : car.role ? 0.4 : 1;
        const tyreGain = onboard ? 0.28 : car.role ? 0.1 : 1;
        v.saw.frequency.setTargetAtTime(fj, now, 0.06); v.sub.frequency.setTargetAtTime(fj / 2, now, 0.06); v.buzz.frequency.setTargetAtTime(fj * 2, now, 0.06);
        v.lowpass.frequency.setTargetAtTime(500 + (ceiling - 500) * last.load, now, 0.08);
        v.engine.gain.setTargetAtTime(engineLevel * engineGain * level * (0.5 + 0.5 * last.load), now, 0.05);
        v.roll.gain.setTargetAtTime(rollLevel * tyreGain * level * Math.min(4, (speed / 20) ** 2), now, 0.05);
        v.pan.pan.setTargetAtTime(onboard ? 0 : side, now, 0.05);
      }
      return { voices: used, bed: bedTarget };
    },
    dispose() {
      for (const s of sources) s.stop();
      master.disconnect();
    },
  };
}
