"""Fit small planted medians between opposing Avenida Atlântica carriageways.
Reads the shipped, quantized asphalt/footway mesh. Run with Python and Shapely 2.
"""
import json
import math
import struct
from pathlib import Path

import numpy as np
import shapely as sg
from shapely.geometry import LineString, Point, Polygon, box

DATA = Path(__file__).resolve().parents[2] / "src/world/data"
NAME = "Avenida Atlântica"


def load(name):
    return json.loads((DATA / name).read_text())


def deck_obstacles(bounds):
    raw = (DATA / "street-deck.bin").read_bytes()
    magic, cell, scale, count = struct.unpack_from("<4sHHI", raw)
    assert magic == b"RST1"
    cursor = 12
    polygons = []
    for _ in range(count):
        ix, iz, vertices, roads, walks, curbs, white, yellow = struct.unpack_from("<hh6I", raw, cursor)
        cursor += 28
        n = roads + walks
        if bounds.intersects(box(ix*cell, iz*cell, (ix+1)*cell, (iz+1)*cell)):
            xy = np.frombuffer(raw, "<u2", vertices*2, cursor).reshape(-1, 2) / scale + [ix*cell, iz*cell]
            tri = np.frombuffer(raw, "<u2", n, cursor+vertices*4).reshape(-1, 3)
            polygons.extend(sg.polygons(xy[tri]))
        cursor += (vertices*2+n+curbs+white+yellow)*2
    return sg.STRtree(polygons)


def mapped_obstacles(region, bounds):
    result = []
    waterfront = load("waterfront.json")
    for row in waterfront["walks"] + waterfront["cycleways"]:
        result.append(LineString(row["points"]).buffer(3.5))
    for _, kind, x, z, *_ in waterfront["places"]:
        result.append(Point(x, z).buffer(6 if kind in ("posto", "kiosk") else 2))
    for _, x, z, kind, *_ in load("traffic-controls.json"):
        if kind in ("traffic_signals", "crossing", "stop"):
            result.append(Point(x, z).buffer(13))
    for r in region["roads"]:
        if r.get("name") == NAME:
            continue
        line = LineString(r["points"])
        if not bounds.intersects(line):
            continue
        if r["kind"] in ("footway", "cycleway", "path", "pedestrian", "steps"):
            result.append(line.buffer(max(r["width"]*.5, 2)))
        else:
            # Keep a line of sight and a gap through the central strip at side streets.
            result.append(line.buffer(r["width"]*.5+10))
    for packed in load("street-walks.json"):
        line = LineString(np.array(packed).reshape(-1, 2)/10)
        if line.intersects(bounds):
            result.append(line.buffer(1.25))
    cell = region["cellSize"]
    for name in region["buildingCells"]:
        i, j = map(int, name.split("_"))
        if bounds.intersects(box(i*cell,j*cell,(i+1)*cell,(j+1)*cell)):
            for _, _, *rings in load("blocks/"+name+".json"):
                points = [np.array(r).reshape(-1,2)/2+[i*cell,j*cell] for r in rings]
                result.append(sg.make_valid(Polygon(points[0], points[1:])))
    districts = load("districts.json")
    lon, lat = districts["lapa"]["origin"]
    copa = districts["copa"]
    offset = [(copa["origin"][0]-lon)*111320*math.cos(math.radians(lat)), (lat-copa["origin"][1])*110760]
    for b in copa["buildings"]:
        rings = [np.array(r)+offset for r in b["rings"]]
        result.append(sg.make_valid(Polygon(rings[0], rings[1:])))
    return sg.STRtree(result)


def tangent(line, distance):
    a = line.interpolate(max(0, distance-1))
    b = line.interpolate(min(line.length, distance+1))
    dx, dz = b.x-a.x, b.y-a.y
    length = math.hypot(dx, dz)
    return dx/length, dz/length


def main():
    region = load("regional.json")
    ways = [(LineString(r["points"] if r["oneway"] > 0 else r["points"][::-1]), r["width"], int(r["id"].split("/")[1]))
            for r in region["roads"] if r.get("name") == NAME and r.get("oneway")]
    bounds = box(*sg.total_bounds([line for line, _, _ in ways])).buffer(50)
    deck = deck_obstacles(bounds)
    reserved = mapped_obstacles(region, bounds)
    rows, clearances = [], []
    for path, width, way_id in ways:
        start = 8 + way_id % 17
        for i, distance in enumerate(range(start, int(path.length)-3, 18)):
            a = path.interpolate(distance)
            dx, dz = tangent(path, distance)
            if dz >= 0:
                continue
            opposite = []
            for other, other_width, _ in ways:
                if other is path:
                    continue
                along = other.project(a)
                b = other.interpolate(along)
                separation = a.distance(b)
                if 17 <= separation <= 42 and abs((b.x-a.x)*dx+(b.y-a.y)*dz) < 2:
                    ux, uz = tangent(other, along)
                    if dx*ux+dz*uz < -.93:
                        opposite.append((separation, b.x, b.y, other_width))
            if not opposite:
                continue
            sep, bx, bz, bw = min(opposite)
            ratio = .5+(width-bw)/(4*sep)
            cx, cz = a.x+(bx-a.x)*ratio, a.y+(bz-a.y)*ratio
            if any(math.hypot(row[0]-cx,row[1]-cz)<27 for row in rows):
                continue
            seed = (way_id + 23*i) % 65521
            half = round(3.6 + seed%41/10, 2)
            # Some medians carry a footpath along their centre. Try each shoulder
            # only while both the path clearance and adjacent carriageway setback hold.
            candidates = []
            for radius, shift in [(2.4,0), (2,1.9), (2,-1.9), (1.6,3.65), (1.6,-3.65)]:
                x, z = round(cx-dz*shift,2), round(cz+dx*shift,2)
                end = LineString([(x-dx*half,z-dz*half),(x+dx*half,z+dz*half)])
                bed = end.buffer(radius, quad_segs=8)
                clear = bed.distance(deck.geometries[deck.nearest(bed)])
                if clear >= 1.15 and not len(reserved.query(bed.buffer(1), predicate="intersects")):
                    candidates.append((radius, clear, x, z))
            if candidates:
                r, clear, x, z = max(candidates)
                rows.append([x,z,round(dx,6),round(dz,6),half,r,seed])
                clearances.append(clear)
    assert len(rows) >= 12, f"Unsuitable carriageway spacing ({len(rows)} sites)"
    (DATA/"boulevard-islands.json").write_text(json.dumps(rows, separators=(",",":"))+"\n")
    print(f"{len(rows)} planting beds, nearest pavement clearance {min(clearances):.2f} m, median {np.median(clearances):.2f} m")


if __name__ == "__main__":
    main()
