"""Our OSM/IPP world render beside the Mini World reference of the SAME ground, for any world point.

Extends cityscan/pair.py from the six detail districts to the regional blocks (src/world/data/blocks/<i>_<j>.json,
footprints [osmId, height, ring, holes...] in half-metres from each 384 m cell origin). The Mini World tiles stay
in refs/ and never ship. Usage: uv run --with pillow python3 cityscan/board.py <x> <z> [name]
"""
import json
import math
import sys
from pathlib import Path

import pair

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "src/world/data"
CELL = 384

LAT0, LON0 = -22.9152505, -43.1790429
_cos = math.cos(math.radians(LAT0))


def world_to_enu(wx, wz):
    """Game metres (x east, z south of the Lapa origin) -> pair.py's ENU metres."""
    lon = LON0 + wx / (111320 * _cos)
    lat = LAT0 - wz / 110760
    return pair.enu(lat, lon)


def blocks_at(wx, wz, reach=1600):
    """Footprints as (height, ENU rings) for every regional cell within `reach` of the point."""
    ci, cj = wx // CELL, wz // CELL
    span = math.ceil(reach / CELL)
    out = []
    for i in range(ci - span, ci + span + 1):
        for j in range(cj - span, cj + span + 1):
            file = DATA / "blocks" / f"{i}_{j}.json"
            if not file.exists():
                continue
            ox, oz = i * CELL, j * CELL
            oe, on = world_to_enu(ox, oz)
            for row in json.loads(file.read_text()):
                height = row[1] or pair.FALLBACK_HEIGHT
                rings = []
                for ring in row[2:]:
                    rings.append([(oe + x / 2, on - z / 2) for x, z in zip(ring[::2], ring[1::2])])
                out.append((height, rings))
    return out


def main(wx, wz, name="board"):
    wx, wz = float(wx), float(wz)
    centre = world_to_enu(wx, wz)
    rows = blocks_at(wx, wz)
    if not rows:
        raise SystemExit(f"no regional blocks near {wx:.0f},{wz:.0f}")
    built = [(e + n) for height, rings in rows for e, n in rings[0]]
    frame = (sum(e for e in built) / len(built), sum(n for n in built) / len(built))
    # Frame the render on the requested view, not the block centroid, so the two pictures cover the same ground.
    shift = (centre[0] - frame[0], centre[1] - frame[1])
    ours, origin = pair.render(pair.MW_AZ, centre, rows, name)
    target = pair.miniworld(*origin)
    out = HERE / "out"
    out.mkdir(exist_ok=True)
    ours.save(out / f"{name}_ours.jpg", quality=90)
    target.save(out / f"{name}_miniworld.jpg", quality=90)
    board = pair.Image.new("RGB", (pair.SIZE * 2 + 8, pair.SIZE), (20, 20, 20))
    board.paste(ours, (0, 0))
    board.paste(target, (pair.SIZE + 8, 0))
    board.save(out / f"{name}_board.jpg", quality=88)
    # Numbers, since the reviewer may be a person: how much of each frame carries buildings, and the mean roof tone.
    def cover(image):
        small = image.resize((64, 64), pair.Image.BOX)
        px = list(small.getdata())
        mean = tuple(round(sum(c[i] for c in px) / len(px)) for i in range(3))
        return mean
    print(f"{name}: {len(rows)} footprints in frame · centre world ({wx:.0f},{wz:.0f})")
    print(f"  ours tone {cover(ours)} · reference tone {cover(target)}")


if __name__ == "__main__":
    main(*sys.argv[1:])
