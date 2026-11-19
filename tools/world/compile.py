"""Build compact local-metre OSM districts. Run with Python 3, Pillow and Shapely 2."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

from source_rules import separate_structure
from PIL import Image
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union

ROOT = Path(__file__).resolve().parents[2]
# id, origin (longitude, latitude), half-width/depth, requested API envelope
AREAS = {
    "lapa": ((-43.1790429, -22.9152505), 250, "-43.1823,-22.9178,-43.1760,-22.9120"),
    "copa": ((-43.1877, -22.9770), 320, "-43.1923,-22.9804,-43.1828,-22.9722"),
    "marina": ((-43.17035, -22.92105), 310, "-43.1762,-22.9250,-43.1666,-22.9169"),
    "estate": ((-43.1855, -22.9238), 260, "-43.1888,-22.9270,-43.1820,-22.9200"),
    "airport": ((-43.16745, -22.91164), 230, "-43.1725,-22.9151,-43.1649,-22.9071"),
    "hillside": ((-43.1937, -22.94768), 265, "-43.1973,-22.9508,-43.1901,-22.9438"),
}
WIDTH = {"steps": 1.7, "footway": 1.8, "pedestrian": 4.8, "path": 1.4, "cycleway": 2.5,
         "living_street": 4.5, "service": 4.2, "unclassified": 6.2, "residential": 7.0,
         "tertiary": 9, "secondary": 11, "primary": 13, "trunk": 14}
DATE = "20261118"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def numbered(value, fallback=0):
    try:
        return float(str(value).strip().removesuffix(" m"))
    except ValueError:
        return fallback


def parts(geom, shape):
    if geom.geom_type == shape and not geom.is_empty:
        yield geom
    elif hasattr(geom, "geoms"):
        for sub in geom.geoms:
            yield from parts(sub, shape)


def points(coords):
    output = []
    for x, y in coords:
        pt = [round(x, 1), round(y, 1)]
        if not output or pt != output[-1]:
            output.append(pt)
    return output


def polygon_data(poly):
    rings = [points(poly.exterior.coords)[:-1]]
    rings.extend(points(hole.coords)[:-1] for hole in poly.interiors)
    return [ring for ring in rings if len(ring) > 2]


def get_water(coasts, bounds):
    if not coasts:
        return []
    # OSM's land lies on the left in geographic coordinates. Our z axis is south.
    regions = polygonize(unary_union([bounds.boundary, *coasts]))
    water = []
    for poly in regions:
        for coast in coasts:
            contact = poly.boundary.intersection(coast)
            segments = list(parts(contact, "LineString"))
            if not segments:
                continue
            longest = max(segments, key=lambda line: line.length)
            if longest.length < 0.2:
                continue
            center = longest.interpolate(.5, normalized=True)
            t = coast.project(center)
            a = coast.interpolate(max(0, t - .1))
            b = coast.interpolate(t + .1)
            scale = max(.001, a.distance(b)) * 3
            wet = Point(center.x - (b.y - a.y) / scale, center.y + (b.x - a.x) / scale)
            if poly.contains(wet):
                water.append(polygon_data(poly.simplify(.35, preserve_topology=True)))
            break
    return water


def compile_area(area_id, cache, imgs, distant):
    origin, extent, envelope = AREAS[area_id]
    source = cache / f"rio-{area_id}-osm-{DATE}.xml"
    doc = ET.parse(source)
    east = 111320 * math.cos(math.radians(origin[1]))
    north = 110760
    nodes = {el.get("id"): ((float(el.get("lon")) - origin[0]) * east,
                            (origin[1] - float(el.get("lat"))) * north) for el in doc.findall("node")}
    bounds = box(-extent, -extent, extent, extent)
    reserved = None
    if area_id in {"marina", "estate", "airport"}:
        reserved = Point(0, 0).buffer(60)
    elif area_id == "lapa":
        reserved = LineString([(0, 0), (-39.8, 20.9)]).buffer(7, cap_style=2)
    roads, buildings, greens, sands, coasts = [], [], [], [], []
    for way in doc.findall("way"):
        tags = {p.get("k"): p.get("v") for p in way.findall("tag")}
        coords = [nodes[ref.get("ref")] for ref in way.findall("nd") if ref.get("ref") in nodes]
        if len(coords) < 2:
            continue
        shape = LineString(coords)
        if not shape.intersects(bounds):
            continue
        ident = way.get("id")
        if separate_structure(ident,tags):
            continue  # The landmark is modeled as open arcades.
        if tags.get("natural") == "coastline":
            coasts.extend(parts(shape.intersection(bounds), "LineString"))
        kind = tags.get("highway", "").removesuffix("_link")
        if kind in WIDTH and tags.get("access") not in {"no", "private"} and tags.get("area") != "yes" and tags.get("indoor") != "yes" and tags.get("tunnel") not in {"yes","building_passage"}:
            if area_id == "airport" and (kind == "service" or tags.get("aeroway")):
                continue
            # Steps use a traversable central width even on a narrow hillside path.
            width = min(22, max(.9, numbered(tags.get("width"), WIDTH[kind])))
            if kind in {"primary", "secondary", "tertiary"} and tags.get("lanes"):
                width = min(22, 1 + 3.1 * numbered(tags["lanes"], 2))
            for index, line in enumerate(parts(shape.intersection(bounds), "LineString")):
                if line.length >= 1:
                    roads.append(dict(id=f"way/{ident}/{index}", name=tags.get("name",""), kind=kind,
                                      width=round(width,1), points=points(line.simplify(.15).coords)))
        if len(coords) < 4 or coords[0] != coords[-1]:
            continue
        poly = Polygon(coords)
        if not poly.is_valid:
            poly = poly.buffer(0)
        if tags.get("building") and tags.get("building") not in {"roof","no","construction"}:
            if reserved and reserved.intersects(poly):
                continue
            # Retain exterior massing, measured heights when available, and source IDs.
            # Omit addresses, occupants, internal geometry and restricted airport facilities.
            if area_id == "airport" and (poly.centroid.x > 75 or tags.get("aeroway")):
                continue
            height = numbered(tags.get("height")) or numbered(tags.get("building:levels")) * 3.0
            for idx, part in enumerate(parts(poly.intersection(bounds), "Polygon")):
                if part.area > 10:
                    buildings.append(dict(id=f"way/{ident}/{idx}", rings=polygon_data(part.simplify(.32)),
                                          height=round(max(0, min(height,120)),1), type=tags["building"]))
        elif tags.get("natural") == "beach" or tags.get("leisure") in {"park","garden"} or tags.get("landuse") in {"grass","forest","village_green"} or tags.get("natural") == "wood":
            layer = sands if tags.get("natural") == "beach" else greens
            layer.extend(polygon_data(p.simplify(.5)) for p in parts(poly.intersection(bounds), "Polygon") if p.area > 12)
    if area_id == "hillside":
        # Centre lines and roof outlines come from separate edits. Keep mapped walking
        # connections open where an overhanging roof or offset footprint crosses them.
        corridors = unary_union([LineString(r["points"]).buffer(max(1.05, r["width"]*.5)+.25,
                                  cap_style="round",join_style="round")
                                  for r in roads if r["kind"] in {"footway","steps","path","pedestrian"}])
        adjusted = []
        for b in buildings:
            roof = Polygon(b["rings"][0], b["rings"][1:])
            if not roof.is_valid:
                roof=roof.buffer(0)
            if not roof.intersects(corridors):
                adjusted.append(b)
                continue
            for i,part in enumerate(parts(roof.difference(corridors), "Polygon")):
                if part.area>8:
                    adjusted.append({**b,"id":b["id"] if i==0 else b["id"]+"-"+str(i),
                                     "rings":polygon_data(part.simplify(.10)), "adjustedForPath":True})
        buildings=adjusted
    def elevation(x, z):
        lon, lat = origin[0] + x / east, origin[1] - z / north
        px = (lon + 180) / 360 * 2**21 - .5
        py = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**21 - .5
        def sample(ix, iy):
            tile = imgs[ix // 256, iy // 256]
            r, g, b = tile.getpixel((ix % 256, iy % 256))[:3]
            return r*256 + g + b/256 - 32768
        ix, iy = math.floor(px), math.floor(py)
        fx, fy = px-ix, py-iy
        return sum(sample(ix+dx, iy+dy)*wx*wy for dx,wx in [(0,1-fx),(1,fx)] for dy,wy in [(0,1-fy),(1,fy)])
    size = 33
    heights = [round(elevation(-extent + i*2*extent/(size-1), -extent + j*2*extent/(size-1)),1)
               for j in range(size) for i in range(size)]
    # Skyline angle from actual relief, sampled across 0.6–14 km for each bearing.
    skyline = []
    for index in range(180):
        heading = index * math.tau / 180
        slopes = []
        for distance in range(600, 14000, 120):
            lat = origin[1] + math.cos(heading)*distance/north
            lon = origin[0] + math.sin(heading)*distance/east
            px = int((lon+180)/360*2**18)
            py = int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**18)
            r,g,b = distant[px//256,py//256].getpixel((px%256,py%256))[:3]
            slopes.append((r*256 + g + b/256 - 32768 - heights[len(heights)//2]) / distance)
        skyline.append(round(max(0,max(slopes)),4))
    return dict(origin=origin, extent=extent, skyline=skyline, roads=roads, buildings=buildings, greens=greens, sands=sands,
                water=get_water(coasts,bounds), terrain=dict(size=size, values=heights)), {
        "district":area_id,"url":f"https://api.openstreetmap.org/api/0.6/map?bbox={envelope}",
        "file":source.name,"sha256":digest(source),"retrievedLocalDate":"2026-11-18"}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="Directory of the XML and Terrarium PNG inputs recorded in sources.json")
    parser.add_argument("--refresh", action="store_true", help="Accept new source bytes and update their recorded checksums")
    args = parser.parse_args()
    manifest = ROOT / "tools/world/sources.json"
    if manifest.exists() and not args.refresh:
        for item in json.loads(manifest.read_text()):
            path = args.cache / item.get("file", "rio-"+item.get("district","")+"-osm-"+DATE+".xml")
            if digest(path) != item["sha256"]:
                parser.error(f"Source changed: {path}. Review the replacement before using --refresh.")
    dest = ROOT / "src/world/data"
    imgs = {(3113, y):Image.open(args.cache / f"rio-elevation-{y}.png") for y in [4631,4632,4633]}
    areas, sources = {}, []
    distant = {(x,y):Image.open(args.cache / f"rio-distant-{x}-{y}.png") for x in (388,389) for y in (578,579)}
    for x,y in distant:
        sources.append({"file":f"rio-distant-{x}-{y}.png","url":f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10/{x}/{y}.png","sha256":digest(args.cache / f"rio-distant-{x}-{y}.png")})
    for area_id in AREAS:
        areas[area_id], source = compile_area(area_id,args.cache,imgs,distant)
        sources.append(source)
    for _, y in imgs:
        sources.append({"file":f"rio-elevation-{y}.png","url":f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/3113/{y}.png","sha256":digest(args.cache / f"rio-elevation-{y}.png")})
    (dest / "districts.json").write_text(json.dumps(areas,ensure_ascii=False,separators=(",",":"))+"\n")
    (ROOT / "tools/world/sources.json").write_text(json.dumps(sources,indent=2)+"\n")
