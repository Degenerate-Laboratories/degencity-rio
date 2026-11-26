import importlib.util, math, json, pathlib
from pathlib import Path
spec = importlib.util.spec_from_file_location("cr", str(pathlib.Path(__file__).resolve().parent / "compile-region.py"))
cr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cr)
minx, minz, maxx, maxz = cr.MINX, cr.MINZ, cr.MAXX, cr.MAXZ
print("region bounds:", round(minx), round(minz), round(maxx), round(maxz))
ORIGIN = cr.ORIGIN; EAST = cr.EAST; NORTH = cr.NORTH
stride = 64
x0 = math.floor(minx / stride) * stride; z0 = math.floor(minz / stride) * stride
width = math.ceil((maxx - x0) / stride) + 1; height = math.ceil((maxz - z0) / stride) + 1
keys = set()
for j in range(height):
    for i in range(width):
        x = x0 + i * stride; z = z0 + j * stride
        lon = ORIGIN[0] + x / EAST; lat = ORIGIN[1] - z / NORTH
        px = (lon + 180) / 360 * 2**20 - .5
        py = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * .5 * 2**20 - .5
        keys.add((int(px) // 256, int(py) // 256))
recorded = {(e["x"], e["y"]) for e in json.load(open(pathlib.Path(__file__).resolve().parent / "regional-sources.json"))["dem"]}
missing = sorted(keys - recorded)
print("tiles needed:", len(keys), "already recorded:", len(keys & recorded), "MISSING:", missing)

from shapely.geometry import Point
print("arpoador rock in REGION:", cr.REGION.contains(Point(-1295, 8117)))
print("fort west face in REGION:", cr.REGION.contains(Point(-1191, 8309)))
print("old square edge point in REGION:", cr.REGION.contains(Point(-1051, 8094)))
