// node scripts/skip-check.mjs <dev server url> [still prefix]
// Playtest Space must cut every voice and event short: the opening fly-in and Luana's call (0.01),
// Tomé's warning (a campaign cutscene) and the police ending film.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const [base="http://127.0.0.1:4410/",out="/tmp/rio-skip"]=process.argv.slice(2);
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.setDefaultTimeout(120000);
  page.on("pageerror",e=>{errors.push(e.message);console.log("PAGE ERROR",e.message);});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  const code=async text=>{
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(text);
    // Inside the test session a code applies in place; only entering it (playtest) loads the page again.
    // (from the prologue a campaign code still loads the page).
    const loaded=page.waitForEvent("domcontentloaded",{timeout:4000}).then(()=>true,()=>false);
    await field.press("Enter");if(await loaded)await play();
  };
  const caption=()=>page.evaluate(()=>(document.querySelector(".story-caption")?.textContent||document.getElementById("subtitles")?.textContent||"").trim());
  await page.goto(base);await play();
  await code("playtest"); // starts at dawn: the prologue is accepted
  await code("intro1"); // the balcony, still checked here

  // 1 · The balcony: Space every 0.35 s. No line may stay up longer than 1.6 s, and the scene ends inside 30 s.
  await page.waitForFunction(()=>document.body.dataset.storyScene==="0.01");
  const t0=Date.now();let line="",since=Date.now(),longest=0,lines=0,longestLine="";
  while(await page.evaluate(()=>document.body.dataset.storyScene)==="0.01"){
    assert.ok(Date.now()-t0<30000,"0.01 still running after 30 s of Space");
    const now=await caption();
    if(now!==line){const held=Date.now()-since;if(line&&held>longest){longest=held;longestLine=line;}if(now)lines++;line=now;since=Date.now();}
    await page.keyboard.press("Space");await page.waitForTimeout(350);
  }
  console.log(`0.01 · ${((Date.now()-t0)/1000).toFixed(1)} s · ${lines} lines · longest ${longest} ms (${longestLine.slice(0,50)})`);
  assert.ok(lines>=4,"the call's lines were shown");
  assert.ok(longest<1600,"every line cut short");

  // 2 · Tomé's warning, a campaign cutscene of about 10 s.
  await code("hill1");
  await page.waitForFunction(()=>window.__campaign);
  // A call rings during the scene: Space must not answer it there, or the scene stalls behind the phone.
  await page.evaluate(()=>{const c=window.__campaign.ctx;c.state.flags.ridgeCaptured=true;c.offerCall("skip-check","Nando","Checking in","Léo? Call me back.");});
  await page.waitForFunction(()=>"cinematic" in document.getElementById("hud").dataset);
  const t1=Date.now();
  while(!(await page.evaluate(()=>window.__campaign.ctx.state.flags.ridgeWarned))){
    assert.ok(Date.now()-t1<5000,"the warning still running after 5 s of Space");
    await page.keyboard.press("Space");await page.waitForTimeout(250);
  }
  console.log(`warning · ${((Date.now()-t1)/1000).toFixed(1)} s · phone ${await page.evaluate(()=>window.__campaign.talking?"ringing or talking":"quiet")}`);

  // 3 · The police ending film, 38 s at speed.
  await code("end1");
  const film=page.locator("dialog.ending-film");
  await page.waitForFunction(()=>document.querySelector("dialog.ending-film")?.dataset.state==="playing");
  const t2=Date.now(),scenes=new Set();
  while(await film.count()){
    scenes.add(await film.evaluate(d=>d.dataset.scene).catch(()=>undefined));
    assert.ok(Date.now()-t2<15000,"the ending still running after 15 s of Space");
    await page.keyboard.press("Space");await page.waitForTimeout(500);
  }
  await page.getByRole("button",{name:"Replay ending"}).waitFor();
  console.log(`police ending · ${((Date.now()-t2)/1000).toFixed(1)} s · ${[...scenes].filter(Boolean).join(" ")}`);
  assert.ok(scenes.has("police-cell")&&scenes.has("police-yacht"),"Space steps through the scenes, not out of the film");
  await page.screenshot({path:out+"-end.jpg",type:"jpeg",quality:70});
  assert.equal(errors.length,0);
  console.log("skip check ok");
}finally{await browser.close();}
