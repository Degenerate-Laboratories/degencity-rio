"""Fetch the municipal photogrammetric building survey within the actual game boundary (CC BY 4.0)."""
import argparse
import concurrent.futures
import hashlib
import json
import math
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request,urlopen

ROOT=Path(__file__).resolve().parents[2]
SOURCE="https://services5.arcgis.com/mgrvZxGU0bSJbVld/arcgis/rest/services/Quadras_Lotes_Edificacoes/FeatureServer/0"
ITEM="https://www.arcgis.com/sharing/rest/content/items/124f1607b57d4292af5c0dfc2ff8572c"
ATTRIBUTION="Instituto Pereira Passos, PCRJ — Edificações (2013), CC BY 4.0"
def read(endpoint, params):
    encoded=urlencode(params)
    url=endpoint if "objectIds" in params else endpoint+"?"+encoded
    for attempt in range(5):
        try:
            with urlopen(Request(url,data=encoded.encode() if "objectIds" in params else None,headers={"User-Agent":"DegenCity Rio public urban geography research"}),timeout=70) as reply:
                value=reply.read()
            obj=json.loads(value)
            if "error" in obj: raise ValueError(obj["error"])
            return obj
        except (OSError,ValueError) as exc:
            if attempt==4:raise
            time.sleep(2**attempt)

def run(cache):
    cache.mkdir(parents=True,exist_ok=True)
    district=json.loads((ROOT/"src/world/data/districts.json").read_text())
    lon,lat=district["lapa"]["origin"];east=111320*math.cos(math.radians(lat))
    boundary=json.loads((ROOT/"src/world/data/regional.json").read_text())["boundary"]
    ring=[[round(lon+x/east,7),round(lat-z/110760,7)] for x,z in boundary]
    if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(ring,ring[1:]+ring[:1]))>0:ring.reverse()
    item=read(ITEM,{"f":"json"})
    if "creativecommons.org/licenses/by/4.0" not in item["licenseInfo"]:
        raise ValueError("Review updated municipal attribution terms before refreshing the survey.")
    query={"f":"json","where":"1=1","geometryType":"esriGeometryPolygon","inSR":4326,"spatialRel":"esriSpatialRelIntersects",
        "geometry":json.dumps({"rings":[ring+[ring[0]]],"spatialReference":{"wkid":4326}},separators=(",",":"))}
    ids=sorted(read(SOURCE+"/query",{**query,"returnIdsOnly":"true"})["objectIds"])
    print("Municipal survey records within the selected world:",len(ids),flush=True)
    def page(offset):
        group=ids[offset:offset+220]
        out=cache/f"{offset:06d}.geojson"
        if out.exists():
            found=json.loads(out.read_bytes())
            if sorted(int(f["properties"]["FID"]) for f in found["features"])==group:
                return {"file":out.name,"sha256":hashlib.sha256(out.read_bytes()).hexdigest(),"count":len(group)}
        features=read(SOURCE+"/query",{"f":"geojson","objectIds":",".join(map(str,group)),"outFields":"FID,Tipo,TOPO,BASE,ALTURA",
            "geometryPrecision":7,"outSR":4326,"returnGeometry":"true"})
        if sorted(int(f["properties"]["FID"]) for f in features["features"])!=group:
            raise ValueError(f"Incomplete survey page at {offset}")
        payload=(json.dumps(features,separators=(",",":"),ensure_ascii=False)+"\n").encode()
        out.write_bytes(payload)
        return {"file":out.name,"sha256":hashlib.sha256(payload).hexdigest(),"count":len(group)}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        manifest=list(pool.map(page,range(0,len(ids),220)))
    (cache/"manifest.json").write_text(json.dumps({"service":SOURCE,"item":ITEM,"attribution":ATTRIBUTION,"count":len(ids),"pages":manifest},indent=2)+"\n")
    print("Complete",len(manifest),"pages",flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("cache",type=Path);run(p.parse_args().cache)
