// Fresh Play to the balcony, then jump over the later apartment scenes to the live ride.
import {chromium} from "@playwright/test";
import assert from "node:assert/strict";

const base=process.argv[2]??"http://127.0.0.1:5173/",dir=process.env.RIO_CAPTURES;
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[],voices=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  page.on("response",r=>{if(r.status()>=400)console.error(r.status(),r.url());});
  page.on("request",r=>{if(r.url().includes("/sound/campaign/"))voices.push(new URL(r.url()).pathname.split("/").pop());});
  page.setDefaultTimeout(120000);
  await page.routeWebSocket(/^ws:\/\/(?:localhost|127\.0\.0\.1):/,()=>{});
  const gl=process.argv.includes("--gl");
  await page.addInitScript(gl=>{
    localStorage.setItem("rio-quality",gl?"low":"high");
    document.addEventListener("playing",e=>{
      if(e.target.matches?.(".story-film video"))window.flyStart??=e.target.currentTime;
    },true);
  },gl);
  await page.goto(new URL(gl?"?campaign&renderer=webgl2":"?campaign",base).href);
  const play=async()=>{
    await page.locator("#view[data-ready=true]").waitFor({timeout:120000,state:"attached"});
    const renderer=await page.locator("#view").getAttribute("data-renderer");
    console.log("Renderer",renderer);
    if(process.argv.includes("--webgpu"))assert.equal(renderer,"WebGPU");
    await page.locator("#play").click();
  };
  const capture=async name=>{if(dir)await page.screenshot({path:dir+"/"+name+".jpg",quality:88});};
  await play();
  console.log("Entry",await page.evaluate(()=>({scene:document.body.dataset.storyScene,video:document.querySelector("video")?.className,hint:document.querySelector(".story-hint")?.innerText})));
  await page.waitForFunction(()=>window.flyStart!=null||document.querySelector(".story-hint")?.innerText.includes("Incoming call"));
  const start=await page.evaluate(()=>window.flyStart);
  assert.ok(start>=5,"Fly-in should begin on the approach to Santa Marta");
  const fly=Date.now();
  await page.locator(".story-hint").filter({hasText:"Incoming call"}).waitFor();
  console.log("First playable video frame at",start,"s. Balcony after",(Date.now()-fly)/1000,"s.");
  // No F to answer, no walking, no Tab wheel, no phone app.
  await page.locator(".story-caption").filter({hasText:"Twenty minutes"}).first().waitFor();
  await page.locator(".story-hint").filter({hasText:"F · Wait for Luana"}).waitFor();
  assert.match(await page.locator(".story-objective").innerText(),/0 of 6 picked up/);
  await capture("balcony");
  await page.keyboard.press("f");
  for(let i=2;i<=8;i++){
    await page.waitForFunction(id=>document.body.dataset.storyScene===id&&Number(document.body.dataset.storyRow)>=0,"0.0"+i);
    await page.keyboard.press("n");
  }
  const subtitle=page.locator("#subtitles"),leads=page.locator(".campaign-phone[open]");
  await subtitle.filter({hasText:"J.A. on the visor."}).waitFor();
  // A line can finish during a screenshot or a slow automation round-trip.
  // Record changes in-page, including those that advanced without Space.
  await subtitle.evaluate(el=>{
    const lines=window.rideCaptions=[];
    const record=()=>{
      const line=el.innerText.trim();
      if(line&&line!==lines.at(-1))lines.push(line);
    };
    record();
    new MutationObserver(record).observe(el,{subtree:true,childList:true,characterData:true});
  });
  await page.locator("#hint").filter({hasText:"Space · Next line"}).waitFor();
  await capture("visor");
  for(let i=0;i<30&&!await leads.isVisible();i++){
    await page.waitForFunction(()=>document.querySelector(".campaign-phone[open]")||document.querySelector("#shot-loading").hidden&&document.querySelector("#subtitles").innerText);
    if(await leads.isVisible())break;
    const line=await subtitle.innerText();
    await page.keyboard.press("Space");
    await page.waitForFunction(before=>document.querySelector("#subtitles").innerText!==before||document.querySelector(".campaign-phone[open]"),line);
  }
  await leads.waitFor();
  const lines=await page.evaluate(()=>window.rideCaptions);
  console.log("Ride and breakfast",lines.length,"lines,",voices.length,"audio requests");
  assert.equal(lines.length,19,lines.join("\n"));
  const story=lines.join("\n");
  for(const sentence of ["One hundred thousand reais","Farofa","Tomé, give him some water","Alto da Coruja","Leave Neblina alone","Seu Aurélio", "Tap a lead"])assert.ok(story.includes(sentence),sentence);
  assert.doesNotMatch(story,/Duda|lunch|come downstairs/i);
  // Retired dispatcher pitch in the previous ride and "Duda first" response.
  assert.ok(!voices.some(file=>["87500a764cc448e2.ogg","84eaf6e638cf40dc.ogg"].includes(file)));
  assert.equal(await leads.locator("button[aria-keyshortcuts]").count(),4);
  assert.equal(await page.locator("#phone[data-guide],#phone.up").count(),0);
  assert.match(await leads.innerText(),/Find Neblina/i);
  await capture("breakfast");
  const pending=await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-save")).campaign);
  assert.ok(pending.flags.copaLeadChoice&&!pending.track&&!pending.flags.copaBreakfast);
  await page.reload({waitUntil:"domcontentloaded"});await play();
  await leads.filter({hasText:"Choose a lead"}).waitFor();
  assert.equal(await leads.locator("button[aria-keyshortcuts]").count(),4);
  await capture("breakfast-resumed");
  await page.keyboard.press("Space");
  assert.match(await leads.locator(":focus").innerText(),/Go to the police/i);
  assert.equal(await page.locator("#phone.up").count(),0);
  await page.keyboard.press("f");
  await page.waitForFunction(()=>__campaign.ctx.state.track==="police");
  assert.match(await page.evaluate(()=>__campaign.objective().label),/Posto 6/);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-save")).campaign);
  assert.ok(!saved.flags.copaLeadChoice&&!saved.flags.copaBreakfast&&saved.clues.includes("C2")&&saved.notes["Alto da Coruja"]&&saved.notes["Tomé · ransom"]);
  await page.reload({waitUntil:"domcontentloaded"});
  await play();
  await page.waitForFunction(()=>globalThis.__campaign?.ctx.state.track==="police");
  assert.equal(await leads.isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log("Luana auto-answered. F from the balcony, Space through the ride, F for police, saved and resumed at Posto 6 objective.");
}finally{await browser.close();}
