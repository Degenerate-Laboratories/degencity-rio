# Production and submission plan

The playable campaign follows Léo from the prologue to three leads in Rio. The motorcycle, route objectives, Coruja compound and five endings use the saved single-player city. Two choices have separate films for each crew, for seven films total. Act I remains available for authoring on the dev server. [Campaign handoff](CAMPAIGN-GAMEPLAN.md) · [Current game sheet](../GAMESHEET.md)

The gym schedule below records the driving and combat milestones.

## Work order

These are proposed 2026 targets in Central time. Record actual first playable dates and commits in the gym register.

| Target window | Deliverable | Exit check |
| --- | --- | --- |
| Nov 19–22 | Driving / Racing Gym. Race cars as Rapier bodies on a compact street circuit with checkpoint races, a breakable street and a passenger who shoots tyres. First playable built Nov 19. | A player can start, complete and retry a timed run. Brake, corner and grade tests have repeatable results. |
| Nov 20–29 | Combat / Movement Gym. Prepare one licensed rig while the driving fixture comes together, then integrate physics, one fictional sidearm and one opponent. | Repeat a route with solid cover, body-visible first person, synchronized shot feedback, clear hit reactions, a death that settles against the world and a clean retry. Record normal-speed, slow-motion and frame-time evidence. |
| Nov 30–Dec 6 | Short Rio integration pass. Use the approved movement, driving and combat behavior in a controlled test area. | A player completes a drive and encounter with a clear start, result and reset. Existing road and shore checks pass. |
| Dec 7–11 | Playtest and produce a candidate. Focus on input, readable reactions, camera, restart and performance. | First-time players can finish the loop. Build from the lockfile and verify both renderers, an offline reload and a complete run. |
| Dec 12–16 | Hosted preview and submission. | Check a fresh desktop browser, confirm the package, credits, actual upload and entered version. |
| Dec 17–18 | Fix release blockers and reserve time for a replacement upload. | Verify the exact submitted release on the host. |

OpenGame entries close **December 18, 2026 at 11:59 p.m. PT** (December 19 at 1:59 a.m. CT). Schedule the first upload ahead of the deadline so there is time to clear hosted checks. [OpenGame official rules](https://opengame.io/rules)

## Release scope

Ship a cohesive solo loop with an understandable objective or a replayable challenge. Keep the single Play action and offline world entry. Evaluate the two gyms separately and bring the accepted parts into the game in time for the candidate. If the integration slips, favor a polished, replayable loop from the system that is ready. Reserve the full linear campaign, expanded cast, additional vehicles and weapons, and multiplayer for a later milestone. [World baseline](WORLD.md) · [Gym acceptance checks](HANDOFF.md)

## Minimum hardware

The [low-end performance plan](PERFORMANCE-PLAN.md) tracks the Windows baseline, renderer comparison and the work needed before setting the minimum spec.

The campaign targets a physical MacBook Neo on AC power. Use the public Play path with default graphics settings for the baseline. Record cold launch, the Santa Marta prologue, the dawn motorcycle ride, the police convoy and piloted helicopter flight through **M → Cheats → Board a helicopter here**. For the gameplay windows capture the actual renderer and drawing-buffer dimensions, frame p50/p95/p99 and long-frame counts. Record the AC state on the device. The campaign reports platform and renderer families, so a macOS report alone gives no hardware-specific result. The Neo run is pending. [Hosted reporting](HACKATHON-HOSTING.md#campaign-performance-reports)

## Local performance recording

For the first-play check, pet Farofa at the balcony, interrupt the apartment call, resume cleanup and meet Luana. Drive along a wall and steer away, then check the side entrance at the raid. Friendly markers should leave faces visible at close range. A hit should show the health change immediately, including with reduced motion. The phone and the HUD should agree on the current objective.

`make check-frame` uses the development probe once per game frame. Other callbacks in the same browser refresh, including the test harness, must not count as extra frames. Check both the interval between frames and the CPU time of the game loop.

The first visit offers the graphics choice while the main bundle downloads. When the player starts a fresh campaign, the game can prepare Léo and Luana during shader compilation. It loads the apartment dialogue first and requests the city jobs and other story recordings on leaving home. The frame check reads the dev renderer callback once per submitted frame. The coordinate display and the browser automation also schedule callbacks, so counting all animation callbacks inflated the previous FPS result.

Open **Settings → Performance** or press **F3** to show the overlay. Its frame times cover the last five seconds of game renders. The graph marks 33 ms. The CPU readings measure update/AI and render submission time on the main thread. Shooters are live people currently aiming or firing.

`make dev` records one JSONL file per page load in `artifacts/perf-logs/`, even with the overlay off. Rows include the graphics preset and renderer, player position, campaign step, and frame samples. The recorder flushes every five seconds and on page exit. Mission changes, checkpoint loads, loading waits and stalls over 100 ms have their own event rows. Start tags identify direct links such as `?gang=gate` and checkpoints chosen under **Load game → Test starts**.

- `make perf-summary` reads the most recently written log.
- `make perf-summary ARGS="artifacts/perf-logs/<session>.jsonl"` reads a specific run.
- `make perf-summary ARGS="--diff a.jsonl b.jsonl"` reports B minus A for each scene and step. Percentiles pool the actual frame intervals from each group. Seconds count time covered by those intervals.
- `make check-perf-log` starts a dev server for the Chrome check. Pass `BASE=http://127.0.0.1:5173` to reuse a server.

## Submission workflow

1. Run `npm ci`, `npm run check` and `npm run build`. Use the standalone package in `dist/` with its root HTML and local assets. Check that the asset credits match what ships.
2. Use the OpenGame CLI and the creator account to upload the verified package. Check cold entry, input and resize through the hosted preview. Run completion, retry and an offline reload in the standalone build. Record the release ID and actual renderer and timing results.
3. Describe the gameplay and sponsor tools actually in the submitted build. Confirm the exact entered version and record the submission timestamp in the local devlog. [OpenGame CLI reference](https://docs.opengame.io/reference/cli)
