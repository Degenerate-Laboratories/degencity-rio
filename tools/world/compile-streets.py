"""Bake the continuous, at-grade street deck, curb islands and paint from the bundled OSM ways.
Run with Python, Shapely >=2.1 and NumPy; no network inputs.
"""
import json
import math
import struct
from array import array
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely as sg
from shapely.geometry import LineString, Polygon, Point, box
from lane_rules import lane_count

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "src/world/data"
Q = 32
GRID = 16
DRIVE = {"living_street", "service", "unclassified", "residential", "tertiary", "secondary", "primary", "trunk", "motorway"}
URBAN = {"residential", "unclassified", "tertiary", "secondary", "primary"}
ARTERIAL = {"tertiary", "secondary", "primary", "trunk", "motorway"}


def load(name):
    return json.loads((DATA / name).read_text())


def parts(shape, kind):
    if shape.is_empty:
        return
    if shape.geom_type == kind:
        yield shape
    elif hasattr(shape, "geoms"):
        for sub in shape.geoms:
            yield from parts(sub, kind)


def reserve(offsets):
    # The same venue envelopes used by District.isReserved, including the stair axis.
    masks = []
    for name, (left, back, right, front) in {
        "airport": (-34.4, -14.1, 34.4, .2), "estate": (-23, -33, 23, 3),
    }.items():
        ox, oz = offsets[name]
        masks.append(box(ox + left, oz + back, ox + right, oz + front))
    berth = load("marina-ground.json")["berth"]
    s, c = math.sin(berth["yaw"]), math.cos(berth["yaw"])
    mx, mz = offsets["marina"]
    masks.append(Polygon([(mx+berth["x"]+c*x+s*z, mz+berth["z"]-s*x+c*z)
                          for x, z in [(-4.3,-39), (4.3,-39), (4.3,1.5), (-4.3,1.5)]]))
    axis = (-math.sin(2.0523), -math.cos(2.0523))
    masks.append(Polygon([(axis[0]*s-axis[1]*w, axis[1]*s+axis[0]*w)
                          for s, w in [(4.3, -6.6), (49.9, -6.6), (49.9, 6.6), (4.3, 6.6)]]))
    return sg.union_all(masks)


def streets(region, districts, offsets):
    roads = list(region["roads"])
    ids = {r["id"].split("/")[1] for r in roads}
    for name, district in districts.items():
        dx, dz = offsets[name]
        for r in district["roads"]:
            if r["id"].split("/")[1] not in ids:
                roads.append({**r, "points": [(x+dx, z+dz) for x, z in r["points"]]})
    return [r for r in roads if r["kind"].removesuffix("_link") in DRIVE and
            not (r.get("bridge") or r.get("tunnel") or r.get("layer")) and len(r["points"]) >= 2]


# Paving runs from the kerb to the building line wherever a building stands within FRONT metres of the kerb.
# CLOSE is how far a building's paving reaches out to meet the kerbside strip.
FRONT, CLOSE = 10, 7


def outlines(roads):
    asphalt, sidewalks, fronts = [], [], []
    for r in roads:
        path = LineString(r["points"])
        radius = r["width"] / 2
        asphalt.append(path.buffer(radius, quad_segs=3))
        # Even the narrow service entrances cut openings all the way through the adjoining curb.
        if r["kind"] in URBAN:
            walk = 3.0 if r["kind"] in ARTERIAL else 2.2
            sidewalks.append(path.buffer(radius + walk, quad_segs=3))
            fronts.append(path.buffer(radius + FRONT, quad_segs=3))
    return asphalt, sidewalks, fronts


def road_markings(roads, controls):
    """Lane direction controls paint colour. Reserve clear turning space around each junction."""
    paths = [LineString(r["points"]) for r in roads]
    nodes = defaultdict(dict)
    visits = defaultdict(list)
    for idx, path in enumerate(paths):
        pts = list(path.coords)
        along = 0
        for i, p in enumerate(pts):
            if i:
                along += math.dist(pts[i-1], p)
            node = (round(p[0], 1), round(p[1], 1))
            visits[idx].append((along, node))
            for k in (i-1, i+1):
                if 0 <= k < len(pts) and math.dist(p, pts[k]) > .15:
                    direction = math.atan2(pts[k][1]-p[1], pts[k][0]-p[0])
                    nodes[node][round(direction, 2)] = max(roads[idx]["width"]/2, nodes[node].get(round(direction, 2), 0))

    controlled = {(round(x, 1), round(z, 1)) for _, x, z, kind, level in controls
                  if level == 0 and kind in {"traffic_signals", "stop", "crossing"}}
    white, yellow = [], []
    crossings = 0
    for idx, (road, path) in enumerate(zip(roads, paths)):
        kind = road["kind"]
        if kind not in ARTERIAL | {"residential", "unclassified"}:
            continue
        width = road["width"]
        one_way = bool(road.get("oneway"))
        lanes = lane_count(width, road.get("lanes"))
        junctions = []
        for pos, key in visits[idx]:
            arms = nodes[key]
            if len(arms) > 2:
                junctions.append((pos, max(arms.values()) * 1.45 + 1.0, key))
        reserved = [(pos-radius-4, pos+radius+4) for pos, radius, _ in junctions]

        def quad(t, length, w, across, destination):
            # End tangents sampled on the original polyline preserve lane paint on bends.
            p, q = path.interpolate(t), path.interpolate(t+length)
            dx, dz = q.x-p.x, q.y-p.y
            size = math.hypot(dx, dz)
            if size < .3:
                return
            nx, nz = -dz/size, dx/size
            destination.append(Polygon([(v.x+nx*a, v.y+nz*a) for v, a in
                                        [(p, w-across/2), (p, w+across/2), (q, w+across/2), (q, w-across/2)]]))

        if kind in ARTERIAL or width >= 7:
            # Dividers between co-directional lanes are white, opposing flows use yellow.
            for lane in range(1, lanes):
                off = width * (lane/lanes-.5)
                center = not one_way and lane == lanes//2
                for t in np.arange(1, path.length-1, 10.0):
                    end = min(t+3.45, path.length)
                    if not any(a < end and b > t for a, b in reserved):
                        quad(t, end-t, off, .13, yellow if center else white)
        # Crossings lie behind the corner return and span the carriageway only.
        if kind not in URBAN or width < 4.8:
            continue
        for pos, radius, key in junctions:
            if key not in controlled and (kind not in ARTERIAL or len(nodes[key]) < 4):
                continue
            for direction in (-1, 1):
                start = pos+radius if direction == 1 else pos-radius-2.6
                end = start+2.6
                if start < .5 or end > path.length-.5:
                    continue
                if any(p != pos and start < p+r+1 and end > p-r-1 for p, r, _ in junctions):
                    continue
                count = int((width-.8)/.9)
                for j in range(count):
                    quad(start, 2.6, (j-(count-1)/2)*.9, .42, white)
                stop = end+1.4 if direction == 1 else start-1.8
                inbound = not one_way or (road["oneway"] == -direction)
                if inbound and .3 < stop < path.length-.6:
                    sw = width*.86 if one_way else width*.41
                    off = 0 if one_way else -direction*width*.25
                    quad(stop, .32, off, sw, white)
                crossings += 1
    return white, yellow, crossings


class GeometryIndex:
    def __init__(self, shapes):
        self.tree = sg.STRtree(shapes)

    def at(self, bounds):
        return self.tree.geometries.take(self.tree.query(bounds, predicate="intersects"))


def mesh_tile(ix, iz, cell, roads, walks, whites, yellows, obstacles, reserved, fronts, buildings):
    x, z = ix*cell, iz*cell
    tile = box(x, z, x+cell, z+cell)
    selected = roads.at(tile.buffer(4, join_style="mitre"))
    if not len(selected):
        return None
    # Work beyond the tile edge so no synthetic curb or capped road can form at a stream seam.
    apron = tile.buffer(3, join_style="mitre")
    pavement = sg.union_all(selected).intersection(apron).difference(reserved)
    walk = sg.union_all(walks.at(apron))
    # Each building's reach is buffered on its own, so the paving is cut identically on both sides of a tile seam.
    facades = buildings.at(apron)
    if len(facades):
        walk = walk.union(sg.union_all(fronts.at(apron)).intersection(sg.union_all(facades)))
    walk = walk.intersection(apron).difference(pavement).difference(reserved)
    if not walk.is_empty:
        walk = walk.difference(sg.union_all(obstacles.at(apron)))
    walk = sg.union_all(list(parts(walk, "Polygon")))
    curb = walk.boundary.intersection(pavement.boundary).intersection(tile) if walk.area else LineString()
    if pavement.intersection(tile).area < .01 and walk.intersection(tile).area < .01:
        return None
    ox, oz = np.meshgrid(np.arange(x, x+cell, GRID), np.arange(z, z+cell, GRID))
    patches = sg.box(ox.ravel(), oz.ravel(), ox.ravel()+GRID, oz.ravel()+GRID)
    coords, lookup = [], {}

    def vertex(xz):
        p = (round((xz[0]-x)*Q), round((xz[1]-z)*Q))
        if p not in lookup:
            assert min(p) >= 0 and max(p) <= cell*Q
            lookup[p] = len(coords)
            coords.append(p)
        return lookup[p]

    def triangles(shapes):
        triangles = sg.get_parts(sg.constrained_delaunay_triangles(shapes))
        rows = array("H")
        for points in sg.get_coordinates(triangles).reshape((-1, 4, 2)):
            a, b, c = [vertex(p) for p in points[:3]]
            ax, az = coords[a]; bx, bz = coords[b]; cx, cz = coords[c]
            area = (bx-ax)*(cz-az)-(bz-az)*(cx-ax)
            if area:
                rows.extend((a, c, b) if area > 0 else (a, b, c))
        return rows

    def tessellate(poly):
        if poly.is_empty:
            return array("H")
        sg.prepare(poly)
        selected = patches[sg.intersects(poly, patches)]
        return triangles(sg.intersection(selected, poly))

    asphalt_faces = tessellate(pavement)
    walk_faces = tessellate(walk)
    edges = array("H")
    for line in parts(curb, "LineString"):
        points = list(line.segmentize(4).coords)
        for a, b in zip(points, points[1:]):
            i, j = vertex(a), vertex(b)
            if i != j:
                edges.extend((i, j))
    clip = pavement.intersection(tile)
    paint = [triangles(sg.intersection(paint.at(tile), clip)) for paint in (whites, yellows)]
    if not asphalt_faces and not walk_faces:
        return None
    layers = [asphalt_faces, walk_faces, edges, *paint]
    header = struct.pack("<hh6I", ix, iz, len(coords), *(len(s) for s in layers))
    return header + np.asarray(coords, dtype="<u2").tobytes() + b"".join(
        np.asarray(s, dtype="<u2").tobytes() for s in layers)


def main():
    region = load("regional.json")
    districts = load("districts.json")
    lon, lat = districts["lapa"]["origin"]
    east = 111320*math.cos(math.radians(lat))
    offsets = {k: ((v["origin"][0]-lon)*east, (lat-v["origin"][1])*110760) for k,v in districts.items()}
    roads = streets(region, districts, offsets)
    asphalt, walks, fronts = outlines(roads)
    whites, yellows, crossings = road_markings(roads, load("traffic-controls.json"))
    cell = region["cellSize"]
    buildings = []
    for p in sorted((DATA / "blocks").glob("*.json")):
        ix, iz = map(int, p.stem.split("_"))
        for _, _, *rings in json.loads(p.read_text()):
            contours = [[(ix*cell+r[i]/2, iz*cell+r[i+1]/2) for i in range(0, len(r), 2)] for r in rings]
            if contours and all(len(r) >= 3 for r in contours):
                buildings.append(sg.make_valid(Polygon(contours[0], contours[1:])))
    for k, d in districts.items():
        dx, dz = offsets[k]
        for b in d["buildings"]:
            rings = [[(dx+x, dz+z) for x,z in r] for r in b["rings"]]
            if rings and all(len(r) >= 3 for r in rings):
                buildings.append(sg.make_valid(Polygon(rings[0],rings[1:])))
    water = [sg.make_valid(Polygon(r[0], r[1:])) for r in region["water"]]
    indexes = [GeometryIndex(shapes) for shapes in (asphalt, walks, whites, yellows, buildings+water)]
    front_index, building_index = GeometryIndex(fronts), GeometryIndex([b.buffer(CLOSE, quad_segs=2) for b in buildings])
    bounds = sg.total_bounds(asphalt)
    reserved = reserve(offsets)
    tiles = []
    for iz in range(math.floor(bounds[1]/cell), math.floor(bounds[3]/cell)+1):
        for ix in range(math.floor(bounds[0]/cell), math.floor(bounds[2]/cell)+1):
            tile = mesh_tile(ix, iz, cell, *indexes, reserved, front_index, building_index)
            if tile:
                tiles.append(tile)
    payload = struct.pack("<4sHHI", b"RST1", cell, Q, len(tiles)) + b"".join(tiles)
    (DATA / "street-deck.bin").write_bytes(payload)
    print(f"{len(roads)} at-grade streets, {len(tiles)} tiles, {crossings} crossing approaches, {len(payload):,} bytes")


if __name__ == "__main__":
    main()
