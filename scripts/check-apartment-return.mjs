// Run against a release build or the published gallery page. Each visit uses a new tab in the same browser.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const url = process.argv[2] ?? "http://127.0.0.1:4173/";
const gallery = new URL(url).hostname === "opengame.io";
const browser = await chromium.launch({channel:"chrome", args:["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"]});
const context = await browser.newContext({viewport:{width:1180, height:720}});
const errors = [], receipts = [];

async function play() {
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (new URL(response.url()).host === "api.opengame.gg" && response.url().includes("achievement") && response.request().method() === "POST") receipts.push(response.status());
  });
  await page.goto(url, {waitUntil:"domcontentloaded"});
  let frame = page.mainFrame();
  if (gallery) {
    const start = page.getByRole("button", {name:/^play( game| now)?$/i}).first();
    if (await start.isVisible()) await start.click();
    await page.locator('iframe[src*="opengame.gg"]').first().waitFor({state:"attached"});
    const game = f => new URL(f.url() || "about:blank").hostname.endsWith(".opengame.gg");
    frame = page.frames().find(game) ?? await page.waitForEvent("framenavigated", game);
  }
  await frame.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true");
  if (await frame.locator("#play").isVisible()) await frame.locator("#play").click();
  await frame.waitForFunction(() => Number(document.body.dataset.storyRow) >= 0);
  return {page, frame};
}

async function choose({page, frame}, name) {
  await page.keyboard.down("Tab");
  try { await frame.getByRole("button", {name, exact:true}).click({force:true}); }
  finally { await page.keyboard.up("Tab"); }
}

try {
  const first = await play();
  await first.frame.locator(".story-hint").filter({hasText:"F · Answer"}).waitFor();
  await first.page.keyboard.press("f");
  await first.frame.locator(".story-objective").filter({hasText:"picked up"}).waitFor();
  await choose(first, "Pet Farofa");
  await first.frame.getByText("Achievement unlocked · Good Boy", {exact:true}).waitFor();
  await first.frame.waitForFunction(() => !document.querySelector(".story-hint")?.textContent.includes("Achievement unlocked"));
  await first.page.close();

  const second = await play();
  assert.equal(await second.frame.locator("body").getAttribute("data-story-scene"), "0.01");
  await second.frame.locator(".story-objective").filter({hasText:"picked up"}).waitFor();
  await choose(second, "Play video game");
  const complaint = second.frame.locator(".story-caption").filter({hasText:"Put the controller down"});
  await complaint.waitFor();
  assert.equal(await second.frame.locator("body").getAttribute("data-story-scene"), "0.02");
  await second.page.close();

  const third = await play();
  assert.equal(await third.frame.locator("body").getAttribute("data-story-scene"), "0.02");
  await third.frame.locator(".story-caption").filter({hasText:"Put the controller down"}).waitFor();
  if (gallery) assert.ok(receipts.some(status => status >= 200 && status < 300), "OpenGame acknowledged the guest achievement: " + receipts);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({url, visits:3, saved:"apartment then Luana at home", achievement:"Good Boy", receipts}));
} finally { await browser.close(); }
