# Procedural car — parts specification (template model)

The **Jaguar** is the template: a code-modelled car with *every optional part turned on* — the most accessorised car
we can build. Every other procedural car copies this `CarDesign` and **simplifies by switching parts off**. The rule:

> A part is drawn **only if the design specifies it**. An omitted flag means "don't draw it" — no rear door, no
> antenna. We never fall back to the template to draw a part the model did not ask for.

Implemented in `src/gyms/driving/car-geometry.ts`: `CarDesign.parts` is a `PartFlags` set; `JAGUAR.parts` has all
flags on. `bodyParts()` / `detailMounts()` / `lampMounts()` gate each part on its flag and return raw geometry that
both renderers share — the race view (`procedural-car.ts`, three/webgpu) and city traffic + `/x spawn`
(`traffic-model.ts`, three). Same chassis, two renderers, as the `model-procedural-3d-cars` skill asks.

## Status legend

- ✅ **built** — geometry on the Jaguar now (structural: every car has it).
- 🔧 **flag** — optional part, `PartFlags`-gated; on for the template, off to simplify a model.
- 🟫 **merged** — read as part of a parent part (a pillar is the glass-canopy edge; a centre cap is the hub).
- ⬜ **skip** — not legible at the chase camera; cosmetic micro-detail, not worth the polygons. Catalogued, not built.

A new model only needs its numbers + a `parts` subset. Two axes stay open as **future flags**, noted below:
`fourDoor` (adds rear doors/windows; the Jaguar is a 2-door GT) and the fine lighting set (DRL/turn/fog/reverse).

## 1. Bodywork
| part | status | note |
|---|---|---|
| Body shell / bodywork | ✅ | lofted station table, arches cut in |
| Chassis | ⬜ | physics only, never visible |
| Hood / bonnet | 🔧 shutLines | seam at windshield base + nose creases |
| Front bumper · Rear bumper | ✅ | structural, both ends |
| Front grille | 🔧 frontGrille | across the nose |
| Lower grille / air intake / front splitter | 🔧 lowerGrille | one lower intake band |
| Fender · front fender · rear quarter panel | 🟫 | the body loft is one surface |
| Side skirts / rocker panels | 🔧 sideSkirts | slim panel between the wheels |
| Roof | 🔧 roofPanel | painted panel over the glass canopy |
| Roof rails | ⬜ | none on a fastback; future flag |
| Trunk / boot · trunk lid | 🔧 shutLines | rear-deck seam |
| Rear spoiler | 🔧 rearSpoiler | painted lip (takes the driver's colour) |
| Rear diffuser | 🔧 rearDiffuser | dark block + 3 fins |
| Wheel arches | ✅ | cut into the lower body edge |
| Body panel seams / panel gaps | 🔧 shutLines | hood, trunk, doors |
| Side air vents · underbody · mud flaps · fuel/charge door | ⬜ | not legible at distance |

## 2. Glass
| part | status | note |
|---|---|---|
| Windscreen · rear windshield · side windows | ✅ | one glass canopy on the belt line |
| Quarter windows · window frames · A/B/C pillars | 🟫 | the canopy edges read as these |
| Windshield tint | ✅ | dark mirror-glass material |
| Window seals/trim/molding · defroster · rain sensor · glass antenna · vent windows | ⬜ | micro-detail |

## 3. Lighting
| part | status | note |
|---|---|---|
| Headlights (housing + lens) | ✅ | recessed, white emissive, flush on the nose |
| Tail lights | ✅ | continuous red emissive bar + housings |
| Brake lights · reverse lights | 🟫 | CarView drives the tail bar's emissive on brake |
| DRL · turn signals · fog · third brake · side markers · plate lights · reflectors · washers | ⬜ | future lighting flag set |

## 4. Mirrors, wipers, accessories
| part | status | note |
|---|---|---|
| Left + right door mirror (housing + glass) | 🔧 mirrors | stalk + head each side |
| Windscreen wipers / blades | 🔧 wipers | two blades at the windshield base |
| Wiper arms | 🟫 | read as the blade |
| **Shark-fin antenna** | 🔧 sharkFin | *adam's one checked item* — on the rear roof |
| Interior mirror · mirror indicators/adjust · rear wiper · fluid nozzles · parking/cameras/radar · puddle lights | ⬜ | not visible or interior |

## 5. Doors and access
| part | status | note |
|---|---|---|
| Front left + right door | 🔧 shutLines | seams mark the doors |
| Door handles | 🔧 doorHandles | chrome, at the belt line |
| Rear doors (+ rear windows) | ⬜ | Jaguar is a 2-door GT; `fourDoor` future flag |
| Door mirror mounting base | 🟫 | the mirror stalk |
| B/A/C pillar · window frames | 🟫 | canopy edges |
| Door locks · keyholes · hinges · seals · trim · molding · protection strips · D-pillar | ⬜ | micro-detail / n/a |

## 6. Wheels, tyres, brakes
| part | status | note |
|---|---|---|
| 4 wheels (FL/FR/RL/RR) | ✅ | shared wheel, spun about X, steered at front |
| Tyre + sidewall | ✅ | dark rubber cylinder |
| Rim · spokes · hub | ✅ | steel dish, 5 spokes, hub |
| Centre cap · hubcap · arch liner | 🟫 | read as the hub / rim dish / arch cut |
| Brake disc/caliper/pads/shield | ⬜ | hidden behind the rim at this scale |
| Spare · tread · lettering · nuts · valve stem · pressure sensor | ⬜ | micro-detail / none |

## Backlog — customization shop (adam, 2026-12-04, idea; not built)

> "thinking on customizing our ride, can we have a wheel catalog for class of cars? also accessories, so we could go
> to a shop and custom our muffler/wheels/accessories, change lights?"

Today accessories are **compile-time** `PartFlags` on the `JAGUAR` constant, wheels are one fixed style, lights are
baked; only paint is per-driver at runtime. A shop would make these runtime + persisted. What it touches:
- A **per-car customization config** (chosen flags, wheel style, light colour), kept in the soft account
  (localStorage, no server — per AGENTS), layered over the car's base `CarDesign`.
- A **wheel-style registry**: `buildWheel`/`proceduralWheel` keyed by style id (star, mesh, dish…), offered by car class.
- **Muffler/exhaust + accessory toggles** = already flags; expose them. **Lights** = tail/DRL colour + a light kit.
- A **shop venue** (like the existing garage/venues) to preview and apply; apply path into CarView + traffic.

**Open (for review):** per-car-class catalog vs universal fit? persist per owned car or one loadout? does traffic show
the player's custom car (it already renders the spawned one) or only CarView? cost/economy or free? how many wheel
styles at launch? Keep it inside the OpenGame single-player, offline, no-payment rules.

## Making a second car
1. Copy `JAGUAR` to a new `CarDesign` (new `length`/`width`/`axles`/`body` table/`cabin`).
2. Set `parts` to the subset that model has — leave a flag **off** and that part is not drawn.
3. Add the model id to `proceduralModels`, give `designOf()` the new branch, add a `CarSpec` and traffic dimensions.
No new geometry code: the catalogue above is shared.
