# Start here

A short overview for a developer joining DegenCity Rio, as of 3 December 2026.

## What it is

DegenCity Rio is an original single-player action game set in Copacabana. The OpenGame jam closes on 18 December 2026. Léo has until 22:00 on Day 2 to get his girlfriend Luana and his dog Farofa back from Tomé's crew, Os Corujas.

- **Story shape:** a voiced prologue in the family's Santa Marta home comes first. Three leads follow: the police, a rival crew, or paying the ransom. There are five endings.
- **The city:** a 9.3 km Rio built from OpenStreetMap and LiDAR, with traffic, police heat, combat, cars and the Bondinho cable car.
- **Platform:** a static, offline build with no server. A local save lives in `localStorage`.

Read these first:
- [GAMESHEET.md](../GAMESHEET.md): the game on one page.
- [AGENTS.md](../AGENTS.md): the project rules, which are binding. In short: fictional people and marks, offline solo, no payments, ads or tracking, and every shipped asset's licence on file.

## Run it

Use `make` targets, never npm directly.

| Command | What it does |
| --- | --- |
| `make install` | Install dependencies (Node 26). |
| `make dev PORT=4410` | Dev server. Open http://127.0.0.1:4410/ and press Play. |
| `make check` | TypeScript. |
| `make build` | Production build into `dist/`. |
| `make help` | Every target. |

Browser checks are Playwright scripts in `scripts/`. Run them as `node scripts/<name>.mjs <url>` against a running dev server, or through their `make check-*` targets.

## Test without replaying the game

1. Press Play, then `/` and `X` to open the QA console.
2. Type a code. Each code jumps to a mission in a test save that is separate from the regular save:
   - `playtest`: starts at dawn, past the finished prologue. Space does the next step, V marks it working, Z marks it broken.
   - `cop1` to `cop6`: the police route.
   - `gang1` to `gang5`: the rival crew.
   - `pay1` to `pay5`: the ransom.
   - `end1` to `end4`: the endings.
   - `godmode`: Léo can't be hurt.
3. `node tools/create-rio-qa-codes.mjs` writes the full list to `RIO-CHEATS.md`. That file is git-ignored.
4. **Map → Load game** has ready-made test starts at every mission.

[docs/PLAYTEST.md](PLAYTEST.md) explains the checklist and how notes come back.

## Where things are

| Path | What lives there |
| --- | --- |
| `src/client/main.ts` | Game loop, HUD, saves, the QA console (`qa-console.ts`). |
| `src/campaign/` | Missions and story. The police route is `police.ts` and `police-world.ts`. The compound fight is `compound.ts` and `coruja-crew.ts`. Saves are `save.ts`. Voice lines are listed in `voice-index.json`. |
| `src/world/` | City, terrain, roads, landmarks, the Bondinho (`bondinho.ts`). |
| `src/gyms/combat/` | Weapons (`weapons.ts`), weapon art and the first-person view model. |
| `tools/voice/campaign.py` | Records every `c.say` line. Use `--partial` to publish whatever recorded. |
| `docs/` | Story, world, character pipeline, voice recording, campaign plan. |

## What we're working on

- **Police route, the current focus:**
  - The DOPA station scenes are in: the counter, the interview and the planted packet, then the cell.
  - A new chief, Coronel Bastos, makes the deal at the bars. He is a stand-in body until his Meshy model is built from the owner's two sheets.
  - The raid column drives up with a tank that flattens the gate.
- **The final raid, in progress:**
  - Léo sits in a helicopter door with a minigun while the column goes in.
  - Radio chatter runs across every unit, and a hacked scanner carries the Corujas' radio.
- **Weapons, in progress:** textured and detailed. The hunting rifle gets a real scope with high zoom.
- **Just landed:**
  - The rebuilt Bondinho: glazed cabins, cables and three stations.
  - The Babilônia map cleanup and the route from the compound to the cable car.
  - One geography in names: the compound is Alto da Coruja on Morro da Babilônia in Leme.
- **Open:**
  - Some Ferraz and Pinho lines are captions only while their voice service fails.
  - The ransom, rival and deadline endings still play as films and move into the world next.
  - Combat still needs cover and a phased fight with Tomé.

## How the team works

- Claude leads.
- Codex agents take jobs, each in its own git worktree and branch (`.claude/worktrees/`, `work/codex-*`): Astra for art and hard engineering, Sol for routine work. The lead reviews each branch, merges it and pushes.
- Work lands on the current epic branch and is merged to `main` for releases.
- Short public notes go in the devblog. The detailed authoring log is local and git-ignored.
