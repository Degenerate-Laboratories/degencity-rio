# World pass handoff

Written 2026-11-19 for whoever continues the world, coast and road work in a fresh session, and updated the same evening after the road and coast pass. It records what is live, what has been built, how to review it, what went wrong along the way, and what is left. The gym work has its own [gameplay handoff](HANDOFF.md).

## Road, tunnel, coast and circuit pass (2026-11-19 evening)

Not deployed, not committed. `make check`, `make check-worldgen` and `make build` pass. Viewed in Chrome on WebGPU, and one venue view on forced WebGL 2.

| Built | Where | What it does |
| --- | --- | --- |
| Road grading | `src/world/road-grade.ts`, `regional.ts` | Every drivable road has a height profile solved on the road graph: near the ground, slow to change, never steeper than its class allows, one height wherever roads share a vertex. `region.terrainHeight` cuts and fills the ground to it within 6 m of the asphalt and blends back over up to 24 m. Roads that cross without a shared vertex and without headroom are tied to one height. |
| Bare-earth ground | `regional.ts` (top) | The elevation survey measured rooftops, so flat Copacabana stood on 15 to 25 m of false hills, and every hillside was smeared about 100 m across the streets at its foot. Low ground that stands a little above the lowest land within 320 m is pressed to that level; sloping samples beside level ground take that level. |
| Tunnels and viaducts | `road-grade.ts`, `road-strips.ts`, `regional-city.ts` | A tunnel or viaduct carries one grade from portal to portal across all its source ways. A tunnel is bored where it has 7 m of cover and an open cut where it has not, or where a street runs low over it. Where a street crosses high above a mouth the bore starts before the crossing. Bored stretches get a tiled lining with two lamp lines. The lining and floor run 9 m out over the approach to a concrete portal face, and the ground closes over the first metres of bore as a hood. `structureStrips(key)` returns the driving surface of every bridge, tunnel and stacked road in a cell for colliders. |
| Near ground | `src/world/ground.ts`, `regional-landscape.ts` | A 4 m ground grid per map cell replaces the coarse regional mesh within two cells of the player, built one cell a frame. One material serves near, regional and far terrain: the satellite photo decides planted or paved and how light, tiling textures give grain, steep ground shows rock. |
| Street deck | `street-plan.ts` | `readStreetPlan` splits every deck edge longer than 5 m so the deck follows graded ground. The file is RST2 (varint deltas, see docs/TECH.md); index arrays are `Uint32Array` in memory. |
| Shoreline | `regional.ts` (`shoreDistance`, `shoreSand`), `tools/world/shore-sand.py` | Dry land is never below 1.7 m. From the waterline it climbs a stone bank in under 3 m, or, where the ground photo shows a beach, a sand slope of about 1 in 18. The sea bed falls away from the same line. `src/world/data/shore-sand.json` holds 589 sandy waterline points read from the shipped Sentinel-2 photo. |
| Stacked roads | `regional.ts` (`groundHeight(x,z,from)`), `controller.ts`, `traffic.ts` | Where roads are stacked, the car, the walker and traffic stay on the level they are on. |
| Race circuits | `src/world/circuits.ts`, `race-venues.ts`, map | Four circuits planned on the road graph, each starting at a Posto Onda forecourt with a canopy, pumps, sound stage, crowd and a chequered gantry. They are map stops (`/?at=race-tuneis`) and are drawn on the map. `circuitCourse(id)` returns the line as `{x,y,z,half}` points for the racing code. |

Road audit, same threshold as before (more than 0.45 m in 2 m):

| | Before | After |
| --- | --- | --- |
| Flagged length, all 374 km | 27.16 km | 2.71 km |
| Motorway, trunk and primary (73 km) | 4.0 km | about 20 m |
| Secondary | not split out | 70 m |
| Blocked | 0.56 km in 54 places | unchanged: not worked on |

About 1.38 km of what is left lies inside the Lapa, Santa Teresa and Santa Marta districts, whose ground this pass did not touch. The other 1.24 km is residential and service lanes.

Circuits (`make -C cityscan circuits`):

| Circuit | Length | In tunnel | Steepest | Largest change of grade in 8 m |
| --- | --- | --- | --- | --- |
| Atlântica (sprint, fort to Leme) | 3.79 km | 0 | 1.4% | 0.7% |
| Três Túneis (Velho, Pasmado, Novo) | 7.28 km | 564 m | 15.0%, at the north mouth of Túnel Velho | 10.8%, same place |
| Aterro (expressway loop) | 12.28 km | 0 | 12.7% | 6.0%, inside the airport district |
| Rebouças (Cosme Velho to the lagoon) | 11.56 km | 1.97 km | 13.5% | 9.9%, at the Cosme Velho ramp |

Eight points round the Três Túneis lap, the four start venues, five tunnel mouths and sixteen aerial frames round the coast were looked at. No person has driven a lap.

The driving session ran its physics car (Rapier, 120 Hz, no buildings or traffic) down all four at about 110 and 165 km/h on an earlier state of this pass. Atlântica was clean. The other three broke only where a street tile hands over to a tunnel or ramp strip: no surface for 5 to 12 m in front of tunnel mouths, strips missing inside the airport district, and surfaces crossing the lane at the Cosme Velho ramp. After the mouths and district strips were changed it ran again: no gaps on any circuit, Atlântica fully clean (no flights, bottoming or strikes), and three places where two drawn surfaces disagreed in height: the north mouth of Túnel Velho, where OpenStreetMap maps the two galleries on top of each other, the airport interchange, and the Cosme Velho ramp. Those were then changed: graded bridges and stacked roads lie on the ground like the street deck, every road inside an authored district lies on that district's ground, overlapping bores share one floor and one mouth, and a bore is held deep enough to pass under a street that is nearly high enough. That last state has not been re-driven.

**Tunnel clean-up and sidewalks (same night, after the user watched a preview lap).** `/?lap=<circuit id>` drives the hatchback round a circuit on rails with traffic off (`src/client/preview-lap.ts`; `&from=<x>,<z>` starts part-way; `make -C cityscan lap CIRCUIT=tuneis` opens it; `node cityscan/lap.mjs` captures frames). The first lap showed dirty tunnels: stray road slabs, gaps to the sky, portal blocks mid-tunnel. The tunnel rules were simplified: a tunnel is bored from its first to its last covered piece with one mouth at each end; a tunnel mapped on top of a longer one (Túnel Velho's and Santa Bárbara's second ways) rides in that bore, which is drawn wider; the ground always closes over the lining and its sides are an earth bank; lining panels are continuous; no lamps or sidewalk stand at a mouth; portal piers stop short of a neighbouring bore. `region.groundHeight(x,z,from)` now returns the surface under the caller, so the chase camera stays in the bore. `cityscan/layers.mjs` lists stacked or missing surfaces under each circuit point. Sidewalks: `tools/world/compile-streets.py` now paves from the kerb to the building line wherever a building stands within 10 m of the kerb, and the kerbside strip is 3.0 m on arterials and 2.2 m elsewhere (was 2.5 and 1.65). `sidewalkTexture()` draws pale Portuguese stone setts with a diamond lattice of black bands; districts use the same. The back edge of a sidewalk has a stone face, and the near ground lies 0.1 m under the asphalt. The Avenida Atlântica planting beds were refitted (30, was 33). Re-bake with `uv run --with 'shapely>=2.1,<3' --with numpy tools/world/compile-streets.py`, then `tools/world/prepare-boulevard.py` the same way, then `node tools/world/prepare-city-walks.mjs`. Not done: street trees outside the two baked districts, tree pits, kerb ramps, cobbled old-centre streets, the wave mosaic anywhere but the beachfront promenade.

**Left to do, in order.**

1. Re-run the driving session's car test (`scripts/check-drive-city.mjs`, theirs) on all four circuits, then drive each by hand.
2. District ground. Road grading stops 10 m outside the six authored districts, and their own ground still reads rooftops. Lapa and Santa Teresa hold half the remaining flagged road; the Aterro circuit's sharpest point is inside the airport district.
3. The north mouth of Túnel Velho (a 15% ramp into the bore and a 20 m open stretch inside it), the Cosme Velho ramp on the Rebouças circuit, and the 54 blocked places.
4. Coast, tile by tile. The shoreline is now continuous everywhere, but it was repaired by rule and checked from the air. It was compared with Mini World at three places and the user's linked view, not cell by cell. The stone bank is a plain slope with no boulders, there is no cycle path or shore planting, and Sugarloaf's cable car is unchanged.
5. Tunnel light. Linings are lit by their own material; cars inside are still lit by the sun.
6. Trees and buildings were not re-planted for the new ground, and the regional woodland still avoids roads by its old rule. Forecourt lots clear every building within 20 m, which leaves a large bare lot in dense blocks.

## Where things stand

| | |
| --- | --- |
| Live site | `degencity.ai`, Worker version `0f7d8a80-0cd4-42c9-b574-f819974b34dd`, deployed 2026-11-19. Roll back with `wrangler rollback ab46e0de-e565-4428-a261-36861b6f9a82 --config wrangler.jsonc`. |
| Not yet live | The `?pos=` review link, the road audit and the coast tile list below. They were added after the deploy. |
| Git | Nothing from this work is committed. The working tree also holds other agents' gym, driving and blog changes. |
| Checks | `make check` and `make check-worldgen` pass. `make build` and `make build-public` pass. One `make check` run failed with no message and passed on re-run; cause unknown. |

## Run and review

| Need | Command or link |
| --- | --- |
| Play the game with sounds and campaign files | `make dev`. It takes port 5174 when the review server holds 5173. The review server (`make review`) does not serve `public/`, so sounds fail there. |
| Production copy | `make build`, then `make preview` (port 4173). |
| Open at a map stop | `/?at=beach` (also `lapa`, `hillside`, `copa`, `marina`, `estate`, `airport`, `arches`). |
| Open at any world point | `/?pos=<x>,<z>[,<yaw>]` parks the car there with the player beside it. |
| Move the review camera | `&eye=<metres up>,<radians down>,<metres ahead>`. `&eye=170,1` is an aerial view; `&eye=-7.5,0,120` at the beach is underwater. |
| Stats in the page | `&profile=1` writes forest, sound, water and render counts to `#view` data attributes. |
| WebGL 2 fallback | `&renderer=webgl2`. |
| Captures | `make -C cityscan shot STOP=beach LABEL=now EXTRA=eye=170,1` saves four frames to `cityscan/out/`. `node cityscan/view.mjs <label> <name>=<x>,<z>[,<yaw>][@<up>,<down>,<ahead>] …` captures any points; a map stop such as `race-tuneis` works in place of a position. Yaw is clockwise from north. The first capture after a large code change often times out once; run it again. |
| Probe the world from Node | `node cityscan/probe.mjs <script.mjs>` loads the game's region and runs a script against it. |

World coordinates are metres from the Lapa district origin (`-43.1790429, -22.9152505`): x east, z south. `lon = lon0 + x / (111320·cos(lat0))`, `lat = lat0 − z / 110760`. Regional data is cut into 384 m cells named `<i>_<j>` with `i = floor(x/384)`, `j = floor(z/384)`.

## What the last session built

| System | Files | Notes |
| --- | --- | --- |
| Botanical forest and street trees | `src/world/botany.js`, `botany-instances.js`, `forest.ts`, `forest-crown.ts` | The coastal library's canopy geometry within about 65 m and baked impostors beyond. Trees are planned 4.6 m apart inside woodland, in 256 m cells out to 1,500 m. WebGPU only; WebGL 2 keeps the low crowns. |
| Trees and roof colours from the aerial photo | `cityscan/trees.py` → `src/world/data/{copa,hillside}-{trees,roofs}.json` | Read from the city's 2024 orthophoto (CC BY 4.0). Only these two districts are baked. |
| Recorded soundscape | `src/client/soundscape.ts`, `vendor/coast/audio`, `public/sound/coast` | 33 CC0 recordings. Surf timing is the mixer's own, not yet tied to the simulated waves. Nobody has listened to it critically. |
| Scene passes and post chain | `src/world/ocean.js` | Opaque pass, colour and depth copy, water and transparent pass, then ambient occlusion, underwater medium, temporal anti-aliasing, bloom and grading. The sky, sun and exposure are still the game's own. |
| Underwater and swimming | `ocean.js`, `beach-ground.ts` (`seaFloor`), `regional.ts`, `geography.ts`, `controller.ts` | Only the Atlantic within 300 m of the Copacabana waterline is open. C dives. |
| Breakers and spray | `ocean.js` (`coastStations`, `RioShore`) | Stations run along `region.coast`. The along-shore axis is fixed for the Copacabana and Leme arc. |
| Shore distance bake | `tools/world/shore.py` → `src/world/data/shore.png` | Rasterised four times finer and smoothed. Run with `UV_CACHE_DIR=<a scratch folder> uv run --with pillow --with numpy --with scipy tools/world/shore.py`. |

The coastal library lives in `vendor/coast` (MIT, DRG Software Solutions LLC). It was copied from the sibling Rio study at `../degencity` (`vendor/tidewater`, commit `e033383`); `vendor/coast/sources.json` lists every file and hash. Still not wired from that library: physical atmosphere and volumetric clouds, terrain and sand shading, grass and understory, reef, fish and whale, footstep and swim sounds.

## Reference rules

- **Mini World** (`miniworld.marceloeduardo.com/cidades/?city=rio_niteroi`) is a look target only. Its paintings derive from Google 3D Tiles. Captures stay in `cityscan/refs/`, which Git ignores, and never enter a build. Use it for colour, tone and what belongs where; do not trace or model from it.
- **IPP Mosaico 2024** (`pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer`) is a 15 cm true-orthophoto under CC BY 4.0. Data read from it may ship, with the credit in `public/world-credits.txt`.
- Record every source, date and tool in the local `DEVLOG.md`.

A Mini World view link is `…/cidades/?city=rio_niteroi&v=<fx>,<fy>,<zoom>`, where `fx`, `fy` are fractions of its canvas. `cityscan/pair.py` holds the camera maths and reproduces its pixel positions to within 3 px.

## The road audit, as first run

Players will spend most of their time driving and racing, so road breaks come first.

`make -C cityscan roads` drives every drivable road on paper. It samples each one every 2 m with the car's three contact circles, on the same street deck the game renders, and flags four things: **blocked** (the car cannot move), **no asphalt** (a surface street with no rendered road), **jolt** (more than 0.45 m of height change in 2 m) and **dead end** (a major road whose end touches nothing). It writes `cityscan/out/road-audit.json`, a map at `cityscan/out/road-audit.png`, and prints the worst places with a `?pos=` link each. Scores weight motorways and trunks five times a residential street.

Result on 2026-11-19, 374.3 km of drivable road:

| Finding | Places | Length |
| --- | --- | --- |
| Jolt | 1,461 | 27.16 km |
| Blocked | 54 | 0.56 km |
| No asphalt | 0 | 0 |
| Dead end | 0 | 0 |

Motorways, trunks and primaries carry 194 of those places over 4.0 km of their 73.4 km. The worst, by length flagged:

| Road | Flagged | What the capture showed |
| --- | --- | --- |
| Avenida Epitácio Pessoa (Lagoa) | 740 m | Terrain bulges through the avenue; cars tilt on a grass slope. |
| Avenida Borges de Medeiros (Lagoa) | 705 m | Not viewed. Same class of finding. |
| Túnel André Rebouças | 430 m | No tunnel: the road and its traffic sit on the open hillside. |
| Túnel Antônio Rebouças | 407 m | Not viewed. Same class of finding. |
| Avenida das Nações Unidas | 210 m | Not viewed. |
| Avenida Oswaldo Cruz | 134 m | Not viewed. |

Most blocked metres are in the Lapa district (Rua Marquês Rebelo, Rua Taylor, Ladeira de Santa Teresa, Avenida Mem de Sá) and the estate district (Ladeira do Meireles).

Only the top two findings were checked by eye, and both were real. The root causes in code are not diagnosed. The likely areas, as a starting point and not a finding: tunnel roads have no bored grade in `region.groundHeight`, and the coarse regional terrain is not flattened under at-grade trunk roads the way the street deck does for surface streets. Before fixing, open five or six links across road classes to see how many jolts are real bumps and how many are steep but drivable hills; tune the 0.45 m threshold if hills dominate.

Work the list from the top: fix a class of break, re-run the audit, and record the before and after numbers.

## The coastline, tile by tile

The coast is where the street-level view is weakest. `cityscan/coast-tiles.json` lists the 108 cells the mapped shoreline crosses, each with its world centre, latitude and longitude, sector, district, coast length, whether regional buildings exist there, and its Mini World canvas fraction (`mw`).

| Sector | Cells | Coast | Detailed district | Mini World view |
| --- | --- | --- | --- | --- |
| Santos Dumont and Centro | 11 | 4.9 km | airport | `v=0.5205,0.4014,40` |
| Glória and marina | 9 | 2.9 km | airport, marina | `v=0.5030,0.4600,40` |
| Flamengo | 8 | 3.1 km | none | `v=0.5543,0.5620,40` |
| Botafogo | 5 | 1.3 km | none | `v=0.5379,0.6252,40` |
| Urca, Sugarloaf and Praia Vermelha | 25 | 10.6 km | none | `v=0.6754,0.5880,40` |
| Leme | 12 | 4.6 km | none | `v=0.6982,0.6821,40` |
| Copacabana | 9 | 3.5 km | copa | `v=0.5984,0.7892,40` |
| Arpoador edge | 2 | 0.5 km | none | `v=0.6026,0.8539,40` |
| East shore and islands | 27 | 11.2 km | none | `v=0.9356,0.4759,40` |

Sector names come from the nearest bairro label, so check the edges. The east shore cells lie across the bay mouth, partly beyond the Mini World canvas. Ipanema beach is outside the map; the mapped coast ends near Forte de Copacabana.

**Bondinho.** Praia Vermelha is at world (1307, 4436), cell `3_11`; Morro da Urca at (1368, 3982), cell `3_10`; Pão de Açúcar at (2347, 3792), cell `6_9`. Both spans form part of the skyline. The development sightseeing visit boards at Morro da Urca for the ride to Pão de Açúcar. [Bondinho in the world](WORLD.md#bondinho--praia-vermelha-morro-da-urca-pão-de-açúcar)

**Per tile.** For each cell, in driving order along the shore:

1. Open the Mini World view and the orthophoto for the cell, and the game at `/?pos=<x>,<z>&eye=120,1` and at street level.
2. Write down what is missing or wrong: shoreline shape, seawall or sand, road and sidewalk, trees and palms, building massing and colour, landmarks.
3. Fix it in the generator or its data, never by hand-placing one-off meshes where a rule would do. Prefer data read from the orthophoto.
4. Re-run `make check`, the road audit for that cell, and a before and after capture. Log it.

**Tooling to build first.**

- `cityscan/pair.py` renders only a detailed district. Give it a cell key: footprints for regional cells are in `src/world/data/blocks/<i>_<j>.json`, rows of `[osmId, height, ring, …holes]` with ring values alternating x and z in half-metres from the cell origin.
- A contact sheet per cell: Mini World, orthophoto render and the game's aerial capture side by side.
- Trees and roof colours are baked for two districts. Extend `cityscan/trees.py` to regional cells along the coast.
- Swimming, breaker stations and the fixed along-shore axis are tuned for Copacabana. Praia Vermelha, Flamengo, Botafogo and Leme need their own check; wave exposure is reduced north of z = 5200 and minimal north of z = 3700.

## Things that cost time

- **Layers and lights.** The water pass camera sees only layers 1 and 2. A light left on layer 0 lights nothing there; the water drew black until the sun and fill light were put on all layers.
- **Materials with their own motion-vector output** (water, plants) fail to compile against the canvas. Compile through `ocean.compile()`, which uses the real passes.
- **Angles in shaders.** A yaw of millions of radians loses precision in 32-bit floats and plants drew as solid cards. Wrap to 2π.
- **Breaker stations must be in coastline order.** The lip joins each station to the next in the buffer.
- **World-origin coordinates in wave phase.** The library's along-shore coordinate turned half a degree of direction noise into a 60 m jump, 7 km from the origin, and shredded the crests. Anything periodic computed from world position this far out needs a local axis.
- **Raster distance fields.** A one-pixel raster of a line puts a staircase in its distance transform. Rasterise finer or compute from the vector.
- **Headless captures.** Background tabs do not render, so run pages one at a time. Click Play for real so audio is allowed.
- **Public build rules.** `scripts/build-public.mjs` rejects `.md`, `.ts` and source maps anywhere in the package.
- **Disk.** The external volume ran to under 300 MB free during the session from builds and clips.
- **Survey heights are not ground.** The elevation data reads roofs and tree crowns. Smoothing a road over it only hides the error; correct the ground first.
- **Two roads, one ground.** A street deck is one surface. Where a street crosses over a tunnel mouth or under a viaduct, one of the two has to become its own strip, or their heights have to be tied.
- **Shell.** zsh does not split unquoted variables but does split command substitution; a bad `mkdir -p` scattered empty folders. Copy file lists from Python.
