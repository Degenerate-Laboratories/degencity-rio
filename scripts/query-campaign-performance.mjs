const args = process.argv.slice(2);
const hours = Number(args.find(arg => arg !== "--sql") ?? 24);
if (!Number.isInteger(hours) || hours < 1 || hours > 2160) {
  console.error("Usage: node scripts/query-campaign-performance.mjs [hours from 1 to 2160] [--sql]");
  process.exit(1);
}

const recent = `timestamp > NOW() - INTERVAL '${hours}' HOUR`;
const frameQuery = `
SELECT blob1 AS build, blob2 AS renderer, blob3 AS platform, blob4 AS browser,
       blob5 AS scene, blob7 AS district, blob8 AS water, blob9 AS lab_variant, blob10 AS graphics, round(double9, 2) AS pixel_ratio,
       sum(_sample_interval) AS reports,
       round(sum(double1 * _sample_interval) / sum(_sample_interval), 2) AS avg_report_fps,
       round(sum(double2 * _sample_interval) / sum(_sample_interval), 2) AS avg_frame_p50_ms,
       round(sum(double7 * _sample_interval) / sum(_sample_interval)) AS avg_render_width,
       round(sum(double8 * _sample_interval) / sum(_sample_interval)) AS avg_render_height,
       round(sum(double13 * _sample_interval) / sum(_sample_interval)) AS avg_draw_calls,
       round(sum(double14 * _sample_interval) / sum(_sample_interval)) AS avg_triangles,
       round(sum(double3 * _sample_interval) / sum(_sample_interval), 2) AS avg_frame_p95_ms,
       round(sum(double4 * _sample_interval) / sum(_sample_interval), 2) AS avg_frame_p99_ms,
       round(sum(double6 * _sample_interval) / sum(_sample_interval), 2) AS avg_cpu_p95_ms,
       round(sum(double15 * _sample_interval) / sum(_sample_interval), 2) AS avg_render_cpu_p95_ms,
       round(100 * sum(double11 * _sample_interval) / sum(double10 * _sample_interval), 2) AS frames_over_25_ms_pct,
       round(100 * sum(double12 * _sample_interval) / sum(double10 * _sample_interval), 2) AS frames_over_50_ms_pct,
       sumIf(_sample_interval, double17 > 0) AS gpu_reports,
       sumIf(double16 * _sample_interval, double17 > 0) AS weighted_gpu_p95_ms
FROM rio_campaign_metrics
WHERE index1 = 'campaign-v2-frame' AND ${recent}
GROUP BY build, renderer, platform, browser, graphics, scene, district, water, lab_variant, pixel_ratio
ORDER BY reports DESC
LIMIT 120 FORMAT JSON`;
const bootQuery = `
SELECT blob1 AS build, blob2 AS renderer, blob3 AS platform, blob4 AS browser, blob5 AS outcome, blob7 AS graphics,
       sum(_sample_interval) AS reports,
       round(sum(double1 * _sample_interval) / sum(_sample_interval), 1) AS avg_navigation_ms,
       sumIf(_sample_interval, double2 >= 0) AS with_play_time,
       sumIf(double2 * _sample_interval, double2 >= 0) AS weighted_play_ms,
       round(sum(double5 * _sample_interval) / sum(_sample_interval)) AS avg_transfer_bytes
FROM rio_campaign_metrics
WHERE index1 = 'campaign-v2-boot' AND ${recent}
GROUP BY build, renderer, platform, browser, graphics, outcome
ORDER BY reports DESC
LIMIT 120 FORMAT JSON`;

if (args.includes("--sql")) {
  console.log(frameQuery.trim() + "\n\n" + bootQuery.trim());
} else {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_ANALYTICS_TOKEN: token } = process.env;
  if (!account || !/^[\da-f]{32}$/i.test(account) || !token) {
    console.error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_ANALYTICS_TOKEN with Account Analytics Read access.");
    process.exit(1);
  }
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`;
  const query = async body => {
    const response = await fetch(endpoint, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "text/plain" },
      body: body.trim(), signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`Analytics Engine returned HTTP ${response.status}: ${(await response.text()).slice(0, 1000)}`);
    return (await response.json()).data;
  };
  const [frames, boot] = await Promise.all([query(frameQuery), query(bootQuery)]);
  const average = (total, count, digits) => Number(count) > 0 ? Number((Number(total) / Number(count)).toFixed(digits)) : null;
  console.log(JSON.stringify({
    hours,
    frames: frames.map(({ weighted_gpu_p95_ms, ...row }) => ({
      ...row, avg_gpu_p95_ms: average(weighted_gpu_p95_ms, row.gpu_reports, 2),
    })),
    boot: boot.map(({ weighted_play_ms, ...row }) => ({
      ...row, avg_play_ms: average(weighted_play_ms, row.with_play_time, 1),
    })),
  }, null, 2));
}
