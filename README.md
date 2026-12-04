# DegenCity Rio

Walk the Selarón steps, drive along Avenida Atlântica, or follow the promenade onto a yacht at Marina da Glória. Six districts share one street network, terrain and coast. The game runs solo in a desktop browser and can be played offline after installation.

[Play](https://degencity.ai/play/) · [Devblog](https://degencity.ai/devblog/) · [World guide and controls](docs/WORLD.md)

## Run locally

Use Node.js 26 and npm.

```sh
npm ci
npm run dev
```

| Command | Result |
| --- | --- |
| `npm run check` | Check TypeScript. |
| `npm run check:worldgen` | Check street continuity, pedestrian routes, façades and the waterfront. |
| `npm run build` | Validate the world and write the standalone game to `dist/`. |
| `npm run preview` | Serve the standalone build locally. |
| `npm run build:public` | Build the game, overview, devblog and development exhibits in `dist-public/`. |
| `npm run review` | Open the development server for the atlas, model gallery and playable prototypes at `/review/`. |

## Working on Rio

- **New here? [Start here](docs/START-HERE.md)**: what the game is, how to run and test it, and what we are working on.
- [Game sheet](GAMESHEET.md) and [world generation](tools/world/README.md)
- [Gameplay handoff](docs/HANDOFF.md), [gym register](docs/GYMS.md) and [production schedule](docs/PRODUCTION.md)
- [Character art](docs/CHARACTER-PIPELINE.md) and [offline dialogue](docs/OFFLINE-VOICE.md)
- [Development exhibits](docs/REVIEW.md) and [publishing the site](docs/HACKATHON-HOSTING.md)
- [World data and asset credits](public/world-credits.txt)
