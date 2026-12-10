"""Fill the Tabajaras / Cabritos hillside with the IPP 2013 building survey (CC BY 4.0).
Adds only: never removes a row it did not add. Dry run unless --write.
  python prepare-tabajaras.py survey.geojson [--write]
Negative ids are municipal FIDs, which the city draws as hillside houses. See docs/HANDOFF-TABAJARAS.md.
"""
import json,math,runpy,sys
from collections import defaultdict
from pathlib import Path
from shapely import LineString,Point,STRtree,union_all,set_precision,box,contains_xy
from shapely.affinity import affine_transform
from shapely.geometry import shape

# The hillside housing, in world metres: (x0, z0, x1, z1). The Peixoto street grid below stays as mapped.
BOXES=[box(-1600,5180,-1420,5780),  # Rua Euclides da Rocha, Morro dos Cabritos side
       box(-1420,5100,-860,5360),   # upper Ladeira dos Tabajaras
       box(-1180,5360,-880,5580)]   # lower Ladeira dos Tabajaras
area=union_all(BOXES)

front=runpy.run_path(str(Path(__file__).with_name("prepare-frontages.py")))
data,read=front["DATA"],front["read"]
region,districts,plans=read(data/"regional.json"),read(data/"districts.json"),read(data/"frontage-plans.json")
lon,lat=districts["lapa"]["origin"];east=111320*math.cos(math.radians(lat));size=region["cellSize"]
features=read(Path(sys.argv[1]))["features"]
mine={-int(f["properties"]["FID"]) for f in features}

existing=[]
for d in districts.values():
    x,z=(d["origin"][0]-lon)*east,(lat-d["origin"][1])*110760
    existing+=[front["valid_polygon"]([[(x+a,z+b) for a,b in r] for r in lot["rings"]]) for lot in d["buildings"]]
for key in region["buildingCells"]:
    i,j=map(int,key.split("_"))
    for ident,_,*packed in read(data/"blocks"/(key+".json")):
        if ident not in mine:
            existing.append(front["valid_polygon"]([[(i*size+a/2,j*size+b/2) for a,b in zip(r[::2],r[1::2])] for r in packed]))
roads=[LineString(r["points"]).buffer(r["width"]*.5) for r in region["roads"] if not r.get("tunnel") and not r.get("bridge")]
lots,streets=STRtree(existing),STRtree(roads)

added=defaultdict(list)
for f in features:
    poly=affine_transform(shape(f["geometry"]),[east,0,0,-110760,-lon*east,lat*110760])
    if poly.geom_type!="Polygon" or not poly.is_valid or poly.area<8 or not area.contains(poly.centroid):continue
    hit=[existing[i] for i in lots.query(poly) if poly.intersection(existing[i]).area>1]
    hit+=[roads[i] for i in streets.query(poly) if poly.intersection(roads[i]).area>.6]
    if hit:  # keep the inhabited part when the surveys disagree at an edge
        left=set_precision(poly.difference(union_all(hit).buffer(.65)),.5)
        best=max((g for g in getattr(left,"geoms",[left]) if g.geom_type=="Polygon"),key=lambda g:g.area,default=None)
        if best is None or best.area<max(14,poly.area*.35) or best.buffer(-1.15).is_empty:continue
        poly=best
    i,j=(math.floor(v/size) for v in poly.centroid.coords[0])
    rings=[[v for a,b in list(r.coords)[:-1] for v in (round((a-i*size)*2),round((b-j*size)*2))] for r in [poly.exterior,*poly.interiors]]
    ring=[(a/2+i*size,b/2+j*size) for a,b in zip(rings[0][::2],rings[0][1::2])]
    quantized=front["valid_polygon"]([ring])
    if len(set(ring))<3 or quantized is None or not quantized.is_valid:continue
    h=f["properties"]["ALTURA"] or 0
    added[f"{i}_{j}"].append(([-int(f["properties"]["FID"]),round(h,2) if 1.8<=h<=80 else 0,*rings],ring,quantized))

new=[p for rows in added.values() for _,_,p in rows]
print("houses to add:",len(new),"in tiles",sorted(added))
if "--write" not in sys.argv:print("dry run: nothing written");sys.exit(0)

everything=existing+new;index=STRtree(everything)
flat=[LineString(r["points"]).buffer(r["width"]*.5,cap_style="flat",quad_segs=2) for r in region["roads"]
      if not r.get("tunnel") and not r.get("bridge") and not r.get("layer",0) and len(r["points"])>=2]
flat_index=STRtree(flat)
def inside(x,z,rings):  # even-odd over every ring, as insideShape in geography.ts
    hit=False
    for r in rings:
        for k in range(len(r)):
            (ax,az),(bx,bz)=r[k],r[k-1]
            if (az>z)!=(bz>z) and x<(bx-ax)*(z-az)/(bz-az)+ax:hit=not hit
    return hit
def recessed(rings,runs):
    """Every bay's window recess (0.5 m in, as check-frontages.mjs tests) stays inside the lot; a bay that would leave
    it (a courtyard just behind the wall) becomes blank wall."""
    ring=rings[0];sign=1 if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(ring,ring[1:]+ring[:1]))>=0 else -1;out=[]
    for e,count,mask in zip(runs[::3],runs[1::3],runs[2::3]):
        (ax,az),(bx,bz)=ring[e],ring[(e+1)%len(ring)];L=math.hypot(bx-ax,bz-az);ux,uz=(bx-ax)/L,(bz-az)/L;nx,nz=uz*sign,-ux*sign
        for side in range(count):
            lo,hi=L*side/count+.26,L*(side+1)/count-.26
            if mask>>side&1 and not all(inside(ax+ux*t-nx*.5,az+uz*t-nz*.5,rings) for t in (lo,(lo+hi)/2,hi)):mask&=~(1<<side)
        out+=[e,count,mask] if mask else [e,0,0]
    return out
def dump(path,value):path.write_text(json.dumps(value,separators=(",",":"),ensure_ascii=False)+"\n")
for key,rows in added.items():
    path=data/"blocks"/(key+".json")
    old=read(path) if path.exists() else []
    out=[r for r in old if r[0] not in mine];plan=[r for r in plans.get(key,[]) if r[0] not in mine];i,j=map(int,key.split("_"))
    region["buildingCount"]-=len(old)-len(out)
    for row,ring,poly in sorted(rows,key=lambda r:r[0][0]):
        out.append(row)
        rings=[[(i*size+a/2,j*size+b/2) for a,b in zip(r[::2],r[1::2])] for r in row[2:]]
        plan.append([row[0],round((row[1] or 5.8)*10),*recessed(rings,front["street_runs"](ring,poly,everything,index,flat,flat_index))])
    # A city building beside a new house gets its frontage again, so no shopfront or canopy faces into the new wall.
    # ponytail: only neighbours in the tiles that gained houses; extend across tile edges if check-frontages finds one.
    houses=[poly for _,_,poly in rows];near=STRtree(houses)
    for k,(ident,*packed) in enumerate(out[:len(plan)-len(rows)]):
        rings=[[(i*size+a/2,j*size+b/2) for a,b in zip(r[::2],r[1::2])] for r in packed[1:]];lot=front["valid_polygon"](rings)
        if plan[k][0]==ident and any(lot.distance(houses[q])<2 for q in near.query(lot.buffer(2))):
            plan[k]=[ident,plan[k][1],*recessed(rings,front["street_runs"](rings[0],lot,everything,index,flat,flat_index))]
    plans[key]=plan;dump(path,out);region["buildingCount"]+=len(rows)
    if key not in region["buildingCells"]:region["buildingCells"].append(key)
dump(data/"regional.json",region);dump(data/"frontage-plans.json",plans)

# Merge into the existing 4 m masks (shared with Babilônia): no trees through roofs, paved ground between houses.
def merge(name,cells):
    path=data/name;spans=read(path)
    for j,row in spans.items():
        for a,b in zip(row[::2],row[1::2]):cells[int(j)].update(range(a,b+1))
    out={}
    for j,cs in sorted(cells.items()):
        row=[]
        for i in sorted(cs):
            if row and row[-1]==i-1:row[-1]=i
            else:row+=[i,i]
        out[str(j)]=row
    dump(path,out)
def cells_in(geom):
    found=defaultdict(set);x0,z0,x1,z1=geom.bounds
    for j in range(math.floor(z0/4),math.floor(z1/4)+1):
        for i in range(math.floor(x0/4),math.floor(x1/4)+1):
            if contains_xy(geom,i*4+2,j*4+2):found[j].add(i)
    return found
merge("babilonia-roof-mask.json",cells_in(union_all([p.buffer(1.6) for p in new])))
merge("babilonia-paving.json",cells_in(union_all(new).buffer(10).buffer(-4).intersection(area)))
print("written")
