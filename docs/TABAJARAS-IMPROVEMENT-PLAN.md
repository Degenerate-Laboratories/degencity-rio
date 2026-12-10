# Tabajaras favela improvement plan

**Problem (from before-shots):** The 1,183 houses are in, but the area reads as isolated survey data, not a lived-in favela. The roads dead-end into the hill, there are no organic paths or walkways, and the community is cut off from the surrounding city fabric.

**Owner's ask:** Better paths, walkways, more realistic favela character, and better authoring so players can actually reach and move through the community.

**References:** Mini World Rio captures in `ref-material/downloads/miniworld-rio/` show the dense organic street network and favela texture we're missing. Before-shots in `ref-material/tabajaras-before/` document the current isolation.

---

## What's already in place (don't break)

- **1,183 survey houses** from the 2013 IPP building survey (`prepare-tabajaras.py`), drawn as hillside houses with sheet roofs and water tanks.
- **Two mapped roads:** Ladeira dos Tabajaras and Rua Euclides da Rocha (coords in `regional.json`).
- **Collision and ground height** follow the houses and terrain.

**Never re-run `prepare-babilonia.py`** — it will delete the new houses.

---

## Task 1: Walk and ride both roads (diagnose, don't change yet)

**Goal:** Find every place the roads, houses, or ground break: floating houses, houses in the road, invisible walls, buried or stepped lanes, bare grass between homes, dead ends that should connect.

**Method:**
1. Spawn at the foot of Ladeira dos Tabajaras (-1285, 5037). Walk up and drive both roads end to end.
2. Screenshot every problem. Log position and what's wrong (see `docs/HANDOFF-TABAJARAS.md` task 1 format).
3. Check Rua Euclides da Rocha (-1239, 5243 to -1170, 5180) the same way.
4. **Do not change code yet.** This is the defect list.

**Done:** A list in `docs/HANDOFF-TABAJARAS.md` with a position and screenshot for each problem. `make check` passes (no code changed).

---

## Task 2: Connect the roads and fix the ground

**Goal:** Make the two roads reachable, walkable and drivable end to end, with no floating houses, buried lanes, or dead ends.

**Changes:**
- If houses float or sink: read how Babilônia grades its ground (`src/world/regional.ts`, search `babiloniaLanes`; `src/world/babilonia-relief.ts`). Propose the terrain change to the owner before editing.
- If houses are in the road: raise the road clearance buffer in `prepare-tabajaras.py` (currently `.65`), re-run `make prepare-tabajaras TAB_ARGS=--write`.
- If a road dead-ends into a hill or building: propose a connection (a new pedestrian path, a widened turn, a short service road) and get owner approval before authoring.
- Add **missing homes at an edge** by widening `BOXES` in `prepare-tabajaras.py` if the survey left gaps.

**Done:** Every item in task 1's list is fixed or marked accepted by the owner. `make check` passes. Drive and walk both roads with no blocked paths.

---

## Task 3: Add lived-in detail (wires, laundry, people)

**Goal:** Make the community feel occupied and authentic without blocking the roads.

**Changes (all along the two roads only):**
- **Overhead wire bundles:** procedural lines from utility poles, sagging between houses. Use the same technique as the city's power lines if one exists.
- **Hanging laundry:** small cloth meshes clipped to wires or railings, varied colors.
- **Wall lamps** that light at night: emissive meshes on building walls near doors.
- **Painted walls in varied colors:** already in the house materials; ensure no house is plain gray.
- **A few stalls and parked motorcycles:** small code-built meshes beside the road, not blocking traffic.
- **More residents:** in `src/world/public-walkers.ts`, where `inBabilonia` raises the resident count, add `inTabajaras` with the same bump. Test at day and night.
- **HUD place name:** next to "Morro da Babilônia · Leme" in `src/client/main.ts`, add "Ladeira dos Tabajaras · Copacabana". Portuguese entry in `src/content/interface-pt-BR.json`.

**Done:** Day and night screenshots from the street at (-1100, 5330). Nothing blocks the road. `make check` passes.

---

## Task 4: Measure frame rate

**Goal:** Prove the added detail costs under 10% frame time.

**Method:**
1. At (-1100, 5330), capture frame time on **High** and **Low** graphics, before and after task 3.
2. Use the browser dev tools' frame timing, or a script that logs `performance.now()` deltas over 100 frames.
3. If the cost is over 10%, reduce detail before going on: fewer wires, fewer laundry meshes, fewer lamps, fewer residents.

**Done:** Numbers written in `docs/HANDOFF-TABAJARAS.md`. If over 10%, the reduction is applied and re-measured.

---

## Task 5: Move the rival crew's base here (only after owner accepts tasks 1–4)

**Goal:** Move the rival gang meeting place from Santa Marta to a flat spot on the Ladeira, so the rival lead plays in this community.

**Changes:**
- **Place:** `aurelioBar` in `src/campaign/rival-places.ts`.
- **Set:** `src/campaign/rival.ts` (`addSet(c,aurelioBar,…)`), built by `src/campaign/rival-boteco.ts`.
- **Text:** Search `Rua Jupira` and `Santa Marta` in `src/campaign/` and update only rival-route lines, plus `src/content/interface-pt-BR.json` and `docs/CAMPAIGN-GAMEPLAN.md`. Spoken lines that change need new recordings: list them, do not synthesize speech in the browser.

**Done:** With `skip2`, choose the rival lead, the marker leads to the Ladeira and the meeting plays. `make check` passes.

---

## Not in this plan

- The new gang boss, the casa de show, and the new missions (deferred to a separate milestone).
- Re-authoring the entire favela from scratch. We're improving the survey houses and adding detail, not replacing them.

---

## Suggested next step

Start with **task 1**: walk and ride both roads, screenshot every problem, and write the list. That tells us whether the ground needs regrading, whether the roads need connections, or whether the houses need repositioning. I can help drive that task or automate a walk-through if you want.