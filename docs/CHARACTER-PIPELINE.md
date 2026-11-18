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
