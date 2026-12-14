// BASE=http://127.0.0.1:5173 node scripts/check-perf-log.mjs (or pass the URL as the first argument).
import assert from "node:assert/strict";
import {readdir,readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {chromium} from "@playwright/test";
import {createServer} from "vite";

const dir=resolve(import.meta.dirname,"../artifacts/perf-logs");
const files=()=>readdir(dir).catch(error=>{if(error.code==="ENOENT")return [];throw error;});
const before=new Set(await files());
let base=process.argv[2]||process.env.BASE,server,browser;
const sessions=new Set();
const launchArgs=["--ignore-gpu-blocklist","--enable-unsafe-webgpu"];
if(process.platform==="darwin")launchArgs.push("--use-angle=metal","--enable-gpu");

try{
  if(!base){
    server=await createServer({server:{host:"127.0.0.1",port:0},clearScreen:false});
    await server.listen();
    base=server.resolvedUrls.local[0];
  }

  browser=await chromium.launch({channel:"chrome",headless:true,args:launchArgs});
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"});
  await page.addInitScript(()=>{
    if(location.protocol==="http:"||location.protocol==="https:")localStorage.setItem("rio-quality","low");
  });
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("request",request=>{
    if(request.method()!=="POST"||new URL(request.url()).pathname!=="/__perf")return;
    const line=request.postData()?.split("\n")[0];
    if(line)sessions.add(JSON.parse(line).sessionId);
  });
  const url=new URL("?gang=gate",base);
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator('#view[data-ready="true"]').waitFor({timeout:180000});
  await page.locator("#play").click();
  await page.locator("#hud").waitFor({state:"visible"});
  const overlay=page.locator("#performance-overlay"),toggle=page.locator("#settings-performance");
  assert.equal(await overlay.isVisible(),false,"overlay starts off");

  // Get ten seconds of gameplay with the overlay off, then exercise both controls.
  await page.waitForTimeout(10000);
  await page.locator("#graphics-button").click();
  await toggle.check();
  await overlay.waitFor({state:"visible"});
  await page.waitForFunction(()=>/FPS/.test(document.getElementById("performance-overlay")?.textContent??""));
  assert.equal(await overlay.evaluate(node=>getComputedStyle(node).pointerEvents),"none");
  await page.keyboard.press("F3");
  await overlay.waitFor({state:"hidden"});
  assert.equal(await toggle.isChecked(),false);
  await page.keyboard.press("F3");
  await overlay.waitFor({state:"visible"});
  assert.equal(await toggle.isChecked(),true);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-graphics")).performance),true);
  await toggle.uncheck();
  await overlay.waitFor({state:"hidden"});
  await page.locator('#graphics [data-act="close"]').click();
  await page.waitForTimeout(2000);
  await page.goto("about:blank"); // Exercises the pagehide flush while the session is live.

  let file,rows=[];
  for(let attempt=0;attempt<30;attempt++){
    const candidate=(await files()).find(name=>!before.has(name)&&(!sessions.size||sessions.has(name.slice(0,-6))));
    if(candidate){
      file=resolve(dir,candidate);
      rows=(await readFile(file,"utf8")).trim().split("\n").map(line=>JSON.parse(line));
      if(rows.some(row=>row.event==="pagehide")&&rows.filter(row=>row.type==="sample").length>=8)break;
    }
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  assert.ok(file,"this page wrote a new JSONL session");
  const samples=rows.filter(row=>row.type==="sample");
  assert.ok(samples.length>=8,`expected at least 8 samples, received ${samples.length}`);
  assert.ok(rows.some(row=>row.event==="pagehide"),"pagehide flush reached disk");
  assert.ok(rows.some(row=>row.event==="checkpoint-load"));
  assert.ok(rows.some(row=>row.event==="loading-wait-begin"));
  assert.ok(rows.some(row=>row.event==="loading-wait-end"&&row.durationMs>=0));
  for(const entry of rows.filter(r=>r.type==="sample"||r.event==="slow-frame")){
    assert.ok(entry.mode&&Number.isFinite(entry.speedKmh)&&entry.visibility);
    if(entry.event==="slow-frame")assert.ok(entry.unaccountedMs>=0&&entry.unaccountedMs<=entry.ms);
  }
  for(const sample of samples){
    assert.equal(sample.start,"link:gang:gate");
    assert.equal(sample.step,"gang:23");
    assert.equal(sample.preset,"low");
    assert.match(sample.renderer,/^WebGL 2$|^WebGPU$/);
    assert.ok(sample.scene&&sample.mission&&Number.isFinite(Date.parse(sample.timestamp)));
    assert.ok(sample.fps>0&&sample.fps<=1000&&sample.seconds>0);
    assert.ok(sample.p50>0&&sample.p50<=sample.p95&&sample.p95<=sample.p99&&sample.p99<=sample.max);
    assert.equal(sample.frameTimesMs.length,sample.frames);
    assert.equal(sample.longestFrame,sample.max);
    assert.ok(sample.longFrames>=0&&sample.longFrames<=sample.frames);
    assert.ok(sample.drawCalls>0&&sample.triangles>0&&sample.actors>=sample.shooters&&sample.shooters>=0);
    assert.ok(sample.heapBytes===null||sample.heapBytes>0);
    assert.ok(Object.values(sample.position).every(Number.isFinite));
  }
  assert.deepEqual(errors,[]);
  console.log(`Performance overlay and ${samples.length} samples verified in ${file}`);
}finally{
  await browser?.close();
  await server?.close();
}
