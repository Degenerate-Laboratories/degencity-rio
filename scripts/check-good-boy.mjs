// Exercise the installed SDK in an iframe with a local test host and intercepted achievement receipts.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {chromium} from "@playwright/test";

const parent = "http://localhost:4590", game = "http://localhost:4591";
const sdk = await readFile(new URL(import.meta.resolve("@opengamehq/sdk")), "utf8");
const code = stripTypeScriptTypes(await readFile(new URL("../src/client/good-boy.ts", import.meta.url), "utf8"));
const manifest = JSON.parse(await readFile(new URL("../opengame.json", import.meta.url)));
assert.equal(manifest.achievements.find(a => a.id === "good_boy")?.title, "Good Boy");
const browser = await chromium.launch({channel:"chrome"});
try {
  const page = await browser.newPage();
  let player = "leo", preview = false, failing = true, holdSession = false, qa = false, noCredential = false;
  const attempts = [];
  const saved = new Set(), reads = [];
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === parent) {
      const identity = player ? {id:player, handle:player, signedIn:true, ogNumber:1} : null;
      const session = {og:1,type:"session",token:noCredential ? null : player ?? "guest",player:identity,preview,capabilities:["identity"]};
      return route.fulfill({contentType:"text/html",body:`<script>
        window.resolveSession = () => frames[0].postMessage(${JSON.stringify(session)}, '${game}');
        onmessage = e => { if(!${holdSession} && e.origin === '${game}' && e.data.type === 'ready')
          resolveSession(); };
        </script><iframe src="${game}"></iframe>`});
    }
    if (url.origin === game && url.pathname === "/sdk.js") return route.fulfill({contentType:"text/javascript",body:sdk});
    if (url.origin === game && url.pathname === "/good-boy.js") return route.fulfill({contentType:"text/javascript",body:code});
    if (url.origin === game) return route.fulfill({contentType:"text/html",body:`<aside id="achievement-banner" hidden><small></small><strong>Good Boy</strong><span></span></aside>
      <p id="good-boy-entry" hidden></p><script type="importmap">
      {"imports":{"@opengamehq/sdk":"/sdk.js"}}</script><script type="module">
      import {og} from '@opengamehq/sdk'; import {watchGoodBoy, earnGoodBoy} from '/good-boy.js';
      watchGoodBoy(${qa}); window.pet = earnGoodBoy; await og.init(); window.connected = og.env.connected;</script>`});
    if (url.href === "https://api.opengame.gg/v1/achievements") {
      const headers = {"access-control-allow-origin": game, "access-control-allow-methods":"POST, OPTIONS",
        "access-control-allow-headers":"authorization, content-type"};
      if (req.method() === "OPTIONS") return route.fulfill({status:204,headers});
      const owner = req.headers().authorization;
      if (req.method() === "GET") {
        reads.push(owner);
        return route.fulfill({headers,json:[{achievementId:"good_boy",title:"Good Boy",description:"Play with Farofa.",
          unlocked:saved.has(owner),unlockedAt:saved.has(owner) ? new Date().toISOString() : null,source:"game_reported"}]});
      }
      assert.deepEqual(req.postDataJSON(),{achievement:"good_boy"});
      attempts.push(owner);
      const firstUnlock = !saved.has(owner);
      if (!failing) saved.add(owner);
      return route.fulfill({status:failing ? 503 : 200,headers,json:{achievementId:"good_boy",unlocked:true,
        firstUnlock,unlockedAt:new Date().toISOString(),source:"game_reported"}});
    }
    return route.abort();
  });
  async function open() {
    await page.goto(parent);
    const frame = page.frame({url:game + "/"});
    if (holdSession) await frame.waitForFunction(() => typeof window.pet === "function");
    else await frame.waitForFunction(() => window.connected);
    return frame;
  }
  let frame = await open();
  assert.deepEqual(attempts,[]);
  const failed = page.waitForResponse(r => r.url().endsWith("/v1/achievements") && r.status() === 503);
  assert.equal(await frame.evaluate(() => window.pet()),true);
  await failed;
  assert.match(await frame.locator("#achievement-banner").innerText(), /Waiting for OpenGame confirmation/);
  assert.equal(await frame.evaluate(() => localStorage.getItem("rio-good-boy:player:leo")), "earned");
  // Network retries from the failing Leo session are valid while the browser changes pages.
  player = "luana";
  await open();
  assert.ok(attempts.length && attempts.every(owner=>owner==="Bearer leo"));
  const failedAttempts=attempts.length;
  failing=false;
  player = "leo"; frame = await open();
  await frame.waitForFunction(() => localStorage.getItem("rio-good-boy:player:leo") === "sent");
  assert.equal(await frame.evaluate(() => window.pet()),false);
  assert.match(await frame.locator("#achievement-banner").innerText(), /Already earned[\s\S]*Saved to your OpenGame account/);
  await open();
  assert.equal(attempts.length,failedAttempts+1);
  assert.equal(attempts.at(-1),"Bearer leo");
  player = null; preview = true; frame = await open();
  assert.equal(await frame.evaluate(() => window.pet()),true);
  assert.equal(attempts.length,failedAttempts+1);
  preview = false; frame = await open();
  assert.equal(await frame.evaluate(() => window.pet()),true);
  await frame.waitForFunction(() => localStorage.getItem("rio-good-boy:guest") === "sent");
  assert.equal(attempts.length,failedAttempts+2);
  assert.equal(attempts.at(-1),"Bearer guest");
  await page.goto(game);
  await page.waitForFunction(() => typeof window.pet === "function");
  assert.equal(await page.evaluate(() => window.pet()),true);
  await page.reload();
  await page.waitForFunction(() => typeof window.pet === "function");
  assert.equal(await page.evaluate(() => window.pet()),false);
  assert.equal(attempts.length,failedAttempts+2);
  player = "luana"; frame = await open();
  await page.context().setOffline(true);
  await frame.waitForFunction(() => !navigator.onLine);
  assert.equal(await frame.evaluate(() => window.pet()),true);
  assert.equal(attempts.length,failedAttempts+2);
  await page.context().setOffline(false);
  await frame.waitForFunction(() => localStorage.getItem("rio-good-boy:player:luana") === "sent");
  assert.equal(attempts.at(-1),"Bearer luana");
  // An older local receipt is checked against the platform. Restore a missing unlock for that same player.
  saved.delete("Bearer luana"); const beforeRepair = attempts.length;
  frame = await open();
  await frame.waitForFunction(() => document.querySelector("#good-boy-entry").textContent.includes("Saved to your OpenGame account"));
  assert.equal(attempts.length,beforeRepair+1);
  assert.equal(reads.at(-1),"Bearer luana");
  // The player selects Pet before the frame knows who is playing.
  player = "dani"; holdSession = true; frame = await open();
  assert.equal(await frame.evaluate(() => window.pet()),true);
  assert.equal(await frame.evaluate(() => sessionStorage.getItem("rio-good-boy:waiting")),"earned");
  await page.evaluate(() => window.resolveSession());
  await frame.waitForFunction(() => localStorage.getItem("rio-good-boy:player:dani") === "sent");
  assert.equal(attempts.at(-1),"Bearer dani");
  assert.equal(await frame.evaluate(() => sessionStorage.getItem("rio-good-boy:waiting")),null);
  await frame.evaluate(() => localStorage.removeItem("rio-good-boy:guest"));
  holdSession = false; player = null; noCredential = true;
  frame = await open(); assert.equal(await frame.evaluate(() => window.pet()),true);
  await frame.waitForFunction(() => sessionStorage.getItem("rio-good-boy:waiting") === "earned");
  await page.evaluate(gameOrigin => frames[0].postMessage({og:1,type:"session",token:"lara",capabilities:["identity"],
    player:{id:"lara",handle:"lara",signedIn:true,ogNumber:4}},gameOrigin),game);
  await frame.waitForFunction(() => localStorage.getItem("rio-good-boy:player:lara") === "sent");
  assert.equal(attempts.at(-1),"Bearer lara");
  assert.equal(await frame.evaluate(() => localStorage.getItem("rio-good-boy:guest")),null);
  noCredential = false; qa = true; const beforeQA = attempts.length;
  frame = await open(); assert.equal(await frame.evaluate(() => window.pet()),true);
  assert.match(await frame.locator("#achievement-banner").innerText(), /Test session/);
  assert.equal(attempts.length,beforeQA);
  console.log("First and repeat pet, confirmed receipts, failed delivery, account isolation, preview, guest, standalone, reconnect, reconciliation, late identity and QA passed.");
} finally { await browser.close(); }
