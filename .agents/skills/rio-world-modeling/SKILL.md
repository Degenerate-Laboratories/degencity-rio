---
name: rio-world-modeling
description: Build and review player-scale Rio architecture, walk-in interiors, street furniture and procedural materials in DegenCity Rio’s Three.js city.
---

# Rio world modeling

Read the game sheet, the relevant place in the world guide, and the current scene builder. Find the approach, entry pose, returning save and mission interaction before changing a footprint. Separate measured geographic facts from invented building plans in the place notes.

## Build for the camera a player has

- Block the path in metres. Check a doorway against the controller radius, the counter against the standing eye, and the hand prop against the actor. Preserve the broad silhouette while giving the close camera a real edge, reveal and thickness. At a counter, look up at the underside as well as across the top.
- Give hero objects a construction method. Describe how a chair bends from seat into back, where its frame meets the floor and where the feet wear. Use swept profiles, lathed rims, stitched seams and shaped or licensed meshes where their curves show in silhouette. Use the venue kit’s instances for repeated fittings.
- Work from the materials already credited in public/world-credits.txt and the local maps in src/world/surfaces.ts. Set UV scale in metres. Orient wood grain and plaster runs to match fabrication and gravity. Painted metal, worn timber, glass and stone should respond differently to a moving light. Use the installed threejs-procedural-materials skill for a specific missing surface.
- Put variation where the building experiences it. Anchor runoff under a sill, finger polish around handles, slightly darker plaster under a canopy and contact shade under furniture. Use stable object-space detail or baked textures. Watch the same area in movement for shimmer.
- Let real fixtures explain room light. Inspect the actor’s eyes, the paperwork and the brightest pane at the same exposure. Try emissive diffusers, local baked gradients or contact shading before adding shadow-casting lights. Keep material and distance-based lighting compatible with the city’s WebGPU and WebGL 2 paths.

## Prove the location

Walk from the street and use the room through its campaign interaction. Check a closed door, an open door, returning to the location and restarting inside it when relevant. Derive moving collision and visible geometry from the same dimensions. Register protective glazing with the shot system and remove its collider when the venue unloads.

Capture the approach, the visitor’s eye line and the closest meaningful prop in the running game. Inspect the frames at normal play size. Correct visible gaps, flat silhouettes, exposed seams, floating furniture, hidden lettering and details that disappear behind the glass. Measure frame time or renderer costs when adding dense meshes, lights or multi-layer materials. Record the renderer, route, observed defect and corrected frame in the local devlog. Keep authoring references separate from the static build.
