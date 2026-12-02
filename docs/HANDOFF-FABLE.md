# Handoff to Fable · 2026-12-01

The [Santa Marta campaign home brief](CAMPAIGN-HOME-HANDOFF.md) is the current build target for the prologue set and explains the updated layout and interaction decisions.

DegenCity Rio is an original Three.js WebGPU open-world crime game set in Rio, single player and offline. It is entered in OpenGame Game Jam #1 (Action & adventure), which closes **18 Dec 2026, 11:59 pm PT**. Work on branch `epic/e11-g1-slice`; the last commit is `595f77a`. `main` and degencity.ai are behind and have not been merged.

Read first: [AGENTS.md](../AGENTS.md), [GAMESHEET.md](../GAMESHEET.md), [docs/FUN-DAY.md](FUN-DAY.md) (the plan, with the owner's plot at the end), and [docs/STORY.md](STORY.md) (how the screenplay becomes play).

## The owner's latest note, and your first job

> "this is not brazilian favela"

They said this after playing the new prologue: the room and the hillside read as generic, not as Santa Marta. Make the prologue's place unmistakably a Rio favela. That means the room the game opens in, the view from its window, and the lane where the prologue hands over the city.

What the screenshots show now:
- **The room** (`casa` in [src/client/interiors.ts](../src/client/interiors.ts)) is 8 × 6 m with smooth cream plaster, a red and white checkerboard floor (Farol's boteco tiles), and an aluminium window wall the full width. It has a white counter and a clean ceiling. It reads like a diner or an office, not a home built by hand on a laje.
- **The outside**: the hillside houses ([src/world/hillside-buildings.ts](../src/world/hillside-buildings.ts), mapped from OSM) are flat-coloured boxes with blue water tanks, surrounded by forest. The vocabulary is missing.

**What a favela room has.** Use it with restraint and keep the jam rules in mind:
- Bare or half-rendered red **tijolo baiano** (hollow brick), with mortar squeezed out of the joints.
- A rendered patch, painted one bright colour, that stops partway up a wall.
- A small window with a grille, or a sliding aluminium one, rather than a glass wall. The view is still the payoff, so keep one good opening onto the city.
- Ceramic floor tiles in beige or terracotta, cracked, with mismatched replacements.
- A curtain on a wire instead of a door to the shower; plastic chairs; a beliche or a double bed with a printed sheet.
- An old fridge with magnets, a two-burner stove on a gas bottle, and a TV on a rack.
- A saint or a team flag (fictional crest only), a calendar, washing on a line, a fan, exposed electrical conduit, and a single bare bulb.

**What the hill has:**
- Houses stacked on houses, with rebar sticking up out of unfinished upper floors (**laje** roofs). Blue Fortlev-style water tanks, but generic, with no brand.
- Narrow **becos** and stepped lanes. A tangle of electrical wires (**gatos**) strung between poles.
- Satellite dishes, clotheslines, corrugated fibre-cement roofs, painted walls in faded blue, green, pink and yellow, and graffiti tags (original, nothing readable as a real gang).
- Motorbikes parked at the foot of the stairs, small shops (a barbearia, a birosca bar, an açaí stand), and kites at dusk.

**Where to make the changes:**
- The house's `build()` is in [src/client/casa.ts](../src/client/casa.ts) (`casa`), with its textures and furniture recipes in [casa-kit.ts](../src/client/casa-kit.ts). The prologue uses `casaProps.mess`, `bag` and `setDoor`, so keep those three.
- The hillside: [hillside-buildings.ts](../src/world/hillside-buildings.ts) for façades, roofs and rebar, and [city.ts](../src/world/city.ts) (the `district.hillside` branch) for dressing along the lanes.
- New props must be cheap. Batched `k.part` boxes are the house style, and frame time is a gate (`make check-frame`).

**Proof:** take screenshots before and after. Inside, use `?story=0.01`, `?story=0.02` and `?story=0.06`. Outside, use `?freeroam&pos=-1570.2,3409.8,2.0&time=17`, and `&eye=5,0.1,0` for a lifted view. The probe I used is at `/private/tmp/claude-501/-Volumes-DQ-8TB-degen-labs-degencity-rio/0fe4222c-e37d-4bcb-81cd-111a43ec5827/scratchpad/apt/.probe-pro.mjs`; run it as `node scripts/.probe-pro.mjs <scene> <count> <ms>` after copying it into `scripts/`, because `@playwright/test` only resolves inside the repo, and delete it afterwards. The owner reviews the look themselves. Show them screenshots rather than asking critic agents.

## The plot: built from the owner's own pitch

The game opens as a "boyfriend simulator" and turns. Léo (37) and Luana (29) rent one room on a roof at the top of Santa Marta.
- He tidies up before she comes home, and they have a warm evening.
- He finds jewellery in her bag. She comes out of the shower wearing the necklace and says it was thrown from a car.
- In truth, she saw a courier come off his motorbike and ran with his bag.
- He talks her out of selling it to pay for her mother's roof, and promises to find the owner.
- At 03:12 her friend Dani knocks, and the fictional crew **Os Corujas** come in behind her. Two kilos were under the jewellery. Dani secretly hid them; nobody knows this yet, and Dani never looks at the bag.
- Léo owes R$ 100,000 by tomorrow night, and Luana leaves tied on the back of a motorbike.

After that, everything is about saving her:
- **Permadeath** restarts you in the favela.
- Chaos is what it costs to stay alive, not reckless violence.

The full text is in [the screenplay](../game-content/story/screenplay.md) under `## PROLOGUE` (0.01–0.08).

**Built and pushed (`595f77a`):**
- `make story` compiles the prologue into `src/story/acts/act-0.json`. Acts stop at their last scene.
- The stage file is [src/story/stage/prologue.ts](../src/story/stage/prologue.ts). It handles room-frame placement and F presses for tidying, the bag and the door. It places the cast with crowd skins: `luana`, `dani`, and `leo` as Léo's stand-in in watched shots. The playable Lia model has no animations.
- Film slots (`EVENT film:p01`–`p04`) play `public/film/cutscenes/<id>.mp4`. If there is none they show `public/film/stills/<id>.webp`, and failing that the shot description as text. The owner renders these clips with an image-to-video setup, and the prompts are the EVENT notes.
- The room sits on the roof of the top-row house: mapped house `way/1019888803/0` is opened in `geography.ts`, and forest is cleared 13 m round it.
- A plain link plays the prologue once (localStorage `degencity.prologue`). `?campaign=1` replays it. Any other query opens free roam, and the checks pass `?freeroam`.
- `make check-story` now also runs 0.01–0.08, and it passes all 8 scenes.

**Next, after the look:**
1. The "tomorrow night" clock.
2. Permadeath with the favela restart, which resets the save but does not replay the prologue.
3. Missions rebuilt around the debt and the search, with Dani's lie as the mid-game turn.
4. The phone and friends system from FUN-DAY §6, recast around this plot.

## Systems state

- **Wanted stars (Calor, `4bd2936`):** stars need police sight, or a civilian's 6 s call the player can stop. Thresholds are 10/25/45/70/100, and lying low is free but never wipes stars. `make check-heat` passes. Still to do: the search ring, roadblocks, scanner and escape bonus (FUN-DAY G4).
- **Jam safety:** the streetwalker and stripper skins are excluded from every public crowd (`adultOnly` in `cast-person.ts`). The clubs are shut behind `?clubs`. Keep the towel beat as a film, framed shoulders up. The jam bans sexual content and anything promoting violence against real people or groups; graphic fictional violence is allowed. Use fictional names only, never real gangs.
- **Voices:** bundled recordings only, never runtime TTS. The prologue's 46 lines are voiced (2026-12-01): `make story-voices` (`tools/voice/story.py`) designs each speaker's voice once on ElevenLabs, speaks every line of the acts listed in the private sheet `artifacts/private-authoring/voices/story.json` and bundles Opus clips into `public/sound/story/`, keyed by line id; the director plays them and holds each line for its recording. The key is `ELEVEN_LABS_API_KEY` in the repo's Git-ignored `.env`. Never print it or put it in arguments. Act 1 and the 27 older job lines (Pioneer voices) are not recast yet.
- **Known flaky checks** on a loaded machine: rows in check-money (punch timing) and check-chaos (crowd and ragdoll rows) differ from run to run. Rerun before blaming a change.

## OpenGame entry

- Game `i9mnwekdxd`, account `@degencity`, preview release `2dfbd5ac…`. It passed review but is **still a draft**. The owner must click "Confirm details and publish" themselves, with Action & adventure picked and the models listed. The KeepKey panel can cover the button.
- Entries can be replaced until the close, and the latest is judged. Each deploy is reviewed again.
- Limits: 5 deploys per rolling 24 h (3 were used by 1 Dec), 5 submissions per UTC day, and 10 playtests per 24 h.
- **Ask the owner before every deploy or publish.** The build is `make build-opengame`; the CLI is `make opengame ARGS=…`. Never put a token in arguments, logs or replies.
- The fal participant credits are used up. The referral code is `FPQNAD`, and there's a $100 fal prize for the top 10 referrers.

## Working rules the owner holds you to

- **Commands:** use `make` targets only, never npm/pnpm/yarn/bun directly. In a fork, never run `gh pr create` without `--repo`.
- **DEVLOG:** append every owner prompt verbatim to the Git-ignored `DEVLOG.md` before acting on it.
- **Cost:** the owner pushed back hard when about 2.1M tokens of research and invisible systems produced no visible change. Build visible things first. Work directly, with at most one helper agent and no review panels. Run each check once, not over and over. Give a rough cost before any big job.
- **Commits and media:** commit per gate and push the branch. The owner judges media and the look themselves.
