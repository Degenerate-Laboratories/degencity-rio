# WebGPU and multiplayer engineering

> The world-first rebuild supersedes the *Good Business* campaign and its milestone schedule. The material below records the earlier design and review work. [Current game sheet](../GAMESHEET.md) · [Playable world](WORLD.md)

## Stack and repository

| Layer | Choice |
| --- | --- |
| Toolchain | Node.js 26 LTS, npm lockfile, TypeScript, Vite static build |
| Rendering | Three.js `WebGPURenderer`, physically based materials, TSL for original surface and coast effects, and a tested WebGL 2 backend |
| Physics | Rapier 3D WASM, primitive colliders, character capsule and arcade vehicle movement |
| UI and audio | DOM/CSS for accessible UI, low-frequency HUD updates, Web Audio for world and radio, in-package content |
| Room service | Node.js process and `ws`, browser-native WebSocket, RAM-only state behind TLS |
| Checks | TypeScript checks, `node:test` for pure simulation/data checks, Playwright for embed, input, offline and multiplayer smoke tests |
| Festival tooling | Local OpenGame CLI and its private preview. Pin the verified tool release in the lockfile. |

Planned module boundaries:

- `src/client` owns input, cameras, presentation, audio, UI, offline startup and transport.
- `src/sim` owns rules, movement, triggers, collision inputs, timeline, heat and actor state. It accepts inputs and advances only on simulation ticks. It has no DOM or renderer imports.
- `src/content` owns authored data, localized text keys, shared map graph, event sockets and asset metadata.
- `src/review` owns the Museum, Zoo, Map and Gym. Vite emits their concept imagery, reference assets and debug UI to the separate review artifact.
- `src/server` owns lobbies, room lifecycles, validation and authoritative simulation. It builds to `dist-server`.
- `public` holds browser assets referenced by relative URLs. `dist` has the root `index.html` plus browser assets. Do not ship server source, references, concept art, tooling, source maps or a secret in the client artifact.

Use normal client entry points in tests. Keep a local simulation adapter and a remote simulation adapter behind the same client-facing input and snapshot types. The playable campaign can bring up its local adapter without importing the multiplayer client. UI overlays, audio and vegetation changes never block a simulation step.

## Procedural Copa

**Source and play boundaries.** The review Atlas uses a rotated, roughly 9.3 km square with Christ the Redeemer near a corner. It includes Copacabana and the public frontage of Santos Dumont. The source geography makes shoreline, roads and regional bearings comparable. The browser release fills a smaller dense Copa core, then opens original mission pockets at the marina, hill edge, Flamengo and the airport’s public frontage. Use authored routes and compact venue interiors for these transitions. Keep the wider city as backdrop and orientation. [Rio map](RIO-MAP.md)

**Authoritative manifest.** Use one local-meter graph for curving coast, ground height, playable road and sidewalk segments, colliders, doors, cover, interactions and mission spawns. Derive that graph from independently licensed geography and original layout work. Keep source date, license, provenance, reprojection values, attribution and transformation steps with the world data. Server authority and offline solo load the same authored manifest. Parsed source geodata, review bounds and mission venue IDs remain separately inspectable in the Atlas.

**Compile order**

1. Assign stable IDs for district, segment, anchor, door, cover, spawn and mission socket. Verify public road and sidewalk approaches before filling blocks. Market, yacht, mansion and intervention geometry are authored fictional pockets.
2. Reserve door swings, sightlines, lanes, ramps, stairs and playable shore setbacks. Match metric visual meshes to fixed collision proxies. Tag reference surfaces, protected witness waypoints and noninteractive skyline.
3. Use roughly 64 m render cells and seed repeatable content slots from world version, cell, recipe and slot ID. Change signs, planter clusters and parked-car appearance independently of collision, mission anchors and navigation.
4. Write the packaged manifest and asset placement catalog locally at build time. The same stable IDs, graphs and collider descriptors load in browser and service. Compare manifest hash and protocol version on join.

**Runtime.** Keep the starter block and nearby playable road and sidewalk ready for Play. Prewarm adjacent cells while the player hears the opening. Batch static geometry by cell and compatible material. Keep close, medium and skyline visual levels from changing collision or objective reachability. Simulate pedestrians and vehicles on a smaller ring that follows mission or player interest. Authored pockets can stream during a short ride transition after the local objective completes. The audience sees a coherent route and the simulation spends its budget in the current encounter.

**World checks.** Verify reproducible IDs, route reachability on foot and by car, both approaches to mandatory encounters and usable road edges when damage triggers a fallback. Inspect shore, roads and slope alignment from the published geographic and player cameras. Recheck after switching levels of detail and both GPU backends. Use placeholder bounds in the gym to prove the controller and keep their gameplay and art evidence separate.

## Realistic art pipeline

- Keep master scans, VRMs, raw imagery and high-resolution geography out of the release. Classify candidate assets by unconfirmed, review-only or cleared for redistribution. A cleared asset still needs a runtime bake and meter-scale check. Ship only the checked descendants with credits and original data attribution.
- Start with physically based lighting and materials. Keep albedo, normal, roughness and metal response separate. Use one calibration fixture before setting nighttime exposure. Clamp high-gloss and post effect cost where headlights and wet roads overlap. The fallback uses the same restrained material contrast with simpler reflections.
- Prefer GLB, texture sharing and geometry variants for medium/far LOD. Start with 2k close material sets and atlases for repeated facade modules. Measure mesh decompression, mip residency and first visible frame before opting into KTX2. Use lightweight kinematic physics proxies and motion hooks for car doors, tires, garment fit and cover. [Khronos glTF](https://www.khronos.org/gltf/), [KTX2 texture extension](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_texture_basisu)
- Bring one chosen face/body rig, body-shape-correct wardrobe and natural animation through zoo and gym before multiplying variants. Keep audience-facing characters fictional and licensed. Record test photographs at playable camera distance before approving a model or level-of-detail transition.
- Budget rendering by view during actual movement. A close story actor, nearby hero car and dense visible facade occupy most of the high-detail triangle budget. Use instancing for similar background props, baked illumination for stable surfaces and near-contact shadow cues where moving actors need them. [Art direction](ART.md#material-and-model-preparation)

## Coast, surf and environment

At the shoreline, compare the waterline, vegetation and distant hills from the walking camera. [Coast and terrain](WORLD.md#geography-and-movement)

| Layer | Production implementation |
| --- | --- |
| Shared coast profile | Sample distance and tangent from a coastline fit to the packaged geographic reference. Generate a strip mesh or small local field at build time. Feed the same datum to beach materials, water mask, minimap and shore boundary checks. Keep the promenade and legal sand paths above water and preserve access to the steps. |
| Near water | Shore-aligned foaming bands, shallow-to-deep color, wet sand response and restrained glint at playable view angles. The shore distance and wave phase derive a thin animated breaker and a damp band. Keep the crest mesh and spray cues within the water band. |
| Bay and horizon | Broad sea mesh, a continuous sky gradient, depth-aware hazy skyline and hill silhouettes, and time-of-night lighting uniforms. Keep the seam out of all playable camera pitches. Ship a static fallback with the same color gradation and surf edge. |
| Planting | Anchor three promenade palm clusters and small hillside clumps. Vary scale and yaw by seed under path and scenery masks. Near silhouette uses simplified leaf fans. Far clumps use inexpensive upright silhouettes. |
| Sound | One localized breaker loop along the shore and one quiet distance surf bed. Blend between street, shore and steps sound zones. Provide gain, caption equivalents for gameplay cues and predictable audio unlock. |

Start with one water draw plus one optional shore layer on low. Spend the next performance allowance on a credible breaking edge, accurate coastline shape and lighting at eye height. Spot-check beach contacts, foam clipping, night legibility and horizon continuity from the promenade at Posto Azul, moving across Calçadão, and looking over Baía Steps. Compare both backends. The coast ships with a simple readable surf pass even if the animated details hit the budget.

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
| Scene limits for first tuning | About 350 visible draw calls, ≤300k visible triangles and a cap on device pixel ratio at 1.5. Batch repeating surfaces and cap close animated actors in the busy benchmark. Pool up to 24 cars, 32 pedestrians and 12 incident actors with lower limits in Low. |
| Network | <50 KB/s mean downstream per player during standard rounds, server p95 simulation step <16 ms with four players per room. |

**Frame budget, measured 2026-11-26.** `make check-frame` (dev server on 5173) times the game's frame callback on the CPU and its render and compute passes on the GPU (WebGPU timestamp queries under `?profile`) over 300 frames at 1920 × 1080 on a 2× display, and fails when a p95 passes the 60 FPS budget. On an Apple M4 Max the advanced water pipeline (FFT ocean, breakers, underwater, post chain with temporal anti-aliasing) cost 38–51 ms of GPU time a frame; without it the frame takes 3–5 ms of GPU and about 6 ms of CPU. Advanced water is therefore off by default: the map's footer has the setting (stored in this browser, applied by a reload), and `?water=advanced` or `?water=simple` overrides it for one visit. With it off the WebGPU renderer draws straight to the canvas with MSAA. Street-life pools draw only the instance slots in use, and each traffic batch is frustum-culled by a sphere refitted round its cars. Headless frame intervals are vsync-capped and do not show GPU load, so read the GPU figure. Integrated graphics have not been measured.

**Baseline of the restored 2026-11-25 tree, measured 2026-11-26** (`make check-frame`, same machine and size). Advanced water off: frame callback 7.5–8.3 ms median, GPU 4–9 ms median and 8–12 ms p95, 597–730 draws, 2.3–2.5 M triangles, one callback of 105–112 ms at Copacabana while street actors load. Advanced water on: GPU 37.5–49.6 ms median. The Rio cast adds about 2 ms of CPU and 130–150 draws over the 2026-11-21 build.

**Crowd scenarios, baseline before E1, measured 2026-11-26** (`make check-frame`, same machine and size, advanced water off, other agents' servers running beside it, so read the figures as noisy). `forecourt` stands at the Atlântica race start with its 26 spectators; `firefight` fires a round every half second for 10 s at Copacabana and drops the nearest walker with every other one; `car crowd` drives off from the race start. `--only=forecourt,firefight` runs a subset.

| Scenario | Callback median / p95 | GPU median / p95 | Draws | Triangles | Walkers (within 60 m) | Skinned actors | Ragdolls |
|---|---|---|---|---|---|---|---|
| forecourt | 6.7 / 8.5 ms | 6.2 / 11.5 ms | 794 | 2.08 M | 210 (10) | 24 | 0 |
| firefight | 8.4 / 10.7 ms | 4.5 / 10.1 ms | 729 | 2.64 M | 456 (1) | 10 | 2 |
| car crowd | 7.5 / 11.4 ms | 2.6 / 3.5 ms | 614 | 2.11 M | 316 (8) | 24 | 1 |

The firefight and the drive each have one callback of 115–130 ms, when street actors load.

**With E1's crowd reactions, measured 2026-11-27** (same conditions, also noisy): forecourt median callback 6.8 ms and p95 8.5 ms; firefight 7.7 and 10.1 ms; car crowd 6.8 and 9.3 ms. All three are within the baseline. The reaction step costs 0.1 ms or less in the profile. A first version checked the ground ahead of every calm walker in the city and cost 0.6 ms in `canMove` in Lapa, where 663 walkers are live. The check now runs only within 90 m of the player.

Load menu and shell first, then Vite chunks and starter map assets. Keep all required resources in the upload. Async-load physics, audio, world art and optional modes in bounded stages. Large sound, outfits and interiors can finish after initial control. Gate Play on two things only, the starter block’s collision and a supported initialized renderer. Set a timeout with a plain fallback and a Retry action if initialization fails. Try WebGPU, then WebGL2. If both fail, show an actionable desktop compatibility message without starting the game. Resume after a recoverable device or context loss with the same live local visit when possible. WebGPU-only enhancements cannot affect progression. Check native pointer lock and click-drag fallback under the hosted iframe. Test `1024×640`, `1366×768`, `1920×1080`, `2560×1440` and `3440×1440` and resize during play. Host facts and thresholds come from [OpenGame rules](https://opengame.io/rules), [Three.js](https://threejs.org/manual/pages/webgpurenderer) and [Pointer Lock documentation](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API).

### Ported from Slop New York (2026-12-10, docs/NYC-PORT-AUDIT.md wave 1)

- **Instance uploads.** Changing instanced attributes stay on static usage and upload through `uploadFirst(attr,n)` (src/world/instance-upload.ts): only `[0,n)`, only on frames they changed. three.js 0.187 re-uploads a DynamicDrawUsage attribute in full on every render pass, shadow passes included. A range still pending (mesh culled or hidden) is widened, never narrowed, so delta caches such as traffic paint always reach the GPU.
- **Shared uniforms.** The haze uniforms (density, colour, sun glow, sun direction) and `cityNight`/`cityWet` sit in the shared `renderGroup`: one buffer write per render instead of one per draw while the clock and weather move them, on WebGPU and WebGL 2.
- **Anisotropy.** The panel option only raises textures to the device maximum and restores what it raised; with it off, textures keep their authored 2–8× and nothing re-uploads after the loading screen. Before, the default boot lowered every texture to 1×.
- **Tile streaming.** One job queue on a 3 ms frame budget: the player's 3×3 first, nearest first, then outer decks, ground and buildings; decks within one cell of a jump build at once. Cells load within ring 2 and drop beyond ring 3 (kept hidden in between), so crossing a cell edge back and forth rebuilds nothing (probe: 10 rebuilds and p99 133 ms before, 0 and 16.8 ms after).
- **Boot compile.** Boot compiles every pipeline the world can draw: one object per material, layout and shadow flag with culling off, plus `regional.standIns()` for every tile material, its dissolve twin and the skyline's leaving twin, then one warm-up frame that fills the shadow map. About 0.6 s more behind the loading screen; pipelines built during a story drive fell from 163 to about 90. The stand-ins stay hidden in the scene so no tile pipeline is freed and rebuilt at a cell crossing.
- **Pixel ratio.** The renderer draws at most `devicePixelRatio`; `resize()` re-applies the player's setting after zoom or a monitor change and calls `setSize` only when the CSS size changes (a same-size `setSize` reallocates in r187).
- **Shore hashes and loading bar.** ShoreWaves and SurfFoam wrap their time-fed hash inputs below 1024. The loading bar is a compositor-animated fill paced by measured stage times, so it moves while a stage blocks the main thread.
- **Measured.** The frame gate passes on Low (WebGL 2), Medium and High (`check-frame.mjs --tier=`). Low against the old code under the same load: home 720 → 592 draws, copa drive p95 14.6 → 11.3 ms, car crowd 16.3 → 15.0 ms. Tabajaras home view 790 → 634 draws, 3.73M → 2.4M triangles.

### Ported from Slop New York, waves 2 and 3 (2026-12-10)

- **Far crowd.** People beyond the 24 nearest rigs (38 m) draw as one instanced skinned mesh on both renderers (`src/client/cast-lod.ts`), the bone-texture route of the E2 spike below. `make bake-crowd-lod` bakes each street skin's simplified mesh skinned to the 52 humanoid bones (largest error against the full skin 2.5 mm) plus idle, 8 walk, 8 jog and seated frames, which the vertex shader blends. People outside the frustum are skipped on the CPU; lying bodies use a 2.1 m sphere. With a velocity target (advanced water) `positionPrevious` is the skinned position, so motion vectors follow the person. The crowd went from 70–145 draws to 1 at 0.1–0.2 ms GPU; cast-lod.rio is +148 KB gzip and about 6 MB of float textures. Integrated GPUs are unmeasured.
- **Traffic lamps and far bodies.** Each body type's switching lamps (brake, reverse, indicators, beacons, night lenses) are one merged mesh: lenses carry a state bit, cars a `carState` float, and the vertex shader collapses lenses that are off. Beyond 120 m (back inside 105 m) a car draws as one merged far body with per-instance paint and still wheels; far bodies still cast the sun's shadow, whose box reaches about 150 m ahead. Wheels share one mesh per side. Traffic paint had not drawn since the boot compile ran before `instanceColor` existed; batches now create it up front. A copa drive went from about 105 to 75–81 traffic batches by day and 145 to 90 at night.
- **Crowd density.** `src/world/crowd-density.ts` lists the busy places (Atlântica beachfront, N. S. de Copacabana, the metro squares, the Lapa arches, Largo da Lapa, Mem de Sá, Joaquim Silva, the feet of the hill communities), and road class scales them (avenues 1.3, side streets 0.8). Street-life's sidewalk walker chance is `min(0.45, 0.26·busy)`; public walkers keep their seeded placement and hotspots add slower extras from a second seeded stream. An earlier 0.2 base thinned Lapa below check-chaos's 3 walkers within 48 m.
- **Map data out of the code.** districts.json, frontage-plans.json and regional.json are fetched by `src/world/map-fetch.ts` from the loading screen, beside the main chunk, and `map-data.ts` awaits them; Node tools read the JSON imports through Vite SSR. Every importer must read from map-data, or the file ships twice. The main chunk went from 13.2 MB (4.8 MB gzip) to 6.8 MB, JS heap after boot fell about 5 MB, and the map data is cached apart from the code. The dev server still sends the imported copies as well (dev only).
- **Street deck RST2.** street-deck.bin stores Morton-ordered vertices as zigzag-varint deltas and triangles from their lowest vertex as varint deltas: 39% smaller for the same geometry. compile-streets.py's `read_deck` is the one Python reader. The per-tile split waits on src/drive/city.ts, which reads a tile's deck synchronously for car ground.
- **Exposure.** `scripts/grey-card-probe.mjs` found clear midday about 0.8 stop hot (an 18% card read sRGB 176 sun-facing). Exposure now comes from the light clock, `1.03 − 0.43·day·(1 − 0.72·cloud)`: 0.60 at clear noon, back to 1.03 at dusk and night, and it eases to 1.03 inside a tunnel bore or a room, whose linings carry their own light. Asphalt went from 2.7% to about 9% albedo on the deck (0xe1e7ec), 7% on fill roads (0xcdd0cb) and the Babilônia lanes (0xe3ded6).
- **Measured and not ported.** Per-cell prop pools (props are 24–60 triangles; pools added 25–30 draws to save about 100k triangles; the audit's 400–730k were the crowd in the same group). Shadow stand-ins (the sun's shadow map costs at most about 1 ms rendered every frame, and the replaceable casters are about 12% of it). Lean advanced-water attachments (no MSAA there already, 8-bit targets, half-res AO; each post pass costs about 0.8–1 ms whatever its size, so a saving needs fewer passes, which changes the look).
- **Measured.** Frame gate `--big --gate` passes on Low, Medium and High. Against the pre-wave code on a second server under the same load, High: copa drive callback p95 11.6 → 10.3 ms and 746 → 522 draws, car crowd 16.0 → 11.5 ms and 711 → 595 draws, lapa foot 584 → 353 draws. Low: copa drive 600 → 367 draws, lapa foot 481 → 246. The `home` scenario reads frames from the intro film (callback median 0.0) and its draws vary run to run; treat it as a boot check, not a frame measure.

## Crowd rendering (E2 spike)

`make review` → `/review/#gym/crowd-spike` draws one street skin (`city-office`, simplified from 12,917 to 1,750 triangles, 766 vertices, 66 bones, albedo baked to vertex colours) walking a 120 m × 120 m square, three ways. `make bake-crowd-spike` writes the bake (`tools/crowd/bake-crowd-spike.mjs`, 32 frames of the 1.23 s walk clip); `make check-crowd-spike` measures it. Review only: the game does not load any of it.

- **Posed meshes (current until 2026-12-10, when the runtime moved to instanced skinning).** The old runtime approach: four walk poses, one instanced batch per pose, every person's matrix written on the CPU each frame.
- **Vertex animation texture.** Posed positions and normals per vertex per frame in two half-float textures; the vertex shader reads two frames and blends them. One draw.
- **Instanced skinning.** Per bone per frame, the 3 × 4 matrix that takes a rest vertex to its posed place, in a float texture; the vertex shader skins four influences and blends two frames (24 texel reads a vertex). One draw. The bake checks that the bone texture reproduces the posed mesh (largest error 0.2 µm).

All three use the same mesh, lighting and standard material, and move the same people on the CPU every frame. No shadows.

<!-- crowd-spike:start -->
Measured 2026-11-26 by `make check-crowd-spike` at 1920 × 1080 on a 2× display (canvas at 1.5×), 300 frames each. CPU is the crowd update plus render submission; GPU is the render pass from timestamp queries (n/a where the backend gives none); interval is the median frame interval (held at 16.7 ms by the display). Animation textures and download come from the bake: the gzip size of the data each method needs, not what the page fetched.

| Renderer | Method | People | Draws | Triangles | CPU median / p95 ms | GPU median / p95 ms | Interval ms | Animation textures | Download (gzip) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| WebGPU | Posed meshes (current) | 500 | 6 | 0.88 M | 0.40 / 1.00 | 1.08 / 1.13 | 16.70 | 0 KB | 47 KB |
| WebGPU | Posed meshes (current) | 2,000 | 6 | 3.50 M | 0.70 / 1.70 | 2.96 / 3.04 | 16.70 | 0 KB | 47 KB |
| WebGPU | Posed meshes (current) | 5,000 | 6 | 8.75 M | 0.90 / 2.30 | 6.83 / 7.47 | 16.70 | 0 KB | 47 KB |
| WebGPU | Vertex animation texture | 500 | 3 | 0.88 M | 0.40 / 1.00 | 1.04 / 1.12 | 16.70 | 383 KB | 307 KB |
| WebGPU | Vertex animation texture | 2,000 | 3 | 3.50 M | 0.30 / 0.50 | 2.78 / 2.94 | 16.70 | 383 KB | 307 KB |
| WebGPU | Vertex animation texture | 5,000 | 3 | 8.75 M | 0.50 / 0.60 | 5.95 / 6.74 | 16.70 | 383 KB | 307 KB |
| WebGPU | Instanced skinning | 500 | 3 | 0.88 M | 0.30 / 0.80 | 1.03 / 1.06 | 16.70 | 99 KB | 115 KB |
| WebGPU | Instanced skinning | 2,000 | 3 | 3.50 M | 0.30 / 0.40 | 2.79 / 2.84 | 16.70 | 99 KB | 115 KB |
| WebGPU | Instanced skinning | 5,000 | 3 | 8.75 M | 0.50 / 0.60 | 4.96 / 8.16 | 16.70 | 99 KB | 115 KB |
| WebGL 2 | Posed meshes (current) | 500 | 6 | 0.88 M | 0.20 / 0.40 | 2.24 / 2.67 | 16.70 | 0 KB | 47 KB |
| WebGL 2 | Posed meshes (current) | 2,000 | 6 | 3.50 M | 0.40 / 0.50 | 4.80 / 5.41 | 16.70 | 0 KB | 47 KB |
| WebGL 2 | Posed meshes (current) | 5,000 | 6 | 8.75 M | 0.60 / 0.70 | 7.46 / 9.28 | 16.70 | 0 KB | 47 KB |
| WebGL 2 | Vertex animation texture | 500 | 3 | 0.88 M | 0.30 / 0.40 | 2.27 / 2.56 | 16.70 | 383 KB | 307 KB |
| WebGL 2 | Vertex animation texture | 2,000 | 3 | 3.50 M | 0.30 / 0.80 | 4.96 / 5.86 | 16.70 | 383 KB | 307 KB |
| WebGL 2 | Vertex animation texture | 5,000 | 3 | 8.75 M | 0.50 / 0.70 | 9.68 / 11.23 | 16.70 | 383 KB | 307 KB |
| WebGL 2 | Instanced skinning | 500 | 3 | 0.88 M | 0.30 / 0.40 | 2.15 / 6.77 | 16.70 | 99 KB | 115 KB |
| WebGL 2 | Instanced skinning | 2,000 | 3 | 3.50 M | 0.30 / 0.40 | 4.77 / 5.43 | 16.70 | 99 KB | 115 KB |
| WebGL 2 | Instanced skinning | 5,000 | 3 | 8.75 M | 0.50 / 0.60 | 6.41 / 9.31 | 16.70 | 99 KB | 115 KB |
<!-- crowd-spike:end -->

These runs shared the GPU with other agents' browsers, so single GPU figures move by up to 1 ms between runs; an earlier run the same day gave 1.80, 1.64 and 2.49 ms for VAT, skinning and posed meshes at 2,000 on WebGPU. A review rerun (also on a shared GPU) gave 2.88, 1.54 and 1.06 ms, and some medians fell as the count rose (WebGL 2 VAT: 4.66 ms at 2,000, 3.24 ms at 5,000), so the GPU column ranks methods only coarsely. Skinning stayed under 3 ms at 2,000 in all three runs. Rerun serially before quoting a figure as final.

**What the numbers say.** The animation method barely moves the GPU cost: it follows triangles. About 1 ms for 0.9 M triangles, about 3 ms for 3.5 M and 5–7 ms for 8.75 M on WebGPU, whichever method draws them. Neither VAT nor skinning won consistently at 5,000 across the two runs. So the decision rests on draws, CPU, memory, motion quality and what each method can grow into:

| | Posed meshes | Vertex animation texture | Instanced skinning |
| --- | --- | --- | --- |
| Draws in the city | characters × poses (4 walk, 10 in all; up to 430 batches today) | one per character | one per character |
| CPU at 5,000 | 0.9–1.0 ms (a matrix per person per frame, sorted into pose batches) | 0.5 ms (four floats per person) | 0.5 ms (four floats per person) |
| Animation memory per character and clip | none (geometry per pose instead) | 383 KB, grows with vertices × frames | 99 KB float (50 KB half), grows with bones × frames, same for every mesh LOD of that skin |
| 25 characters × 4 clips | 47 KB download each, 10 poses | 38 MB textures, 30 MB download | 10 MB textures (5 MB half), 11 MB download |
| Motion | four poses a cycle, visible stepping, no blending | smooth, blends frames; blending clips needs both clips' textures | smooth; clips blend and cross-fade in the shader, hit and fall clips are more rows |

**Decision.** Instanced skinning from a bone texture is the animated-instance method for both the middle and the far tier. Its GPU cost matched the vertex animation texture within noise, it needs a quarter of the memory at this mesh size and less for coarser meshes, one bone texture drives every mesh LOD of a skin, and it cross-fades clips, which E1 (flee, cower) and E4 (hit and fall clips) need. The vertex animation texture is not adopted: a second pipeline with no measured GPU win. Posed meshes retire for walkers once E3 lands the new tiers. At 2,000 people on WebGPU instanced skinning took 2.79 ms GPU median in the table above, under the 3 ms budget (`make check-crowd-spike ARGS="--gate skin"`).

**LOD ladder** (starting distances; E3 tunes them against `make check-frame`):

| Tier | Distance | Drawn as | Cap | Behaviour |
| --- | --- | --- | --- | --- |
| Hero | 0–25 m | Full skinned VRM actor (`street-actor.ts`), AnimationMixer, gore, injury, ragdoll | 24 (today's cap) | Full physics and injury |
| Middle | 25–70 m | Instanced skinning, 1,750-triangle mesh, four influences, clip cross-fades | about 600 | Cheap steering; baked hit and fall clips (E4) |
| Far | 70–150 m | Instanced skinning on the same bone texture, a mesh of about 500 triangles with one or two influences, walk and idle only | about 2,000 | Statistical placement |
| Cards | 150 m and beyond | Camera-facing impostor cards from a per-character direction atlas (as the trees' octahedral atlas), or culled | as density needs | None |

Transitions are dithered: across a 4 m band both representations draw and a per-instance fade value drives a screen-door (alpha-hash) discard, with 2 m of hysteresis so people on a boundary do not flicker. Crowd budget: about 2 M triangles and 3 ms GPU at 1920 × 1080 on the M4 Max, the owner's target machine for now.

**Not measured in the spike.** Several characters at once (draws are projected above, not measured), shadows, the 500-triangle far mesh, impostor cards, dithered fades and integrated GPUs. E3 measures them in the city.
