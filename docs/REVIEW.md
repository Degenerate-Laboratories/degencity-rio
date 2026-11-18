# Local game review

Run `npm run review` and open [localhost's review entrance](http://127.0.0.1:5173/review/). The development server binds to loopback. Run `npm run check` for the TypeScript check or `npm run build:review` to produce the static review build in `dist-review`. `npm run preview:review` serves that build at [the local static preview](http://127.0.0.1:4173/review/).

| Room | What to review |
| --- | --- |
| Museum | Read the gamesheet, open individual story missions and ending consequences, compare character profiles, and inspect the concept boards at full size. The systems exhibit links to the playable tests. |
| Zoo | Inspect the original small models under the same camera and scale conventions. Compare silhouettes in front, side and three-quarter views. Change vehicle damage state and look for readable changes at a glance. |
| Gym | Walk, sprint, crouch and jump through authored obstacles. Run the cover, search and vehicle tests from known starting positions. Click in the view to test the reticle on the bullseye. Change a tuning value and repeat the same drill. |

Use **Review notes** to keep a note by exhibit in this browser and copy it back to the conversation. Notes stay on the local device. For a useful comparison, record the exhibit or drill, the setting that changed and what you observed.

## Research and design choices

Robin-Yann Storm’s talk describes a gym as a measured playground for player mechanics, a zoo as a gallery that makes asset scale and presentation comparable, and a museum as a curated explanation with working examples. The Copa hub applies that split with authored story panels that cross-link to the assets and the controls the story needs. [Written talk](https://rystorm.com/blog/gyms-zoos-museums-your-documentation-should-be-in-game), [GodotFest recording](https://media.ccc.de/v/godotfest2025-gyms-zoos-and-museums)

Epic’s animation sample exposes multiple obstacle courses and a control panel for comparing movement behavior. The gym uses the same review principle with original obstacles, visible controls, restartable drills and game-specific measurements. [Epic Game Animation Sample](https://dev.epicgames.com/documentation/unreal-engine/game-animation-sample-project-in-unreal-engine)

## Architecture

- **Review entry.** The Vite review config owns `review/index.html` and `dist-review`. The core planning Markdown stays authoritative for the museum. Its compiled exhibit copy and concept art are only included in the review output.
- **Model kit.** Canvas views use original procedural Three.js assets in `src/content`. Models share Y-up, +Z forward, metres, and a ground-level origin. Their meshes act as early shape studies and remain replaceable behind catalog IDs. The gym owns collision volumes independently.
- **Simulation.** The gym advances gameplay state at a fixed 30 Hz. Rapier handles player world collision and scene queries. Camera, device input and UI live in the browser-facing review layer. The gym is the first place to validate metrics before carrying them into campaign code. [Rapier character controller](https://rapier.rs/docs/user_guides/javascript/character_controller/), [MDN Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API)
- **Renderer.** The zoo and gym lazy-load their canvas views and dispose on navigation. Both use Three.js WebGPU with its WebGL 2 fallback. The query `?renderer=webgl2` forces the fallback for review. The museum is usable without a graphics context. [Three.js WebGPURenderer documentation](https://threejs.org/manual/pages/webgpurenderer)
- **Release boundary.** Review files, concept boards, local notes and test-only controls belong to the development build. The future OpenGame build has its own entry and output.

## Review priorities

1. **Story and cast.** Open M2 and M7. Check whether the recording, choices and trade-offs are understandable. Compare each major character's written role with their pose and silhouette.
2. **Model scale.** Orbit the hatchback, van, garage and station. Check wheel-to-body proportions, door size and landmark readability. Compare at least two vehicle states under the same camera.
3. **Game feel.** Walk and sprint the same lane. Try the stairs, low bar, cover cue and braking. Compare modest sensitivity and field-of-view changes on the same drill. Use **Copy tuning** to share the settings.
4. **System feedback.** Trigger a search and finish it from the marked area. Drive and damage the hatchback. Check whether the current state and recovery action are obvious from the world and HUD.
