# Local game review

Run `npm run review` and open [localhost's review entrance](http://127.0.0.1:5173/review/). The development server binds to loopback. Run `npm run check` for the TypeScript check or `npm run build:review` to produce the static review build in `dist-review`. `npm run preview:review` serves that build at [the local static preview](http://127.0.0.1:4173/review/).

| Room | What to review |
| --- | --- |
| Museum | Read the updated gamesheet, explore seven modern missions and three ending routes, and open each mission’s four-frame concept board. The character exhibit compares cast biographies with photographic wardrobe direction. |
| Map | Inspect the rotated 9.3 km Rio planning square, the Copa core and landmark anchors. Select a route for its distance and intended role. The road and coast are derived from OpenStreetMap. [Atlas methods and provenance](RIO-MAP.md) |
| Zoo | Inspect realistic CC0 clothed figures, vehicles and a modular façade. Compare lighting, camera angle, metre-scale dimensions and damage. Use the local file control to load a compatible GLB or VRM from the attached SSD into the browser. [Asset rights and provenance](../src/content/realistic/README.md) |
| Gym | Test movement, cover, aiming, search, damage and driving in a Copa street study. Switch between daylight, blue hour and night. Repeat the same drill after tuning and use **Copy tuning** to share settings. |

Use **Review notes** to keep a note by exhibit in this browser and copy it back to the conversation. Notes stay on the local device. For a useful comparison, record the exhibit or drill, the setting that changed and what you observed.

## Research and design choices

Robin-Yann Storm’s talk describes a gym as a measured playground for player mechanics, a zoo as a gallery that makes asset scale and presentation comparable, and a museum as a curated explanation with working examples. The Copa hub applies that split with authored story panels that cross-link to the assets and the controls the story needs. [Written talk](https://rystorm.com/blog/gyms-zoos-museums-your-documentation-should-be-in-game), [GodotFest recording](https://media.ccc.de/v/godotfest2025-gyms-zoos-and-museums)

Epic’s animation sample exposes multiple obstacle courses and a control panel for comparing movement behavior. The gym uses the same review principle with original obstacles, visible controls, restartable drills and game-specific measurements. [Epic Game Animation Sample](https://dev.epicgames.com/documentation/unreal-engine/game-animation-sample-project-in-unreal-engine)

## Architecture

- **Review entry.** The Vite config builds `review/index.html` to `dist-review`. Source Markdown drives the museum. Photographic boards are loaded in the browser as planning references. [Current boards and prompts](concept-art/modern/README.md)
- **Geography.** The atlas bundles an attributed OSM-derived road and shore extract. Its square is a geographic reference and streaming envelope. Campaign scope targets a denser Copa core and compact authored story locations around the bay. [Map boundaries](RIO-MAP.md)
- **Model kit.** Models share Y-up and metre-scale conventions. The static people are casting and material references. Rio-specific clothing, facial rigs and animation are production work. User-selected SSD files remain browser-local. A model’s physical visual bounds and the fixed collision rig are separate pieces of data.
- **Simulation.** Rapier owns collision and scene queries at a fixed 30 Hz. Camera, device input and UI live in the review layer. The same court can compare movement under each lighting setup. [Rapier character controller](https://rapier.rs/docs/user_guides/javascript/character_controller/), [MDN Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API)
- **Renderer.** The zoo and gym lazy-load their scenes and release GPU resources on navigation. Both select WebGPU first. The query `?renderer=webgl2` forces the fallback for review. The street uses high-range environment lighting, contact shadows, separate surface channels and batched building details. The museum and atlas open without a 3D graphics context. [Three.js WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer)
- **Release boundary.** The playable street study, atlas and photographic boards are a review deliverable. The jam entry has its own build, validation and content budgets.

## Review priorities

1. **Story and cast.** Compare M3’s yacht, M4’s mansion, M5’s market and the three M7 destinations. Review the character silhouettes and pick an SSD outfit or rig to test locally.
2. **Geography.** In the atlas, toggle between the full square, north-up and the Copa core. Review the Marina and Santos Dumont corridor priorities.
3. **Street realism.** In the gym, compare the road, mosaic tile, façade, glass, lamps and vehicle in daylight and after dark. The same controls run in each mode.
4. **Game feel.** Walk and sprint the same lane. Try the stairs, low bar, cover cue and braking. Compare modest sensitivity and field-of-view changes on the same drill.
