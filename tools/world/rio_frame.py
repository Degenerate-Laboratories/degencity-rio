"""OSM WGS84 to the local metre frame shared by world compilers."""
import json
import math
from pathlib import Path

import numpy as np
import osmium

ROOT = Path(__file__).resolve().parents[2]
DISTRICTS = json.loads((ROOT / "src/world/data/districts.json").read_text())
ORIGIN = DISTRICTS["lapa"]["origin"]
EAST = 111320 * math.cos(math.radians(ORIGIN[1]))
NORTH = 110760


def project(lon, lat):
    return (lon - ORIGIN[0]) * EAST, (ORIGIN[1] - lat) * NORTH


def read_locations(path, index, bounds):
    minx, minz, maxx, maxz = bounds
    west = int((ORIGIN[0] + minx / EAST) * 1e7)
    east = int((ORIGIN[0] + maxx / EAST) * 1e7)
    south = int((ORIGIN[1] - maxz / NORTH) * 1e7)
    north = int((ORIGIN[1] - minz / NORTH) * 1e7)
    coords = {}
    if index is None:
        for node in osmium.FileProcessor(str(path), osmium.osm.NODE):
            point = node.location
            if west <= point.x <= east and south <= point.y <= north:
                coords[node.id] = project(point.lon, point.lat)
        return coords
    # libosmium sparse node-location indices contain integer lon/lat at 1e-7 degree.
    records = np.memmap(index, mode="r", dtype=[("id","<u8"), ("x","<i4"), ("y","<i4")])
    for start in range(0, len(records), 2_000_000):
        part = records[start:start + 2_000_000]
        hits = part[(part["x"] >= west) & (part["x"] <= east) &
                    (part["y"] >= south) & (part["y"] <= north)]
        coords.update((i, project(x / 1e7, y / 1e7)) for i, x, y in hits.tolist())
    return coords
