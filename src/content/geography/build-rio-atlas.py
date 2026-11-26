#!/usr/bin/env python3
"""Build the review-only OpenStreetMap extract from the recorded source snapshots."""

import gzip
import hashlib
import heapq
import json
import math
from collections import defaultdict
from math import cos, hypot, radians, sin
from pathlib import Path
from sys import argv

from shapely.geometry import LineString, Point, Polygon, box
import shapely
from shapely.ops import substring, unary_union
from shapely.validation import make_valid


ROOT = Path(__file__).resolve().parent
REGION = json.loads((ROOT / "rio-atlas-region.json").read_text())
PROJECTION = REGION["projection"]
ORIGIN_LON, ORIGIN_LAT = PROJECTION["origin"]
EAST_METRES, NORTH_METRES = PROJECTION["metresPerDegree"]
ORIGIN_X, ORIGIN_Y = PROJECTION["originInSquare"]
SIDE = PROJECTION["sideMetres"]
ANGLE = radians(PROJECTION["xAxisDegrees"])
COS, SIN = cos(ANGLE), sin(ANGLE)
SOURCES = {
    "rio-osm-roads": "eac423d002013e3fa58c024ccf9e2d905f2b16d3a2cf04fd744470aafc61a8b4",
    "rio-regional-arteries": "34a6bf9ebd82a764da3c1a467a107e4d4032a7737363601763687ac94cf92183",
    "southeast-coastline": "4a9731eee9855310b2610fd89ab8c3bfc619a0eebf73ab1f264e66d8be122c7e",
    "southeast-landcover": "d7df56de68dcb915aacbf18080f64c19b22daa4bb350d00e78b77b4e057009a4",
    "southeast-landcover-areas": "6ff64504d27f218c3d3b670ff7d72540d8aeab79976c58367df523717b25c99f",
}


def project(point):
    longitude, latitude = point
    east = (longitude - ORIGIN_LON) * EAST_METRES
    north = (latitude - ORIGIN_LAT) * NORTH_METRES
    return (ORIGIN_X + east * COS + north * SIN, ORIGIN_Y - east * SIN + north * COS)


def unproject(x, y):
    x -= ORIGIN_X
    y -= ORIGIN_Y
    return (
        ORIGIN_LON + (x * COS - y * SIN) / EAST_METRES,
        ORIGIN_LAT + (x * SIN + y * COS) / NORTH_METRES,
    )


CORNERS = [(0, 0), (SIDE, 0), (SIDE, SIDE), (0, SIDE)]
LONGITUDES, LATITUDES = zip(*(unproject(*corner) for corner in CORNERS))
WGS_BOUNDS = (min(LONGITUDES), min(LATITUDES), max(LONGITUDES), max(LATITUDES))

# Overhang boxes the playable region keeps beyond the planning square: atlas-metre rectangles that share an edge
# with the square. The Copacabana fort headland, Arpoador and the first kilometre of Ipanema beach all lie past
# the square's south-west edge; the coastline there is real military and ocean front that the square sliced off.
OVERHANGS = [(4090, -1100, 5580, 0)]
WINDOWS = [(0, 0, SIDE, SIDE), *OVERHANGS]


def features(directory, name):
    path = directory / (name + ".geojson.gz")
    with path.open("rb") as source:
        checksum = hashlib.file_digest(source, "sha256").hexdigest()
    if checksum != SOURCES[name]:
        raise ValueError(f"Checksum mismatch for {name}: {checksum}")

    # The regional landcover snapshot is large. Read one feature at a time.
    decoder = json.JSONDecoder()
    with gzip.open(path, "rt", encoding="utf-8") as source:
        start = source.read(65536)
        marker = start.index("[", start.index('"features"')) + 1
        pending = start[marker:]
        while True:
            pending = pending.lstrip(" ,\t\r\n")
            if pending.startswith("]"):
                return
            try:
                feature, end = decoder.raw_decode(pending)
            except json.JSONDecodeError:
                chunk = source.read(65536)
                if not chunk:
                    raise ValueError(f"Unexpected end of {name}") from None
                pending += chunk
                continue
            yield feature
            pending = pending[end:]


def touches_square(points):
    longitudes, latitudes = zip(*points)
    for window in WINDOWS:
        x0, y0, x1, y1 = window
        lons, lats = zip(*(unproject(px, py) for px, py in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))))
        if max(longitudes) >= min(lons) and min(longitudes) <= max(lons) \
                and max(latitudes) >= min(lats) and min(latitudes) <= max(lats):
            return True
    return False


def whole(point):
    x, y = point
    return round(x), round(y)


def clip_segment(start, end):
    """Clipped against square and overhang windows together, so a line that crosses the square edge keeps both
    halves. Returns one contiguous piece; callers that need every piece use clipped_lines."""
    piece = LineString([start, end]).intersection(CLIP_REGION)
    if piece.is_empty:
        return None
    coords = [whole(p) for p in piece.coords]
    return coords[0], coords[-1]


# Clip windows: the planning square plus the overhang boxes beyond its edge.
CLIP_REGION = unary_union([box(*window) for window in WINDOWS])


def clipped_lines(points):
    if len(points) < 2 or not touches_square(points):
        return
    line = LineString(list(map(project, points)))
    for piece in getattr(line.intersection(CLIP_REGION), "geoms", (line.intersection(CLIP_REGION),)):
        if piece.geom_type != "LineString" or piece.is_empty:
            continue
        clipped = [whole(p) for p in piece.coords]
        deduped = [clipped[0]]
        for point in clipped[1:]:
            if point != deduped[-1]:
                deduped.append(point)
        if len(deduped) > 1:
            yield deduped


def clip_ring(points):
    if len(points) < 4 or not touches_square(points):
        return []
    ring = list(map(project, points[:-1]))
    for axis, edge, direction in ((0, 0, 1), (0, SIDE, -1), (1, 0, 1), (1, SIDE, -1)):
        if not ring:
            return []
        inside = lambda p: direction * (p[axis] - edge) >= 0
        result = []
        for previous, current in zip([ring[-1], *ring[:-1]], ring):
            if inside(previous) != inside(current):
                ratio = (edge - previous[axis]) / (current[axis] - previous[axis])
                other = 1 - axis
                value = previous[other] + ratio * (current[other] - previous[other])
                result.append((edge, value) if axis == 0 else (value, edge))
            if inside(current):
                result.append(current)
        ring = result
    if len(ring) < 3:
        return []
    rounded = list(map(whole, ring))
    return [*rounded, rounded[0]]


def perimeter(point):
    """Arc position of a boundary point along the union of the square and its overhang boxes."""
    return BOUNDARY.project(Point(point))


# The boundary the coast closes along: the square with every overhang box stitched on.
BOUNDARY = unary_union([box(*window) for window in WINDOWS]).exterior


def coast_land(coastline):
    # Two domains close separately. The square's own coastline closes along the square boundary exactly as it
    # always did. The overhang box (the fort headland and the first kilometre of Ipanema) hangs off the square's
    # south-west edge: every box chain closes along that old edge, so the ring holds only the land inland of the
    # coast and the ocean pockets beyond it stay water.
    old_edge = OVERHANGS[0]
    square_only, box_pieces = [], []
    for line in coastline:
        piece, pieces_in_box = [line[0]], []
        in_box = old_edge[0] <= line[0][0] <= old_edge[2] and line[0][1] <= 0
        for prev, cur in zip(line, line[1:]):
            crosses = (prev[1] > 0) != (cur[1] > 0) and old_edge[0] <= (prev[0] + cur[0]) / 2 <= old_edge[2]
            if crosses:
                t = prev[1] / (prev[1] - cur[1])
                cut = (round(prev[0] + (cur[0] - prev[0]) * t), 0)
                piece.append(cut)
                (box_pieces if in_box else square_only).append(piece)
                piece = [cut]
                in_box = not in_box
                continue
            piece.append(cur)
        if len(piece) > 1:
            (box_pieces if in_box else square_only).append(piece)
        else:
            pass

    def land_of(domain_lines, boundary, perimeter_of):
        remaining = {line[0]: line for line in domain_lines}
        incoming = {line[-1] for line in remaining.values()}
        starts = [key for key in remaining if key not in incoming]
        rings, chains = [], {}
        while remaining:
            start = starts.pop() if starts else next(iter(remaining))
            line = list(remaining.pop(start))
            while line[-1] in remaining:
                line.extend(remaining.pop(line[-1])[1:])
            if start == line[-1]:
                rings.append(line)
            else:
                chains[start] = line
        total = boundary.length
        while chains:
            start = next(iter(chains))
            ring, current = [], start
            while True:
                chain = chains.pop(current)
                ring.extend(chain)
                end_order = perimeter_of(chain[-1])
                next_point = min([*chains, start], key=lambda p: (perimeter_of(p) - end_order) % total)
                distance = (perimeter_of(next_point) - end_order) % total
                if distance > 0.5:
                    finish = end_order + distance
                    if finish <= total:
                        ring.extend(substring(boundary, end_order, finish).coords[:-1])
                    else:
                        head = substring(boundary, end_order, total)
                        tail = substring(boundary, 0, finish - total)
                        ring.extend([*head.coords[:-1], *tail.coords[:-1]])
                if next_point == start:
                    ring.append(start)
                    break
                current = next_point
            rings.append(ring)
        return [ring for ring in rings if Polygon(ring).area > 50000 or True]
        # slivers that fail to close stay out below
    out = []
    # The boundary ring walks in the perimeter function's own order, so arc distances agree with perimeters.
    square_boundary = LineString([(0, 0), (SIDE, 0), (SIDE, SIDE), (0, SIDE), (0, 0)])
    square_perimeter = lambda point: (
        point[0] if point[1] == 0 else SIDE + point[1] if point[0] == SIDE else
        3 * SIDE - point[0] if point[1] == SIDE else 4 * SIDE - point[1])
    out.extend(land_of(square_only, square_boundary, square_perimeter))
    # Box chains: each end sits either on the old edge or on one of the box's outer edges. Close every chain by
    # rising to the old edge at each end and running straight along it, which hugs the land side.
    x0, _, x1, _ = old_edge
    for chain in box_pieces:
        (ax, ay), (bx, by) = chain[0], chain[-1]
        out.append([*chain, (bx, 0), (ax, 0), chain[0]])
    # Self-touching slivers from coastline doublings back are not land; keep real rings only.
    from shapely.geometry import Polygon as _P
    return [ring for ring in out if _P(ring).is_valid or _P(ring).area > 50000]
def build_roads(directory):
    roads = {"major": [], "connector": [], "street": [], "path": []}
    graph = defaultdict(dict)
    used_ids = set()
    for name in ("rio-osm-roads", "rio-regional-arteries"):
        for feature in features(directory, name):
            props = feature["properties"]
            highway = props.get("highway", "")
            if highway in ("proposed", "construction", "abandoned", "raceway", "corridor", "elevator") or not highway:
                continue
            identifier = feature.get("id") or props.get("osmid") or props.get("osmId")
            if identifier in used_ids:
                continue
            used_ids.add(identifier)
            core_kind = highway.removesuffix("_link")
            if core_kind in ("motorway", "trunk", "primary"):
                kind = "major"
            elif core_kind in ("secondary", "tertiary"):
                kind = "connector"
            elif core_kind in ("footway", "path", "cycleway", "steps", "pedestrian", "bridleway"):
                kind = "path"
            else:
                kind = "street"
            for line in clipped_lines(feature["geometry"]["coordinates"]):
                roads[kind].append(line)
                if kind == "path" or props.get("access") in ("no", "private"):
                    continue
                for start, end in zip(line, line[1:]):
                    distance = hypot(end[0] - start[0], end[1] - start[1])
                    graph[start][end] = distance
                    graph[end][start] = distance
    return roads, graph


def route_path(graph, waypoints):
    def nearest(point):
        return min(graph, key=lambda vertex: (vertex[0] - point[0]) ** 2 + (vertex[1] - point[1]) ** 2)

    def find(start, end):
        queue = [(0, start)]
        distances = {start: 0}
        previous = {}
        while queue:
            distance, current = heapq.heappop(queue)
            if current == end:
                path = [end]
                while path[-1] != start:
                    path.append(previous[path[-1]])
                return path[::-1]
            if distance != distances[current]:
                continue
            for neighbor, cost in graph[current].items():
                trial = distance + cost
                if trial < distances.get(neighbor, float("inf")):
                    distances[neighbor] = trial
                    previous[neighbor] = current
                    heapq.heappush(queue, (trial, neighbor))
        raise ValueError(f"No connected road trace between {start} and {end}")

    path = []
    points = list(map(nearest, waypoints))
    for start, end in zip(points, points[1:]):
        segment = find(start, end)
        path.extend(segment if not path else segment[1:])
    length = round(sum(hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(path, path[1:])))
    return {"path": path, "lengthMetres": length}


def build_areas(directory):
    cover = {"water": [], "green": []}
    for name in ("southeast-landcover", "southeast-landcover-areas"):
        for feature in features(directory, name):
            props = feature["properties"]
            water = props.get("natural") == "water" or props.get("landuse") == "reservoir"
            green = (props.get("natural") in ("wood", "scrub", "grassland")
                     or props.get("landuse") in ("forest", "grass")
                     or props.get("leisure") in ("park", "nature_reserve"))
            if not water and not green:
                continue
            geometry = feature["geometry"]
            if geometry["type"] not in ("Polygon", "MultiPolygon"):
                continue
            polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
            for polygon in polygons:
                exterior = clip_ring(polygon[0])
                if not exterior:
                    continue
                area = abs(sum(x1 * y2 - x2 * y1 for (x1,y1), (x2,y2) in zip(exterior, exterior[1:]))) / 2
                if area < (1000 if water else 8000):
                    continue
                holes = [hole for hole in map(clip_ring, polygon[1:]) if hole]
                cover["water" if water else "green"].append([exterior, *holes])
    return cover


def main():
    if len(argv) != 2:
        raise SystemExit("Usage: python3 build-rio-atlas.py SOURCE_DIRECTORY")
    directory = Path(argv[1]).expanduser()
    coast = [
        line
        for feature in features(directory, "southeast-coastline")
        for line in clipped_lines(feature["geometry"]["coordinates"])
    ]
    roads, graph = build_roads(directory)
    locations = {item["id"]: whole(project(item["coordinates"])) for item in REGION["locations"]}
    routes = {
        item["id"]: route_path(graph, [locations[station] for station in item["via"]])
        for item in REGION["routes"]
    }
    areas = build_areas(directory)
    data = {
        "license": "ODbL-1.0",
        "licenseUrl": "https://opendatacommons.org/licenses/odbl/1-0/",
        "projection": PROJECTION,
        "attribution": "© OpenStreetMap contributors / Geofabrik",
        "sourceChecksums": SOURCES,
        "land": coast_land(coast),
        "coast": coast,
        "areas": areas,
        "roads": roads,
        "routes": routes,
    }
    output = ROOT / "rio-atlas-osm.json"
    output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{output.name}: {output.stat().st_size:,} bytes")
    print(f"{sum(len(lines) for lines in roads.values()):,} road paths, {len(coast)} coastline paths, {len(data['land'])} land rings")
    for key, route in routes.items():
        print(f"{key}: {route['lengthMetres']:,} m, {len(route['path'])} vertices")


if __name__ == "__main__":
    main()
