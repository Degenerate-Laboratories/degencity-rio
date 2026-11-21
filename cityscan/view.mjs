// Captures of the running game at any world points.
// Usage: node cityscan/view.mjs <label> <name>=<x>,<z>[,<yaw>][@<eye up>,<down>,<ahead>] ...   (TARGET=http://127.0.0.1:5174)
// A map stop works in place of a position: <name>=race-tuneis@12,.3
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [label = "now", ...views] = process.argv.slice(2), target = process.env.TARGET ?? "http://127.0.0.1:5174";
const out = new URL("./out/", import.meta.url).pathname;
await mkdir(out, {recursive: true});
const browser = await chromium.launch({channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"]});
try {
  for (const view of views) {
    const [name, spec] = view.split("="), [pos, eye] = spec.split("@");
    const page = await browser.newPage({viewport: {width: 1280, height: 720}}), issues = [];
    page.on("pageerror", e => issues.push(String(e)));
    await page.goto(`${target}/?${/^[-\d.]/.test(pos) ? "pos" : "at"}=${pos}${eye ? "&eye=" + eye : ""}${process.env.EXTRA ? "&" + process.env.EXTRA : ""}`);
    await page.locator("#play").click();
    page.on("console", m => { if (m.type() === "error") issues.push(m.text().slice(0, 400)); });
    await page.waitForSelector("#hud:not([hidden])", {timeout: 90000}).catch(e => { console.log(name, "did not open", [...new Set(issues)]); throw e; });
    await page.waitForTimeout(3500);
    await page.screenshot({path: `${out}view_${label}_${name}.jpg`, quality: 82});
    console.log(name, pos, issues.length ? [...new Set(issues)] : "ok");
    await page.close();
  }
} finally { await browser.close(); }
