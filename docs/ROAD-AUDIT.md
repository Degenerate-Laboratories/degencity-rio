# Street and movement audit · 14 December 2026

Four separate decisions affect travel in Rio. The road network supplies a grade, the renderer decides which triangles to show, the physics engine supplies wheel contact and the controller chooses a floor and checks obstacles. A route can be connected on the map while one of those checks fails.

Run `npm run audit:roads` from the project root. This uses local game data and requires no browser. For positions and road IDs, run the two scans separately with different report paths.

```sh
RIO_REPORT=/tmp/rio-streets.json node tools/world/audit-roads.mjs
RIO_REPORT=/tmp/rio-crossings.json node scripts/check-road-layers.mjs
```

## Ordinary streets

The scan samples each in-bounds, at-grade section at one-metre intervals along its centre and up to 80 cm either side. It covers 3,532 ways with a combined source length of 365.2 km across 237 tiles. The six detail districts and the connecting streets are all represented. The old world had 366,931 at-grade positions. The new world has 366,735. Some approaches moved to a separate bridge or tunnel mesh. The second scan checks those structures.

| Finding | Previous checkout | Updated |
| --- | ---: | ---: |
| No centre asphalt triangle | 1,642 | 0 |
| Missing asphalt at either tyre, outside a reserved venue | 49 | 0 |
| Centreline obstructed at 87 cm radius on land | 44 | 0 |
| Centreline obstructed at 34 cm radius on land | 35 | 0 |
| Floor more than 40 cm from the asphalt | 30 | 0 |
| Rise or drop over 32 cm in one metre | 464 | 77 |
| Height difference over 35 cm across the two tracks | 2,941 | 160 |

The most severe one-metre change fell from 2.86 m to 0.59 m. The maximum difference across the tracks fell from 1.89 m to 0.88 m. These are roughness flags. A steep, continuous slope can exceed either threshold. The check reports five samples at the edge of the reserved Santos Dumont terminal and one road endpoint on the marina water boundary separately. The quay and terminal remain solid. This checks static ground and district access. Parked vehicles, traffic and temporary mission props require a playthrough.

Santa Teresa, Santos Dumont and Santa Marta now grade the surveyed parts of each district. Venue floors, stairs, house entries and the aqueduct still have explicit elevations. Overlapping carriageways share a height constraint before the ground is cut. Fourteen detailed building outlines were set back, including two across service drives. Walls, roofs and movement use the same corrected rings.

## Bridges, tunnels and ramps

The crossing check casts wheel rays through actual Rapier triangles in both directions and compares each result with the walker's floor. It covers 320,640 samples on 434 roads, including 105 complete routes and 444 cell boundary crossings. The original tunnel mask removed entire streets above a bore. A height check now keeps roads with sufficient clearance. The vehicle mesh uses the renderer's separate rules for road and sidewalk faces. The two forks at Túnel Velho also needed a local change to the lower approach.

| Crossing check | Previous checkout | Updated |
| --- | ---: | ---: |
| Samples with any warning | 21,684 | 28 |
| Missing wheel contact | 15,455 | 0 |
| Walking height change over 45 cm | 454 | 5 |
| Wheel height change over 45 cm | 205 | 8 |
| Walking and wheel heights differ by over 40 cm | 4,930 | 19 |

The scan advances at most 50 cm at a time. One sample can trigger several warnings. A deviation over 60 cm from the intended surface also counts. A separate set of 492 samples at 25 cm intervals checks both sides of the joins at Túnel Novo and Rua Cosme Velho under the Rebouças viaduct. Previously those joins had lips of 39 cm and 61 cm respectively. Both now pass the 20 cm step limit in both directions. Run `node cityscan/probe.mjs cityscan/tunnel-passage.mjs` for moving vehicles through Túnel Velho, Túnel Novo and Túnel do Pasmado.

### Tunnel clearance follow-up · 14 December

Run `node scripts/check-tunnel-clearance.mjs` to sample the road centre and four lateral positions approximately every metre from 42 m before a portal to 26 m inside. The check intersects the generated terrain, street tiles, sidewalks, decks, linings and portal triangles with a 48 cm wide box spanning 34 cm to 3.85 m above the lane. It also casts Rapier rays to check wheel support within 50 cm of the lane height. Set `RIO_REPORT` to a JSON file to locate failures. The test covers static road geometry and excludes moving objects and buildings.

| Approach scan | Before | After |
| --- | ---: | ---: |
| Samples across 26 portal transitions | 9,140 | 9,210 |
| Samples with an intrusion or wheel warning | 216 | 0 |
| Portals with at least one warning | 11 | 0 |

The earlier wheel checks missed banks and walls above road level. At the north end of Túnel Velho the second carriageway joins a shared gallery. It lacked a separate portal, so the cut on Rua Doutor Sampaio Corrêa stopped short beneath Rua Real Grandeza. Of 40 flagged samples there, 34 intersected terrain and 28 had wheel warnings, with overlap between those groups. Both roads now cross at independent heights of 8.61 m and 13.87 m at game coordinates (−1220, 5107.85). Walkers and wheels agree on both levels.

WebGPU previews caught a separate streaming defect after the static checks passed. On arrival the 32 m terrain mesh remained across both Velho and Rebouças while the outer cells streamed in. Camera rays hit that old terrain at z 5115 and z 2794. The renderer now retires those faces as soon as the local ground arrives and prioritizes adjoining portal cells. Detailed buildings and distant silhouettes use the same opening test. The clearance script also checks two offending Velho footprints and a third that stays above the vault. Fresh WebGPU previews confirmed an open sightline on arrival at both sites and a clear drive into Velho. Check these views immediately after a jump and again once streaming has settled.

Both approaches now share the excavation. Bridges continue to their banks, split ramps leave their inner edge clear and the lower bend at Velho moves west by up to 2.9 m. At Novo the upper road rises over both cuts. At Santa Bárbara the wall stops at the merge. The paved shoulder increased from 0.75 m to 1.8 m per side, with the visual lining and driving surface following the same taper. The roof rises from 5.7 m to 6.2 m. The wider clearance and adjusted alignment changed the number of eligible samples. Rebuild the grade with `node tools/world/bake-road-grade.mjs` after editing road coordinates.

All ten moving runs passed with recovery disabled. The test follows the preceding station's floor as it leaves a tunnel, because using the last underground height for the entire 18 m beyond Velho sampled the lower branch under the climbing car. The citywide layer scan recorded 16 warnings over 320,652 probes, with no missing tyres or abrupt walking steps. Seven wheel steps and 13 walking height differences remain, including samples with both warnings. The separate ordinary street scan recorded 78 rough steps and 133 cross-slope warnings over 366,719 positions. Its highest step was 0.54 m and its largest difference across the tracks was 0.86 m.

## Walking and driving

The walking regression presses real controller keys against synthetic walls at twelve headings and checks the actual stair profiles at Praia Vermelha and Alto da Coruja. At a 45° approach six wall orientations previously stopped the walker. All twelve now cover 5.23 m along the wall in two seconds with full body clearance. Steady movement measured 3.85 m/s at 30, 60, 90, 120 and 144 Hz. A parked car still blocks its own level. Crouching, jumping and camera easing leave the physical floor unchanged.

All 30 directed trips between parked cars pass at 104,905 positions with three chassis checks each. The campaign motorcycle also covered the 715 m from the SUV to Aurélio’s yard in Chrome with scripted steering, traffic cleared and no recovery. The route reached 34 km/h. That run checks a specific mission and does not simulate everyday traffic.

`node scripts/check-drive-city.mjs 55 105` runs a separate stress test on all five circuits. It steers an AI car over the road meshes with no scenery, traffic or fallback ground. The test resets a car that leaves the surface or stops making progress. Each pair below gives the results at requested speed caps of 55 and 105 km/h. Rough marks count centreline metres with a step over 25 cm or a change in slope over 10 cm per metre.

| Circuit | Rough marks | Departures | Body strikes |
| --- | ---: | ---: | ---: |
| Três Túneis | 16 | 0 / 0 | 0 / 1 |
| Rebouças | 87 | 0 / 0 | 1 / 6 |
| Aterro | 31 | 0 / 0 | 0 / 0 |
| Atlântica | 0 | 0 / 0 | 0 / 0 |
| Volta da Lapa | 6 | 0 / 0 | 0 / 0 |

All five centre lines had continuous ground. Stalls fell from 4 / 2 to 0 / 0 and departures from 10 / 21 to 0 / 0. A departure is recorded when the car falls more than 2.5 m below the expected route. None of the ten final runs needed a reset. The test driver aims at the centre line. There were still wide turns, body strikes and short losses of wheel contact, especially on Rebouças at the higher speed.

Fixing the road joins and adjusting AI steering and braking left three departures at each speed. The shortest routes asked drivers to reverse 167° at Rebouças and 171° at Aterro. Both now use existing return loops. Rebouças also took an unnecessary loop before the ramp. Its 4.1 m ramp borrowed a parallel road’s 10.3 m width, giving rivals an unrealistic estimate of how much space they had. Only overlapping road surfaces can widen a junction now. Rivals account for narrow bends when they start braking. The route audit checks all joins, including the end of a lap, for turns of 150° or more before smoothing.
