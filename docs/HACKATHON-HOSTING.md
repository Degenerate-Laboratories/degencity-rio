# Hackathon site hosting

The apex serves the city overview directly at `https://degencity.ai/`. The Play button opens the standalone world at `/play/`. The technical archive lives at `/devblog/` and links to the [development review](https://degencity.ai/review/).

## Add a milestone

Add a dated entry to [milestones.ts](../src/content/milestones.ts). Give the post a permanent, unique slug, a concise excerpt, and links to the features discussed. Put the selected JPEGs in [blog/media](../blog/media). Label concept art and browser screenshots in their captions. Build and deploy using the commands below. The archive sorts entries newest first and rebuilds their individual permalinks.

## Build and preview

```sh
npm ci
npm run check
npm run build:public
wrangler dev --config wrangler.jsonc --ip 127.0.0.1
```

Open `http://127.0.0.1:8787/` and follow Play and Devblog from the landing page. Check a post permalink and a review exhibit. The WebGL 2 review fallback is at `/review/?renderer=webgl2`. The build stages the overview at the root and checks entry points and asset sizes before replacing `dist-public`.

## Deploy

Use Wrangler 4.59.2 with an authenticated Cloudflare account that manages the existing `degencity.ai` zone.

The apex catch-all belongs to `degencity-rio-hackathon`. If a future route change introduces an overlapping apex pattern, check the route priority and update that assignment. Cloudflare gives more-specific routes and exclusions priority over the catch-all. [Cloudflare route precedence](https://developers.cloudflare.com/workers/configuration/routing/routes/)

```sh
wrangler deploy --config wrangler.jsonc --dry-run
wrangler deploy --config wrangler.jsonc
```

The Worker handles `degencity.ai/*`. Existing bookmarks under `/rio/` lead to their corresponding root paths and preserve query strings. Old game links at `/rio.html` and under `/cities/rio` lead to `/play/`. Cloudflare serves the published assets, including review exhibits, the devblog and milestone permalinks. Missing paths return HTTP 404 and unsupported methods on legacy paths return HTTP 405. [Cloudflare static asset routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)

After deployment, run `node scripts/check-hosting.mjs https://degencity.ai/` to check the direct apex response, public entries, legacy bookmarks and missing pages. In the browser, follow Play through the montage, travel to another district, then reload offline after installation. Record the Worker version and public smoke-test results in the local devlog.

## Roll back a deployment

Record the active Worker version before deploying. To restore that release, use `wrangler rollback <previous-version-id> --config wrangler.jsonc` and verify the landing page and Play entry for that version. The root-hosting change uses the existing `degencity.ai/*` Worker route. [Cloudflare version rollback](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)
