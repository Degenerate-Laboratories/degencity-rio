"""Package the redistributable ODbL map derivatives after regenerating world data."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root=Path(__file__).resolve().parents[2]
data=root/'src/world/data'
out=root/'public/geography/rio-map.zip'
out.parent.mkdir(parents=True,exist_ok=True)
with ZipFile(out,'w') as z:
    def entry(name,payload):
        item=ZipInfo(name,date_time=(2026,11,18,0,0,0))
        item.compress_type=ZIP_DEFLATED
        z.writestr(item,payload)
    for p in sorted(data.rglob('*.json')):
        entry(str(p.relative_to(data)),p.read_bytes())
    for p in sorted(data.glob('*.bin')):
        entry(p.name,p.read_bytes())
    entry('road-grade.b64', (data/'road-grade.b64').read_bytes())
    for p in sorted(data.glob('*.png')):
        entry(p.name,p.read_bytes())
    weather=data/'babilonia-rock-weather.webp'
    entry(weather.name,weather.read_bytes())
    entry('README.txt',"""Rio game geography. © OpenStreetMap contributors, ODbL 1.0.
https://www.openstreetmap.org/copyright
https://opendatacommons.org/licenses/odbl/1-0/
Positive X points east. Positive Z points south. The regional origin is the Lapa origin in districts.json.
District footprints use local metres. Regional roads, terrain and shorelines use global metres.
district-clearance.json replaces the listed building rings in local metres. Each edges entry identifies the matching original edge or -1 for a trimmed edge.
road-grade.b64 contains the road elevation solution as base64. It starts with three little-endian u32 values (input fingerprint, node count, edge count), then a float32 per node in metres and a byte per edge for crossings.
blocks/X_Z.json stores building id, known height in metres and outline rings. Ring coordinates are pairs of half metres relative to (X,Z) times regional.cellSize.
Bare-earth terrain on Morro da Babilônia and around the two mountain cableway stations is adapted from Instituto Pereira Passos / Prefeitura da Cidade do Rio de Janeiro, Modelo Digital de Terreno (2019 LiDAR, 5 m), CC BY 4.0. The game resamples the elevations to 8 m and blends the survey edge with the regional terrain.
https://www.arcgis.com/home/item.html?id=4dd8af31ff8f4486802613a8d1a22f33
https://creativecommons.org/licenses/by/4.0/
Leme hillside building outlines and additional building heights in frontage-plans.json and the regional skyline are adapted from Edificações (2013), Instituto Municipal de Urbanismo Pereira Passos, Prefeitura da Cidade do Rio de Janeiro, CC BY 4.0.
https://www.arcgis.com/home/item.html?id=124f1607b57d4292af5c0dfc2ff8572c
https://creativecommons.org/licenses/by/4.0/
The game matches roof outlines to footprints and infers remaining heights from the neighborhood.
Roof colours, exposed-rock coverage and rock brightness on Morro da Babilônia are derived from Mosaico 2024, Instituto Pereira Passos / Prefeitura da Cidade do Rio de Janeiro, CC BY 4.0.
https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer
https://creativecommons.org/licenses/by/4.0/
street-deck.bin stores quantized vertices and triangle indices for pavement, sidewalks and markings. marina-ground.json and marina-distance.png share the marina bank geometry.
street-walks.json holds pedestrian polylines as X/Z pairs in decimetres. street-lights.json stores post locations in decimetres and yaw in milliradians.
Terrain derives from Mapzen / AWS terrain tiles including SRTM, USGS, NASA and NGA.
""")
print(out,out.stat().st_size)
