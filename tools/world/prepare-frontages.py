"""Bake buildable street frontages and heights for the offline city.

Inputs are the game's metre-frame OSM roads and footprints, plus the CC BY 4.0
Edificações (2013) cache produced by fetch-rio-buildings.py (IPP, PCRJ).
Run after compile.py and compile-region.py, then rebuild the distant skyline.
Heights are decimetres. Positive source heights win; otherwise prefer surveyed
buildings whose overlapping roof covers most of the footprint.
"""
import argparse
import hashlib
import json
import math
from collections import Counter
from pathlib import Path

from shapely import LineString, Point, Polygon, STRtree
from shapely.affinity import affine_transform
from shapely.geometry import shape

DATA = Path(__file__).resolve().parents[2] / "src/world/data"
EPS = .06


def read(file):
    return json.loads(file.read_bytes())


def valid_polygon(rings):
    poly = Polygon(rings[0], rings[1:])
    return poly if poly.is_valid else poly.buffer(0)


def weighted_quantile(pairs, quantile):
    threshold = sum(weight for _, weight in pairs) * quantile
    acc = 0
    for value, weight in sorted(pairs):
        acc += weight
        if acc >= threshold:
            return value


def street_runs(ring, polygon, buildings, building_index, roads, road_index):
    """A selected wall faces a public way with free sight and physical clearance.

    Test each bay before merging adjacent eligible bays into a single span.
    Half-metre returns are cut into the lot; shade projections have an explicit
    free strip in front. Courtyards and cut edges shared with the next lot stay bare.
    """
    runs = []
    ccw = Polygon(ring).exterior.is_ccw
    for edge, (a,b) in enumerate(zip(ring, ring[1:]+ring[:1])):
        dx, dz = b[0]-a[0], b[1]-a[1]
        length = math.hypot(dx,dz)
        if length < 4.6:
            continue
        ux, uz = dx/length, dz/length
        nx, nz = (uz,-ux) if ccw else (-uz,ux)

        def at(t, offset):
            return (a[0]+ux*t+nx*offset, a[1]+uz*t+nz*offset)

        # A party wall often rises above its neighbor. Mark the solid fire wall
        # explicitly so the renderer does not paint rows of windows on it.
        projection = LineString([at(.14,.18),at(length-.14,.18)])
        adjacent = building_index.query(projection,predicate="intersects")
        if len(adjacent):
            shared = sum(buildings[j].intersection(projection).length for j in adjacent)
            if shared>projection.length*.78:
                runs.extend([edge,0,0])
                continue

        count = min(18, max(1, round(length/6.3)))
        mask = 0
        for i in range(count):
            lo, hi = length*i/count+.24, length*(i+1)/count-.24
            mid=(lo+hi)/2
            sight = LineString([at(mid,.12), at(mid,35)])
            sight_hits = road_index.query(sight, predicate="intersects")
            if not len(sight_hits):
                continue
            target = min(roads[j].distance(Point(at(mid,.12))) for j in sight_hits)
            if target < 1.1:
                continue
            # Inset and projected faces must both fit the full planned bay.
            inside = Polygon([at(lo,-.04),at(hi,-.04),at(hi,-.68),at(lo,-.68)])
            if not polygon.covers(inside):
                continue
            outside = Polygon([at(lo,EPS),at(hi,EPS),at(hi,1.02),at(lo,1.02)])
            if len(road_index.query(outside,predicate="intersects")):
                continue
            if len(building_index.query(outside,predicate="intersects")):
                continue
            sight = LineString([at(mid,.12),at(mid,target+.10)])
            if len(building_index.query(sight,predicate="intersects")):
                continue
            mask |= 1<<i
        if mask:
            runs.extend([edge,count,mask])
    return runs


def compile_plans(cache):
    districts, regional = read(DATA/"districts.json"), read(DATA/"regional.json")
    lon,lat = districts["lapa"]["origin"]
    east,north = 111320*math.cos(math.radians(lat)),110760
    matrix = [east,0,0,-north,-lon*east,lat*north]
    survey, heights = [], []
    manifest = read(cache/"manifest.json")
    for part in manifest["pages"]:
        raw = (cache/part["file"]).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=part["sha256"]:
            raise ValueError("Survey checksum mismatch: "+part["file"])
        for f in json.loads(raw)["features"]:
            p=f["properties"]
            h=p.get("ALTURA") or 0
            if p["Tipo"]!="A101 - EDIFICACAO" or not 1.8 <= h <= 250:
                continue
            geom=affine_transform(shape(f["geometry"]), matrix)
            survey.append(geom if geom.is_valid else geom.buffer(0))
            heights.append(h)
    survey_index = STRtree(survey)
    lots, ring_rows, records = [], [], []
    def add(key, ident, rings, tagged, zone):
        if not rings or len(rings[0])<3:
            raise ValueError(f"Invalid footprint in {key} {ident}")
        lots.append(valid_polygon(rings))
        ring_rows.append(rings[0])
        records.append((key,ident,tagged,zone))
    for key,d in districts.items():
        ox,oz=(d["origin"][0]-lon)*east,(lat-d["origin"][1])*north
        for b in d["buildings"]:
            add("@"+key,int(b["id"].split("/")[1]),[[(x+ox,z+oz) for x,z in r] for r in b["rings"]],b["height"],key)
    origins = [(v["origin"][0]*east-lon*east,(lat-v["origin"][1])*north,k) for k,v in districts.items()]
    for key in regional["buildingCells"]:
        i,j=map(int,key.split("_"))
        for ident,tag,*rings in read(DATA/"blocks"/(key+".json")):
            polys=[[(i*regional["cellSize"]+r[k]/2,j*regional["cellSize"]+r[k+1]/2) for k in range(0,len(r),2)] for r in rings]
            x,z=polys[0][0];zone=min(origins,key=lambda v:(v[0]-x)**2+(v[1]-z)**2)[2]
            add(key,ident,polys,tag,zone)
    print(f"{len(lots)} lots, {len(survey)} municipal building records",flush=True)
    # Compile all districts together so a frontage can't cross a cell boundary onto another lot.
    building_index=STRtree(lots)
    roads=[]
    for r in regional["roads"]:
        if r.get("tunnel") or r.get("bridge") or r.get("layer",0)!=0:
            continue
        if len(r["points"])>=2:
            roads.append(LineString(r["points"]).buffer(r["width"]*.5,cap_style="flat",quad_segs=2))
    road_index=STRtree(roads)
    result={};tally=Counter();copacount=Counter()
    for idx,(key,ident,tag,zone) in enumerate(records):
        poly=lots[idx];height=tag;source="tagged"
        if height<=0:
            hits=survey_index.query(poly,predicate="intersects")
            overlap=[(heights[h],poly.intersection(survey[h]).area) for h in hits]
            usable=[(h,a) for h,a in overlap if a>=max(4,poly.area*.07)]
            if usable and sum(a for _,a in usable)>=poly.area*.56:
                height=weighted_quantile(usable,.65);source="survey"
            else:
                anchor=poly.representative_point()
                nearby=survey_index.query(anchor,predicate="dwithin",distance=85)
                local=[]
                for h in nearby:
                    distance=survey[h].centroid.distance(anchor)
                    size_ratio=max(survey[h].area,1)/max(poly.area,1)
                    if .3 <=size_ratio<=3 and distance<85:
                        local.append((heights[h],(1-distance/90)**2/(1+abs(math.log(size_ratio)))))
                if local:
                    height=weighted_quantile(local,.5);source="neighbors"
                else:
                    scale=1.45 if zone=="copa" else .69
                    height=3.15*max(1,min(12,round(math.sqrt(poly.area)*scale/3.15)));source="area"
        frontage=[] if key=="@hillside" else street_runs(ring_rows[idx],poly,lots,building_index,roads,road_index)
        if any(frontage[2::3]): tally["fronted"]+=1
        tally["party_walls"]+=sum(mask==0 for mask in frontage[2::3])
        tally[source]+=1
        if key=="@copa":copacount[source]+=1
        result.setdefault(key,[]).append([ident,round(10*height),*frontage])
    return result,tally,copacount

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("municipal_cache",type=Path)
    args=parser.parse_args()
    data,tally,copa=compile_plans(args.municipal_cache)
    dest=DATA/"frontage-plans.json"
    dest.write_text(json.dumps(data,separators=(",",":"))+"\n")
    print(dict(tally),"Copacabana",dict(copa),dest.stat().st_size,"bytes")
