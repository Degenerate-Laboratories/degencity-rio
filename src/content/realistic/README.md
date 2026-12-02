# Modern Rio asset sources

Reviewed 2026-11-18. These independently sourced assets are review stage references. Their textures, geometry and material behavior provide targets for original production assets. Models only load when their view asks for them. The static stage figures establish wardrobe, scale and lighting.

| Local asset | Source and permission | Local preparation |
| --- | --- | --- |
| `assets/lia.glb` | Innerscene’s Riley, built from MakeHuman/MPFB CC0 assets and published as CC0. [Original asset](https://www.innerscene.com/tools/library/3d-parts/riley-3d-person-woman-standing-8d40398f) | Retained the source geometry and pose. Reduced texture dimensions to a maximum of 1024 px and encoded WebP. |
| `assets/bia.glb` | Innerscene’s Taylor turning pose. Original clothed adult with MakeHuman CC0 components. [Original asset](https://www.innerscene.com/tools/library/3d-parts/turning-to-look-back-3d-person-standing-bcd17ae0) | Same texture preparation. |
| `assets/davi.glb` | Innerscene’s Casey thoughtful stance, CC0. [Original asset](https://www.innerscene.com/tools/library/3d-parts/thoughtful-stance-3d-person-standing-4ac99d5a) | Same texture preparation. |
| `assets/renata.glb` | Innerscene’s Alex looking upward pose, CC0. [Original asset](https://www.innerscene.com/tools/library/3d-parts/looking-upward-3d-person-standing-fbf49423) | Same texture preparation. |
| `assets/compact-hatchback.glb` | Innerscene’s original unmarked five-door, CC0. [Original model](https://www.innerscene.com/tools/library/3d-parts/blue-five-door-compact-hatchback-5b95b2a0) | The original model, meshopt-compressed with 16-bit positions and normals (`gltf-transform meshopt --level medium`, 5.04 MB → 1.77 MB, 2026-12-01); node and material names are unchanged. The uncompressed bytes are at the source link and in Git before that date (sha256 `b5b7b28d…f4978a`). Runtime aligns +Z, adds reversible wear and wheel pivots, and applies Lia’s cream paint. |
| `assets/graphite-sedan.glb` | Innerscene’s original unmarked four-door, CC0. [Original model](https://www.innerscene.com/tools/library/3d-parts/graphite-four-door-sedan-eed96d12) | Original model bytes. Runtime aligns +Z and applies wear and rolling wheel pivots. |
| `assets/delivery-van.glb` | Innerscene’s unbranded panel van, CC0. [Original model](https://www.innerscene.com/tools/library/3d-parts/delivery-van-131990b3) | Original model bytes. Already faces +Z. Runtime applies wear and rolling wheel pivots. |
| `assets/apartment-facade.glb` | James Ray Cock’s Modular Urban Apartments Facade for Poly Haven, CC0. [Original modules](https://polyhaven.com/a/modular_urban_apartments_facade) | Assembled door, bay window and cornice modules into an original 9 × 6 m three-storey reference. Pruned unused modules and encoded source 1K maps as WebP. |
| `assets/street-light.hdr` | Andreas Mischok’s Urban Alley 01, CC0. [Original HDRI](https://polyhaven.com/a/urban_alley_01) | Original 1K HDR probe for physically based reflections and ambient lighting. |

All entries above use [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Poly Haven publishes its assets under [the Poly Haven CC0 terms](https://polyhaven.com/license).

Select **Open a local GLB or VRM** in the Zoo to inspect a model on your device. Check its material response, metre scale, rest pose and character metadata.

## Exact review asset SHA-256

```text
e70cb9a4cd58c84bc7011fedafac36ccb7374b39a6e2325734b3ed0526f44549  apartment-facade.glb
979248cc423251fde604ebfc5cea17eff609dc257e0d4da0ad946294ad475392  bia.glb
5eefc36202134d7adeff107c8a71bc7acd2bf5495881f53cfacb5a1659760c5b  compact-hatchback.glb
aece460583968f0e7b6d436781f331bef33e6ec17e2ef6b869c79ad88326b7ff  davi.glb
9bf34cceaa3f25088d37e6e0a737effc2e5d7a47b892514782fb7a90543808d4  delivery-van.glb
736f2fb92e8606db76714344d0c732ce1d033b74d9822b95da89c41e1c006308  graphite-sedan.glb
0a2f74095a0f58661b213548b5250a8fe92660b93738ae304624958a7e8793f1  lia.glb
0ca3a205f350b32f78c114e39145dfd67e34a8bbb9abd232e1e47fbdab0c1bb7  renata.glb
61aeab087aae22c1b4da31bc04e54987659d3bb0ee684d2b09df7a0bb81db476  street-light.hdr
```
