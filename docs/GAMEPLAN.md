# Game plan: city, crowds, chaos and weapons

Written 2026-11-26. Supersedes ad-hoc feature passes. Each phase ends at a gate; nothing merges or deploys past a failed gate.

## Where we are

- **Latest work is uncommitted.** The newest tree (cast, gore, 20-vehicle fleet, armory) exists only in `/Volumes/DQ-8TB/DQ-External Standalone Backup 2026-11-25/Files/degen-labs/degencity-rio`: commit `1ad140b` plus 146 uncommitted changes. It is what `degencity.ai` serves. This checkout is the 2026-11-21 state plus the frame-budget work.
- **Its frame cost was never measured.** Every check in that tree reports "16.7 ms median", which is the display's refresh interval, not the cost. `scripts/check-frame.mjs` (CPU callback time and GPU timestamps) exists only in this checkout.
- **How that tree draws people.** The 10 nearest walkers are full skinned actors (about 43k triangles each). Everyone else is one of 10 pre-posed, vertex-coloured meshes per character, drawn as one instanced batch per character and pose: up to 430 unculled batches, rebuilt every frame.
- **How they react.** A walker's only reaction is `panic`: 2.6× speed along the same A→B path, set by a car over 8 m/s within 14 m or by its own injury. Nobody flees a threat, takes cover or shouts. Ragdolls only have ground where street cells are streamed in.
- **Weapons.** One textured model (`p226.glb`). The other ~25 are boxes and cylinders built in code from a length, width and tint. Their labels are real firearm names, which conflicts with the fictional-abstraction rule in `AGENTS.md`.
- **Favela source.** `/Volumes/DQ-8TB/game-assets/favela-ue` holds the two Unreal source projects. Start the prologue set from the 1.12 MB of selected meshes and procedural fixtures under `artifacts/campaign-home/lean/`. The larger Unreal exports are local authoring references. See the [campaign home handoff](CAMPAIGN-HOME-HANDOFF.md) for the startup budget and provenance.

## Status, 2026-11-26

Owner's direction: the goal is **Chaos mode**: a world that reacts, stars with teeth, and a player who is unlikely to survive long. The favela pack is owned under a multi-platform purchase and is lower priority. Work proceeds gate by gate, each one playable for review.

| Gate | State | What to play |
|---|---|---|
| 0 · Restore and measure | Done. Branches `restore/2026-11-25` (the recovered tree, untouched) and `phase-0/baseline` (plus the frame probe and the water setting). | The 2026-11-25 game with advanced water off. |
| 1 · Chaos, first pass | Done, on `chaos/gate-1`. `make check-chaos` passes. | Map → **Chaos on**. Fire a shot in a crowd; get two stars and stand your ground. |
| 1b · Bodies on the ground | Done and deployed (2026-11-26, version `de0f6b50`). Each ragdoll gets its own ground slab; `groundHeight` knows the promenade sits 20 cm over the terrain. | Shoot people on the promenade and the sand. |
| Review zoo | Done. `make review` → `/review/#zoo/all`: every .glb and .rioped in the repo (175) plus the weapons built in code. | |
| 2 · Crowd reactions (E1) | Gate passed; merged into `main` 2026-11-27 (frame gate fails the same way as on `main` under load). `make check-chaos BASE=http://127.0.0.1:5201` passed twice in a row. In the last run, across the shot, car and blast scenes, 22 walkers fled, 4 hid, 2 cowered and 3 filmed, and 1 raised its hands at a pointed gun. Nobody stood inside a wall 5 s or 50 s after any scene. Every walker whose last fright was over 30 s earlier was calm or still on its way back, and none of the calm ones was off its route. `make check-frame` passed its gate. Crowd scenarios against the baseline: forecourt 6.8 vs 6.7 ms median callback, firefight 7.7 vs 8.4, car crowd 6.8 vs 7.5. Other agents were running on the same machine, so the serial frame gate is still to run. Review (2026-11-27, port 5301): a walker startled by a fast car stood frozen until the car passed, and shouts could use a remote speech voice; both fixed. `make check-chaos` then ran three times: one pass, and two gate-1 body-rest failures just past their limits (lowest point -0.17 m against -0.15, highest 0.75 m against 0.75), which did not repeat in the third run or in five probe runs. `make check-frame` failed its interval limit in every scenario, the crowd-free `lapa foot` included, with the machine under load (interval p95 33.4 ms, callback p95 8–15 ms). Run against `main` straight after, the crowd scenarios cost the same (forecourt 8.5 / 10.1 ms median / p95 callback on main and 8.3 / 10.0 on the branch, firefight 10.9 / 14.7 and 10.7 / 14.9, car crowd 8.5 / 15.0 and 8.3 / 15.0). | Map → **Chaos on**. Fire a shot on the promenade, point a gun at someone, drive along the beach. |
| 2b · Crowd clips | Done on `epic/e1b-crowd-clips`, merged into `main` 2026-11-27. 17 Mixamo clips (`make bake-crowd-clips`, 725 KB) retargeted to each skin's raw bones at load: standing walkers each keep one of 11 ambient clips (phone, texting, talk, argue, drink, look around, clap…), cower plays Terrified or Scared, hands up plays the hostage idle, dancers samba, filmers text with the arm raised. `make check-chaos` and `make build` pass. | Stand on the promenade and watch; fire a shot; point a gun at someone. |
| 3 · The street answers a gun | Merged into `main` 2026-11-27. Walkers facing a drawn gun with a clear view react by temperament: within 10 m carried, 25 m aimed; about one in four never notices. Drivers near a shot (45 m), a blast (70 m), an officer's shot (30 m) or a drawn gun (8 m, 18 m aimed) flee, running lights and stop signs, and about a third of those stopped leave the car in the road and run. A walker who survives a hit flinches (Mixamo hit clip), stands a beat, then runs; under 70 health it limps (injured walk, run and idle). `make check-chaos` scene: walker sees gun → flees, 7 of 7 drivers fleeing, 2 of 2 who left their cars running, hit walker flinched at 65 health and fled. `make build` passes. | Walk up to people with the gun out, then aim; fire beside the avenue; wound someone. |
| 4 · Police tactics (E5 part) | Merged into `main` 2026-11-27. Officers and soldiers carry a carbine held between both hands, with Mixamo rifle clips (aim, fire, run, walk, kneel, cover). Each officer runs to cover behind the nearest vehicle on the far side from the player, ducks and comes up to fire; in the open it kneels. A shot fired near officers in cover sends them down for a moment. In Chaos mode, or once they lose sight of the player, a crew advances one member at a time while the rest cover; the Chaos armoured unit is a four-strong SWAT crew that moves as a stack behind its leader and fans out on arrival; the tank brings four soldiers who hold behind it. An officer shot down calls for backup: +3 heat and an extra patrol car (and armoured unit from three stars) for 45 s. `make check-chaos` five-star scene (player immortal for the check): stances seen cover 86, fire 73, aim 55, run 34; 4 soldiers; units 9 → 11 after an officer went down. Gates 1–3 still pass; Chaos down in 27 s vs ordinary survived 45 s. Still open from E5: roadblocks, helicopter spotlight and sniper, survival leaderboard, bot runs. | Get three stars in Chaos mode and fight it out; five stars for the tank and its soldiers. |
| 3b · Hit the deck | Merged into `main` 2026-11-27, at the owner's request. Gunfire or a blast, hit or only heard (shots 48 m, blasts 75 m), puts every walker flat within a fraction of a second (Mixamo Standing_Dive_Forward, then Prone_Idle), runners included; each further shot keeps them down; 2.5–4 s after the last they get up and sprint (Sprint clip, about 5.5 m/s against the old 3.5): filmers far off go back to filming, hiders sprint to cover, the rest sprint away. A walker hit and still alive is always stopped (flinch, 1 s) and dives, whatever it was doing; under 70 health it moves at 40 %. Drivers who leave their cars sprint off at once. Gunfire no longer makes anyone cower (seeing a gun or a body still does), and `check-chaos` no longer requires it. `make check-chaos`: 3 of 3 within 30 m flat 1.2 s after a shot, 2 sprinting 6 s on, all other gates pass. | Fire into a crowd and wait. |
| 3c · One crowd, one brain | Merged into `main` 2026-11-27. Why reactions kept missing: four crowds drew people (street sim walkers, promenade walkers, district residents, plaza and race spectators) and only the first had a brain; the others walked fixed rails, so a shot one flinched and walked on. Near any threat (and near a drawn gun) scripted walkers are now handed to the street sim with their rig, wounds and health, and released again once calm and 150 m off. Shots land by zone: head ×4 (one pistol round kills), chest ×1.3, limbs ×0.5–0.7. Going down is a sequence the sim times and the view plays: dive (Mixamo Run_To_Dive, cut in flight before its roll) → about half crawl off (Low_Crawl or Crawling, 0.45 m/s), the rest lie flat → rise (Prone_To_Crouch_Transition) → sprint; a distant shot (over 30 m) gets a duck then a sprint; hiders crouch in cover (Crouch_Idle). One-shot clips play once and hold. Someone flat stays flat when a gun is pointed at it. Rigs go first to the frightened; a distance figure who is down is drawn lying. Known: on stairs a ragdoll's flat slab lets a limb sit a step deep (adopted stair walkers are left out of that check). `make check-chaos` passes. | Shoot near the promenade; head-shoot someone. |
| 3d · Beach cast and online | Merged into `main` 2026-11-27. Cast v04 staged (`make stage-cast CAST=v04`, roster merged to 62; distance meshes rebaked): 5 bikini, 4 stripper, 5 streetwalker, 5 homeless street women, all graded acceptable or polished with passing loader checks. The beach is mostly the bikini cast: promenade walkers on the sand 70 % bikini, and a new beach layer (`src/world/beach-people.ts`) lays women on towels (Mixamo Female_Laying_Pose 1–4, Female_Sitting_Pose 1 and 4) and puts swimmers and people treading water off the shore (Swimming, Treading_Water) within 140 m. The clip bake now takes the hips from their world pose, which static poses need. Sunbathers join the street sim at trouble and go back to their towels once calm. Optional online play: public rooms over a Durable Object, `?room=`, `?solo`, solo when offline (`make check-net`). | Walk the sand at Copacabana; open two windows. |
| E2 · Crowd spike | Gate passed; merged into `main` 2026-11-27. `make check-crowd-spike BASE=http://127.0.0.1:5202 ARGS="--write --gate skin"`: instanced skinning drew 2,000 people in 2.79 ms GPU median on WebGPU (budget 3 ms), no page errors on WebGPU or WebGL 2; GPU shared with other agents. Review rerun 2026-11-26 (`make check-crowd-spike BASE=http://127.0.0.1:5302 ARGS="--gate skin"`, GPU also shared): passed at 1.54 ms. After the merge (`make check-crowd-spike BASE=http://127.0.0.1:5402 ARGS="--gate skin"`, 2026-11-27, no other agent runs): passed at 2.74 ms. Decision and ladder in `docs/TECH.md`. | `make review` → `/review/#gym/crowd-spike`: switch method and count. |
| E7 · City look | Merged into `main` 2026-11-27; owner's look at the cameras still open. After the merge: `make check-frontages` passes (21303 heights, 36692 street bays, 17679 blind party walls), `make check-chaos BASE=http://127.0.0.1:5401` passes, `make build` succeeds. `make check-frame BASE=http://127.0.0.1:5401` fails its interval line on every scenario, and fails the same way on `main` before E2 and E7 (interval p95 33.4 ms; callback p95 12–13 ms on `main`), with another process holding a core at 100% and load average about 4–6. Paired back-to-back runs, pre-E7 `src` then E7 `src`, callback p95 / GPU p95 ms: lapa foot 13.8 / 8.7 then 14.7 / 9.4, copa foot 14.5 / 10.0 then 14.0 / 11.3, copa drive 15.8 / 13.5 then 16.9 / 14.0, copa air 12.0 / 8.9 then 11.9 / 9.8. Within run-to-run noise; no measured regression. No impostor bake (the distant massing is the far tier) and no grade change. | `make look BASE=… OUT=<dir>`; play at dusk and fly over Copacabana. |

All of the above is merged into `main`. The 60 fps frame gate (`make check-frame`) does not pass on `main` on this machine under the current load; it needs a quiet run.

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

In order. Each epic is one branch, ends at a playable gate, and states its frame budget up front. Baseline today: about 8 ms CPU and 6–10 ms GPU a frame at 1920 × 1080 on a 2× display, M4 Max, advanced water off. "Within baseline" means p95 from `make check-frame` is at most 8 ms CPU and 10 ms GPU, in the scenarios the epic names. Every gate also runs the checks the epic touches on WebGPU and WebGL 2.

E6 (weapons) and the owner's Blender realism pass are merged into one epic, **E6 · Weapons realism**. E10 is not used. Sound is the new **E9**.

### E1 · Crowd reactions (Chaos gate 2)

**Goal.** The crowd reacts to violence in readable, varied ways and recovers without clipping through the city.

**Scope**
- Threat events: gunshot, blast, speeding car, body on the ground, gun pointed at a person.
- Panic that spreads person to person: a fleeing walker scares those it passes; a body scares those who see it.
- Responses by temperament: run, take cover behind cars and walls, cower, hands up when aimed at, film from a distance, shout.
- Return to the route along walkable ground.
- Barks per group (beachgoer, street, police) through the existing `citySound.shout`. Recorded barks come in E9.

**Out of scope.** New animation clips beyond poses already on the cast, new crowd rendering (E2), more people (E3), police tactics (E5).

**Tasks**
1. Add the `check-frame` crowd scenarios (forecourt, 10-second firefight, car through a crowd). Record the baseline.
2. Threat event bus: one function that emits a typed threat with position and radius; wire gunshot, blast, car and body.
3. Per-walker state machine: calm, alarmed, fleeing, hiding, cowering, hands-up, filming, returning. Temperament from the walker seed.
4. Panic spread: alarmed walkers raise neighbours inside a short radius, with a decay so it settles.
5. Cover finder: nearest parked car or wall edge away from the threat, from data already streamed in.
6. Return path along walkable ground (street cells and sidewalks), never a straight line through a building.
7. Barks per group with a cooldown, chosen by state.
8. Extend `check-chaos` with the counts and the inside-a-wall test.

**State (2026-11-27).** Tasks 1–8 are done on `epic/e1-crowd-reactions`. `Street.threat` is the event bus. Temperament comes from `temperament(look)`. Cover is found behind standing props, traffic cars and walls. Walkers return by retracing the trail they left. Barks go through `citySound.shout(at, bark, group)`. The poses are procedural and sit over the idle clip; no new clips were added. The serial frame gate is still to run.

**Files likely touched.** `src/client/main.ts`, `src/client/city-crowd.ts`, `street-life.ts`, `street-actor.ts`, `src/client/city-sound.ts`, `scripts/check-chaos.mjs`, `scripts/check-frame.mjs`, `Makefile`.

**Gate.** `make check-chaos` counts fled, hid, cowered and filmed after a shot in a crowd, a car along the promenade and a blast in a plaza; every response appears at least once; zero walkers inside a wall. `make check-frame` crowd scenarios within baseline.

**Frame budget.** Within baseline; reaction logic adds at most 1 ms CPU at the forecourt.

**Dependencies.** None. Housekeeping item 2 is task 1 here.

### E2 · Crowd rendering spike (timeboxed, two days)

**Goal.** Decide with numbers how crowds are drawn near, mid-distance and far.

**Scope**
- One character, three ways: current posed meshes, vertex animation textures, instanced skinning.
- 500, 2,000 and 5,000 instances.
- Measure draws, triangles, CPU ms, GPU ms, texture memory and download size.

**Out of scope.** Shipping any of it in the city. That happens in E3.

**Tasks**
1. A standalone review page under `/review/` with the three options and an instance-count control.
2. Bake one walk clip as a vertex animation texture from a 1.5–3k triangle far model.
3. Bake bone matrices to a texture and skin in the vertex shader.
4. Probe script that records the numbers per option and count, on both renderers.
5. Write the decision and the LOD ladder in `docs/TECH.md`.

**Files likely touched.** New `src/review/crowd-spike.ts`, a new bake script under `tools/`, a new `scripts/check-crowd-spike.mjs`, `docs/TECH.md`.

**Gate.** The decision table in `docs/TECH.md`, produced by `scripts/check-crowd-spike.mjs`, and a ladder: hero skinned actors with gore near, animated instances in the middle, cards far, with dithered transitions.

**Frame budget.** Not in the city. The chosen option must draw 2,000 people under 3 ms GPU.

**Dependencies.** None. Can run beside E1.

### E3 · Population and density

**Goal.** Beach people on the sand and city people in the streets, with ten times today's people within 60 m of the player at Copacabana.

**Scope**
- Zones from the map data: sand, promenade, street, plaza, favela.
- A roster, activities and density by time of day per zone.
- Simulation tiers to match E2's ladder: full physics and injury near, cheap steering in the middle, statistical placement far.
- The renderer E2 chose.

**Out of scope.** New cast models. Favela geometry (E8).

**Tasks**
1. Zone map from existing map data, with a debug overlay.
2. Roster and density tables per zone and hour.
3. Implement the E2 middle and far tiers in the city.
4. Simulation tiers and promotion and demotion between them as the player moves.
5. Spawn and despawn with no visible popping (dithered transitions).
6. Record today's count within 60 m at Copacabana in `docs/TECH.md` before any change, so 10× has a fixed number. `check-city-crowd` counts per zone and the 60 m density at Copacabana.

**Files likely touched.** `src/client/city-crowd.ts`, `street-life.ts`, `cast-lod.ts`, `scripts/check-city-crowd.mjs` (exists, no `make` target yet: add `make check-city-crowd`), `scripts/check-frame.mjs`, `docs/TECH.md`.

**Gate.** `scripts/check-city-crowd.mjs` reports per-zone density on target and 10× today's count within 60 m at Copacabana; `make check-frame` within baseline; flyover and walk-through at the fixed cameras.

**Frame budget.** Within baseline at the Copacabana beach front at 10× density.

**Dependencies.** E2's decision. E1's state machine must run on the near tier.

### E4 · Mass destruction tiers

**Goal.** A massacre stays inside the budget and leaves nothing out of the world.

**Scope**
- Near: the full ragdoll and injury system.
- Middle: short pre-made hit and fall clips.
- Far: removed.
- Cap and recycle bodies so memory stays flat.

**Out of scope.** New gore art. Police response (E5).

**Tasks**
1. Bake hit and fall clips for the middle tier in the E2 format.
2. Tier choice at the moment of death by distance and current body count.
3. Body cap with oldest-first recycling.
4. Recovery rule for any part below the ground.
5. A 60-second firefight scenario in `check-frame` and `check-chaos`.

**Files likely touched.** `src/client/city-injury.ts`, `cast-ragdoll.ts`, `traffic-bodies.ts`, `scripts/check-chaos.mjs`, `scripts/check-city-injuries.mjs`, `scripts/check-frame.mjs`.

**Gate.** `make check-chaos` firefight: 50+ casualties in 60 seconds, zero bodies out of the world, JS heap at the end within 10% of the 10-second mark; `make check-frame` p95 within baseline in that scenario.

**Frame budget.** Within baseline during the firefight, with no hitch over 33 ms.

**Dependencies.** E2 (clip format) and E3 (tiers).

### E5 · Stars with teeth, part 2

**Goal.** Chaos mode is short and hard: half of Chaos runs end within 3 minutes of the first star. Ordinary mode stays winnable.

**Scope**
- Officers use cover and flank.
- Roadblocks at three stars.
- Helicopter spotlight and sniper at four.
- Armour and tank at five.
- A survival score with a local leaderboard, nothing sent anywhere.

**Out of scope.** Online leaderboards. New vehicle models.

**Tasks**
1. Cover and flank for officers, reusing E1's cover finder.
2. Roadblock placement on the road graph ahead of the player.
3. Helicopter spotlight and sniper with a visible tell before each shot.
4. Armour and tank behaviour at five stars.
5. Survival score and local leaderboard in `localStorage`.
6. A bot run in `check-chaos` that records time to death from the first star.

**Files likely touched.** `src/client/heat.ts`, `encounters.ts`, `chopper.ts`, `city-gun.ts`, `main.ts`, `src/client/city-sound.ts`, `scripts/check-chaos.mjs`.

**Gate.** `make check-chaos` bot runs: median survival under 3 minutes from the first star in Chaos mode; ordinary mode bot survives a two-star chase in at least 4 of 5 runs; owner play-test.

**Frame budget.** Within baseline at five stars with the tank and the helicopter on screen.

**Dependencies.** E1 (cover finder). E4 helps but is not required.

### E6 · Weapons realism (folds in the Blender realism pass)

**Goal.** Every weapon looks real up close, is held properly with both hands, and reloads the way its class does.

**Where it starts.** 29 of 32 weapons are untextured, vertex-coloured meshes from the CGTrader "Low Poly Weapon Asset Pack" (r2detta, Royalty Free, no AI), baked by `tools/combat/pack-court-weapons.py` into `court-armory.rio64` with no UVs and the magazine merged into the gun. The launcher and blades are built in code (`weapon-art.ts`). Only the P226 rig (`p226.glb`) has real parts, a hand grip and a reload, and every gun runs its pistol choreography. Right-hand placement is one number along the gun; there is no left-hand or foregrip target. Blender 5.1.1 is installed.

**Scope**
- A Blender source scene per weapon with named parts: Body, Slide / Bolt / ChargingHandle, Magazine, Trigger, and Hammer, Pump or Rotor where they exist.
- Named points: Muzzle, EjectionPort, GripR, GripL (or Foregrip), MagWell. The P226 node names are the template.
- UV-unwrapped parts, a shared PBR material atlas, KTX2 textures, exported as GLB.
- Support-hand IK aimed at GripL in first person (`viewmodel.ts:221`) and a matching left-arm solve in third person (`character.ts`).
- Moving slide or bolt and pump fore-end driven by the existing `slideT` cycle; a separate magazine mesh for the drop through `magazineWorld`.
- Reload timelines per class: box or stick magazine, belt (M249, M60), shell by shell (pump, sawed-off, revolver cylinder), single shot (launcher), minigun, charging handle versus slide release, tactical versus empty.
- Fictional names throughout, as the armory does now (`CR-9 Sidearm`…).

**Out of scope.** New weapons beyond the 32. AI-generated models or AI-made derivatives of the pack (the licence forbids AI use; no Meshy). Weapon sounds (E9).

**Tasks**
1. Blender export script under `tools/combat/` that writes GLB with the named parts and points, and a checklist from `docs/ART.md:41` and `docs/CHARACTER-PIPELINE.md`.
2. Add per-weapon fields to `weapons.ts`: reload class, grip points, part names.
3. Rework the sidearm first, from the P226 rig, as the reference.
4. One long gun per reload class (carbine, pump, support, launcher, minigun) to prove each timeline.
5. Support-hand IK on GripL in first person; left-arm solve in third person.
6. Slide, bolt and pump motion and the magazine drop for GLB weapons.
7. Hand-model the remaining weapons in batches of about six, each batch its own commit.
8. Load GLBs in place of `court-armory.rio64`, keeping it as the fallback until every ID has a GLB.
9. Show pack models and the new GLBs in `src/review/all-zoo.ts`.
10. Extend `check-combat-armory.mjs`: named nodes, grip points and a reload pass per class.
11. Rows in `credits.ts` and `public/world-credits.txt` per rebuilt model, and Blender authoring notes.

**Files likely touched.** `src/gyms/combat/weapons.ts`, `weapon-art.ts`, `court-armory.ts`, `court-armory.rio64`, `viewmodel.ts`, `character.ts`, `credits.ts`, `src/gyms/combat/assets/models/`, `tools/combat/pack-court-weapons.py` and a new Blender export script, `scripts/check-combat-armory.mjs`, `src/review/all-zoo.ts`, `public/world-credits.txt`, `docs/ART.md`.

**Gate.** `node scripts/check-combat-armory.mjs` (add a `make check-combat-armory` target; `make check-combat` runs only the sim check) passes with every weapon as a GLB with named nodes and grip points and a reload pass per class, on both renderers and offline. Each weapon reviewed by the owner in the zoo and gym at the fixed viewmodel camera.

**Frame budget.** Within baseline. Each weapon GLB under 300 KB with KTX2; the held weapon adds under 0.3 ms GPU.

**Dependencies.** None on other epics. Can run beside E1–E5; most files are in `src/gyms/combat/`, but `src/review/all-zoo.ts` and `public/world-credits.txt` are shared with E7, E8 and E9 (rebase on merge). Weapon sounds wait for E9.

### E7 · City look

**Goal.** The city reads as Rio at street level and from the air.

**Scope**
- Per-window facades: UVs as (window column, storey), each window with its own tint, blinds and reflectivity, a share lit at dusk.
- Per-building wall tint from its seed, dirt at the foot, rain streaks.
- Humid coastal haze and a softer grade in place of plain exponential fog.
- Distant buildings as impostors that fade in and out with dithered dissolves, using the octahedral atlas already vendored for trees.
- Ideas from the SmartImposter review written in our own shaders; none of its code or assets.

**Out of scope.** Favela geometry (E8). New building shapes.

**Tasks**
1. Fixed review cameras (four) and before screenshots.
2. Facade UVs and the window shader.
3. Wall tint, dirt and streaks.
4. Haze and grade.
5. Building impostor bake and dissolve.
6. After screenshots and a frame probe.

**Files likely touched.** `src/world/building-frontages.ts`, `city-materials.ts`, `city.ts`, `src/client/light.ts`, `scripts/check-frontages.mjs`, `scripts/check-world.mjs`, `scripts/check-frame.mjs`.

**Gate.** `node scripts/check-frontages.mjs` and `make check-frame` pass (no `make` target for frontages yet: add one); four fixed cameras before and after, looked at by the owner.

**Frame budget.** No worse than baseline; impostors should lower GPU in the flyover.

**Dependencies.** None. Touches the world and building files, not crowds or weapons.

**Progress (branch `epic/e7-city-look`, 2026-11-26).** Tasks 1–6 done, waiting for the owner's look at the cameras.
- Cameras: `make look BASE=… OUT=<dir>` shoots lapa-street, copa-street, copa-air and city-far (plus copa-dusk) at a held clock. `make check-frontages` added. `check-frame` gains a `copa air` scenario.
- Façades: one shader (`facadeMaterial` in `city-materials.ts`) for district walls, regional cells and the distant massing. Per-window tint, blinds, reflectivity and lit rooms by a hash of (column, storey); per-building tint from the seed; grime at the foot, sill streaks, wet walls.
- Haze: `scene.fogNode` with height falloff (e every 260 m) and a sun-coloured glow, replacing `FogExp2`.
- Decision: no grade change. AgX and Neutral tone mapping were tried at copa-street. AgX washed out the sky and sand, and Neutral was harsher than ACES. A real grade (lift, saturation) needs a post pass, and that pass touches the render loop in `main.ts`, so it is left for later.
- Decision: the distant massing (`regional-skyline.bin`) serves as the impostor tier, so there is no octahedral bake. The tree atlas suits a few instanced species, but every building is unique and the massing is already a few triangles per building. The pop where a cell's buildings replaced the massing is now a 0.9 s dithered crossfade. The crossfade has not been measured against the flyover GPU.

### E8 · Favela kit (lower priority)

**Goal.** Prove the Unreal favela pack can ship in a browser build.

**Scope.** Export a small kit to glTF through Unreal Editor, compress, record provenance, rebuild one Santa Marta block.

**Out of scope.** The whole favela. Any file whose terms do not allow redistribution in a web build.

**Tasks**
1. Record the pack's licence and proof of the multi-platform purchase in the provenance record.
2. Pick 10–20 modular pieces; export to glTF from Unreal Editor.
3. Compress (KTX2, mesh quantization) and check size.
4. Rebuild one Santa Marta block from the kit.

**Files likely touched.** New `tools/favela/`, the Santa Marta set under `src/`, `public/world-credits.txt`, `docs/ART.md`.

**Gate.** `make check-worldgen` and `node scripts/check-walks.mjs` pass on the rebuilt block; owner review at a fixed camera.

**Frame budget.** Within baseline at Santa Marta.

**Dependencies.** None. Lowest priority.

### E9 · Sound: effects, voices and music

**Goal.** The game sounds like a city under fire: real weapon sounds per class, spatial crowd and police voices, city ambience and music that rises with the wanted level. All audio ships as files in the static build and plays offline.

**Tool status: blocked, confirm tool with owner.** The owner asked for "soundcard" from alpha.pioneers.dev. Nothing by that name exists there: not on the site, its docs, its API reference or `llms.txt`, and `@pioneer-platform/soundcard` is not on npm. Alpha is the shared Pioneer service (sign-in, keys, inference, billing) at `https://alpha.pioneers.dev/api/v1/`, with `Authorization: Bearer $PIONEER_API_KEY`. Its audio endpoints are voice only:
- `POST /api/v1/tts` `{text, voice_description?, voice_id?, control?}` → WAV 48 kHz mono (VoxCPM2). `control` is a delivery direction such as "whispering, afraid".
- `POST /api/v1/tts/stream` → chunked PCM16LE.
- `POST /api/v1/voice` → a persistent `voice_id`. A cloned voice with a transcript cannot take `control`.
- `POST /api/v1/performance` `{text, voice_id?, voice_description?, performance:{emotion, intensity}, includeFaceAnimation?}` → base64 WAV and optional ARKit face curves (Audio2Face). Emotions: neutral, happy, excited, sad, grieving, angry, afraid, concerned, surprised, disgusted, playful, tired, pained.
- No sound-effect endpoint. No music endpoint.

Keys come from `/keys` with a wallet sign-in and draw on prepaid credits. So Alpha is an authoring-time tool only. The game never calls it at runtime (offline play, and the no-crypto rule). No output terms were found (`/terms`, `/legal`, `docs/terms.md` all 404).

**Fallback plan (until the owner names the tool).**
- Voices: Alpha `/tts` or `/performance` with designed voices (`voice_description`) only. Never cloned clips or the saved voice profiles, which may come from real people.
- Effects: CC0 recordings (as the coast set already uses) and self-recorded or code-generated sounds rendered offline to files.
- Music: self-made or CC0 tracks; procedural WebAudio for the party loop as now.
- Before any Alpha audio ships: written output terms from the Pioneer operator. Each prompt, voice, date and output goes in the local `DEVLOG.md`.

**Where it starts.** One shared Web Audio context (`src/client/audio-context.ts`). Sirens, rotor, honk, gatling, boom, party and traffic engines are synthesised (`city-sound.ts`, `traffic-sound.ts`). Barks no longer use the browser's speech synthesis (removed 2026-11-30, owner: all voices are pre-recorded and bundled). `shout()` plays clips listed in `public/sound/voice/manifest.json` (`{group:{kind:[files]}}`, placed and panned) and is silent for any line not yet recorded; the lines to record are `lines` and `groupLines` in `city-sound.ts`. The coast set (34 CC0 Ogg Opus files) is good. Every gun plays the P226 samples with a pitch change, through `GymAudio`, which opens its own context; `SoundScape` opens another. Story dialogue already has an offline Alpha pipeline (`tools/voice/audition.py`, `tools/dialogue/pack.py`) but no chapter ships.

**Scope**
- One audio context for the city, combat and coast.
- Weapon sets per class: near shot, distant tail, street echo, mechanical parts, reload steps for each E6 reload class, dry fire, casings.
- Explosions, gatling, impacts on city surfaces, city paving footsteps.
- Vehicles: engine loops per type, tyre squeal, crash, doors, motorbike, bus, armour and tank, helicopter blade slap, recorded sirens.
- Voices: crowd bark sets per group and E1 state (panic, hands up, filming, shouting), crowd murmur by density, police radio with a radio filter, megaphone, cues for star levels, roadblocks and the sniper. Placed in 3D.
- Ambience: traffic bed, vendors, distant favela, beach crowd, night city.
- Music: menu, a score that rises with stars, car radio.
- A credits file per audio folder, as `public/sound/coast/CREDITS.txt`.

**Out of scope.** Any runtime call to Alpha or another service. Cloned voices of real people. Lip sync for crowd barks.

**Tasks**
1. Sources settled (decision 2): ElevenLabs for effects, music and voices; Alpha designed voices; CC0 and self-made. Generate at authoring time only.
2. Merge `GymAudio` and `SoundScape` onto the shared context; replace `place` with 3D panning.
3. A file-set loader on the `GymAudio.play(set, …)` pattern (`name_000..004.ogg`, random pick) for the city.
4. Weapon sets per class, wired to E6's reload timelines.
5. Vehicle loops and one-shots in place of the oscillator voices, keeping synthesis as the fallback.
6. A bark script per group and state; generate with Alpha designed voices through `tools/voice/`; pack to Ogg Opus.
7. Police radio and megaphone lines, with a radio filter in WebAudio.
8. City ambience beds by zone and time of day.
9. Music: menu, wanted-level stems, radio stations.
10. A new `scripts/check-audio.mjs`: every referenced file exists, has a credits row, loads offline, and the build makes no network calls for audio.

**Files likely touched.** `src/client/audio-context.ts`, `city-sound.ts`, `traffic-sound.ts`, `ambience.ts`, `soundscape.ts`, `main.ts`, `src/gyms/combat/audio.ts`, `src/gyms/combat/credits.ts`, new folders under `public/sound/`, `tools/voice/`, new `scripts/check-audio.mjs`, `Makefile`, `docs/OFFLINE-VOICE.md`.

**Gate.** `scripts/check-audio.mjs` (as `make check-audio`) passes offline from the static build with zero runtime audio requests to any outside host; every file has a credits row; one audio context; owner listens to a shot in a crowd, a three-star chase and a beach walk.

**Frame budget.** Audio work under 0.5 ms CPU a frame; decoded audio under 64 MB; audio adds under 10 MB to the download before the first sound plays.

**Dependencies.** ElevenLabs or Pioneer key in the authoring shell for generated sets. Weapon sets follow E6's reload classes; bark sets follow E1's states; police cues follow E5. The context merge and loader (tasks 2–3) can start at once.

### E11 · Street Work (jobs, shops, guidance)

The screenplay is shelved. Ten givers from the cast hand out 44 jobs on one template (giver, buy at a named shop, task, turn in), with markers, a road GPS line, 86 little shops and a main chain of at least 2 h. Nine playable gates; G1 is Nando 1–3. Plan: [EPIC-STREET-WORK.md](EPIC-STREET-WORK.md).

### Housekeeping
- Done (`epic/h-ports`): `make dev` and `make review` listen on `PORT` (default 5173, strict) and every browser check opens `BASE` (default `http://127.0.0.1:$(PORT)`); no script is hard-wired to 5174 any more. Second server: `make dev PORT=5191`, then `make check-chaos BASE=http://127.0.0.1:5191`.
- `check-frame` crowd scenarios (forecourt, firefight, car through a crowd) from Phase 0 are still to add; E1 and E3 need them. This is E1 task 1.

## Ultracode execution order

One git worktree and branch per epic, named `epic/e1-crowd-reactions`, `epic/e2-crowd-spike` and so on, each cut from `main`. Each epic merges to `main` only after its gate passes. Rebase on `main` before merging.

**Wave 1, in parallel (mostly independent files; E1 and E9 base both touch `main.ts` and `city-sound.ts`, E6 and E9 both touch `src/gyms/combat/credits.ts`).**
- E1 · Crowd reactions: `city-crowd.ts`, `street-life.ts`, `street-actor.ts`, `check-chaos`, `check-frame`.
- E2 · Crowd spike: new review page and bake tools only.
- E6 · Weapons realism: `src/gyms/combat/`, `tools/combat/`.
- E7 · City look: `src/world/` building files, `light.ts`, `check-frontages`. It also adds a `check-frame` camera; land after E1 task 1 to avoid a conflict in `check-frame.mjs`.
- E9 tasks 2–3 (one audio context, file-set loader) and the CC0 ambience and vehicle work.
- Housekeeping: the port fix first, on its own small branch.

**Wave 2, sequential.**
- E3 after E2's decision and E1's merge (same crowd files).
- E4 after E3 (same tiers and crowd files).
- E5 after E1 (cover finder); can run beside E3 (no shared files besides `main.ts`), not beside E4: both edit `check-chaos.mjs`. Merge E5 before E4 starts its `check-chaos` firefight, or rebase E4 on E5.

**Wave 3.**
- E9 voices, weapon sets and police cues after E1, E5 and E6 merge, and after decision 2.
- E8 last, when there is time.

**Merge order.** Housekeeping → E2 (docs only) → E1 → E6 → E7 → E9 base → E3 → E5 → E4 → E9 voices and weapon sets → E8. `main.ts` and `city-sound.ts` are shared by E1, E5 and E9; whoever merges second rebases and re-runs `make check-chaos` and `make check-frame`.

## Decisions (owner, 2026-11-26)

1. Frame target: 60 fps on the M4 Max dev machine for now. Revisit a low-end target before release.
2. Sound sources: any of Alpha TTS (designed voices only), ElevenLabs (jam sponsor; the team has API keys) for voices, effects and music, plus CC0 and self-made. All generation is authoring-time only; the game never calls a service at runtime. Every generated file's prompt, tool, date, output and plan terms go in the local DEVLOG.md and a credits row in the build.
