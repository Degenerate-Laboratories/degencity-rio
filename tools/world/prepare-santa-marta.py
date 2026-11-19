"""Fit the Santa Marta ground mesh to both sides of its mapped public paths."""
import json
import math
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely import STRtree
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "src/world/data"
PUBLIC = {"footway", "path", "pedestrian", "steps"}


def door_connections(district):
    """Find plausible public-facing entrances. A connector never crosses another footprint."""
    roads=[r for r in district["roads"] if r["kind"] in PUBLIC]
    axes=[LineString(r["points"]) for r in roads]
    tree=STRtree(axes)
    houses=[Polygon(b["rings"][0], b["rings"][1:]).buffer(0) for b in district["buildings"]]
    neighbours=STRtree(houses)
    result={}
    for idx,building in enumerate(district["buildings"]):
        ring=building["rings"][0]; best=None
        if len(ring)<3:continue
        for i,(a,b) in enumerate(zip(ring,ring[1:]+ring[:1])):
            dx=b[0]-a[0];dz=b[1]-a[1];length=math.hypot(dx,dz)
            if length<1.8:continue
            tx,tz=dx/length,dz/length
            nx,nz=tz,-tx
            if houses[idx].contains(Point((a[0]+b[0])/2+nx*.08,(a[1]+b[1])/2+nz*.08)):
                nx,nz=-nx,-nz
            stations=[.5] if length<4.5 else [.28,.5,.72]
            for t in stations:
                x=a[0]+dx*t;z=a[1]+dz*t
                point=Point(x,z);ridx=tree.nearest(point);path=axes[ridx]
                at=path.interpolate(path.project(point));qx,qz=at.x,at.y
                distance=point.distance(at);half=max(1.15,min(2.6,roads[ridx]["width"]))*0.5
                if distance<half+.16 or distance>11:continue
                ux,uz=(qx-x)/distance,(qz-z)/distance
                facing=ux*nx+uz*nz
                if facing<.42:continue
                depth=min(1.68,max(.40,(distance-half)*.43))
                sx,sz=x+nx*depth,z+nz*depth
                ex,ez=qx-ux*(half-.05),qz-uz*(half-.05)
                run=math.hypot(ex-sx,ez-sz)
                corridor=LineString([(x+nx*.07,z+nz*.07),(sx,sz),(ex,ez)]).buffer(.58,cap_style=2)
                if any(j!=idx and corridor.intersection(houses[j]).area>.09 for j in neighbours.query(corridor)):continue
                score=distance+(1-facing)*2.5+(0 if t==.5 else .25)
                if best is None or score<best[0]:
                    best=(score,[i,round(t,3),round(depth,2),round(ex,2),round(ez,2)])
        if best:result[building["id"]]=best[1]
    return result

def prepare():
    district = json.loads((DATA / "districts.json").read_text())["hillside"]
    radius = district["extent"]
    boundary = box(-radius, -radius, radius, radius)
    wet = unary_union([Polygon(r[0], r[1:]) for r in district["water"]])
    land = boundary.difference(wet)
    corridors = []
    for road in district["roads"]:
        if road["kind"] in PUBLIC:
            line = LineString(road["points"])
            width = max(1.15, min(2.6, road["width"]))
            # Carry two break lines around a walk so an underlying six-metre
            # terrain triangle cannot cut diagonally through a horizontal stair.
            corridors.append(line.buffer(width / 2 + .145, cap_style=2, join_style=2, mitre_limit=1.7))
    doors=door_connections(district)
    for building in district["buildings"]:
        plan=doors.get(building["id"])
        if not plan:continue
        edge,fraction,depth,ex,ez=plan;ring=building["rings"][0];a=ring[edge];b=ring[(edge+1)%len(ring)]
        dx,dz=b[0]-a[0],b[1]-a[1];length=math.hypot(dx,dz);tx,tz=dx/length,dz/length
        x,z=a[0]+dx*fraction,a[1]+dz*fraction
        side=1 if (ex-x)*dz-(ez-z)*dx>=0 else -1; nx,nz=tz*side,-tx*side
        half=min(3.25,length*min(fraction,1-fraction)*1.74)*.5-.015
        sx,sz=x+nx*depth,z+nz*depth
        corridors.append(Polygon([(x-tx*half,z-tz*half),(x+tx*half,z+tz*half),
                                  (sx+tx*half,sz+tz*half),(sx-tx*half,sz-tz*half)]))
        if math.hypot(ex-sx,ez-sz)>.1:
            corridors.append(LineString([(sx,sz),(ex,ez)]).buffer(.456,cap_style=2))
    inside = unary_union(corridors).intersection(land)
    outside = land.difference(inside)
    regions = [outside]
    vertices, indices, seen = [], [], {}
    for x in range(-radius, radius, 8):
        for z in range(-radius, radius, 8):
            tile = box(x, z, min(radius, x + 8), min(radius, z + 8))
            for region in regions:
                part = tile.intersection(region)
                for tri in constrained_delaunay_triangles(part).geoms:
                    pts = [(round(px*100), round(pz*100)) for px,pz in list(tri.exterior.coords)[:3]]
                    a,b,c = pts
                    area = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
                    if area == 0:
                        continue
                    for key in (a,c,b) if area > 0 else (a,b,c):
                        if key not in seen:
                            seen[key] = len(vertices)
                            vertices.append(key)
                        indices.append(seen[key])
    # The arrays use centimetres and unsigned triangle indices in little endian.
    import struct, base64
    def packed(fmt, values):
        return base64.b64encode(struct.pack("<"+str(len(values))+fmt, *values)).decode("ascii")
    payload = {"entries":doors, "xy": packed("h", [axis for p in vertices for axis in p]),
               "tri": packed("H", indices)}
    (DATA / "santa-marta-ground.json").write_text(json.dumps(payload, separators=(",", ":"))+"\n")
    print(len(vertices), "vertices", len(indices)//3, "triangles;",len(payload["entries"]),"door approaches")

if __name__ == "__main__":
    prepare()
