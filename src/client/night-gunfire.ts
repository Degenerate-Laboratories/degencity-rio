// Distant gunfire heard across the city after dark: an occasional shot or short burst. It plays the sidearm's own
// report — the exact sound the player hears firing gun1 — through its own audio engine at a lower volume, so it reads
// as blocks away. Procedural, night-only, and silent during missions, cutscenes and on the map.
import { GymAudio } from "../gyms/combat/audio";

export function createNightGunfire() {
  let audio: GymAudio | undefined, loaded = false;
  let next = 10 + Math.random() * 20;   // seconds until the first event once it is dark and active
  const timers = new Set<ReturnType<typeof setTimeout>>();   // pending reports in a scheduled burst

  /** Drop any reports still queued from an in-flight burst — so dawn, the map or muting silences it at once. */
  function silence() {
    for (const t of timers) clearTimeout(t);
    timers.clear();
  }

  function start() {
    if (audio) return;
    audio = new GymAudio();
    audio.volume = 0.35;   // lower than the player's own 0.8: these reports are streets away
    audio.resume();
    void audio.load().then(() => { loaded = true; });
  }

  /** One report, or a short burst, at `at` seconds from now — the sidearm's playerShot() (p226 + punch), as-is. */
  function salvo(count: number) {
    if (!audio) return;
    audio.resume();
    for (let i = 0; i < count; i++) {
      const tone = 0.92 + Math.random() * 0.16;
      const t = setTimeout(() => { timers.delete(t); audio?.playerShot(tone); }, i * (280 + Math.random() * 320));
      timers.add(t);
    }
  }

  return {
    start,
    /** Fire a burst right now whatever the hour — a QA hook so the far gunfire can be heard on demand. */
    fire() {
      start();
      if (!loaded) return;
      salvo(1 + Math.floor(Math.random() * 3));
      next = Math.max(next, 2);
    },
    /** active: in the open world, sound on, no map/cutscene. night: 0 by day, 1 after dark. */
    update(dt: number, night: number, active: boolean) {
      if (!audio) return;
      const on = active && night > 0.45;
      if (!on) { silence(); next = Math.max(next, 6 + Math.random() * 14); return; }
      if (!loaded) return;
      next -= dt;
      if (next > 0) return;
      salvo(Math.random() < 0.25 ? 2 : 1);   // mostly a lone shot, now and then a pair
      next = 14 + Math.random() * 46;         // next event in ~14–60 s
    },
  };
}
