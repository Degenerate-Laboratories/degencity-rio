# DegenCity Rio

An original desktop-browser crime satire set in contemporary Rio. Lia Nascimento steals a kingpin’s drug cash and sees how much of the city it can buy. Copacabana anchors the solo campaign and short online rounds, with compact story locations around the bay.

This is the planning repository for OpenGame Game Jam #1. Start with the [Gamesheet](GAMESHEET.md). The local review build contains a design museum, a real-world atlas, a model zoo and a playable systems gym. The first campaign implementation is the vertical slice in the [production plan](docs/PRODUCTION.md).

The [DegenCity Rio site](https://degencity.ai/) opens on the city overview. [Play](https://degencity.ai/rio/play/) is Coming Soon. The [Devblog](https://degencity.ai/rio/devblog/) publishes dated technical posts and links to the development review. Add the next entry through the [publication workflow](docs/HACKATHON-HOSTING.md#add-a-milestone).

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
