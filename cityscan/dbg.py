import importlib.util
from shapely.geometry import LineString, Point
spec = importlib.util.spec_from_file_location("atlas", "src/content/geography/build-rio-atlas.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
directory = pathlib = __import__("pathlib").Path("/Volumes/DQ-External/degen-labs/degencity/tools/rio/source-snapshot")
coast = [line for f in m.features(directory, "southeast-coastline") for line in m.clipped_lines(f["geometry"]["coordinates"])]
remaining = {line[0]: line for line in coast}
incoming = {line[-1] for line in remaining.values()}
starts = [k for k in remaining if k not in incoming]
rings, chains = [], {}
while remaining:
    start = starts.pop() if starts else next(iter(remaining))
    line = list(remaining.pop(start))
    while line[-1] in remaining:
        line.extend(remaining.pop(line[-1])[1:])
    if start == line[-1]: rings.append(line)
    else: chains[id(line)] = line
SEED = Point(*m.project((-43.1790429, -22.9152505)))
print("seed atlas coords:", SEED.x, SEED.y)
total = m.BOUNDARY.length
for line in chains.values():
    a, b = line[0], line[-1]
    pa, pb = m.perimeter(a) % total, m.perimeter(b) % total
    back = (pa - pb) % total
    ring = list(line)
    if back > 0.5: ring.extend(m.__dict__ and __import__("shapely.ops", fromlist=["substring"]).substring(m.BOUNDARY, pb, pb + back).coords[:-1])
    ring.append(a)
    forth = (pb - pa) % total
    import shapely
    ring2 = list(reversed(line))
    if forth > 0.5: ring2.extend(__import__("shapely.ops", fromlist=["substring"]).substring(m.BOUNDARY, pa, pa + forth).coords[:-1])
    ring2.append(a)
    from shapely.geometry import Polygon
    from shapely.validation import explain_validity, make_valid
    p1, p2 = Polygon(ring), Polygon(ring2)
    if not p1.is_valid:
        from shapely.validation import explain_validity
        print(f"chain ({a[0]},{a[1]})->({b[0]},{b[1]}) pts {len(line)} areas {p1.area/1e6:.1f}/{p2.area/1e6:.1f}")
        print("   ", explain_validity(p1)[:80])
        # segments of the ring within 40 m of the self-intersection
        for i in range(len(ring) - 1):
            seg = LineString([ring[i], ring[i + 1]])
            if seg.distance(Point(5217.7, -262.4)) < 40:
                print(f"    seg {i}: ({ring[i][0]:.1f},{ring[i][1]:.1f})->({ring[i+1][0]:.1f},{ring[i+1][1]:.1f})")
