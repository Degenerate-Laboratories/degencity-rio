// Exercise the real Play button in a cross-site iframe with OpenGame's sandbox permissions.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {chromium} from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5173/";
const wrapper = createServer((_,reply) => {
  reply.writeHead(200, {"Content-Type":"text/html"});
  reply.end('<iframe name="game" width="1000" height="600" sandbox="allow-scripts allow-same-origin allow-pointer-lock" src="' + base + '"></iframe>');
});
await new Promise(done => wrapper.listen(0,"127.0.0.1",done));
const host = "http://localhost:" + wrapper.address().port + "/game";
const browser = await chromium.launch({channel:"chrome", args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const context = await browser.newContext({viewport:{width:1100,height:700}});
const errors = [];
async function open() {
  const page = await context.newPage();
  await page.routeWebSocket("**/*",()=>{});
  page.setDefaultTimeout(120000);
  page.on("pageerror", error => { errors.push(error.message); console.error("Page error", error.message); });
  page.on("console", event => { if(event.type()==="error") console.error(event.text()); });
  page.on("requestfailed", request => { if(request.isNavigationRequest()) console.error(request.url(),request.failure()); });
  await page.goto(host);
  const frame = page.frame({name:"game"});
  const report = setTimeout(async () => console.log("Loading", await frame.evaluate(() => ({
    page:location.href,status:document.querySelector("#load")?.textContent,
    stage:performance.getEntriesByType("mark").at(-1)?.name,
    requests:performance.getEntriesByType("resource").length,
  })).catch(() => undefined)), 18000);
  try { await frame.locator("#view[data-ready=true]").waitFor({state:"attached"}); }
  finally { clearTimeout(report); }
  await frame.locator("#play").click();
  return {page,frame};
}
const stage = (frame, scene, row) => frame.waitForFunction(([id,n]) =>
  document.body.dataset.storyScene === id && Number(document.body.dataset.storyRow) === n, [scene,row]);
try {
  let {page, frame} = await open();
  await stage(frame, "0.01", 0);
  console.log("Fresh Play opened on the flyover.");
  await page.close();
  ({page, frame} = await open());
  await stage(frame, "0.01", 1);
  console.log("Second visit opened on the ringing phone.");
  await frame.waitForFunction(() => document.querySelector(".story-hint")?.textContent.includes("Answer"));
  await page.keyboard.press("f");
  await stage(frame, "0.01", 8);
  console.log("Answered the phone and reached optional cleanup.");
  await frame.locator(".story-hint").filter({hasText:"F · Wait for Luana"}).waitFor();
  await page.keyboard.down("Tab");
  await frame.getByRole("button",{name:"Tidy up",exact:true}).click({force:true});
  await page.keyboard.up("Tab");
  await frame.locator(".story-objective").filter({hasText:/crate|sofa|bedroom|sink|foot of the bed/}).waitFor();
  await frame.evaluate(() => {
    const piece = globalThis.__scene.getObjectByName("pizza");
    const {x,z} = piece.getWorldPosition(piece.position.clone());
    const s = globalThis.__controller.state;
    globalThis.__controller.reset({x,z,yaw:0},{x:s.carX,z:s.carZ,yaw:s.carHeading});
  });
  await frame.waitForFunction(() => document.querySelector(".story-hint")?.textContent.includes("Pick up"));
  await page.keyboard.press("f");
  await frame.waitForFunction(() => JSON.parse(localStorage.getItem("rio-save"))?.prologue?.cleaned.length === 1);
  console.log("The pickup saved immediately.");
  await page.close();
  ({page, frame} = await open());
  await stage(frame, "0.01", 8);
  await frame.waitForFunction(() => document.querySelector(".story-objective")?.textContent.includes("1 of 6"));
  const restored = await frame.evaluate(() => {
    const key = JSON.parse(localStorage.getItem("rio-save")).prologue.cleaned[0];
    return {key, visible:globalThis.__scene.getObjectByName(key).visible};
  });
  assert.equal(restored.visible,false);
  await frame.locator(".story-hint").filter({hasText:"F · Wait for Luana"}).waitFor();
  await page.keyboard.press("f");
  await frame.waitForFunction(() => document.body.dataset.storyScene === "0.02" && document.querySelector(".story-caption")?.textContent.includes("Farofa!"));
  await page.close();
  ({page, frame} = await open());
  await frame.waitForFunction(() => document.body.dataset.storyScene === "0.02" && document.querySelector(".story-caption")?.textContent.includes("Farofa!"));
  assert.equal(await frame.evaluate(id => globalThis.__scene.getObjectByName(id).visible, restored.key),false);
  await page.keyboard.press("m");
  await frame.locator("#game-tab").click();await frame.locator("#new-game").click();
  await frame.locator("#new-game").click();
  await frame.waitForLoadState("load");
  await frame.locator("#view[data-ready=true]").waitFor({state:"attached"});
  await frame.locator("#play").click();
  await stage(frame, "0.01", 0);
  assert.equal(await frame.evaluate(() => JSON.parse(localStorage.getItem("rio-save")).prologue.cleaned.length),0);
  assert.deepEqual(errors,[]);
  console.log("Cross-site Play survived closing and reopening the tab at the phone, mid-cleanup (one item still gone), and Luana’s arrival. New game restored the original flyover and all six items.");
} finally { await browser.close(); wrapper.close(); }
