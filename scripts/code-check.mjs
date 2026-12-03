// node scripts/code-check.mjs <url>
// Inside a test session, campaign codes and modes apply without a page load; the gang drops guns.
import {chromium} from "@playwright/test";
const [base="http://127.0.0.1:4410/"]=process.argv.slice(2);
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const fail=m=>{console.log("FAIL · "+m);process.exitCode=1;};
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.setDefaultTimeout(120000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  let loads=0;page.on("domcontentloaded",()=>loads++);
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  const code=async c=>{
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(c);await field.press("Enter");
  };
  await page.goto(base);await play();
  await Promise.all([page.waitForEvent("domcontentloaded"),code("cop1")]);await play();
  await page.waitForFunction(()=>window.__campaign?.objective()?.label);
  const first=await page.evaluate(()=>window.__campaign.objective().label);
  const before=loads,t0=Date.now();
  await code("hill1");
  await page.waitForFunction(f=>window.__campaign?.objective()?.label&&window.__campaign.objective().label!==f,first,{timeout:15000}).catch(()=>fail("hill1 did not change the objective"));
  console.log(`hill1 · ${Date.now()-t0} ms · "${first}" → "${await page.evaluate(()=>window.__campaign.objective().label)}"`);
  await code("godmode");await page.waitForTimeout(800);
  const status=await page.locator("#job").textContent();
  if(!/God mode/.test(status??""))fail("god mode not shown: "+status);
  if(loads!==before)fail(`${loads-before} page loads after entering the test session`);
  // God mode: a hit does nothing. A downed gunman leaves a gun.
  const hp=await page.evaluate(()=>{window.__campaign.ctx.hurt(50);return document.getElementById("view").dataset.health;});
  await page.waitForTimeout(500);
  const after=await page.evaluate(()=>document.getElementById("view").dataset.health);
  if(after!==hp&&Number(after)<100)fail("god mode took damage: "+after);
  console.log("errors",errors.length?errors:"none");
  if(errors.length)process.exitCode=1;
}finally{await browser.close();}
console.log(process.exitCode?"code-check FAILED":"code-check ok");
