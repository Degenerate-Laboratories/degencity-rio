# Handoff: build the crawl harness

You are building the harness that runs the Crawl SOP ([CRAWL-SOP.md](CRAWL-SOP.md)) at scale. The rules are designed
([WORLD-RULES.md](WORLD-RULES.md)). The machinery does not exist.

The owner's framing: a strong model builds the harness so weaker inference runs the loop inside it. **The harness is
the product.**

This host has large parallelism and weak per-agent context. So: many agents, each with one small job and a small
output. No agent should need more than one file or two images in context.

---

## Facts, verified against the code

An earlier draft of this handoff got four things wrong. These are the corrected facts, each checked by an independent
reader against the source. Trust these over any earlier note.

### 1. The climb-table edit is not a no-op

`residential` `.15 → .13` and `living_street` `.15 → .13` tighten **1,138 roads** that do reach the grader
(residential 1,021, living_street 117). The 1,070 figure circulated earlier was wrong — it came from counting only
`regional.json` and missing the 555 district roads that `regional.ts:172-178` merges in.

What *is* inert:
- `unclassified:.15` — equals the `?? .15` default it replaced. A silent change.
- The RANK additions — equal the `?? 1` default.
- `cycleway:.10` — unreachable at the one place `RoadGrade` reads `CLIMB`. All 140 cycleways are filtered out by
  `pedestrianRoads` (`geography.ts:34`) before `RoadGrade` is built (`regional.ts:199`). They are **not** dropped
  from the world; they still reach `babiloniaLanes` and the District segments. The entry is dead only at that one
  read.

### 2. The bake fingerprint bug — fixed in the working tree

`gradeFingerprint` (`src/world/road-grade-bake.ts`) hashed node positions, natural heights, held points and edge
count. It never hashed `CLIMB`, `RANK` or `REACH`. Editing those tables changed the solve while the fingerprint still
matched, so `--check` passed and the game silently kept the old roads. The file's own comment — *"a stale bake can
only make a boot slower, never change the roads"* — was false for table edits.

The working tree now passes the sorted table values into the fingerprint. **Proof it fires:** `make check` now prints
`Road grade bake is stale: solving at boot. Run make bake-road-grade.` where it previously passed silently.

`src/world/data/road-grade.b64` is still dated 2026-12-03 and must be re-baked with `make bake-road-grade`.

One note on the fix's shape: hashing the *derived* per-edge arrays (`ek`, `rise`, `er`) would be more direct than
hashing the table values, since those are what the solve actually reads. Either works; the derived arrays catch any
future input the tables produce, not just the three constants.

### 3. Pass 1 no longer exists

All 50 route shots in `ref-material/tabajaras-before/` are dated 19:xx today — they are the pass 2 re-shoot. The
pass 1 baseline is gone. Only 7 unrelated shots in that folder are from 00:52.

Because the bake was silently stale, pass 2 rendered the same roads as pass 1 would have. **That folder can serve as
the new pass 1.** Import it as `pass-0` and never rewrite it.

### 4. Where the checks live

`make check` runs `tsc --noEmit` plus two scripts. It does **not** run the bake check. That lives in
`check:worldgen` (`package.json:31`), which also runs under `prebuild`. So "make check passes" says nothing about the
bake, and a rule bug in `check:worldgen` would block every build.

New invariant checks belong in `make check`, not `check:worldgen`.

---

## What to build — and what not to

Three designs were scored against "can a weak model run a full loop without a damaging judgement call". The smallest
won. Build only this:

### 1. Three make targets, fixed outputs

The model never picks a path or a folder. Every target writes where it says.

- `make crawl ROUTE=tabajaras` — shoots into the next free `ref-material/crawl/<route>/pass-N/`. **Refuses a
  non-empty folder.** Runs the bake check first and creates no folder if the bake is stale.
- `make judge ROUTE=tabajaras` — compares the last two passes, writes `verdict.json`. **Refuses if only one pass
  exists**, and prints why.
- `make check` — gains the invariant checks (below).

### 2. Pixel diff before any model judges

Renders are deterministic enough for this: walkers use a seeded LCG (`public-walkers.ts` → `random(231994)`;
`venue-kit.ts` `random()` is a seeded LCG). So an unchanged sample is provably unchanged.

- Diff every sample first. Mark unchanged samples automatically.
- Send **only changed samples** to a vision judge. This cuts judge fan-out from 50 agents to a few.
- This gives the "reports that it changed nothing" requirement for free: **zero changed samples means a no-op fix.**

Use ImageMagick `compare -metric AE` with a geometry crop that excludes the HUD band (the clock, cash and job text
change every run). The crop is a recipe constant, not something to tune per pass.

### 3. Measure noise before trusting any diff

Shoot the same build twice. If samples differ between two runs of an identical build, the diff is comparing noise
and no judge — model or pixel — can work. Settle this before building the judge. Walker seeding is confirmed;
traffic seeding is not.

### 4. Invariant checks that run both ways

About 15 lines, in `make check`:
- Flag a road kind that reaches the grader with no `CLIMB`/`RANK` entry. **This catches the original 61% gap.**
- Flag a table entry nothing reaches. **This catches `cycleway`.**
- Flag an explicit entry equal to its default — a silent change like `unclassified:.15`. **This catches fact 1.**
- No drawn building overlaps a road.

### 5. Fixes stay with the strong model

Weaker models crawl, audit and judge. **Fixes are made by the strong model.** Fixes edit generator scripts and the
shared grade solve, which is where a weak model does damage.

### 6. Defer fill measurement

The four fill metrics in `WORLD-RULES.md` are not needed for two judged loops. Add them when a crawl has to rank
regions.

---

## Cut from earlier designs

These were proposed and rejected. Do not build them without a reason.

- **A `?freeze` flag** touching `main.ts`, `light.ts`, `regional-city.ts`, `forest.ts` and `hud.ts` to force
  determinism. The heaviest piece in the largest design, and its premise was wrong: the public build has no strip
  mechanism, so it would ship. Replace with one repeat per sample.
- **A state hash over `git HEAD` + `git diff` + `git status` that refuses a dirty tree.** Under `AGENTS.md` a weak
  agent cannot commit, so this blocks every loop — and it cannot pass right after a fix lands, which is exactly when
  comparison matters.
- **An owner-approval gate, a retro target, a ledger, a `make loop` driver, and `make check ROUTE=`** (which shadows
  the existing repo-wide `make check`). The retro is the strong model's step, not a target.
- **A standalone solve harness duplicating the Vite SSR path.** Fold any per-edit proof into `check-grade-tables`.
- **NMS fault clustering, K-repeat doubling, a lock directory, JOBS parallelism knobs.** Guards against a weak agent
  the design already excludes.
- **A negative-test suite for the guards themselves.** Prove each guard fires once, by hand, then move on.

---

## The two failures this harness must make impossible

Both happened on the first loop run. Both are harness bugs, not model bugs.

1. **Pass 2 overwrote the pass 1 baseline.** `scripts/tabajaras-walk.mjs` hard-codes
   `const out = "ref-material/tabajaras-before"` and re-runs write into it. The judge then correctly refused to
   invent a verdict. That refusal must become the only possible outcome.
   - The walk script takes an output directory. It refuses a non-empty one.
   - It currently writes `positions.json` (line 50) **before** `mkdir` (line 52), so a fresh folder crashes. Fix the
     order.
2. **A rule was added that the code path never reaches.** See fact 1. No rule lands without a check that proves it
   fires. A table entry nothing reads is not a fix. **Report "this changed nothing" as a valid outcome** — the
   first loop's honest result was close to a no-op, and that is better than a fix that looks applied.

---

## Definition of done

1. A route is data, not code. Adding a second route is one entry, not a new script.
2. A pass archives before the next runs, and no run can overwrite a predecessor.
3. The judge produces a per-sample verdict and a count, or refuses with a reason.
4. `make check` fails if a drawn building overlaps a road, or a road kind reaches the grader with no `CLIMB` entry,
   or a table entry is unreachable or equals its default.
5. A rule that changes nothing reports that it changes nothing.
6. **Two consecutive loops run end to end, the second judged against the first, unattended.**

Item 6 is the real test. Everything else is scaffolding for it.

---

## Standing constraints

One copy, binding on every step. From `AGENTS.md` and the owner:

- Use `make` targets only. Never run `npm` directly. No PM2.
- **Never run `tools/world/prepare-babilonia.py`.** It rewrites every survey house and the shared masks.
- Never hand-edit files in `src/world/data/`. Change the script under `tools/world/` and re-run it.
- Do not touch Santa Marta (Léo's home) or Alto da Coruja (Tomé's compound).
- Crews and people are fictional. No real gang names or marks in any tracked file or in the game.
- Keep reference screenshots and concept boards out of the static game package. `ref-material/` is private and
  git-excluded.
- The game stays playable offline solo from the static build. No browser TTS; bundled recordings only.
- Do not commit, push or deploy unless asked.
- If a check fails twice, stop and report the command and its output.
- The owner reviews media: fix, verify, show a screenshot, stop. **The unattended loop in item 6 means the harness
  runs without a human between passes — it does not mean the owner stops reviewing what lands.** Reconcile the two
  by having the loop produce passes and verdicts, and the owner accept or reject.

---

## Known-broken, not yours

`make check-worldgen` fails on `Canopy encroaches on a building -4_13 1019886101`. Verified pre-existing: it fails
identically with the grade changes stashed. Cause is uncommitted Tabajaras block data from another session. Do not
chase it as part of this work; report it if it blocks you.

`make check` passes on the current tree.