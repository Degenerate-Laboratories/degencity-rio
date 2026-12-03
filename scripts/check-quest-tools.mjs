// Use real console, map and gameplay controls against a local static build.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const context=await browser.newContext({viewport:{width:1280,height:720}});
  const catalog=process.argv.find(arg=>arg.startsWith("--catalog="));
  if(catalog){
    const check=await context.newPage();
    await check.route("**/catalog-probe",route=>route.fulfill({contentType:"text/html",body:"<title>Quest catalogue</title>"}));
    await check.goto(new URL("catalog-probe",catalog.slice(10)).href);
    const results=await check.evaluate(async()=>{
      const {qaCheckpoint,qaScenes}=await import("/src/campaign/qa-checkpoints.ts");
      const {questGroups,questStage}=await import("/src/campaign/quest-outline.ts");
      const {readCampaign}=await import("/src/campaign/save.ts");
      return questGroups.flatMap(g=>g.rows.map(([id])=>{
        if(qaScenes.includes(id))return [id,questStage(undefined,0,id)];
        const save=qaCheckpoint(id);
        return [id,save?questStage(readCampaign(save.campaign),save.cash):"missing"];
      }));
    });
    for(const [id,actual] of results)assert.equal(actual,id);
    assert.equal(new Set(results.map(([id])=>id)).size,results.length);
    console.log(results.length+" map entries resolved to their own playable starting state.");
    await check.close();
  }
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(90000);
  page.on("pageerror",e=>errors.push(e.message));
  const regular={key:"quest-test",cash:634,campaign:{opening:"routes",track:"money",steps:{},flags:{nandoRang:true},clues:["C2"],minutes:123}};
  await page.addInitScript(seed=>{
    if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify(seed));
  },regular);
  await page.goto(process.argv[2]??"http://127.0.0.1:4396/");
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();await page.waitForFunction(()=>!!window.__campaign);};
  const press=key=>page.keyboard.press(key);
  async function reload(action){await Promise.all([page.waitForEvent("domcontentloaded"),action()]);await play();}
  async function code(value){
    await press("Slash");await press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(value);await reload(()=>field.press("Enter"));
  }
  async function map(){await press("m");await page.getByRole("tab",{name:"Quest progression"}).click();}
  async function replay(title,group){
    const section=page.locator("#quests-panel details").filter({has:page.getByText(group,{exact:false}).and(page.locator("summary"))});
    if(!await section.evaluate(el=>el.open))await section.locator("summary").click();
    await reload(()=>section.getByRole("button",{name:"Replay "+title,exact:true}).click());
  }
  async function interact(label){
    await press("f");
    const choice=page.getByRole("dialog",{name:"Léo’s phone"}).getByRole("button",{name:label,exact:true});
    if(await choice.isVisible())await choice.click();
  }
  await play();await map();
  assert.equal(await page.locator("#quests-panel details").count()>=6,true);
  assert.equal(await page.locator("#quests-panel button").count(),0);
  await press("m");await code("ultra fast travel");
  const position=()=>page.evaluate(()=>{const {x,z}=__campaign.ctx.player;return [x,z];});
  const from=await position();await press("Space");
  await page.waitForFunction(()=>{const {player}=__campaign.ctx;const {at}=__campaign.objective();return Math.hypot(player.x-at.x,player.z-at.z)<4;});
  assert.ok(Math.hypot(...(await position()).map((v,i)=>v-from[i]))>100);
  await interact("Collect Duda’s parcel · R$ 25,000");
  await page.waitForFunction(()=>__campaign.ctx.state.steps.moneyJob===1);
  await press("Space");await interact(await page.evaluate(()=>__campaign.objective().label));
  await page.waitForFunction(()=>__campaign.ctx.state.steps.runsDone===1&&__campaign.ctx.cash()===25634);
  console.log("Space reached pickup and delivery. The job paid exactly once.");
  await code("replaygod");
  await map();await replay("Deliver the parcel","Duda");
  assert.deepEqual(await page.evaluate(()=>[__campaign.ctx.cash(),__campaign.ctx.state.steps.moneyJob,__campaign.ctx.state.steps.runsDone??0]),[634,1,0]);
  await map();await replay("Ferraz’s parcel","Ferraz");
  await interact("Warn Ícaro about the parcel");
  await page.waitForFunction(()=>__campaign.ctx.state.flags.policeWarned);
  await map();
  assert.ok(await page.getByText("Selected · Warned Ícaro").isVisible());
  await replay("Ferraz’s parcel","Ferraz");
  assert.equal(await page.evaluate(()=>!!__campaign.ctx.state.flags.policeWarned),false);
  await interact("Leave Ferraz’s parcel in the support van");
  await page.waitForFunction(()=>__campaign.ctx.state.flags.policeFramed);
  console.log("Replayed the delivery with its entry wallet and changed Ícaro’s outcome.");
  await map();
  assert.ok(await page.getByText("Previously tested · Warned Ícaro").isVisible());
  if(process.env.RIO_QUEST_SCREENSHOT)await page.screenshot({path:process.env.RIO_QUEST_SCREENSHOT});
  if(process.argv.includes("--offline")){
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await context.setOffline(true);
    console.log("Disconnected after installation. Subsequent reloads use the service worker.");
  }
  await replay("Luana steps between you","Aurélio");
  await interact("Decide whether Tomé lives");
  await page.getByRole("button",{name:"Don’t kill Tomé · go home with Farofa"}).click();
  await page.locator('.ending-film[data-ending="rival-spare"] [data-control="leave"]').click();
  await page.getByRole("button",{name:"Quest progression",exact:true}).click();
  await replay("Luana steps between you","Aurélio");
  await interact("Decide whether Tomé lives");await page.getByRole("button",{name:"Shove Luana and fire"}).click();
  await page.locator('.ending-film[data-ending="rival-kill"] [data-control="leave"]').click();
  console.log("Both rival endings played from the same decision.");
  await page.getByRole("button",{name:"Quest progression",exact:true}).click();
  await replay("Return the radio on wheels","Aurélio");
  await press("Space");
  await page.waitForFunction(()=>__campaign.ctx.player.mode==="drive");
  await interact("Bring the radio back on wheels");
  await page.waitForFunction(()=>__campaign.ctx.state.steps.rival===4);
  console.log("Radio delivery accepted the motorcycle arrival.");
  await map();
  const prologue=page.locator("#quests-panel details").filter({has:page.locator("summary",{hasText:"Santa Marta"})});
  await prologue.locator("summary").click();
  await Promise.all([page.waitForEvent("domcontentloaded"),prologue.getByRole("button",{name:"Replay The bag",exact:true}).click()]);
  await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
  await page.waitForFunction(()=>window.__story?.scene==="0.03");
  await map();assert.equal(await page.locator("#quests-panel [aria-current=step] button").innerText(),"The bag");
  await press("m");
  console.log("Apartment scene replay opened the selected scene and its map.");
  await code("back0");
  assert.equal(await page.evaluate(()=>__campaign.ctx.cash()),634);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("rio-qa-on")),null);
  assert.deepEqual(errors,[]);
  console.log("Regular campaign restored. No page errors.");
}finally{await browser.close();}
