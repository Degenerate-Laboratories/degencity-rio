# Local game review

## Ending screenplay review

Run `node tools/ending-review/server.mjs` from the repository root and open the [local ending screenplays](http://127.0.0.1:4389/). Select Deadline, Ransom, Rival crew or Police. Each tab opens on a full voice recording and its continuous screenplay. The rival tab has separate **Kill Tomé** and **Spare Tomé** cuts. Press play once to hear the selected version from start to finish. The active spoken line is highlighted while the track plays. Use **Download dialogue WAV** for the 48 kHz stem and **Download screenplay** for the same cut’s UTF-8 Fountain script. A pending message appears while a matching full recording is being prepared.

The rival tab places its synopsis, crew portraits and branch-specific timeline immediately below the recording. The supporting cast is under a disclosure. **Jump to screenplay** moves straight to the selected cut’s script. The [portrait register](../review/endings/rival-portraits.json) records the source render, underlying game model and crop for each face.

**Shot details** opens the selected scene’s concept art, cast and location reference sheet, timing, sound direction, video prompt and local notes. Existing direct scene links open this section. The spare-Tomé party shares the deadline pool location reference. The bar prelude uses a still from the current playable location. Send corrections or approvals in chat with the ending and line or scene.

Concept images appear when the art record and image are ready. Select one to open the original. **Production notes and video attachments** holds the optional local forms and video takes. **Export review** downloads the screenplay and notes as Markdown. The server keeps review data in `artifacts/private-authoring/ending-review/` and concept images in `artifacts/private-authoring/ending-concepts/`. The earlier 25-scene transcription has its own [playable campaign snapshot](../review/endings/playable-campaign-snapshot.json).

## Game exhibits

Run `npm run review` and open [localhost's review entrance](http://127.0.0.1:5173/review/). The development server binds to loopback. Run `npm run check` for the TypeScript check or `npm run build:review` to produce the static review build in `dist-review`. `npm run preview:review` serves that build at [the local static preview](http://127.0.0.1:4173/review/).

Use the [gym register](GYMS.md) for direct links, first build dates and planned standalone gyms. The [gameplay handoff](HANDOFF.md) defines the next driving and combat tests.

| Room | What to review |
| --- | --- |
| Museum | Read the current game sheet and tour the earlier campaign prototypes. The art gallery links the yacht party and night effects court concepts to their playable labs. |
| Map | Inspect the rotated 9.3 km Rio planning square, the Copa core and landmark anchors. Select a route for its distance and intended role. The road and coast are derived from OpenStreetMap. [Atlas methods and provenance](RIO-MAP.md) |
| Zoo | Inspect realistic CC0 clothed figures, vehicles and a modular façade. Compare lighting, camera angle, metre-scale dimensions and damage. Use the local file control to load a compatible GLB or VRM from disk into the browser. [Asset rights and provenance](../src/content/realistic/README.md) |
| Cash Only | Walk the Maré Alta cash court in first person, take the marked R$18,000 and try to clear the scene on foot or by car. Change the cut and retry to feel the heat and time difference. |
| Animation | Play seven skeletal clips, scrub their timeline and inspect the 66-joint rig. Select **Keyboard gait** to preview in-place transitions with WASD, Shift, C and E. |
| Systems | Start in third person and scroll inward for the same body at eye level. Fight two lookouts with a sidearm or carbine and use the low wall for cover. Movement, driving, search, damage, lighting and live tuning remain in this room. |
| Explosions | Replay a grenade arc, hatchback wreck, helicopter impact or all three in sequence. The sightseeing airframe uses its original separate rotor pivots. Inspect aircraft state, slow motion and the event log. [Airframe source and license](../src/review/effects-gym/assets/README.md) |
| Marina | Pilot the textured bowrider through two buoy gates and brake below three knots at the party yacht. Inspect the aft deck and hull using the two yacht views. A closed-cabin cruiser and tenders are moored nearby. [Vessel sources](../src/review/marina-gym/assets/README.md) |

Use **Review notes** to keep a note by exhibit in this browser and copy it for a review report. Notes stay on the local device. For a useful comparison, record the exhibit or drill, the setting that changed and what you observed.

## Research and design choices

Robin-Yann Storm’s talk describes a gym as a measured playground for player mechanics, a zoo as a gallery that makes asset scale and presentation comparable, and a museum as a curated explanation with working examples. The Copa hub applies that split with authored story panels that cross-link to the assets and the controls the story needs. [Written talk](https://rystorm.com/blog/gyms-zoos-museums-your-documentation-should-be-in-game), [GodotFest recording](https://media.ccc.de/v/godotfest2025-gyms-zoos-and-museums)

Epic’s animation sample exposes multiple obstacle courses and a control panel for comparing movement behavior. The gym uses the same review principle with original obstacles, visible controls, restartable drills and game-specific measurements. [Epic Game Animation Sample](https://dev.epicgames.com/documentation/unreal-engine/game-animation-sample-project-in-unreal-engine)

## Architecture

- **Review entry.** The Vite config builds `review/index.html` to `dist-review`. Source Markdown drives the museum. Photographic boards are loaded in the browser as planning references. [Current boards and sources](concept-art/good-business/README.md)
- **Geography.** The atlas bundles an attributed OSM-derived road and shore extract. Its square is a geographic reference and streaming envelope. Campaign scope targets a denser Copa core and compact authored story locations around the bay. [Map boundaries](RIO-MAP.md)
- **Model kit.** Models share Y-up and metre-scale conventions. The Zoo holds realistic static references. The Animation Gym uses a skinned review rig. Files opened from disk stay in the browser. A model’s visual bounds and its fixed collision rig are separate pieces of data. [Production character pipeline](CHARACTER-PIPELINE.md)
- **Simulation.** Rapier owns collision and scene queries at a fixed 30 Hz. Camera, device input and UI live in the review layer. The same court can compare movement under each lighting setup. [Rapier character controller](https://rapier.rs/docs/user_guides/javascript/character_controller/), [MDN Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API)
- **Robbery drill.** Focus the court and use WASD to move. Look with the arrow keys, a mouse drag or **Capture mouse**. Press E when the cash prompt appears. Quiet starts at two stars with 36 seconds and a closed gate. Pressure starts at four stars with 24 seconds and opens the gate on the take. The hatchback is a close exit with one extra star. Crossing the gate drops one star. Drive the hatchback in the Systems room.
- **Systems drill.** Scroll in to reach first person, then look down to check body framing. Use 1 or 2 to select a weapon, left click to fire, right click to aim, R to reload, X to holster and Q near a cover anchor. Enter lookout range to start the drill. Test a crouched shot into the wall and a clear shot from its edge. Use **Reset court** after clearing the lookouts or losing all health.
- **Effects drill.** Select a preset and **Run test**. Drag the scene or use arrow keys to change the inspection angle. The scenario changes are local to the lab. [Effects study](concept-art/gym-labs/README.md#night-effects-court)
- **Marina drill.** Use WASD, the arrow keys or the on-screen helm. W accelerates and S brakes or reverses. A and D steer when moving. C cycles through Helm, Party deck and Yacht exterior. R restarts the buoy route. [Yacht study](concept-art/gym-labs/README.md#marina-da-glória-yacht-party)
- **Renderer.** The zoo and gym lazy-load their scenes and release GPU resources on navigation. Both select WebGPU first. The query `?renderer=webgl2` forces the fallback for review. The street uses high-range environment lighting, contact shadows, separate surface channels and batched building details. The museum and atlas open without a 3D graphics context. [Three.js WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer)
- **Release boundary.** The playable street study, atlas and photographic boards are a review deliverable. The jam entry has its own build, validation and content budgets.

## Review priorities

1. **Driving.** Use the Systems hatchback as an exhibit baseline and drive the current Rio hatchback through a bend and a grade change. Record which controller and build you are using.
2. **Combat and animation.** Compare both Systems cameras at the same cover edge. In Animation, inspect starts, stops and gait changes at play speed and when scrubbing. Record what the existing hit and defeat feedback communicates.
3. **World and prototypes.** Use the atlas for geography, Cash Only for encounter and retry structure, and Explosions and Marina for their specific timing and handling drills. [Visual review](VISUAL-REVIEW.md)
