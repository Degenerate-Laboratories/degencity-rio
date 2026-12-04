// Run against make dev. Captures the live captions, HUD and convoy cameras at 1280 × 720.
// node scripts/geography-check.mjs [url] [still directory]
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {chromium, expect} from "@playwright/test";

const [base="http://127.0.0.1:4503/",out="artifacts/geography-check"]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  const play=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor();
    await page.locator("#play").click();
  };
  const code=async value=>{
    await page.keyboard.press("Slash");
    await page.keyboard.press("x");
    const dialog=page.getByRole("dialog",{name:"QA console"});
    const field=dialog.getByLabel("Test code");
    await field.fill(value);
    await field.press("Enter");
    await dialog.waitFor({state:"hidden"});
  };
  const still=async name=>{
    const path=resolve(out,name+".png");
    await page.screenshot({path});
    console.log(path);
  };
  const spaceUntil=async predicate=>{
    await expect.poll(async()=>{
      if(await page.evaluate(predicate))return true;
      await page.keyboard.press("Space");
      return false;
    },{timeout:180000,intervals:[250]}).toBe(true);
  };

  await page.goto(base);
  await play();
  await Promise.all([page.waitForEvent("domcontentloaded"),code("playtest")]);
  await play();
  await page.waitForFunction(()=>window.__campaign?.ctx.state.opening==="bike");
  await expect(page.locator("#street")).toHaveText("Rua Oswaldo Seabra");
  await still("dawn");

  const roads=await page.evaluate(async()=>{
    const {compoundGate}=await import("/src/campaign/coruja-set.ts");
    const {muster}=await import("/src/campaign/police-places.ts");
    const {vans}=await import("/src/campaign/rival.ts");
    const {dawn}=await import("/src/campaign/save.ts");
    return [compoundGate,muster,dawn,vans].map(({x,z})=>window.__region.roadName(x,z));
  });
  assert.deepEqual(roads,["Rua Mário de Carvalho","Rua Gustavo Sampaio","Rua Oswaldo Seabra","Rua Oswaldo Seabra"]);
  console.log("Road graph · gate, muster, motorcycle, vans:",roads.join(" / "));

  const saved=await page.evaluate(async()=>{
    const {readCampaign}=await import("/src/campaign/save.ts");
    return readCampaign({
      opening:"routes",
      notes:{C1:"The owl banner marks Alto da Coruja on the ridge.","Alto da Coruja":"Tomé's compound above Vila do Mirante.",
        "Missed call · Dani · The ridge":"Return call · The ridge","Missed call · Nando · Paineiras":"Return call · Paineiras",
        "Nando · dawn":"The visor is at the first bend on Oswaldo Seabra."},
      decisions:{"police:report":"Convoy invitation","call · Léo. Listen to the room a second. Hear those dominoes?":"Ask about the ridge"},
      messages:{"mission:convoy-warning":{who:"Nando",subject:"Paineiras",lines:["One hour until Ferraz pulls out. Decide now, Léo."]}},
    });
  });
  assert.match(saved.notes.C1,/Morro da Babilônia in Leme/);
  assert.match(saved.notes["Alto da Coruja"],/Rua Mário de Carvalho/);
  assert.match(saved.notes["Raid muster"],/Rua Gustavo Sampaio/);
  assert.equal(saved.notes["Missed call · Dani · Alto da Coruja"],"Return call · Alto da Coruja");
  assert.equal(saved.notes["Missed call · Nando · Gustavo Sampaio"],"Return call · Gustavo Sampaio");
  assert.equal(saved.messages["mission:convoy-warning"].subject,"Gustavo Sampaio");
  assert.ok(Object.values(saved.decisions).includes("Ask about Alto da Coruja"));
  assert.match(saved.notes["Nando · dawn"],/Oswaldo Seabra/);
  console.log("Saved directions and missed calls updated");

  await code("pay3");
  await page.waitForFunction(()=>window.__campaign?.ctx.state.track==="money");
  // The QA start is at the bell. Step the camera back along the approach for the still.
  await page.evaluate(()=>{
    const {ctx}=window.__campaign;
    const {x,z}=ctx.player;
    const approach=[8,12,6,4].flatMap(dz=>[0,-4,4,-8,8,-12,12].map(dx=>({x:x+dx,z:z+dz})))
      .find(point=>window.__region.roadName(point.x,point.z)==="Rua Mário de Carvalho");
    if(!approach)throw new Error("No named road outside the gate");
    ctx.travel({...approach,name:"Gate approach"},Math.atan2(x-approach.x,approach.z-z));
  });
  await page.keyboard.press("p");
  await page.getByRole("button",{name:"Call Tomé · R$ 100,000 in cash"}).click();
  await expect(page.locator("#subtitles")).toContainText("Rua Mário de Carvalho, in Leme.");
  await expect(page.locator("#street")).toHaveText("Rua Mário de Carvalho");
  await still("payment");
  await spaceUntil(()=>!window.__campaign.talking);
  await page.keyboard.press("p");
  await page.getByRole("button",{name:"Notes and clues"}).click();
  await expect(page.getByRole("button",{name:/Tomé · payment/})).toContainText("Rua Mário de Carvalho");
  await still("payment-notes");
  await page.getByRole("button",{name:"Back to Rio"}).click();

  await code("cop5");
  await page.waitForFunction(()=>window.__campaign?.ctx.state.track==="police");
  await expect(page.locator("#place")).toHaveText("Leme");
  await expect(page.locator("#street")).toHaveText("Rua Gustavo Sampaio");
  await still("muster");
  await spaceUntil(()=>window.__campaign.ctx.state.flags.convoyRiding);
  await page.locator("#hud[data-cinematic]").waitFor({state:"attached"});
  await still("convoy");
  // Wait for the game's fixed yard camera while the convoy plays at normal speed.
  const yardCamera=await page.evaluate(async()=>{
    const {mark}=await import("/src/campaign/coruja-set.ts");
    return mark(-34.5,13,"Yard camera");
  });
  await page.waitForFunction(({x,z})=>{
    const camera=window.__camera.position;
    return Math.hypot(camera.x-x,camera.z-z)<.2;
  },yardCamera,{timeout:180000});
  await still("gate-camera");
  await page.waitForFunction(()=>{
    const flags=window.__campaign.ctx.state.flags;
    return flags.gateCrushed&&flags.policeAssault&&!flags.convoyRiding;
  });
  console.log("Convoy rode to Alto da Coruja and opened the front gate");

  await code("cop6");
  await expect(page.locator("#job")).toContainText("Open the Alto da Coruja gate");
  await page.keyboard.press("m");
  await page.getByRole("tab",{name:"Quest progression"}).click();
  await expect(page.getByRole("button",{name:"Replay Open the Alto da Coruja gate",exact:true})).toBeVisible();
  await still("quest");
  await page.getByRole("button",{name:"Resume",exact:true}).click();

  const reloaded=page.waitForEvent("domcontentloaded",{timeout:5000}).then(()=>true,()=>false);
  await page.evaluate(async()=>{
    const {startAt}=await import("/src/client/qa-console.ts");
    startAt("visit:bondinho");
  });
  if(await reloaded)await play();
  await expect(page.locator("#place")).toHaveText("Morro da Urca");
  await expect(page.locator("#job")).toContainText("Ride to Pão de Açúcar");
  await page.keyboard.press("f");
  await expect(page.locator("#place")).toHaveText("Bondinho · Morro da Urca – Pão de Açúcar",{timeout:15000});
  await still("bondinho");
  await expect(page.locator("#place")).toHaveText("Pão de Açúcar",{timeout:60000});
  console.log("Bondinho HUD · Morro da Urca, upper crossing, Pão de Açúcar");

  assert.deepEqual(errors,[]);
  console.log("geography check ok · no page errors");
}finally{await browser.close();}
