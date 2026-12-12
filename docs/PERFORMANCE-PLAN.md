# Supporting low-end computers

The live Windows Chrome/WebGPU baseline had a 180 ms average p95 on the hillside, with 99.8% of frames over 50 ms across 19 reports. Average Play to first frame was 30.7 seconds across three reports. The agreed floor is 30 FPS on the physical Windows laptop. Use p95 at or below 33.3 ms as the first gate during regular gameplay and track p99 separately for stalls. Record p50, p95, p99, resolution, renderer, preset and cold Play to control. Treat the existing anonymous aggregates as a baseline for the live build.

| Order | Change | Evidence required |
|---|---|---|
| 1 | Offer Auto, WebGPU and WebGL 2. Compare both backends at a fixed resolution with simple water. | Same Windows laptop, route, resolution and active gameplay window for both backends. |
| 2 | Set Low before the first frame. Use simple water, limited cast detail, low pixel ratio and no dynamic shadows. | Verify the first rendered frame and compare Low with Medium on the same backend. |
| 3 | Profile actors and traffic. Reduce cosmetic actor animation and distant traffic work while retaining nearby physics, encounters and mission actors. | CPU timings by subsystem and unchanged interaction and route behavior. |
| 4 | Profile scene submission. Reduce distant geometry, vegetation and draw calls by district, using existing LOD and batching paths. | Same route with draw count, triangles and timing, plus silhouettes and road markers checked from player height. |
| 5 | Split the startup street and shoreline payload by location, then request nearby tiles before travel reaches them. | Cold network waterfall and Play to control, plus continuous collision across tile seams and offline resume. |
| 6 | Budget optional asset upload and shader warm-up. Warm first-use effects during safe windows. | Compare first-use stalls and record how much work moved to boot. |
| 7 | Compare the pre-rendered Santa Marta arrival with the real-time shot. Extend the method to fixed scenes after it passes. | Playback, skip, blocked media and time to balcony on Windows. |
| 8 | Offer adaptive resolution with a manual fixed mode. | Load change, recovery and resize occur without oscillation. Use the fixed mode for backend comparisons. |
| 9 | Measure texture and tile residency, then limit the low tier's asset sizes and release distant resources as needed. | Memory and frame-time comparison on a repeated multi-district route. |
| 10 | Set up a repeatable hardware baseline with the owner's Windows laptop, the MacBook Neo and a midrange machine. | Cold start, balcony, motorcycle and raid, with p95 against the 33 ms target and browser errors recorded. |

Keep the same game rules at every graphics tier. Change one measured subsystem at a time after the backend and Low baseline so the effect is attributable.

## Current local build

Renderer selection is available at startup and in Game options. Low uses 0.75× resolution, simple water when selected, no dynamic shadows, four full-detail people and a 650 m detailed forest range. Adaptive resolution is optional. A local Chrome smoke test reached the incoming call under both renderers at 960 × 540. The first physical Windows comparison should retain the same resolution and water mode, with adaptive resolution disabled.

Run `node scripts/compare-renderers.mjs <served-game-url> 20` for a cold launch and matching 20-second balcony samples. The script uses separate browser contexts and runs the backends one at a time. Test the motorcycle route and the raid separately on the same machine. The hosted query adds report FPS, drawing-buffer size, draw calls and triangles to aid comparisons.

## WebGL 2 woodland diagnostic

Run `RIO_WOODLAND_COMPARE=1 node scripts/compare-renderers.mjs <served-game-url> 20`. The same balcony view runs at fixed resolution with three regional woodland settings and one district forest toggle. `woodland=full` draws crowns and nearby trunks, `woodland=canopy` hides trunks, and `woodland=off` leaves out the regional woodland. The comparison also reports the eligible crown and trunk counts, draw calls and triangles. `district-forest=off` leaves the regional woodland in place and removes the separate hillside district forest fallback.

## Copa Beach Lab

Open Museum → Copa Beach Lab. Explore the beachfront on foot or start the scripted Atlântica lap. The lab boots in WebGL 2 at 0.75× with simple water and uses a separate per-tab save. The shooter gym’s rolling chart and percentile calculations are shared with the lab. Download a JSON snapshot for local comparisons. On degencity.ai, automatic campaign metrics put these sessions under `copa-lab` and group the route and woodland variant separately. Compare the same lap segment at matching dimensions.

The full-woodland and regional-woodland-off windows had similar average p95 on Windows at 822 × 353 (75.0 ms across 72 windows and 74.1 ms across nine). The windows span different parts of the route, so compare equal segments before assigning a cost. The museum offers MSAA-off and distant-building-silhouette-off variants. The latter retains nearby buildings, collision and distant terrain. Both variants have their own hosted report labels.

The combined MSAA and skyline-off run averaged 40.2 FPS and 66.6 ms p95 in its first five Windows reports at 822 × 353. The next diagnostic is a cold and warm Atlântica pass with frame stalls marked against lap position, tile construction and first draw. Compare the same route segments across passes.

2026-12-07 decision: the first visit shows a required Low / Medium / High graphics dialog before the world loads. Low is the Copa lab low variant: low preset, WebGL 2 (unless WebGPU is picked explicitly), no antialiasing, no distant skyline. Automated browsers (navigator.webdriver) skip the dialog.

## Gang route checkpoints

Serve a Vite development build and run the same checkpoints against the baseline and candidate on the same machine. The runner uses the game's rendered-frame hook, samples `renderer.info` and JS heap, and records long tasks and Play-to-first-frame separately. The assault checkpoint samples inside the east wicket at the kennel.

```sh
node scripts/perf-gang.mjs http://127.0.0.1:4427/ 15 gang:assault gang:boca gang:climb gang:gate gang:bucket gang:boat
RIO_PERF_CPU=4 RIO_PERF_RENDERER=webgl2 node scripts/perf-gang.mjs http://127.0.0.1:4427/ 15 gang:assault gang:bucket
```

Use `RIO_PERF_HEADED=1` for a visible Chrome window and `RIO_PERF_PRESET=high` to fix the graphics tier. With `RIO_PERF_EXIT=1`, continue through the live bucket and its closing scene, or finish the boat leg and garage handoff in the same tab. The script reports the post-collection JS heap at the end of the sample and after the route exit. The browser CPU throttle applies to the page, so assess the shipping target on the target hardware as well.

## Driving through the crowd · 2026-12-12

Measure the submitted game frames with `make check-frame`. Counting every browser animation callback had included test polling and the position display in the frame rate. The corrected run at the Atlântica forecourt showed a CPU p95 of 19.5–20.9 ms on the review machine.

Each street model keeps its baked idle, walk and jog. The first request for another motion converts it using the model’s rest pose. Later actors with the same skin reuse the finished clip. Vehicle collisions keep the existing reaction, sound, impact and ragdoll. They skip building a separate wound mesh. Film close-ups still use the detailed body effects.

The 1920 × 1080, 2× Chrome WebGPU retest measured 15.4 ms p95 CPU and 16.7 ms p95 frame interval on the crowd drive. It averaged 59 FPS, with a longest interval of 33.4 ms. The separate firefight test still had an isolated 116.7 ms frame.
