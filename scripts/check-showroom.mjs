// node scripts/check-showroom.mjs http://127.0.0.1:4463 [--pt] [--stills]
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:4463/";
const pt = process.argv.includes("--pt"), stills = process.argv.includes("--stills");
const out = "test-results/showroom";
if (stills) await mkdir(out, {recursive: true});
const browser = await chromium.launch({channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"]});
const desktop = {width: 1440, height: 900};
const page = await browser.newPage({viewport: desktop, locale: pt ? "pt-BR" : "en-US", serviceWorkers: "block"});
const panel = page.locator("#carshop-opts"), errors = [];
const button = (act, val) => panel.locator('[data-act="'+act+'"]'+(val?'[data-val="'+val+'"]':''));
const click = (a, v) => button(a, v).click();
async function shot(id) {
  if (!stills) return;
  await page.waitForTimeout(1750);
  await page.screenshot({path: out + "/" + (pt ? "pt-" : "") + id + ".jpg", quality: 85});
}
async function open() {
  await page.keyboard.press("Slash");
  await page.keyboard.press("KeyX");
  await page.locator("dialog[open] input").fill("carshop");
  await page.keyboard.press("Enter");
  await page.locator("#carshop:not([hidden]):not(.loading)").waitFor({timeout: 60000});
}
try {
  page.on("pageerror", e => {errors.push(e.message); console.log(e.message);});
  page.on("console", m => {if (m.type() === "error") console.log(m.text().slice(0, 190));});
  await page.addInitScript(pt => {
    localStorage.setItem("rio-locale", pt ? "pt-BR" : "en");
    localStorage.setItem("rio-quality", "low");
    localStorage.setItem("garage.v1.imperial", JSON.stringify({wheel: "star", "acc.removed": "on"}));
    window.__yardFrame = () => {window.submitted = (window.submitted ?? 0) + 1;};
  }, pt);
  await page.goto(new URL("?at=race-atlantica&yard-profile", base).href, {waitUntil: "domcontentloaded"});
  await page.locator('#view[data-ready=true]').waitFor({timeout: 120000});
  await page.locator("#play").click();
  await page.waitForFunction(() => window.submitted > 5);
  await open();
  await shot("home");
  const paused = await page.evaluate(() => window.submitted);
  await page.keyboard.press("KeyM");
  await page.keyboard.press("KeyP");
  await click("class", "gt");
  assert.equal(await button("model").count(), 3);
  await shot("gt");
  await page.setViewportSize({width: 390, height: 844});
  await shot("portrait");
  await button("model").filter({hasText: "Imperial"}).click();
  await button("customize").waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.dataset.act), "customize");
  assert.equal(await button("customize").innerText().then(s=>s.toLowerCase()), pt ? "personalizar" : "customize");
  await page.keyboard.press("Enter");
  await click("tab", "wheels");
  assert.match(await button("wheel", "star").getAttribute("class"), /\bon\b/);
  await click("tab", "brakes");
  assert.match(await button("brakes", "stock").getAttribute("class"), /\bon\b/);
  await click("brakes", "race");
  await shot("portrait-brakes");
  await page.setViewportSize(desktop);
  await shot("brakes");
  await click("tab", "parts");
  await click("acc", "roofRack");
  await shot("basket");
  assert.equal(await page.evaluate(() => window.submitted), paused, "world advanced behind the showroom");
  await click("assign");
  await page.locator("#carshop").waitFor({state: "hidden"});
  await page.waitForFunction(p => window.submitted > p + 4, paused);
  const {id, boost, save} = await page.evaluate(() => {
    const spec = window.__fleet.current.car.spec;
    return {id: spec.id, boost: spec.brakeBoost, save: JSON.parse(localStorage.getItem("garage.v1.imperial"))};
  });
  assert.equal(id, "imperial");
  assert.ok(boost > 1);
  assert.equal(save.brakes, "race");
  assert.equal(save["acc.roofRack"], "on");
  assert.equal(save["acc.removed"], undefined);
  await open();
  await click("class", "super");
  await button("model").filter({hasText: "Trovão"}).click();
  await click("customize");
  assert.equal(await button("tab", "body").count(), 0);
  assert.equal(await button("tab", "wheels").count(), 0);
  await click("tab","engine");
  await click("assign");
  await page.locator("#carshop").waitFor({state: "hidden"});
  await page.waitForFunction(()=>window.__fleet.current.car.spec.id==="trovao");
  await open();
  await click("class", "bike");
  await button("model").filter({hasText: "Léo"}).click();
  assert.match(await panel.locator(".gs-stat-line").innerText(), /126/);
  await click("customize");
  await click("tab","body");
  assert.equal(await button("finish").count(),0);
  await click("assign");
  await page.locator("#carshop").waitFor({state: "hidden"});
  await page.waitForFunction(()=>window.__fleet.current.car.spec.id==="bike");
  await open();
  await click("class", "bike");
  await button("model").filter({hasText: "Cavalaque"}).click();
  assert.match(await panel.locator(".gs-stat-line").innerText(), /450/);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await click("class", "gt");
  await button("model").filter({hasText: "Imperial"}).click();
  await click("customize");
  await click("tab", "parts");
  assert.match(await button("acc", "roofRack").getAttribute("class"), /\bon\b/);
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "garage.v1.imperial") throw new DOMException("Storage blocked", "QuotaExceededError");
      return set.call(this, key, value);
    };
  });
  await click("assign");
  await panel.getByRole("alert").waitFor({state:"visible"});
  await page.keyboard.press("Backquote");
  await page.locator("#carshop").waitFor({state: "hidden"});
  assert.deepEqual(errors, []);
  console.log("PASS showroom", pt ? "pt-BR" : "en", "pause, resize, keyboard, legacy build, brakes, basket, assignment, bike rating, reopen and storage failure");
} catch (e) {
  if (stills) await page.screenshot({path:out+"/failed.jpg"}).catch(()=>{});
  throw e;
} finally {
  await browser.close();
}
