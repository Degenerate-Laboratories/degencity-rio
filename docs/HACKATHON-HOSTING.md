# Hackathon site hosting

The apex serves the city overview directly at `https://degencity.ai/`. The Play button opens the standalone world at `/play/`. The technical archive lives at `/devblog/` and links to the [development review](https://degencity.ai/review/).

## Add a post

The devblog leads with short drops: something playable, a clip or still, how it works and what broke. Add an entry to [drops.ts](../src/content/drops.ts) with `status: 'draft'` and the X thread that will announce it. Put clips and stills in [blog/media](../blog/media). `node scripts/capture-combat-clips.mjs` records the combat gym frame by frame on the GPU and encodes 60 fps MP4 clips in `artifacts/clips`. Captures are silent.

Run `make build-public`, then `make blog-preview` and open `http://127.0.0.1:4180/devblog/`. The preview shows drafts beside the current site, with each X post, its weighted character count and a Copy button. Set `status: 'published'` after review, rebuild and deploy. Published posts never show their thread. The longer posts in [milestones.ts](../src/content/milestones.ts) remain as Earlier notes.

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
make deployments   # note the live version for rollback
wrangler deploy --config wrangler.jsonc --dry-run
make deploy
```

The Worker handles `degencity.ai/*`. Existing bookmarks under `/rio/` lead to their corresponding root paths and preserve query strings. Old game links at `/rio.html` and under `/cities/rio` lead to `/play/`. Cloudflare serves the published assets, including review exhibits, the devblog and milestone permalinks. Missing paths return HTTP 404 and unsupported methods on legacy paths return HTTP 405. [Cloudflare static asset routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)

After deployment, run `node scripts/check-hosting.mjs https://degencity.ai/` to check the direct apex response, public entries, legacy bookmarks and missing pages. In the browser, follow Play through the montage, travel to another district, then reload offline after installation. Record the Worker version and public smoke-test results in the local devlog.

## Roll back a deployment

Record the active Worker version before deploying. To restore that release, use `wrangler rollback <previous-version-id> --config wrangler.jsonc` and verify the landing page and Play entry for that version. The root-hosting change uses the existing `degencity.ai/*` Worker route. [Cloudflare version rollback](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)
