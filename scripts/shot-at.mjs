// Stills at named spots: node scripts/shot-at.mjs <base> <out dir> "name:x,z,yaw[,eye up,eye down,eye ahead]" ...
// Same recipe as the Tabajaras walk (time=11, clear), HUD hidden. RIO_QUERY adds to the URL, e.g. review=rival. Refuses to write into a folder that already has stills.
import { mkdir, readdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const [base, out, ...spots] = process.argv.slice(2);
if (!spots.length) throw new Error("usage: shot-at.mjs <base> <out dir> name:x,z,yaw[,up,down,ahead] ...");
await mkdir(out, { recursive: true });
if ((await readdir(out)).some(f => f.endsWith(".png"))) throw new Error(`${out} already has stills: pick a new folder`);
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
try {
  for (const spot of spots) {
    const [name, v] = spot.split(":"), [x, z, yaw, ...eye] = v.split(",");
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    await page.goto(`${base}/?time=11&weather=clear&pos=${x},${z},${yaw}&eye=${eye.length ? eye.join(",") : "1.2,0.05,0"}${process.env.RIO_QUERY ? "&" + process.env.RIO_QUERY : ""}`);
    await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
    await page.click("#play");
    await page.waitForTimeout(7000);
    await page.evaluate(() => { const h = document.getElementById("hud"); if (h) h.hidden = true; });
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log(name, "ok");
    await page.context().close();
  }
} finally { await browser.close(); }
