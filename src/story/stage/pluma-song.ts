import { cityOutput } from "../../client/audio-context";

interface SongMap {
  bar: number;
  lines: [number, number, number, number];
  build: number;
  chorus: number;
  verse2: number;
  chorus2: number;
  outro: number;
  stop: number;
}

export const defaultMap: SongMap = {
  bar: 2.034, lines: [8.14, 12.20, 16.27, 20.34],
  build: 24.41, chorus: 28.47, verse2: 48.8, chorus2: 69.2, outro: 89.5, stop: 96,
};
const channels = ["jawOpen", "mouthClose", "mouthFunnel", "mouthPucker", "mouthStretchLeft", "mouthStretchRight"];
const warnings = new Set<string>();
export function plumaWarning(message: string) {
  if (warnings.has(message)) return;
  warnings.add(message);
  console.warn(`Pluma Dourada: ${message}`);
}

async function get(file: string, signal: AbortSignal) {
  const response = await fetch(new URL(`./sound/club/pluma-dourada.${file}`, document.baseURI), { signal });
  if (!response.ok) throw new Error(String(response.status));
  return response;
}

export function plumaSong() {
  const abort = new AbortController(), out = cityOutput("music"), audio = out.context as AudioContext;
  const filter = audio.createBiquadFilter(), gain = audio.createGain(), pan = audio.createStereoPanner();
  const vocalLow = audio.createBiquadFilter(), vocalHigh = audio.createBiquadFilter(), analyser = audio.createAnalyser();
  vocalLow.type = "lowpass";
  vocalLow.frequency.value = 3400;
  vocalHigh.type = "highpass";
  vocalHigh.frequency.value = 300;
  vocalHigh.connect(vocalLow).connect(analyser);
  analyser.fftSize = 1024;
  const wave = new Float32Array(analyser.fftSize);
  filter.type = "lowpass";
  filter.frequency.value = 500;
  gain.gain.value = 0;
  filter.connect(gain).connect(pan).connect(out);

  let map = defaultMap, buffer: AudioBuffer | undefined, source: AudioBufferSourceNode | undefined;
  let curves: { fps: number; channels: string[]; bytes: Uint8Array } | undefined;
  let elapsed = 0, startAt = 0, offset = 0, started = false, stopped = false, level = 0;
  let lastFrequency=500,lastGain=0,lastPan=0;
  const signal = abort.signal;
  const unavailable = (message: string) => { if (!signal.aborted) plumaWarning(message); };
  const mapReady = get("map.json", signal).then(r => r.json()).then((data: SongMap) => {
    if (!Array.isArray(data.lines) || data.lines.length !== 4 || !(data.bar > 0) || !Number.isFinite(data.bar)) throw Error();
    const times = [0, 2 * data.bar, ...data.lines, data.build, data.chorus, data.chorus + 2 * data.bar,
      data.verse2, data.chorus2, data.outro, data.stop];
    if (!times.every((time, i) => Number.isFinite(time) && (!i || time > times[i - 1]))) throw Error();
    if (!started) map = data;
  }).catch(() => unavailable("song map unavailable, using the authored timing."));
  void get("face.json", signal).then(r => r.json()).then(data => {
    if (data.fps !== 30 || !Number.isFinite(data.length) || data.length <= 0 ||
      !Array.isArray(data.channels) || data.channels.length !== channels.length ||
      new Set(data.channels).size !== channels.length || !data.channels.every((name: string) => channels.includes(name))) throw Error();
    const bytes = Uint8Array.from(atob(data.data), char => char.charCodeAt(0));
    if (!bytes.length || bytes.length % channels.length || Math.abs(bytes.length / channels.length - data.length * data.fps) > 1.01) throw Error();
    curves = { fps: data.fps, channels: data.channels, bytes };
  }).catch(() => unavailable("singing curves unavailable, using the song envelope when audible."));

  const time = () => Math.max(elapsed, source ? offset + audio.currentTime - startAt : 0);
  function clearSource() {
    source?.stop();
    source?.disconnect();
    source = undefined;
  }
  function cue() {
    if (!buffer || elapsed >= Math.min(map.stop, buffer.duration) || stopped) return;
    source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(filter);
    source.connect(vocalHigh);
    offset = elapsed;
    startAt = audio.currentTime;
    source.start(startAt, offset, Math.min(map.stop, buffer.duration) - offset);
  }
  void get("ogg", signal).then(r => r.arrayBuffer()).then(bytes => audio.decodeAudioData(bytes)).then(value => {
    if (stopped) return;
    buffer = value;
    if (started) cue();
  }).catch(() => unavailable("song master unavailable, continuing on the scene clock."));

  return {
    mapReady,
    get map() { return map; },
    get face() { return curves; },
    get level() { return level; },
    time,
    start(at = 0) { started = true; elapsed = at; cue(); },
    seek(at: number) { clearSource(); elapsed = at; started = true; cue(); },
    update(dt: number, outside: boolean, talking: boolean, stereo: number, audible: boolean) {
      if (!started || stopped) return;
      elapsed += dt;
      const frequency=outside?500:18000,volume=audible?(talking?.3:.75):0;
      if(frequency!==lastFrequency)filter.frequency.setTargetAtTime(lastFrequency=frequency,audio.currentTime,.10);
      if(volume!==lastGain)gain.gain.setTargetAtTime(lastGain=volume,audio.currentTime,.10);
      if(Math.abs(stereo-lastPan)>=.025)pan.pan.setTargetAtTime(lastPan=stereo,audio.currentTime,.10);
      if (curves || !source || time() >= map.stop) { level = 0; return; }
      analyser.getFloatTimeDomainData(wave);
      const rms = Math.sqrt(wave.reduce((sum, value) => sum + value * value, 0) / wave.length);
      level += (Math.max(0, Math.min(1, (rms - .025) * 6)) - level) * Math.min(1, 18 * dt);
    },
    stop(fade = 1) {
      if(stopped)return;
      stopped = true;
      abort.abort();
      buffer=undefined;curves=undefined;
      gain.gain.setTargetAtTime(0, audio.currentTime, Math.max(.01, fade / 5));
      source?.stop(audio.currentTime + fade);
      let finished=false;
      const finish = () => {
        if(finished)return;
        finished=true;
        source?.disconnect();source=undefined;
        filter.disconnect(); gain.disconnect(); pan.disconnect();
        vocalHigh.disconnect(); vocalLow.disconnect();analyser.disconnect();
      };
      if (source) source.addEventListener("ended", finish, { once: true });
      // The audio clock can be suspended when a scene is struck.
      window.setTimeout(finish, fade * 1000);
    },
  };
}
