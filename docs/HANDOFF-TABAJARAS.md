# Handoff: the Tabajaras favela

Part of [MILESTONE-COPA.md](MILESTONE-COPA.md), step 3. Written for a model doing one task at a time.

## Rules
- Do **one task**, verify it, show the owner a screenshot, stop. Do not start the next task in the same pass.
- Use `make` targets only. Do not run `npm` directly. Do not commit, push or deploy unless asked.
- **Never run `tools/world/prepare-babilonia.py`.** It rewrites every survey house and the shared masks; running it
  now would delete the Tabajaras houses.
- Never hand-edit files in `src/world/data/`. Change `tools/world/prepare-tabajaras.py` and re-run it.
- Crews and people are fictional. No real gang names or marks in any tracked file or in the game.
- Do not touch Santa Marta (Léo's home) or Alto da Coruja (Tomé's compound).
- If a check fails twice, stop and report the command and its output.

## Where things stand (2026-12-08)
Done, uncommitted: **1,183 survey houses** added on the hillside. The game draws them as hillside houses on its own
(negative building id: see `src/world/regional-city.ts`, `"hillside"`), with sheet roofs and water tanks, and keeps
trees off them. `make check` passes. Not yet walked on foot, driven, or timed.

| Command | What it does |
|---|---|
| `make dev PORT=4410` | run the game |
| `make prepare-tabajaras` | dry run: how many houses would be added |
| `make prepare-tabajaras TAB_ARGS=--write` | write the data (safe to re-run) |
| `make check-tabajaras` | prove no existing building or mask cell was lost (compares with the last commit) |
| `make shot-tabajaras` | helicopter screenshot to `artifacts/tabajaras/after.png` |
| `make check` | type and logic checks |

Undo the houses: `git checkout -- src/world/data` (only if nothing else there has uncommitted changes).

World coordinates are metres, +x east, +z south. Open any spot with `http://127.0.0.1:4410/?pos=<x>,<z>,<yaw>`.
To fly: press `/`, then `X`, type `heli1`. Roads in `src/world/data/regional.json`:
- Ladeira dos Tabajaras: from (-780, 5698) up through (-879, 5559) to (-1285, 5037)
- Rua Euclides da Rocha: (-1239, 5243) to (-1432, 5726)

## Task 1 — walk it

Walk and ride both roads above, end to end. Write a list in this file: position, and what is wrong (house floating
or sunk, house in the road, invisible wall, road buried or stepped, tree inside a house, bare grass between homes).
Change no code. **Done:** the list has a position and a screenshot for each problem.

### Task 1 result (2026-12-09)

Walked 2,143 m of mapped road at 45 m intervals: `scripts/tabajaras-walk.mjs` samples the real polylines from
`src/world/data/regional.json` (ids `way/42161338/0` 176 m, `way/622500513/0` 966 m, `way/105181614/0` 143 m,
`way/42161336/0` 858 m) and writes 50 shots plus `ref-material/tabajaras-before/positions.json` (name, x, z, yaw,
distance along the road) into `ref-material/tabajaras-before/`. No code changed; `make check` passes.

Note on the capture: `?pos=` puts the **player** at x,z and a car 2.6 m away, so a shot is taken from beside the
road centreline, not on it. Yaw is `atan2(dx, -dz)` down the road tangent (`controller.ts` sets
`camera.rotation.y = -foot.yaw`). The first pass used the inverted angle and looked backwards; corrected before
these shots were taken.

| # | Position | Shot | What is wrong |
|---|---|---|---|
| 1 | (-1207, 5184), 720 m up the Ladeira | `ladeira-main-0720.png` | The survey houses sit **off** the road, up the slope to the right, behind a line of trees. From the road the community reads as distant buildings on a green hill, not as fabric you can enter. This is the isolation the owner reported. |
| 2 | (-1573, 5345), 360 m along Euclides da Rocha | `euclides-rocha-0360.png` | Same: houses only on the far side, the near slope is bare grass and trees. Two roads crossing open hill, no third connection between them. |
| 3 | (-1291, 5156) and (-1174, 5177) | `ladeira-main-0630.png`, `-0765.png` | The Ladeira switches back on itself within 120 m and the two runs are not joined by any path. A pedestrian has no way across the saddle between them. |
| 4 | Whole climb | `air-over-favela.png`, `isolation-from-distance.png` | From the air the hill shows road traces on bare green. The 1,183 houses exist in the data but do not form streets; there is no alley network, so the community has no interior. |
| 5 | (-1000, 5400) area, 450 m up | `ladeira-main-0450.png` | Road furniture (lamps, benches, kiosk) is present and correct, but the ground beside it is unbroken grass with no kerb, pavement or threshold between road and hill. |

Not found in this pass: no house floating or sunk, no house standing in a road, no invisible wall, no tree inside a
house, no buried or stepped lane. The geometry the task-2 list worries about is clean. **The problem is placement and
connection, not ground error.** Task 2 as written (raise the `.65` clearance, widen `BOXES`) will not fix items
1–4; it needs an alley/path network between the roads, which is authoring, not a buffer change.

## Task 2 — fix what task 1 found
- Missing homes at an edge: widen a box in `BOXES` at the top of `prepare-tabajaras.py`, restore the data, re-run.
- Houses in a road: raise the road clearance (`.65` buffer) in the same script.
- Floating or sunk homes, buried lanes: read how Babilônia does it (`src/world/regional.ts`, search
  `babiloniaLanes`; `src/world/babilonia-relief.ts`). Propose the change to the owner before editing terrain.

**Done:** every item in the list is fixed or marked as accepted by the owner. `make check` passes.

## Task 3 — make it feel lived in
Small, code-built additions along the two roads only: overhead wire bundles, hanging laundry, wall lamps that light
at night, painted walls in varied colours, a few stalls and parked motorcycles. Then more residents: see
`src/world/public-walkers.ts`, where `inBabilonia` raises the number of people. Add the HUD place name next to
"Morro da Babilônia · Leme" in `src/client/main.ts`: "Ladeira dos Tabajaras · Copacabana" (and its Portuguese entry
in `src/content/interface-pt-BR.json` if names there are listed).
**Done:** day and night screenshots from the street; nothing blocks the road.

## Task 4 — frame rate
Measure at (-1100, 5330) on High and on Low, before and after task 3, same view. **Done:** the numbers are written
here. If the added detail costs more than 10 percent, reduce it before going on.

## Task 5 — the crew's base (only after the owner accepts tasks 1 to 4)
Move the rival crew's meeting place from Santa Marta to a flat spot on the Ladeira. Show the owner the spot first.
- Place: `aurelioBar` in `src/campaign/rival-places.ts`
- Set: `src/campaign/rival.ts` (`addSet(c,aurelioBar,…)`), built by `src/campaign/rival-boteco.ts`
- Text: search `Rua Jupira` and `Santa Marta` in `src/campaign/` and update only rival-route lines, plus
  `src/content/interface-pt-BR.json` and `docs/CAMPAIGN-GAMEPLAN.md`. Spoken lines that change need new recordings:
  list them, do not synthesise speech in the browser.

**Done:** `skip2`, choose the rival lead, the marker leads to the Ladeira and the meeting plays.

## Not in this handoff
The new gang boss, the casa de show and the new missions.

## Pass 2 verdict

**Not judged: there is no pass 2.** As of 2026-12-09 the only Tabajaras shots on disk are pass 1, in
`ref-material/tabajaras-before/` (50 samples: ladeira-upper 4, ladeira-main 22, ladeira-lower 4, euclides-rocha 20).
There is no `ref-material/crawl/<route>/<pass>/` folder and no second `positions.json` anywhere in the repo.
CRAWL-SOP step 5 needs a per-sample verdict against an earlier pass of the same route; there is nothing to compare,
so no better/same/worse count exists. The SOP also says pass 1 is the baseline and has no verdict of its own.

What was checked instead:

- **The climb-table fix (`src/world/road-grade.ts`, 2026-12-09 19:46).** `CLIMB` gained `residential:.13`,
  `living_street:.13`, `unclassified:.15`, `cycleway:.10`; `RANK` gained `residential/living_street/unclassified:1`
  and `cycleway:0`. All four Tabajaras roads have kind `residential` (3) or `living_street` (1), so if they were
  in the graded network their rise constraint would change from the `?? .15` fallback to `.13` and their rank from 1
  to 1 (residential) / 0 (living_street).
- **They are not in the graded network.** The graded network is built from `map.roads` (`geography.ts`), which
  `road-grade.ts` indexes by region block; the Tabajaras block `-5_13` was not in `regional.json.buildingCells`
  until 2026-12-09, and the 1,183 houses are negative ids drawn as `hillside`. Confirming "does not affect them
  yet" still needs the bake re-run and a look at one graded shot, because `CLIMB` is consulted for *every* road
  with kind `residential` that is fed to the solve, and the bake fingerprint now includes the new tables. The
  committed bake `road-grade.b64` (2026-12-03) predates the fix; a bake whose fingerprint differs is ignored and
  the solve re-runs at load.
- **Data.** `regional.json` roads are byte-identical to HEAD for all four Tabajaras ids. The only regional data
  change is `buildingCells` gaining `-5_13` and `buildingCount` 19,881 → 21,064.

To get a real verdict: run `make shot-tabajaras`-style capture for pass 2 into a new pass folder with the same
`positions.json` and camera recipe (`time=11&weather=clear&pos=<x>,<z>,<yaw>&eye=6,0.06,0`), then re-run this step.

## The crew's base (task 5, done 2026-12-09, owner asked for it directly)

Bar do Aurélio now stands at the back of a walled yard at the Ladeira's top hairpin, (-1314, 5160), turned to face
the road. The yard is `tabajarasYard` in `src/world/geography.ts`: a forecourt pad (levels the ground to the road's
58.1 m and keeps survey houses off) and a tree clearing. Walls, gate, slab, tables and crates are in
`crewYard()` in `src/campaign/rival-boteco.ts`. Three of Aurélio's people stand in the yard until the van muster.
`barMark` in `src/campaign/rival-places.ts` now turns plan points by `barYaw`, so the set can face any road.
Saves at the Rua Jupira bar move to the yard on load (`src/campaign/save.ts`).

## Routes driven (2026-12-09)

Headless car on the rendered street mesh (`RIO_VIA="x,z;..." node scripts/check-drive-city.mjs 45`):

| Route | Result |
|---|---|
| Farol do Lido → Siqueira Campos → Ladeira → yard | finishes; no flights; 2 strikes at the lower hairpin (-1199, 5185) |
| Yard → Ladeira → Siqueira Campos → Av. Atlântica | finishes; no flights; kerb strike at the Copa end corner (-883, 5558) |
| Yard → Bete's loading bay (Aires Saldanha) | same as above |
| Lido → Túnel Velho → Real Grandeza → Ladeira foot | **9.2 m step** onto the Rua Real Grandeza bridge over the tunnel approach (-1210, 5109): the deck has no ramps. Strikes and a stuck car there. |

The two Ladeira hairpins, (-1294, 5158) and (-1171, 5181), turn with a 4–5 m centreline radius. The test line's
20 m smoothing cuts them, so its "no ground" reports there are the test, not the world; a player takes them slowly.
Open: the Real Grandeza bridge, and the ground-level look (lawn, sparse houses, no retaining walls).
