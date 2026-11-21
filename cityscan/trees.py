"""Read trees and roof colours for one district from the IPP 2024 aerial photo (CC BY 4.0) into src/world/data.

<district>-trees.json: rows of [x, z, crown radius] in the district's metre grid (x east, z south). Canopy inside
a building footprint is ignored, so roof gardens do not become street trees.
<district>-roofs.json: one RGB integer per building, in districts.json order.
"""
import colorsys
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))  # isolated mode (-I) leaves the script folder off the path
from pair import DATA, HERE, orthophoto  # noqa: E402

RES = 0.25    # metres per photo pixel
CELL = 6      # photo pixels per grid cell: 1.5 m
SPACING = 7   # metres between trees planted inside a continuous canopy


def main(district="copa"):
    d = json.loads((DATA / "districts.json").read_text())[district]
    lon, lat = d["origin"]
    extent = d["extent"]
    east, north = 111320 * math.cos(math.radians(lat)), 110760
    photo, (w, s, e, n) = orthophoto(f"{district}_trees", lon - extent / east, lat - extent / north,
                                     lon + extent / east, lat + extent / north, RES)
    px = lambda x, z: ((lon + x / east - w) / (e - w) * photo.width, (n - (lat - z / north)) / (n - s) * photo.height)
    rgb = np.asarray(photo, dtype=np.int16)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # Foliage in this mosaic is a mid-dark green: green leads red by about 15 (surf and shaded asphalt reach 8).
    # Shaded forest stays in: it is dark but still green.
    canopy = (g > r + 10) & (g > b + 10) & (g > 30) & (g < 190)
    roofs = Image.new("L", photo.size, 0)
    draw = ImageDraw.Draw(roofs)
    for building in d["buildings"]:
        draw.polygon([px(x, z) for x, z in building["rings"][0]], fill=255)
    canopy &= np.asarray(roofs) == 0
    tints = []
    for building in d["buildings"]:
        ring = [px(x, z) for x, z in building["rings"][0]]
        x0, y0 = (max(0, int(min(c[i] for c in ring))) for i in (0, 1))
        x1, y1 = (int(max(c[i] for c in ring)) + 1 for i in (0, 1))
        mask = Image.new("L", (max(1, x1 - x0), max(1, y1 - y0)), 0)
        ImageDraw.Draw(mask).polygon([(a - x0, c - y0) for a, c in ring], fill=255)
        inside = rgb[y0:y1, x0:x1][np.asarray(mask)[:rgb[y0:y1, x0:x1].shape[0], :rgb[y0:y1, x0:x1].shape[1]] > 0]
        mean = np.median(inside, axis=0) / 255 if len(inside) else np.array([.7, .68, .64])
        h, sat, v = colorsys.rgb_to_hsv(*mean)
        # The photo is hard noon light: lift shaded roofs and deepen colour so slab, tile and zinc stay distinct.
        red, green, blue = colorsys.hsv_to_rgb(h, min(1, sat * 1.35), .42 + .58 * v)
        tints.append(round(red * 255) << 16 | round(green * 255) << 8 | round(blue * 255))
    (DATA / f"{district}-roofs.json").write_text(json.dumps(tints, separators=(",", ":")) + "\n")
    rows, cols = canopy.shape[0] // CELL, canopy.shape[1] // CELL
    cover = canopy[:rows * CELL, :cols * CELL].reshape(rows, CELL, cols, CELL).mean(axis=(1, 3))
    solid = cover > 0.4
    seen = np.zeros_like(solid)
    cell = CELL * RES
    stride = round(SPACING / cell)
    # Forest: where a 24 m neighbourhood is at least a third canopy, plant a full grid. One large street tree does not qualify. Shade inside a forest
    # breaks the colour test into fragments, and a grid closes the canopy again.
    padded = np.pad(cover, 8, mode="edge")
    windows = np.lib.stride_tricks.sliding_window_view(padded, (16, 16))[:rows, :cols]
    wooded = windows.mean(axis=(2, 3)) > 0.34
    blocked = np.asarray(roofs.resize((cols, rows), Image.BOX)) > 60
    spots = [(y, x + (y // stride % 2) * (stride // 2), SPACING * .8) for y in range(0, rows, stride) for x in range(0, cols - stride, stride)]
    spots = [(y, x, r) for y, x, r in spots if wooded[y, x] and not blocked[y, x]]
    for j, i in zip(*np.nonzero(solid & ~wooded)):
        if seen[j, i]:
            continue
        stack, patch = [(j, i)], []
        seen[j, i] = True
        while stack:  # one connected patch of canopy outside the forest: a street or garden tree
            y, x = stack.pop()
            patch.append((y, x))
            for v, u in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= v < rows and 0 <= u < cols and solid[v, u] and not wooded[v, u] and not seen[v, u]:
                    seen[v, u] = True
                    stack.append((v, u))
        area = len(patch) * cell * cell
        if area >= 7:  # smaller than one crown is an umbrella, an awning or a parked car
            spots.append((sum(y for y, _ in patch) / len(patch), sum(x for _, x in patch) / len(patch), min(6.5, math.sqrt(area / math.pi))))
    trees = []
    for y, x, radius in spots:
        lon_t = w + (x + .5) * CELL / photo.width * (e - w)
        lat_t = n - (y + .5) * CELL / photo.height * (n - s)
        trees.append([round((lon_t - lon) * east, 1), round((lat - lat_t) * north, 1), round(radius, 1)])
    out = DATA / f"{district}-trees.json"
    out.write_text(json.dumps(trees, separators=(",", ":")) + "\n")
    check = photo.copy()
    mark = ImageDraw.Draw(check)
    for x, z, radius in trees:
        cx, cy = px(x, z)
        mark.ellipse([cx - radius / RES, cy - radius / RES, cx + radius / RES, cy + radius / RES], outline=(255, 40, 200), width=3)
    (HERE / "out").mkdir(exist_ok=True)
    check.save(HERE / f"out/{district}_trees_check.jpg", quality=85)
    print(f"{district}: {len(trees)} trees, {len(tints)} roof colours -> {DATA}")


if __name__ == "__main__":
    main(*sys.argv[1:])
