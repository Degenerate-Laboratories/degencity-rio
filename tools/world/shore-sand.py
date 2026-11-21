"""Mark which stretches of the mapped coast are sand, read from the Sentinel-2 ground photo the game already ships.
Run with python3 -I tools/world/shore-sand.py (needs Pillow). Writes src/world/data/shore-sand.json: points on the
waterline, about 12 m apart, where the photo shows a beach behind them."""
import json, math
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2]
data = json.loads((root / 'src/world/data/regional.json').read_text())
left, top, right, bottom = json.loads((root / 'src/world/data/regional-landforms.json').read_text())['bounds']
photo = Image.open(root / 'src/world/data/regional-landscape.webp').convert('RGB')
W, H = photo.size
edges = [(a, b) for rings in data['water'] for ring in rings for a, b in zip(ring, ring[1:] + ring[:1]) if a[1] != b[1]]
rows = {}
for a, b in edges:
    for r in range(int(min(a[1], b[1]) // 32), int(max(a[1], b[1]) // 32) + 1):
        rows.setdefault(r, []).append((a, b))
def wet(x, z):
    inside = False
    for a, b in rows.get(int(z // 32), ()):
        if (a[1] > z) != (b[1] > z) and x < a[0] + (z - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
            inside = not inside
    return inside
def colour(x, z):
    return photo.getpixel((min(W - 1, max(0, int((x - left) / (right - left) * W))), min(H - 1, max(0, int((z - top) / (bottom - top) * H)))))
def sandy(rgb):
    r, g, b = rgb
    # Beach sand in the photo is pale and warm: bright, red over blue, little green cast.
    return r > 150 and r - b > 14 and g - b > 4 and r >= g
out = []
for line in data['coast']:
    for a, b in zip(line, line[1:]):
        length = math.dist(a, b)
        if not length: continue
        ux, uz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        for i in range(max(1, round(length / 12))):
            t = (i + .5) / max(1, round(length / 12))
            x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            side = next((s for s in (1, -1) if not wet(x - uz * 14 * s, z + ux * 14 * s)), 0)
            if not side: continue
            hits = sum(sandy(colour(x - uz * d * side, z + ux * d * side)) for d in (12, 22, 32))
            if hits >= 2: out.append([round(x), round(z)])
# A beach is a run of sand. Lone bright pixels are roofs and aprons.
out = [p for p in out if sum(math.dist(p, q) < 50 for q in out) >= 5]
(root / 'src/world/data/shore-sand.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
print(len(out), 'sandy waterline points')
