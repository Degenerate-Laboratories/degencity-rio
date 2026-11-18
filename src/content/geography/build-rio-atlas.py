#!/usr/bin/env python3
"""Build the review-only OpenStreetMap extract from the recorded source snapshots."""

import gzip
import hashlib
import heapq
import json
from collections import defaultdict
from math import cos, hypot, radians, sin
from pathlib import Path
from sys import argv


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
    minimum_lon, minimum_lat, maximum_lon, maximum_lat = WGS_BOUNDS
    longitudes, latitudes = zip(*points)
    return (
        max(longitudes) >= minimum_lon and min(longitudes) <= maximum_lon
        and max(latitudes) >= minimum_lat and min(latitudes) <= maximum_lat
    )


def whole(point):
    x, y = point
    return round(x), round(y)


def clip_segment(start, end):
    x, y = start
    dx, dy = end[0] - x, end[1] - y
    low, high = 0, 1
    for direction, edge in ((-dx, x), (dx, SIDE - x), (-dy, y), (dy, SIDE - y)):
        if not direction:
            if edge < 0:
                return None
            continue
        ratio = edge / direction
        if direction < 0:
            low = max(low, ratio)
        else:
            high = min(high, ratio)
        if low > high:
            return None
    return whole((x + low * dx, y + low * dy)), whole((x + high * dx, y + high * dy))


def clipped_lines(points):
    if len(points) < 2 or not touches_square(points):
        return
    projected = list(map(project, points))
    line = []
    for start, end in zip(projected, projected[1:]):
        clipped = clip_segment(start, end)
        if not clipped:
            if len(line) > 1:
                yield line
            line = []
            continue
        first, last = clipped
        if not line or line[-1] != first:
            if len(line) > 1:
                yield line
            line = [first]
        if last != line[-1]:
            line.append(last)
    if len(line) > 1:
        yield line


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
    x, y = point
    if y == 0:
        return x
    if x == SIDE:
        return SIDE + y
    if y == SIDE:
        return 3 * SIDE - x
    if x == 0:
        return 4 * SIDE - y
    raise ValueError(f"Unjoined coastline at {point}")


def coast_land(coastline):
    # OpenStreetMap coastlines are oriented with land to the left.
    remaining = {line[0]: line for line in coastline}
    incoming = {line[-1] for line in remaining.values()}
    starts = [key for key in remaining if key not in incoming]
    rings = []
    chains = {}
    while remaining:
        start = starts.pop() if starts else next(iter(remaining))
        line = list(remaining.pop(start))
        while line[-1] in remaining:
            line.extend(remaining.pop(line[-1])[1:])
        if start == line[-1]:
            rings.append(line)
        else:
            chains[start] = line
    while chains:
        start = next(iter(chains))
        ring = []
        current = start
        while True:
            chain = chains.pop(current)
            ring.extend(chain)
            end_order = perimeter(chain[-1])
            next_point = min([*chains, start], key=lambda p: (perimeter(p) - end_order) % (4 * SIDE))
            distance = (perimeter(next_point) - end_order) % (4 * SIDE)
            corners = sorted(CORNERS, key=lambda p: (perimeter(p) - end_order) % (4 * SIDE))
            ring.extend(p for p in corners if 0 < (perimeter(p) - end_order) % (4 * SIDE) < distance)
            if next_point == start:
                ring.append(start)
                break
            current = next_point
        rings.append(ring)
    return rings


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
