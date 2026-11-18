# WebGPU and multiplayer engineering

## Stack and repository

| Layer | Choice |
| --- | --- |
| Toolchain | Node.js 26 LTS, npm lockfile, TypeScript, Vite static build |
| Rendering | Three.js `WebGPURenderer`, TSL materials and a tested WebGL2 backend path |
| Physics | Rapier 3D WASM, primitive colliders, character capsule and arcade vehicle movement |
| UI and audio | DOM/CSS for accessible UI, low-frequency HUD updates, Web Audio for world and radio, in-package content |
| Room service | Node.js process and `ws`, browser-native WebSocket, RAM-only state behind TLS |
| Checks | TypeScript checks, `node:test` for pure simulation/data checks, Playwright for embed, input, offline and multiplayer smoke tests |
| Festival tooling | Local OpenGame CLI and its private preview. Pin the verified tool release in the lockfile. |

Planned module boundaries:

- `src/client` owns input, cameras, presentation, audio, UI, offline startup and transport.
- `src/sim` owns rules, movement, triggers, collision inputs, timeline, heat and actor state. It accepts inputs and advances only on simulation ticks. It has no DOM or renderer imports.
- `src/content` owns authored data, localized text keys, shared map graph, event sockets and asset metadata.
- `src/server` owns lobbies, room lifecycles, validation and authoritative simulation. It builds to `dist-server`.
- `public` holds browser assets referenced by relative URLs. `dist` has the root `index.html` plus browser assets. Do not ship server source, references, concept art, tooling, source maps or a secret in the client artifact.

Use normal client entry points in tests. Keep a local simulation adapter and a remote simulation adapter behind the same client-facing input and snapshot types. The playable campaign can bring up its local adapter without importing the multiplayer client. UI overlays, audio and vegetation changes never block a simulation step.

## Procedural Copa

**Authoritative input.** Store one local-meter description containing the curving coast, ground heights, two loop roads, centerline and sidewalk graphs, playable edges, authored interiors, points of interest, cover, approach paths and spawn sockets. Keep the six named blocks fixed. Generate facades, plant clusters, parked-car visuals and event variation inside those constraints.

**Compile order.**

1. Resolve stable IDs for district, road, installation, door, spawn, cover and mission sockets. Establish ground elevations and lane/foot connectivity before visual generation.
2. Fill each fixed block with seeded facade and prop recipes. Reserve door swings, sightlines, lanes, sidewalks, ramps, stairs, spawns, shoreline and objective space. Shared collision proxies and interactable anchors are part of the authored manifest.
3. Use a 64 m render cell and seed variations from stable values such as world version, block ID, recipe and stable slot ID. A content seed cannot move a mission or collision anchor. Select variation by seed and stable slot order, so generation, eviction and room joins never change it.
4. Write the static world manifest at build time. The server and browser load the same identifiers, graphs and collider descriptors. Hash the authoritative manifest and pair it with protocol version on join. Render cells can stream or rebuild without changing movement or authority. Use lightweight silhouettes at map edges and beyond the bay.

**Runtime.** Keep the starter cell and its adjacent roads, collision and actors ready for Play. Prewarm the next block and needed shaders during the first conversation or travel. Nearby buildings and props use separate batches per cell with material atlases. Distant buildings collapse to low-detail shells. Pedestrian animation and avoid checks use a ring nearer the player than decorative building visibility. Bound active vehicles, foot actors and effects globally across a four-guest room, then prioritize mission and player-relevant actors. Use cheap waypoints for traffic and pedestrians. NPC paths and all failed routes remain inspectable in a local debug overlay.

**World checks.** Verify stable IDs and the manifest across build order changes. Validate that each mandatory marker can be reached on foot and by its documented driving approach, every round gate is traversable and blocked routes leave the planned alternate. Audit exits for all three car shapes. Every shore edge, street slope, doorway and staircase must be usable with high and low quality on the same collision data.

## Coast, surf and environment

The Rio reference study informs the shoreline, layered vegetation and sky. Build a small original scene for views from the ground. [Reference findings](RESEARCH.md#degencitys-rio-map-and-waterpro-v2-environment)

| Layer | Production implementation |
| --- | --- |
| Shared coast profile | Sample distance and tangent from an authored curved coastal polyline. Generate a strip mesh or small local field at build time. Feed the same datum to beach materials, water mask, minimap and shore boundary checks. Keep the promenade and legal sand paths above water and preserve access to the steps. |
| Near water | Two low-amplitude bands aligned to the coastline with an original shallow-to-deep color ramp and view-angle glint. The shore distance and wave phase derive a thin animated breaker and a damp band. Keep the crest mesh and spray cues within the water band. |
| Bay and horizon | Broad low-detail sea mesh, a continuous sky gradient, hazy slab and hill silhouettes, and time-of-night uniforms. Keep the seam out of all playable camera pitches. Ship a static fallback with the same color gradation and surf edge. |
| Planting | Anchor three promenade palm clusters and small hillside clumps. Vary scale and yaw by seed under path and scenery masks. Near silhouette uses simplified leaf fans. Far clumps use inexpensive upright silhouettes. |
| Sound | One localized breaker loop along the shore and one quiet distance surf bed. Blend between street, shore and steps sound zones. Provide gain, caption equivalents for gameplay cues and predictable audio unlock. |

Avoid full FFT oceans, multi-pass optical water, underwater animals, swimming and terrain simulation for this entry. Budget one water draw plus one optional shore layer on low. Spot-check beach contacts, foam clipping, night legibility and horizon continuity from the promenade at Posto Azul, moving across Calçadão, and looking over Baía Steps. Compare both backends. The coast ships with a simple readable surf pass even if the animated details hit the budget.

## Simulation and transport

- Use a fixed **30 Hz** simulation tick. Render at display cadence. Limit catch-up work to four steps and drop accumulated work after long stalls. Consume each one-shot input once. Use seeded random state in the local sim. Online state is reconciled from snapshots rather than relying on exact client/server physical determinism.
- Browser sends bounded input frames at up to 30 Hz with input sequence, flags, view and movement axes. Client never chooses score, items, damage, heat or vehicle control. Match readiness, seat claim, interact and result updates have stable IDs to tolerate duplicates. Always rebuild authoritative state on room reset.
- Snapshot state at **15 Hz**. Interpolate remote actors behind approximately 100 ms of snapshots. Predict own ordinary movement and steering, using acknowledgments to reapply pending inputs. On mismatch, smooth small offsets and snap at recovery or large corrections. Start with compact JSON and only change format if measured bandwidth requires it.
- On join send `protocolVersion`, `worldVersion` and supported renderer state. Server responds with current phase, session handle, spawn and baseline snapshot, or actionable incompatible/full/ended state. Only reconnect ticket holders can resume the same room slot.
- Authoritative socket validates origin, message shape, input bounds, rates and session scope. Cap request bodies, update frequency and room count. Drop stale snapshots for a slow client, disconnect excessive queues and release seats cleanly. Use exact preview and production origin values from the actual host. Keep room allocation and validation separate from public lobby listing.
- Rooms expire on empty after the reconnect grace, and close at the two-hour room limit after the current round. A process restart ends rooms. Browser shows the choice to rejoin the public list or play solo. Use one region with a measured four-player ceiling before expanding. Retain minimal service health metrics and use no session recording or gameplay data retention. Hosting must provide an operational TLS endpoint and access to aggregate health.
- Expected load check is four guests plus full ambient on one target room, multiple disjoint rooms, two recent reconnects and clean separation of results. Validate the optional service in OpenGame’s actual iframe before promoting public rooms. [OpenGame multiplayer guide](https://docs.opengame.io/guides/multiplayer)

## Startup and performance

| Metric | Internal target |
| --- | --- |
| First visible menu | ≤2 s on a controlled 20 Mbps / 60 ms connection, with a local HTML fallback |
| First playable zone | ≤8 s from cold navigation with immediate Play. Measure the OpenGame target of <10 s and hard limit of 30 s to any rendered frame. |
| Initial compressed payload | ≤12 MB before control, target ≤60 MB whole ZIP |
| Target desktop | 60 FPS median at 1080p on Apple M-series and Windows integrated desktop-class graphics. At least 45 FPS median at 1080p in the busy street benchmark and 30 FPS on Low at 720p on fallback hardware. |
| Frame and memory | Near 16.7 ms median at 60 FPS. Busy street p95 ≤33 ms and no steady climb over a 20-minute loop. Target <600 MB peak on the host’s three-minute capture. |
| Scene limits for first tuning | About 350 visible draw calls, ≤300k visible triangles, cap device pixel ratio at 1.5, pool up to 24 moving ambient cars, 32 pedestrian actors and 12 incident actors. Lower limits in Low. |
| Network | <50 KB/s mean downstream per player during standard rounds, server p95 simulation step <16 ms with four players per room. |

Load menu and shell first, then Vite chunks and starter map assets. Keep all required resources in the upload. Async-load physics, audio, world art and optional modes in bounded stages. Large sound, outfits and interiors can finish after initial control. Gate Play on two things only, the starter block’s collision and a supported initialized renderer. Set a timeout with a plain fallback and a Retry action if initialization fails. Try WebGPU, then WebGL2. If both fail, show an actionable desktop compatibility message without starting the game. Resume after a recoverable device or context loss with the same live local visit when possible. WebGPU-only enhancements cannot affect progression. Check native pointer lock and click-drag fallback under the hosted iframe. Test `1024×640`, `1366×768`, `1920×1080`, `2560×1440` and `3440×1440` and resize during play. Host facts and thresholds come from [OpenGame rules](https://opengame.io/rules), [Three.js](https://threejs.org/manual/pages/webgpurenderer) and [Pointer Lock documentation](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API).
