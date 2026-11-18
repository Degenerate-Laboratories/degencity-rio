# DegenCity Rio

An original desktop-browser action game set in a compact, fictionalized Copacabana. Play one night as a courier caught between a nightclub crew, a radio producer and a fictional police unit. A complete solo campaign and short online rounds share the same streets.

This is the planning repository for OpenGame Game Jam #1. Start with the [Gamesheet](GAMESHEET.md). The current baseline contains design, scripts, concept art and toolchain setup. The first game implementation is the vertical slice in the [production plan](docs/PRODUCTION.md).

| Document | Contents |
| --- | --- |
| [Game design](docs/GAMEDOC.md) | People, places, things, campaign, choices and modes |
| [Systems](docs/SYSTEMS.md) | Controls, combat, heat, chaos, driving, checkpoints and multiplayer rules |
| [Scripts](docs/SCRIPTS.md) | Campaign dialogue, choice callbacks, radio and multiplayer announcements |
| [Art direction](docs/ART.md) | Visual identity, production inventory, audio and localization |
| [Concept art](docs/concept-art/README.md) | Original reference boards and asset credits |
| [Technical design](docs/TECH.md) | WebGPU, procedural generation, networking, package and budgets |
| [Production](docs/PRODUCTION.md) | Build order, calendar, playtests, acceptance and submission |
| [Research](docs/RESEARCH.md) | OpenGame rules, classic GTA, Copa sources and the gameplay clip |
| [Project instructions](AGENTS.md) | Contributor and agent workflow |

## Local setup

Use Node.js 26 and npm. Run `npm ci` from the repo root to install the locked toolchain. Gameplay code and its run commands begin with the first implementation milestone.
