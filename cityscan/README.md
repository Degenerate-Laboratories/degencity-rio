# cityscan

Experiments in rebuilding Rio's look from open data. Runs beside the game; nothing here ships.

`make pair` renders the Copacabana district in the Mini World camera (orthographic, 45° tilt, 8 px/m) from our footprints, surveyed heights and the municipal aerial photo, then places it beside the Mini World capture of the same ground. It also renders the same blocks turned 90°.

| Input | Source | Terms |
| --- | --- | --- |
| Footprints, heights | `src/world/data` (OpenStreetMap; IPP Edificações 2013) | ODbL 1.0; CC BY 4.0 |
| Aerial photo | IPP `Imagens/Mosaico_2024`, 15 cm true-orthophoto | CC BY 4.0, credit Instituto Pereira Passos, PCRJ |
| Look target | Mini World `rio_niteroi2x` tiles (derived from Google 3D Tiles) | Reference only. Never ship or commit |

`make trees DISTRICT=hillside` reads tree crowns and roof colours from the aerial photo into `src/world/data/<district>-trees.json` and `-roofs.json`, which the game ships (credited in `public/world-credits.txt`). `make shot STOP=hillside LABEL=now EXTRA=eye=170,1` saves four captures of the running game; drop `EXTRA` for street level.

`make roads` drives every drivable road on paper and ranks blocks, missing asphalt, jolts and dead ends, with a map and a review link for each (`out/road-audit.json`, `out/road-audit.png`). `coast-tiles.json` lists the 108 map cells the shoreline crosses. The plan for both is in [the world pass handoff](../docs/WORLD-HANDOFF.md).

`make circuits` plans each race circuit on the road graph, prints its length, tunnels and grades, and draws it to `out/circuit-<id>.png`. `node view.mjs <label> <name>=<x>,<z>[,<yaw>][@<up>,<down>,<ahead>]` captures the running game at any points or map stops. `node probe.mjs <script.mjs>` runs a script against the game's region in Node.

Downloads cache in `refs/`, frames land in `out/`. Both are Git-ignored.
