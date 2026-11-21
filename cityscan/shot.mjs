// Street-level captures of the running game at one map stop.
// Usage: node cityscan/shot.mjs [stop=copa] [label=now] [extra query, e.g. eye=150,1] [url=http://127.0.0.1:5174]
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [stop = "copa", label = "now", extra = "", target = "http://127.0.0.1:5174"] = process.argv.slice(2);
const out = new URL("./out/", import.meta.url).pathname;
await mkdir(out, {recursive: true});
const browser = await chromium.launch({channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"]});
try {
  const page = await browser.newPage({viewport: {width: 1280, height: 720}});
  const issues = [];
  page.on("pageerror", e => issues.push(String(e)));
  page.on("console", m => { if (m.type() === "error" || m.type() === "warning") issues.push(m.text().slice(0, 300)); });
  await page.goto(`${target}/?at=${stop}&${extra}`);
  await page.locator("#play").click(); // a real click, so audio is allowed to start
  await page.waitForSelector("#hud:not([hidden])", {timeout: 120000});
  const shot = async name => {
    await page.waitForTimeout(1500);
    await page.screenshot({path: `${out}game_${stop}_${label}_${name}.jpg`, quality: 85});
  };
  const hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
  await shot("1-arrive");
  await hold("ArrowLeft", 700); await shot("2-left");
  await hold("ArrowRight", 1400); await shot("3-right");
  await hold("KeyW", 4000); await shot("4-walk");
  const d = await page.locator("#view").evaluate(v => ({...v.dataset}));
  const seen = [...new Set(issues)].filter(t => !/AudioContext|status of 404|is not valid JSON/.test(t)); // known before this work
  console.log(stop, d.renderer, "x", d.x, "z", d.z, seen.length ? seen : "no new errors", d.sound ?? "", d.water ?? "", (d.forest ?? "").slice(0, 160), d.profile ?? "");
} finally { await browser.close(); }
