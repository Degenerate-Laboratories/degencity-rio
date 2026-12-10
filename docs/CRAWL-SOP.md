# Crawl SOP

A repeatable loop for improving a stretch of the world. Each pass is one **crawl**: walk a path a player would
actually take, find what is wrong, fix it, shoot the same path again, and decide whether the world got better or
worse. Then retro, then crawl again.

The point of the loop is the second half. Finding faults is easy. The failure mode is spending five passes fixing
faults by hand and ending with a world that only works because of five hand-placed exceptions. **A fix that only
works at the spot you were standing on is not a fix.** Every pass has to leave the systems that generated the fault
in a better state than it found them.

## The path

A crawl is always along a route a player takes, between two landmarks that exist in the game. Not a grid, not an
aerial sweep, not "the whole map". Example routes:

- Copacabana beach stop → Morro da Babilônia, on foot
- Ladeira dos Tabajaras foot (-1285, 5037) → the top (-780, 5698), driving
- Praia de Copacabana → Rua Euclides da Rocha → the Ladeira saddle, on foot

The route is data, not code. Write it as a list of world points and sample it at a fixed interval (45 m is the
current default). `scripts/tabajaras-walk.mjs` already does this for one route: it reads the real polylines from
`src/world/data/regional.json` and writes a shot plus a `positions.json` row per sample. A new route should be a new
entry in that script's route table, not a new script.

## The loop

### 1. Crawl
Shoot the route. One shot per sample, fixed camera recipe so shots are comparable pass to pass:
`time=11&weather=clear&pos=<x>,<z>,<yaw>&eye=6,0.06,0`. Record `name, x, z, yaw, distance` for every shot.
Save to `ref-material/crawl/<route>/<pass-number>/`.

Two rules learned the hard way on the Tabajaras pass:
- Sample from the road data. Guessing coordinates off a road's endpoints put the camera inside buildings.
- `?pos=` places the **player** at x,z and a car 2.6 m away, so a shot is from beside the centreline. Yaw is
  `atan2(dx, -dz)` down the tangent, because `controller.ts` sets `camera.rotation.y = -foot.yaw`.

### 2. Find
Review every shot of the pass. Log each fault with its position, its shot, and which system you think caused it.
Sort into two kinds, because they get fixed differently:

- **Geometry and render faults** — a car parked on grass, a road fragment floating with no ground under it, a flat
  untextured quad, a house sliced open, a tree inside a building. Something is wrong at one place.
- **System faults** — the houses sit off the road, the two roads are not joined, there is no alley network, the
  ground beside the road is unbroken grass. Nothing is broken at one place; the rules that place things produce the
  wrong result everywhere.

A fault with no position is not a finding. "The favela feels empty" is a system fault and belongs in the second
list.

### 3. Fix
Fix the faults, in system-first order. For each fault ask: *what rule would have to change so this could not happen
anywhere?* Fix that rule. Then fix the individual spots the rule missed.

- Change the generator, not the output. Data in `src/world/data/` is generated; edit the script under `tools/world/`
  and re-run it. Never hand-edit generated data.
- An exemption is a fix that names a place. If you write a coordinate, a radius, a "skip this" or a special case for
  one landmark, it goes in the retro list as debt, whether or not it unblocks the pass.
- If a check fails twice, stop and report the command and its output.

### 4. Re-crawl
Shoot the **same** route at the **same** samples. Same camera recipe. Different pass folder. Never re-shoot a
different route and call it the same pass — the comparison is the whole measurement.

### 5. Judge
Compare pass N against pass N-1, shot by shot, at the same sample. For each sample: better, same, or worse. Then
count.

- A pass is **better** if faults fixed outnumber faults introduced, and no previously-clean sample got worse.
- A pass is **worse** if any sample regressed, or if the fix count is lower than the previous pass while the fault
  count held.
- A pass that only moved faults around is **neutral**, not progress.

Record the verdict in the retro. "Looks better" is not a verdict.

### 6. Retro
Write it down, short. Three sections:

- **Fixed** — faults, with the shot that proves it.
- **Introduced or unresolved** — including anything that got worse.
- **Debt** — every exemption, hard-coded coordinate, special case and one-off workaround added this pass. This list
  is the reason the loop exists. Debt that is not paid down in a later pass becomes permanent.

Then pick the next crawl. If the debt list is long, the next crawl pays it down before finding new faults.

## What "better grammars" means here

The world is built by rules: road grading places lanes, a survey script places houses, a clearance buffer keeps
houses out of roads, a walker system places people. A crawl that fixes faults by editing the output makes the rules
worse, because the next person cannot tell what the rule is supposed to do.

A crawl that leaves better grammars does one of these:

- Tightens a rule so a whole class of fault becomes impossible (raise a clearance buffer so no house can enter a
  road anywhere).
- Adds a rule that did not exist (an alley network connecting two roads, so the community has an interior).
- Adds a check that fails when the rule is broken, so the next pass catches it without eyes on 50 screenshots.

If a pass did none of these, it was a cleanup, and it should be labelled one in the retro.

## Standing constraints

These carry over from `docs/HANDOFF-TABAJARAS.md` and `AGENTS.md`:

- Use `make` targets only. Do not run `npm` directly.
- **Never run `tools/world/prepare-babilonia.py`.** It rewrites every survey house and the shared masks.
- Never hand-edit files in `src/world/data/`.
- Do not touch Santa Marta (Léo's home) or Alto da Coruja (Tomé's compound).
- Crews and people are fictional. No real gang names or marks in any tracked file or in the game.
- Keep source references and reference screenshots out of the static game package. `ref-material/` is private.
- Do not commit, push or deploy unless asked.
- One task at a time. Verify, show the owner a screenshot, stop.

## Current routes

| Route | From | To | Sampled | Script |
|---|---|---|---|---|
| Tabajaras | Ladeira foot (-1285, 5037) | Ladeira top (-780, 5698) + Rua Euclides da Rocha | 45 m, 50 shots | `scripts/tabajaras-walk.mjs` |

Pass 1 is done: 50 shots in `ref-material/tabajaras-before/`, fault list in `docs/HANDOFF-TABAJARAS.md` task 1.
No verdict yet, because there is no pass 0 to compare against. Pass 1 is the baseline.