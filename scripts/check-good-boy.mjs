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
  let player = "leo", preview = false, failing = true;
  const attempts = [];
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === parent) {
      const identity = player ? {id:player, handle:player, signedIn:true, ogNumber:1} : null;
      const session = {og:1,type:"session",token:player ?? "guest",player:identity,preview,capabilities:["identity"]};
      return route.fulfill({contentType:"text/html",body:`<script>
        onmessage = e => { if(e.origin === '${game}' && e.data.type === 'ready')
          e.source.postMessage(${JSON.stringify(session)}, e.origin); };
        </script><iframe src="${game}"></iframe>`});
    }
    if (url.origin === game && url.pathname === "/sdk.js") return route.fulfill({contentType:"text/javascript",body:sdk});
    if (url.origin === game && url.pathname === "/good-boy.js") return route.fulfill({contentType:"text/javascript",body:code});
    if (url.origin === game) return route.fulfill({contentType:"text/html",body:`<script type="importmap">
      {"imports":{"@opengamehq/sdk":"/sdk.js"}}</script><script type="module">
      import {og} from '@opengamehq/sdk'; import {watchGoodBoy, earnGoodBoy} from '/good-boy.js';
      watchGoodBoy(); await og.init(); window.pet = earnGoodBoy; window.connected = og.env.connected;</script>`});
    if (url.href === "https://api.opengame.gg/v1/achievements") {
      const headers = {"access-control-allow-origin": game, "access-control-allow-methods":"POST, OPTIONS",
        "access-control-allow-headers":"authorization, content-type"};
      if (req.method() === "OPTIONS") return route.fulfill({status:204,headers});
      assert.deepEqual(req.postDataJSON(),{achievement:"good_boy"});
      attempts.push(req.headers().authorization);
      return route.fulfill({status:failing ? 503 : 200,headers,json:{achievementId:"good_boy",unlocked:true,
        firstUnlock:true,unlockedAt:new Date().toISOString(),source:"game_reported"}});
    }
    return route.abort();
  });
  async function open() {
    await page.goto(parent);
    const frame = page.frame({url:game + "/"});
    await frame.waitForFunction(() => window.connected);
    return frame;
  }
  let frame = await open();
  assert.deepEqual(attempts,[]);
  const failed = page.waitForResponse(r => r.url().endsWith("/v1/achievements") && r.status() === 503);
  assert.equal(await frame.evaluate(() => window.pet()),true);
  await failed;
  assert.equal(await frame.evaluate(() => localStorage.getItem("rio-good-boy:player:leo")), "earned");
  player = "luana"; failing = false;
  await open();
  assert.deepEqual(attempts,["Bearer leo"]);
  player = "leo"; frame = await open();
  await frame.waitForFunction(() => localStorage.getItem("rio-good-boy:player:leo") === "sent");
  assert.equal(await frame.evaluate(() => window.pet()),false);
  await open();
  assert.deepEqual(attempts,["Bearer leo","Bearer leo"]);
  player = null; preview = true; frame = await open();
  assert.equal(await frame.evaluate(() => window.pet()),true);
  assert.equal(attempts.length,2);
  preview = false; frame = await open();
  assert.equal(await frame.evaluate(() => window.pet()),true);
  await frame.waitForFunction(() => localStorage.getItem("rio-good-boy:guest") === "sent");
  assert.deepEqual(attempts,["Bearer leo","Bearer leo","Bearer guest"]);
  await page.goto(game);
  await page.waitForFunction(() => typeof window.pet === "function");
  assert.equal(await page.evaluate(() => window.pet()),true);
  await page.reload();
  await page.waitForFunction(() => typeof window.pet === "function");
  assert.equal(await page.evaluate(() => window.pet()),false);
  assert.equal(attempts.length,3);
  player = "luana"; frame = await open();
  await page.context().setOffline(true);
  await frame.waitForFunction(() => !navigator.onLine);
  assert.equal(await frame.evaluate(() => window.pet()),true);
  assert.equal(attempts.length,3);
  await page.context().setOffline(false);
  await frame.waitForFunction(() => localStorage.getItem("rio-good-boy:player:luana") === "sent");
  assert.equal(attempts.at(-1),"Bearer luana");
  console.log("Good Boy passed for first pet, retry on return, account isolation, duplicate pet, preview, guest, standalone and reconnect.");
} finally { await browser.close(); }
