# Hackathon site hosting

The milestone blog lives at `https://degencity.ai/rio/`. Its playable browser prototype opens at `https://degencity.ai/rio/review/`. The prototype is the review build described in the [local review guide](REVIEW.md).

## Add a milestone

Add a dated entry to [milestones.ts](../src/content/milestones.ts). Give the post a permanent, unique slug, a concise excerpt, and links to the features discussed. Put the selected JPEGs in [blog/media](../blog/media). Label concept art and browser screenshots in their captions. Build and deploy using the commands below. The archive sorts entries newest first and rebuilds their individual permalinks.

## Build and preview

```sh
npm ci
npm run check
npm run build:public
wrangler dev --config wrangler.jsonc --ip 127.0.0.1
```

Open `http://127.0.0.1:8787/rio/` and follow the prototype link. Check a milestone permalink, its link back, a review exhibit, and the WebGL 2 fallback at `/rio/review/?renderer=webgl2`. The build stages Vite's public-mode review output under `rio/`, adds the generated milestone pages and validates the two entry points and asset limits before replacing `dist-public`.

## Deploy

Use Wrangler 4.59.2 with an authenticated Cloudflare account that manages the existing `degencity.ai` zone.

```sh
wrangler deploy --config wrangler.jsonc --dry-run
wrangler deploy --config wrangler.jsonc
```

The assets-only Worker attaches to `degencity.ai/rio` and `degencity.ai/rio/*`. Canonical paths end in a slash. Use `/rio/` when including query parameters because Cloudflare evaluates the query string for exact patterns. [Cloudflare route matching](https://developers.cloudflare.com/workers/configuration/routing/routes/)

After deployment, check the blog, a permalink, the prototype, and the `/rio` redirect from a signed-out browser. Record the Worker version and public smoke-test results in the devlog.
