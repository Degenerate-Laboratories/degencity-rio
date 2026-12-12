# Gym register

First recorded dates use the earliest source commit for each playable entry. All dates are Central time. Start the review hub with `npm run review` and use the direct links below. The Museum, Map and Zoo are review exhibits with their own purposes. [Review workflow](REVIEW.md)

## Existing gyms

| Gym | First recorded | Status and use |
| --- | --- | --- |
| [Systems](http://127.0.0.1:5173/review/#gym/controls) | 2026-11-18 · `c882c2b` | Prototype room for player controls, driving and tuning. The body-visible first-person camera, cover, weapons and two lookouts were added later that day in `f23977b`. Current defeated opponents use a crouch pose. |
| [Cash Only](http://127.0.0.1:5173/review/#gym/cash-only) | 2026-11-18 · `6a5b904` | Archived campaign drill with two pressure levels, foot and car exits, and retry. Useful for checking an encounter with a clear objective and an exit. |
| [Animation](http://127.0.0.1:5173/review/#gym/animation) | 2026-11-18 · `6a5b904` | Seven-clip skeletal viewer with scrub, orbit and keyboard gait. Useful for testing locomotion and model deformation. |
| [Explosions](http://127.0.0.1:5173/review/#gym/effects) | 2026-11-18 · `f23977b` | Scripted effects lab for repeatable timing and playback. The helicopter exhibit was updated that day in `54c09d6`. |
| [Marina](http://127.0.0.1:5173/review/#gym/marina) | 2026-11-18 · `f23977b` | Bowrider, buoy gates and low-speed boarding approach. Vessel models and deck views were updated that day in `54c09d6`. |

On 2026-11-19, all five rooms opened from their direct routes in Chrome on WebGPU and forced WebGL 2. The gameplay code was at `fd53cea`.

## Planned standalone gyms

| Gym | Proposed entry | First playable target | Actual first build | Status |
| --- | --- | --- | --- | --- |
| Driving / Racing | [`/gyms/driving/`](http://127.0.0.1:5173/gyms/driving/) | 2026-11-22 | 2026-11-19 · live at [degencity.ai/gyms/driving/](https://degencity.ai/gyms/driving/), Worker `3227eb77`, source not yet committed | First playable. One Rapier scene at 120 Hz: five fictional cars on suspension rays with a ported arcade tyre model, circuit, sprint and checkpoint races against three rivals, breakable street furniture, ragdoll walkers and riders, traffic that turns physical when hit, and a passenger who shoots tyres on one key. Clearcoat paint, underglow and a turbo blow-off. Sound is synthesised. [Asset record](../src/gyms/driving/assets/README.md) |
| Combat / Movement | [`/gyms/combat/`](http://127.0.0.1:5173/gyms/combat/) | 2026-11-29 | 2026-11-19 · live at [degencity.ai/gyms/combat/](https://degencity.ai/gyms/combat/), Worker `ab46e0de`, source not yet committed | First playable. One Rapier scene at 60 Hz for movement, cover, shot rays and 11 bone-driven hit zones. Body-visible first person and a shoulder view, layered recoil and audio, hit flinches, a 0.24 s authored fall into a limited-joint ragdoll that freezes once still, and retry. Assets are credited stand-ins. [Asset record](../src/gyms/combat/assets/README.md) |

Combat / Movement evidence, 2026-11-19, Chrome on WebGPU at 1280 × 720: `make check-combat` passes the headless movement, shot, settle, retry and replay checks. `node scripts/check-combat-gym.mjs <url>` passes the built package: the scripted route at normal speed and 0.25× (16.7 ms median and p95 frames), a round blocked by cover, standing and moving hits, a defeat that settles in about 4 s, a spent round on the body and Enter to retry. Gyms are verified on WebGPU only, the main game's renderer. Known gaps: the player's own shadow is missing from the first-person camera, gait speeds are set by eye, and the gym and city still use separate controllers.

On 2026-11-24, the live combat gym held a 16.8 ms p95 both online and after disconnect at 1280 × 720 in Chrome on an M4 Max, with zero gameplay requests or WebSockets. The same machine also held 16.8 ms p95 at 4× Chrome CPU throttling and in forced WebGL 2. The reported Windows stutter remains unverified on Windows hardware. The court renders a 4,096² shadow map and a scene normal/depth pass for ambient occlusion, followed by the lit scene and bloom. A viewport at 1.5× pixel ratio renders 2.25× as many pixels as the same viewport at 1×. Long frames can also exceed the five-tick catch-up cap, which discards simulation time.

The top-left Performance panel opens on Play and charts the last ten seconds of foreground frame, main-thread CPU and sampled GPU timings. It also shows frame percentiles, stalls, ticks per second, discarded simulation time, render size and draw counts. **H** toggles it with the gameplay HUD. **P** toggles the drill panel. The opening notice explains automatic reports and gives players an opt-out. **Send report now** and the graphics selector are above the graph. [Report schema and analysis](HACKATHON-HOSTING.md#combat-performance-reports)

**Auto** starts in Balanced. Balanced draws one scene pass, caps the buffer at 1.5 megapixels and 1× pixel ratio, and updates 1,024² shadows up to 30 times a second. Auto switches to Low after two four-second windows dominated by 25–100 ms frames with spare main-thread time. **Low** caps the buffer at 1 megapixel and 0.75× pixel ratio and disables shadows. **High** restores the 4,096² shadows, the ambient occlusion prepass and bloom. The explicit presets remain fixed. [Low graphics entry](https://degencity.ai/gyms/combat/?quality=low)

Worker `a5245ee6` on 2026-11-24 passed live Play and panel checks in Chrome on both renderers and accepted a WebGPU report. That short Mac sample had a 16.8 ms p95, two frames above 200 ms, and 393.7 ms of discarded simulation time.

Worker `90e7aaab` passed the top-left layout, H toggle and automatic report in live Chrome. Analytics Engine returned the report. The preceding build also received a Windows WebGPU report at 1920 × 868 with 33.44 FPS, 41.6 ms frame p95, 5.4 ms main-thread CPU p95, 0.5 ms simulation p95 and 27.2 ms sampled GPU p95.

The camera audit caught a shot crossing the vertical pole when cosmetic kick was added after the input clamp. The rendered pitch and shot aim now stay within ±89°. Camera and viewmodel springs subdivide long updates, and the fixed-step loop advances all six ticks of a 100 ms frame while preserving the fractional remainder for interpolation.

The court now uses Davi Vale and Lia Nascimento from the original clothed cast handoff. The Cast selector chooses either character or an alternating group. Play opens with the SPAS-12 shotgun and ten unarmed runners. Five follow the west circuit and five follow the east circuit. The Court drill selector also offers one, two or three combat opponents. The Weapon selector offers all 29 models from the low-poly pack, plus the court launcher and two blades. The number row keeps ten quick slots. **1** equips the city pistol with the Glock 17 model, **2** the automatic with the Uzi model, **3** the SPAS-12, **4** the M16A4 and **5** the minigun. Hold the left mouse button for automatic fire. The Player panel shows base damage in game HP and the pellet count for shotguns. Each loadout keeps its own ammo when you switch. A matched barrel cluster chains once per barrel. Cover blocks blast damage, and Enter restores the court. **B** restores the single-opponent sidearm drill for a comparable baseline.

The **Bloody Mess workshop** link opens a separate drill in the combat gym. It runs the full workshop tool suite against selectable Davi and Lia bodies and adds the court’s firearms. The court uses the same cast with persistent surface wounds, weight-contour mesh cuts, detached physics joints, fitted organs and finite blood loss, plus pooled drops and floor stains for crowd testing. Damage continues after defeat without a second score; Enter restores every opponent. Body damage + blood can be disabled for the baseline drill. The workshop runs its original interactive body, injuries, dismemberment, circulation and blood tuning. Both report effect-update CPU time and workload counts. [Workshop provenance](../src/gyms/combat/workshop/README.md)

Driving / Racing evidence, 2026-11-19, Chrome on WebGPU at 1280 × 720: `make check-driving` passes the headless checks for all five cars (0–100 km/h in 3.5–5.1 s, 282–340 km/h), braking, cornering, a handbrake turn, an exact input replay, a flat tyre, furniture that stops a slow car and folds for a fast one, a walker and a rider settling as ragdolls, the passenger's shot open and blocked, the race rules, and a two-lap dirty race with street life (0.20 ms a step). `node scripts/check-driving-gym.mjs <url>` passes on the dev server, the built package and the live site: entry and Play, keys driving the car to 75 km/h in 2.6 s, reset, the passenger popping a parked rival's tyre, an eight-gate sprint to the results (16.7 ms median and p95) and restart. Known gaps: no person has driven it yet, so steering help, camera and penalties are untuned by feel; engine, turbo and impact sounds are synthesised and unheard; walkers are plain segmented figures; rivals average about 100 km/h a lap; two car bodies keep higher triangle counts because they dent when decimated; the car models' licence is recorded as stated by the project owner, without page links.

**Driving / Racing · 2026-12-12.** Taller low gears let Rua, Ninho and Perua reach 100 km/h with one shift. The hatchbacks and Cavalaque gained rear grip, and both bikes now use their city frontal areas for drag. In `make check-driving` all 15 vehicles reached 100 km/h in 3.69–5.91 s. Cavalaque reached 323 km/h, up from 260. Trovão retained its 3.69 s launch and 340 km/h top speed.

## Showroom · 2026-12-12

During play press slash followed by X and enter `carshop`. The city pauses while the showroom is open. Enter opens the selected model’s customization panel. Escape steps back. Fit & assign saves the build for that model and places the player in the vehicle. Prices are quotes. The saved build survives a reload, the spawned vehicle does not.

Imperial shares Grand Tourer with Jaguar. Its roof basket is optional. Brake upgrades affect pedal stops. The handbrake and reverse keep their factory response. The two bikes show their city speed caps in the showroom. Their paint and performance upgrades carry over to the road. The lamp and finish previews only appear on the stand.

Run `node scripts/check-showroom.mjs http://127.0.0.1:4463 --stills` against the dev server, adjusting the port as needed. Add `--pt` for Brazilian Portuguese. The check covers an older Imperial save, both viewport orientations, controls, pause, parts, brakes, assignment and reopening.

## Gyms in the main game

November 25 local build. Free roam shares the court’s 29 weapon models, launcher, blades, fire patterns and magazine handling. The shotgun starts equipped. The entire city crowd uses the Rio cast. Ten nearby walkers jog. Firearms, blades and vehicle impacts use the gym’s wound, severing and bleeding systems in city coordinates, including street-level pooling. The wheel holds six entries per page. Keys 3 and 5 select the shotgun and minigun. [City loadout](SYSTEMS.md) · [Street cast](CHARACTER-PIPELINE.md)


Recorded 2026-11-19, source not yet committed. The main game now runs both gyms' systems in the open city by default. `/?car=hatch` keeps the original hatchback with none of this.

| From | In the game | Where |
| --- | --- | --- |
| Driving / Racing | The player's car is a gym race car on the gym's 120 Hz Rapier simulation, 2.5 times its listed mass, driving on the real street tiles, bridges and tunnels and off them. Obstacles push it aside without stopping it. | `src/drive/city.ts`, `src/client/race-car.ts`; `/?car=<id>` picks the car |
| Driving / Racing | Breakable street: the city's mapped lamps and traffic lights, and bins, carts, fruit stands, café sets, benches, hydrants, signs, cones and walkers along the sidewalks. City traffic turns into loose bodies when hit. | `src/client/street-life.ts`, `src/drive/street.ts` |
| Combat / Movement | On foot the player carries the gym's sidearm with its rig, sound and effects. Left button fires, right button aims, R reloads. A round is answered by the physics world, walkers, traffic, terrain and buildings. | `src/client/city-gun.ts` |
| New | Police heat: one to five stars from what is wrecked or shot. Patrol cars, then a fire engine, an armoured unit and a tank drive to the player. Officers stand by stopped cars and fire; the tank shells. Health, a knocked-down screen and a restart at the district start. | `src/client/heat.ts`, `src/world/traffic.ts` (`dispatch`, `recall`) |
| New | Wild traffic: about one car in four is a supercar, the wedge pickup, the formula car or a lorry, each about 5,000 triangles. | `src/world/traffic-fleet.ts`, `src/world/traffic-model.ts`, `src/world/traffic-assets/wild/`, `tools/cars/lod.mjs` |

Not carried over yet: the gym's opponent with cover and hit zones, the shoulder camera, races with rivals and the passenger gunner in the city, sirens, and car damage states.

A first playable build has a direct URL, a representative drill and a working reset. When a gym reaches that point, fill the actual date and commit. For later milestones record the date, commit or build ID, drill, renderer and what passed or failed. Keep the latest evidence linked from its row. [Handoff and acceptance checks](HANDOFF.md)

### Davi and Lia body damage · 2026-11-25

The original cast replaces the previous court and workshop bodies. `node scripts/check-combat-cast.mjs <origin>` verifies both actors in the static package on WebGPU and WebGL 2, including rendered shot wounds, ten separated court pieces, independent opponents, organ floor collision and reset while disconnected. The WebGL workshop passes actual firearm pointer input, ten cuts with both ends capped, finite circulation and reset. Type checking, simulation checks and the public build pass. Later on 2026-11-25 the script was narrowed to WebGPU, the game's renderer, and both actors and both workshop bodies passed again on the review server along with the playable drill. A court hit now costs 5–8 ms of main-thread time, down from 17–27 ms; a single severing cut costs 25–48 ms. Simultaneous ten-part cuts still produce long frames; the stress pass does not establish a Windows performance budget.

### Ten-runner drill · 2026-11-25

The ten-runner drill passed 30 simulated seconds of continuous movement on both circuits. In local Chrome at 1280 × 720, the static build passed weapon switching, held fire, reload, court clear, retry and switching drills after disconnect on WebGPU and forced WebGL 2. Both short ten-runner samples recorded a 16.7 ms median and p95 frame time.
