"""Render the launch atlas with Pillow and NumPy. Shading depicts land cover."""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src/content/geography"
osm = json.loads((DATA / "rio-atlas-osm.json").read_text())
region = json.loads((DATA / "rio-atlas-region.json").read_text())
W, H = 1800, 1440
scale = W / osm["projection"]["sideMetres"]
# Retain the atlas bearing so the coastal corridor spans the composition.
def point(p):
    return (round(p[0] * scale), round(H / 2 - (p[1] - 4700) * scale))

def line(draw, path, color, width):
    draw.line([point(p) for p in path], fill=color, width=width, joint="curve")

def polygon(draw, ring, color):
    draw.polygon([point(p) for p in ring], fill=color)

land = Image.new("L", (W, H))
ld = ImageDraw.Draw(land)
for ring in osm["land"]:
    polygon(ld, ring, 255)
green = Image.new("L", (W, H))
for name, mask, fill in [("water", land, 0), ("green", green, 255)]:
    draw = ImageDraw.Draw(mask)
    for outer, *holes in osm["areas"][name]:
        polygon(draw, outer, fill)
        for hole in holes:
            polygon(draw, hole, 255 - fill)

rng = np.random.default_rng(1800)
def grain(size):
    noise = rng.integers(0, 256, size=size, dtype=np.uint8)
    return np.asarray(Image.fromarray(noise).resize((W, H), Image.Resampling.BICUBIC), dtype=np.float32) / 255 - .5

ground = np.asarray(land) / 255
trees = np.asarray(green) / 255 * ground
near_shore = np.asarray(land.filter(ImageFilter.GaussianBlur(28))) / 255
texture = grain((25, 37)) * 12 + grain((110, 95)) * 5 + grain((H, W)) * 4
canopy = trees * (grain((70, 55)) * 19 + grain((340, 260)) * 10)
channels = []
for sea, town, forest, shore in [(19, 56, 34, 16), (48, 65, 65, 24), (51, 56, 46, 18)]:
    values = sea + ground * (town - sea) + trees * (forest - town)
    channels.append(np.clip(values + (1-ground)*near_shore*shore + texture * (.3 + .7 * ground) + canopy, 0, 255))
im = Image.fromarray(np.stack(channels, axis=-1).astype(np.uint8))
d = ImageDraw.Draw(im)
for path in osm["coast"]:
    line(d, path, (130, 149, 124), 2)
for kind, ink, width in [
    ("path", (66, 81, 65), 1), ("street", (95, 103, 87), 1),
    ("connector", (123, 125, 101), 2), ("major", (153, 145, 112), 3),
]:
    for path in osm["roads"][kind]:
        line(d, path, ink, width)
for key in ["marina-corridor", "airport-corridor", "copa-loop"]:
    line(d, osm["routes"][key]["path"], (193, 153, 99), 3)

def font(size):
    for name in ("DejaVuSans.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default(size=size)

def label(x, y, title, size, color):
    d.text((x, y), title, font=font(size), fill=color, stroke_width=2, stroke_fill=(30, 47, 41), anchor="lm")

projection = region["projection"]
axis = math.radians(projection["xAxisDegrees"])
def marker_position(lon, lat):
    east, north = [(v-o)*s for v, o, s in zip((lon, lat), projection["origin"], projection["metresPerDegree"])]
    x, y = projection["originInSquare"]
    return point((x+east*math.cos(axis)+north*math.sin(axis), y-east*math.sin(axis)+north*math.cos(axis)))

names = {"christ": "Corcovado", "copa": "COPACABANA", "marina": "Marina da Glória",
         "airport": "Santos Dumont", "botafogo": "Botafogo", "paodeacucar": "Pão de Açúcar"}
for place in region["locations"]:
    key = place["id"]
    if key not in names:
        continue
    x, y = marker_position(*place["coordinates"])
    d.ellipse((x-6, y-6, x+6, y+6), fill="#e6b978", outline="#263f36", width=2)
    label(x+13, y, names[key], 29 if key == "copa" else 22, "#f0e3bc")
# North projects diagonally toward the top left in this atlas.
cx, cy = W - 80, 110
nx, ny = math.sin(axis), -math.cos(axis)
d.line((cx-nx*18, cy-ny*18, cx+nx*24, cy+ny*24), fill="#e1d6b9", width=3)
tip = (cx+nx*29, cy+ny*29)
d.polygon([tip, (cx+nx*12-ny*5, cy+ny*12+nx*5), (cx+nx*12+ny*5, cy+ny*12-nx*5)], fill="#e1d6b9")
label(cx+nx*47-6, cy+ny*47, "N", 18, "#e1d6b9")
label(W-490, H-32, "© OpenStreetMap contributors · Geofabrik · ODbL 1.0", 17, "#e1d6b9")
im.save(ROOT / "blog/media/rio-overview.jpg", quality=91, optimize=True)
