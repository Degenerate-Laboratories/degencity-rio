# Rio character pipeline

Nine illustrated character sheets establish the cast. Build a mesh from an approved sheet in Meshy, refine it in Blender and test a VRM on the in-game rig. The current exhibits use casting boards and an animated test rig. [Cast sources](concept-art/loading-cast.md) · [Voice recording](VOICE-RECORDING.md) · [Offline dialogue](OFFLINE-VOICE.md)

Use the poster and banner to establish the cast’s faces, tattoo maps and adult wardrobe before making the neutral model sheets. [Cast art brief](CAST-ART.md)

## Input and anatomy

| Stage | Work and acceptance |
| --- | --- |
| Casting board | Lock a recognizable face, age range, body proportions, Rio wardrobe and silhouette. Review the same identity under daylight, sodium light and the club’s practicals. Use a distinct front and three-quarter portrait plus full-body views. The storytelling board establishes taste and role. |
| Meshy input | Author an aligned, neutral, clothed A- or T-pose sheet with visible hands, feet and ears. Use simple fitted clothing and minimal accessories. Define hair as an independent piece when a modular scalp is required. Multi-view sources must agree on identity, lighting and geometry. |
| Meshy candidate | Compare the candidate’s silhouette and face with the accepted reference. Keep the original export and source hashes in the production record. [Meshy Image to 3D](https://docs.meshy.ai/en/webapp/image-to-3d) |
| Blender rebuild | Inspect untouched front, side, albedo and face/hand views. Audit weld connectivity on a disposable copy, then check edge flow and deformation ownership. Remesh or retopologize with deliberate lip, eyelid, shoulder and finger loops. Split or rebuild fused hair and garments. Give each garment its own weights and clipping checks. |
| Rig and wardrobe | Use a canonical humanoid in metres with a stable rest pose, deform-bone map and finger joints. Align feet, hip, shoulder and hand pivots to the mesh. Meshy auto-rig can provide a candidate and motion references. Blender is the authoring source for corrections and any final retargeting. [Meshy rigging](https://docs.meshy.ai/en/api/rigging) |

For each exported character, record the author, texture sources and permissions for garments, likeness and motion. The model gallery lists the sources of its review figures. [Asset inventory](../src/content/realistic/README.md)

## Face, motion and materials

- Author separate eyeballs, eyelids, lips and mouth interior. Fit the jaw so lower teeth and tongue inherit its motion. Clay and final PBR views should both show correct closure and contact.
- Author left and right blink, the VRM vowel presets `aa`, `ih`, `ou`, `ee` and `oh`, and character-specific smile, disgust, anger and surprise. Review at 0, 25, 50, 75 and 100 percent, plus blink during gaze and speech. Record overlap behavior when speech and expression drive the same region. Add dialogue timing for Brazilian Portuguese after the clips are recorded. [VRM expressions](https://vrm.dev/vrm1/expression/)
- Keep an unchanged-topology Blender basis for every exported morph. Transform the basis and all shape keys together when normalizing the rig. Bake normals in tangent space and check UV seams, eyes, skin and cloth under actual game lighting. Inspect weighted joints and loaded buffers after export.
- Fit attire over each candidate’s production body. Lia needs a grease-stained garage jacket and work shoes. Davi wears breathable tailored linen. Cida’s apron requires comfortable reach and phone handling. Artur’s formal wear should crease under movement and humidity. Test garment layers in idle, walk, sprint, crouch, cover and seated/driving poses.
- Use shared locomotion clips and distinct acting poses. Gameplay movement is handled by the character controller. Strip horizontal root displacement for in-place locomotion and tune speed to the animation cadence. Preview transitions, foot plant, reach, hand grasp and turn effort. Cinema can use explicitly authored root motion in its own timeline.
- Use restrained spring chains for hair and small loose accessories. Fit colliders in the actual bone-local frames and reject unstable oscillation in sprint and crouch. Keep spring state presentation-only and bound it independently of gameplay.

## Export and review

- Keep a versioned `.blend` source. Export a self-contained GLB with baked PBR, skin, named animation clips and sparse morphs where practical. Map required humanoid bones and expressions, then wrap it as VRM 1.0 with source and use metadata. Keep the feet at the origin and face +Z for the game. [VRM features](https://vrm.dev/en/vrm/vrm_features/), [Blender glTF export](https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html)
- The first close model targets roughly 32–45k triangles and 2K atlases, with at most four normalized bone influences per vertex. Create simplified mid and distant variants after the hero is accepted. Adjust budgets against the live browser profiler and visual evidence.
- Validate required bones, finite transforms, nonempty skins and all expected morph names in the exported file. Inspect the exact loaded artifact in the Zoo and Animation Gym. Compare camera angles, runtime relighting, 0.5× and 1× motion, crossfades, scrub endpoints and face combinations at 30, 60 and 120 displayed FPS. Keep gameplay collider width and camera height outside the model asset.
- Record every source component and contract. Meshy’s documented free-plan outputs use CC BY 4.0 and paid-plan outputs have commercial-use terms. Capture the applicable terms at generation and publish the required credits. Inspect finished wardrobe permissions separately from the base. [Meshy licensing](https://docs.meshy.ai/en/webapp/pricing)

## Combat cast integration · 2026-11-25

The combat court and workshop use the completed `cast-v01` Davi Vale and Lia Nascimento handoff. Davi wears linen and Lia wears garage workwear. The new art-matched T-pose sheets have no generated replacement meshes yet. They remain concept work. Court and workshop cuts include the baked garments. The court maps the original 52-role rigs to its existing locomotion; the workshop measures each body for its physical chain and interior art. The court also mounts the handoff's fitted organ geometry. [Runtime assets and provenance](../src/gyms/combat/assets/README.md).

## Motorcycle rider and recovery

Léo’s body preloads within five metres of the parked bike and stays in the detailed cast while riding, including at the lowest crowd setting. Hospital recovery releases his previous physics body before the rider pose takes over. Other people in the street keep their state. Run `node scripts/check-bike-rider.mjs http://127.0.0.1:4199` against Vite. Add `--gl` for the WebGL 2 pass.

## November 25 street cast

The v03 street roster contains 43 clothed adult characters, graded 16 polished and 27 acceptable. City pedestrians, district residents, plaza visitors, motorcycle riders, responders and all 26 spectators at the active race venue use this cast. Ten nearby sidewalk walkers jog. Up to 24 nearby healthy actors use their textured skinned model. Distant people and actors waiting for their detailed skin use posed, instanced meshes baked from that same character and its albedo. Injured actors retain their detailed skin until cleanup. First-person arms use Léo’s mesh and clothing on the existing hand controls. Story rides seat the named adults, including the previously approved Lia from the gym handoff.

The staging tool checks source hashes and the rig hierarchy before baking idle, walk and jog on the available joints. Léo, Carol, ambulance-1, beach-grandma and the umbrella seller use their partial-finger rigs. Every street body supports the workshop wound field, mesh cuts, finite bleeding, and pooled blood. The street edition fits the shared workshop interior to each rig at runtime. Individual anatomy art direction and the close-up review of Nando’s hair and Rafa’s jacket remain open.

## Prologue close-ups · December 2

Luana’s bathroom appearance comes from the approved full-body towel and pendant concept. The cast-v06 Meshy model and 1.70 m rig live in the character checkout. The Rio Blender face pipeline adds the speaking shapes and blinks. The game identifies her as Luana for dialogue and selects the wardrobe separately. The shower, reveal and close-ups use that same full rig. If a download fails, the scene waits for the retry and offers a skip.

Tomé’s Meshy texture already contains upper and lower gold teeth. The Blender recipe in `tools/cast/fit-tome-grill.py` traces the gap on his pinned cast-v05 face, projects it onto the skin and opens the jaw there. Only the cavity renders behind the gold. The loader fixture exercises both hero VRMs together.

After general cast staging, run `make stage-intro-faces` with the private fixture directory in `INTRO_RIGS`. It reads `rig-towel-grill-check.json`, the checked `luana-towel/actor.vrm` and `tome/actor.vrm`, and `luana-towel-low.vrm`. It bakes idle, walk and jog on each rig. The two dialogue models retain 2048-pixel colour maps. The compact copy has 512-pixel maps. Concept art, source VRMs and rig inspection sheets stay outside the static package.

The story director loads the speaking rigs and the other people staged for a scene before revealing the camera and starting dialogue. The apartment prepares Luana’s speaking rig while Léo can still walk around, so choosing the TV can cut straight to her.

## Rival campaign cast · December 3

Aurélio, the boteco hand, flanelinha, motoboy, Luz, Sabiá and Dona Bete each ship a street skin, a speaking skin and ten baked distance poses. The venue staff play their own errand lines. Luz works the kitchen pass at Farol do Lido, Gil receives the radio at the kerb, and the courier takes the tins at Quiosque da Volta. Sabiá and Bete work at their benches on Nossa Senhora de Copacabana and Aires Saldanha. Crew called to Bete’s loading bay leave their counters for the muster. The bar, tunnel rescue and ledger cameras use Aurélio’s speaking rig. The three errand keepers use theirs across their counters. Each speaking rig has five vowel shapes, both eyelids and five expressions. During these conversations the mouth follows the level of the playing recording. Muted lines use a timed mouth motion.

Run `make check-rival-cast PORT=4511` against the dev server for the counter, close-up, three errands, tunnel, van muster and east stair. The check captures each storefront from the street and each keeper speaking across the counter. It also checks the courier and Gil against their subtitles, interrupts one close-up download, exercises both muster sizes and samples the walk and expression bindings on each speaking rig.

## Coronel Bastos · December 3

The station loads `chief` in dress uniform. The raid wardrobe ID is `chief-tactical`. Each is a self-contained speaking skin with idle, walk and jog baked on its own humanoid rig. Meshy 7.1 generated both outfits from the owner's front T-poses. The tactical collar was fitted around the dress head in Blender so both share its shape, glasses, moustache and albedo. The facial rig uses the dress landmarks and a 42 mm dental arch inset 13 mm from the lip seam. The private Meshy input manifest records both generations and both rigs.

The cell cameras use the story cast's head and eye aiming. The nine cell takes drive jaw opening from their recorded amplitude at 25 Hz, including when sound is disabled. Ferraz handles the desk and Bastos appears for his deal at the bars.


## Seated Léo and Nando · December 6

The former sitting clip turns the pelvis and chest to the side. Overriding its limb directions left those rotations in the hospital shot and on the bike. The new fitted poses use each skin's neutral torso and original bone lengths. The motorcycle poses register Léo and Nando to the rendered chassis, with separate saddle, grip and peg placement for the front and rear seats. The hospital pose fits the cot height and keeps the planted feet and inspecting wrist visible. Chrome checks the seated joints during the real opening ride. [Pose implementation](../src/client/seated-clip.ts)


## Swimming cast

The Copacabana bikini rigs come from the accepted beach cast. The trunks rig reuses DegenQuest’s foundation male in shorts, based on Quaternius under CC0 1.0. See the in-game credits for attribution. The script `tools/cast/stage-swimwear.py` packs the pinned existing VRM and uses Rio’s street-motion baker. The same skin supplies the swimming wardrobe for Peixe and Léo when their bodies are visible in the water.

Run `make bake-crowd-clips` to bake the authored freestyle and dive and the retargeted Mixamo `Treading_Water` clip. Then run `make bake-crowd-lod` to bake their bone frames for the swimwear cast. `node scripts/check-swimmer-cast.mjs` samples the shipped rigs and checks the distance renderer.
