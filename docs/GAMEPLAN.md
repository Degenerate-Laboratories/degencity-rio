# Game plan: city, crowds, chaos and weapons

Written 2026-11-26. Supersedes ad-hoc feature passes. Each phase ends at a gate; nothing merges or deploys past a failed gate.

## Where we are

- **Latest work is uncommitted.** The newest tree (cast, gore, 20-vehicle fleet, armory) exists only in `/Volumes/DQ-8TB/DQ-External Standalone Backup 2026-11-25/Files/degen-labs/degencity-rio`: commit `1ad140b` plus 146 uncommitted changes. It is what `degencity.ai` serves. This checkout is the 2026-11-21 state plus the frame-budget work.
- **Its frame cost was never measured.** Every check in that tree reports "16.7 ms median", which is the display's refresh interval, not the cost. `scripts/check-frame.mjs` (CPU callback time and GPU timestamps) exists only in this checkout.
- **How that tree draws people.** The 10 nearest walkers are full skinned actors (about 43k triangles each). Everyone else is one of 10 pre-posed, vertex-coloured meshes per character, drawn as one instanced batch per character and pose: up to 430 unculled batches, rebuilt every frame.
- **How they react.** A walker's only reaction is `panic`: 2.6× speed along the same A→B path, set by a car over 8 m/s within 14 m or by its own injury. Nobody flees a threat, takes cover or shouts. Ragdolls only have ground where street cells are streamed in.
- **Weapons.** One textured model (`p226.glb`). The other ~25 are boxes and cylinders built in code from a length, width and tint. Their labels are real firearm names, which conflicts with the fictional-abstraction rule in `AGENTS.md`.
- **Favela source.** `/Volumes/DQ-8TB/game-assets/favela-ue`: 11 GB, two Unreal projects, 3,462 `.uasset` files (modular buildings, props, textures). No exported glTF or FBX, and no licence record in this repo.

## Status, 2026-11-26

Owner's direction: the goal is **Chaos mode**: a world that reacts, stars with teeth, and a player who is unlikely to survive long. The favela pack is owned under a multi-platform purchase and is lower priority. Work proceeds gate by gate, each one playable for review.

| Gate | State | What to play |
|---|---|---|
| 0 · Restore and measure | Done. Branches `restore/2026-11-25` (the recovered tree, untouched) and `phase-0/baseline` (plus the frame probe and the water setting). | The 2026-11-25 game with advanced water off. |
| 1 · Chaos, first pass | Done, on `chaos/gate-1`. `make check-chaos` passes. | Map → **Chaos on**. Fire a shot in a crowd; get two stars and stand your ground. |
| 1b · Bodies on the ground | Done and deployed (2026-11-26, version `de0f6b50`). Each ragdoll gets its own ground slab; `groundHeight` knows the promenade sits 20 cm over the terrain. | Shoot people on the promenade and the sand. |
| Review zoo | Done. `make review` → `/review/#zoo/all`: every .glb and .rioped in the repo (175) plus the weapons built in code. | |

All of the above is merged into `main`.

Gate 0 found that the cast work is not what makes the deployed game slow. At 1920 × 1080 on a 2× display (M4 Max) the restored build takes about 8 ms of CPU and 4–9 ms of GPU a frame with advanced water off, against 38–50 ms of GPU with it on, which is how it is deployed. The cast adds about 2 ms of CPU and 130–150 draws over the 2026-11-21 build, and one hitch of about 100 ms when actors first load at Copacabana.

Gate 1 found why bodies fell through the world: the physics world only has ground where streets are meshed, so a ragdoll on sand, a plaza or a verge had nothing under it (measured 130 m below ground after 6 s). Every ragdoll part and severed piece now rests on the city's own ground height.

## Rules for every phase

1. One branch per phase, committed and pushed at each gate. No more multi-day uncommitted trees.
2. `make check-frame` runs before and after. A phase states its budget up front and fails its gate if p95 goes over.
3. Fixed review cameras. Each phase adds before/after screenshots from the same poses, looked at by the owner before merge.
4. Every shipped asset has provenance and licence recorded before it enters `src/`.
5. Deploy only from a committed, gated branch.

## Phase 0: secure and measure (no features)

- Park the frame-budget changes on a branch. Copy the backup tree over this checkout, commit it as `restore/2026-11-25`, push.
- Re-apply the frame probe, the water setting and the pooling/culling fixes (five files overlap and merge by hand).
- Add crowd scenarios to `check-frame`: Lapa street, Copacabana beach front, the 26-person forecourt, a 10-second firefight with injuries, a car through a crowd. Record walker count, skinned-actor count, draws, triangles, CPU and GPU per scenario.
- Attribute the cost: near actors, far batches, injury/blood, ragdolls, fleet, each switched off in turn.
- **Gate:** a baseline table in `docs/TECH.md` and a ranked list of what the cast work costs. Budgets for later phases are set from it.

## Phase 1: the city's look

Ideas taken from the SmartImposter review and written in our own shaders; none of its code or assets.

- Per-window facades: UVs as (window column, storey), so each window has its own tint, blinds and reflectivity, and a share light up at dusk.
- Per-building wall tint from its seed, dirt at the foot, rain streaks.
- Humid coastal haze and a softer grade in place of plain exponential fog.
- Building impostors for the far city with dithered dissolves, using the octahedral atlas already vendored for trees.
- Favela: first settle the pack's licence (Unreal-only packs cannot ship in a browser game). If clear, export a small kit through Unreal Editor to glTF, compress, and rebuild one Santa Marta block as the proof.
- **Gate:** four fixed cameras, before and after; frame budget no worse than Phase 0.

## Phase 2: crowd rendering spike (timeboxed)

One character, three ways, at 500, 2,000 and 5,000 instances:

| Option | How it works | Expected trade |
|---|---|---|
| Current | 10 posed meshes per character, swapped | Many draws, choppy motion, no blending |
| Vertex animation texture | Vertex positions baked per frame into a texture; one draw per character | Cheapest per instance; memory grows with vertices × frames × clips, so it suits a 1.5–3k triangle far model |
| Instanced skinning | Bone matrices baked per frame into a texture; skinning in the vertex shader | Tiny animation data shared by every character on the same rig; costs more per vertex |

Measure draws, triangles, GPU ms, texture memory and download size for each. Working hypothesis to test: instanced skinning for the middle distance, vertex animation textures for the far model, impostor cards beyond that.

- **Gate:** a written decision with numbers, and a target ladder: hero actors with gore near the camera, animated instances in the middle, cards far away, with dithered transitions.

## Phase 3: population

- Zones from the map data: sand, promenade, street, plaza, favela. Each zone has its own roster (beachgoers on the beach, city people in the city), activities and density by time of day.
- Simulation tiers to match the rendering ladder: full physics and injury near, cheap steering in the middle, statistical placement far.
- **Gate:** density targets per zone met inside the frame budget; a flyover and a walk-through at the fixed cameras.

## Phase 4: chaos

- Reactions: perceive a threat (gunshot, blast, speeding car, body), then flee away from it along walkable ground, take cover, cower, raise hands, film, shout. Panic spreads to neighbours. Voice barks per group.
- Ground under every ragdoll and loose piece, plus a recovery rule for anything that leaves the world.
- Mass destruction by tier: near people get the full ragdoll and injury system; the middle gets baked hit and fall clips; far ones are removed.
- **Gate:** scripted scenes (a shot in a crowd, a car along the promenade, a blast in a plaza) with counts of who fled, who froze and how many fell out of the world (target zero), inside budget.

## Phase 5: weapons

- Textured models with proper UVs for each weapon class, with recorded provenance, replacing the code-built boxes.
- Handling per class: draw, fire, reload, empty reload, shell ejection, third-person carry.
- Fictional names throughout.
- **Gate:** each weapon reviewed in the gym at the fixed viewmodel camera; the armory check passes.

## Phase 6: integrate and release

- 20-minute soak on both renderers, memory flat, all checks green, then deploy from the branch.

## Next epics

In order. Each one is a branch, ends at a playable gate, and states its frame budget up front (today: about 8 ms CPU, 6–10 ms GPU at 1920 × 1080 on 2×, M4 Max, advanced water off).

### E1 · Crowd reactions (Chaos gate 2)
The world reacts. Today walkers only run directly away and then walk back to their route.
- Panic spreads person to person: a fleeing walker scares those it passes; a body on the ground scares those who see it.
- Responses by temperament: run, take cover behind cars and walls, cower, hands up when a gun points at them, film from a distance, shout.
- Return to routes along walkable ground, not straight through buildings.
- Voice barks per group (beachgoer, street, police) from the existing `citySound.shout`.
- **Gate:** `check-chaos` counts fled / hid / cowered / filmed after a shot, a car along the promenade and a blast in a plaza; nobody inside a wall; no frame budget regression.

### E2 · Crowd rendering spike (timeboxed, two days)
Phase 2 above: current posed meshes vs vertex animation texture vs instanced skinning, one character, at 500 / 2,000 / 5,000.
- **Gate:** a decision with numbers in `docs/TECH.md` and a LOD ladder (hero skinned + gore near, animated instances middle, cards far).

### E3 · Population and density
Phase 3: zones from the map data with their own rosters (beach cast on the sand, city cast on streets and plazas), density by time of day, simulation tiers to match E2's ladder. Ten times today's people within 60 m of the player at Copacabana.
- **Gate:** density per zone inside the frame budget; flyover and walk-through at fixed cameras.

### E4 · Mass destruction tiers
Near people keep the full ragdoll and injury system; the middle tier gets baked hit and fall clips; the far tier is removed with a puff. Cap and recycle bodies so a massacre does not grow memory.
- **Gate:** a 60-second firefight with 50+ casualties stays inside budget; zero bodies out of the world.

### E5 · Stars with teeth, part 2
Chaos mode beyond gate 1: officers use cover and flank, roadblocks at three stars, helicopter spotlight and sniper at four, armour and tank at five, and a survival score with a share-free local leaderboard.
- **Gate:** play-tested runs: median survival under 3 minutes from first star in Chaos mode; ordinary mode stays winnable.

### E6 · Weapons
Phase 5: textured models with UVs and provenance per class, draw / fire / reload / empty reload / shell ejection, third-person carry. The armory already uses fictional names (`CR-9 Sidearm`…); keep it so.
- **Gate:** each weapon reviewed in the zoo and gym at the fixed viewmodel camera; armory check passes.

### E7 · City look
Phase 1: per-window facades, per-building tint and weathering, coastal haze and grade, building impostors with dithered dissolves.
- **Gate:** four fixed cameras before and after, budget no worse.

### E8 · Favela kit (lower priority)
The Unreal pack is owned under a multi-platform licence. Export a small kit to glTF through Unreal Editor, compress, record provenance, rebuild one Santa Marta block as the proof.

### Housekeeping
- `check-collide` and `check-traffic` are hard-wired to port 5174 while `make dev` serves 5173; make them take the base URL like `check-chaos`.
- `check-frame` crowd scenarios (forecourt, firefight, car through a crowd) from Phase 0 are still to add; E1 and E3 need them.

## Decisions needed from the owner

1. The slowest machine the game must hold 60 fps on. Everything so far was measured on an M4 Max.
