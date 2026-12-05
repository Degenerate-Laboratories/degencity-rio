// A regular game has no skips. The toolazytodrive code skips the trip to the objective and nothing else.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage(),errors=[];
  page.setDefaultTimeout(90000);page.on("pageerror",e=>errors.push(e.message));
  const regular={key:"skip-test",cash:634,campaign:{opening:"routes",track:"money",steps:{},flags:{nandoRang:true},clues:["C2"],minutes:123}};
  await page.addInitScript(seed=>{if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify(seed));},regular);
  await page.goto(process.argv[2]??"http://127.0.0.1:5173/");
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();await page.waitForFunction(()=>!!window.__campaign);};
  const position=()=>page.evaluate(()=>{const {x,z}=__campaign.ctx.player;return [x,z];});
  const away=()=>page.evaluate(()=>{const {player}=__campaign.ctx,{at}=__campaign.objective();return Math.hypot(player.x-at.x,player.z-at.z);});
  const progress=()=>page.evaluate(()=>{const {steps,flags,clues,track,opening}=__campaign.ctx.state;return JSON.stringify({steps,flags,clues,track,opening,cash:__campaign.ctx.cash()});});
  const modes=()=>page.evaluate(async()=>{const q=await import("/src/client/qa-console.ts");return [q.qaActive,q.travelAssist,q.playtest,q.replayEnabled,q.godMode];}).catch(()=>undefined);
  await play();await page.waitForTimeout(1500);
  // Regular game: no test session, no hint, and Space leaves Léo where he stands with the job untouched.
  const dev=await modes();if(dev)assert.deepEqual(dev,[false,false,false,false,false]);
  assert.ok(await away()>100,"The seeded game should start far from the objective.");
  const from=await position(),before=await progress();
  for(let i=0;i<3;i++){await page.keyboard.press("Space");await page.waitForTimeout(400);}
  assert.ok(!(await page.locator("#hint").textContent()).includes("Skip"),"A regular game must not offer a skip.");
  assert.ok(Math.hypot(...(await position()).map((v,i)=>v-from[i]))<15,"Space moved Léo in a regular game.");
  assert.equal(await progress(),before);
  const stops=async()=>{await page.keyboard.press("KeyM");await page.locator("#map[open]").waitFor();const n=await page.locator("#places button",{hasText:"Fast travel"}).count();await page.keyboard.press("Escape");return n;};
  assert.equal(await stops(),0,"A regular campaign map must not offer fast travel.");
  console.log("Regular game: Space skips nothing and the map has no fast travel.");
  // The code: Space makes the trip. A second Space at the objective must not do the job.
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await field.fill("toolazytodrive");await Promise.all([page.waitForEvent("domcontentloaded"),field.press("Enter")]);await play();
  await page.waitForFunction(()=>document.getElementById("hint").textContent.includes("Skip travel"));
  assert.ok(await stops()>0,"The code should bring the map's fast travel stops back.");
  const start=await progress();
  await page.keyboard.press("Space");await page.waitForFunction(()=>{const {player}=__campaign.ctx,{at}=__campaign.objective();return Math.hypot(player.x-at.x,player.z-at.z)<4;});
  for(let i=0;i<3;i++){await page.keyboard.press("Space");await page.waitForTimeout(400);}
  assert.equal(await progress(),start,"toolazytodrive changed more than Léo’s position.");
  assert.deepEqual(errors,[]);
  console.log("toolazytodrive: Space reached the objective and did not do the job.");
}finally{await browser.close();}
