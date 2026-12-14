// Sound for the gym: sampled pistol and foley layered with a synthesised punch, spatialised world sounds,
// one generated court reverb and a master compressor so the shot stays loud without clipping.
import { assetPaths, assetUrl } from "./assets";
import type { Surface } from "./court";
import type { V3 } from "./sim";

const impactSet: Record<Surface, string> = {
  concrete: "impact_generic_light", plaster: "impact_generic_light", tile: "impact_generic_light", brick: "impact_generic_light",
  wood: "impact_wood_light", metal: "impact_metal_light", body: "impact_soft_medium",
};

export class GymAudio {
  private readonly ctx = new AudioContext({ latencyHint: "interactive" });
  private readonly master = this.ctx.createGain();
  private readonly muffle = this.ctx.createBiquadFilter();
  private readonly reverb = this.ctx.createConvolver();
  private readonly sets = new Map<string, AudioBuffer[]>();
  private readonly noise: AudioBuffer;
  private readonly opponentVoices = new Float64Array(4);

  private readonly releaseMix?: () => void;
  constructor(bindVolume?: (node: GainNode) => () => void) {
    const { ctx } = this, compressor = ctx.createDynamicsCompressor(), wet = ctx.createGain();
    Object.assign(compressor.threshold, { value: -14 }); compressor.knee.value = 10; compressor.ratio.value = 4;
    compressor.attack.value = 0.003; compressor.release.value = 0.15;
    this.muffle.type = "lowpass"; this.muffle.frequency.value = 20000;
    this.master.gain.value = 0.8;
    this.master.connect(this.muffle).connect(compressor);
    const level = ctx.createGain();
    this.releaseMix = bindVolume?.(level);
    compressor.connect(level).connect(ctx.destination);
    // A short open-court tail: decaying noise with the highs rolling off first.
    const seconds = 1.5, tail = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = tail.getChannelData(channel);
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        low += ((Math.random() * 2 - 1) - low) * (0.75 - 0.6 * t);
        data[i] = low * (1 - t) ** 3.2 * (i < 400 ? i / 400 : 1);
      }
    }
    this.reverb.buffer = tail;
    wet.gain.value = 0.4;
    this.reverb.connect(wet).connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
    const noise = this.noise.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
  }

  async load() {
    await Promise.all(assetPaths("audio/").map(async path => {
      const buffer = await this.ctx.decodeAudioData(await (await fetch(assetUrl(path))).arrayBuffer());
      const set = path.slice(6).replace(/(_\d+)?\.ogg$/, "");
      this.sets.set(set, [...(this.sets.get(set) ?? []), buffer]);
    }));
  }

  resume() { void this.ctx.resume(); }
  get audible() { return this.master.gain.value > 0; }
  set volume(value: number) { this.master.gain.value = value; }
  /** 0 is clear and 1 is the muffled hearing of a downed player. */
  set dull(amount: number) { this.muffle.frequency.setTargetAtTime(20000 * (1 - amount) + 500 * amount, this.ctx.currentTime, 0.08); }

  listen(at: V3, forward: V3, up: V3) {
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = at.x; l.positionY.value = at.y; l.positionZ.value = at.z;
      l.forwardX.value = forward.x; l.forwardY.value = forward.y; l.forwardZ.value = forward.z;
      l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z;
    }
  }

  private out(volume: number, at?: V3, send = 0) {
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    let tail: AudioNode = gain;
    if (at) {
      const panner = new PannerNode(this.ctx, { panningModel: "HRTF", distanceModel: "inverse", refDistance: 4, rolloffFactor: 1.1, maxDistance: 400, positionX: at.x, positionY: at.y, positionZ: at.z });
      gain.connect(panner);
      tail = panner;
    }
    tail.connect(this.master);
    if (send) { const wet = this.ctx.createGain(); wet.gain.value = send; tail.connect(wet).connect(this.reverb); }
    return gain;
  }

  play(set: string, volume = 1, at?: V3, send = 0, pitch = 1, spread = 0.06, delay = 0) {
    const buffers = this.sets.get(set);
    if (!buffers) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffers[Math.floor(Math.random() * buffers.length)];
    source.playbackRate.value = pitch * (1 + (Math.random() * 2 - 1) * spread);
    source.connect(this.out(volume, at, send));
    source.start(this.ctx.currentTime + delay);
  }

  /** Body of the shot: a pitch-dropping thump, a bright crack and the slide's mechanical clack. */
  private punch(volume: number, at?: V3) {
    const { ctx } = this, now = ctx.currentTime, out = this.out(volume, at, 0.3), tone = 1 + (Math.random() * 2 - 1) * 0.04;
    const burst = (type: BiquadFilterType, from: number, to: number, length: number, level: number, delay = 0) => {
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), t = now + delay;
      source.buffer = this.noise; filter.type = type;
      filter.frequency.setValueAtTime(from * tone, t); filter.frequency.exponentialRampToValueAtTime(to * tone, t + length);
      gain.gain.setValueAtTime(level, t); gain.gain.exponentialRampToValueAtTime(0.001, t + length);
      source.connect(filter).connect(gain).connect(out);
      source.start(t, Math.random() * 0.1, length + 0.02);
    };
    burst("highpass", 3000, 3000, 0.025, 0.9);
    burst("bandpass", 2100, 735, 0.25, 0.7);
    burst("bandpass", 3200, 2600, 0.03, 0.35, 0.035);
    const thump = ctx.createOscillator(), level = ctx.createGain();
    thump.frequency.setValueAtTime(396 * tone, now); thump.frequency.exponentialRampToValueAtTime(81 * tone, now + 0.12);
    level.gain.setValueAtTime(1, now); level.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thump.connect(level).connect(out);
    thump.start(now); thump.stop(now + 0.15);
  }

  playerShot(tone = 1) {
    this.play("p226_player_near", 0.95, undefined, 0.4, tone, 0.04);
    this.punch(0.35);
  }
  /** The same report heard from blocks away: the city's own (world) shot, quiet and with a long reverb tail so it
   *  rings off the buildings. Pair it with a high `dull` on the engine for the muffled, distant character. */
  far(tone = 1, gain = 0.5, send = 0.85) {
    this.play("p226_world", gain, undefined, send, tone, 0.05);
    this.punch(gain * 0.45);
  }
  rifleShot() {
    this.play("p226_player_near", .92, undefined, .45, .73, .025);
    this.play("p226_world", .66, undefined, .62, .58, .025, .035);
    this.punch(.72);
  }
  bolt() { this.play("pistol_slide", .64, undefined, .07, .78, .02); }
  blast(at: V3) {
    this.play("p226_world", 1.4, at, 0.75, 0.5, 0.02);
    this.punch(0.95, at);
  }
  swing() { this.play("impact_generic_light", 0.32, undefined, 0.08, 1.35, 0.06); }
  opponentShot(at: V3) {
    const now = this.ctx.currentTime;
    const voice = this.opponentVoices.findIndex(end => end <= now);
    if (voice < 0) return;
    this.opponentVoices[voice] = now + 1;
    this.play("p226_world", 1.1, at, 0.5, 1, 0.05);
    this.punch(0.5, at);
  }
  impact(surface: Surface, at: V3) { this.play(impactSet[surface], surface === "body" ? 0.9 : 0.7, at, 0.2); }
  footstep(surface: Surface, loud: number, at?: V3) {
    this.play(surface === "wood" ? "footstep_wood" : "footstep_concrete", loud * (at ? 1.4 : 0.6), at, 0.12, surface === "tile" ? 1.12 : 1, 0.08);
  }
  reload(empty: boolean, duration: number) {
    this.play("pistol_magout", 0.7, undefined, 0.1, 1, 0.03, duration * 0.18);
    this.play("pistol_magin", 0.8, undefined, 0.1, 1, 0.03, duration * 0.68);
    if (empty) this.play("pistol_slide", 0.8, undefined, 0.1, 1, 0.03, duration * 0.86);
  }
  dry() { this.play("pistol_dry", 0.7); }
  hitConfirm(kill: boolean, head: boolean) {
    this.play("tick", kill ? 0.55 : 0.4, undefined, 0, head ? 1.5 : 1.1, 0);
    if (kill) this.play("impact_punch_medium", 0.5, undefined, 0.15, 0.7);
  }
  hurt() { this.play("impact_punch_medium", 0.8, undefined, 0, 0.9); }
  land(speed: number) { this.play("footstep_concrete", Math.min(1, speed / 7), undefined, 0.1, 0.8); }

  /** A casing ringing off the ground: two decaying partials. */
  clink(at: V3, speed: number) {
    const { ctx } = this, now = ctx.currentTime, out = this.out(Math.min(0.22, speed * 0.06), at, 0.25);
    for (const [hz, length] of [[5200 + Math.random() * 1400, 0.09], [8300 + Math.random() * 900, 0.05]]) {
      const tone = ctx.createOscillator(), level = ctx.createGain();
      tone.frequency.value = hz;
      level.gain.setValueAtTime(1, now); level.gain.exponentialRampToValueAtTime(0.001, now + length);
      tone.connect(level).connect(out);
      tone.start(now); tone.stop(now + length);
    }
  }

  /** A round passing the player's head. */
  whiz(at: V3) {
    const { ctx } = this, now = ctx.currentTime, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = this.noise; filter.type = "bandpass"; filter.Q.value = 6;
    filter.frequency.setValueAtTime(3400, now); filter.frequency.exponentialRampToValueAtTime(700, now + 0.16);
    gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(0.9, now + 0.03); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    source.connect(filter).connect(gain).connect(this.out(0.6, at));
    source.start(now, 0, 0.2);
  }

  dispose() { this.releaseMix?.(); void this.ctx.close(); }
}
