# Production and submission plan

The owner passed both gameplay gyms on November 20, 2026, and the active milestone is Act I staged in the city through the story system. [Story system](STORY.md) The gym plan below is kept as the record of that milestone. The previous seven-mission schedule was for the retired Good Business campaign. The world build is the starting point for this schedule. [Gameplay handoff](HANDOFF.md) · [Current game sheet](../GAMESHEET.md)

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

## Submission workflow

1. Run `npm ci`, `npm run check` and `npm run build`. Use the standalone package in `dist/` with its root HTML and local assets. Check that the asset credits match what ships.
2. Use the OpenGame CLI and the creator account to upload the verified package. Check cold entry, input and resize through the hosted preview. Run completion, retry and an offline reload in the standalone build. Record the release ID and actual renderer and timing results.
3. Describe the gameplay and sponsor tools actually in the submitted build. Confirm the exact entered version and record the submission timestamp in the local devlog. [OpenGame CLI reference](https://docs.opengame.io/reference/cli)
