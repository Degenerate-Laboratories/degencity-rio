# Rio atlas and geography

Open [Map in the local review](http://127.0.0.1:5173/review/#map). The atlas offers a full square, Copa close-up, true north, pan and zoom, layer controls, and selectable places and routes. The story pins identify broad staging areas for fictional characters and venues.

The main game now starts in Lapa and uses six compact district extracts. This document describes the separate regional review atlas. [Playable world](WORLD.md)

## Planning square

The geographic review uses a **9.3 km × 9.3 km** square on a local metre grid. Its positive horizontal axis runs 46° south of geographic east. In the rotated display, geographic north points toward the upper-left. Cristo Redentor sits **850 m eastward along the local horizontal axis and 1,250 m up from the lower-left corner**. This inset keeps the entire beach arc through Forte de Copacabana and Leme and the Santos Dumont peninsula within the same square. Riotur identifies the two forts as the ends of the beach arc. Pão de Açúcar is a second skyline marker across Botafogo. [Riotur · Rio beaches](https://riotur.rio/en/que_fazer/rio-beaches/), [Riotur · Pão de Açúcar](https://riotur.rio/que_fazer/paodeacucar/)

| Corner in the rotated view | WGS84 latitude / longitude |
| --- | --- |
| Lower left | 22.954210° S, 43.225029° W |
| Lower right | 23.014374° S, 43.162018° W |
| Upper right | 22.956275° S, 43.096767° W |
| Upper left | 22.896111° S, 43.159779° W |

Corcovado is the long-view landmark. The local projection puts the official SBRJ aerodrome reference at **917, 8,026 m** inside the square. The story marker on the map is offset to the public landside area. Cristo Redentor sits on Corcovado within Parque Nacional da Tijuca. Its elevation, slope and silhouetted shape guide the world view. [Riotur · Parque Nacional da Tijuca](https://riotur.rio/que_fazer/parquenacionaldatijuca/), [DECEA · Santos Dumont aerodrome reference](https://aisweb.decea.mil.br/?codigo=SBRJ&i=aerodromos)

## Build target

| Area | Scope |
| --- | --- |
| Copacabana core | Densely authored playable streets along Avenida Atlântica, connecting the promenade to the inland service blocks. Prototype the Maré Alta theft and Copa escape before building the district. Treat the full beach and the rocky ends as backdrop where outside the playable strip. |
| Corcovado | Distant landmark mesh and elevation profile, visible where street geometry allows. |
| Botafogo and Flamengo | Corridor review and environmental references for hills, waterfront connectors and the public hearing. |
| Marina da Glória | Public waterfront reference for a playable charter arrival and an authored yacht interior. [Rio Film Commission · Marina da Glória](https://www.riofilmcommission.com/locacoes/marina-da-gloria/) |
| Hillside transition | Author a composite hillside market, service yard and gala estate. Venue pins are indicative design markers. Build original pedestrian links, levels and collision. |
| Santos Dumont | Proposed extension and landside arrival scene. Prioritize a public forecourt, terminal sightline and bay horizon when the Copa slice is ready. |

The map contains public road geometry and a separate authored mission layer. The **2.45 km Copa loop**, **7.47 km marina corridor**, **2.77 km hillside transition** and **1.95 km airport corridor** are planning traces over connected road vertices. They help assess scale and sequencing. The routing model treats roads as undirected and omits turn restrictions, elevation and playable access rules. A shipping route needs those additional checks.

For the gameplay preview and environment art, use the real Avenida Atlântica approach to Posto 6 and the view up the beach toward Leme. Check the curve of the coast, the location of the fort and the sightline from street height against the atlas and mapped location references. The gameplay reference study matches scenes in the clip to specific Rio locations and documents the evidence for each. [Gameplay location study](RIO-GAMEPLAY-REFERENCE.md)

## Sources and reproducibility

The development atlas uses licensed OpenStreetMap road, land-cover and coastline extracts. The table lists the snapshot inputs for its compiler.

| Snapshot input | Provenance and coverage |
| --- | --- |
| `rio-osm-roads.geojson.gz` | OpenStreetMap API v0.6 bounded map responses retrieved November 8, 2026. This is the street-detail layer in Copa and the surrounding coastal districts. |
| `rio-regional-arteries.geojson.gz` | OpenStreetMap major through tertiary roads, retrieved November 8, 2026 from the Overpass mirror. The snapshot metadata reports July 15, 2026 upstream OSM data. The regional extension uses this layer where the detailed source ends. |
| `southeast-coastline.geojson.gz`, `southeast-landcover.geojson.gz`, `southeast-landcover-areas.geojson.gz` | Geofabrik’s November 8, 2026 Sudeste extract, retrieved November 9 for the atlas snapshot. Coast direction supplies the land polygon and selected water and green polygons give geographic context. [Geofabrik · Sudeste](https://download.geofabrik.de/south-america/brazil/sudeste.html), [OpenStreetMap coastline tagging](https://wiki.openstreetmap.org/wiki/Tag:natural%3Dcoastline) |

The generator verifies each gzip SHA-256 against the source manifests. It keeps only the required geometry and road classes within the new square, quantizes the result to metres and saves the route traces. The browser loads the JSON from a local asset and offers it for download with its projection parameters and attribution. The extract is licensed ODbL 1.0. The original story pins and review interface are kept in separate files. [OpenStreetMap copyright and attribution](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

```sh
python3 src/content/geography/build-rio-atlas.py "$ATLAS_SOURCES"
```

Set `ATLAS_SOURCES` to the directory containing the source snapshot. The checked-in extract contains 5,061 road paths, 45 coastline paths, 11 land rings and four route traces. It is about 633 kB before compression.

## Playable regional build

The main game now uses the planning square plus a continuous extension for the aqueduct and Praça Cardeal Câmara. Six detailed districts sit in that shared world. Open the game’s map for the regional driving graph, destinations and a downloadable copy of the map database. The geographic review retains its earlier route studies. [Runtime architecture](WORLD.md) · [Aqueduct brief](LAPA-ART-DIRECTION.md)
