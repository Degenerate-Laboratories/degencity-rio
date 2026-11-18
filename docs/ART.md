# Art direction

## Visual identity

Build a photoreal contemporary Copacabana. The city reads from its wave paving, concrete apartment proportions, shutters, curbs, palms, Portuguese typography and curved shoreline. Give everyday people and workplaces the same care as the yacht and mansion. Use believable scale, contact shadows and surface response so the scene holds up from the first-person camera and at driving speed.

| Review target | What to look for |
| --- | --- |
| Close to people | Adult anatomy, recognizable individual faces, correct eye and skin response, hair silhouette and garments that fall naturally at shoulders, knees and elbows |
| In the driver’s seat | True window and wheel proportions, tangible door geometry, suspension and steering motion, readable surface changes on a wet road |
| Looking down a block | Apartment depth, curb edges, separate shop materials, believable interior light, useful door and cover silhouettes |
| Looking toward the bay | True shoreline curvature, subdued atmospheric fade, small coastal breaks and accurate relative placement of distant landmarks |
| Inside a venue | Material change at the threshold, distinct practical lights, work surfaces with believable use, faces legible during dialogue |

Select one authored street lighting profile for rain-cleared evening, one for late night and one for dawn. Set a neutral calibration frame with reference skin, painted metal, clear glass, black rubber, unglazed concrete, upholstery and wet asphalt. Compare under one fixed review camera before varying exposure. Reserve the clearest contrast for turn cues, doors, hazards and named characters. Keep the atmosphere readable at 720p and in both rendering backends.

The HUD uses a restrained municipal wayfinding look. Use condensed type, simple state markers, explicit numbers and text labels so heat and navigation remain clear over headlights and rain. Use original UI, names and fictional service insignia.

## Material and model preparation

1. Check real dimensions, meter scale, pivots and neutral posture before editing texture or lighting. Keep one measured door height and one adult observer model in every comparison.
2. Prefer physically based material sets with color, roughness and normals separated. Use material variation and roughness for wetness, contact volume for depth, and small decals for surface damage. Check the texture gradients in motion.
3. Prepare close, medium and distant meshes. Preserve recognizability in distant silhouette and reduce hair cards, accessory geometry, material slots and texture resolution with distance. Keep authored collision proxies shared by all visual levels.
4. Build mesh and wardrobe separately so apparel can follow visible radius and animation. Check sitting, walking, crouching, car entry, elbows and waist contact at playable distances. Record a short reel under two world lighting profiles before approving any named cast model.
5. View intact, dented, limping and stalled vehicles in the same camera. Use cloned geometry only where damage changes the silhouette or produces motion. Use decals, material changes and lamp and wheel cues at medium distance. Fixed, simple collision proxies can support the visible variants.
6. Use GLB for portable review meshes and game candidates. Share prepared textures across families. Try KTX2 for large maps after testing both browser backends, and retain a smaller conventional image where compatibility requires it. [Khronos glTF](https://www.khronos.org/gltf/), [KTX2 texture extension](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_texture_basisu)

Initial close mesh budgets are 20–45k triangles for one named character, 16–38k for one hero vehicle, and 10–25k for one active facade module. Budget roughly 40% of close triangles at medium range and 10% at distance. Keep only nearby story and player-critical actors at close detail. Start with 2k maps for a close shared material set, combining smaller textures for ordinary circuit props. Use material atlases or batch-compatible geometry for repeated windows, rails and curbs. Fit total view budgets in [Technical design](TECH.md#startup-and-performance).

## Production inventory

| Asset family | First walking and driving slice | Release target | Cut first |
| --- | --- | --- | --- |
| Buildings and ground | Oficina Sol pull-in, Maré Alta service court and vault doorway, one apartment frontage, road and promenade materials | Copa facade family with window, awning and shop variations. Small authored interiors or thresholds for the yacht, mansion and radio. Market, impound, waterfront and airport arrival exteriors. | Deep room dressing, whole-building interiors, dressing outside mission sightlines |
| Characters | Lia first-person jacket and hands, Davi, an adult street worker stand-in and a responder candidate | Eight named adults on a shared humanoid contract, plus event and street workers. Rain, service, resort and formal wardrobe cues. | Secondary hair and cloth simulation, cosmetics, crowd body variants beyond approved rig |
| Vehicles | Detailed compact hatchback with readable door, brake lights, tires and four damage states | Recognizable unbranded hatchback, service van and response sedan with bounded wreck effects. Static luxury and marina set dressing can use simpler colliders. | Optional hood interior, extra surrounding luxury models, deep door mechanics |
| Props | Cash bundles, steel drawer, shutter, curb posts and a readable street exit | Wage envelopes, yacht access, auction reserve, auction keys, live-mic desk, ownership paper and donor slips. | Boutique props, custom clutter for off-camera rooms |
| Animation | Walk, run, interact, crouch and enter car | Sprint, cover, aim, warning, short performances and dialogue timing that still works with captions | Full capture, continuous facial animation for background actors |
| Audio | Three driving and street states, coast bed, first alert and clear mission lines | Distinct sea, marina, party, market and dawn layers, selected authored radio lines and local rhythms | Full cast VO, alternate station, extra emitters in transition pockets |

Respect reference and release rights separately. Keep any file with personal/nonprofit use or no redistribution terms private unless written rights cover the intended release. Review human scan rights and likeness for every asset. Record author, source, exact license and date, modifications, proof of allowed redistribution, version and final path. CC0 road, facade, lighting and visual reference assets can inform the browser pass once verified. Confirm the selected license covers the intended release. [Poly Haven asset license](https://polyhaven.com/license), [OpenGame rights requirements](https://opengame.io/rules)

## Audio, language and content

Rádio Horizonte supplies neighborhood texture and news of the player’s choices. Commission or generate original radio loops informed by everyday local rhythms and credit the performers and tools. Use distinct coast, rooftop and enclosed party acoustics. Duck music under alerts and dialogue, with captions for gameplay cues and internal gain controls. Bundle the production audio for offline play.

Use Brazilian Portuguese for street signs, place names, greetings and produced voices. Ship English text and prioritize Brazilian Portuguese as the first localization. Use the script’s stable line IDs to allow independent voice work. Get a Brazilian Portuguese fluency pass before recording. Example labels include **Jogar**, **Modo livre**, **Em busca**, **Desembarque** and **Rádio Horizonte**. Use fictional voices and avoid recognizable celebrity likeness or voice imitation. Subtitles, environmental audio and fixed shots form the dialogue fallback.

Use severe adult stakes and strong language throughout the fictional story. Put the weight of police abuse and abduction on the actors, sound, aftermath and witness decisions. The opening notice works with one Play button. Art uses non-graphic fictional action and original people. Review scenes and footage against the organizer’s rules on sexual content, violence involving real people and gratuitous real-world gore. [OpenGame jam rules](https://opengame.io/rules), [OpenGame terms](https://opengame.io/terms)

## Art handoff

Keep one calibrated image and one playable view per approved material or character family. Keep generation records with the production sources. Publish asset credits and usage rights alongside the game. Export a game-ready mesh after proving scale, motion, license and both graphics paths. Keep large archive originals and [mission concept boards](MISSION-ART.md) in the review pipeline. The [concept index](concept-art/good-business/README.md) lists the art and its sources. See the [character pipeline](CHARACTER-PIPELINE.md) for Meshy, Blender and VRM handoff.
