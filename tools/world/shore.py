"""Bake a signed coastal distance and shore normal from the sourced rotated Rio atlas.
Run with uv run --with pillow --with numpy --with scipy tools/world/shore.py.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt

root = Path(__file__).resolve().parents[2]
atlas = json.loads((root / 'src/content/geography/rio-atlas-osm.json').read_text())
n = 2048
spacing = 9300 / n
land = Image.new('L', (n, n))
shore = Image.new('L', (n, n), 255)
def pixels(points):
    return [(round(x / spacing - .5), round(y / spacing - .5)) for x, y in points]
for ring in atlas['land']:
    ImageDraw.Draw(land).polygon(pixels(ring), fill=255)
for line in atlas['coast']:
    ImageDraw.Draw(shore).line(pixels(line), fill=0, width=1)
# Distances follow the real coastline only. The diagonal map boundary is never a beach.
dist = distance_transform_edt(np.asarray(shore)) * spacing
dist *= np.where(np.asarray(land) > 0, -1, 1)
encoded = np.rint((np.clip(dist, -2048, 2047.9375) + 2048) * 16).astype('uint16')
packed = np.stack([encoded // 256, encoded % 256, np.zeros_like(encoded)], axis=-1)
out = root / 'src/world/data/shore.png'
Image.fromarray(packed.astype('uint8')).save(out, optimize=True)
print(out, out.stat().st_size)
