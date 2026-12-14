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
  if (!gallery) await page.routeWebSocket(/^ws:\/\/(?:localhost|127\.0\.0\.1):/, () => {});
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
  await first.frame.locator(".story-caption").filter({hasText:"Twenty minutes"}).first().waitFor();
  // Pressing F during the phone call used to leave a buffered pickup for the
  // first frame of cleanup. Put an actual item in reach to catch that.
  await first.frame.evaluate(() => {
    const pizza = __scene.getObjectByName("pizza");
    const {x,z} = pizza.getWorldPosition(pizza.position.clone()), s = __controller.state;
    __controller.reset({x,z,yaw:0}, {x:s.carX,z:s.carZ,yaw:s.carHeading});
  });
  await first.page.keyboard.press("f");
  await first.frame.locator(".story-objective").filter({hasText:"picked up"}).waitFor();
  await first.frame.locator(".story-hint").filter({hasText:"Pick up"}).waitFor();
  assert.match(await first.frame.locator(".story-objective").innerText(), /0 of \d+ picked up/i);
  await first.page.keyboard.press("f");
  await first.frame.locator(".story-objective").filter({hasText:"1 of"}).waitFor();
  await choose(first, "Pet Farofa");
  const banner = first.frame.locator("#achievement-banner");
  await banner.getByText("Good Boy",{exact:true}).waitFor();
  const detail = gallery ? "Saved to OpenGame as a guest" : "Saved on this device";
  await banner.getByText(detail,{exact:true}).waitFor();
  // The achievement stays readable in the scene while Léo's normal HUD is hidden.
  await first.frame.waitForFunction(() => document.querySelector("#hud").hidden &&
    document.querySelector("#achievement-banner").checkVisibility() && document.querySelector(".story-black").style.opacity === "0");
  if (process.env.RIO_PET_SCREENSHOT) await first.page.screenshot({path:process.env.RIO_PET_SCREENSHOT});
  for(let i=0;i<4;i++)await first.page.keyboard.press("f");
  await first.frame.waitForFunction(() => !document.querySelector("#hud").hidden);
  await first.frame.locator(".story-objective").filter({hasText:"picked up"}).waitFor({timeout:2000});
  await first.page.waitForTimeout(750);
  assert.equal(await first.frame.locator("#hud").isVisible(),true,"F during petting queued another shot");
  await choose(first, "Pet Farofa");
  await banner.getByText("Already earned",{exact:true}).waitFor();
  await first.page.close();

  const second = await play();
  assert.equal(await second.frame.locator("body").getAttribute("data-story-scene"), "0.01");
  await second.frame.locator(".story-objective").filter({hasText:"picked up"}).waitFor();
  const playLabel = "Play video game";
  await choose(second, playLabel);
  const playing = second.frame.locator(".story-hint").filter({hasText:"Keep tidying"});
  await playing.waitFor();
  await second.page.keyboard.press("f");
  await second.frame.locator(".story-objective").filter({hasText:"picked up"}).waitFor();
  assert.equal(await second.frame.locator("body").getAttribute("data-story-scene"), "0.01");
  assert.equal(await second.frame.evaluate(() => __story.flags.homeArrival), undefined);
  await choose(second, playLabel);
  await playing.waitFor();
  await second.frame.evaluate(() => {
    const start = performance.now(), previous = __scene.onAfterRender;
    // A visible subtitle can have no recording. Inspect playback on the same
    // visit that plays the game, including the first decode of each line.
    const play = AudioBufferSourceNode.prototype.start;
    window.tvVoices = [];
    AudioBufferSourceNode.prototype.start = function(...args) {
      const caption = document.querySelector(".story-caption p")?.textContent;
      const clip = this.buffer;
      if (!this.loop && clip && this.context.state === "running" &&
          (caption?.includes("How’d you get here so fast?") || caption === "I heard the controller.")) {
        const pcm = clip.getChannelData(0);
        let sum = 0;
        for (const value of pcm) sum += value * value;
        const voice = {caption, duration:clip.duration, rms:Math.sqrt(sum / pcm.length)};
        const began = this.context.currentTime;
        this.addEventListener("ended", () => voice.played = this.context.currentTime - began);
        window.tvVoices.push(voice);
      }
      return play.apply(this,args);
    };
    __scene.onAfterRender = function(renderer, scene, camera, ...rest) {
      previous.call(this, renderer, scene, camera, ...rest);
      if (camera !== __camera || !__story.flags.homeArrival) return;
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
  });
  if (process.env.RIO_TV_SCREENSHOT) await second.page.screenshot({path:process.env.RIO_TV_SCREENSHOT});
  await second.page.keyboard.press("a");
  await second.page.waitForTimeout(450);
  await second.page.keyboard.press("d");
  const surprise = async ({frame}) => {
    await frame.locator(".story-caption").filter({hasText:"How’d you get here so fast?"}).waitFor();
    await frame.locator(".story-caption").filter({hasText:"I heard the controller."}).waitFor();
  };
  await surprise(second);
  const complaint = second.frame.locator(".story-caption").filter({hasText:"Put the controller down"});
  await complaint.waitFor();
  const voices = await second.frame.evaluate(() => window.tvVoices);
  for (const [words, duration] of [["How’d you get here so fast?",2.57],["I heard the controller.",1.69]]) {
    assert.ok(voices.some(v => v.caption.includes(words) && Math.abs(v.duration-duration)<.08 &&
      v.rms>.01 && v.played>=v.duration-.08), "Missing or interrupted speech for " + words + " " + JSON.stringify(voices));
  }
  const firstFrame = await second.frame.evaluate(() => window.tvFirstFrame);
  assert.ok(firstFrame?.face && firstFrame.onScreen && firstFrame.black===0, "Luana must be fully rigged and in view on the first frame after the game ends: " + JSON.stringify(firstFrame));
  assert.equal(await second.frame.locator("body").getAttribute("data-story-scene"), "0.02");
  await second.page.close();

  const third = await play();
  assert.equal(await third.frame.locator("body").getAttribute("data-story-scene"), "0.02");
  await surprise(third);
  await third.frame.locator(".story-caption").filter({hasText:"Put the controller down"}).waitFor();
  if (gallery) assert.deepEqual(receipts,[{status:200,id:"good_boy",unlocked:true,source:"game_reported"}]);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({url, visits:3, firstFrame, saved:"apartment then Luana at home", achievement:"Good Boy", receipts}));
} finally { await browser.close(); }
