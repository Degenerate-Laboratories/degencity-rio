# Hackathon site hosting

The apex serves the city overview directly at `https://degencity.ai/`. The Play button opens the standalone world at `/play/`. The technical archive lives at `/devblog/` and links to the [development review](https://degencity.ai/review/).

## Add a post

The devblog leads with short drops: something playable, a clip or still, how it works and what broke. Add an entry to [drops.ts](../src/content/drops.ts) with `status: 'draft'` and the X thread that will announce it. Put clips and stills in [blog/media](../blog/media). `node scripts/capture-combat-clips.mjs` records the combat gym frame by frame on the GPU and encodes 60 fps MP4 clips in `artifacts/clips`. Captures are silent.

Run `make build-public`, then `make blog-preview` and open `http://127.0.0.1:4180/devblog/`. The preview shows drafts beside the current site, with each X post, its weighted character count and a Copy button. Set `status: 'published'` after review, rebuild and deploy. Published posts never show their thread. The longer posts in [milestones.ts](../src/content/milestones.ts) remain as Earlier notes.

## Build and preview

```sh
npm ci
make check check-leaderboard
npm run build:public
node scripts/check-public-campaign.mjs --local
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

After deployment, run `node scripts/check-hosting.mjs https://degencity.ai/` to check the direct apex response, public entries, legacy bookmarks and missing pages. Run `node scripts/check-public-campaign.mjs --base https://degencity.ai` from the same build directory. Chrome follows Play, selects Neblina, travels to the marina, checks the active worker revision and cached files against the local build, then reloads offline and checks keyboard control. The test uses an isolated profile and intercepts API writes. Record the Worker version and public smoke-test results in the local devlog.

The single-player build has no public room route or local WebSocket relay. Keep the existing Room binding and migration history for rollback. The speedrun board still uses Board.

## OpenGame entry and load stages

The OpenGame package opens the game’s own `index.html`. Its title screen uses the public site’s Anton type, black panels and yellow and pink accents. It shows the original Copacabana concept art beside in-game views of Lapa and Santa Marta. Play Campaign starts the same single-player campaign. The standalone degencity.ai game requests fullscreen from the Play click when the browser supports it. The site’s Play shortcut uses `/play/?start=1`. The first visit stops at Play Campaign so the player sees the performance notice. Returning browsers can launch directly.

The public landing and campaign title screens show the same English and Brazilian Portuguese choices. Both pages use the saved language preference for this origin. The standalone package includes its own UI and subtitle catalogues for offline play. [Language and subtitles](STORY.md#language-and-subtitles)

OpenGame tests for a visible frame within 30 seconds. Its separate performance targets are under 10 seconds to the first playable frame and under 50 MB before that frame. The title is available during world initialization. The progress bar advances on completed boot stages and the SDK still reports `og.ready()` when the game starts. [OpenGame requirements](https://opengame.io/rules#performance)

OpenGame ranks successful campaign endings by seconds on the in-game clock from dawn. The board keeps each player's fastest time. Completed saves stay on the device, and the game queues the score and Campaign Complete achievement for an OpenGame player. Test sessions and the deadline ending are excluded from ranking. OpenGame scores are client-reported.

The first-launch dialog offers Low, Medium and High graphics presets. Game options keep the preset and renderer controls. The title and Saves screens omit the leaderboard button while the results flow still handles submissions. The startup recommendation uses reported logical CPU count and coarse memory when available. The graphics panel shows those reported values with frame timing and render size. The hosted performance reports continue to measure actual frame timing by scene and renderer.

## Roll back a deployment

Record the active Worker version before deploying. To restore that release, use `wrangler rollback <previous-version-id> --config wrangler.jsonc` and verify the landing page and Play entry for that version. The root-hosting change uses the existing `degencity.ai/*` Worker route. [Cloudflare version rollback](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)

## Campaign performance reports

The campaign at `https://degencity.ai/play/` explains automatic reporting in English and Brazilian Portuguese before Play. The Worker accepts bounded, same-origin JSON at `POST /api/campaign/metrics` and writes validated aggregates into `rio_campaign_metrics`. Offline play and copies hosted elsewhere skip uploads. Reports exclude player and session IDs, cookies, IP addresses, raw user agents, resource URLs and input history.

- `campaign-v2-boot` records the first rendered frame or a startup error, elapsed time from navigation and Play, boot-stage timestamps, and aggregate same-origin resource counts and transferred bytes. `blob5` holds the outcome. `double1` holds navigation elapsed time and `double2` holds Play elapsed time in milliseconds, or `-1` if Play was unavailable.
- `campaign-v2-frame` first reports after eight seconds of foreground rendering and then reports about every fifteen seconds while online. Each window covers one of prologue, city, cinematic, raid or piloted flight, plus district and water mode. It includes frame-time percentiles, long-frame counts, CPU and render submission times, sparse GPU timings where WebGPU supports them, render buffer dimensions, draw counts and renderer resource counts. `double3`, `double6`, `double15` and `double16` hold frame, CPU, render CPU and sampled GPU p95 in milliseconds. `double17` is the number of GPU samples. The Worker continues to accept `campaign-v1` reports from cached builds.

The first four blobs hold the build, renderer, OS family and browser family. From build `index-C51jicxS.js` (2026-12-10) reports also carry the graphics preset (`low`, `medium`, `high`, or `none` before one is chosen): `blob10` in frame reports and `blob7` in boot reports, empty for older builds; the query script groups by it. `blob6` contains the sanitized JSON. Use `node scripts/query-campaign-performance.mjs 24 --sql` to print the startup and gameplay queries. Run without `--sql` with `CLOUDFLARE_ACCOUNT_ID` and an Account Analytics Read token in `CLOUDFLARE_ANALYTICS_TOKEN` to retrieve the last 24 hours. Queries group by build and scene and weight report-level averages with `_sample_interval`. [Analytics Engine SQL API](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/)

## Combat performance reports

`POST /api/gyms/combat/metrics` accepts a bounded, same-origin report. The gym displays a notice before Play and enables automatic reports by default. Players can turn them off at entry and still use **Send report now**. The first automatic report is due after ten seconds of play, followed by one every twenty seconds while the page is visible and online. The Worker records a sanitized aggregate in the `rio_combat_metrics` Analytics Engine dataset. Reports include the build, renderer, coarse OS and browser families, drill and graphics settings, and recent performance measurements. Metrics cover at most the latest ten seconds of foreground play. The application stores anonymous aggregates. The report contains no player or session IDs, cookies, IP addresses, raw user agents or input history. Solo play and local measurements continue if the report endpoint is unavailable. [Analytics Engine access and retention](https://developers.cloudflare.com/analytics/analytics-engine/)

Use the Cloudflare Analytics Engine SQL API with Account Analytics Read access. This query compares report-level frame, CPU and GPU p95 values by platform and renderer. GPU timings are available only on devices that expose timestamp queries. `double9 = -1` marks an unavailable GPU measurement. `blob6` holds the full sanitized JSON, including the render resolution and drill settings. For current builds, `blob7` is the graphics preset and `blob8` identifies automatic or manual submission. Older rows have blank values in those columns.

Version 3 adds tool, opponent count, stage and effects workload. `blob9` is the weapon profile, `blob10` the opponent count and `blob11` the stage. The full JSON in `blob6` also records blood settings, blast count, peak particles and stains, and the effect-update CPU distribution.

```sql
SELECT blob1 AS build, blob3 AS platform, blob2 AS renderer, blob7 AS graphics,
       sum(_sample_interval) AS reports,
       sum(double3 * _sample_interval) / sum(_sample_interval) AS avg_frame_p95_ms,
       sum(double6 * _sample_interval) / sum(_sample_interval) AS avg_cpu_p95_ms,
       sumIf(_sample_interval, double9 >= 0) AS gpu_reports,
       if(gpu_reports > 0, sumIf(double9 * _sample_interval, double9 >= 0) / gpu_reports, -1) AS avg_gpu_p95_ms
FROM rio_combat_metrics
WHERE index1 = 'combat-v1' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY build, platform, renderer, graphics
ORDER BY reports DESC
```
