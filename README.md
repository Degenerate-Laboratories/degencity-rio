# DegenCity Rio

An original offline desktop-browser world set in Rio. Walk from the Selarón steps to the arches, drive through traffic from Lapa to Copacabana and visit the hillside, yacht, estate and public airport forecourt. The regional map includes a fast-travel stop on the sand.

Run `npm ci` and `npm run dev` for the main game. `npm run build` creates the standalone static package in `dist/`. The public site serves the overview at `/` and the playable world at `/play/`. The regional atlas, museum and systems gyms are separate development tools. [Gamesheet](GAMESHEET.md) · [Current world and authoring handoff](docs/WORLD.md)

| Document | Contents |
| --- | --- |
| [Local review](docs/REVIEW.md) | Setup, museum, model zoo and playable gym |
| [Rio atlas](docs/RIO-MAP.md) | Real geography, boundaries, route studies and data provenance |
| [Mission art](docs/MISSION-ART.md) | Scene and asset coverage for seven missions |
| [Game design](docs/GAMEDOC.md) | People, places, things, campaign, choices and modes |
| [Systems](docs/SYSTEMS.md) | Controls, combat, heat, chaos, driving, checkpoints and multiplayer rules |
| [Scripts](docs/SCRIPTS.md) | Campaign dialogue, choice callbacks, radio and multiplayer announcements |
| [Art direction](docs/ART.md) | Visual identity, production inventory, audio and localization |
| [Creative brief](docs/CREATIVE-BRIEF.md) | Creative direction for people, places, criminal jobs and dialogue |
| [Concept art](docs/concept-art/good-business/README.md) | Current photographic targets and asset credits |
| [New lab concept art](docs/concept-art/gym-labs/README.md) | Marina yacht party and night effects court |
| [Character pipeline](docs/CHARACTER-PIPELINE.md) | Meshy, Blender, facial shapes, VRM and runtime acceptance |
| [Technical design](docs/TECH.md) | WebGPU, procedural generation, networking, package and budgets |
| [Production](docs/PRODUCTION.md) | Build order, calendar, playtests, acceptance and submission |
| [Research](docs/RESEARCH.md) | OpenGame rules, classic GTA, Copa sources and the gameplay clip |
| [Project instructions](AGENTS.md) | Contributor and agent workflow |

## Local setup

Use Node.js 26 and npm.

```sh
npm ci
npm run review
```

Open [the local review](http://127.0.0.1:5173/review/) or go directly to the [Systems Gym](http://127.0.0.1:5173/review/#gym/controls), [Explosions Lab](http://127.0.0.1:5173/review/#gym/effects) or [Marina Gym](http://127.0.0.1:5173/review/#gym/marina). `npm run check` checks TypeScript and `npm run build:review` builds the static review artifact.
