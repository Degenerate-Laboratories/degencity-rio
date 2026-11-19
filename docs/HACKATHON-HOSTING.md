# Hackathon site hosting

The apex `https://degencity.ai/` opens the city overview at `/rio/`. The locally built Play entry at `/rio/play/` serves the standalone world. The technical archive lives at `/rio/devblog/` and links into the [development review](https://degencity.ai/rio/review/).

## Add a milestone

Add a dated entry to [milestones.ts](../src/content/milestones.ts). Give the post a permanent, unique slug, a concise excerpt, and links to the features discussed. Put the selected JPEGs in [blog/media](../blog/media). Label concept art and browser screenshots in their captions. Build and deploy using the commands below. The archive sorts entries newest first and rebuilds their individual permalinks.

## Build and preview

```sh
npm ci
npm run check
npm run build:public
wrangler dev --config wrangler.jsonc --ip 127.0.0.1
```

Open `http://127.0.0.1:8787/` and follow Play and Devblog from the landing page. Check a post permalink and a review exhibit. The WebGL 2 review fallback is at `/rio/review/?renderer=webgl2`. The build stages the public development review and the generated site pages under `rio/`, then validates the entry points and asset limits before replacing `dist-public`.

## Deploy

Use Wrangler 4.59.2 with an authenticated Cloudflare account that manages the existing `degencity.ai` zone.

The apex catch-all belongs to `degencity-rio-hackathon`. If a future route change introduces an overlapping apex pattern, check the route priority and update that assignment. Cloudflare gives more-specific routes and exclusions priority over the catch-all. [Cloudflare route precedence](https://developers.cloudflare.com/workers/configuration/routing/routes/)

```sh
wrangler deploy --config wrangler.jsonc --dry-run
wrangler deploy --config wrangler.jsonc
```

The Worker attaches to `degencity.ai/*`. The apex root and `/rio` redirect to `/rio/`. The old game links at `/play`, `/rio.html`, and under `/cities/rio` redirect to `/rio/play/` with their query strings intact. Cloudflare serves matching static assets directly, including review exhibits, the devblog and milestone permalinks. Missing paths return HTTP 404 and unsupported methods on legacy paths return HTTP 405. [Cloudflare static asset routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)

After deployment, check the apex redirect, a query-bearing `/rio` redirect, the Rio landing page, a Devblog post, the loading montage and world Play action, the development review and a legacy path. Check that missing files and unknown apex paths return 404. Record the Worker version and public smoke-test results in the devlog.

## Roll back the apex cutover

Restore the saved apex route assignments and the original `/rio` and `/rio/*` routes for the hackathon Worker. If the apex catch-all was added during cutover, remove it. Restore the previous hackathon deployment if the prior `/rio` build is also needed. Verify the legacy apex and Rio routes independently. [Cloudflare version rollback](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)
