"""Fit the charter berth, ground mesh and water mask to the same local water polygons.

uv run --with 'shapely>=2.1' --with numpy --with pillow tools/world/compile-marina.py
"""
from pathlib import Path
import json
import math

import numpy as np
import shapely
from PIL import Image
from shapely.affinity import translate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

DATA = Path(__file__).resolve().parents[2] / "src/world/data"


def make_polygon(rings):
    return shapely.make_valid(Polygon(rings[0], rings[1:]))


def clipped_bank(poly, extent):
    # Clipping the source extract introduced artificial straight lines along the tile rim.
    bounds = box(-extent, -extent, extent, extent).boundary
    return poly.boundary.difference(bounds)


def berth_pose(basin, bank, existing, buildings):
    candidates = []
    ring = list(basin.exterior.coords)
    for a, b in zip(ring, ring[1:]):
        edge = LineString([a, b])
        if edge.length < 10 or edge.intersection(bank).length < edge.length - 0.01:
            continue
        for station in np.arange(5, edge.length - 4, 3):
            p = edge.interpolate(station)
            nx, nz = (b[1]-a[1])/edge.length, (a[0]-b[0])/edge.length
            if not basin.covers(Point(p.x+nx, p.y+nz)):
                nx, nz = -nx, -nz
            def rectangle(near, far, half):
                return Polygon([(p.x + nx*d + nz*w, p.y + nz*d - nx*w)
                                for d,w in ((near,-half),(near,half),(far,half),(far,-half))])
            channel = rectangle(2, 40, 6)
            arrival = rectangle(-9, -.3, 2.5)
            if (not basin.covers(channel) or basin.intersects(arrival)
                    or existing.distance(channel) < 3 or buildings.distance(arrival) < 1):
                continue
            candidates.append((p.distance(Point(0,0)), p.x, p.y, math.atan2(-nx,-nz)))
    if not candidates:
        raise ValueError("No berth has a connected gangway approach and room for the charter yacht")
    _, x, z, yaw = min(candidates)
    return dict(x=round(x,4), z=round(z,4), yaw=round(yaw,7))


def compile_waterfront():
    districts = json.loads((DATA/"districts.json").read_text())
    marina = districts["marina"]
    extent = marina["extent"]
    domain = box(-extent,-extent,extent,extent)
    bodies = [make_polygon(r) for r in marina["water"]]
    wet = unary_union(bodies)
    basin = min(bodies, key=lambda g: g.distance(Point(0,0)))
    land = domain.difference(wet)
    shore = clipped_bank(wet, extent)
    quay = clipped_bank(basin, extent)
    lon,lat = districts["lapa"]["origin"]
    ox=(marina["origin"][0]-lon)*111320*math.cos(math.radians(lat))
    oz=(lat-marina["origin"][1])*110760
    piers = json.loads((DATA/"waterfront.json").read_text())["piers"]
    existing = unary_union([translate(Polygon(p["ring"]),-ox,-oz) for p in piers])
    buildings = unary_union([make_polygon(b["rings"]) for b in marina["buildings"]])
    berth = berth_pose(basin,quay,existing,buildings)
    greens = unary_union([make_polygon(r) for r in marina["greens"]])
    sand = unary_union([make_polygon(r) for r in marina["sands"]])
    apron = land.intersection(quay.buffer(5.2, cap_style="flat", join_style="round"))
    beaches = land.intersection(sand).difference(apron)
    parks = land.intersection(greens).difference(apron.union(beaches))
    paved = land.difference(unary_union([apron,beaches,parks]))
    categories = {"apron":apron, "sand":beaches, "lawn":parks, "ground":paved}
    # Clip each tile to the actual polygons before triangulating: even narrow inlets keep both edges.
    vertices = []
    by_point = {}
    def vertex(point):
        key = tuple(round(n * 100) for n in point)
        if key not in by_point:
            by_point[key] = len(vertices)
            vertices.append(key)
        return by_point[key]
    indices = {}
    for name, area in categories.items():
        faces = []
        for x in range(-extent,extent,24):
            for z in range(-extent,extent,24):
                cell = box(x,z,min(x+24,extent),min(z+24,extent))
                if not area.intersects(cell):
                    continue
                for face in shapely.constrained_delaunay_triangles(cell.intersection(area)).geoms:
                    edges = list(face.exterior.coords)[:3]
                    ix = [vertex(p) for p in edges]
                    if len(set(ix))==3:
                        faces.extend(ix)
        indices[name] = faces

    banks=[]
    for body in bodies:
        for ring in [body.exterior,*body.interiors]:
            for a,b in zip(ring.coords,list(ring.coords)[1:]):
                line = LineString([a,b])
                if domain.boundary.covers(line) or line.length < .01:
                    continue
                nx, nz = (b[1]-a[1])/line.length, (a[0]-b[0])/line.length
                mid = line.interpolate(.5,normalized=True)
                if not body.covers(Point(mid.x+nx*.05,mid.y+nz*.05)):
                    nx,nz = -nx,-nz
                banks.append([*a,*b,round(nx,6),round(nz,6),int(body is basin)])

    # The GPU uses the exact same wet shape as the constrained land above. The texture
    # carries signed metres, including at points beside an open edge of this extract.
    size=512
    axis=np.linspace(-extent,extent,size,endpoint=False)+extent/size
    x,z=np.meshgrid(axis,axis)
    samples=shapely.points(x,z)
    distance=shapely.distance(samples,shore)
    signed=np.where(shapely.contains_xy(wet,x,z),distance,-distance)
    encoded=np.uint8(np.clip(np.rint(signed*4+128),0,255))
    # Match bilinear texture filtering at the bank before accepting this layout.
    # A more negative sample than the ocean underlap would leave visible sky below the cap.
    worst=0
    for ax,az,bx,bz,*_ in banks:
        count=math.ceil(math.hypot(bx-ax,bz-az)*2)+1
        u=np.clip((np.linspace(ax,bx,count)+extent)*size/(2*extent)-.5,0,size-1)
        v=np.clip((np.linspace(az,bz,count)+extent)*size/(2*extent)-.5,0,size-1)
        col,row=np.floor(u).astype(int),np.floor(v).astype(int)
        right,below=np.minimum(col+1,size-1),np.minimum(row+1,size-1)
        fx,fz=u-col,v-row
        sample=((1-fx)*(1-fz)*encoded[row,col]+fx*(1-fz)*encoded[row,right]
                +(1-fx)*fz*encoded[below,col]+fx*fz*encoded[below,right])
        worst=min(worst,float(np.min((sample-128)/4)))
    if worst <= -.55:
        raise ValueError(f"Water mask misses the bank at {worst:.3f} m; refine its shoreline mask")

    # Attach a sloping access ramp wherever a surveyed pontoon reaches this bank.
    # Select an approach whose outside end and full walking width fit inside the float.
    gangways=[]
    for pier in piers:
        shape=translate(Polygon(pier["ring"]),-ox,-oz)
        if shape.distance(quay)>2:
            continue
        best=None
        for ax,az,bx,bz,nx,nz,is_quay in banks:
            if not is_quay:
                continue
            length=math.hypot(bx-ax,bz-az)
            for along in np.arange(.1,length,.75):
                x=ax+(bx-ax)*along/length
                z=az+(bz-az)*along/length
                if shape.distance(Point(x,z))>4 or Point(x,z).distance(Point(berth["x"],berth["z"]))<8:
                    continue
                for angle in (0,.3,-.3,.6,-.6,.9,-.9):
                    ux=nx*math.cos(angle)-nz*math.sin(angle)
                    uz=nz*math.cos(angle)+nx*math.sin(angle)
                    end=Point(x+ux*6,z+uz*6)
                    start=Point(x-ux*1.4,z-uz*1.4)
                    if not land.covers(start) or not shape.covers(end):
                        continue
                    width=shape.boundary.distance(end)
                    if width<.75:
                        continue
                    score=min(width,2)-abs(angle)-.18*shape.distance(Point(x,z))
                    if best is None or score>best[0]:
                        best=(score,[round(v,4) for v in (start.x,start.y,end.x,end.y)])
        if best and all(Point(*best[1][:2]).distance(Point(*g[:2]))>3 for g in gangways):
            gangways.append(best[1])

    # Place seats and lamps on the inland shoulder. Test their footprints against
    # pedestrian routes, drive lanes, the boarding approaches and occupied parcels.
    roads=unary_union([LineString(r["points"]).buffer(r["width"]*.5+.20)
                       for r in marina["roads"] if len(r["points"])>1])
    obstruction=unary_union([roads,buildings,Point(berth["x"],berth["z"]).buffer(4),
                             *[LineString([g[:2],g[2:]]).buffer(2) for g in gangways]])
    furniture=[]
    for ax,az,bx,bz,nx,nz,is_quay in banks:
        if not is_quay:
            continue
        length=math.hypot(bx-ax,bz-az)
        for station in np.arange(1.5,length,4):
            sx=ax+(bx-ax)*station/length
            sz=az+(bz-az)*station/length
            for setback in (5,6.6,4.3,8.3):
                x,z=sx-nx*setback,sz-nz*setback
                seat=Point(x,z)
                if land.contains(seat) and seat.distance(obstruction)>1.1 and all(
                        seat.distance(Point(k[0],k[1]))>22 for k in furniture):
                    furniture.append([round(x,3),round(z,3),nx,nz])
                    break

    parts = dict(extent=extent,berth=berth,gangways=gangways,furniture=furniture,
                 banks=banks,vertices=vertices,indices=indices)
    if abs(sum(g.area for g in categories.values()) + wet.area - domain.area) >= .02:
        raise ValueError("Land and water polygons must cover the whole marina")
    Image.fromarray(encoded).save(DATA/"marina-distance.png",optimize=True)
    (DATA/"marina-ground.json").write_text(json.dumps(parts,separators=(",",":"))+"\n")
    print("Berth",berth,"land vertices",len(vertices),"triangles",sum(map(len,indices.values()))//3,
          "minimum filtered water distance at bank",round(worst,3))


if __name__ == "__main__":
    compile_waterfront()
