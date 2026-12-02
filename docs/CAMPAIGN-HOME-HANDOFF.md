# Santa Marta campaign home

**Build target** · Replace the opening set behind `/?campaign=1` on `epic/e11-g1-slice`. This is Léo and Luana's Santa Marta laje in prologue scenes 0.01–0.07 and the way down to the lane in 0.08. Read [GAMESHEET](../GAMESHEET.md), [Story system](STORY.md), [the prologue](../game-content/story/screenplay.md#prologue--tomorrow-night) and [Art direction](ART.md). This brief supersedes the one-room footprint and compulsory cleanup in the earlier [Fable handoff](HANDOFF-FABLE.md).

**Start on the authoring checkout.** Open `artifacts/campaign-home/lean/README.md` for the ready-to-place set and `artifacts/campaign-home/load-audit/README.md` for the cold-start benchmark. The first playable review is the real Play button into a furnished living room, a short walk onto the balcony and a return to the dog bed. Use that route to prove the opening frame and ten-second budget before dressing every room.

## Status · 2026-12-01

Built: the house (`src/client/casa.ts`, `casa-kit.ts`, 704 KB of models in `src/client/assets/home`), the restaged prologue with an opening shot over the favela, optional tidying, the dog. Checked in Chrome: all eight scenes play, every doorway and the walk to the hill are passable, the balcony rail and landing hold the player, WebGL2 draws the house, the frame time at home is 6.3 ms median.

Open:
- Loading. Nothing here is done yet: the home still waits for the whole city (20.44 s cold on 20 Mbps).
- The loveseat and stove from the Unreal pack are left out until their licence is matched; a sofa and stove built in code stand in.
- Night and dawn captures, offline replay with the house in the build, and the three cleanup states by hand.

## What players see and do

Open at dusk in a generous, modest home built up over time. A living room with two mismatched couches looks past a shaded, walkable balcony to the real city. A worn enamel gas range, old fridge, steel sink and two-chair table make up the kitchen. Give the bedroom its own door, double bed, printed bedding and a fan. Give the bathroom enough room to turn, with a separate curtained shower, patched tile, a floor drain and a towel hook. The house should read clearly at player height and in watched shots.

Make the building feel assembled by its residents. Where a family extended a wall, let exposed tijolo baiano meet a painted repair. Give the concrete laje a visible edge and support, the balcony a short masonry base and metal guard, and the windows real sills and aluminium frames. Place reused floor tiles, an exposed conduit, hanging laundry and a water tank where they serve the house. Show wear at handles, grout and hems, and let contact shadows ground the furniture. Keep the balcony's city view legible from inside, with neighboring rooflines in the near view and Rio beyond.

Dress the weekend mess in small groups. Let the player pick up clothes from the bedroom floor and couch, a pizza box, cans and wrappers from living surfaces, and used plates at the stove. Each cluster should make sense where a person left it. Put Léo and Luana's dog in a cared-for spot by the living wall, clear of the entrance and cleanup route, with an appropriately sized washed bed, a fresh water bowl, a ball and a rope toy. Start with the packaged standing idle and a short walk. The dog and its things remain in the scene regardless of cleanup.

Let cool balcony light pick out the folds of the dark loveseat. The cream fridge, faded green bedspread and dog's olive cushion can carry softer indoor light from the kitchen. The gas range includes a lowered oven door, so give it clearance or close it in the approved derivative. Keep food residue on the used dishes and Sunday clutter. Preserve a clean work surface for preparing food, clear passage to the shower and visible fresh water for the dog.

## Blockout and marks

Start with a 10 × 9 m inside envelope (local x −5…+5 m, z −4.5…+4.5 m), with a roughly 2 m deep front balcony along a useful part of the +z edge. This is a starting fit against mapped footprints. Verify the actual height, sightline, support, access and neighbor clearance in the game before locking the footprint. The map audit gives a west neighbor near local x −6.3 m at z +1.6 m and a rear neighbor near z −8 m.

| Zone | Suggested placement | Story or play mark |
| --- | --- | --- |
| Living | View side at left, framing the balcony opening | Opening player mark, two couches, dog bed, main window shot |
| Kitchen and dining | View side at right or along the right wall | Cooktop, table and bag mark in clear reach, Luana's arrival coverage |
| Bedroom | Rear left, with a clear bed approach | Léo's bed interaction and the bedroom line of sight |
| Bathroom | Rear right, door opening from the hall | Shower threshold and Luana's shoulders-up film setup |
| Entry and landing | Independent of the balcony opening | Front-door hinge, Dani's knock, stairs and lane connection |
| Balcony | +z, connected openly to the living room | City reveal, supported slab, continuous guard and a way back inside |

Keep the current world anchor for the first pass (`x=-1580.06, y=188, z=3400.59, yaw=1.141`). The lane handover is at `x=-1570.2, z=3409.8, yaw=2`. Check the removed mapped house `way/1019888803/0` and woods clearance in [geography.ts](../src/world/geography.ts) if the envelope changes. Build one real landing and threshold that reads from both sides. Leave about 0.9 m of clear through-route as a blockout target, with the 0.29 m player radius and camera sweep verified in place. Include floor support, blocking, ledge guards and any step surfaces in the same room coordinate frame as the visuals. Camera paths must work from the actual player stance.

## Build on the current campaign code

- [Interiors](../src/client/interiors.ts) owns `casa`, `casaProps`, `VenueKit` and the floor, solid and sight queries. Make the balcony's floor and guard work outside the interior classifier. Align light and roof bounds with the enclosed rooms. Keep simple first-party collision and separable roots for pickups, bag, hinged door and dog.
- [Prologue staging](../src/story/stage/prologue.ts) currently computes casts, camera poses and trigger locations from room-local numbers. The cast parent comes from the front-door mesh. Give the house an explicit stage root and update every shot and interaction mark together. Check entry, shower sightline, table reach, bed approach, knock, and the final lane.
- Make cleanup optional in 0.01. Use F for the nearest eligible item in live reach and give the player a visible Continue action that works with zero items. Keep the choices visible in 0.02 and through the evening. Make standing at a pickup and pressing F once sufficient. A single cancellable interaction scope should release handlers and prompts on leave, skip and restart. A fresh prologue run begins messy.
- Update the screenplay and docs with the implementation and run `make story`. The current reunion lines assume a clean room. Preserve their warmth with a response that works for all cleanup states, or select a short response from the count. This laje has a balcony already, so the later dialogue should wish for one down by the sea. Keep recorded line IDs stable and review affected captions and voice takes. Restage the p01–p04 stills/films when their coverage conflicts with the new space. The existing local still/text fallbacks cover missing clips.
- Verify `/?campaign=1` on Play, plain URL first visit, direct `?story=0.02` through `0.08`, replay and free roam. Set deterministic bag/door defaults for direct scenes. Resolve map Restart and Fast travel while a house beat owns the player's objective, so a teleport cannot strand the campaign. Keep the normal offline solo flow.

## Local asset shelf

The asset shelf is `artifacts/campaign-home/` on this checkout and is Git-ignored. Keep source packs, conversion projects, provenance records and trial outputs there. After rights and in-game checks pass, import only the small set of optimized production files through the existing Vite asset pipeline. External art is allowed for this set. Use first-party geometry for the layout, collider proxies, unbranded replacements and gap pieces.

| Location under the shelf | Use |
| --- | --- |
| **`lean/`** | **Start here for the build.** Eleven browser-tested GLBs total 1,107,596 bytes. They cover both couches, gas range, animated Shepherd, bed, bowls, rope, shirt, towel, shower curtain and one bunch of bananas. `procedural/fixtures.mjs` builds the balcony, sink and fridge against the real VenueKit. Its companion room-details module adds a double bed, toilet, shower, towel hook and dog ball. `README.md` gives placement, pivots, captures, source licenses and decoder setup. |
| `favela/` | Source snapshot (Unreal 5.0 packages), 41 selected meshes, export scripts and manifests. Use `glb/preview/` for alternate layout trials, `glb/baked/` for source-resolution review and `glb/geometry/` for custom materials. Includes wall/opening modules, balcony and guard, couch, appliances, mattress, clotheslines, cookware, pizza box and cans. |
| `dogs/` | `candidate/german-shepherd.glb` contains eight clips. Start with `idle-breathing` and `walk`. The package has no lie or sleep clip, and the run clips need paw contact work. The publisher's itch.io license and browser review are in this folder. |
| `props/` | CC0 furnishings and ten original GLBs for the dog corner, shower, basin and floor laundry. Use `props/README.md` for sizes and source licenses, and `props/review/prop-contact-sheet.jpg` for the visual selection. |
| `baseline/` | `campaign-0.01-sunday.png` from Play and `campaign-0.02-home.png` from the arrival beat, both at 1600 × 900 on Chrome WebGPU. Match these frames for before/after comparisons. |

The local favela package likely matches Leartes Studios' South American Slums, based on the 797 texture packages, 531-mesh-class catalog and Nanite content. The project records the owner's multi-platform purchase. Record the exact seller/license terms for the acquired copy before packaging it for browser distribution. Use deterministic conversion tools for the exports and retain source-specific restrictions. [Publisher catalog](https://cosmos.leartesstudios.com/environments/south-american-slums-favela) · [Fab listing](https://www.fab.com/listings/07914592-74b5-4ae1-9f0f-b6ea31b202be) · [Fab Standard License](https://www.fab.com/eula)

## Art and loading budget

Give the house one material language. Use shared geometry for the shell, masonry and rails. Reuse the city's hollow-brick texture and existing surface maps for plaster, tile and cloth where appropriate. Place the original bed, toilet, shower and ball recipes. Build plain chairs, plates, cans and the folded pizza box from simple shapes. Instance repeated elements. Keep unique silhouettes and authored motion in the compact meshes. Load each once with the game's Meshopt-enabled Three.js loader. The staged fixtures reuse VenueKit geometry. The fridge, sink and balcony occupy eight instanced batches together. The bedroom, bathroom and dog-ball recipes use eleven batches together. Cross-room batching depends on placement and interior visibility. Leave each cleanup cluster separately addressable.

Budget **1.20 MB** for the eleven new binary models plus the eight fixture recipes. The measured total with raw code is **1,117,521 bytes**. Run `node artifacts/campaign-home/lean/check-budget.mjs` on the local checkout. This allowance sits **inside** the game's 12 MB compressed limit before control. Count all initial code, fonts, decoders, textures, city data and cast against that larger limit. Start from a new browser profile, serve the static OpenGame build and click Play as soon as it appears. At 20 Mbps and 60 ms RTT, time from navigation until a visible Santa Marta frame accepts movement. Aim for the internal eight-second target and require less than ten seconds. Record first menu, control, actual key movement, bytes and requests separately. [Game-wide budgets](TECH.md#startup-and-performance)

Show the complete opening composition on the first controllable frame. Prioritize the room, contact lighting, near rooflines, basic city silhouette, required cast and visible furnishings. Use the time the player spends in 0.01 to stream later sets, distant city detail, traffic, beach and race content. Make shared preloads route-aware on the default first visit as well as `?campaign=1`. Direct later-scene links still need their own cast and street readiness. Prioritize the foreground until control before filling the offline cache. Verify the first lane exit under throttling and a replay after the cache finishes with the network disconnected.

The pre-remodel OpenGame build reached 0.01 in 5.67–6.12 s on three fresh localhost visits. On a 20 Mbps / 60 ms cold visit it took 20.73 s with 40.69 MB across 219 completed page requests. The coastal HDR (5.45 MB), street deck (5.22 MB), compact hatchback (5.04 MB) and compressed main module (4.24 MB) together cost almost 20 MB. The main module began executing at 11.68 s. Trace the dependencies in [the preload list](../src/client/preload.ts) and [the boot sequence](../src/client/main.ts) before spending more time reducing home textures. Replacing the default Lapa start also requires changing the boot-time waits and moving the prologue cast and collision into the first bundle. Importing the small room alongside the eager city initialization would keep both on the critical path. The original stored OpenGame package was 169.61 MB against the 60 MB ZIP target. Local evidence and the repeatable browser harness are in `artifacts/campaign-home/load-audit/`.

After fixing the first Play press and the offline inventory, the local OpenGame release still took **20.44 s** to reach control on that connection. The first press queued at 0.223 s and real movement registered at 20.55 s. The page completed 229 requests totaling 39.52 MB before control. A later cold localhost run took 12.37 s, including 5.52 s in the interval between the forest and ocean-compile marks. With the static server stopped after cache installation, the same release opened offline in 5.40 s and accepted movement. The staged home has yet to enter this build. Run the same test again after integrating it.

## Acceptance

1. Block out the route and hardware first. Walk from spawn to every target, across the balcony threshold, around the bed, through the shower room and outside to the lane. Sweep body and camera against walls, furniture and rail, and check rendered surfaces against colliders. Confirm outdoor floor support in either renderer.
2. Prove one hero furnish in the room before promoting a batch. Compare neutral renders and the playable close shot for scale, texture, normals, texture colour space, roughness and material channels. Remove real branding or use original variants. Inspect mesh and texture size, LOD and draw budget. Treat Unreal bakes as candidates requiring review of tiling, layered materials and scale.
3. Capture matching playable views at dusk, deep night and dawn. Include the opener from Play, balcony-to-city view, kitchen, bedroom, shower threshold, dog corner and 0.08 lane. The home should still read warm and cared for when the optional mess is gone.
4. Complete the prologue after no cleanup, partial cleanup and full cleanup using the intended inputs. Assert that remaining clutter persists into 0.02 in each case and the dog corner stays dressed. Check replay, direct scene links, skips and map exit/restart. Run `make check-story` and the city frame gate along with the real-input walkthrough.
5. Build the static game, verify normal WebGPU and `?campaign=1&renderer=webgl2`, then play after disconnect from the cached build. Measure the before/after home frame time, draws, GPU memory and bytes shipped. The service worker precaches the packaged files, so review download and cache install as well as visible frame time.
