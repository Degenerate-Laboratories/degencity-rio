"""Clip the CC BY 4.0 Prefeitura administrative neighborhood limits to the Rio game footprint."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import urlencode

from shapely.geometry import Polygon,shape
from shapely.ops import transform
from rio_frame import ROOT,project,ORIGIN,EAST,NORTH

SOURCE="https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Cartografia/Limites_administrativos/MapServer/4/query"
def run(cache):
    dest=ROOT/"src/world/data"
    boundary=Polygon(json.loads((dest/"regional.json").read_text())["boundary"])
    if not cache.is_file():
        x,z,r,b=boundary.bounds
        args={"f":"geojson","geometryType":"esriGeometryEnvelope","geometry":",".join(str(a) for a in (ORIGIN[0]+x/EAST,ORIGIN[1]-b/NORTH,ORIGIN[0]+r/EAST,ORIGIN[1]-z/NORTH)),
              "inSR":4326,"outSR":4326,"spatialRel":"esriSpatialRelIntersects","where":"1=1","outFields":"nome,codbairro","returnGeometry":"true","geometryPrecision":7}
        cache.write_bytes(urlopen(Request(SOURCE+"?"+urlencode(args),headers={"User-Agent":"DegenCityRio world authoring"}),timeout=75).read())
    payload=cache.read_bytes();rows=[]
    for f in json.loads(payload)["features"]:
        geom=transform(project,shape(f["geometry"])).buffer(0).intersection(boundary)
        if geom.area<2500:continue
        pp=geom.geoms if geom.geom_type=="MultiPolygon" else [geom]
        rings=[]
        for p in pp:
            if p.area<300:continue
            p=p.simplify(3.5,preserve_topology=True)
            rings.append([[[round(x,1),round(z,1)] for x,z in ring.coords[:-1]] for ring in [p.exterior,*p.interiors]])
        point=geom.representative_point()
        rows.append({"name":f["properties"]["nome"],"code":f["properties"]["codbairro"],"label":[round(point.x),round(point.y)],"polygons":rings})
    (dest/"bairros.json").write_text(json.dumps(rows,ensure_ascii=False,separators=(",",":"))+"\n")
    print(len(rows),[r["name"] for r in rows],hashlib.sha256(payload).hexdigest())
if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("cache",type=Path);run(parser.parse_args().cache)
