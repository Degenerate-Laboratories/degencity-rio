"""Lane rules shared by the street deck paint (compile-streets.py) and the traffic lane graph (compile-lanes.py),
so cars drive between the painted dividers."""

# Width of one painted lane when a road carries no lanes tag, and the narrowest lane the paint allows.
LANE_WIDTH, NARROWEST = 3.45, 2.6


def lane_count(width, tagged=0):
    """Lanes across the whole carriageway: the tagged count, else one per LANE_WIDTH, never narrower than NARROWEST."""
    lanes = int(tagged or max(1, round(width / LANE_WIDTH)))
    return max(1, min(lanes, int(width / NARROWEST)))


def lane_offset(width, lanes, i):
    """Offset to the right of the centreline of lane i, counted from the right kerb, of a carriageway painted as
    `lanes` equal lanes. The paint draws its dividers at width*(k/lanes - 0.5), so this is a divider gap's centre."""
    return width * (.5 - (i + .5) / lanes)


def split_lanes(width, tagged, oneway, forward=0, backward=0):
    """Lanes along and against the way, and the number of equal lanes the carriageway is divided into.
    A two-way road gives the far side of the paint's centre line (lanes//2) to the opposite direction,
    and at least one lane to each direction. When only one of lanes:forward and lanes:backward is tagged, the lanes
    stay the paint's (the tagged total, else the width rule, never narrower than NARROWEST, and at least two): the
    other direction gets what is left of them, and at least one lane. When both are tagged, their sum is still never
    narrower than NARROWEST: over that, the lanes are shared in proportion, at least one each way."""
    lanes = lane_count(width, tagged)
    if oneway:
        return (lanes, 0, lanes) if oneway == 1 else (0, lanes, lanes)
    if forward and backward:
        total = min(forward + backward, max(2, int(width / NARROWEST)))
        side = min(max(1, round(total * forward / (forward + backward))), total - 1)
        return side, total - side, total
    if forward or backward:
        total = max(2, lanes)
        side = min(forward or backward, total - 1)
        return (side, total - side, total) if forward else (total - side, side, total)
    if lanes < 2:
        return 1, 1, 2
    return lanes - lanes // 2, lanes // 2, lanes


# Road class rank for priority, most important first. A link keeps its parent's rank.
RANK = ["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service"]

# Default limits in m/s when a way has no maxspeed, the table from src/world/traffic-network.ts.
SPEED = {"residential": 8.7, "living_street": 5.2, "service": 4.7, "tertiary": 10, "secondary": 11.8, "primary": 13,
         "unclassified": 8.8, "trunk": 15.5, "primary_link": 8, "secondary_link": 8, "tertiary_link": 7.5, "trunk_link": 9,
         "motorway": 17.5, "motorway_link": 10.3}
