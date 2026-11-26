"""Sample IPP orthophoto pixels across the waterline south of the fort, to see what sea and land read as."""
import io, json, math, urllib.parse
from pathlib import Path
from PIL import Image
import pair
HERE = Path(__file__).resolve().parent
LON0, LAT0 = -43.1790429, -22.9152505
KE = 111320 * math.cos(math.radians(LAT0))
step = 0.3 / 110760
west, south, east, north = -1120, 7550, -380, 8180
wl, el = LON0 + west / KE, LON0 + east / KE
sl, nl = LAT0 - north / 110760, LAT0 - south / 110760
q = urllib.parse.urlencode({"bbox": f"{wl},{sl},{el},{nl}", "bboxSR": 4326, "imageSR": 4326,
    "size": f"{round((el-wl)/step)},{round((nl-sl)/step)}", "format": "jpg", "f": "json"})
meta = json.loads(pair.fetch(f"{pair.IPP}?{q}", HERE / "refs/ipp/fort_diag.json"))
photo = Image.open(io.BytesIO(pair.fetch(meta["href"], HERE / "refs/ipp/fort_diag.jpg"))).convert("RGB")
ext = meta["extent"]
pw = photo.width / (ext["xmax"] - ext["xmin"]) / KE
ph = photo.height / (ext["ymax"] - ext["ymin"]) / 110760
def px(wx, wz):
    lon = LON0 + wx / KE; lat = LAT0 - wz / 110760
    return (int((lon - ext["xmin"]) * KE * pw), int((ext["ymax"] - lat) * 110760 * ph))
print("south-going transect at x=-1005 (beach -> sea):")
for wz in range(7430, 8170, 40):
    x, y = px(-1005, wz)
    if 0 <= x < photo.width and 0 <= y < photo.height:
        print(f"  z={wz}: {photo.getpixel((x, y))}")
print("east-going transect at z=7900 (Arpoador -> ocean):")
for wx in range(-440, -380, 15):
    x, y = px(wx, 7900)
    if 0 <= x < photo.width and 0 <= y < photo.height:
        print(f"  x={wx}: {photo.getpixel((x, y))}")
