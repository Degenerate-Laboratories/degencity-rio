// Run against a local Vite server or preview. Optional second argument saves phone screenshots.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4199/",out]=process.argv.slice(2);
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[];
  page.on("pageerror",error=>{errors.push(error.message);console.error(error.message);});
  page.setDefaultTimeout(30000);
  await page.addInitScript(()=>{
    if(localStorage.getItem("rio-save"))return;
    localStorage.setItem("rio-quality","low");
    localStorage.setItem("rio-save",JSON.stringify({cash:15040,campaign:{
      opening:"routes",track:"money",minutes:120,clues:["C2"],flags:{nandoRang:true,"raceWon:lapa":true},
      lastPlace:{x:513,z:5511,yaw:0,name:"Farol do Lido"},
    }}));
  });
  const phone=page.locator("#phone.up"),pin=page.locator(".phone-waypoint"),map=page.locator("#map[open]");
  const button=name=>phone.getByRole("button",{name,exact:true});
  const capture=async(name)=>{
    if(!out)return;
    await page.mouse.move(5,5);
    await page.waitForTimeout(350);
    await phone.screenshot({path:out+"/"+name+".png"});
  };
  const play=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor({timeout:90000});
    await page.locator("#play").click();
    await page.waitForFunction(()=>window.__campaign?.ctx.state.opening==="routes");
  };
  await page.goto(new URL("?campaign&renderer=webgl2",base).href);
  await play();
  await page.keyboard.press("p");
  await capture("messages");
  const headingFits=()=>phone.locator("h2").evaluate(el=>el.scrollWidth<=el.clientWidth);
  assert.ok(await headingFits());
  await button("Home").click();
  await capture("home");
  await button("Races").click();
  await capture("races");
  assert.equal(await phone.locator("[data-race]").count(),5);
  const races={atlantica:"R$ 20.000",tuneis:"R$ 25.000",reboucas:"R$ 35.000",aterro:"R$ 30.000",lapa:"Prize already paid"};
  for(const [id,prize] of Object.entries(races)){
    const card=phone.locator('[data-race="'+id+'"]');
    assert.equal(await card.locator("b").innerText(),prize);
    const name=await card.locator("strong").textContent();
    await card.click();
    await map.waitFor();
    assert.equal(await page.evaluate(()=>__campaign.ctx.state.phone.waypoint.name),name);
    assert.equal(await map.locator('[data-id="race-'+id+'"]').getAttribute("aria-pressed"),"true");
    await page.keyboard.press("Escape");
    await map.waitFor({state:"detached"});
    await pin.waitFor();
    assert.ok((await pin.innerText()).startsWith(name+" · "));
    await page.keyboard.press("p");
    await button("Races").click();
    assert.equal(await card.getAttribute("aria-pressed"),"true");
  }
  await page.evaluate(()=>localStorage.setItem("rio-locale","pt-BR"));
  await page.reload();
  await play();
  await page.keyboard.press("p");
  await capture("messages-pt");
  assert.ok(await headingFits());
  await button("Rota").click();
  await button("Corridas").click();
  await capture("races-pt");
  const selected=phone.locator('[data-race="lapa"][aria-pressed="true"]');
  assert.match(await selected.innerText(),/Prêmio já pago/);
  await selected.click();
  await pin.waitFor({state:"hidden"});
  assert.deepEqual(await page.evaluate(()=>[__campaign.ctx.state.phone.waypoint??null,__campaign.ctx.cash(),__campaign.ctx.state.track]),[null,15040,"money"]);
  assert.deepEqual(errors,[]);
  console.log("Passed all five race routes, prizes and paid state, map selection, radar label, reload, cancellation and Brazilian Portuguese.");
}finally{await browser.close();}
