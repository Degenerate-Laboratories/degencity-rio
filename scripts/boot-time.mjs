// Boot time of a served build, the way OpenGame's playtest sees it: a cold cache at 1920×1080, ?start=1 (Play already
// pressed), each boot:<stage> mark from src/client/main.ts, the bytes before ready, files fetched twice and preload
// warnings. MBPS=25 throttles the link (40 ms latency).
// Usage: serve dist-public (python3 -m http.server 4190 --bind 127.0.0.1 -d dist-public), then
//   make boot-time [URL=http://127.0.0.1:4190/play/?start=1] [MBPS=25]
import { chromium } from "@playwright/test";
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"] });
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p); await cdp.send("Network.enable"); await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
if (process.env.MBPS) await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 40, downloadThroughput: +process.env.MBPS * 125000, uploadThroughput: 1250000 });
const warn = []; p.on("console", m => { if (/preload/i.test(m.text())) warn.push(m.text().slice(0, 140)); });
const reqs = new Map(); let bytes = 0;
cdp.on("Network.requestWillBeSent", e => reqs.set(e.requestId, { url: e.request.url, t0: e.timestamp }));
cdp.on("Network.loadingFinished", e => { bytes += e.encodedDataLength; const r = reqs.get(e.requestId); if (r) { r.bytes = e.encodedDataLength; r.t1 = e.timestamp; } });
await p.goto(process.argv[2] ?? "http://127.0.0.1:4190/play/?start=1");
await p.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 180000 });
const marks = await p.evaluate(() => performance.getEntriesByType("mark").filter(m => m.name.startsWith("boot:")).map(m => [m.name.slice(5), Math.round(m.startTime)]));
const nav = await p.evaluate(() => Math.round(performance.now()));
let prev = 0; for (const [n, t] of marks) { console.log(String(t).padStart(6), "+" + String(t - prev).padStart(5), n); prev = t; }
console.log("ready at", nav, "ms; MiB", (bytes / 1048576).toFixed(1));
const seen = {}; for (const r of reqs.values()) if (r.bytes > 100000) seen[r.url] = (seen[r.url] ?? 0) + 1;
console.log("downloaded twice:", Object.entries(seen).filter(([, n]) => n > 1).map(([u]) => u.split("/").pop()));
console.log("preload warnings:", warn.length, warn.slice(0, 6));
const big = [...reqs.values()].filter(r => r.bytes).sort((a, b) => b.bytes - a.bytes).slice(0, 15);
for (const r of big) console.log((r.bytes / 1048576).toFixed(2).padStart(6), "MiB", r.url.replace(/^https?:\/\/[^/]+/, ""));
await b.close();
