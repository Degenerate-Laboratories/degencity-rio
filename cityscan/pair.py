"""Render one district from open data in the Mini World camera, beside the Mini World capture of the same ground.

Open inputs: game footprints and heights (OSM, IPP Edificações 2013) and the IPP 2024 true-orthophoto (CC BY 4.0).
Look target: Mini World rio_niteroi2x tiles. Reference only: they stay in refs/ and never ship.
"""
import io
import json
import math
import sys
import urllib.error
import urllib.parse
import urllib.request
import zlib
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "src/world/data"
IPP = "https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer/exportImage"
MINIWORLD = "https://miniworld.marceloeduardo.com/site_maps/tiles/rio_niteroi2x/map_files/17/"

# Mini World rio_niteroi2x/map.json: anchor, tilt, scale, heading and canvas origin in screen px.
LAT0, LON0, ELEV, PPM, MW_AZ, MW_ORIGIN = -22.924, -43.1635, 45.0, 8.0, -25.0, (-64 * 1024, -50 * 1024)
SIZE = 2048          # output frame, px
PAD = 640            # extra rows below the frame so tall buildings standing in front still reach into it
FLOOR = 3.1          # metres per storey, for the window bands on walls
FALLBACK_HEIGHT = 12.0

_s = math.sin(math.radians(LAT0))
_rn = 6378137 / math.sqrt(1 - 6.69437999014e-3 * _s * _s)
KE = math.radians(1) * _rn * math.cos(math.radians(LAT0))                       # metres per degree of longitude
KN = math.radians(1) * _rn * (1 - 6.69437999014e-3) / (1 - 6.69437999014e-3 * _s * _s)  # metres per degree of latitude
SE, CE = math.sin(math.radians(ELEV)), math.cos(math.radians(ELEV))


def enu(lat, lon):
    return (lon - LON0) * KE, (lat - LAT0) * KN


class Camera:
    """Orthographic oblique camera. Screen x runs along R on the ground, screen up along F and height."""

    def __init__(self, az):
        t = math.radians(az)
        self.R, self.F = (math.cos(t), math.sin(t)), (-math.sin(t), math.cos(t))

    def screen(self, e, n, h=0.0):
        return PPM * (e * self.R[0] + n * self.R[1]), -PPM * ((e * self.F[0] + n * self.F[1]) * SE + h * CE)

    def ground(self, x, y):
        a, b = x / PPM, -y / (PPM * SE)
        return a * self.R[0] + b * self.F[0], a * self.R[1] + b * self.F[1]


def fetch(url, cache):
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(request, timeout=120) as reply:
            cache.write_bytes(reply.read())
    return cache.read_bytes()


def orthophoto(name, west, south, east, north, res=0.15):
    """IPP mosaic for a lon/lat box. Returns the image and the box the server actually served."""
    step = res / KN  # degrees per pixel, north-south
    query = urllib.parse.urlencode({
        "bbox": f"{west},{south},{east},{north}", "bboxSR": 4326, "imageSR": 4326,
        "size": f"{round((east - west) / step)},{round((north - south) / step)}", "format": "jpg", "f": "json"})
    name = f"{name}_{zlib.crc32(query.encode()):08x}"  # one cache entry per requested box
    meta = json.loads(fetch(f"{IPP}?{query}", HERE / f"refs/ipp/{name}.json"))
    image = Image.open(io.BytesIO(fetch(meta["href"], HERE / f"refs/ipp/{name}.jpg"))).convert("RGB")
    box = meta["extent"]
    return image, (box["xmin"], box["ymin"], box["xmax"], box["ymax"])


def buildings(district):
    """Footprints as ENU rings with a height in metres."""
    d = json.loads((DATA / "districts.json").read_text())[district]
    lon, lat = d["origin"]
    east, north = 111320 * math.cos(math.radians(lat)), 110760  # the district compiler's metre grid
    surveyed = {row[0]: row[1] / 10 for row in json.loads((DATA / "frontage-plans.json").read_text())["@" + district]}
    out = []
    for b in d["buildings"]:
        height = b["height"] or surveyed.get(int(b["id"].split("/")[1])) or FALLBACK_HEIGHT
        out.append((height, [[enu(lat - z / north, lon + x / east) for x, z in ring] for ring in b["rings"]]))
    points = [p for _, rings in out for p in rings[0]]
    return (sum(e for e, _ in points) / len(points), sum(n for _, n in points) / len(points)), out  # frame on the built area


def render(az, centre, rows, name):
    cam = Camera(az)
    cx, cy = cam.screen(*centre)
    x0, y0, height = round(cx - SIZE / 2), round(cy - SIZE / 2), SIZE + PAD
    corners = [cam.ground(x0 + i, y0 + j) for i in (0, SIZE) for j in (0, height)]
    west, east = (min(e for e, _ in corners) - 5) / KE + LON0, (max(e for e, _ in corners) + 5) / KE + LON0
    south, north = (min(n for _, n in corners) - 5) / KN + LAT0, (max(n for _, n in corners) + 5) / KN + LAT0
    photo, (west, south, east, north) = orthophoto(f"{name}_az{az:g}", west, south, east, north)
    px, py = photo.width / (east - west) / KE, photo.height / (north - south) / KN  # photo pixels per metre
    e0, n0 = cam.ground(x0, y0)
    # Output pixel -> photo pixel is affine because both the camera and the photo are linear in E and N.
    flat = photo.transform((SIZE, height), Image.AFFINE, (
        px * cam.R[0] / PPM, -px * cam.F[0] / (PPM * SE), px * (e0 - (west - LON0) * KE),
        -py * cam.R[1] / PPM, py * cam.F[1] / (PPM * SE), py * ((north - LAT0) * KN - n0)), Image.BICUBIC)
    frame = flat.copy()
    draw = ImageDraw.Draw(frame)
    depth = lambda row: -sum(e * cam.F[0] + n * cam.F[1] for e, n in row[1][0]) / len(row[1][0])
    for h, rings in sorted(rows, key=depth):  # far to near
        lift = h * CE * PPM
        pts = [[(x - x0, y - y0) for x, y in (cam.screen(e, n) for e, n in ring)] for ring in rings]
        outer, ring = pts[0], rings[0]
        xs, ys = [p[0] for p in outer], [p[1] for p in outer]
        if max(xs) < 0 or min(xs) > SIZE or max(ys) < 0 or min(ys) - lift > height:
            continue
        box = (max(0, math.floor(min(xs))), max(0, math.floor(min(ys))), min(SIZE, math.ceil(max(xs))), min(height, math.ceil(max(ys))))
        if box[2] <= box[0] or box[3] <= box[1]:
            continue
        roof = flat.crop(box)
        tone = roof.resize((1, 1), Image.BOX).getpixel((0, 0))
        wall = tuple((c + 2 * k) // 3 for c, k in zip(tone, (222, 208, 188)))  # roof tone pulled toward warm plaster
        turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) > 0 else -1
        for i, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
            nx, ny = (b[1] - a[1]) * turn, (a[0] - b[0]) * turn  # outward normal on the ground
            if nx * cam.F[0] + ny * cam.F[1] >= 0:
                continue  # faces away from the camera
            lit = 1.0 if nx * cam.R[0] + ny * cam.R[1] > 0 else 0.78
            p, q = outer[i], outer[(i + 1) % len(outer)]
            draw.polygon([p, q, (q[0], q[1] - lift), (p[0], p[1] - lift)], fill=tuple(int(c * lit) for c in wall))
            for k in range(1, int(h / FLOOR)):  # one darker band per storey reads as a window row
                rise = (k * FLOOR + 1.2) * CE * PPM
                draw.line([(p[0], p[1] - rise), (q[0], q[1] - rise)], fill=tuple(int(c * lit * .8) for c in wall), width=3)
        mask = Image.new("L", (box[2] - box[0], box[3] - box[1]), 0)
        cut = ImageDraw.Draw(mask)
        for k, poly in enumerate(pts):
            cut.polygon([(x - box[0], y - box[1]) for x, y in poly], fill=0 if k else 255)
        frame.paste(roof, (box[0], round(box[1] - lift)), mask)
    return frame.crop((0, 0, SIZE, SIZE)), (x0, y0)


def miniworld(x0, y0):
    ox, oy = x0 - MW_ORIGIN[0], y0 - MW_ORIGIN[1]
    out = Image.new("RGB", (SIZE, SIZE))
    for col in range(ox // 1024, (ox + SIZE - 1) // 1024 + 1):
        for row in range(oy // 1024, (oy + SIZE - 1) // 1024 + 1):
            try:
                tile = Image.open(io.BytesIO(fetch(f"{MINIWORLD}{col}_{row}.webp", HERE / f"refs/miniworld/17_{col}_{row}.webp")))
            except urllib.error.HTTPError:
                continue  # Mini World publishes no tile for open water
            out.paste(tile, (col * 1024 - ox, row * 1024 - oy))
    return out


def main(district="copa"):
    # Self-check against Mini World's own places.json: Arcos da Lapa sits at (24596, 24505) on the 4 px/m canvas.
    x, y = Camera(MW_AZ).screen(*enu(-22.913034, -43.179956))
    assert abs(x - MW_ORIGIN[0] - 2 * 24596) < 3 and abs(y - MW_ORIGIN[1] - 2 * 24505) < 3, "camera does not match Mini World"
    centre, rows = buildings(district)
    out = HERE / "out"
    out.mkdir(exist_ok=True)
    ours, origin = render(MW_AZ, centre, rows, district)
    target = miniworld(*origin)
    turned, _ = render(MW_AZ + 90, centre, rows, district)
    ours.save(out / f"{district}_open_az{MW_AZ:g}.jpg", quality=90)
    turned.save(out / f"{district}_open_az{MW_AZ + 90:g}.jpg", quality=90)
    target.save(out / f"{district}_miniworld.jpg", quality=90)
    board = Image.new("RGB", (SIZE * 2, SIZE))
    board.paste(ours, (0, 0))
    board.paste(target, (SIZE, 0))
    board.resize((SIZE, SIZE // 2), Image.LANCZOS).save(out / f"{district}_board.jpg", quality=88)
    print(f"{district}: {len(rows)} buildings, frames in {out}")


if __name__ == "__main__":
    main(*sys.argv[1:])
