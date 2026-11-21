"""Compile the traffic lane graph, src/world/data/lanes.bin, from the drivable roads of regional.json, the way tags and
turn restrictions of the cached Geofabrik PBF and traffic-controls.json. No network inputs.
Usage: python compile-lanes.py sudeste-261108.osm.pbf --node-index southeast-node-locations.idx
"""
import argparse
import hashlib
import json
import math
import re
import struct
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import osmium
import shapely as sg
from shapely.geometry import LineString, Point

from lane_rules import RANK, SPEED, lane_offset, split_lanes
from rio_frame import ROOT, project

DATA = ROOT / "src/world/data"

CLUSTER_GAP = 20       # m: junction nodes this close are one intersection ...
CLUSTER_LINK = 25      # m: ... when a road shorter than this joins them; such roads lie inside the box
STOP_SETBACK = 4.0     # m behind the box edge: the painted crossing (2.6 m) and the 1.4 m gap before the stop line
DEAD_END_TRIM = 4.0    # m: lanes stop short of a dead end so the U-turn loop stays on the road
JOIN_TRIM = 1.0        # m: lanes stop short of a vertex where one way meets the next, joined by a short connector
MIN_LANE = 2.0         # m: shortest lane next to an intersection; a road that would leave less becomes part of it
HANDLE = .45           # Bezier handle length as a share of the connector chord
CORNER = .9            # on a turn, handle length as a share of the distance to where the two lane lines meet
SAMPLE = 1.0           # m between connector samples
TEST_STEP = .25        # m between the samples that test a connector against the street deck
CONFLICT = 2.0         # m: connector samples closer than this conflict
SIMPLIFY = .15         # m: Douglas-Peucker tolerance on lane centre lines
MITRE = 2.0            # longest mitre at a lane's bend, as a multiple of its offset
THROUGH, UTURN = 30, 150  # degrees: a turn under THROUGH is straight on, one over UTURN is a U-turn
RANK_GAP = 2           # class steps between roads before the minor one yields; nearer classes give way to the right
SIGNAL_REACH = 25      # m: a signal belongs to the approach whose downstream junction is this near; else mid-block
AXIS_TOL = 30          # degrees: approaches this close to one of two crossing axes share a phase
CYCLE_MINOR, CYCLE_MAJOR = 60, 90  # s: signal cycle when the busiest road is tertiary or below, and secondary or above
AMBER, ALL_RED, MIN_GREEN = 3, 2, 7  # s per phase
PED_CYCLE, PED_RED = 60, 14  # s: mid-block pedestrian signals
LIVING_CAP = 5.2       # m/s: living streets never faster than this
MAX_INTERNAL = 8       # roads inside one box a movement may cross
MAX_PATHS = 4000       # paths searched through one box from one approach
# Connector shapes tried in turn until one keeps to the street deck: (turn at the corners where the roads meet, and
# with a number, at that share of the lane's offset there, nearer the road's centre line; share of the full handle
# length).
VARIANTS = [(False, 1.0), (True, 1.0), (False, .6), (True, .6), (True, .35), (False, .35), (True, 1.4), (False, 1.4),
            (True, .2), (False, .2), (.5, 1.0), (.5, .6), (.5, .35)]
KERB, LANE_SLACK = .32, 1.1  # m: the game's driving test (regional.ts canMove) beside the asphalt, and beside a raised road
PEDESTRIAN = {"footway", "steps", "pedestrian", "path", "cycleway"}  # not roads to that test (geography.ts)
SURFACE = re.compile(r"^(living_street|service|unclassified|residential|tertiary|secondary|primary|trunk|motorway)(_link)?$")
EDGE_CUT = 10          # m: a road end this near the map boundary was cut there by the clip
DETOUR = 1             # a path through a box may cross this many roads more than the shortest one to the same node
BEND = 10              # degrees: a road bending more than this inside the box guides the connector through the bend
MID_WAYPOINT = 6       # m: a road crossed inside a box at least this long also guides the connector through its middle

FLAG = {"oneway": 1, "link": 2, "access": 4, "ring": 8, "bridge": 16, "tunnel": 32, "living": 64, "loop": 128}
CONNECTOR = {"access": 1}  # connector flags: enters a parking aisle or driveway from a street
TURN = {"through": 0, "right": 1, "left": 2, "u": 3, "join": 4, "dead": 5, "edge": 6}
CONTROL = {"none": 0, "signal": 1, "stop": 2, "yield": 3, "major": 4, "right": 5}
KIND = {"priority": 0, "signal": 1, "roundabout": 2, "signed": 3, "right": 4}
SIGNAL = {"approach": 0, "junction": 1, "internal": 2, "midblock": 3, "unmatched": 4, "farside": 5}
WANT = {"left_turn": "left", "right_turn": "right", "straight_on": "through", "u_turn": "u"}


def sha(path):
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def number(v):
    m = re.match(r"\s*(\d+(?:\.\d+)?)\s*(mph)?", v or "")
    return float(m[1]) * (1.609 if m[2] else 1) if m else 0


def read_osm(pbf, index, ways):
    """Tags of the compiled ways, restriction relations on them, turning-circle positions and via-node positions."""
    keep = ("highway", "maxspeed", "junction", "service", "motor_vehicle", "lanes:forward", "lanes:backward")
    tags, rels, circles = {}, [], []
    stream = osmium.FileProcessor(str(pbf), osmium.osm.NODE | osmium.osm.WAY | osmium.osm.RELATION)
    for o in stream.with_filter(osmium.filter.KeyFilter("highway", "type")):
        if o.is_node():
            if o.tags.get("highway") in ("turning_circle", "turning_loop") and o.location.valid():
                circles.append(project(o.location.lon, o.location.lat))
        elif o.is_way():
            if o.id in ways:
                tags[o.id] = {k: o.tags[k] for k in keep if k in o.tags}
        elif o.tags.get("type") == "restriction":
            kind = o.tags.get("restriction") or o.tags.get("restriction:motorcar")
            members = [(m.type, m.ref, m.role) for m in o.members]
            if kind and any(t == "w" and ref in ways for t, ref, _ in members):
                rels.append({"id": o.id, "kind": kind, "members": members, "except": o.tags.get("except", "")})
    vias = sorted({ref for r in rels for t, ref, role in r["members"] if t == "n"})
    # The libosmium sparse index is sorted by node id, padded with zero records at its end.
    rec = np.memmap(index, mode="r", dtype=[("id", "<u8"), ("x", "<i4"), ("y", "<i4")])
    ids = rec["id"]
    n = len(ids)
    tail = np.flatnonzero(ids[max(0, n - (1 << 20)):])
    n = max(0, n - (1 << 20)) + int(tail[-1]) + 1
    where = {}
    for ref in vias:
        i = int(np.searchsorted(ids[:n], ref))
        if i < n and ids[i] == ref:
            where[ref] = project(rec["x"][i] / 1e7, rec["y"][i] / 1e7)
    return tags, rels, circles, where


def read_deck(path):
    """The asphalt of the baked street deck (compile-streets.py), as one prepared shape, its tile size and the
    tiles it has."""
    data = path.read_bytes()
    if data[:4] != b"RST1":
        raise SystemExit(f"{path} is not a street deck")
    cell, scale, count = struct.unpack("<HHI", data[4:12])
    at, triangles, tiles = 12, [], set()
    for _ in range(count):
        ix, iz, *sizes = struct.unpack("<hh6I", data[at:at + 28])
        tiles.add((ix, iz))
        at += 28
        xy = np.frombuffer(data, "<u2", sizes[0] * 2, at).reshape(-1, 2) / scale + [ix * cell, iz * cell]
        at += sizes[0] * 4
        triangles.append(xy[np.frombuffer(data, "<u2", sizes[1], at).reshape(-1, 3)])
        at += sum(sizes[1:]) * 2
    t = np.concatenate(triangles)
    asphalt = sg.union_all(sg.polygons(np.concatenate([t, t[:, :1]], axis=1)))
    sg.prepare(asphalt)
    return asphalt, cell, tiles


class Piece:
    """A stretch of one road between break vertices: junctions, dead ends and the ends of the way."""
    def __init__(self, road, nodes, xy, along):
        self.road, self.nodes, self.xy, self.along = road, nodes, xy, along
        self.s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(xy, axis=0).T))])
        self.length = float(self.s[-1])
        self.a, self.b = nodes[0], nodes[-1]
        self.internal = False


class Link:
    """One direction of travel along a piece."""
    def __init__(self, piece, sign):
        self.piece, self.sign = piece, sign
        self.xy = piece.xy if sign > 0 else piece.xy[::-1]
        self.s = piece.s if sign > 0 else piece.length - piece.s[::-1]
        self.length = piece.length
        self.a, self.b = (piece.a, piece.b) if sign > 0 else (piece.b, piece.a)
        self.reverse = None
        self.lanes = []

    def at(self, s):
        s = min(max(s, 0), self.length)
        i = min(int(np.searchsorted(self.s, s, side="right")) - 1, len(self.s) - 2)
        t = (s - self.s[i]) / max(1e-9, self.s[i + 1] - self.s[i])
        return self.xy[i] + (self.xy[i + 1] - self.xy[i]) * t

    def heading(self, end, reach=8.0):
        p, q = (self.at(self.length - reach), self.at(self.length)) if end else (self.at(0), self.at(reach))
        d = q - p
        return d / (np.hypot(*d) or 1)

    def cut(self, a, b):
        inner = [self.xy[i] for i in range(len(self.s)) if a < self.s[i] < b]
        return np.array([self.at(a), *inner, self.at(b)])


def offset(xy, d):
    """The polyline moved d metres to the right of travel (+x east, +z south), mitred at each vertex."""
    seg = np.diff(xy, axis=0)
    seg /= np.maximum(1e-9, np.hypot(*seg.T))[:, None]
    normal = np.stack([-seg[:, 1], seg[:, 0]], axis=1)
    out = xy.copy()
    out[0] += normal[0] * d
    out[-1] += normal[-1] * d
    for i in range(1, len(xy) - 1):
        m = normal[i - 1] + normal[i]
        size = np.hypot(*m)
        if size < 1e-6:
            m = normal[i]
        else:
            m = m / size / max(.5, float(np.dot(m / size, normal[i])))
        out[i] += m * d
    return out


def lane_line(centre, d):
    """The lane centre line d metres right of the road's. On the inside of a bend tighter than the offset, a mitred
    copy of each vertex folds back on itself and crosses the centre line; the offset curve trims that fold."""
    line = LineString(offset(centre, d))
    if not d or line.is_simple:
        return line
    # The x-z plane has z to the south, so right of travel is shapely's left: a positive distance.
    curve = LineString(centre).offset_curve(d, join_style="mitre", mitre_limit=MITRE)
    return curve if curve.geom_type == "LineString" and curve.length > 0 else line


def bezier(p0, p1, p2, p3, n):
    t = np.linspace(0, 1, n)[:, None]
    u = 1 - t
    return u**3 * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t**3 * p3


def angle(a, b):
    """Signed turn from heading a to heading b in degrees, positive to the right."""
    return math.degrees(math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]))


def turn_class(theta):
    if abs(theta) > UTURN:
        return "u"
    if abs(theta) < THROUGH:
        return "through"
    return "right" if theta > 0 else "left"


def scc(n, edges):
    """Strongly connected component label of every vertex, iterative Tarjan."""
    index, low, comp = [-1] * n, [0] * n, [-1] * n
    stack, on, counter, label = [], [False] * n, 0, 0
    for root in range(n):
        if index[root] >= 0:
            continue
        work = [(root, 0)]
        while work:
            v, i = work.pop()
            if i == 0:
                index[v] = low[v] = counter
                counter += 1
                stack.append(v)
                on[v] = True
            if i < len(edges[v]):
                work.append((v, i + 1))
                w = edges[v][i]
                if index[w] < 0:
                    work.append((w, 0))
                elif on[w]:
                    low[v] = min(low[v], index[w])
                continue
            if low[v] == index[v]:
                while True:
                    w = stack.pop()
                    on[w] = False
                    comp[w] = label
                    if w == v:
                        break
                label += 1
            if work:
                u = work[-1][0]
                low[u] = min(low[u], low[v])
    return comp


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("--node-index", type=Path, required=True)
    args = parser.parse_args()
    sources = json.loads((ROOT / "tools/world/regional-sources.json").read_text())["pbf"]
    checksum = sha(args.pbf)
    if checksum != sources["sha256"]:
        raise SystemExit(f"{args.pbf} does not match the checksum in regional-sources.json")
    region = json.loads((DATA / "regional.json").read_text())
    asphalt, deck_cell, deck_tiles = read_deck(DATA / "street-deck.bin")
    controls = json.loads((DATA / "traffic-controls.json").read_text())
    roads = [r for r in region["roads"] if r["kind"] in SPEED and r["width"] >= 2.9 and len(r["points"]) >= 2]
    way_of = [int(r["id"].split("/")[1]) for r in roads]
    tags, rels, circles, via_at = read_osm(args.pbf, args.node_index, set(way_of))
    # Ways closed to motor vehicles are not part of the graph at all.
    closed_to_cars = {w for w, t in tags.items() if t.get("motor_vehicle") == "no"}
    roads = [r for r, w in zip(roads, way_of) if w not in closed_to_cars]
    way_of = [w for w in way_of if w not in closed_to_cars]
    print(f"{len(roads)} drivable roads ({len(closed_to_cars)} motor_vehicle=no ways dropped), {len(tags)} tagged ways, "
          f"{len(rels)} restrictions", flush=True)

    # 1. Nodes, keyed by half-metre position and level as in traffic-network.ts: a layered road's end vertex is a
    # portal shared with the ground, so ramps and tunnel mouths join the streets they meet.
    portals = {tuple(p) for r in region["roads"] if r.get("layer") and r["kind"] in SPEED
               for p in (r["points"][0], r["points"][-1])}
    keys, node_xy = {}, []

    def node(p, layer, end):
        level = "portal" if (end or not layer) and tuple(p) in portals else layer
        k = (math.floor(p[0] * 2 + .5), math.floor(p[1] * 2 + .5), level)
        if k not in keys:
            keys[k] = len(node_xy)
            node_xy.append(p)
        return keys[k]

    seqs = []
    for r in roads:
        pts, layer, seq = r["points"], r.get("layer", 0), []
        for i, p in enumerate(pts):
            n = node(p, layer, i in (0, len(pts) - 1))
            if not seq or seq[-1][0] != n:
                seq.append((n, i))
        seqs.append(seq)
    arms = defaultdict(set)
    for seq in seqs:
        for (a, _), (b, _) in zip(seq, seq[1:]):
            arms[a].add(b)
            arms[b].add(a)
    degree = lambda n: len(arms[n])
    node_xy = np.array(node_xy, dtype=float)

    # Pieces break at every vertex without exactly two arms and at the ends of each way.
    pieces = []
    for ri, (r, seq) in enumerate(zip(roads, seqs)):
        if len(seq) < 2:
            continue
        raw = np.array(r["points"], dtype=float)
        along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(raw, axis=0).T))])
        start = 0
        for k in range(1, len(seq)):
            if k == len(seq) - 1 or degree(seq[k][0]) != 2:
                part = seq[start:k + 1]
                pieces.append(Piece(ri, [n for n, _ in part], raw[[i for _, i in part]], along[part[0][1]]))
                start = k
    touching, vertex_pieces = defaultdict(list), defaultdict(list)
    for p in pieces:
        for k, n in enumerate(p.nodes):
            vertex_pieces[n].append((p, k))
        touching[p.a].append(p)
        if p.b != p.a:
            touching[p.b].append(p)
    junction = lambda n: degree(n) >= 3

    # 4. Junction nodes within CLUSTER_GAP joined by a chain under CLUSTER_LINK are one intersection.
    parent = {n: n for n in arms if junction(n)}

    def find(n):
        while parent[n] != n:
            parent[n] = parent[parent[n]]
            n = parent[n]
        return n
    short = []
    for j in parent:
        for p in touching[j]:
            cur, length, chain, last = (p.b if p.a == j else p.a), p.length, [p], p
            while degree(cur) == 2 and length < CLUSTER_LINK:
                nxt = [q for q in touching[cur] if q is not last]
                if not nxt:
                    break
                last = nxt[0]
                cur = last.b if last.a == cur else last.a
                length += last.length
                chain.append(last)
            if junction(cur) and cur != j and length < CLUSTER_LINK:
                short.append((j, cur, chain))
                if math.dist(node_xy[j], node_xy[cur]) <= CLUSTER_GAP:
                    parent[find(j)] = find(cur)
    for j, k, chain in short:
        if find(j) == find(k):
            for p in chain:
                p.internal, p.junction = True, j

    # 2-3. Directed links with lanes per direction and a speed limit.
    links, tag_split = [], set()
    for p in pieces:
        r = roads[p.road]
        t = tags.get(way_of[p.road], {})
        oneway = r.get("oneway", 0)
        fwd, bwd, slots = split_lanes(r["width"], r.get("lanes"), oneway,
                                      int(number(t.get("lanes:forward"))), int(number(t.get("lanes:backward"))))
        if (fwd, bwd, slots) != split_lanes(r["width"], r.get("lanes"), oneway):
            # The deck paints only the total, so here its centre line is not where the tagged split puts it.
            tag_split.add(r["id"])
        hw = t.get("highway", r["kind"])
        flags = (FLAG["oneway"] if oneway else 0) | (FLAG["link"] if hw.endswith("_link") else 0)
        if t.get("service") in ("parking_aisle", "driveway"):
            flags |= FLAG["access"]
        closed = r["points"][0] == r["points"][-1]
        if t.get("junction") in ("roundabout", "circular") or (closed and oneway):
            flags |= FLAG["ring"] | (0 if t.get("junction") else FLAG["loop"])
        flags |= (FLAG["bridge"] if r.get("bridge") else 0) | (FLAG["tunnel"] if r.get("tunnel") else 0)
        speed = number(t.get("maxspeed")) / 3.6 or SPEED.get(hw, SPEED[r["kind"]])
        if r["kind"] == "living_street":
            flags |= FLAG["living"]
            speed = min(speed, LIVING_CAP)
        made = []
        for sign, count in ((1, fwd), (-1, bwd)):
            if count:
                link = Link(p, sign)
                link.count, link.slots, link.flags, link.speed = count, slots, flags, speed
                made.append(link)
        if len(made) == 2:
            made[0].reverse, made[1].reverse = made[1], made[0]
        links.extend(made)
    for i, link in enumerate(links):
        link.id = i
    leaving, arriving = defaultdict(list), defaultdict(list)
    for link in links:
        leaving[link.a].append(link)
        arriving[link.b].append(link)

    # The playable map: a point outside it is never drivable, and a road end this near its edge was cut there.
    border = sg.Polygon(region["boundary"])
    sg.prepare(border)
    cut = lambda n: border.exterior.distance(Point(*node_xy[n])) < EDGE_CUT

    def build_boxes():
        """Intersections from the union-find, and their boxes: the paint's clear turning circle round every node of
        the intersection, joined along the roads inside it. Not the convex hull, which on a long merged cluster
        would swallow whole blocks of the roads that enter it."""
        groups = defaultdict(list)
        for n in parent:
            groups[find(n)].append(n)
        clusters = list(groups.values())
        cluster_of = {n: ci for ci, members in enumerate(clusters) for n in members}
        inside = defaultdict(list)
        for p in pieces:
            if p.internal:
                inside[cluster_of[p.junction]].append(LineString(p.xy).buffer(roads[p.road]["width"] / 2 + 1, quad_segs=2))
        boxes, hull_size = [], []
        for ci, members in enumerate(clusters):
            circles_ = [Point(*node_xy[n]).buffer(max(roads[p.road]["width"] / 2 for p in touching[n]) * 1.45 + 1, quad_segs=4)
                        for n in members]
            box = sg.union_all(circles_ + inside[ci])
            sg.prepare(box)
            boxes.append(box)
            # Reported for review: the diagonal of the box's bounds.
            x0, z0, x1, z1 = box.bounds
            hull_size.append(math.hypot(x1 - x0, z1 - z0))
        return clusters, cluster_of, boxes, hull_size

    def inside_from(link, end):
        """Distance along the link from its start (end=False) or to its end (end=True) that lies inside the box."""
        box = boxes[cluster_of[link.b if end else link.a]]
        s = np.arange(0, link.length + .5, .5)
        s = link.length - s if end else s
        pts = np.array([link.at(v) for v in s])
        outside = ~sg.contains_xy(box, pts[:, 0], pts[:, 1])
        return float(s[np.argmax(outside)] if outside.any() else link.length / 2)

    def trim(link, end):
        n = link.b if end else link.a
        if n in cluster_of:
            return link.length - inside_from(link, True) + STOP_SETBACK if end else inside_from(link, False)
        if degree(n) == 1:
            # A dead end the map boundary cut keeps its U-turn loop that much further inside the map.
            return min(DEAD_END_TRIM + (EDGE_CUT if cut(n) else 0), link.length * .25)
        # Where one way meets the next round a bend, the lanes stop short of it by their offset's share of the bend,
        # so the join connector rounds the inside of the corner instead of reaching for its outer point.
        ends = [p.xy[1] - p.xy[0] if p.a == n else p.xy[-2] - p.xy[-1] for p in touching[n]]
        turn = 0.0
        if len(ends) == 2:
            between = abs(math.atan2(ends[0][1], ends[0][0]) - math.atan2(ends[1][1], ends[1][0])) % (2 * math.pi)
            turn = math.pi - min(between, 2 * math.pi - between)
        reach = roads[link.piece.road]["width"] / 2 * math.tan(min(turn, math.radians(120)) / 2)
        return min(JOIN_TRIM + reach, link.length * .25)

    # A road that would leave a lane shorter than MIN_LANE next to an intersection becomes part of it: the movement
    # runs on through it as one connector. Its far node joins the intersection, which grows the box, so repeat.
    absorbed = 0
    while True:
        clusters, cluster_of, boxes, hull_size = build_boxes()
        short_links = [l for l in links if not l.piece.internal and (l.a in cluster_of or l.b in cluster_of)
                       and l.length - trim(l, True) - trim(l, False) < MIN_LANE]
        if not short_links:
            break
        for l in short_links:
            p = l.piece
            if p.internal:
                continue
            p.internal, p.junction = True, l.a if l.a in cluster_of else l.b
            absorbed += 1
            for n in (p.a, p.b):
                parent.setdefault(n, n)
                parent[find(n)] = find(p.junction)

    # Lane centre lines, offset from the right kerb onto the paint's divider gaps.
    lanes = []
    for link in links:
        if link.piece.internal:
            continue
        a, b = trim(link, False), link.length - trim(link, True)
        if b - a < MIN_LANE:
            # Only between joins and dead ends, away from any intersection: the lane keeps MIN_LANE, or the whole
            # road when it is shorter than that.
            c = min(max((a + b) / 2, MIN_LANE / 2), link.length - MIN_LANE / 2)
            a, b = max(0, c - MIN_LANE / 2), min(link.length, c + MIN_LANE / 2)
        link.span = (a, b)
        centre = link.cut(a, b)
        width = roads[link.piece.road]["width"]
        for i in range(link.count):
            off = lane_offset(width, link.slots, i)
            xy = np.array(lane_line(centre, off).simplify(SIMPLIFY).coords)
            along = link.piece.along + (np.array([a, b]) if link.sign > 0 else link.length - np.array([a, b]))
            lane = {"id": len(lanes), "link": link, "index": i, "xy": xy, "offset": off, "along": along,
                    "length": float(np.hypot(*np.diff(xy, axis=0).T).sum())}
            lanes.append(lane)
            link.lanes.append(lane)

    # 5 (restrictions). Members are checked against the graph; failures are logged and skipped.
    links_of_way = defaultdict(list)
    for link in links:
        links_of_way[way_of[link.piece.road]].append(link)
    node_grid = defaultdict(list)
    for n, (x, z) in enumerate(node_xy):
        node_grid[(round(x), round(z))].append(n)

    def nodes_near(p, reach=.35):
        x, z = p
        return [n for i in (-1, 0, 1) for j in (-1, 0, 1) for n in node_grid[(round(x) + i, round(z) + j)]
                if math.dist(node_xy[n], p) <= reach]
    restrictions, skipped = [], {}
    for rel in rels:
        frm = [ref for t, ref, role in rel["members"] if t == "w" and role == "from"]
        to = [ref for t, ref, role in rel["members"] if t == "w" and role == "to"]
        via_n = [ref for t, ref, role in rel["members"] if t == "n" and role == "via"]
        via_w = [ref for t, ref, role in rel["members"] if t == "w" and role == "via"]
        why = None
        if {"motorcar", "motor_vehicle"} & {v.strip() for v in rel["except"].split(";")}:
            why = "cars are exempt"
        elif len(frm) != 1 or len(to) != 1 or bool(via_n) == bool(via_w) or len(via_n) > 1:
            why = "malformed members"
        elif frm[0] not in links_of_way or to[0] not in links_of_way:
            why = "from or to way not drivable in the compiled area"
        elif via_w and any(w not in links_of_way for w in via_w):
            why = "via way not drivable in the compiled area"
        turn = WANT.get(rel["kind"].removeprefix("no_").removeprefix("only_"))
        if not why and not turn:
            why = "unknown restriction type"
        r = {"id": rel["id"], "only": rel["kind"].startswith("only_"), "from": frm and frm[0], "to": to and to[0],
             "ways": via_w, "removed": 0, "kept": 0, "kind": rel["kind"], "turn": turn}
        if not why and via_n:
            if via_n[0] not in via_at:
                why = "via node has no location"
            else:
                ends = {l.b for l in links_of_way[r["from"]]}
                r["nodes"] = {n for n in nodes_near(via_at[via_n[0]]) if n in ends}
                if not r["nodes"]:
                    why = "from way does not reach the via node"
                elif not any(l.a in r["nodes"] for l in links_of_way[r["to"]]):
                    why = "to way does not leave the via node"
        if why:
            skipped[rel["id"]] = why
            print(f"  restriction {rel['id']} {rel['kind']} skipped: {why}")
        else:
            restrictions.append(r)

    at_via = defaultdict(list)
    for r in restrictions:
        for n in r.get("nodes", ()):
            at_via[n].append(r)

    def makes(r, x, d):
        """Whether going on from link x onto link d at the via node is the movement rule r names: from its from way
        onto its to way, whatever the turn. Only where the to way leaves the node in more than one direction does
        the turn the rule names pick the side, the one nearest to it in angle."""
        if way_of[d.piece.road] != r["to"]:
            return False
        sides = [e for e in leaving[x.b] if way_of[e.piece.road] == r["to"]]
        want = {"through": 0, "right": 90, "left": -90, "u": 180}[r["turn"]]
        turn = lambda e: 180 if e is x.reverse else angle(x.heading(True), e.heading(False))
        return len(sides) < 2 or d is min(sides, key=lambda e: abs((turn(e) - want + 180) % 360 - 180))

    def allowed(x, d):
        """Whether a car on link x may go on to link d at the node between them, under the via-node rules there."""
        ok = True
        for r in at_via[x.b]:
            if way_of[x.piece.road] != r["from"]:
                continue
            r["seen"] = True
            if makes(r, x, d) == r["only"]:
                r["kept"] += r["only"]
            else:
                r["removed"] += 1
                ok = False
        return ok

    def forbidden(a, path, e):
        """Via-way rules a path through the box breaks as a whole."""
        ways = [way_of[l.piece.road] for l in [a, *path, e]]
        run = [w for i, w in enumerate(ways) if not i or w != ways[i - 1]]
        for r in restrictions:
            if r["from"] != ways[0] or "nodes" in r:
                continue
            pat = [r["from"], *r["ways"], r["to"]]
            if len(run) < len(pat) and run == pat[:len(run)]:
                r["past"] = True  # the rule runs on past this intersection and cannot be checked here
            elif run[1:2] == pat[1:2]:
                r["seen"] = True
                if (run[:len(pat)] == pat) != r["only"]:
                    r["removed"] += 1
                    return True
                r["kept"] += r["only"]
        return False

    # 4-5. Movements through each intersection, lane assignment and connectors.
    turning = {n for p in circles for n in nodes_near(p, 1.0)}
    connectors, approaches = [], []

    # The game's driving test on the street deck (regional.ts canMove), by the nearest road that is not a footway: by a
    # street, a point on the asphalt is on the road, and off it, within KERB of the road's half width, the point KERB
    # nearer its centre line must be on the asphalt. By a bridge or tunnel, even over a street, or where the deck has
    # no tile, the point must lie within that road's half width and LANE_SLACK beyond.
    segs, seg_road = [], []
    for r in region["roads"]:
        if r["kind"] in PEDESTRIAN:
            continue
        for p, q in zip(r["points"], r["points"][1:]):
            segs.append(LineString([p, q]))
            seg_road.append(r)
    seg_tree = sg.STRtree(segs)
    surface = lambda r: not (r.get("bridge") or r.get("tunnel") or r.get("layer")) and SURFACE.match(r["kind"])

    def on_road(pts):
        ok = sg.contains_xy(border, pts[:, 0], pts[:, 1])
        paved = sg.contains_xy(asphalt, pts[:, 0], pts[:, 1])
        for i in np.flatnonzero(ok):
            p = Point(*pts[i])
            k = int(seg_tree.query_nearest(p)[0])
            r, d = seg_road[k], segs[k].distance(p)
            if not surface(r) or (math.floor(pts[i][0] / deck_cell), math.floor(pts[i][1] / deck_cell)) not in deck_tiles:
                ok[i] = d < r["width"] / 2 + LANE_SLACK
            elif not paved[i]:
                foot = np.array(sg.get_coordinates(sg.shortest_line(p, segs[k]))[1])
                ok[i] = .001 < d <= r["width"] / 2 + KERB and bool(sg.contains_xy(asphalt, *(pts[i] + (foot - pts[i]) * min(KERB / d, 1))))
        return ok

    def curve(lane_a, lane_b, turn, path, corners, scale):
        """A chain of cubic Beziers from the stop line, on the lane centre, to the exit lane, through the middle of
        each road the movement crosses inside a merged box, so it keeps to the carriageway instead of cutting across
        medians. With corners, it also turns where the approach meets the first road inside the box, where the last
        meets the exit, or where the approach meets the exit; scale lengthens or shortens every handle."""
        unit = lambda v: v / (np.hypot(*v) or 1)
        q = [lane_a["xy"][-1]]
        t = [unit(lane_a["xy"][-1] - lane_a["xy"][-2])]
        right = lambda v: np.array([-v[1], v[0]])

        def bends(lane, head):
            """Where the road bends inside the box, beyond the stop line (head=False) or before the exit lane starts,
            the curve follows the lane through the bend."""
            link, (a, b) = lane["link"], lane["link"].span
            for i in range(1, len(link.xy) - 1):
                if (link.s[i] < a) if head else (link.s[i] > b):
                    v0, v1 = unit(link.xy[i] - link.xy[i - 1]), unit(link.xy[i + 1] - link.xy[i])
                    if np.dot(v0, v1) < math.cos(math.radians(BEND)):
                        q.append(link.xy[i] + right(unit(v0 + v1)) * lane["offset"])
                        t.append(unit(v0 + v1))

        def corner(x, d, off, always=True):
            """The corner between road x and the road d it runs into, so the curve turns there and not across the block."""
            if not always and np.dot(x.heading(True), d.heading(False)) > math.cos(math.radians(BEND)):
                return
            bend = x.heading(True) + d.heading(False)
            head = unit(bend) if np.hypot(*bend) > .2 else d.heading(False)
            q.append(node_xy[d.a] + right(head) * off * (1 if isinstance(corners, bool) else corners))
            t.append(head)
        if turn not in ("edge", "dead"):
            bends(lane_a, False)
        for k, d in enumerate(path):
            j = 0 if turn == "right" else min(lane_a["index"], d.count - 1) if turn == "through" else d.count - 1
            off = lane_offset(roads[d.piece.road]["width"], d.slots, j)
            if k:
                corner(path[k - 1], d, off)
            elif corners:
                corner(lane_a["link"], d, off, False)
            if d.length >= MID_WAYPOINT:
                mid, head = d.at(d.length / 2), unit(d.at(d.length / 2 + 1) - d.at(d.length / 2 - 1))
                q.append(mid + right(head) * off)
                t.append(head)
        if corners and turn not in ("u", "dead", "edge"):
            corner(path[-1] if path else lane_a["link"], lane_b["link"],
                   lane_b["offset"] if path else (lane_a["offset"] + lane_b["offset"]) / 2, False)
        if turn not in ("edge", "dead"):
            bends(lane_b, True)
        q.append(lane_b["xy"][0])
        t.append(unit(lane_b["xy"][1] - lane_b["xy"][0]))
        handles, samples, dense, length = [], [], [], 0.0
        for k in range(len(q) - 1):
            h0 = h1 = max(.5, HANDLE * float(np.hypot(*(q[k + 1] - q[k]))))
            # A turn up to 120 degrees reaches its handles toward the corner where the two lane lines meet, so it
            # rounds that corner tightly instead of swinging wide across the kerb. Sharper, that corner lies far out.
            cross = t[k][0] * t[k + 1][1] - t[k][1] * t[k + 1][0]
            if abs(cross) > math.sin(math.radians(THROUGH)) and np.dot(t[k], t[k + 1]) > -.5:
                gap = q[k + 1] - q[k]
                u = (gap[0] * t[k + 1][1] - gap[1] * t[k + 1][0]) / cross
                v = (t[k][0] * gap[1] - t[k][1] * gap[0]) / cross
                if u > 0 and v > 0:
                    h0, h1 = CORNER * u, CORNER * v
            p1, p2 = q[k] + t[k] * h0 * scale, q[k + 1] - t[k + 1] * h1 * scale
            handles += [*p1, *p2] + ([*q[k + 1]] if k < len(q) - 2 else [])
            fine = bezier(q[k], p1, p2, q[k + 1], 33)
            part = float(np.hypot(*np.diff(fine, axis=0).T).sum())
            samples.append(bezier(q[k], p1, p2, q[k + 1], max(2, math.ceil(part / SAMPLE) + 1))[1 if k else 0:])
            dense.append(bezier(q[k], p1, p2, q[k + 1], max(2, math.ceil(part / TEST_STEP) + 1)))
            length += part
        return {"via": len(q) - 2, "curve": handles, "length": length, "samples": np.concatenate(samples),
                "dense": np.concatenate(dense)}

    def connect(lane_a, lane_b, inter, turn, path=()):
        """The connector's curve: the plain one if all of it lies on the street deck, else the first of the
        tighter variants that does, else the one with the fewest samples off it."""
        best = None
        for corners, scale in VARIANTS if turn != "edge" else VARIANTS[:1]:
            c = curve(lane_a, lane_b, turn, path, corners, scale)
            off = int((~on_road(c.pop("dense"))).sum())
            if best is None or off < best[0]:
                best = (off, c)
            if not off:
                break
        connectors.append({"from": lane_a["id"], "to": lane_b["id"], "inter": inter, "turn": TURN[turn], "off": best[0],
                           **best[1]})

    def pair_lanes(a, e, cls, inter, path):
        n, m = a.count, e.count
        served = {"right": [0], "left": [n - 1], "u": [n - 1], "through": list(range(n))}[cls]
        for i in served:
            j = 0 if cls == "right" else m - 1 if cls in ("left", "u") else min(i, m - 1)
            connect(a.lanes[i], e.lanes[j], inter, cls, path)

    internal_out = defaultdict(list)
    for link in links:
        if link.piece.internal:
            internal_out[link.a].append(link)
    # A box holds its junction nodes and the ends of the roads inside it: where one way inside the box meets the next,
    # or a roundabout's way closes, the vertex has two arms and is no junction, but movements pass through it.
    box_nodes = defaultdict(set)
    for p in pieces:
        if p.internal:
            box_nodes[cluster_of[p.junction]].update((p.a, p.b))
    # A via-node rule forbids its movement through a box whatever path the search below finds for it, even one that
    # leaves the from way before the via node: from each approach that runs on along the from way to the via node,
    # to each exit the to way leads to from there.
    def run_on(link, way, back):
        """Approaches (back) or exits reached from a link along `way` inside the box, or where it ends inside, along
        the road carrying straight on."""
        found, stack, seen = [], [link], set()
        while stack:
            x = stack.pop()
            if x.id in seen:
                continue
            seen.add(x.id)
            if not x.piece.internal:
                found.append(x)
                continue
            nxt = [l for l in (arriving[x.a] if back else leaving[x.b]) if l is not x.reverse]
            ahead = lambda l: turn_class(angle(*((l.heading(True), x.heading(False)) if back else (x.heading(True), l.heading(False)))))
            stack.extend([l for l in nxt if way_of[l.piece.road] == way] or [l for l in nxt if ahead(l) == "through"])
        return found
    banned = {}
    for r in restrictions:
        if r["only"]:
            continue
        for n in r.get("nodes", ()):
            if n not in cluster_of:
                continue
            for x in arriving[n]:
                if way_of[x.piece.road] != r["from"]:
                    continue
                for y in leaving[n]:
                    if makes(r, x, y):
                        for a in run_on(x, r["from"], True):
                            for e in run_on(y, r["to"], False):
                                banned[a.id, e.id] = r

    def through_access(made, a, e, path):
        """Marks the connectors made for a street-to-street movement whose path crosses a parking aisle or driveway
        inside the box, so routing refuses them as it refuses one into an access lane."""
        if not (a.flags | e.flags) & FLAG["access"] and any(l.flags & FLAG["access"] for l in path):
            for c in connectors[made:]:
                c["flags"] = CONNECTOR["access"]
    movements, spare_u = 0, []
    for ci, members in enumerate(clusters):
        member = set(members) | box_nodes[ci]
        ins = [l for n in members for l in arriving[n] if not l.piece.internal]
        for a in ins:
            # Paths through the box, depth first, turning only where the via-node rules allow. Each exit keeps its
            # shortest path that no rule forbids, one that keeps off parking aisles and driveways if there is one.
            every, depth = defaultdict(list), {}
            stack, paths = [(a.b, [], {a.b}, False)], 0
            while stack and paths < MAX_PATHS:
                n, path, seen, acc = stack.pop()
                paths += 1
                last = path[-1] if path else a
                for e in leaving[n]:
                    if not e.piece.internal and allowed(last, e):
                        every[e.id].append(path)
                if len(path) < MAX_INTERNAL:
                    for d in internal_out[n]:
                        # Paths more than DETOUR roads longer than the shortest one known onto a road, the shortest
                        # with or without access pieces, are not followed.
                        k = (d.id, acc or bool(d.flags & FLAG["access"]))
                        if d.b in member and d.b not in seen and len(path) + 1 <= depth.get(k, len(path) + 1) + DETOUR \
                                and allowed(last, d):
                            depth[k] = min(depth.get(k, len(path) + 1), len(path) + 1)
                            stack.append((d.b, path + [d], seen | {d.b}, k[1]))
            options = []
            for e in (links[i] for i in every):
                if (a.id, e.id) in banned:
                    banned[a.id, e.id]["removed"] += 1
                    continue
                cls = "u" if e is a.reverse else turn_class(angle(a.heading(True), e.heading(False)))
                legal = sorted((p for p in every[e.id] if not forbidden(a, p, e)),
                               key=lambda p: (any(l.flags & FLAG["access"] for l in p), len(p)))
                if legal:
                    options.append((cls, e, legal[0]))
            options.sort(key=lambda o: len(o[2]))
            # A U-turn only where nothing else leaves (going round a loop back onto the approach itself does not
            # count, nor, from a street, a parking aisle or driveway, which routing never enters) or at a mapped
            # turning circle, and onto a retorno: another way leaving the same node. Through a median gap or back onto
            # the same road it is left out.
            street = not a.flags & FLAG["access"]
            if any(c != "u" and e is not a and not (street and e.flags & FLAG["access"]) for c, e, _ in options) \
                    and a.b not in turning:
                spare_u.extend((ci, a, *o) for o in options if o[0] == "u" and (o[1] is a.reverse or o[2]))
                options = [o for o in options if o[0] != "u" or (o[1] is not a.reverse and not o[2])]
            classes = {c for c, *_ in options}
            approaches.append({"link": a, "inter": ci, "control": "none", "phase": 0, "signals": 0})
            for cls, e, path in options:
                movements += 1
                made = len(connectors)
                if a.count == 1:
                    connect(a.lanes[0], e.lanes[0 if cls == "right" else e.count - 1 if cls in ("left", "u") else 0], ci, cls, path)
                elif cls == "through" or (cls in ("right", "left") and "through" in classes) or cls == "u":
                    pair_lanes(a, e, cls, ci, path)
                else:
                    # No straight-on movement: the right half of the lanes turns right and the left half left,
                    # or every lane takes the one side there is.
                    other = "left" if cls == "right" else "right"
                    half = [i for i in range(a.count) if (i < a.count / 2) == (cls == "right") or other not in classes]
                    for i in half:
                        connect(a.lanes[i], e.lanes[min(i, e.count - 1) if cls == "right" else max(0, e.count - a.count + i)], ci, cls, path)
                through_access(made, a, e, path)
    # A road leaving an intersection that no movement enters would be a trap the other way round: there the U-turn
    # left out above is the way in.
    entered = {c["to"] for c in connectors}
    for s in list(spare_u):
        ci, a, cls, e, path = s
        if not any(l["id"] in entered for l in e.lanes):
            movements += 1
            made = len(connectors)
            pair_lanes(a, e, cls, ci, path)
            through_access(made, a, e, path)
            entered.update(l["id"] for l in e.lanes)
            spare_u.remove(s)
    # Joins where one way meets the next, and U-turns at dead ends.
    for n in arms:
        if n in cluster_of:
            continue
        for a in arriving[n]:
            if a.piece.internal:
                continue
            outs = [e for e in leaving[n] if e is not a.reverse and not e.piece.internal and allowed(a, e)]
            for e in outs:
                for i in range(a.count):
                    connect(a.lanes[i], e.lanes[min(i, e.count - 1)], -1, "join")
            # A two-way road turns as at a dead end where nothing else leaves (a dead end, or a one-way road coming in),
            # where nothing else comes in (a one-way road going out), or, from a street, where only a parking aisle or
            # driveway leaves.
            into_access = not a.flags & FLAG["access"] and all(e.flags & FLAG["access"] for e in outs)
            no_way_in = not any(x is not a and not x.piece.internal for x in arriving[n])
            if a.reverse is not None and (not outs or no_way_in or into_access) and allowed(a, a.reverse):
                for i in range(a.count):
                    connect(a.lanes[i], a.reverse.lanes[min(i, a.reverse.count - 1)], -1, "dead")

    # A way out of a box that comes back into it without reaching another intersection (a service loop, a ramp, a
    # cul-de-sac with its dead-end U-turn) is part of the box for a via-node rule: a movement into it is dropped where
    # the way back leads on, through any number of such loops, to an exit the rule bans from the same approach.
    link_of = [lane["link"] for lane in lanes]
    outs_of = defaultdict(list)
    for c in connectors:
        outs_of[link_of[c["from"]].id].append(c)

    def back_into(x, ci):
        """Approaches of box ci reached from its exit x by joins and dead-end U-turns."""
        found, seen, stack = set(), {x.id}, [x]
        while stack:
            l = stack.pop()
            if l.b in cluster_of:
                if cluster_of[l.b] == ci:
                    found.add(l)
                continue
            for c in outs_of[l.id]:
                y = link_of[c["to"]]
                if y.id not in seen:
                    seen.add(y.id)
                    stack.append(y)
        return found

    def exits(x, ci, seen):
        """Exits of box ci reached from its exit x by way of the loops back into it, through any number of them."""
        out = set()
        for y in back_into(x, ci):
            if y.id not in seen:
                seen.add(y.id)
                for k in outs_of[y.id]:
                    if k["inter"] == ci:
                        out |= {link_of[k["to"]].id} | exits(link_of[k["to"]], ci, seen)
        return out
    stub_bans = set()
    for c in connectors:
        a, x = link_of[c["from"]], link_of[c["to"]]
        if c["inter"] < 0 or (a.id, x.id) in stub_bans:
            continue
        r = next((banned[a.id, e] for e in exits(x, c["inter"], {a.id}) if (a.id, e) in banned), None)
        if r:
            r["removed"] += 1
            stub_bans.add((a.id, x.id))
    connectors[:] = [c for c in connectors if (link_of[c["from"]].id, link_of[c["to"]].id) not in stub_bans]

    # A one-way road leaving a box that no movement may enter, where the map boundary does not cut it, is closed: a
    # restriction forbids every way in (30633050, a carriageway of Avenida das Nações Unidas entered only by a banned
    # U-turn), or nothing drivable comes into the box. Its lanes and connectors are left out and the lanes renumbered.
    entered = {link_of[c["to"]].id for c in connectors}
    shut = {l.id for l in links if l.lanes and l.reverse is None and l.a in cluster_of and not cut(l.a)
            and l.id not in entered}
    keep = [lane for lane in lanes if lane["link"].id not in shut]
    renumber = {lane["id"]: k for k, lane in enumerate(keep)}
    connectors[:] = [c for c in connectors if c["from"] in renumber and c["to"] in renumber]
    for c in connectors:
        c["from"], c["to"] = renumber[c["from"]], renumber[c["to"]]
    for k, lane in enumerate(keep):
        lane["id"] = k
    lanes[:] = keep
    approaches[:] = [ap for ap in approaches if ap["link"].id not in shut]
    spare_u[:] = [s for s in spare_u if s[1].id not in shut and s[3].id not in shut]
    for l in links:
        if l.id in shut:
            l.lanes = []
            leaving[l.a].remove(l)
            arriving[l.b].remove(l)
    closed_ways = sorted({way_of[links[i].piece.road] for i in shut})

    def main_component():
        """Lanes in the largest strongly connected component of the routable graph: connectors and changes to the
        neighbouring lane of a link, never into, out of or through a parking aisle or driveway, never at the map edge."""
        routable = [not lane["link"].flags & FLAG["access"] for lane in lanes]
        nexts = [[] for _ in lanes]
        for c in connectors:
            if routable[c["from"]] and routable[c["to"]] and not c.get("flags") and c["turn"] != TURN["edge"]:
                nexts[c["from"]].append(c["to"])
        for lane in lanes:
            if lane["index"] and routable[lane["id"]]:
                nexts[lane["id"]].append(lane["id"] - 1)
                nexts[lane["id"] - 1].append(lane["id"])
        comp = scc(len(lanes), nexts)
        biggest = Counter(comp).most_common(1)[0][0]
        return {i for i, k in enumerate(comp) if k == biggest}
    # A U-turn left out of a box above is put back where it joins a road to the rest of the network that otherwise
    # could not reach it or be reached from it: tried between the main component and the rest, and kept only where
    # taking it out again would shrink the main component.
    restored = []
    while True:
        main = main_component()
        back = [s for s in spare_u if (s[1].lanes[0]["id"] in main) != (s[3].lanes[0]["id"] in main)]
        if not back:
            break
        for s in back:
            ci, a, cls, e, path = s
            made = len(connectors)
            pair_lanes(a, e, cls, ci, path)
            through_access(made, a, e, path)
            restored.append(connectors[made:])
            spare_u.remove(s)
    size, kept_u = len(main), 0
    for made in reversed(restored):
        drop = {id(c) for c in made}
        connectors[:] = [c for c in connectors if id(c) not in drop]
        if len(main_component()) < size:
            connectors.extend(made)
            kept_u += 1
    movements += kept_u
    # The map boundary cuts roads. A two-way road cut there turns at its dead end like any other. A road the boundary
    # cuts that no connector leaves runs off the map, and one that no connector enters comes in from beyond it: each
    # that runs off is joined to the nearest that comes in, and each that comes in from the nearest that runs off.
    # These "edge" connectors are not driven; at one a car leaves the map and the runtime retires it.
    left_from = {c["from"] for c in connectors}
    entered = {c["to"] for c in connectors}
    off = [l for l in links if l.lanes and cut(l.b) and not any(x["id"] in left_from for x in l.lanes)]
    into = [l for l in links if l.lanes and cut(l.a) and not any(x["id"] in entered for x in l.lanes)]
    pairs = set()
    if off and into:
        for l in off:
            pairs.add((l.id, min(into, key=lambda e: math.dist(node_xy[l.b], node_xy[e.a])).id))
        for e in into:
            pairs.add((min(off, key=lambda l: math.dist(node_xy[l.b], node_xy[e.a])).id, e.id))
    for i, j in sorted(pairs):
        for k, lane in enumerate(links[i].lanes):
            connect(lane, links[j].lanes[min(k, links[j].count - 1)], -1, "edge")
    connectors.sort(key=lambda c: c["from"])

    # 5. Controls. Each signal, stop and give-way belongs to the approach whose downstream junction is nearest.
    approach_of = {ap["link"].id: ap for ap in approaches}
    piece_links = defaultdict(list)
    for link in links:
        if link.id not in shut:
            piece_links[id(link.piece)].append(link)

    def downstream(link, s):
        dist, cur = link.length - s, link
        while dist <= SIGNAL_REACH:
            n = cur.b
            if n in cluster_of:
                return dist, cur
            outs = [e for e in leaving[n] if e is not cur.reverse]
            if degree(n) != 2 or len(outs) != 1:
                return None
            cur = outs[0]
            dist += cur.length
        return None

    def upstream(link, s):
        """A signal standing past a junction on the far side, as Brazilian poles often do: the approach it faces
        is the one that crosses that junction straight onto this road."""
        dist, cur = s, link
        while dist <= SIGNAL_REACH:
            n = cur.a
            if n in cluster_of:
                ins = [a for m in clusters[cluster_of[n]] for a in arriving[m] if not a.piece.internal and a is not cur.reverse]
                if not ins:
                    return None
                return dist, min(ins, key=lambda a: abs(angle(a.heading(True), cur.heading(False))))
            outs = [e for e in arriving[n] if e is not cur.reverse]
            if degree(n) != 2 or len(outs) != 1:
                return None
            cur = outs[0]
            dist += cur.length
        return None

    signals, ped, signed = [], [], defaultdict(list)
    signalled = set()
    for osm_id, x, z, kind, direction in controls:
        best, places = None, []
        for n in nodes_near((x, z), .35):
            for p, k in vertex_pieces[n]:
                for link in piece_links[id(p)]:
                    if direction and link.sign != direction:
                        continue
                    s = float(p.s[k] if link.sign > 0 else p.length - p.s[k])
                    places.append((link, s, n))
                    d = downstream(link, s)
                    if d and (best is None or d[0] < best[0]):
                        best = (d[0], d[1], n)
        record = {"id": osm_id, "kind": kind, "x": x, "z": z, "inter": -1, "approach": -1, "dist": 0.0}
        far = None
        if best is None and kind == "traffic_signals":
            for link, s, _ in places:
                d = upstream(link, s)
                if d and (far is None or d[0] < far[0]):
                    far = d
        if far:
            record.update(inter=cluster_of[far[1].b], dist=far[0], approach=far[1].id)
            record["as"] = "farside"
            signalled.add(record["inter"])
        elif not places:
            record["as"] = "unmatched"
        elif best is None:
            record["as"] = "midblock"
            if kind == "traffic_signals":
                for link, s, _ in places:
                    if not link.piece.internal:
                        ped.append((link, s, x, z, len(signals)))
        else:
            dist, link, n = best
            ci = cluster_of[link.b]
            record.update(inter=ci, dist=dist)
            if dist < .5 and n in cluster_of:
                record["as"] = "junction"
            elif link.piece.internal:
                record["as"] = "internal"
            else:
                record["as"] = "approach"
                record["approach"] = link.id
            if kind == "traffic_signals":
                signalled.add(ci)
            else:
                signed[ci].append(record)
        signals.append(record)

    # Priority, signs and roundabouts at the unsignalled intersections; signal plans at the others.
    rank = lambda link: RANK.index(roads[link.piece.road]["kind"])
    kinds, plans = [KIND["priority"]] * len(clusters), []
    by_inter = defaultdict(list)
    for ap in approaches:
        by_inter[ap["inter"]].append(ap)
    for ci, aps in by_inter.items():
        if ci in signalled:
            kinds[ci] = KIND["signal"]
            for ap in aps:
                ap["control"] = "signal"
            continue
        ring = [ap for ap in aps if ap["link"].flags & FLAG["ring"]]
        exits_ring = any(e.flags & FLAG["ring"] for n in clusters[ci] for e in leaving[n])
        best = min(rank(ap["link"]) for ap in aps)
        if ring or exits_ring:
            kinds[ci] = KIND["roundabout"]
            for ap in aps:
                ap["control"] = "major" if ap["link"].flags & FLAG["ring"] else "yield"
        elif max(rank(ap["link"]) for ap in aps) - best >= RANK_GAP:
            for ap in aps:
                ap["control"] = "yield" if rank(ap["link"]) - best >= RANK_GAP else "major"
        else:
            kinds[ci] = KIND["right"]
            for ap in aps:
                ap["control"] = "right"
        for rec in signed[ci]:
            sign = "stop" if rec["kind"] == "stop" else "yield"
            if rec["as"] == "approach":
                approach_of[rec["approach"]]["control"] = sign
            elif rec["as"] == "junction":
                worst = max(rank(ap["link"]) for ap in aps)
                for ap in aps:
                    if rank(ap["link"]) == worst and ap["link"].b in nodes_near((rec["x"], rec["z"]), .35):
                        ap["control"] = sign
            else:
                continue
            if kinds[ci] != KIND["roundabout"]:
                kinds[ci] = KIND["signed"]

    for ci in sorted(signalled):
        aps = by_inter.get(ci, [])
        if not aps:
            continue
        axial = [math.degrees(math.atan2(*ap["link"].heading(True)[::-1])) % 180 for ap in aps]
        gap = lambda u, v: min(abs(u - v) % 180, 180 - abs(u - v) % 180)
        fit = None
        for axis in axial:
            groups = [gap(t, axis) <= gap(t, axis + 90) for t in axial]
            worst = max(min(gap(t, axis), gap(t, axis + 90)) for t in axial)
            if fit is None or worst < fit[0]:
                fit = (worst, groups)
        if fit[0] <= AXIS_TOL:
            phases = [[ap for ap, g in zip(aps, fit[1]) if g], [ap for ap, g in zip(aps, fit[1]) if not g]]
        else:
            phases = [[ap] for _, ap in sorted(zip(axial, aps), key=lambda v: v[0])]
        # The phase that carries the busiest approach runs first, so offsets line up a green wave along it.
        lead = max(aps, key=lambda ap: (ap["link"].count, -rank(ap["link"])))
        phases.sort(key=lambda ph: lead not in ph)
        cycle = CYCLE_MAJOR if min(rank(ap["link"]) for ap in aps) <= RANK.index("secondary") else CYCLE_MINOR
        weight = [sum(ap["link"].count for ap in ph) or 1 for ph in phases]
        spare = cycle - len(phases) * (AMBER + ALL_RED)
        greens = [max(MIN_GREEN, spare * w / sum(weight)) for w in weight]
        for k, ph in enumerate(phases):
            for ap in ph:
                ap["phase"] = k
        plans.append({"inter": ci, "greens": greens, "cycle": sum(greens) + len(phases) * (AMBER + ALL_RED),
                      "offset": 0.0, "lead": lead})
    # Green waves: signalled intersections led by the same named road start their lead phase at distance / limit.
    named = defaultdict(list)
    for plan in plans:
        road = roads[plan["lead"]["link"].piece.road]
        if road["name"]:
            named[road["name"]].append(plan)
    centre = lambda ci: node_xy[clusters[ci]].mean(axis=0)
    for name, group in named.items():
        if len(group) < 2:
            continue
        pts = np.array([centre(p["inter"]) for p in group])
        axis = np.linalg.svd(pts - pts.mean(axis=0))[2][0]
        order = sorted(group, key=lambda p: float(np.dot(centre(p["inter"]), axis)))
        t = 0.0
        for prev, plan in zip([None, *order], order):
            if prev:
                t += math.dist(centre(prev["inter"]), centre(plan["inter"])) / plan["lead"]["link"].speed
            plan["offset"] = t % plan["cycle"]

    # 6. Conflicts between connectors of one intersection whose samples come within CONFLICT metres.
    conflicts = []
    by_conn = defaultdict(list)
    for i, c in enumerate(connectors):
        if c["inter"] >= 0:
            by_conn[c["inter"]].append(i)
    for ci, ids in by_conn.items():
        pts = np.concatenate([connectors[i]["samples"] for i in ids])
        owner = np.concatenate([[k] * len(connectors[i]["samples"]) for k, i in enumerate(ids)])
        step = np.concatenate([np.linspace(0, connectors[i]["length"], len(connectors[i]["samples"])) for i in ids])
        us, vs = [], []
        for lo in range(0, len(pts), 1024):
            d = np.hypot(pts[lo:lo + 1024, None, 0] - pts[None, :, 0], pts[lo:lo + 1024, None, 1] - pts[None, :, 1])
            u, v = np.nonzero(d < CONFLICT)
            u += lo
            keep = owner[u] < owner[v]
            us.append(u[keep])
            vs.append(v[keep])
        u, v = np.concatenate(us), np.concatenate(vs)
        if not len(u):
            continue
        key = owner[u] * len(ids) + owner[v]
        order = np.argsort(key, kind="stable")
        key, su, sv = key[order], step[u][order], step[v][order]
        starts = np.flatnonzero(np.r_[True, key[1:] != key[:-1]])
        spans = [np.minimum.reduceat(su, starts), np.maximum.reduceat(su, starts),
                 np.minimum.reduceat(sv, starts), np.maximum.reduceat(sv, starts)]
        for j, k in enumerate(key[starts].tolist()):
            ca, cb = ids[k // len(ids)], ids[k % len(ids)]
            a, b = connectors[ca], connectors[cb]
            if a["from"] == b["from"]:
                continue  # connectors leaving one lane diverge from its stop line; implied, not stored
            conflicts.append((ca, cb, *(float(x[j]) for x in spans), 1 if a["to"] == b["to"] else 0))

    def unmatched(r):
        if not r.get("seen"):
            if r.get("past"):
                return "the via ways run on past one intersection, which a connector cannot check"
            if "nodes" in r and not any(n in cluster_of for n in r["nodes"]):
                return "the via node is not at an intersection"
            return "no approach on the from way reaches the via node"
        return "no movement onto the to way makes that turn at the via node"
    for r in restrictions:
        if not (r["removed"] or r["kept"]):
            r["why"] = unmatched(r)
            print(f"  restriction {r['id']} {r['kind']} matched no movement: {r['why']}")

    # Routing never enters a parking aisle or driveway: connectors into one, and street-to-street ones through one
    # inside a box (marked above), carry the flag the runtime refuses.
    access_lane = [bool(lane["link"].flags & FLAG["access"]) for lane in lanes]
    through = sum(1 for c in connectors if c.get("flags"))
    for c in connectors:
        c["flags"] = c.get("flags", 0) | (CONNECTOR["access"] if access_lane[c["to"]] and not access_lane[c["from"]] else 0)
    # Spawning: lanes in the main component (main_component: no access lanes or flagged connectors, no edge
    # connectors). A lane whose every connector is the U-turn at a dead end, or a join onto such a lane, only leads
    # up a cul-de-sac, and a lane without a connector of its own has no exit: neither spawns.
    main = main_component()
    outs = defaultdict(list)
    for c in connectors:
        outs[c["from"]].append(c)
    dead_end = [False] * len(lanes)
    while True:
        changed = False
        for lane in lanes:
            cs = outs[lane["id"]]
            if not dead_end[lane["id"]] and cs and all(c["turn"] == TURN["dead"] or c["turn"] == TURN["join"]
                                                       and dead_end[c["to"]] for c in cs):
                dead_end[lane["id"]] = changed = True
        if not changed:
            break
    for lane in lanes:
        lane["spawn"] = (lane["id"] in main and not access_lane[lane["id"]] and bool(outs[lane["id"]])
                         and not dead_end[lane["id"]])

    write(roads, cluster_of, links, lanes, connectors, clusters, kinds, hull_size, node_xy, approaches,
          plans, signals, ped, conflicts, {
              "pbf": checksum, "regional.json": sha(DATA / "regional.json"), "street-deck.bin": sha(DATA / "street-deck.bin"),
              "traffic-controls.json": sha(DATA / "traffic-controls.json")},
          {"restrictions": len(rels), "applied": sum(1 for r in restrictions if r["removed"] or r["kept"]),
           "noMatch": {r["id"]: r["why"] for r in restrictions if "why" in r},
           "intoAccess": sum(1 for c in connectors if c["flags"] & CONNECTOR["access"]) - through,
           "throughAccess": through, "restoredU": kept_u,
           "offDeck": sum(1 for c in connectors if c["off"] and c["turn"] != TURN["edge"]),
           "deadEndLanes": sum(dead_end), "noExitLanes": sum(1 for lane in lanes if not outs[lane["id"]]),
           "skipped": skipped, "stubBans": len(stub_bans), "closed": closed_ways, "movements": movements, "pieces": len(pieces),
           "internalPieces": sum(p.internal for p in pieces), "absorbed": absorbed,
           "junctionNodes": sum(junction(n) for n in parent),
           "chains": sum(1 for link in links if degree(link.a) != 2),
           "turningCircles": len(turning),
           "controls": {k: dict(Counter(s["as"] for s in signals if s["kind"] == k)) for k in ("traffic_signals", "stop", "give_way")},
           "kinds": {k: kinds.count(v) for k, v in KIND.items()}, "tagSplit": sorted(tag_split)})


def write(roads, cluster_of, links, lanes, connectors, clusters, kinds, hull_size, node_xy, approaches,
          plans, signals, ped, conflicts, sources, stats):
    sections = {}
    lane_links = [l for l in links if l.lanes]
    link_index = {l.id: i for i, l in enumerate(lane_links)}
    road_ids = [r["id"] for r in roads]
    first = np.zeros(len(lanes) + 1, dtype="<u4")
    for c in connectors:
        first[c["from"] + 1] += 1
    sections["links"] = {
        "road": np.array([l.piece.road for l in lane_links], "<u2"),
        "flags": np.array([l.flags for l in lane_links], "u1"),
        "lanes": np.array([l.count for l in lane_links], "u1"),
        "layer": np.array([roads[l.piece.road].get("layer", 0) for l in lane_links], "i1"),
        "firstLane": np.array([l.lanes[0]["id"] for l in lane_links], "<u4"),
        "speed": np.array([l.speed for l in lane_links], "<f4"),
        "length": np.array([l.span[1] - l.span[0] for l in lane_links], "<f4"),
        "from": np.array([cluster_of.get(l.a, -1) for l in lane_links], "<i4"),
        "to": np.array([cluster_of.get(l.b, -1) for l in lane_links], "<i4"),
    }
    counts = np.array([len(l["xy"]) for l in lanes])
    sections["lanes"] = {
        "link": np.array([link_index[l["link"].id] for l in lanes], "<u4"),
        "index": np.array([l["index"] for l in lanes], "u1"),
        "spawn": np.array([l["spawn"] for l in lanes], "u1"),
        "pointStart": np.concatenate([[0], np.cumsum(counts)]).astype("<u4"),
        "length": np.array([l["length"] for l in lanes], "<f4"),
        "offset": np.array([l["offset"] for l in lanes], "<f4"),
        "along": np.array([l["along"] for l in lanes], "<f4").ravel(),
        "connStart": np.cumsum(first).astype("<u4"),
    }
    sections["points"] = {"xz": np.concatenate([l["xy"] for l in lanes]).astype("<f4").ravel()}
    sections["connectors"] = {
        "from": np.array([c["from"] for c in connectors], "<u4"),
        "to": np.array([c["to"] for c in connectors], "<u4"),
        "inter": np.array([c["inter"] for c in connectors], "<i4"),
        "turn": np.array([c["turn"] for c in connectors], "u1"),
        "flags": np.array([c["flags"] for c in connectors], "u1"),
        "length": np.array([c["length"] for c in connectors], "<f4"),
        # Roads crossed inside a merged box. The curve holds, per Bezier segment, its two handles and then, except
        # for the last segment, the waypoint it ends at: 4 + 6 * via floats per connector.
        "via": np.array([c["via"] for c in connectors], "u1"),
        "curve": np.array([v for c in connectors for v in c["curve"]], "<f4"),
    }
    order = sorted(range(len(approaches)), key=lambda i: approaches[i]["inter"])
    approaches = [approaches[i] for i in order]
    ap_start = np.zeros(len(clusters) + 1, dtype="<u4")
    for ap in approaches:
        ap_start[ap["inter"] + 1] += 1
    plan_of = {p["inter"]: i for i, p in enumerate(plans)}
    sig_count = Counter(s["approach"] for s in signals if s["as"] in ("approach", "farside") and s["kind"] == "traffic_signals")
    centres = np.array([node_xy[m].mean(axis=0) for m in clusters])
    sections["intersections"] = {
        "xz": centres.astype("<f4").ravel(),
        "size": np.array(hull_size, "<f4"),
        "kind": np.array(kinds, "u1"),
        "nodes": np.array([len(m) for m in clusters], "<u2"),
        "approachStart": np.cumsum(ap_start).astype("<u4"),
        "plan": np.array([plan_of.get(ci, -1) for ci in range(len(clusters))], "<i4"),
    }
    sections["approaches"] = {
        "link": np.array([link_index[ap["link"].id] for ap in approaches], "<u4"),
        "control": np.array([CONTROL[ap["control"]] for ap in approaches], "u1"),
        "phase": np.array([ap["phase"] for ap in approaches], "u1"),
        "signals": np.array([sig_count.get(ap["link"].id, 0) for ap in approaches], "u1"),
    }
    green_start = np.concatenate([[0], np.cumsum([len(p["greens"]) for p in plans])]).astype("<u4")
    sections["plans"] = {
        "inter": np.array([p["inter"] for p in plans], "<u4"),
        "cycle": np.array([p["cycle"] for p in plans], "<f4"),
        "offset": np.array([p["offset"] for p in plans], "<f4"),
        "phaseStart": green_start,
        "green": np.array([g for p in plans for g in p["greens"]], "<f4"),
    }
    sig_kind = {"traffic_signals": 0, "stop": 1, "give_way": 2}
    sections["signals"] = {
        "osm": np.array([s["id"] for s in signals], "<f8"),
        "xz": np.array([(s["x"], s["z"]) for s in signals], "<f4").ravel(),
        "kind": np.array([sig_kind[s["kind"]] for s in signals], "u1"),
        "as": np.array([SIGNAL[s["as"]] for s in signals], "u1"),
        "inter": np.array([s["inter"] for s in signals], "<i4"),
        "approach": np.array([link_index.get(s["approach"], -1) for s in signals], "<i4"),
        "dist": np.array([s["dist"] for s in signals], "<f4"),
    }
    sections["pedestrian"] = {
        "link": np.array([link_index[l.id] for l, *_ in ped], "<u4"),
        "s": np.array([s - l.span[0] for l, s, *_ in ped], "<f4"),
        "signal": np.array([i for *_, i in ped], "<u4"),
    }
    cf = np.array(conflicts, dtype=float).reshape(-1, 7)
    sections["conflicts"] = {
        "a": cf[:, 0].astype("<u4"), "b": cf[:, 1].astype("<u4"),
        # s intervals on each connector, in decimetres
        "s": np.round(cf[:, 2:6] * 10).astype("<u2").ravel(),
        "kind": cf[:, 6].astype("u1"),
    }
    layout, blobs, at = {}, [], 0
    for name, cols in sections.items():
        layout[name] = {}
        for col, arr in cols.items():
            arr = np.ascontiguousarray(arr)
            pad = (-at) % 8
            blobs.append(b"\0" * pad)
            at += pad
            layout[name][col] = [arr.dtype.str.lstrip("<|"), at, int(arr.size)]
            blobs.append(arr.tobytes())
            at += arr.nbytes
    counts = {"links": len(lane_links), "lanes": len(lanes), "connectors": len(connectors),
              "intersections": len(clusters), "signalled": len(plans), "approaches": len(approaches),
              "conflicts": len(conflicts), "signals": len(signals), "pedestrianSignals": len(ped), **stats}
    header = json.dumps({"version": 1, "counts": counts, "sources": sources, "roads": road_ids, "sections": layout,
                         "flags": FLAG, "connectorFlags": CONNECTOR, "turns": TURN, "controls": CONTROL, "kinds": KIND, "signalAs": SIGNAL,
                         "timing": {"amber": AMBER, "allRed": ALL_RED, "pedCycle": PED_CYCLE, "pedRed": PED_RED}},
                        separators=(",", ":")).encode()
    header += b" " * ((-len(header) - 8) % 8)
    body = b"".join(blobs)
    (DATA / "lanes.bin").write_bytes(b"LANE" + len(header).to_bytes(4, "little") + header + body)
    print(json.dumps(counts, indent=1))
    print(f"lanes.bin {8 + len(header) + len(body):,} bytes")


if __name__ == "__main__":
    main()
