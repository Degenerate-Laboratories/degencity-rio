"""Clip the offline terrain grid to the mapped shoreline and retained detailed zones."""
from pathlib import Path
import json,math
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon,box
from shapely.ops import unary_union
from rio_mountains import HILLS

def prep_ground(region,zones,beach):
    poly=Polygon(region["boundary"])
    x,z=zones["marina"]["origin"];lon,lat=zones["lapa"]["origin"]
    mx=(x-lon)*111320*math.cos(math.radians(lat));mz=(lat-z)*110760
    # The original fictional yacht and jetty occupy an authored basin at this location.
    basin=box(mx-47,mz-59,mx+47,mz-3)
    sea=unary_union([Polygon(r[0],r[1:]).buffer(0) for r in region["water"]]+[basin])
    polys=list(sea.geoms) if sea.geom_type=="MultiPolygon" else [sea]
    coord=lambda ring:[[round(x,1),round(y,1)] for x,y in list(ring.coords)[:-1]]
    region["water"]=[[coord(p.exterior)]+[coord(h) for h in p.interiors] for p in polys]
    land=poly.difference(sea.union(unary_union([Polygon(r[0],r[1:]) for r in beach])))
    # Split at the actual zone rectangles. Coarse terrain remains present in
    # distant zones and the exact same boundary carries the near mesh.
    zones_xy={}
    for key,zone in zones.items():
        cx=(zone["origin"][0]-lon)*111320*math.cos(math.radians(lat));cz=(lat-zone["origin"][1])*110760
        r=zone["extent"];zones_xy[key]=box(cx-r,cz-r,cx+r,cz+r)
    zone_indices={k:[] for k in zones}
    def triangulate(geom,dest):
        for tri in constrained_delaunay_triangles(geom).geoms:
            a,b,c=list(tri.exterior.coords)[:3]
            area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
            if area>0:b,c=c,b
            dest.extend([index(*a),index(*b),index(*c)])

    grid=region["terrain"];step=grid["stride"]; vertices=[];indices=[];seen={}
    def index(x,z):
        key=(round(x,1),round(z,1))
        if key not in seen:seen[key]=len(vertices);vertices.append(key)
        return seen[key]
    for j in range(grid["height"]-1):
        row=grid["z"]+j*step
        for i in range(grid["width"]-1):
            x=grid["x"]+i*step;z=row;cell=box(x,z,x+step,z+step)
            if not land.intersects(cell):continue
            refine=any(w<x+step and x<e and n<z+step and z<b for w,n,e,b in HILLS)
            spacing=step//2 if refine else step
            cells=[(x+ox,z+oz) for oz in range(0,step,spacing) for ox in range(0,step,spacing)]
            for x,z in cells:
                cell=box(x,z,x+spacing,z+spacing)
                overlap=[(k,g) for k,g in zones_xy.items() if g.intersects(cell)]
                if overlap:
                    remaining=cell.intersection(land)
                    for k,g in overlap:
                        triangulate(remaining.intersection(g),zone_indices[k]);remaining=remaining.difference(g)
                    triangulate(remaining,indices)
                elif land.contains(cell):
                    a=index(x,z);b=index(x+spacing,z);c=index(x+spacing,z+spacing);d=index(x,z+spacing)
                    indices.extend([a,c,b,a,d,c])
                else:
                    triangulate(cell.intersection(land),indices)
    region["groundMesh"]={"vertices":vertices,"indices":indices,"detailIndices":zone_indices}
    return region

if __name__=="__main__":
    dest=Path(__file__).resolve().parents[2]/"src/world/data"
    path=dest/"regional.json";source=json.loads(path.read_text());d=json.loads((dest/"districts.json").read_text())
    path.write_text(json.dumps(prep_ground(source,d,json.loads((dest/"waterfront.json").read_text())["beach"]),ensure_ascii=False,separators=(",",":"))+"\n")
