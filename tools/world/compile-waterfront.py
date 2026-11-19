"""Extract public Copacabana/Leme beaches, waterfront amenities and Glória piers from the regional OSM snapshot."""
import argparse
import json
import math
from pathlib import Path

import osmium
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union

from rio_frame import ROOT, DISTRICTS, project, read_locations

DEST = ROOT / "src/world/data/waterfront.json"
BEACH_RELATION = 5514745
LEME = 14585813
PROMENADES = [39129366, 42292908]
MARINA = 551169272
NODE_FILTER = ["amenity", "emergency", "leisure", "highway", "natural"]
WANTED = {"lifeguard", "bicycle_parking", "bench", "bicycle_rental", "street_lamp", "fitness_station", "tree"}
FOOD = {"restaurant", "bar", "cafe", "ice_cream", "fast_food", "pub"}


def points(line):
    return [[round(x, 1), round(z, 1)] for x, z in line.coords]


def polygons(geom):
    if geom.geom_type == "Polygon" and geom.area > .02:
        yield geom
    elif hasattr(geom, "geoms"):
        for part in geom.geoms:
            yield from polygons(part)


def rings(polygon):
    return [points(polygon.exterior)[:-1], *(points(r)[:-1] for r in polygon.interiors)]


def mesh(beach):
    vertices, indices, seen = [], [], {}
    cell = 13
    left, top, right, bottom = beach.bounds
    for x in range(cell * math.floor(left / cell), math.ceil(right), cell):
        for z in range(cell * math.floor(top / cell), math.ceil(bottom), cell):
            clipped = beach.intersection(box(x,z,x+cell,z+cell))
            for polygon in polygons(clipped):
                for tri in constrained_delaunay_triangles(polygon).geoms:
                    face = []
                    for a,b in list(tri.exterior.coords)[:3]:
                        key = (round(a * 4), round(b * 4))
                        if key not in seen:
                            seen[key] = len(vertices)
                            vertices.append(key)
                        face.append(seen[key])
                    if len(set(face)) == 3:
                        indices.extend(face)
    return vertices, indices


def extract(pbf, node_index):
    members = []
    for rel in osmium.FileProcessor(str(pbf), osmium.osm.RELATION).with_filter(osmium.filter.IdFilter([BEACH_RELATION])):
        members = [m.ref for m in rel.members if m.type == "w" and m.role == "outer"]
    if not members:
        raise ValueError("Praia de Copacabana multipolygon is missing from the supplied snapshot.")
    west, north = project(-43.201, -22.908)
    east, south = project(-43.155, -22.994)
    locations = read_locations(pbf, node_index, (west,north,east,south))
    anchors = {*members, LEME, *PROMENADES, MARINA}
    ways, scenery = {}, []
    for way in osmium.FileProcessor(str(pbf), osmium.osm.WAY):
        t, ident = way.tags, way.id
        if ident not in anchors and not (t.get("man_made") == "pier" or t.get("natural") == "coastline"
                                       or t.get("building") == "roof" or t.get("leisure") == "pitch"
                                       or t.get("highway") == "cycleway"):
            continue
        ns = way.nodes
        if len(ns) < 2 or ns[0].ref not in locations or ns[-1].ref not in locations:
            continue
        coords = [locations[n.ref] for n in ns if n.ref in locations]
        line = LineString(coords)
        if ident in anchors:
            ways[ident] = line
        if ident not in anchors or t.get("natural") == "coastline":
            scenery.append((ident,dict(t),line))
    border = Polygon(json.loads((DEST.parent / "regional.json").read_text())["boundary"])
    copa = Polygon(linemerge([ways[i] for i in members]))
    beach = unary_union([copa, Polygon(ways[LEME])]).intersection(border)
    walk = linemerge([ways[i] for i in PROMENADES])
    harbour = Polygon(ways[MARINA])
    piers, coast, kiosks, features, cycleways = [], [], [], [], []
    for ident, t, line in scenery:
        if t.get("man_made") == "pier" and line.is_ring and harbour.buffer(10).covers(line.centroid):
            piers.append({"id":ident,"ring":points(line.simplify(.15))[:-1]})
        if t.get("natural") == "coastline" and line.distance(beach) < 2:
            cut = line.intersection(beach.buffer(2)).intersection(border)
            for segment in (cut.geoms if hasattr(cut,"geoms") else [cut]):
                if segment.geom_type == "LineString" and segment.length > 2:
                    coast.append(points(segment.simplify(.2)))
        if t.get("building") == "roof" and line.is_ring and walk.distance(line.centroid) < 22:
            kiosks.append((ident, Polygon(line)))
        if t.get("highway") == "cycleway" and walk.distance(line) < 31:
            cut = line.intersection(walk.buffer(31)).intersection(border)
            for part in (cut.geoms if hasattr(cut,"geoms") else [cut]):
                if part.geom_type=="LineString" and part.length>20:
                    cycleways.append({"id":ident,"points":points(part)})
        if t.get("leisure") == "pitch" and beach.covers(line.centroid):
            p = line.centroid
            features.append([ident, "pitch", round(p.x,1), round(p.y,1)])
    features_by_post = {}
    restaurants = []
    for n in osmium.FileProcessor(str(pbf), osmium.osm.NODE).with_filter(osmium.filter.KeyFilter(*NODE_FILTER)):
        if n.id not in locations:
            continue
        p = Point(locations[n.id])
        if not border.covers(p) or walk.distance(p) > 33:
            continue
        t = n.tags
        kind = next((v for k in NODE_FILTER if (v := t.get(k)) in WANTED), None)
        name = t.get("name", "")
        if name in [f"Posto {i}" for i in range(1,7)] and t.get("amenity") == "toilets":
            features_by_post[name] = [n.id, "posto", round(p.x,1), round(p.y,1), int(name[-1])]
        elif t.get("amenity") in FOOD and walk.distance(p) < 19:
            restaurants.append((n.id,p))
        elif kind and (kind != "tree" or walk.distance(p) < 20):
            features.append([n.id,kind,round(p.x,1),round(p.y,1)])
    # A restaurant POI and its roof describe the same kiosk. Keep the POI plus the
    # nearest matching roof dimensions. Untagged roofs frequently cover cycle racks.
    for ident, p in sorted(restaurants):
        if any(Point(f[2:4]).distance(p)<12 for f in features if f[1]=="kiosk"):
            continue
        roof = min(kiosks, key=lambda k:k[1].distance(p), default=None)
        size = 4.4
        if roof and roof[1].distance(p)<5:
            size = min(6.7,max(3.2,math.sqrt(roof[1].area)*.55))
            p = roof[1].centroid
        features.append([ident, "kiosk", round(p.x,1),round(p.y,1),round(size,1)])
    features.extend(features_by_post.values())
    district = DISTRICTS["copa"]
    ox,oz = project(*district["origin"])
    extent = district["extent"]
    local_water = unary_union([Polygon(r[0],r[1:]) for r in district["water"]])
    from shapely.affinity import translate
    land = box(-extent,-extent,extent,extent).difference(local_water).difference(translate(beach,-ox,-oz))
    core_vertices, core_indices = mesh(land)
    verts, idx = mesh(beach)
    import struct
    binary = DEST.with_suffix(".bin")
    with binary.open("wb") as f:
        f.write(struct.pack("<II",len(verts),len(idx)))
        for x,z in verts:
            f.write(struct.pack("<hh",x,z))
        f.write(struct.pack("<" + "H"*len(idx), *idx))
    return {"beach": [rings(p) for p in polygons(beach)], "beachIds":[BEACH_RELATION,LEME],
            "copaGround":{"vertices":core_vertices,"indices":core_indices},
            "shore":coast, "cycleways":cycleways, "walks":[{"id":i,"points":points(ways[i])} for i in PROMENADES],
            "piers":piers, "places":features}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf",type=Path)
    parser.add_argument("--node-index",type=Path)
    args=parser.parse_args()
    output=extract(args.pbf,args.node_index)
    DEST.write_text(json.dumps(output,ensure_ascii=False,separators=(",",":"))+"\n")
    from collections import Counter
    print(len(output["piers"]),"piers;",Counter(f[1] for f in output["places"]),flush=True)
