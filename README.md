# DegenCity Rio

An original desktop-browser crime drama set in contemporary Rio. Play one night as a courier caught between a nightclub crew, a radio producer and a fictional police unit. Copacabana anchors the solo campaign and short online rounds, with compact story locations around the bay.

This is the planning repository for OpenGame Game Jam #1. Start with the [Gamesheet](GAMESHEET.md). The local review build contains a design museum, a real-world atlas, a model zoo and a playable systems gym. The first campaign implementation is the vertical slice in the [production plan](docs/PRODUCTION.md).

| Document | Contents |
| --- | --- |
| [Local review](docs/REVIEW.md) | Setup, museum, model zoo and playable gym |
| [Rio atlas](docs/RIO-MAP.md) | Real geography, boundaries, route studies and data provenance |
| [Mission art](docs/MISSION-ART.md) | Scene and asset coverage for seven missions |
| [Game design](docs/GAMEDOC.md) | People, places, things, campaign, choices and modes |
| [Systems](docs/SYSTEMS.md) | Controls, combat, heat, chaos, driving, checkpoints and multiplayer rules |
| [Scripts](docs/SCRIPTS.md) | Campaign dialogue, choice callbacks, radio and multiplayer announcements |
| [Art direction](docs/ART.md) | Visual identity, production inventory, audio and localization |
| [Concept art](docs/concept-art/modern/README.md) | Original reference boards and asset credits |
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

Open [the local review](http://127.0.0.1:5173/review/). `npm run check` checks TypeScript and `npm run build:review` builds the static review artifact.
