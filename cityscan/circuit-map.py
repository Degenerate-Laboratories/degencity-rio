"""Draw each planned circuit over the road network: python3 -I cityscan/circuit-map.py (after circuits.mjs)."""
import json, re
from pathlib import Path
from PIL import Image, ImageDraw
here = Path(__file__).resolve().parent
audit = json.loads((here / 'out/road-audit.json').read_text())
plans = json.loads((here / 'out/circuits.json').read_text())
source = (here.parent / 'src/world/circuits.ts').read_text()
for cid, plan in plans.items():
    pts = plan['points']
    via = json.loads(re.search(r'id:"%s".*?via:(\[\[.*?\]\])' % cid, source, re.S).group(1))
    xs = [p[0] for p in pts] + [v[0] for v in via]; zs = [p[1] for p in pts] + [v[1] for v in via]
    x0, x1, z0, z1 = min(xs) - 150, max(xs) + 150, min(zs) - 150, max(zs) + 150
    scale = min(1500 / (x1 - x0), 1500 / (z1 - z0))
    px = lambda x, z: ((x - x0) * scale, (z - z0) * scale)
    im = Image.new('RGB', (int((x1 - x0) * scale), int((z1 - z0) * scale)), (18, 24, 30)); d = ImageDraw.Draw(im)
    for line in audit['coast']: d.line([px(line[i], line[i + 1]) for i in range(0, len(line), 2)], fill=(60, 110, 160), width=2)
    for kind, flat in audit['roads']:
        major = kind in ('motorway', 'trunk', 'primary')
        d.line([px(flat[i], flat[i + 1]) for i in range(0, len(flat), 2)], fill=(120, 120, 112) if major else (62, 66, 68), width=3 if major else 1)
    d.line([px(p[0], p[1]) for p in pts] + ([px(pts[0][0], pts[0][1])] if plan['closed'] else []), fill=(255, 190, 40), width=3)
    for i in range(0, len(pts), 12):  # direction ticks
        a, b = pts[i], pts[(i + 1) % len(pts)]
        ax, az = px(a[0], a[1]); bx, bz = px(b[0], b[1]); dx, dz = bx - ax, bz - az; n = (dx * dx + dz * dz) ** .5 or 1
        d.polygon([(ax + dx / n * 9, az + dz / n * 9), (ax - dz / n * 4, az + dx / n * 4), (ax + dz / n * 4, az - dx / n * 4)], fill=(255, 240, 150))
    for i, v in enumerate(via):
        x, z = px(*v); d.ellipse([x - 6, z - 6, x + 6, z + 6], outline=(90, 230, 255), width=2); d.text((x + 9, z - 6), str(i), fill=(90, 230, 255))
    for gx in range(int(x0 // 500) * 500, int(x1), 500):
        x, _ = px(gx, z0); d.line([(x, 0), (x, 8)], fill=(200, 200, 200)); d.text((x + 2, 9), str(gx), fill=(150, 150, 150))
    for gz in range(int(z0 // 500) * 500, int(z1), 500):
        _, z = px(x0, gz); d.line([(0, z), (8, z)], fill=(200, 200, 200)); d.text((10, z - 5), str(gz), fill=(150, 150, 150))
    im.save(here / f'out/circuit-{cid}.png'); print(here / f'out/circuit-{cid}.png', plan['km'], 'km')
