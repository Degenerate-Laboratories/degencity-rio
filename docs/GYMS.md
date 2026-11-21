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

Driving / Racing evidence, 2026-11-19, Chrome on WebGPU at 1280 × 720: `make check-driving` passes the headless checks for all five cars (0–100 km/h in 3.5–5.1 s, 282–340 km/h), braking, cornering, a handbrake turn, an exact input replay, a flat tyre, furniture that stops a slow car and folds for a fast one, a walker and a rider settling as ragdolls, the passenger's shot open and blocked, the race rules, and a two-lap dirty race with street life (0.20 ms a step). `node scripts/check-driving-gym.mjs <url>` passes on the dev server, the built package and the live site: entry and Play, keys driving the car to 75 km/h in 2.6 s, reset, the passenger popping a parked rival's tyre, an eight-gate sprint to the results (16.7 ms median and p95) and restart. Known gaps: no person has driven it yet, so steering help, camera and penalties are untuned by feel; engine, turbo and impact sounds are synthesised and unheard; walkers are plain segmented figures; rivals average about 100 km/h a lap; two car bodies keep higher triangle counts because they dent when decimated; the car models' licence is recorded as stated by the project owner, without page links.

## Gyms in the main game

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
