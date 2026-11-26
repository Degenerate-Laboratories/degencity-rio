# Gameplay handoff

The owner passed both gyms on November 20, 2026. The current milestone is Act I staged in the city. [Story system](STORY.md) What follows records the gym milestone. It began as two standalone, offline browser gyms. Driving / Racing proves the hatchback and a repeatable timed run. Combat / Movement proves how the player moves, how the models respond to hits, and how a defeat, death and retry play out. Each gym has its own URL, fixtures, reset and results. Link both from the review hub. [Gym register](GYMS.md) · [Delivery dates](PRODUCTION.md)

## Starting point

The public game is a playable world with first-person movement, one drivable hatchback, traffic and offline exploration. Its campaign index has no authored encounters yet. Base the next work on that world and the original venue anchors. The previous story, its seven-mission schedule and the online mode designs are historical planning references. [Game sheet](../GAMESHEET.md) · [World and controls](WORLD.md)

There are two movement and driving implementations today. The city uses [its world controller](../src/world/controller.ts) and [vehicle physics](../src/world/driving.ts). The Systems exhibit uses [its own Rapier simulation](../src/sim/gym.ts). Compare them directly and establish which rules each future gym will share with the city before tuning. Save repeatable evidence from the earlier exhibit for comparison. [Existing exhibits](REVIEW.md)

## Driving / Racing Gym

The first playable is built at [`/gyms/driving/`](http://127.0.0.1:5173/gyms/driving/). It proves race cars, old-style checkpoint racing, a street that breaks and a passenger who shoots tyres, in one sandbox circuit. The simulation lives in [`src/drive/`](../src/drive/) with no renderer or page, so the city can run the same code. [Gym register](GYMS.md) · [Asset record](../src/gyms/driving/assets/README.md)

Both saved references were reviewed on 2026-11-19. [threejs-conference](https://github.com/ektogamat/threejs-conference) at `8cc2059` is a first-person walk through a rainy alley with one parked car, so it is a look reference only: wet-road reflections, tyre smoke, rain and the post stack. [Claude-for-speed](https://github.com/Madni-Aghadi/Claude-for-speed) at `ec093f2` is an arcade racer with no licence file. Its tyre curve, driveline, nitro, drift stabiliser, player arcade layer, rival driver and car roster are ported into `src/drive/`; its cars and engine sounds are a local, Git-ignored pack that has not been cleared to ship.

1. **Car.** A Rapier rigid body on four suspension rays at 120 Hz, with the reference tyre model applied as forces at each wheel. Cars fall at 2.2 g by default so they land hard and stay planted. Six cars share one model and differ by spec. [Car](../src/drive/car.ts) · [Roster](../src/drive/cars.ts)
2. **Race.** A countdown, ordered checkpoint gates, position, wrong way and reset to the last gate, in three modes: circuit laps, sprint, and checkpoints against a clock that each gate extends. Three rivals drive the same car from the course line and steer round traffic. [Race](../src/drive/race.ts) · [Rival](../src/drive/rival.ts)
3. **Street.** Furniture, walkers, motorcycles and traffic stay fixed and cheap until a race car is about to touch them, then become Rapier bodies with the car's momentum. A slow car is stopped by a lamp; a fast one folds it. Walkers and riders go down as eight-segment ragdolls that are retired once still. [Street](../src/drive/street.ts)
4. **Playing dirty.** One key asks the passenger to lean out and shoot the nearest rival's tyres. They choose the target and aim on their own, and range, closing speed and cornering spoil their aim. A flat loses grip, drags, pulls to its side, thumps once a turn and sparks on the rim. Rivals' passengers shoot back. [Passenger](../src/drive/gunner.ts)
5. **Fixture.** A 1.6 km circuit: beachfront straight, braking zone into a tight corner, a fast sweeper, a crest that launches a fast car, a chicane, a tight right and a narrow lane. [Track](../src/gyms/driving/track.ts)

### In the city

The race car runs in the main game behind `?car=<id>`, for example `/?pos=-1041.2,7697.1,-0.289&car=trovao` on the Avenida Atlântica start line. [`src/drive/city.ts`](../src/drive/city.ts) builds the physics ground from the street tiles and the bridge and tunnel strips as the car moves, and stands the car on the city's own ground wherever there is no street. The world controller takes it as an optional `RaceCar`; without the parameter the hatchback is unchanged. `make check-city-drive` covers it headless. [Adapter](../src/client/race-car.ts) · [Controller](../src/world/controller.ts)

`make roads` drives the car round the four race circuits in [`src/world/circuits.ts`](../src/world/circuits.ts) and reports holes, steps and where the car is thrown. Atlântica is clean. The other three still have faults where streets meet tunnels and ramps; the latest list is in the devlog.

### Next

1. **Feel pass with a person at the keyboard**, in the gym and on Atlântica in the city. Every number so far comes from headless checks and scripted browser runs.
2. **Obstacles as physics.** Buildings, traffic and street furniture stop the city car through the yes-or-no `canMove` test with a small rebound. Give the sim building footprints as colliders and bring the gym's street module in for furniture, traffic and walkers.
3. **A race in the city.** Rivals, gates and the passenger on the Atlântica circuit, started from the Posto Onda venue.
4. **Ground cost.** Each new ground cell takes about 55 ms to build and the street deck is loaded twice. Share the city's own tiles and the heights it computes for drawing.
5. **Assets.** Add the car models' source page links to the asset record. Give walkers the skinned models and ragdoll mapping from the Combat gym.
6. **Combat in the city.** Not started.

## Combat / Movement Gym

Use Ironline as a reference for how browser physics, body-aware first person, responsive camera motion, character animation and a repeatable benchmark come together. Set the quality bar with one polished Rio court, one licensed skinned adult model, one fictional sidearm and one active opponent. Author the court and its presentation for Rio. [Ironline README](https://github.com/cktang88/3d-fps#readme) · [First-person framing study](https://github.com/cktang88/3d-fps/blob/130ac2a5c856401ec36e7d35afcfefe40c5801f4/docs/FP_FRAMING.md)

1. **Physical movement.** Use Rapier with a fixed simulation step. Review walk, sprint, strafe, crouch, starts, stops, turns and landings around a step, slope, doorway and solid low cover. Keep movement, cover and shot occlusion in the same physics scene. Verify body clearance and stable foot contact at normal speed. Use the Systems camera as the starting point for switching between third person and body-visible first person. [Fire and movement prototype](../src/sim/gym.ts) · [Animation exhibit](GYMS.md#existing-gyms)
2. **Camera and weapon presentation.** Review idle, ready, aim, fire and reload at the gameplay camera distance. Keep the hands attached to the model, sight alignment stable and the body visible when looking down. Give firing a coordinated animation, sound, restrained camera motion and a surface-specific impact. Include reduced camera motion and judge each cue with the HUD hidden. Use consistent light, shadows and grounded materials in the court. [Character pipeline](CHARACTER-PIPELINE.md)
3. **Reactions and death.** Handle a miss, a blocked shot, a hit the actor survives and a defeat. Review impact reactions while the model stands, moves and crouches. Blend a distinct authored fall into a bounded physics settle. Test the same fall beside a wall and at a step. The actor must settle visibly without hovering, clipping or resuming combat. Keep the player’s downed state readable. Retry restores inputs, stance, ammo, actors and colliders. A further hit on a defeated actor cannot retrigger the fall or award a second result. [Reference animation and performance notes](https://github.com/cktang88/3d-fps/blob/130ac2a5c856401ec36e7d35afcfefe40c5801f4/docs/ANIMATION_RESEARCH.md)
4. **Quality check.** Run the same short route and encounter at normal speed and in slow-motion playback. Capture shoulder and first-person views, a blocked shot, a standing hit, a moving hit, an NPC death and the player’s retry. Record median and 95th-percentile frame times on both renderers at the same resolution. The replay should show any foot slide, camera clipping or physics jump. Add model and weapon variants after the first encounter feels consistent and readable. [Reference benchmark](https://github.com/cktang88/3d-fps/blob/130ac2a5c856401ec36e7d35afcfefe40c5801f4/docs/PERF.md)

### November 25 local city integration

Free roam starts in Lapa with the SPAS-12. The armory shares the court’s 29 imported models and game tuning, plus its launcher and blades. The 43-character street cast covers the entire visible crowd, including riders, responders and all 26 race spectators. The ten nearest moving sidewalk actors jog. The five partial-finger rigs pass the city check. Hits on city actors share the workshop wounds, cuts, detached pieces, bleeding and floor pools. The first-person player uses Léo’s arms. Named adult story passengers ride in their scripted seats. The crowd uses eleven linked Rapier bodies on vehicle impact. E takes over traffic and parked vehicles. [Cast pipeline](CHARACTER-PIPELINE.md) · [City controls](SYSTEMS.md)

## What to carry forward

Give each gym a reproducible start state, an immediate reset and a small instrument panel. Verify the normal standalone URL, WebGPU and forced WebGL 2, mouse-capture fallback where used, and offline reload. Record the build, drill, observation and evidence in the register. Publish short devblog accounts of observed problems, changes and verified results. Keep raw prompts in the local authoring log.

Once both gyms pass, run a short drive and a small fictional encounter in a controlled Rio test area using the accepted systems. Reserve full campaign scripting, final cast and voice work, hosted multiplayer, and additional gyms for later milestones. [Review workflow](REVIEW.md) · [Offline voice pipeline](OFFLINE-VOICE.md)
