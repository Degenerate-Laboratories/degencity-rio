"""Measure our atlas coastline against the true waterline around the Copacabana fort headland.

The fort and the Arpoador shore between Copacabana and Ipanema are military land, so the geo maps trace it
crudely. The IPP 2024 orthophoto (CC BY 4.0, licensed for derived data) shows the real waterline. This walks
transects across our coast polyline, finds the water in the photo, and reports where our line is wrong.
Output: per-transect deviation metres, for fixing the atlas polyline. UV_CACHE_DIR points at a scratch dir.
"""
import io
import json
import math
import sys
import urllib.parse
import zlib
from pathlib import Path

from PIL import Image

import pair  # camera maths, IPP fetch cache and licences live there

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "src/world/data"
LAT0, LON0 = -22.9152505, -43.1790429
KE = 111320 * math.cos(math.radians(LAT0))


def to_world(p):  # atlas square -> game metres, same maths as compile-region.py
    proj = json.loads((HERE.parent / "src/content/geography/rio-atlas-region.json").read_text())["projection"]
    x = p[0] - proj["originInSquare"][0]
    y = p[1] - proj["originInSquare"][1]
    ang = math.radians(proj["xAxisDegrees"])
    c, s = math.cos(ang), math.sin(ang)
    lon = proj["origin"][0] + (x * c - y * s) / proj["metresPerDegree"][0]
    lat = proj["origin"][1] + (x * s + y * c) / proj["metresPerDegree"][1]
    return (lon - LON0) * KE, (LAT0 - lat) * 110760


def is_sea(pixel):
    """Sea: blue/cyan hue with the green channel clearly below blue, and not pale foam."""
    r, g, b = pixel[:3]
    if b < 60:
        return False
    return b > g + 8 and b > r + 20 and (r + g + b) < 480


def main():
    atlas = json.loads((HERE.parent / "src/content/geography/rio-atlas-osm.json").read_text())
    # The fort headland chain: west face (32), south face (20), east shore to Arpoador (31), tip arc (30).
    lines = {i: [to_world(p) for p in atlas["coast"][i]] for i in (20, 31)}
    box = (-1120, 7550, -380, 8180)  # west, south, east, north in world metres
    west, south, east, north = box
    # Fetch one orthophoto for the headland at 0.3 m per pixel.
    step = 0.3 / KN_M
    west_lon = LON0 + west / KE
    east_lon = LON0 + east / KE
    south_lat = LAT0 - north / 110760
    north_lat = LAT0 - south / 110760
    name = "fort_headland"
    query = urllib.parse.urlencode({
        "bbox": f"{west_lon},{south_lat},{east_lon},{north_lat}", "bboxSR": 4326, "imageSR": 4326,
        "size": f"{round((east_lon - west_lon) / step)},{round((north_lat - south_lat) / step)}", "format": "jpg", "f": "json"})
    meta = json.loads(pair.fetch(f"{pair.IPP}?{query}", HERE / f"refs/ipp/{name}.json"))
    photo = Image.open(io.BytesIO(pair.fetch(meta["href"], HERE / f"refs/ipp/{name}.jpg"))).convert("RGB")
    ext = meta["extent"]
    pw = photo.width / (ext["xmax"] - ext["xmin"]) / KE          # photo px per metre east
    ph = photo.height / (ext["ymax"] - ext["ymin"]) / 110760      # photo px per metre north
    def photo_px(wx, wz):
        lon = LON0 + wx / KE
        lat = LAT0 - wz / 110760
        return (lon - ext["xmin"]) * KE * pw, (ext["ymax"] - lat) * 110760 * ph

    def sea_at(wx, wz):
        x, y = photo_px(wx, wz)
        if not (0 <= x < photo.width and 0 <= y < photo.height):
            return None
        return is_sea(photo.getpixel((int(x), int(y))))

    print("transects along our coast, sea-side offset of the true waterline (+ = sea is further out than ours):")
    for index, line in lines.items():
        # coastline direction and the sea side: the open ocean lies south-east of the headland chain
        for i in range(6, len(line) - 6, 8):
            a, b = line[i - 1], line[i + 1]
            dx, dz = b[0] - a[0], b[1] - a[1]
            length = math.hypot(dx, dz) or 1
            nx, nz = dz / length, -dx / length           # right-hand normal
            # the sea side is the one whose 60 m probe reads sea
            sea_side = 1 if sea_at(line[i][0] + nx * 60, line[i][1] + nz * 60) else -1
            found = None
            for d in range(0, 90):
                px = line[i][0] + sea_side * nx * d
                pz = line[i][1] + sea_side * nz * d
                if sea_at(px, pz) and sea_at(px + sea_side * nx * 2, pz + sea_side * nz * 2) and sea_at(px + sea_side * nx * 4, pz + sea_side * nz * 4):
                    found = d
                    break
            verdict = "photo ends" if found is None else f"{sea_side * found:+d} m"
            print(f"  line {index} @ ({line[i][0]:.0f},{line[i][1]:.0f}) -> {verdict}")


KN_M = 110760


if __name__ == "__main__":
    main()
