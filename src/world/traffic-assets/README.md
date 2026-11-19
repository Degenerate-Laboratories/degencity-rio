# Ambient vehicles

These three runtime LODs use Innerscene's CC0 models. Source model hashes and original downloads are in the [asset register](../../content/realistic/README.md). No image generator or external service was used.

| Packed asset | Source model | Packed SHA-256 |
| --- | --- | --- |
| hatch.glb | [Blue five-door compact hatchback](https://www.innerscene.com/tools/library/3d-parts/blue-five-door-compact-hatchback-5b95b2a0) | 113cdfe1e9e7fa9e5e9b296e9183d1bb82f86d5d1e2b72af53332d3727269913 |
| sedan.glb | [Graphite four-door sedan](https://www.innerscene.com/tools/library/3d-parts/graphite-four-door-sedan-eed96d12) | 46641c02fb8ed3021cea5a0de1ecfdc0a2e0e6fc4c62357f26d968346b868a95 |
| van.glb | [Delivery van](https://www.innerscene.com/tools/library/3d-parts/delivery-van-131990b3) | 25298a72a113055e4d6beab563db103c6da291e0f620ae40d395b9e99890760e |

From the repo root, run `python3 src/world/traffic-assets/prepare.py` with gltfpack 0.25 on PATH. The conversion aligns all three bodies facing +Z, bakes trim colors, and separates coachwork for instance paint. The runtime adds the hybrid mesh-and-paint taxi, trim stripe and brake lamps. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
