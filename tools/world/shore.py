"""Bake a signed coastal distance and shore normal from the sourced rotated Rio atlas.
Run with uv run --with pillow --with numpy --with scipy tools/world/shore.py.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter

root = Path(__file__).resolve().parents[2]
atlas = json.loads((root / 'src/content/geography/rio-atlas-osm.json').read_text())
n = 2048
spacing = 9300 / n
# The coast is drawn four times finer than the baked texel and the result is lightly smoothed. A one-texel
# raster of the coast puts a 2 m staircase in the distance, and the wave direction then jumps between
# neighbouring texels, which breaks every crest into short ragged pieces.
fine = 4
land = Image.new('L', (n * fine, n * fine))
shore = Image.new('L', (n * fine, n * fine), 255)
def pixels(points):
    return [(round(x / spacing * fine - .5), round(y / spacing * fine - .5)) for x, y in points]
for ring in atlas['land']:
    ImageDraw.Draw(land).polygon(pixels(ring), fill=255)
for line in atlas['coast']:
    ImageDraw.Draw(shore).line(pixels(line), fill=0, width=1)
# Distances follow the real coastline only. The diagonal map boundary is never a beach.
dist = distance_transform_edt(np.asarray(shore)) * (spacing / fine)
dist *= np.where(np.asarray(land) > 0, -1, 1)
# A baked texel centre sits between the two middle fine pixels of its 4 x 4 block.
dist = dist.reshape(n, fine, n, fine)[:, 1:3, :, 1:3].mean(axis=(1, 3))
dist = gaussian_filter(dist, 1.5)
encoded = np.rint((np.clip(dist, -2048, 2047.9375) + 2048) * 16).astype('uint16')
packed = np.stack([encoded // 256, encoded % 256, np.zeros_like(encoded)], axis=-1)
out = root / 'src/world/data/shore.png'
Image.fromarray(packed.astype('uint8')).save(out, optimize=True)
print(out, out.stat().st_size)
