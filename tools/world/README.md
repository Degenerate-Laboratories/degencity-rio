# Building the continuous Rio map

The local detail database is `src/world/data/districts.json`. The main game's map credits link to the same downloadable JSON. Its geographic features are © OpenStreetMap contributors and are offered under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The source is the [OpenStreetMap API](https://www.openstreetmap.org/copyright). The six small source responses and elevation PNGs were retrieved November 18, 2026, local time. Exact URLs and SHA-256 checksums are in [sources.json](sources.json).

| Detailed area | Width | Public road and path sections | Mapped building outlines | Mapped step sections |
| --- | ---: | ---: | ---: | ---: |
| Lapa | 500 m | 103 | 705 | 6 |
| Santa Marta | 530 m | 64 | 842 | 5 |
| Copacabana | 640 m | 83 | 184 | 7 |
| Glória marina | 620 m | 98 | 13 | 5 |
| Santa Teresa estate district | 520 m | 60 | 311 | 8 |
| Santos Dumont public frontage | 460 m | 147 | 16 | 0 |

Each district has a WGS84 origin and a metre grid with east along positive X and south along positive Z. The compiler clips way geometry to the playable extent, quantizes coordinates to decimetres, simplifies rings, and removes personal property tags. A stable identifier such as `way/44016153/0` identifies an OSM way and clipped part. Public roads, paths and steps keep their recorded centre lines. Santa Marta gives mapped paths priority where roof outlines overlap a public lane. The adjusted pieces carry an explicit `adjustedForPath` flag. Only closed way footprints are included. Some relation-only polygons, courtyards, or unmapped buildings can be absent. The authored yacht, composite estate, and terminal frontage have reserved space. The runtime translates each detail scene into the common Lapa map frame and streams it as the player approaches.

Road width uses mapped width or lane count when present, followed by a class-specific width estimate. Building height uses OSM height or levels, then the 2013 IPP municipal roof survey. The remaining gaps use comparable nearby roofs or a footprint-based estimate. The renderer derives doors, glazing, roof tanks, balconies and finishes from each feature's identifier, dimensions, and relationship to the nearest road. Their appearance is an architectural interpretation. The game uses the same footprints for collision. Interior layouts for venues live separately from the mapping database. Stair artwork is original.

Each district includes a 33-by-33 terrain sample grid from Mapzen/Tilezen Terrarium zoom 13. A separate 180-bearing skyline samples zoom 10 relief out to 14 km. The zoom 13 response headers identify SRTM S23W044 and ETOPO1. SRTM data courtesy of the U.S. Geological Survey, NASA and NGA. ETOPO1 data courtesy of NOAA. [Tilezen sources](https://github.com/tilezen/joerd/blob/master/docs/data-sources.md) and [combined attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Radar elevation reflects tree and roof canopies. The game eases the coastal grade, levels its fictional venues, and grades the first portion of Rua Manoel Carneiro to meet the authored treads. The skyline is a distant silhouette.

## Rebuilding the six detail areas

Use Python 3 with Shapely 2 and Pillow. Run the following commands from the project root. Downloads are development inputs. The game performs no live geodata requests.

```sh
python3 -m venv /tmp/degencity-world-venv
/tmp/degencity-world-venv/bin/pip install 'shapely>=2,<3' pillow
mkdir -p /tmp/degencity-world-inputs
python3 - <<'PY'
import json
import pathlib
import urllib.request
dest = pathlib.Path("/tmp/degencity-world-inputs")
for source in json.loads(pathlib.Path("tools/world/sources.json").read_text()):
    request = urllib.request.Request(source["url"], headers={"User-Agent":"DegenCityRioOfflineMap/1.0"})
    with urllib.request.urlopen(request) as response:
        (dest / source["file"]).write_bytes(response.read())
PY
/tmp/degencity-world-venv/bin/python tools/world/compile.py /tmp/degencity-world-inputs
```

The compiler checks input hashes before replacing the extract. Public OSM map queries serve live data and exact XML bytes can change. Use the original downloaded inputs for exact regeneration. To intentionally accept refreshed inputs, review their provenance and run the compiler with `--refresh`, then review both the manifest and district diff.

## Regional geography and long views

The world preserves the complete rotated 9.3 km planning square and extends its northwestern edge to include the full Lapa aqueduct, adjacent public squares and the previously authored Lapa streets. Positive X is east, positive Z is south. The WGS84 origin is the foot of Rua Manoel Carneiro. The entire ocean and its islands follow the checked-in, ODbL-licensed coastline extract. Water is at zero metres. The charter berth sits within the mapped marina basin. The land mesh, quay wall and ocean distance field are baked from that bank.

The regional street network contains 6,029 clipped OSM road and pedestrian way sections. The game also merges newer ways from the six local surveys when their OSM way ID is missing. Source way IDs, original junction vertices, route widths, road names, one-way direction, lanes and layer are preserved when provided. Bridge and tunnel ways use interpolated entrance and exit elevations. Road curves use their mapped positions. Terrain profiles and junction shapes are game approximations. The six detailed districts and the street network share colliders, world coordinates and terrain height queries.

Outside the six detail areas, 18,006 source footprint pieces are packed into 205 geographic tiles, 384 m per side. A building record stores OSM ID, optional mapped height, exterior ring and optional holes. Ring values alternate X/Z half-metres relative to the tile origin. The unstreamed skyline retains 19,449 measured-outline volumes in 215 batches, including each detailed core. The RIO2 format includes the original building row index in each record so a removed building can be hidden in both the near mesh and its skyline tile. Regenerate with `tools/world/prepare-lod.py` and refresh the downloadable geography with `tools/world/pack-geography.py`. Near tiles replace their distant silhouettes after loading. The regional skyline reads the same baked building heights as the near façades. Its roof ornaments and shop bays appear as the player approaches. The additional mountain backdrop samples the same elevation source outside the playable boundary at 155 m spacing. The game serves every region file locally and includes the complete static output in its offline install.

OSM way 154966398 and its 82 structural members belong to the independently authored Arcos da Lapa arcade. Way 59994150 supplies the tram alignment. `arcos.json` keeps the measured piers, upper supports, lintels, deck height and three public squares. The city compiler excludes those IDs and tagged aqueducts from generic buildings. Surface streets and public-square paving remain traversable through the arch openings.

The regional OSM source is the November 8, 2026 Geofabrik Sudeste PBF snapshot. Both the PBF source and the 48 Tilezen terrain URLs/checksums are recorded in [regional-sources.json](regional-sources.json). Local elevations use the zoom-12 Terrarium tiles. The derived map, outlines and OSM-derived skyline are available under ODbL 1.0. See the source provider attribution above.

### Rebuilding regional data

Install `numpy`, `osmium`, `pillow` and `shapely>=2.1,<3` in a build-time Python environment. Download the PBF and elevation tiles to a working cache outside the build; retain their original file names. The following commands assume the six local OSM XML responses are already present in that cache.

```sh
python3 - <<'PYTHON'
import hashlib,json,pathlib,shutil,urllib.request
dest=pathlib.Path("/tmp/degencity-world-inputs")
terrain=dest/"regional-dem"
terrain.mkdir(parents=True,exist_ok=True)
sources=json.loads(pathlib.Path("tools/world/regional-sources.json").read_text())
for entry in [sources["pbf"],*sources["dem"]]:
    file=(dest if entry is sources["pbf"] else terrain)/entry["file"]
    if not file.exists():
        with urllib.request.urlopen(entry["url"]) as src,file.open("wb") as out:
            shutil.copyfileobj(src,out)
    with file.open("rb") as inp:
        if hashlib.file_digest(inp,"sha256").hexdigest()!=entry["sha256"]:
            raise ValueError("Source checksum mismatch for "+str(file))
PYTHON
python3 tools/world/compile-arcos.py /tmp/degencity-world-inputs/rio-lapa-osm-20261118.xml
python3 tools/world/compile.py /tmp/degencity-world-inputs
python3 tools/world/compile-region.py /tmp/degencity-world-inputs/sudeste-261108.osm.pbf /tmp/degencity-world-inputs/regional-dem
python3 tools/world/prepare-ground.py
python3 tools/world/fetch-rio-buildings.py /tmp/degencity-world-inputs/municipal-buildings
python3 tools/world/prepare-frontages.py /tmp/degencity-world-inputs/municipal-buildings
node tools/world/drop-street-buildings.mjs
python3 tools/world/prepare-lod.py /tmp/degencity-world-inputs/regional-dem
python3 tools/world/compile-marina.py
python3 tools/world/compile-streets.py
node tools/world/bake-road-grade.mjs
node tools/world/prepare-power-lines.mjs
node tools/world/prepare-city-walks.mjs
python3 tools/world/prepare-boulevard.py
npm run check:worldgen
npm run audit:roads
python3 tools/world/pack-geography.py
```

`compile-region.py` rewrites every block tile and `regional.json`. That drops the negative-id survey rows that the Babilônia and Tabajaras fills add, and it drops `groundMesh`, so it is not a standalone rebake. After it, rerun `prepare-ground.py` and the survey fills (`make prepare-tabajaras TAB_ARGS=--write`; the Babilônia rows cannot be regenerated here). Then run `drop-street-buildings.mjs`, which removes buildings that stand across a street. `check:worldgen` fails while any remain.

An existing libosmium sparse node-location index built for the same PBF may be supplied using `--node-index /path/to/index` to accelerate the regional compiler. The index is optional; without it the compiler obtains the same node coordinates directly from the PBF.

The street compiler also writes `district-clearance.json`. To update the outlines alone, use `python3 tools/world/compile-streets.py --clearance-only`. The bake preserves the main shell where a district footprint cuts into the driving corridor. Unchanged edges retain their frontage spans. The runtime uses the corrected rings for walls, roof queries and collision. Check the output with `node scripts/check-frontages.mjs` and `npm run audit:roads`. Rebuild the road grade, power lines and pedestrian routes after grade changes, then refresh the geography archive.

The route regression checks all 30 directed trips among the six parked-car locations at two-metre intervals, including the three chassis contact positions and the actual arcade pier collision. It also checks all generic building records for accidental inclusion of the aqueduct or its members. Source road connectivity does not model all real-world traffic restrictions, and the public graph is suitable for game navigation only.
