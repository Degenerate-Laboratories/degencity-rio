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
  page.on("response", async response => {
    if (response.url() !== "https://api.opengame.gg/v1/achievements" || response.request().method() !== "POST") return;
    const result = await response.json().catch(() => ({}));
    receipts.push({status:response.status(),id:result?.achievementId,unlocked:result?.unlocked,source:result?.source});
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
  const banner = first.frame.locator("#achievement-banner");
  await banner.getByText("Good Boy",{exact:true}).waitFor();
  const detail = gallery ? "Saved to OpenGame as a guest" : "Saved on this device";
  await banner.getByText(detail,{exact:true}).waitFor();
  // The achievement stays readable in the scene while Léo's normal HUD is hidden.
  await first.frame.waitForFunction(() => document.querySelector("#hud").hidden &&
    document.querySelector("#achievement-banner").checkVisibility() && document.querySelector(".story-black").style.opacity === "0");
  if (process.env.RIO_PET_SCREENSHOT) await first.page.screenshot({path:process.env.RIO_PET_SCREENSHOT});
  await first.frame.waitForFunction(() => !document.querySelector("#hud").hidden);
  await choose(first, "Pet Farofa");
  await banner.getByText("Already earned",{exact:true}).waitFor();
  await first.page.close();

  const second = await play();
  assert.equal(await second.frame.locator("body").getAttribute("data-story-scene"), "0.01");
  await second.frame.locator(".story-objective").filter({hasText:"picked up"}).waitFor();
  await second.frame.evaluate(() => {
    document.querySelector("#wheel").addEventListener("click", () => {
      const start = performance.now();
      const previous = __scene.onAfterRender;
      __scene.onAfterRender = function(renderer, scene, camera, ...rest) {
        previous.call(this, renderer, scene, camera, ...rest);
        if (camera !== __camera) return;
        __scene.onAfterRender = previous;
        const actor = [...__castPeople].find(p => p.kind === "story" && p.id === "luana" && p.actor?.root.visible)?.actor;
        const head = actor?.bone("head");
        const point = head?.getWorldPosition(head.position.clone()).project(__camera);
        window.tvFirstFrame = {
          ms: Math.round(performance.now()-start),
          face: !!actor?.vrm?.expressionManager?.getExpression("aa"),
          onScreen: !!point && Math.abs(point.x)<1 && Math.abs(point.y)<1 && point.z>0 && point.z<1,
          black: Number(getComputedStyle(document.querySelector(".story-black")).opacity),
        };
      };
    }, {capture:true, once:true});
  });
  await choose(second, "Play video game");
  const complaint = second.frame.locator(".story-caption").filter({hasText:"Put the controller down"});
  await complaint.waitFor();
  const firstFrame = await second.frame.evaluate(() => window.tvFirstFrame);
  assert.ok(firstFrame?.face && firstFrame.onScreen && firstFrame.black===0, "Luana must be fully rigged and in view on the first frame after selecting TV: " + JSON.stringify(firstFrame));
  assert.equal(await second.frame.locator("body").getAttribute("data-story-scene"), "0.02");
  await second.page.close();

  const third = await play();
  assert.equal(await third.frame.locator("body").getAttribute("data-story-scene"), "0.02");
  await third.frame.locator(".story-caption").filter({hasText:"Put the controller down"}).waitFor();
  if (gallery) assert.deepEqual(receipts,[{status:200,id:"good_boy",unlocked:true,source:"game_reported"}]);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({url, visits:3, firstFrame, saved:"apartment then Luana at home", achievement:"Good Boy", receipts}));
} finally { await browser.close(); }
