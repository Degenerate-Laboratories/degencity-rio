// Frames from a preview lap: node cityscan/lap.mjs <circuit id> <seconds between frames> <frames> [<x>,<z> to start from] [label]
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";
const [id = "atlantica", gap = "8", count = "6", from = "", label = id] = process.argv.slice(2), out = new URL("./out/", import.meta.url).pathname;
await mkdir(out, {recursive: true});
const browser = await chromium.launch({channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"]});
try {
  const page = await browser.newPage({viewport: {width: 1280, height: 720}}), issues = [];
  page.on("pageerror", e => issues.push(String(e)));
  await page.goto(`${process.env.TARGET ?? "http://127.0.0.1:5174"}/?lap=${id}${from ? "&from=" + from : ""}`);
  await page.waitForSelector("#hud:not([hidden])", {timeout: 120000});
  for (let i = 0; i < +count; i++) {
    await page.waitForTimeout(+gap * 1000);
    await page.screenshot({path: `${out}lap_${label}_${i}.jpg`, quality: 80});
    const d = await page.locator("#view").evaluate(v => ({x: v.dataset.x, z: v.dataset.z, mode: v.dataset.mode}));
    console.log(i, d.mode, d.x, d.z, await page.locator("#car-state").textContent());
  }
  console.log(issues.length ? [...new Set(issues)] : "no page errors");
} finally { await browser.close(); }
