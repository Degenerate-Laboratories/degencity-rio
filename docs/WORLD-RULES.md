# World rules: general fixes, not exemptions

The Crawl SOP ([CRAWL-SOP.md](CRAWL-SOP.md)) finds faults. This is the standard for fixing them: **a rule that makes
a class of fault impossible, not a change at one spot.**

Two rules are being built here, because both were confirmed in the code rather than assumed:

1. A building that would overlap a road does not render. Built 2026-12-10 for buildings a street's centreline crosses: tools/world/drop-street-buildings.mjs removes them at bake time (28 buildings) and check:worldgen fails if one returns; edge encroachments (130) remain.
2. A road that would not be smooth and correct is overridden — the ground moves, not the road.

Then a third, which turns "this area feels empty" into a number: **fill level**, measured, and filled by a solver
where the solver can help.

---

## Rule 1 — a building may not overlap a road

### What exists now

`tools/world/prepare-tabajaras.py` already rejects survey houses that intersect a road. Lines 42–48:

```python
hit+=[roads[i] for i in streets.query(poly) if poly.intersection(roads[i]).area>.6]
if hit:
    left=set_precision(poly.difference(union_all(hit).buffer(.65)),.5)
    best=max((g for g in getattr(left,"geoms",[left]) if g.geom_type=="Polygon"),key=lambda g:g.area,default=None)
    if best is None or best.area<max(14,poly.area*.35) or best.buffer(-1.15).is_empty:continue
    poly=best
```

Three weaknesses, all general:

- **`.65` is a magic number** with no stated meaning. It is not a kerb line, not a legal clearance, not derived
  from anything.
- **The `.35` survival test is arbitrary.** A house that loses 66% of its footprint to a road is still kept, if the
  remainder is over 14 m². That produces the slivers and half-houses that read as mistakes.
- **It runs at authoring time only.** The rule is baked into the data. Any later change — a new road, a widened
  road, a re-run of a different survey — silently reintroduces overlap, and nothing catches it.

### The rule

Make it a stated, checked invariant rather than a filter buried in one script.

- **Clearance is derived, not chosen.** A house may not come within `kerb + shoulder` of a carriageway edge, where
  the shoulder is the same `SHOULDER = 6` m the road grader already uses (`src/world/road-grade.ts:5`). One number,
  already meaning something, instead of a second number meaning nothing.
- **A house is dropped whole, or not at all.** No clipping to a remainder. If the overlap takes more than a stated
  fraction of the footprint, the house does not exist. This removes the sliver class entirely instead of tuning the
  threshold that produces it.
- **The rule is checked at runtime, not only at authoring time.** A building whose footprint intersects a road is
  not drawn. This is the part that makes the system able to "never show mistakes": the authoring script can be
  wrong, or the data can be hand-edited, or a road can move, and the render still cannot show an overlap.
  Enforcement lives where buildings are drawn, so it covers every source of buildings, not just the Tabajaras
  survey.
- **A check proves it.** A script that fails if any drawn building overlaps a road, run from `make check`. Without
  this the rule decays the first time someone edits generated data by hand.

### Why runtime and not only authoring time

Authoring time is one script's opinion. Runtime is the render. A rule enforced only in the generator is a rule the
generator can violate. The overlap faults found in `euclides-rocha-0000.png` — a wall filling the frame, a house
half inside the road — are exactly what a runtime test catches and an authoring filter does not.

---

## Rule 2 — the ground moves, the road does not

### What is wrong now, confirmed

The Tabajaras roads are **not in any graded network.** Verified against the data:

| Road | Length | In `babilonia-access-roads.json`? |
|---|---|---|
| `way/42161338/0` Ladeira dos Tabajaras | 176 m | no |
| `way/622500513/0` Ladeira dos Tabajaras | 966 m | no |
| `way/105181614/0` Ladeira dos Tabajaras | 143 m | no |
| `way/42161336/0` Rua Euclides da Rocha | 858 m | no |

So they get no retaining banks, no gutters, no terracing, no cut-and-fill. They are drawn as a flat asphalt ribbon
laid over unmodified survey ground. That is why `euclides-rocha-0000.png` shows a dark asphalt rectangle sitting on
green grass with no bank under it, and why the road edges read as raw lawn.

Two more general faults in the same code:

- **61% of the mapped roads have no climb limit.** `CLIMB` in `src/world/road-grade.ts:11` is keyed by road kind:
  `{motorway:.06, trunk:.07, primary:.09, secondary:.11, tertiary:.13, service:.17}`. Counted against
  `regional.json`, **3,858 of 6,357 roads** have a kind absent from that table:

  | Kind | Roads | In `CLIMB`? |
  |---|---|---|
  | `service` | 1,299 | yes |
  | `residential` | 956 | **no** |
  | `tertiary` | 351 | yes |
  | `secondary` | 347 | yes |
  | `trunk` | 242 | yes |
  | `primary` | 229 | yes |
  | `living_street` | 114 | **no** |
  | `cycleway` | 134 | **no** |
  | `unclassified` | 60 | **no** |
  | `motorway` | 31 | yes |
  | plus `footway` 2,057, `steps` 396, `path` 98, `pedestrian` 43 — pedestrian kinds, graded elsewhere |

  Every Tabajaras road is `residential` or `living_street`, so all of them fall through to the `?? .15` default at
  line 65. A steep favela street and a flat suburban one are graded by the same rule, and 956 residential streets
  citywide share the fault. This is not a Tabajaras bug; it is a table with holes in it.
- **`RANK` has the same hole** (line 12). A side street's standing is also `?? 1` by default.

### The rule

- **A road is always in a graded network.** A mapped road that is not drivable-grade is a mapping gap, not a design.
  The fix is to add the road class to the network, not to hand-place banks.
- **Every mapped road kind has a climb limit.** A kind missing from `CLIMB` is a bug, not a default. The table must
  cover every kind that appears in `regional.json`, and a check must fail when a road's kind is absent. This is the
  general form of "this road is too steep" — the next steep street is covered by the same rule.
- **Where surveyed ground is steeper than the limit, the ground is cut or filled to the limit.** That is what
  `RoadGrade` already does for the kinds it knows (`SHOULDER` flat beside the asphalt, `BLEND` back to natural
  slope). Extending the network and the table extends the behaviour for free. No new geometry code should be needed
  for the banks; they exist and work, they are simply never invoked for these roads.

### Why override the ground and not the road

A road that bends to follow the ground produces switchbacks, cross-fall and a surface a car cannot hold. A road
graded to a stated maximum produces a straight line the ground is cut to meet. The second is what every real graded
hill street does, and it is what the existing grader already computes. Do not author a new road shape when the
grader can produce a correct one.

---

## Rule 3 — fill level, measured and filled

"Empty" and "sparse" are currently opinions read off screenshots. They should be numbers, because a number can be
checked, and a number can be solved.

### Measure

For a region, count occupancy on a grid:

- **Built fill** — fraction of cells covered by a building footprint.
- **Road fill** — fraction of cells within road clearance.
- **Reachable fill** — fraction of built cells connected to a road by a path. This is the one that catches the
  Tabajaras fault: the houses are built, but unreachable, so reachable fill is near zero while built fill is not.
- **Edge density** — built fill at the boundary of the region, which is what makes a community read as isolated
  rather than as a gap in the city.

Report per region, per pass. A crawl then has a number to move, and the verdict in the SOP is arithmetic instead of
"looks better".

### Fill

Where the measure says a region is under-filled, fill it by rule, not by hand:

- **WFC where the pattern is the hard part.** Wave function collapse is the right tool for the alley network and
  the block interior: given the road edges as constraints and the surveyed houses as fixed cells, collapse produces
  a connected, non-overlapping, locally-varying street pattern that follows the contour. Hand-authored alleys on a
  966 m climb will not hold together; a constraint solver will.
- **Simple packing where it is not.** Between two roads on a steep slope, the constraint is spacing and clearance,
  not pattern. Poisson-disk along the contour is enough and much cheaper than WFC. Do not reach for WFC where
  spacing solves it.
- **Never fill a road clearance.** The solver takes the road buffer as a forbidden set, same as Rule 1.

### The constraint that makes this safe

Every fill rule is checked by the same checks as Rule 1: no building in a road, no unreachable building, no
building off the graded ground. **A fill that cannot violate the invariants is a fill that can be run again.** That
is what makes it a system rather than a one-off layout.

---

## Order of work

1. Road class and climb table (Rule 2's data hole) — smallest change, unblocks the banks and gutters that already
   exist.
2. Runtime no-overlap enforcement plus its check (Rule 1) — makes the invariant true regardless of authoring.
3. Fill measurement (Rule 3's measure) — no world change, gives every later pass a number.
4. Alley solving (Rule 3's fill) — only after 1–3, because a solver run on ungraded ground produces more faults.

Each step is one task in the Crawl SOP: fix, re-crawl, judge, retro.

## Not decided yet

- Whether `residential` and `living_street` should share one climb limit or be separate. Real favela streets are
  steeper than the 15% default assumes, but the correct number needs the survey's actual slopes, not a guess.
- Whether WFC runs at authoring time (baked into data, checked in) or at load (flexible, slower). Authoring time is
  the default here, because the game must stay playable offline from the static build.