// Boot through Play, exercise an old campaign save, then use the public QA console to reach two campaign stages.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4421",out="artifacts/phone"]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  page.setDefaultTimeout(60000);
  page.on("pageerror",e=>{errors.push(e.message);console.error(e);});
  await page.addInitScript(()=>{
    if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify({cash:40,campaign:{
      opening:"routes",flags:{ransomHeard:true,nandoRang:true},steps:{rideBeat:5},
      minutes:10,clues:["C2"],notes:{"Nando · dawn":"Meet me by the motorcycle."},
      lastPlace:{x:520,z:5529,yaw:0,name:"Farol do Lido"},
    }}));
  });
  const play=async()=>{
    await page.locator("#view[data-ready=true]").waitFor();
    await page.locator("#play").click();
    await page.waitForFunction(()=>window.__campaign?.ctx.state);
  };
  async function code(value){
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(value);await field.press("Enter");
  }
  const canvas=page.locator("#view"),phone=page.locator("#phone.up");
  const button=(name)=>phone.getByRole("button",{name,exact:typeof name==="string"});
  const dial=()=>page.keyboard.press("p");
  const nando=()=>phone.locator(".ph-row").filter({has:page.getByText("Nando",{exact:true})});
  const position=()=>canvas.evaluate(view=>[view.dataset.x,view.dataset.z]);
  const still=async(name)=>{
    await page.mouse.move(15,15);
    await page.waitForTimeout(350);
    const bounds=await phone.boundingBox(),viewport=page.viewportSize();
    assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=viewport.width&&bounds.y+bounds.height<=viewport.height,name+" "+JSON.stringify([bounds,viewport]));
    await page.screenshot({path:join(out,name+".png")});
  };

  await page.goto(base);
  assert.equal(await page.evaluate(()=>Object.hasOwn(JSON.parse(localStorage.getItem("rio-save")).campaign,"phone")),false);
  await play();
  assert.equal(await page.evaluate(()=>__campaign.ctx.cash()),40);
  await dial();await phone.getByRole("heading",{name:"Messages",exact:true}).waitFor();
  await page.keyboard.press("Enter"); // Nando is selected on open.
  await phone.getByRole("heading",{name:"Nando",exact:true}).waitFor();
  await phone.getByText("Meet me by the motorcycle.",{exact:true}).waitFor();
  await phone.getByRole("button",{name:"Go to the police",exact:true}).waitFor();
  const field=phone.getByRole("textbox",{name:"Text message"});
  await field.focus();
  const before=await position();
  await page.keyboard.down("w");await page.waitForTimeout(400);await page.keyboard.up("w");
  assert.deepEqual(await position(),before);
  await field.fill("");
  await field.pressSequentially("wasdpmj /x123", {delay:40});
  await field.press("Tab");assert.ok(await button("Send").evaluate(b=>b===document.activeElement));
  assert.equal(await field.inputValue(),"wasdpmj /x123");
  assert.deepEqual(await position(),before);
  assert.equal(await page.locator("dialog[open]").count(),0);
  await field.fill("Where are you?");
  await field.press("Enter");
  await phone.getByText("Where are you?",{exact:true}).waitFor();
  await phone.getByText(/I’m near the bend on Oswaldo Seabra/).waitFor();
  await still("thread-1280");
  await button("Where do I go?").click();
  await phone.getByRole("log").getByText("Where do I go?",{exact:true}).waitFor();
  await button("Contact details").click();await button("Navigate").click();
  const pin=page.locator(".phone-waypoint");
  assert.match(await pin.innerText(),/^Nando · \d+ m$/);
  const waypoint=await page.evaluate(()=>__campaign.ctx.state.phone.waypoint);
  assert.equal(waypoint.name,"Nando");
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.steps.trackedClue),undefined);
  await button("Home").click();await still("home-1280");
  await page.reload();await play();await dial();await nando().click();
  await phone.getByText(/I’m near the bend on Oswaldo Seabra/).waitFor();
  assert.deepEqual(await page.evaluate(()=>__campaign.ctx.state.phone.waypoint),waypoint);
  await button("Home").click();await button("Rota").click();
  await button("Cancel waypoint").click();assert.equal(await pin.isVisible(),false);
  await page.keyboard.press("Escape");

  await Promise.all([page.waitForEvent("domcontentloaded"),code("ride3")]);await play();
  await dial();await button("Contacts").click();
  await nando().waitFor();
  const early=await phone.locator(".ph-row").count();
  await page.keyboard.press("Escape");await code("cop1");
  await page.waitForFunction(()=>__campaign.ctx.state.track==="police");
  await dial();await button("Contacts").click();
  assert.ok(await phone.locator(".ph-row").count()>early);
  await page.setViewportSize({width:1920,height:1080});
  await nando().click();await still("contact-1920");
  await button("Navigate").click();
  await button("Home").click();await button("Rota").click();
  assert.match(await phone.locator('[aria-current="step"]').innerText(),/Bring Ferraz the evidence/);
  assert.match(await phone.locator(".ph-deadline").innerText(),/\d+h \d+m left/);
  await still("rota-1920");
  await button("Open full map").click();await page.locator("#map[open]").waitFor();
  assert.deepEqual(errors,[]);
  console.log("Passed legacy save, Messages and offline reply, input isolation, contact growth, waypoint and save/reload, Rota and pause map.");
}finally{await browser.close();}
