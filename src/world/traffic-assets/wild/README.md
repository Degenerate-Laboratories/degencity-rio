# Wild traffic and responders

Low-triangle copies of the vehicles `tools/cars/convert.py` prepares, made on 2026-11-19 with
`node tools/cars/lod.mjs <converted folders> <out>` (gltfpack 0.25, meshopt, images stripped): about 5,000
triangles a body and 500 a wheel. The tank was reduced per material instead (hull kept, track links simplified)
and is 27,348 triangles; only one is ever out.

| File | Fictional name | Source download |
| --- | --- | --- |
| `rubi` | Rubi | `la+ferrari.rar` |
| `relampago` | Relâmpago | `GT40.blend` |
| `cunha` | Cunha | `Tesla_Cybertruck.blend` |
| `formula` | Fórmula | `mclaren_mp45_4k.blend` |
| `vibora`, `onca`, `brasa`, `mare` | as in the driving gym | see `src/gyms/driving/assets/README.md` |
| `cavalo`, `carreta`, `bau` | tractor unit and two articulated lorries | `truck+pack.blend1` (Truck 5, 2, 8) |
| `bombeiro` | fire engine | `Cape+Town+Fire+Engine_FreeDownload.blend` |
| `tanque` | tank | `Tank.zip` |

Licence: CC0, downloaded from CGTrader, as stated by the project owner on 2026-11-19. Page links are not on
record; add them here when they are. Several are replicas of production vehicles: conversion drops badges,
logos and plates, and the game gives them fictional names. Settings per model: `tools/cars/sources.json`.
The patrol car (`viatura`) is the city's own `sedan.glb`. No file was generated.
