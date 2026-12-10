# Slop New York → DegenCity Rio: what Rio lost or never had, ranked by payoff

**Scope.** I compared New York at c6426ce with Rio's current working tree. The new range 536a907..c6426ce holds 50 commits, not 40 (`git log --oneline 536a907..c6426ce | wc -l`). Items from that range are marked **[new <hash>]**. I kept only claims that a skeptic marked CONFIRMED or PARTIAL. Before writing, I re-checked the top claims myself: graphics.ts:12 and :110-126, traffic-art.ts:65, :163 and :166, light.ts:38-45, and regional-city.ts:383-390.

**Rio's baseline** (docs/TECH.md:86-99):
- 597–794 draws and 2.1–2.6 M triangles, against a target of about 350 draws and ≤300k triangles.
- 6.7–8.4 ms of CPU in the frame callback on an M4 Max.
- PERFORMANCE-PLAN.md reports a Windows p95 of 75 ms at 822×353. A frame that slow at that size is limited by draw count and CPU, not pixel fill, so draw and CPU fixes come first below.

**One fact the readers missed.** `scripts/check-grammar.mjs` (untracked, reports only, not wired into the Makefile) already measures the map gaps. Its last run (test-results/grammar/summary.md, 2026-12-10) found:
- G1: 305 dead ends, plus 507 dead service-road ends.
- G2: 164 buildings standing in streets.
- G3: 104 runs with no sidewalk, 3,832 m in total.
- G4: 1,498 junctions with no traffic control.

Use it as the pass/fail test for the map items (Part C).

---

## A. Frame time and hitches

### 1. Upload only the instances in use, and stop using DynamicDrawUsage — [new 12b7da7] (New York already did this in trees.js)
- **New York:** traffic.js:131-136.
  ```js
  function flagRange(attr, n) { attr.clearUpdateRanges(); attr.addUpdateRange(0, n * attr.itemSize); attr.needsUpdate = true; }
  ```
  - Lamp and paint state are written only "when a slot changes hands or its lamps change" (:139-162).
  - The reason is in trees.js:1006: "three.js re-uploads a DynamicDrawUsage attribute in every render pass of every frame (both shadow cascades + the scene pass, ~7 MB/frame here)".
  - The same pattern is used at buildings.js:610-616, storefront-details.js:145-150 and pedestrians.js:1373-1375.
- **Rio now:**
  - traffic-art.ts:65 `mesh.instanceMatrix.setUsage(DynamicDrawUsage)` on 60–80 batches, each sized `max=cap+64=106` (traffic.ts:42, :110).
  - :163 sets `instanceMatrix.needsUpdate=true` with no range. :166 flags `instanceColor` every frame.
  - The same pattern is at road-lighting.ts:21 (220 lamps that are only re-placed after 16 m of travel at :35, yet uploaded on every pass because `castShadow=true`), cast-lod.ts:56, bondinho-cabins.ts:102, marina-harbour.ts:132, casa.ts:378, and street-life.ts:152/211/219/228.
  - Grepping `addUpdateRange|updateRanges` in src finds nothing.
  - Rio's vendored code already does it right: vendor/coast/world/vegetation/InstanceLOD.js:186-193, CDLOD.js:202, GrassField.js:820.
- **Gain:**
  - The mechanics are confirmed in Rio's three.js 0.187. Attributes.js:162 re-uploads whenever `usage === DynamicDrawUsage`, once per render call (Geometries.js:314-322). WebGPUAttributeUtils.js:276-282 writes the whole array when no range is set.
  - Traffic alone is about 106 × 64 B × 60–80 ≈ 400–540 KB per frame, plus colours, before the shadow pass. Uploading only the live instances is about 25–40 KB.
- **Effort:** S. Files: traffic-art.ts, road-lighting.ts, cast-lod.ts, street-life.ts, bondinho-cabins.ts, marina-harbour.ts, casa.ts.
- **Risk:** low. If `count` is raised without a re-flag, a stale instance shows. Keep `needsUpdate` but add the range.

### 2. Global uniforms in the shared render group — [new e4de807]
- **New York:** lighting.js:243-244 and :310-311, `uniform(...).setGroup(renderGroup)` on the fog, haze and sun uniforms. The commit says: "so changing them doesn't rewrite every object's uniforms".
- **Rio now:**
  - light.ts:38-44 builds `density:uniform(.00021)`, `uniform(fog.color)`, `uniform(fog.glow)` and `uniform(sunDirection)` inside `scene.fogNode`, so every fogged material carries them.
  - city-materials.ts:9 `export const cityNight=uniform(0),cityWet=uniform(0);`
  - `apply()` runs every tick (light.ts:111-118). The values change every frame through dawn and dusk (about 12% of a 24-minute day) and during each 30 s weather ease.
  - Grepping `setGroup|renderGroup` in src and vendor finds nothing.
- **Gain:**
  - In three.js 0.187 the default is `objectGroup` (UniformNode.js:55), and `NodeManager.updateGroup` returns true for OBJECT updates (:120).
  - So on every changing frame, all 600–800 draws get an object-buffer write. Moving the six uniforms makes that one write per render.
  - This is CPU time, and worse on the WebGL 2 Low tier. Not measured; profile a dusk frame before and after.
- **Effort:** S (six one-line edits). Files: light.ts, city-materials.ts.
- **Risk:** low. `lampGlow` derives from `cityNight` and follows automatically.

### 3. Fix the anisotropy reset bug (road grain) — [new ed9b796]
- **New York:** tsl-materials.js:136 `_noiseTable.anisotropy = 16`, and :152-159 sample through `.grad(...)`. The commit says road grain had been "gone within ~10 m".
- **Rio now (a bug):**
  - graphics.ts:12 sets `aniso:false` in `defaults`, and every preset spreads `defaults`.
  - graphics.ts:125 then sets `maxAniso=...:1`, and :126 always calls `sharpen()` once.
  - :116 `if(t?.isTexture && t.image && t.anisotropy!==maxAniso){t.anisotropy=maxAniso;t.needsUpdate=true;}` lowers every loaded texture to 1× and marks it for re-upload.
  - The panel is created at main.ts:1444, after `ocean.compile()` and the GPU drain (:1434-1442). So the re-upload of every texture lands on the first frames of play.
  - Textures that stream in later keep 4× or 8× (street-detail-materials.ts:21 at 4, city-materials.ts:96 at 8, surfaces.ts:11/:21 at 8), so filtering is inconsistent between tiles.
- **Gain:**
  - Road and pedra portuguesa detail survives down the street, at almost no GPU cost.
  - It removes a burst of texture re-uploads right after the loading screen.
- **Effort:** S. When aniso is off, skip raising anisotropy but never lower it (`if(s.aniso&&t.anisotropy<maxAniso)`). Alternatively, default asphalt and sidewalk to 8–16. File: graphics.ts.
- **Risk:** none.

### 4. The whole crowd in one instanced, skinned draw per distance level — [new cc8caf4 for packed looks; the GPU pose buffer predates the range]
- **New York:** pedestrians.js:1311-1378, `PersonCrowd`.
  - Pose storage: `attributeArray(maxCount*STRIDE,'vec4').toReadOnly()` (:1324).
  - Two levels: `farDistance=34`, `MAX_NEAR=48` (pedestrian-system.js:495). The far level casts no shadow (:1329). `frustumCulled=false` and `matrixAutoUpdate=false` (:1328, :1331).
  - Only the live prefix uploads (:1373-1375).
  - cc8caf4 packs each person's look into 3 vec4 slots of that buffer, "a dense crowd costs about the same as before".
  - The whole crowd is 2 view draws plus 1 shadow draw.
- **Rio now:**
  - cast-lod.ts:40-66 keys a batch by `id+"/"+frame`: one `InstancedMesh` per character × pose frame (10 frames, 93 rigs). Each is `frustumCulled=false` and DynamicDraw, and every matrix is rewritten every frame (:60).
  - GAMEPLAN.md:9 says "up to 430 unculled batches, rebuilt every frame". TECH.md:91 puts it at +130–150 draws and about +2 ms CPU.
  - Instanced skinning exists only as a prototype in src/review/crowd-spike.ts (bone-row DataTexture at :88, "nothing here is imported by the game"). TECH.md:154 records the decision to adopt it.
- **Gain:** about 130–430 draws and about 1–2 ms of CPU. This is the largest single draw-call item.
- **Effort:** L. Files: cast-lod.ts, cast-person.ts, and promoting crowd-spike.ts.
- **Risk:**
  - New York's storage buffer does not run on WebGL 2. Rio's Low tier needs the bone-texture (DataTexture) route from the spike, not `attributeArray`.

### 5. Traffic: one body mesh per vehicle type per distance level, lamp state in the shader — pre-existing, with [new 12b7da7] sharing the upload code
- **New York:** traffic.js:2421-2436.
  - Three levels per type: `[near (with wheels, casts shadows), mid (no wheels), far (lofted proxy)]`, with `castShadow = lod===0`.
  - Brake, turn and style live in one per-instance `carState` attribute (:139-140).
  - 26acfce made car shaders about 20% smaller and 48 cars plus 3 buses about 9% faster.
- **Rio now:**
  - traffic-art.ts:59-124 makes one InstancedMesh per GLB material part per body type, plus separate filtered batches: contact shadow, beacons, 2+2 night lamps, stop, reverse, 4 indicators, the taxi lamp and bus boards.
  - Each lamp state is its own filtered batch, e.g. `v=>accepts(v)&&v.braking`.
  - The CPU runs `setMatrixAt(...multiplyMatrices(...))` for every car × batch every frame (:139-151).
  - There is no distance level. Each batch's culling sphere spans every car of that type (:160), so it rarely culls.
- **Gain:** many tens of draws, CPU work proportional to cars × parts, and far-proxy triangles. Not measured.
- **Effort:** M.
  - Replace the lamp batches with an instanced `carState` attribute read by the body or lamp-quad material.
  - Add a near/far split per type.
  - Files: traffic-art.ts, traffic-model.ts, traffic.ts.
- **Risk:** night lamp look regressions. The traffic contact shadow uses renderOrder=1 (traffic-art.ts:82).

### 6. Compile every pipeline at boot with culling off, plus a warm-up frame — pre-existing (New York main.js:656-816)
- **New York:**
  - Turns `frustumCulled=false` on one representative per pipeline (`userData.sharesPipelineWith`, building-footprints.js:44-45).
  - Runs a `COMPILE_POOL=16` of `compileAsync` jobs, each yielding.
  - Renders a culling-off warm-up frame for the shadow pipelines (:782-800), then waits for `onSubmittedWorkDone` (:807-816).
  - New York's budget: compile 3,900 ms and warm-up 1,950 ms, all behind the loading screen. [new 5756a76] cut compile from 2.0 to 1.6 s with `setLayout` WGSL helpers, but that part is refuted for Rio (see the last section).
- **Rio now:**
  - ocean.js:250-257 calls `compileAsync(scene,camera)` with culling on. Renderer.js:1117-1120 goes through `drawingPipeline.project`, which culls (StandardDrawingPipeline.js:146).
  - main.ts:1439 renders `ocean.render(0)` with culling on, then drains the GPU.
  - The dissolve twins (`twin()` at regional-city.ts:349-350, `dissolving()` clones at city-materials.ts:68-71) are deliberately absent at boot (regional-city.ts:429-435 `f.start=-Infinity`).
  - So about 9 twin pipelines (4 façades, plain, sheet, 3 shop materials) plus their shadow variants compile when the first tile streams in during play. So do the skyline's `leaving` twin (regional-skyline.ts:64), botany ("no off-frame pipeline compile", botany.js:21-22) and anything outside the boot view.
  - TECH.md:91 and :101 record 105–130 ms callbacks.
- **Gain:** removes first-stream and first-sight compile stalls, which show in p99.
- **Effort:** M.
  - At boot, attach each twin to a hidden representative mesh.
  - Set `frustumCulled=false` on one mesh per material, compile, render one culling-off frame (which includes the shadow pass), then restore.
  - Files: main.ts, ocean.js, regional-city.ts, city-materials.ts, regional-skyline.ts.
- **Risk:** longer boot. Measure it on the loading bar.

### 7. Streaming hysteresis, so tiles aren't rebuilt on every cell-edge crossing — pre-existing (New York's 18 m gate, buildings.js:618-625)
- **Rio now:** regional-city.ts:383-390 builds a strict `keep` set for `cz-2..cz+2` and immediately aborts, disposes and deletes everything else, ground cells included.
  - Driving along a 384 m cell edge drops 5 tiles and rebuilds 5 tiles (buildings, deck, roads, ground) on each crossing. A diagonal crossing rebuilds 9.
  - Rio already uses hysteresis elsewhere: district-scenes.ts:57-64 (load at 470 m, drop at 640 m) and `far.focus` at regional-city.ts:82-84.
  - Greps for `lru|cache|linger|hyster` in regional-city.ts find nothing.
- **Gain:** fewer rebuild hitches at cell boundaries. Re-fetches hit the HTTP cache, but the rebuild is real CPU.
- **Effort:** S. Load within ring 2, drop beyond ring 3. File: regional-city.ts.
- **Risk:** about 24 more tiles resident (7×7 drop set against 5×5), which costs memory against the TECH.md target of under 600 MB.

### 8. Time-sliced tile builds, and one far-terrain re-cut per drained queue — pre-existing (New York builds everything at load; Rio's own forest.ts has the pattern)
- **Rio now:**
  - `drawStreetTile`, `fillRoads` and `portals` run synchronously in `update()` for every new tile (regional-city.ts:397-405). `buildings()` runs in each fetch `.then` (:408-412).
  - `ground()` builds one cell per frame with no time budget (:360-367). Each `groundCell` samples 97² or 193² points (ground.ts:17-34).
  - Every ground cell re-cuts the far terrain: `far.open(new Set(grounds.keys()))` loops all 145,542 indices with three string `Set.has` calls per triangle and a new `setIndex` (:88-92, :366).
- **Pattern already in Rio:** forest.ts:102-108 `deadline=performance.now()+(cells.size?3:12)` with batched publishing, and crew-nav.ts:128.
- **Gain:** cell-crossing hitches go away. The far re-cut alone is about 145k × 3 Set lookups per ground cell.
- **Effort:** M. Turn the deck, road, building and ground queues into generators driven by the forest deadline, and call `far.open` once when the ground queue empties. File: regional-city.ts.
- **Risk:** tiles appear a few frames later. The dissolve fade already hides that.

### 9. Freeze scene-graph matrix updates — pre-existing (New York main.js:222-233, :779)
- **New York:** `scene.updateMatrixWorld(true); scene.matrixWorldAutoUpdate=false;` then only `dynamicRoots` update each frame. The tree field (trees.js:1208-1213) and the crowd (pedestrians.js:1331) freeze too.
- **Rio now:** the default simple path calls `renderer.render(scene,camera)` with auto-update on (ocean.js:261). Only the advanced path freezes, and only inside its passes (:266-268). `matrixAutoUpdate` appears once, at regional-landmarks.ts:79.
- **Gain:** CPU proportional to object count (25 tiles × 15–23 meshes, plus props and VRM skeletons). The skeptic estimates a fraction of a millisecond.
- **Effort:** M. Set `matrixAutoUpdate=false` on static tile meshes, and set it at tile build. Files: regional-city.ts, street-deck.ts, city.ts.
- **Risk:** anything moved by hand without `updateMatrix()` freezes in place. Start with tile groups only.

### 10. Render at 3/4 resolution and upscale with FSR1 on the default path — [new ce6de00]
- **New York:**
  - main.js:92 `renderer.setPixelRatio(1.0)`.
  - :266-267 `RENDER_SCALE = 0.75; scenePass.setResolutionScale(RENDER_SCALE)`, then :302 `fsr1(scenePassColor)`.
  - The commit reports about 1/3 less GPU frame time on an M1.
- **Rio now:**
  - The advanced-water path already has this in a stronger form: PostFX `setResolutionScale` (vendor/coast/post/PostFX.js:355), TAAU (:133) and RCAS (:142).
  - The default simple path (settings.ts:6) is a bare `renderer.render` with MSAA (main.ts:1229, ocean.js:261). There, the `scale` slider does nothing.
  - main.ts:1235 sets an absolute `setPixelRatio(graphicsAtBoot.pixelRatio)`. High is 1.5, so a 1× display renders 2.25× its pixels, plus MSAA.
  - `FSR1Node.js` ships in Rio's three.js 0.187.
- **Gain:** GPU fill on High and Medium. At 1080p on High, Rio pushes about 4× the pixels New York does.
- **Effort:**
  - S for the cheap half: cap with `Math.min(devicePixelRatio, s.pixelRatio)`, or High at 1.0.
  - M for `pass().setResolutionScale(.75)` → `fsr1` on the simple path.
  - Files: graphics.ts, main.ts, ocean.js.
- **Risk:**
  - Adds a post pipeline and pass to a path that has none.
  - Rio is CPU-bound on the weak machines, so the gain is mainly on fill-bound GPUs.

### 11. Cull distance per prop chunk — pre-existing (New York scene-culling.js:15-20, 77-123, 352-360)
- **New York:**
  - `CULL_PER_METRE=1100, CULL_MIN=300, CULL_MAX=2000, PROXY_CELL=500`.
  - Each mesh's size is the 90th percentile of √(middle × largest extent).
  - Big instanced meshes are re-cut into 250–600 m cells that share the source pipeline. Glowing props get 3× the distance.
  - The per-frame cost is one distance² test per chunk.
- **Rio now:**
  - street-life.ts:116-130 has 14 global pools (about 7,840 slots; about 3,900 live props in nine cells), all with `frustumCulled=false; castShadow=true`. Every live slot is drawn in the view and shadow passes at any heading.
  - Props only live in the 3×3 drive cells (city.ts:92-115, 384 m), so that is the only distance limit.
  - One-off distance gates exist at marina-harbour.ts:136, race-venues.ts:152 and bondinho-stations.ts:198.
- **Gain:** frustum and distance culling of props in both passes. Not measured.
- **Effort:** M. Split each pool per drive cell (one InstancedMesh per pool per cell, frustum culled, shadows only within about 120 m). File: street-life.ts.
- **Risk:** more draws if cells are too fine. One pool per cell × 9 cells is about 126 draws before culling, so merge tiny pools first.

### 12. Draw shop floors first — [new a5fa3e2]
- **New York:** building-footprints.js:137-142 `mesh.renderOrder = -1` ("drawn before the rest, they hide the walls behind them early"). The commit reports scene GPU time 0.4–4 ms lower. Part of that came from moving shop code out of the façade shader, which Rio already has split out.
- **Rio now:**
  - Separate meshes "Recessed street windows", "Street shop fascias" and "Glazing" (regional-city.ts:312-314), with no `renderOrder`.
  - three.js sorts opaque objects by renderOrder, then z (RenderList.js:14-32). z is the bounding-sphere centre, which is about the same for every mesh in a tile, so the order is arbitrary.
- **Gain:** overdraw saving on street-level views. Likely below New York's, because Rio's façade shader is cheaper.
- **Effort:** S. File: regional-city.ts.
- **Risk:** none. Easy to A/B with the profiler.

### 13. Merge a tile's meshes across builders, per (material, castShadow) — [new 7e304ff, partial]
- **New York:**
  - batching.js:59-80 `batchStaticGroupMeshes(root, exclude)` buckets non-instanced meshes by material, bakes their matrices, and ORs `castShadow`.
  - The commit itself is a byte-identical refactor. The runtime value is the idea of one collector per group.
- **Rio now:**
  - Merging is already done within each builder (`Faces`, regional-city.ts:35-47, and the deck at street-deck.ts:155).
  - Across builders, the same material still makes separate meshes in one tile: deck lane paint plus kerbs (`plain`), road edges, the portal wall and the roofscape.
- **Gain:** the skeptic's corrected estimate is about 1–3 draws per tile, or about 25–60 over 5×5. Not the 150–200 the reader claimed.
- **Effort:** M.
  - Bucket by (material, castShadow).
  - Keep the `color` attribute, which New York drops.
  - Merge after the dissolve twin swap (regional-city.ts:411).
  - Files: regional-city.ts, street-deck.ts.
- **Risk:** the merge must also rebuild the twin.

### 14. Wrap time in the sine hashes — [new 3074b1f]
- **New York:** wraps hash input into [0,1024) before `fract(sin(dot)*43758.5)`.
- **Rio now (vendored shore code):**
  - vendor/coast/ocean/ShoreWaves.js:18 `hash1=(x)=>fract(sin(x.mul(127.1).add(311.7)).mul(43758.5453))` is fed by `m=floor(s+.5)` (:401). Here `s` is time / 9 s and `G.time` never wraps (ocean.js:212). At about 2 h, m × 127.1 ≈ 1e5 and the waves start to pattern.
  - SurfFoam.js:235 `hash11` is fed by `cycle=floor(G.time/period)` (:270-271), with the same problem.
  - Rio's spatial hashes are safe: they use PCG or float64.
- **Gain:** correctness in long sessions.
- **Effort:** S. Wrap `m` and `cycle` modulo 1024. Files: ShoreWaves.js, SurfFoam.js.
- **Risk:** none.

### 15. Shadow stand-ins on a layer only the shadow cameras draw — pre-existing, low payoff
- **New York:** scene-culling.js:202-338, `SHADOW_PROXY_LAYER=3`.
  - Big casters are cut into 500 m cells, each drawn with one black MeshBasicNodeMaterial. The originals set `castShadow=false` (:304), and the shadow cameras enable the layer (:337).
  - Thin lamp posts cast a 16-triangle mesh instead of 120 (street-details.js:517-525).
- **Rio now:** façades, sheet roofs, roofscape, road edges and portals each cast per tile (regional-city.ts:185, :228, :310-311). There are no stand-ins.
- **Gain:** small.
  - Rio's shadow box is only ±90 m (light.ts:52), so at most about 4 tiles fall inside it.
  - Rio already refreshes shadows at most every 120 ms or 3 m (light.ts:124-131).
- **Effort:** M. **Risk:** shadow-acne differences.

---

## B. Load time and memory

### 16. Take the data out of the main JS bundle — pre-existing
- **New York:** building and tree data are separate `.bin.gz` files, preloaded from HTML (index.html:31, :47) and decoded by top-level-await modules.
- **Rio now:**
  - dist main chunk: 12,802,051 B (4.66 MB gzipped), with 19 inlined `JSON.parse` strings.
  - About 30 static JSON imports, including regional.json (2.93 MB; groundMesh alone is 1.23 MB), districts.json (477 KB) and frontage-plans.json (603 KB, `?raw` then `JSON.parse` at module evaluation, building-frontages.ts:2,9).
  - `[x,z]` point arrays cost about 64 B each in V8, against 16 B flat.
- **Gain:**
  - A smaller main chunk, so parse and evaluation move off the critical path.
  - groundMesh as Int16 vertices plus Uint16 indices is about 350 KB raw.
  - frontage-plans already has one key per tile (219 keys), so it can travel inside `blocks/<key>.json`.
- **Effort:** M. Files: regional.ts, regional-city.ts, building-frontages.ts, geography.ts, tools/world compilers, preload.ts.
- **Risk:** boot ordering. Every importer becomes async.

### 17. Delta and zigzag-varint encoding for street-deck.bin, and splitting it per tile — [new 196578b, encoding only]
- **New York:**
  - tools/build-osm.mjs:347-361 sorts items in Morton order ("nearby items together, so the coordinate deltas stay small and compress well").
  - :376-408 writes zigzag varints in separate x, z and meta streams (`(v>>>1)^-(v&1)`) with an "NYB1" header.
  - building-geodata.js:5-16 sniffs gzip and decodes. Result: 37,353 buildings in 440,558 B, about 12 B per building.
- **Rio now:**
  - street-deck.bin is 5,222,986 B of absolute Uint16 with an "RST1" header (street-plan.ts:61-83). gzip saves only 26%.
  - It is fetched whole at boot (street-deck.ts:15-22) although about 25 of its 237 tiles are near the player.
  - blocks/ is JSON at about 27 B per building gzipped.
  - unpack.ts:2-3 notes that OpenGame refuses archives, so raw bytes are what ships.
- **Gain:**
  - Measured on the stored order: 75% of index deltas and 42% of xy deltas fit one varint byte. That is roughly 5.2 → 3.5 MB raw, with much better gzip.
  - A per-tile split brings the deck bytes needed for the first frame to about 9 × 22 KB.
- **Effort:** M. Files: compile-streets.py, street-plan.ts, street-deck.ts.
- **Risk:** street-deck.ts:14 says "the city's tiles and the car's ground share it", and race-car.ts marks `boot:car-deck`. So a split needs the car ground to handle tiles that haven't loaded yet.

### 18. A loading bar that keeps moving through blocking stages — pre-existing (New York main.js:38-79)
- **New York:** measured `STAGE_MS` per stage, a compositor `transform` transition paced by earlier stages, and a paint (rAF plus `setTimeout 0`) before each blocking stage.
- **Rio now:** loading.ts:42-55 already uses measured weights, but it sets `progress.value` directly. The bar freezes from 84 to 93 (tiles), 93 to 99 (forest bake plus compile) and 99 to 100 (GPU drain).
- **Gain:** perceived load time only.
- **Effort:** S. File: loading.ts.
- **Risk:** none.

### 19. Free regional.json's groundMesh after terrain() copies it — [new 6c41008, small]
- **New York:** `A.pos.length=...=0` (city-grid.js:399) and `cells.clear()` (road-paint.js:102). The heap went from 450 to 329 MB.
- **Rio now:** tile builders are function-local, so there is no leak there. But module-level `src` and `raw` (regional.ts:11,42; regional-city.ts:64) keep groundMesh (28.5k `[x,z]` arrays plus 145k indices) alive for the whole session.
- **Gain:** about 3 MB.
- **Effort:** S. **Risk:** check whether anything re-reads `groundMesh` before deleting it.

---

## C. Map quality (judge with check-grammar.mjs)

### 20. Crowds gather where the city is busy — [new e277816]
- **New York:** pedestrian-system.js:19-60.
  - `HOTSPOTS` entries are `[x0,z0,x1,z1,reach,weight]` (Times Square: reach 140, weight 3.2).
  - `crowdDensity` uses a base of 0.7–1.15 by area, ×0.85 near rivers, then the max of `(weight-1)·u²`.
  - `roadBusyness`: avenue 1.3, wide street 1.15, side street 0.8.
  - Pool sizes run 220–480 (`NUM_PEDS=480`, `PED_BASE=340`).
  - Dwell is `(35+r·55)/busy` and pace is `×clamp(1.12-0.1·busy,.72,1)`.
- **Rio now:**
  - street-life.ts:93 spawns with a flat `chance(x,z,2)<0.26` per kerb point.
  - public-walkers.ts:41-42 and :98 have three fixed classes (resident, beach, Babilônia 20 against 7).
  - There is no density field.
- **Gain:** Rio's small people budget (4/12/24 rigs) lands on Av. Atlântica, the Lapa arches and favela entrances. Performance is neutral or better.
- **Effort:** S–M (one table plus one function). Files: street-life.ts, public-walkers.ts.
- **Risk:** none.

### 21. A junction is signalled only where a signal pole was actually placed — pre-existing (New York street-details.js:241-279, road-network.js:1024-1027)
- **New York:**
  - Tries the NE and SW corners. If a corner is off a curb island it nudges 0.85 m deeper.
  - The mast arm must reach out over road: `!blockAt(px+armDir*3.1,pz)`. Poles must be 6 m apart.
  - Only a placed head enters `signalIntersections`, and only those stop traffic.
- **Rio now:**
  - street-life.ts:69-75 tries one spot per side (`reach=width/2+0.9`, 5 m back) with no nudge. If both `stand()` calls fail, no pole is drawn.
  - Cars still obey every OSM `traffic_signals` node anyway (traffic.ts:1298-1302).
  - That is guaranteed to happen on living_street and service roads, which have no walk.
- **Gain:** no cars stopping at invisible lights.
- **Effort:** M. Bake pole positions in prepare-city-walks.mjs with the deck walk test and the nudge. Then either make the control plan follow the placed poles, or fail the bake on any signal without a pole.
- **Risk:** some real signals may lose control.

### 22. Curb islands as the complement of the roads (sidewalks and medians follow automatically) — pre-existing (New York tools/geo-blocks.mjs)
- **New York:**
  - Stamps capsules at half the curb-to-curb width onto a 1 m land raster (:74-95). Constants: `RES=1`, `STRIP=20`, `SIDEWALK=4.6`; width falls back to 18 m for avenues and 9.1 m otherwise (:15-19).
  - Flood-fills the rest into islands (:97-124), then traces, de-stairs and simplifies them (`rdpRing 0.5`), dropping specks under 40 m².
  - Each island is one kerbed slab (city-grid.js:1470-1547, `SW_TOP=0.22`, merged 400 per mesh).
  - Islands under 9 m across become medians with a hedge (city-config.js:480).
  - Over the flat asphalt base (city-grid.js:1459-1461), a street cannot end at grass.
- **Rio now:**
  - compile-streets.py:75-86 buffers each road on its own. Walks are added only for `URBAN` kinds (3.0 or 2.2 m), plus FRONT/CLOSE paving out to the building line (:70-71, :186-197).
  - living_street (114), service (1,299) and trunk (242) get no walk. Open land between roads stays bare. Road ends are round caps.
  - Medians are authored only on Atlântica (prepare-boulevard.py).
  - The Babilônia/Tabajaras paving closing (prepare-babilonia.py:140-152, prepare-tabajaras.py:99) is per hand-placed box.
  - Grammar counts: G1 812 dead ends, G3 3,832 m without sidewalk.
- **Gain:** structural sidewalks, kerbs and medians where the per-area fixes don't reach.
- **Effort:** L. In compile-streets.py, inside an area mask, compute `islands = mask − union(asphalt)` and `walk = islands − islands.buffer(−W)`. Offline only; about 320k raster cells for Tabajaras.
- **Risk:** re-bakes the deck. Ride on Rio's StreetHeights and draping, because New York's version is flat.

### 23. Drop buildings that stand in the road — the predicate is Rio's own rule (WORLD-RULES Rule 1); New York's clearance number makes it concrete
- **New York:**
  - A property line 4.6 m in from every curb (geo-blocks.mjs:171-210).
  - Whole-building drops only for reserved sites (buildings.js:246-250).
- **Rio now:**
  - compile-region.py:99-104 has no road test for the 18k regional footprints.
  - regional.ts:434-435 ("road graph has priority") lets the player walk through buildings drawn in the road.
  - Per-area clips exist only in prepare-tabajaras.py:42-48, prepare-babilonia.py:59-71 and compile.py:151-170, plus 6 hand-kept IDs in `opened` (geography.ts:28).
  - G2 counts 164 buildings in streets.
- **Effort:** M. Move check-grammar's G2 predicate (:97-120) into compile-region.py as a whole-building drop, and add `make check-grammar`.
- **Risk:** losing real buildings where OSM centrelines are offset.

### 24. OSM import hygiene — [new 196578b]
- **New York:** build-osm.mjs:34-35 `EXCLUDED_BUILDINGS` (roof, carport, canopy, construction, proposed, demolished, ruins, abandoned, bridge, collapsed, disused, tent, container, shelter…). :105-108 drops anything with `min_height>0 || building:min_level>0` ("would float"). Self-intersecting rings are rejected.
- **Rio now:** compile-region.py:99 excludes only `(None,"no","roof","construction")`. There is no min_height or min_level check (that grep hits only compile-arcos.py). Invalid rings are repaired with `buffer(0)`.
- **Gain:** overhangs and skybridges that currently land as ground buildings, a likely contributor to G2.
- **Effort:** S. File: compile-region.py (then rebake).
- **Risk:** low.

### 25. Footways and steps bound blocks and keep houses off alleys — pre-existing (New York geo-blocks.mjs:21-29, 74)
- **Rio now:**
  - Footways are drawn as stone strips at their mapped width (regional-city.ts:130, :171-172).
  - Tabajaras and Santa Marta already clear surveyed houses off them.
  - They are excluded from the deck (`DRIVE`, compile-streets.py:20,66): no kerb, and regional OSM houses are not cleared off them.
  - Region-wide there are 2,057 footway and 396 steps ways.
- **Effort:** M. Folds into item 22's stamp. **Risk:** low.

### 26. Pedestrian routes from the road graph, with crosswalks — pre-existing (New York pedestrian-routes.js:1-40)
- **Rio now:**
  - regional-route.ts:9-60 is already a connected graph, but for guidance only.
  - Ambient walkers use linear chains (prepare-city-walks.mjs:43-72; pedestrian-routes.ts:85-125 joins ends within 2.6 m).
  - There are no crosswalk tracks (`cross` in public-walkers.ts finds nothing).
- **Effort:** M. **Risk:** low.

---

## D. Look (free or near-free)

### 27. Physically based asphalt albedo — [new 627f7b3, 057bed2]
- **New York:** weathered asphalt 9%, fresh blacktop 4.5%, tar 4%.
- **Rio, measured:** asphalt.webp mean linear albedo is 0.111.
  - Deck tint `0x878b8e` (street-deck.ts:69) is 0.242 linear, giving about 2.7%.
  - fillRoads tint `0x777976` (regional-city.ts:172) is 0.184 linear, giving about 2.0%.
  - Both are darker than fresh blacktop.
- **Effort:** S (raise the tints toward about 0.8–0.9). **Risk:** do it after item 28's grey-card check.

### 28. Midday exposure metered like a camera — [new 951e7b1]
- **New York:** midday exposure went from 1.00 to 0.42 (post-processing.js:29), because an 18% grey card read about sRGB 196 instead of about 130.
- **Rio now:** fixed `toneMappingExposure=1.03` (main.ts:1236), PostFX auto exposure off (ocean.js:191), sun intensity 2.18 (light.ts:51).
  - The error is unproven. My sun-plus-hemisphere estimate is a grey card at about sRGB 110–120, but environment light adds an unknown amount.
- **Effort:** S. Add a grey-card probe first, then decide.

### 29. Leaner post attachments (advanced water only) — pre-existing, unverified
- **New York:** main.js:244 `storeMultisampledColorBuffer=false`, :262-263 UnsignedByte MRT targets, AO at 0.5 × RENDER_SCALE, bloom at 0.35.
- **Rio:** the post chain is in vendor/coast/post and was not read. This only matters if advanced water (38–51 ms of GPU) is meant to ship.

---

## Do first

**1. Update ranges and static usage (item 1).**
- Add `flagRange(attr,n)` to a shared helper in src/world, copied from vendor InstanceLOD.js:186-187.
- traffic-art.ts:
  - Delete `setUsage(DynamicDrawUsage)` at :65.
  - Replace `instanceMatrix.needsUpdate=true` at :163 with `flagRange(b.mesh.instanceMatrix,b.count)`.
  - Write `setColorAt` and flag `instanceColor` only when a car is assigned to a slot, not every frame.
- Do the same at road-lighting.ts:21 (flag only on its 16 m rebuild), cast-lod.ts:56-61, street-life.ts:152-228, bondinho-cabins.ts:102, marina-harbour.ts:132 and casa.ts:378.
- Verify with the existing `canvas.dataset.profile`: frame CPU on a driving route, before and after. Also check that no car flickers when the count drops.

**2. Render-group uniforms (item 2).**
- Import `renderGroup` from three/tsl. Append `.setGroup(renderGroup)` to `fog.density` and to the `uniform(fog.color)`, `uniform(fog.glow)` and `uniform(sunDirection)` nodes in light.ts:38-44.
- Do the same for `cityNight` and `cityWet` in city-materials.ts:9.
- Verify:
  - Profile a dusk frame (clock near 18:00) and a weather ease, before and after.
  - Check visually that fog, haze and night windows still change smoothly on both WebGPU and the WebGL 2 Low tier.

**3. Anisotropy fix (item 3).**
- In graphics.ts:116, raise only: `if(t?.isTexture&&t.image&&t.anisotropy<maxAniso)`.
- When `s.aniso` is false, skip `sharpen()` entirely, so the textures keep their authored 4–8× (street-detail-materials.ts:21, city-materials.ts:96, surfaces.ts).
- Optionally lift asphalt and sidewalk to 16.
- Verify with a chase-camera screenshot looking down Av. Atlântica (grain should hold past 10 m), and check that the first-frame upload spike after the loading screen is gone.

**4. Boot compile of the dissolve twins with culling off (item 6).**
- In `waitForTiles` (regional-city.ts:429-435), build the twin for every tile material and attach each to a hidden 1-triangle mesh in the scene.
- In ocean.js `compile()`, set `frustumCulled=false` on one mesh per material (plus the skyline `leaving` twin), run the two `compileAsync` calls, then render one frame with the shadow `needsUpdate` set. Restore culling and remove the representatives before `boot:gpu-drain`.
- Verify:
  - The first-tile-stream callback on the TECH.md route drops from the 105–130 ms recorded.
  - Record the boot-time increase.

**5. Hysteresis plus a time budget for tile streaming (items 7 and 8).**
- In regional-city.ts:383-390, keep loading within ring 2 but drop only beyond ring 3, for both tiles and ground.
- Turn the new-tile work (`drawStreetTile`, `fillRoads`, `portals`, `buildings` from fetch results, `groundCell`) into one queue drained by a generator against `performance.now()+3`, as in forest.ts:102-108.
- Call `far.open` once when the ground queue empties, not per cell.
- Verify:
  - Drive a cell edge back and forth: no tile rebuilds.
  - Drive straight: the p99 callback at crossings falls.
  - Watch resident memory against the under-600 MB target.

The next large project after these is the instanced, skinned crowd (item 4), the biggest draw-call cut. Use the bone-texture route from src/review/crowd-spike.ts so it still runs on the WebGL 2 Low tier.

---

## Checked and already present in Rio (do not port)
- **Ragdoll checked only near vehicles (6916ca8):** Rapier's broadphase already does this (cast-ragdoll.ts:3, :66).
- **Within-tile merging per material (7e304ff):** `Faces` (regional-city.ts:35-47), PropMesh, and mergeGeometries in regional-landmarks, lapa-aqueduct, bondinho-metalwork and traffic-model. Only the cross-builder merge (item 13) is missing.
- **WGSL helpers via setLayout (5756a76):** ocean.js:48 plus 16 uses in vendor/coast, with TSLPatches.js fixing the cache. Rio's world shaders have no repeated noise helpers.
- **Noise table, patch cell fetched once, car masks once per pixel (acaccfd, 1e92837, 26acfce):** Rio's road is a photo texture and its cars use standard materials. The façade's PCG hash is cheap.
- **Releasing builder arrays (6c41008):** Rio's builders are function-local. Only the about 3 MB groundMesh (item 19) remains.
- **Radar redraw skip (01886f8):** Rio caches the chart layers (map.ts:7-11, :113-117), and hud() is throttled to 150 ms (main.ts:882). The remaining gain is tiny; at most, cache the off-district segment strokes (map.ts:118-123).
- **Shared vehicle headlight pools (12b7da7, lights part):** Rio uses no real lights for traffic.
- **Time-of-day blend (e4de807, look part):** Rio's clock is continuous, weather eases over 30 s, and the HDR is static.
- **Already covered:** haze sun scatter (light.ts:44), speed FOV (controller.ts:344), rotor blur (chopper.ts:29), iframe canvas focus (controller.ts:191-193).
- **Shadow refresh:** throttled to 120 ms or 3 m (light.ts:56, :124-131). New York renders 2 cascades every frame.
- **Forest:** impostors, time-sliced planning and batched publishing (forest.ts, botany.js) beat New York's tree card tiers and cell LOD.
- **Boot path:** GPU drain, yielding compile, preload.ts and the gzip sniff in unpack.ts match New York.
- **Binary formats and offline baking:** RST1 deck, lanes.bin, Int16 relief, skyline and canopy, and the road-grade bake.
- **Lane graph:** compile-lanes.py (SCC, on-road connector tests, U-turns, clustering) is stronger than New York's road-network.js. Junction merge tolerances are equivalent.
- **Buildings from OSM (196578b):** the IPP survey plus the osmium pipeline is richer. Only the hygiene rules (item 24) and the deck encoding (item 17) are worth taking.
- **random.js and polygon.js (302d4e9, 5619cde):** byte-identical refactors.
- **WebGPU-only (7970ce9):** do not port, because Rio's Low tier runs on WebGL 2 by decision. Worth re-running `scripts/compare-renderers.mjs` after items 1, 2 and 4, since New York found WebGL 2 "a fraction of the frame rate" at high draw counts.
