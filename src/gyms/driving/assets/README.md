# Driving / Racing gym assets

## Cars (`cars/`)

Five car bodies, each with one wheel, prepared by [`tools/cars/convert.py`](../../../../tools/cars/convert.py)
on 2026-11-19 and packed with gltfpack (meshopt). The source file, checksum and settings for each are in
[`tools/cars/sources.json`](../../../../tools/cars/sources.json).

| Car | Model | Source download |
| --- | --- | --- |
| Trovão | `trovao.glb` | `Sport_Car.blend` |
| Víbora | `vibora.glb` | `Lamborghini+Huracan+LP6401.zip` |
| Onça | `onca.glb` | `GTR+35.blend` |
| Brasa | `brasa.glb` | `Mustang.zip` |
| Maré | `mare.glb` | `audi.zip` |

Licence: CC0, downloaded from CGTrader, as stated by the project owner on 2026-11-19. The files carry no
download metadata and the page links are not on record; add them here when they are. The models are
third-party replicas of production cars. Conversion drops badges, logos and number plates, and the gym gives
the cars fictional names. No file was generated.

## Everything else

Traffic cars, the motorcycle and its rider come from `src/world/traffic-assets` (Innerscene, CC0). The sky is
the Combat gym's CC0 Bambanani Sunset from Poly Haven. Road, paving, façade and prop surfaces are drawn in
code, and all sound is synthesised in the page.

## Reference pack (`ref/`, local only, unused)

Car models and sounds copied from the Claude-for-speed reference on 2026-11-19 for the first local build. They
have no licence, several were extracted from commercial racing games, and nothing in the code loads them any
more. The folder is Git-ignored. Checksums: [`ref.sha256`](ref.sha256).
