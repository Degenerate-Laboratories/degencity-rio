// The street's own sounds, synthesised in the page: responders' sirens, other drivers' horns, the police helicopter's
// rotor and door gun, explosions, people shouting, and cash picked up. Each is placed by distance and side from the camera.
// Shouts play recorded lines bundled with the game (public/sound/voice/manifest.json, filled by E9); never the
// browser's speech synthesis. Until a line is recorded, that shout is silent.
// ponytail: synthesised sirens. Swap in recorded loops once some are licensed.
import { cityOutput, unlockAudio } from "./audio-context";
import type { Bark } from "../drive/street";

type Spot = { x: number; z: number };
export type Shout = "near" | "hit" | "gun" | "cop" | Bark;
/** Who is shouting: someone on the sand, anyone else on the street, or an officer. */
export type ShoutGroup = "beach" | "street" | "police";
/** The lines to record (E9), by shout. */
export const lines: Record<Shout, string[]> = {
  near: ["Ei!", "Cuidado!", "Tá maluco?", "Olha o carro!", "Devagar!", "Opa!"],
  hit: ["Ai!", "Socorro!", "Me ajuda!", "Ai, minha perna!"],
  gun: ["Ele tá armado!", "Corre!", "Socorro!", "Abaixa!", "Sai daí!"],
  cop: ["Parado!", "Mão na cabeça!", "Larga a arma!", "Polícia! Parado!"],
  run: ["Corre, corre!", "Sai da frente!", "Vai, vai!", "Tão atirando!"],
  hide: ["Abaixa atrás do carro!", "Se esconde!", "Aqui, atrás!"],
  cower: ["Meu Deus…", "Não, não, não…", "Pelo amor de Deus!"],
  beg: ["Calma, calma!", "Não atira!", "Tô com as mãos pra cima!", "Não fiz nada!"],
  film: ["Tá gravando?", "Filma, filma!", "Olha isso!", "Vai viralizar…"],
  body: ["Chama a ambulância!", "Tem gente caída!", "Ele não tá respirando!"],
};
/** Lines a group says in place of the street's own. */
export const groupLines: Record<ShoutGroup, Partial<Record<Shout, string[]>>> = {
  street: {},
  beach: {
    run: ["Sai da areia!", "Corre pro calçadão!", "Larga a cadeira e corre!"],
    hide: ["Atrás do quiosque!", "Abaixa na areia!"],
    cower: ["Ai, meu Deus, meu Deus…", "Socorro, gente!"],
    beg: ["Calma, moço!", "Tô só tomando sol!", "Não atira!"],
    film: ["Filma daqui!", "Gente, olha isso!"],
    body: ["Salva-vidas! Alguém!", "Tem um cara caído na areia!"],
  },
  police: {
    body: ["Civil ferido!", "Manda o resgate!"],
    run: ["Cerca ele!", "Vai pela esquerda!"],
  },
};
/** Siren characters: base pitch, sweep and sweep rate for a patrol car's wail, the armoured unit's yelp and the fire engine's two-tone. */
const sirenVoice: Record<string, [number, number, number, OscillatorType]> = {
  viatura: [960, 380, 0.32, "sine"], blindado: [900, 320, 3.2, "sine"], bombeiro: [640, 110, 0.85, "square"], tanque: [0, 0, 0, "sine"],
};

export function createCitySound() {
  let ctx: AudioContext | undefined, master: GainNode | undefined, noise: AudioBuffer | undefined;
  let listener = { x: 0, z: 0, yaw: 0 }, lastShout = 0;
  const sirens: { osc: OscillatorNode; lfo: OscillatorNode; depth: GainNode; gain: GainNode; pan: StereoPannerNode; type: string }[] = [];
  let rotor: { gain: GainNode; pan: StereoPannerNode } | undefined;
  // The takeover party's soundsystem: a kick-and-bass loop scheduled a beat ahead and placed like the sirens are.
  let party: { at: Spot; gain: GainNode; pan: StereoPannerNode; next: number; step: number } | undefined;
  const STEP_TIME = 60 / 96 / 4;
  // Recorded shouts by group and kind, decoded once the manifest has loaded: {"street":{"gun":["street-gun-1.ogg"]}}.
  const recorded: Partial<Record<ShoutGroup, Partial<Record<Shout, AudioBuffer[]>>>> = {};
  async function loadVoices(c: AudioContext) {
    const base = new URL("./sound/voice/", document.baseURI);
    type Manifest = Record<string, Record<string, string[]>>;
    const manifest: Manifest = await fetch(new URL("manifest.json", base)).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    for (const [group, kinds] of Object.entries(manifest)) for (const [kind, files] of Object.entries(kinds)) {
      const buffers = await Promise.all(files.map(f => fetch(new URL(f, base)).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).catch(() => undefined)));
      ((recorded[group as ShoutGroup] ??= {})[kind as Shout] = buffers.filter((b): b is AudioBuffer => !!b));
    }
  }

  /** Gain and stereo side for a sound at a point. */
  function place(at: Spot, reach: number) {
    const dx = at.x - listener.x, dz = at.z - listener.z, far = Math.hypot(dx, dz);
    const rx = Math.cos(listener.yaw), rz = Math.sin(listener.yaw);
    return { level: Math.max(0, 1 - far / reach) ** 1.6, side: far < 1 ? 0 : Math.max(-1, Math.min(1, (dx * rx + dz * rz) / far)) };
  }
  function burst(at: Spot, reach: number, duration: number, frequency: number, volume: number, type: BiquadFilterType = "lowpass", when = 0) {
    if (!ctx || !master || !noise) return;
    const { level, side } = place(at, reach);
    if (level < 0.01) return;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner(), now = ctx.currentTime + when;
    source.buffer = noise; filter.type = type; filter.frequency.value = frequency; pan.pan.value = side;
    gain.gain.setValueAtTime(volume * level, now); gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter).connect(gain).connect(pan).connect(master);
    source.start(now, Math.random()); source.stop(now + duration);
  }

  return {
    muted: false,
    /** On the Play gesture, as browsers require. */
    start() {
      if (ctx) return;
      ctx = unlockAudio(); master = ctx.createGain(); master.gain.value = 0.7; master.connect(cityOutput());
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for (let i = 0; i < 4; i++) {
        const osc = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain(), gain = ctx.createGain(), pan = ctx.createStereoPanner(), filter = ctx.createBiquadFilter();
        filter.type = "lowpass"; filter.frequency.value = 2600; gain.gain.value = 0;
        lfo.connect(depth).connect(osc.frequency); osc.connect(filter).connect(gain).connect(pan).connect(master);
        osc.start(); lfo.start();
        sirens.push({ osc, lfo, depth, gain, pan, type: "" });
      }
      // Rotor: low noise chopped by a square wave at blade-pass rate.
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), chop = ctx.createGain(), blade = ctx.createOscillator(), bladeDepth = ctx.createGain(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
      source.buffer = noise; source.loop = true; filter.type = "lowpass"; filter.frequency.value = 320;
      chop.gain.value = 0.55; blade.type = "square"; blade.frequency.value = 17; bladeDepth.gain.value = 0.45;
      blade.connect(bladeDepth).connect(chop.gain); gain.gain.value = 0;
      source.connect(filter).connect(chop).connect(gain).connect(pan).connect(master);
      source.start(); blade.start();
      rotor = { gain, pan };
      void loadVoices(ctx);
    },
    /** Each frame: where the camera is and which way it faces. */
    listen(x: number, z: number, yaw: number) {
      listener = { x, z, yaw };
      if (master && ctx) master.gain.setTargetAtTime(this.muted ? 0 : 0.7, ctx.currentTime, 0.05);
    },
    /** Each frame: the responders on a call. The nearest four that carry a siren sound it. */
    sirens(units: readonly (Spot & { type: string })[]) {
      if (!ctx) return;
      const now = ctx.currentTime;
      const loud = units.filter(u => sirenVoice[u.type]?.[0]).sort((a, b) => Math.hypot(a.x - listener.x, a.z - listener.z) - Math.hypot(b.x - listener.x, b.z - listener.z));
      sirens.forEach((voice, i) => {
        const unit = loud[i];
        if (!unit) { voice.gain.gain.setTargetAtTime(0, now, 0.2); return; }
        const [base, sweep, rate, shape] = sirenVoice[unit.type], { level, side } = place(unit, 320);
        if (voice.type !== unit.type) {
          voice.type = unit.type; voice.osc.type = shape; voice.osc.frequency.value = base;
          voice.lfo.type = unit.type === "bombeiro" ? "square" : "triangle"; voice.lfo.frequency.value = rate * (0.95 + i * 0.04); voice.depth.gain.value = sweep;
        }
        voice.gain.gain.setTargetAtTime(0.11 * level, now, 0.1);
        voice.pan.pan.setTargetAtTime(side, now, 0.1);
      });
    },
    /** Each frame: the helicopter, or nothing. */
    rotor(at?: Spot) {
      if (!ctx || !rotor) return;
      const { level, side } = at ? place(at, 420) : { level: 0, side: 0 };
      rotor.gain.gain.setTargetAtTime(0.55 * Math.sqrt(level), ctx.currentTime, 0.2);
      rotor.pan.pan.setTargetAtTime(side, ctx.currentTime, 0.2);
    },
    /** Each frame: the soundsystem at the takeover party, or nothing. The loop is four kick drums, off-beat hats
     *  and a two-note bass, scheduled one step ahead, so placement follows the listener like everything else. */
    party(at?: Spot) {
      if (!ctx || !master) return;
      const now = ctx.currentTime;
      if (!party) {
        const gain = ctx.createGain(), pan = ctx.createStereoPanner(), bass = ctx.createGain();
        bass.gain.value = 0.8; bass.connect(gain); gain.connect(pan).connect(master);
        party = { at: { x: 0, z: 0 }, gain, pan, next: now, step: 0 };
      }
      if (!at) { party.gain.gain.setTargetAtTime(0, now, 0.3); return; }
      party.at = at;
      const { level, side } = place(at, 120);
      party.gain.gain.setTargetAtTime(this.muted ? 0 : 0.42 * level, now, 0.2);
      party.pan.pan.setTargetAtTime(side, now, 0.2);
      // Schedule every 16th up to a quarter second ahead, whatever the frame rate did.
      while (party.next < now + 0.25) {
        const when = Math.max(party.next, now + 0.02), step = party.step % 16, t = party.next;
        party.next += STEP_TIME; party.step++;
        if (level < 0.02) continue;
        if (step % 4 === 0) {
          // Kick: a sine that drops an octave and dies.
          const o = ctx.createOscillator(), gain = ctx.createGain();
          o.frequency.setValueAtTime(150, when); o.frequency.exponentialRampToValueAtTime(48, when + 0.12);
          gain.gain.setValueAtTime(0.9, when); gain.gain.exponentialRampToValueAtTime(0.001, when + 0.24);
          o.connect(gain).connect(party.gain); o.start(when); o.stop(when + 0.26);
        }
        if (step % 4 === 2 && noise) {
          const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
          filter.type = "highpass"; filter.frequency.value = 6000;
          gain.gain.setValueAtTime(0.16, when); gain.gain.exponentialRampToValueAtTime(0.001, when + 0.07);
          source.buffer = noise; source.connect(filter).connect(gain).connect(party.gain);
          source.start(when, Math.random()); source.stop(when + 0.08);
        }
        if (step % 8 === 0 || step % 16 === 6) {
          // Bass: one note a bar, answering six steps in.
          const o = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
          o.type = "sawtooth"; o.frequency.value = step === 0 ? 55 : 65.4;
          filter.type = "lowpass"; filter.frequency.value = 320;
          gain.gain.setValueAtTime(0.001, when); gain.gain.linearRampToValueAtTime(0.22, when + 0.05);
          gain.gain.setTargetAtTime(0.001, when + STEP_TIME * 5, 0.1);
          o.connect(filter).connect(gain).connect(party.gain); o.start(when); o.stop(when + STEP_TIME * 8);
        }
      }
    },
    honk(at: Spot, long = false) {
      if (!ctx || !master) return;
      const { level, side } = place(at, 140);
      if (level < 0.02) return;
      const now = ctx.currentTime, gain = ctx.createGain(), pan = ctx.createStereoPanner(), filter = ctx.createBiquadFilter(), span = long ? 0.9 : 0.28;
      filter.type = "lowpass"; filter.frequency.value = 2000; pan.pan.value = side;
      gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(0.13 * level, now + 0.02);
      gain.gain.setValueAtTime(0.13 * level, now + span); gain.gain.linearRampToValueAtTime(0, now + span + 0.05);
      filter.connect(gain).connect(pan).connect(master);
      const pitch = 0.85 + Math.random() * 0.4;
      for (const f of [350, 440]) { const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = f * pitch; o.connect(filter); o.start(now); o.stop(now + span + 0.1); }
    },
    /** A burst from the helicopter's door gun: `rounds` reports at 18 a second. */
    gatling(at: Spot, rounds: number) {
      for (let i = 0; i < rounds; i++) { burst(at, 380, 0.07, 1500, 0.35, "bandpass", i / 18); burst(at, 380, 0.09, 180, 0.3, "lowpass", i / 18); }
    },
    boom(at: Spot) { burst(at, 600, 1.4, 260, 1); burst(at, 600, 0.5, 1200, 0.4, "bandpass"); },
    /** The paint booth's spray guns: a long hiss with a hard edge as it starts. */
    spray(at: Spot) { burst(at, 40, 1.5, 2400, 0.45, "bandpass"); burst(at, 40, 1.1, 6500, 0.22, "highpass", 0.05); },
    /** The player picks up cash: two quick bright blips over a rustle of notes. */
    cash() {
      if (!ctx || !master) return;
      const now = ctx.currentTime;
      [1319, 1976].forEach((f, i) => {
        const o = ctx!.createOscillator(), gain = ctx!.createGain(), t = now + i * 0.07;
        o.type = "triangle"; o.frequency.value = f;
        gain.gain.setValueAtTime(0.001, t); gain.gain.linearRampToValueAtTime(0.16, t + 0.006); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        o.connect(gain).connect(master!); o.start(t); o.stop(t + 0.15);
      });
      burst(listener, 10, 0.12, 3800, 0.22, "bandpass"); burst(listener, 10, 0.1, 5200, 0.16, "highpass", 0.08);
    },
    /** Someone shouts. At most one voice at a time, and not more than about one a second. */
    shout(at: Spot, kind: Shout, group: ShoutGroup = kind === "cop" ? "police" : "street") {
      if (this.muted || !ctx || !master) return;
      const clips = recorded[group]?.[kind]?.length ? recorded[group]![kind]! : recorded.street?.[kind] ?? [];
      const { level, side } = place(at, 45), now = performance.now();
      if (!clips.length || level < 0.05 || now - lastShout < 1100) return;
      lastShout = now;
      const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
      source.buffer = clips[Math.floor(Math.random() * clips.length)]; source.playbackRate.value = 0.95 + Math.random() * 0.1;
      gain.gain.value = Math.min(1, 0.35 + level); pan.pan.value = side;
      source.connect(gain).connect(pan).connect(master); source.start();
    },
  };
}
