// Mini World Rio reference captures around the Tabajaras/Babilônia area. Opens the site at multiple
// viewpoints and saves full-viewport screenshots. Usage: node scripts/miniworld-capture.mjs
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const out = "ref-material/downloads/miniworld-rio";
// The URL the owner provided centers around v=0.4214,0.4198 (roughly Tabajaras/Babilônia).
// Try nearby views to capture the favela fabric, paths, and street life.
const views = [
  ["tabajaras-center",   "city=rio_niteroi&v=0.4214,0.4198,15.51"],
  ["tabajaras-wide",     "city=rio_niteroi&v=0.4214,0.4198,45"],
  ["babilonia-look",     "city=rio_niteroi&v=0.418,0.422,22"],
  ["ladeira-approach",   "city=rio_niteroi&v=0.425,0.415,18"],
  ["copacabana-edge",    "city=rio_niteroi&v=0.428,0.412,30"],
];

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
const failures = [];
try {
  for (const [name, params] of views) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } }), page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto(`https://miniworld.marceloeduardo.com/cidades/?${params}`);
    // Wait for the canvas to appear and a couple frames to render
    await page.waitForFunction(() => document.querySelector("canvas"), null, { timeout: 30000 });
    await page.waitForTimeout(8000);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log(`${name}: ${out}/${name}.png${errors.length ? "  ERROR " + errors[0] : ""}`);
    if (errors.length) failures.push(name + ": " + errors[0]);
    await context.close();
  }
} finally { await browser.close(); }
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }