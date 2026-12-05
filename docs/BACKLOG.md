# Backlog — ideas still being figured out

Ideas vaipraonde floated while we build. **Not approved work.** The flow: Idea (here) → Review (read together, decide what holds up) → Plan (steps) → Build. Numbered, newest last.

1. **Time-of-day traffic density** (vaipraonde, 2026-12-05)
   Ambient traffic volume should vary by in-game hour, in tiers: **super-low / low / medium / high / jam**. "We could schedule it during rush hour traffic increase, then traffic goes low, during night, almost no traffic." Night = super-low; rush hour = high/jam. **Jam** = packed streets *plus* lots of props/obstacles over the road (stalled cars, debris) you weave through.
   - *Touches:* `src/world/traffic.ts` — the fixed `cap` (currently 42) becomes a density-by-hour value; the jam tier also scatters static props on the road.
   - *Serves:* a living city that feels different by time of day; data-driven (one density-by-hour table, per the const-table rule). Also naturally relieves the "empty road at 320 km/h" case at the high/jam tiers (more cars to place forward).
   - *Open:* Where does in-game hour come from (is there a day/night clock already)? Which hours map to which tier? Does the player feel the transitions or are they gradual? Where do jam props come from (reuse seized/abandoned car bodies, a prop kit)? Perf ceiling at the jam tier on kokoro?

2. **`saidafrente` cheat — "clear the way"** (vaipraonde, 2026-12-05) — ✅ BUILT 2026-12-05 (toggle, suppresses forward spawns + retires cars ahead in the cone; `traffic.ts` `clearTheWay`, cheat `saidafrente`).
   Turn the forward-clear behaviour (the bug where cars vanished ahead at >100 km/h, before the forward-priority fix) into an opt-in cheat code **`saidafrente`** ("sai da frente"): while on, ambient traffic clears out of your forward path so the road ahead opens up.
   - *Touches:* `src/client/cheats.ts` + `RIO-CHEATS.md` for the code; `src/world/traffic.ts` reads a flag that suppresses forward spawns / strongly deprioritises them (i.e. toggle off the forward-priority scoring, crank `streamHideFrac`/bias) — the same levers the fix added, flipped.
   - *Serves:* a fun power built from a known-good code path; cheap (a flag, not new systems).
   - *Open:* Toggle (on/off with the code) or momentary? Should it also shove cars aside, or just stop spawning ahead? Any interaction with the density tiers above?
