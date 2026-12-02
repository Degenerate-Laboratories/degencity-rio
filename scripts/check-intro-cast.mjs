// Play the public campaign from its normal entry on either host and inspect the character meshes used in rendered frames.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [url = "http://127.0.0.1:4214/"] = process.argv.slice(2);
const observeOnly = process.argv.includes("--baseline");
const browser = await chromium.launch({channel:"chrome", args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const capture = process.env.RIO_CAPTURES;
if (capture) await mkdir(capture, {recursive:true});
try {
  const page = await browser.newPage({viewport:{width:1200,height:780}});
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(url,{waitUntil:"domcontentloaded"});
  let frame = page.mainFrame();
  if (new URL(url).hostname === "opengame.io") {
    const launch = page.getByRole("button",{name:/^play( game| now)?$/i}).first();
    if (await launch.isVisible()) await launch.click();
    await page.locator('iframe[src*=".opengame.gg"]').first().waitFor({state:"attached"});
    const hosted = f => new URL(f.url() || "about:blank").hostname.endsWith(".opengame.gg");
    frame = page.frames().find(hosted) ?? await page.waitForEvent("framenavigated",hosted);
  }
  await frame.waitForFunction(() => window.__scene && document.querySelector("#view")?.dataset.ready === "true");
  await frame.evaluate(() => {
    const counts = window.castAudit = {framesWithCast:0, framesMissingRig:0, missing:[], tomeDraws:0};
    const afterRender = __scene.onAfterRender;
    __scene.onAfterRender = function(renderer, scene, camera, ...rest) {
      afterRender.call(this, renderer, scene, camera, ...rest);
      if (camera !== __camera || !document.body.dataset.storyScene?.startsWith("0.") || Number(document.body.dataset.storyRow) < 0) return;
      const black = document.querySelector(".story-black");
      if (!black || Number(getComputedStyle(black).opacity) >= 1) return;
      const staged = [...__castPeople].filter(p => p.kind === "story" && p.root.visible);
      if (!staged.length) return;
      counts.framesWithCast++;
      const missing = staged.filter(p => !p.actor?.root.visible).map(p => p.id);
      if (missing.length) {
        counts.framesMissingRig++;
        if (!counts.missing.length) counts.missing = [document.body.dataset.storyScene, ...missing];
      }
    };
  });
  if (await frame.locator("#play").isVisible()) await frame.locator("#play").click();
  for (let n=1;n<7;n++) {
    await frame.waitForFunction(id => document.body.dataset.storyScene === id && Number(document.body.dataset.storyRow)>=0,"0.0"+n);
    await page.keyboard.press("n");
  }
  await frame.locator(".story-caption").filter({hasText:"I looked. The gold"}).waitFor();
  await frame.evaluate(() => {
    const tome = [...__castPeople].find(p => p.kind === "story" && p.id === "tome");
    tome?.actor?.root.traverseVisible(mesh => {
      if (!mesh.isSkinnedMesh) return;
      const afterRender = mesh.onAfterRender;
      mesh.onAfterRender = function(renderer, scene, camera, ...rest) {
        afterRender.call(this, renderer, scene, camera, ...rest);
        if (camera === __camera && scene === __scene) window.castAudit.tomeDraws++;
      };
    });
  });
  if (!observeOnly) await frame.waitForFunction(() => window.castAudit.tomeDraws > 0);
  const result = await frame.evaluate(() => {
    const party = [...__castPeople].filter(p => p.kind === "story").map(p => {
      let triangles = 0;
      p.actor?.root.traverse(mesh => { if (mesh.isSkinnedMesh) triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3; });
      return {id:p.id, rig:!!p.actor?.root.visible, triangles};
    });
    const actor = [...__castPeople].find(p => p.kind === "story" && p.id === "tome")?.actor;
    const textures = new Set();
    actor?.root.traverse(mesh => {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) if (m?.map?.image?.width) textures.add(m.map.image.width);
    });
    return {origin:location.origin,...window.castAudit,party,tomeFace:!!actor?.vrm?.expressionManager?.getExpression("aa"),textures:[...textures]};
  });
  if (capture) await frame.locator("body").screenshot({path:capture+"/tome.png"});
  console.log(JSON.stringify(result));
  assert.deepEqual(errors,[]);
  assert.ok(result.framesWithCast>0 && result.party.length===8 && result.tomeFace && result.textures.includes(2048));
  if (!observeOnly) {
    assert.equal(result.framesMissingRig,0,`Staged actor missing from a revealed frame: ${result.missing.join(", ")}`);
    assert.ok(result.party.every(p=>p.rig && p.triangles>0),"Every actor in the kidnapping has a visible skinned model.");
  }
} finally { await browser.close(); }
