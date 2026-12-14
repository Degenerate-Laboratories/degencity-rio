// Distant gunfire heard across the city after dark: an occasional lone shot, a pair, or now and then a short
// automatic burst. It plays the sidearm's world report through its own audio engine — muffled (a low treble
// ceiling), quiet and heavy on reverb, with a fainter echo bouncing back off the buildings a moment later, so it
// reads as blocks away. Procedural, night-only, and silent during missions, cutscenes and on the map.
import { bindMix } from "./audio-mix";
import { GymAudio } from "../gyms/combat/audio";

export function createNightGunfire() {
  let audio: GymAudio | undefined, loaded = false, wasOn = false;
  let next = 10 + Math.random() * 20;   // seconds until the first event once it is dark and active
  const timers = new Set<ReturnType<typeof setTimeout>>();   // pending reports/echoes in a scheduled burst

  /** Drop any reports still queued from an in-flight burst — so dawn, the map or muting silences it at once. */
  function silence() {
    for (const t of timers) clearTimeout(t);
    timers.clear();
  }

  function at(ms: number, run: () => void) {
    const t = setTimeout(() => { timers.delete(t); run(); }, ms);
    timers.add(t);
  }

  function start() {
    if (audio) return;
    audio = new GymAudio(node => bindMix(node, "ambience"));
    audio.volume = 0.32;   // lower than the player's own 0.8: these reports are streets away
    audio.dull = 0.7;      // roll the treble off (~6 kHz ceiling) so the crack reads as muffled distance
    audio.resume();
    void audio.load().then(() => { loaded = true; });
  }

  /** One distant report, then a fainter delayed echo most of the time — the shot ringing back off the city. */
  function report(gain: number) {
    if (!audio) return;
    const tone = 0.9 + Math.random() * 0.18;
    audio.far(tone, gain);
    if (Math.random() < 0.7) at(170 + Math.random() * 220, () => audio?.far(tone * (0.97 + Math.random() * 0.04), gain * (0.3 + Math.random() * 0.15)));
  }

  /** A string of reports: `rapid` tightens the spacing into an automatic burst, otherwise they are aimed shots. */
  function salvo(count: number, rapid: boolean) {
    if (!audio) return;
    audio.resume();
    const gap = rapid ? 70 + Math.random() * 55 : 280 + Math.random() * 320;
    for (let i = 0; i < count; i++) at(i * gap, () => report(rapid ? 0.42 : 0.55));
  }

  /** mostly a lone shot, sometimes a pair, now and then a short automatic burst. */
  function event() {
    const roll = Math.random();
    if (roll < 0.18) salvo(4 + Math.floor(Math.random() * 5), true);   // 4–8 round burst
    else if (roll < 0.42) salvo(2, false);                             // a pair
    else salvo(1, false);                                              // a lone shot
  }

  return {
    start,
    /** Fire a burst right now whatever the hour — a QA hook so the far gunfire can be heard on demand. */
    fire() {
      start();
      if (!loaded) return;
      salvo(4 + Math.floor(Math.random() * 4), true);
      next = Math.max(next, 2);
    },
    /** active: in the open world, sound on, no map/cutscene. night: 0 by day, 1 after dark. */
    update(dt: number, night: number, active: boolean) {
      if (!audio) return;
      const on = active && night > 0.45;
      if (!on) {
        if (wasOn) silence();   // clear a burst only when we actually go quiet, not on every daytime/paused frame
        wasOn = false;          // (so the QA "fire now" burst, scheduled any hour, is not wiped before it plays)
        next = Math.max(next, 6 + Math.random() * 14);
        return;
      }
      wasOn = true;
      if (!loaded) return;
      next -= dt;
      if (next > 0) return;
      event();
      next = 14 + Math.random() * 46;         // next event in ~14–60 s
    },
  };
}
