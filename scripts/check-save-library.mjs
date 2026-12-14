// New campaign, a legacy Continue save with zero manual slots, then a real
// route choice. Exercise title Load and M → Saves in a fresh browser context.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";
const url=process.argv[2]??"http://127.0.0.1:4199/";
const gl=process.argv.includes("--gl"),out=process.env.RIO_CAPTURES;
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--enable-gpu","--use-angle=metal","--mute-audio"]});
const context=await browser.newContext({viewport:{width:1280,height:720},locale:"en-US"});
const page=await context.newPage(),errors=[];
await page.routeWebSocket("**/*",()=>{});
page.on("pageerror",e=>{console.error(e.stack);errors.push(e.message);});
page.setDefaultTimeout(15000);
const shot=async name=>{if(out)await page.screenshot({path:out+"/"+name+".jpg",quality:90});};
async function ready(){
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
  const renderer=await page.locator("#view").getAttribute("data-renderer");
  console.log(renderer);assert.equal(renderer,gl?"WebGL 2":"WebGPU");
}
const load=page.locator(".save-library");
const badge=page.locator("#save-receipt");
const choose=page.getByRole("dialog",{name:"Choose a lead"});
const menu=async()=>{
  await page.locator("#arrival-loading").waitFor({state:"hidden"});
  await page.locator("#shot-loading").waitFor({state:"hidden"});
  await page.locator("#map-button").click();
  await page.locator("#saves-tab").click();
};
const current=()=>page.evaluate(()=>({cash:__campaign.ctx.cash(),route:__campaign.ctx.state.track}));
const row=kind=>load.locator('[data-kind="'+kind+'"] .save-load');
try{
  if(gl)await page.addInitScript(()=>localStorage.setItem("rio-quality","low"));
  const base=new URL(url);
  if(gl){base.searchParams.set("renderer","webgl2");base.searchParams.set("campaign","1");}
  await page.goto(base.href,{waitUntil:"domcontentloaded"});await ready();
  await page.locator("#play").click();await page.waitForTimeout(1000);await shot("first-play");
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("rio-checkpoints")??"[]")[0]?.data?.prologue?.scene==="0.01");
  await page.evaluate(()=>{
    const campaign={opening:"routes",track:"money",flags:{nandoRang:true},steps:{},minutes:280,clues:["C2"],
      lastPlace:{x:640.5,z:5411.5,name:"Leme",yaw:-1.33}};
    sessionStorage.setItem("legacy",JSON.stringify({cash:950,campaign}));
  });
  await page.addInitScript(()=>{
    const legacy=sessionStorage.getItem("legacy");
    if(legacy){
      sessionStorage.removeItem("legacy");localStorage.setItem("rio-save",legacy);
      localStorage.removeItem("rio-checkpoints");
      localStorage.setItem("rio-saves",JSON.stringify([{id:"bad",when:1,data:null},{id:"bad2",name:"Bad",data:{},when:-1}]));
    }
  });
  await page.reload({waitUntil:"domcontentloaded"});await ready();
  assert.equal(await page.locator("#play").innerText().then(t=>t.toLowerCase()),"continue");
  await page.locator("#startup-saves").click();await row("autosave").waitFor();await shot("legacy");
  assert.equal(await load.locator(".save-slot").count(),1);
  assert.match(await row("autosave").innerText(),/950/);
  const canvas=await page.locator("#view").elementHandle();
  await row("autosave").click();await page.waitForFunction(()=>window.__campaign?.ctx.state.track==="money");
  assert.deepEqual(await current(),{cash:950,route:"money"});
  await badge.waitFor();await page.waitForTimeout(650);await shot("checkpoint");
  assert.match(await badge.innerText(),/checkpoint saved/i);
  await page.waitForTimeout(5100);
  assert.equal(await badge.isVisible(),false,"ordinary five-second sync must stay quiet");
  await menu();await page.locator("#save-game").click();await page.waitForTimeout(450);await shot("manual");
  assert.match(await page.locator("#slot-status").innerText(),/game saved/i);
  await page.locator("#cheats-tab").click();await page.locator('#cheat-groups [data-code="skip3"]').click();
  await choose.waitFor();await badge.waitFor();await page.waitForTimeout(650);await shot("decision");
  assert.equal(await badge.innerText(),"Test checkpoint saved");
  await choose.getByRole("button",{name:/other gang/i}).click();
  await page.waitForFunction(()=>__campaign.ctx.state.track==="rival");
  await menu();await page.locator("#load-game").click();await row("checkpoint").first().waitFor();await shot("test-list");
  await row("checkpoint").filter({hasText:/Choose a lead at Farol/i}).click();
  await choose.waitFor();await choose.getByRole("button",{name:/earn your own/i}).click();
  await page.waitForFunction(()=>__campaign.ctx.state.track==="money");
  await menu();await page.locator("#load-game").click();await load.locator('[data-test=false]').click();
  assert.equal(await row("manual").count(),1);await shot("regular-list");
  await row("manual").click();await page.waitForFunction(()=>__campaign.ctx.cash()===950);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("rio-qa-on")),null);
  assert(await canvas.evaluate(v=>v===document.querySelector("#view")));
  await page.reload({waitUntil:"domcontentloaded"});await ready();
  await page.locator("#play").click();await page.waitForFunction(()=>!!window.__campaign);
  assert.deepEqual(await current(),{cash:950,route:"money"});
  // Use a real storage event without loading another copy of the 3D world.
  const other=await context.newPage();
  await other.route("**/save-check",route=>route.fulfill({contentType:"text/html",body:"<title>Storage test</title>"}));
  await other.goto(new URL("/save-check",url).href);
  await other.evaluate(()=>{
    const next=JSON.parse(localStorage.getItem("rio-save"));next.cash=781;next.campaign.lastPlace.x+=1;
    localStorage.setItem("rio-save",JSON.stringify(next));
  });
  await other.close();await page.bringToFront();
  await page.waitForFunction(()=>!document.querySelector("#save-status").hidden);
  if(!await page.locator("#map[open]").count())await page.keyboard.press("m");
  await page.locator("#saves-tab").click();
  await page.locator("#save-game").click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-save")).cash),781);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-saves"))[0].data.cash),950);
  await page.locator("#load-game").click();await row("autosave").click();
  await page.waitForFunction(()=>__campaign.ctx.cash()===781&&document.querySelector("#save-status").hidden);
  // A storage quota cannot turn a failed manual save into success.
  await page.evaluate(()=>{
    const put=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,data){
      if(this===localStorage&&["rio-save","rio-saves"].includes(key))throw new DOMException("Test full","QuotaExceededError");
      put.call(this,key,data);
    };
  });
  await menu();await page.locator("#save-game").click();
  assert.match(await page.locator("#slot-status").innerText(),/refused/i);
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem("rio-save")).cash),781);
  assert.match(await page.locator("#save-status").innerText(),/tab/i);
  assert.deepEqual(errors,[]);
  console.log("PASS new game, legacy autosave, checkpoint animation, quiet sync, manual save, skip3 choice, replay, reload, tab conflict and storage fallback");
}catch(e){
  console.error(await page.evaluate(()=>({title:document.querySelector("#play")?.textContent,modal:document.querySelector("dialog[open]")?.innerText.slice(0,500),receipt:document.querySelector("#save-receipt")?.outerHTML.slice(0,160),state:window.__campaign?.ctx.state.track})).catch(()=>null));await shot("failure");throw e;
}finally{await browser.close();}
