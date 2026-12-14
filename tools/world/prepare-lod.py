"""Bake low-detail measured urban silhouettes and a distant relief skirt for continuous play."""
from pathlib import Path
from collections import defaultdict
from shapely.geometry import Polygon, Point
import struct, math, json

root=Path(__file__).resolve().parents[2];out=root/"src/world/data"
d=json.loads((out/"districts.json").read_text());region=json.loads((out/"regional.json").read_text());size=region["cellSize"]
origin=d["lapa"]["origin"];east=111320*math.cos(math.radians(origin[1]));north=110760
def sample(grid,x,z):
    u=max(0,min(grid["width"]-1.001,(x-grid["x"])/grid["stride"]));v=max(0,min(grid["height"]-1.001,(z-grid["z"])/grid["stride"]))
    i,j=int(u),int(v); fu,fv=u-i,v-j; w=grid["width"];h=grid["values"]
    return (h[j*w+i]*(1-fu)+h[j*w+i+1]*fu)*(1-fv)+(h[(j+1)*w+i]*(1-fu)+h[(j+1)*w+i+1]*fu)*fv
plans=json.loads((out/"frontage-plans.json").read_text())
groups=defaultdict(list)
def add(key,index,ident,height,ring):
    poly=Polygon(ring)
    if not poly.is_valid:poly=poly.buffer(0)
    if poly.is_empty or poly.geom_type!="Polygon":return
    x,z=poly.centroid.coords[0];y=sample(region["terrain"],x,z)
    row=plans[key][index]
    if row[0]!=ident:raise ValueError("Recompile frontage plans for "+key)
    dim=max(2.4,height or row[1]/10)
    if poly.area<20 and dim<15:return
    simple=poly.simplify(1.6 if poly.area>200 else .9,preserve_topology=True)
    points=[(round(a),round(b)) for a,b in list(simple.exterior.coords)[:-1]]
    if len(set(points))<3:return
    groups[key].append((x,z,round(y+dim),dim,poly.area,points,ident,index))
for full in sorted((out/"blocks").glob("*.json")):
    if full.stem not in region["buildingCells"]:continue
    a,b=map(int,full.stem.split("_"));ox,oz=a*size,b*size
    for index,(ident,height,ring,*holes) in enumerate(json.loads(full.read_text())):
        add(full.stem,index,ident,height,[(ox+ring[i]/2,oz+ring[i+1]/2) for i in range(0,len(ring),2)])
for ident,zone in d.items():
    ox=(zone["origin"][0]-origin[0])*east;oz=(origin[1]-zone["origin"][1])*north
    for index,b in enumerate(zone["buildings"]):
        way=int(b["id"].split("/")[1]);add("@"+ident,index,way,b["height"],[(ox+x,oz+z) for x,z in b["rings"][0]])
encoded=[];count=0
for key,items in groups.items():
    # Distinct tall landmarks all survive. In tightly subdivided blocks retain the
    # dominant volumes in each 20m cell to bound distant-batch vertex counts.
    retained=[];small=defaultdict(list)
    for row in items:
        x,z,top,dim,area,*_=row
        if dim>17 or area>180:retained.append(row)
        else:small[(int(x//20),int(z//20))].append(row)
    for rows in small.values():retained.extend(sorted(rows,key=lambda r:r[3]*r[4],reverse=True)[:2])
    payload=bytearray()
    for x,z,top,dim,area,points,fid,index in retained:
        if len(points)>255:continue
        payload.extend(struct.pack("<hhBBH",round(top-dim-2),round(top),fid%7,len(points),index))
        for a,b in points:payload.extend(struct.pack("<hh",a,b))
        count+=1
    key=key.encode("ascii");encoded.append(struct.pack("<BI",len(key),len(payload))+key+payload)
(out/"regional-skyline.bin").write_bytes(b"RIO2"+struct.pack("<H",len(encoded))+b"".join(encoded))
print(f"{count:,} skyline volumes in {len(encoded)} separately culled batches")
