// Run against the dev server. A queued camera beat must own F until it finishes.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5173/";
const browser = await chromium.launch({channel:"chrome", args:["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"]});
try {
  const page = await browser.newPage({viewport:{width:960,height:640}});
  page.setDefaultTimeout(90000);
  await page.routeWebSocket("**/*", () => {});
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(new URL("?campaign=1", base).href, {waitUntil:"domcontentloaded"});
  await page.evaluate(async () => {
    const {qaCheckpoint} = await import("/src/campaign/qa-checkpoints.ts");
    localStorage.setItem("rio-save", JSON.stringify(qaCheckpoint("police:cell")));
  });
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#view[data-ready=true]").waitFor();
  await page.locator("#play").click();
  await page.waitForFunction(() => window.__campaign?.prompt()?.includes("evidence hook"));
  await page.evaluate(() => {
    const ctx = __campaign.ctx;
    window.beats = [];
    ctx.say("Léo", "First test line.");
    ctx.cue(done => { beats.push("camera"); done(); });
    ctx.say("Léo", "Second test line.");
    ctx.cue(done => { beats.push("action"); window.releaseAction = done; });
  });
  const subtitles = page.locator("#subtitles");
  await subtitles.filter({hasText:"First test line."}).waitFor();
  await page.keyboard.down("f");
  await subtitles.filter({hasText:"Second test line."}).waitFor();
  await page.keyboard.down("f"); // auto-repeat while held
  await page.keyboard.up("f");
  assert.deepEqual(await page.evaluate(() => beats), ["camera"]);
  await page.keyboard.press("f");
  await page.waitForFunction(() => !!window.releaseAction);
  await page.keyboard.press("f");
  assert.deepEqual(await page.evaluate(() => beats), ["camera","action"]);
  assert.equal(await page.evaluate(() => __campaign.ctx.state.clues.includes("C7")), false);
  await page.evaluate(() => releaseAction());
  // These two ordinary actions at the bars can still be taken in quick succession.
  await page.keyboard.press("f");
  await page.keyboard.press("f");
  assert.ok(await page.evaluate(() => __campaign.ctx.state.clues.includes("C7") && __campaign.ctx.state.flags.dealHeard));
  assert.deepEqual(errors, []);
  console.log("PASS · one line per press, both staged beats preserved, evidence and interview actions intact.");
} finally { await browser.close(); }
