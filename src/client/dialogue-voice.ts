// Spoken lines: the clip recorded for a caption plays when that caption shows (public/sound/lines/manifest.json,
// made offline by tools/voice/lines.py: {"NANDO: Ô, tu é novo...": ["nando-1-open-1.ogg", 3.2]}). Recorded and
// bundled; never the browser's speech synthesis. A caption with no clip is silent. The story's lines are keyed by
// their line id instead ("0.01.01", public/sound/story/manifest.json, made by tools/voice/story.py).
import { cityOutput, unlockAudio } from "./audio-context";
import { booted } from "../world/booted";

export function createDialogueVoice(muted: () => boolean) {
  // Encoded bytes are fetched up front (small); a clip is decoded the first time its line is said.
  const clips = new Map<string, { bytes?: ArrayBuffer; buffer?: AudioBuffer; seconds: number }>();
  let output: GainNode | undefined, current: AudioBufferSourceNode | undefined, said = 0, started: number | undefined, decoding = false;
  // The apartment only uses act 0. Keep the city jobs and later story voices
  // off the connection until the player leaves home. Other starts load both.
  let releaseCity:(()=>void)|undefined;
  async function load(folder: string, city?: Promise<void>) {
    const base = new URL(`./sound/${folder}/`, document.baseURI);
    const manifest: Record<string, [string, number]> = await fetch(new URL("manifest.json", base)).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    await Promise.all(Object.entries(manifest).map(async ([caption, [file, seconds]]) => {
      if(city && !caption.startsWith("0."))await city;
      const bytes=await fetch(new URL(file, base)).then(r => r.ok ? r.arrayBuffer() : undefined).catch(() => undefined);
      if(bytes)clips.set(caption, {bytes, seconds});
    }));
  }
  return {
    /** After the Play gesture: unlock and fetch the clips. */
    start(home=false) {
      if (output) return;
      const ctx = unlockAudio();
      output = ctx.createGain(); output.gain.value = 0.6; output.connect(cityOutput());
      const city=home?new Promise<void>(resolve=>{releaseCity=resolve;}):undefined;
      void booted.then(()=>load("story",city));
      void (city??booted).then(()=>load("lines"));
    },
    enterCity() {
      releaseCity?.();
      releaseCity=undefined;
    },
    /** The caption now on screen: stops the line before it and plays this one's clip. Returns the clip's length in ms (0 if none). */
    say(caption: string) {
      const id = ++said;
      current?.stop(); current = started = undefined; decoding = false;
      const clip = clips.get(caption);
      if (!clip || !output || muted()) return 0;
      const ctx = unlockAudio(), play = (buffer: AudioBuffer) => {
        if (id !== said || !output) return;
        current = ctx.createBufferSource(); current.buffer = buffer; current.connect(output); current.start(); started = ctx.currentTime; decoding = false;
      };
      if (clip.buffer) play(clip.buffer);
      else if (clip.bytes) decoding = true, void ctx.decodeAudioData(clip.bytes.slice(0)).then(buffer => { clip.buffer = buffer; clip.bytes = undefined; play(buffer); }).catch(() => { if (id === said) decoding = false; });
      return clip.seconds * 1000;
    },
    /** Cut whatever line is playing (and cancel one still decoding): used when the player goes down mid-sentence. */
    stop() { said++; current?.stop(); current = started = undefined; decoding = false; },
    /** Seconds into the clip now being heard, for a face that moves with it: 0 while it decodes, undefined when no clip is coming or the audio is not running. */
    time() {
      const ctx = output?.context as AudioContext | undefined;
      if (ctx?.state !== "running") return undefined;
      return started === undefined ? decoding ? 0 : undefined : ctx.currentTime - started - (ctx.outputLatency || 0);
    },
  };
}
