"""Fill missing Leme hillside lots with the IPP 2013 survey. Input is the
GeoJSON export of the A101 building layer in fetch-rio-buildings.py.
Negative IDs reserve a namespace for municipal FIDs. OSM geometry wins.
"""
import json
import math
import runpy
import sys
from collections import defaultdict
from pathlib import Path
from shapely import LineString, Point, Polygon, STRtree, union_all, set_precision
from shapely.affinity import affine_transform
from shapely.geometry import shape

front = runpy.run_path(str(Path(__file__).with_name("prepare-frontages.py")))
data = front["DATA"]
read = front["read"]
region = read(data/"regional.json")
districts = read(data/"districts.json")
lon, lat = districts["lapa"]["origin"]
east = 111320 * math.cos(math.radians(lat))
project = [east, 0, 0, -110760, -lon*east, lat*110760]
size = region["cellSize"]
plans = read(data/"frontage-plans.json")
existing, records, previous = [], [], []
additions = defaultdict(list)
for key,district in districts.items():
    x = (district["origin"][0]-lon)*east
    z = (lat-district["origin"][1])*110760
    for idx,lot in enumerate(district["buildings"]):
        rings=[[(x+a,z+b) for a,b in r] for r in lot["rings"]]
        existing.append(front["valid_polygon"](rings))
        records.append(("@"+key,idx,rings[0]))
for key in region["buildingCells"]:
    i,j = map(int,key.split("_"))
    for idx,(ident,_,*packed) in enumerate(read(data/"blocks"/(key+".json"))):
        rings=[[(i*size+a/2,j*size+b/2) for a,b in zip(r[::2],r[1::2])] for r in packed]
        polygon=front["valid_polygon"](rings)
        if ident>0:
            existing.append(polygon)
            records.append((key,idx,rings[0]))
        else:
            previous.append(polygon)
lots = STRtree(existing)
access = read(data/"babilonia-access-roads.json")
streets = [LineString(r["points"]).buffer(access.get(r["id"],r["width"])*.5) for r in region["roads"]
           if not r.get("tunnel") and not r.get("bridge") and any(380<x<1640 and 4530<z<5270 for x,z in r["points"])]
street_index = STRtree(streets)
features = read(Path(sys.argv[1]))
if features.get("exceededTransferLimit") or not features.get("features"):
    raise ValueError("Incomplete survey export")
for f in features["features"]:
    poly = affine_transform(shape(f["geometry"]),project)
    if poly.geom_type!="Polygon" or not poly.is_valid or poly.area<8:
        continue
    x,z = poly.centroid.coords[0]
    if not (450<x<1570 and 4600<z<5200):
        continue
    conflicting = [existing[i] for i in lots.query(poly) if poly.intersection(existing[i]).area>1]
    conflicting += [streets[i] for i in street_index.query(poly) if poly.intersection(streets[i]).area>.6]
    if conflicting:
        if not (1000<x<1440 and 4860<z<5145):
            continue
        # The surveys disagree at lane edges. Keep the inhabited part of a lot
        # instead of dropping the whole house when an eave crosses a public way.
        available = set_precision(poly.difference(union_all(conflicting).buffer(.65)), .5)
        pieces = [g for g in getattr(available, "geoms", [available]) if g.geom_type=="Polygon"]
        largest = max(pieces, key=lambda g:g.area, default=None)
        if largest is None or largest.area<max(14,poly.area*.35) or largest.buffer(-1.15).is_empty:
            continue
        poly = largest
    
    i,j = math.floor(x/size),math.floor(z/size)
    rings = [[v for a,b in list(r.coords)[:-1] for v in (round((a-i*size)*2),round((b-j*size)*2))] for r in [poly.exterior,*poly.interiors]]
    ring = [(a/2+i*size,b/2+j*size) for a,b in zip(rings[0][::2],rings[0][1::2])]
    quantized=Polygon(ring)
    if not quantized.is_valid or len(set(ring))<3:
        continue
    height=f["properties"]["ALTURA"] or 0
    additions[f"{i}_{j}"].append(([-int(f["properties"]["FID"]),round(height,2) if 1.8<=height<=80 else 0,*rings],ring,quantized))
all_polys=existing+[p for rows in additions.values() for _,_,p in rows]
all_index=STRtree(all_polys)
# The extra homes can close off previously exposed bays on existing OSM buildings.
# The frontage compiler considers sight rays up to 35 m from each outside wall.
changed=previous+[p for rows in additions.values() for _,_,p in rows]
near_lots=set()
for poly in changed:
    near_lots.update(lots.query(poly,predicate="dwithin",distance=35.1))
# Use the same street width and level rules as the city-wide frontage bake.
front_roads=[LineString(r["points"]).buffer(access.get(r["id"],r["width"])*.5,cap_style="flat",quad_segs=2)
             for r in region["roads"] if not r.get("tunnel") and not r.get("bridge") and
             not r.get("layer",0) and len(r["points"])>=2]
front_streets=STRtree(front_roads)
def frontage(ring,poly):
    return front["street_runs"](ring,poly,all_polys,all_index,front_roads,front_streets)
for idx in near_lots:
    key,row,ring=records[idx]
    if key!="@hillside":
        plans[key][row][2:]=frontage(ring,existing[idx])
def dump(path,value):
    path.write_text(json.dumps(value,separators=(",",":"),ensure_ascii=False)+"\n")
delta=0
for key in set(additions)|{k for k,rows in plans.items() if any(r[0]<0 for r in rows)}:
    rows=additions[key]
    path=data/"blocks"/(key+".json")
    old=read(path) if path.exists() else []
    out=[row for row in old if row[0]>0]
    plan=[row for row in plans.get(key,[]) if row[0]>0]
    for row,ring,poly in sorted(rows,key=lambda r:r[0][0]):
        out.append(row)
        plan.append([row[0],round((row[1] or 5.8)*10),*frontage(ring,poly)])
    plans[key]=plan
    dump(path,out)
    delta+=len(out)-len(old)
    if key not in region["buildingCells"]:region["buildingCells"].append(key)
region["buildingCount"]+=delta
dump(data/"regional.json",region)
dump(data/"frontage-plans.json",plans)
print("Survey footprints accepted:",sum(map(len,additions.values())),"in",len(additions),"tiles")
# Four-metre occupancy rows keep tree trunks out of surveyed homes at both LODs.
occupied=defaultdict(set)
for rows in additions.values():
    for _,_,poly in rows:
        area=poly.buffer(1.6)
        x0,z0,x1,z1=area.bounds
        for j in range(math.floor(z0/4),math.floor(z1/4)+1):
            for i in range(math.floor(x0/4),math.floor(x1/4)+1):
                if area.covers(Point(i*4+2,j*4+2)):occupied[j].add(i)
spans={}
for j,cells in occupied.items():
    row=[]
    for i in sorted(cells):
        if row and row[-1]==i-1:row[-1]=i
        else:row.extend([i,i])
    spans[j]=row
dump(data/"babilonia-roof-mask.json",spans)

# Pave the connected housing fabric and the named streets. Unbuilt hillside stays forest.
from shapely import box, contains_xy
core = box(1002,4855,1422,5145)
fabric = [p for p in all_polys if core.intersects(p)]
fabric += [LineString(r["points"]).buffer(access[r["id"]]/2+3) for r in region["roads"] if r["id"] in access]
settled = union_all(fabric).buffer(10).buffer(-4).intersection(core)
paving = {}
for j in range(1213,1287):
    row=[]
    for i in range(250,357):
        if contains_xy(settled,i*4+2,j*4+2):
            if row and row[-1]==i-1:row[-1]=i
            else:row.extend([i,i])
    if row:paving[j]=row
dump(data/"babilonia-paving.json",paving)
