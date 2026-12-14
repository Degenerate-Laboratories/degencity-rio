// Resume a completed slot and verify that its archive stays immutable during continued play.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.argv[2]??"http://127.0.0.1:4631/";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(30000);
  await page.route("**/api/**",r=>r.fulfill({status:204}));
  await page.addInitScript(()=>{
    if(localStorage.getItem("rio-save"))return;
    const id="after-credits";
    const data={cash:510,work:{done:["side-lapa"],discovered:["side-lapa"]},campaign:{
      runId:id,opening:"routes",track:"gang",ending:"rival-kill",
      flags:{nandoRang:true,gangConvoy:true,endingWatched:true},steps:{gang:24,rideBeat:5},minutes:2080,
      clues:["C2"],notes:{"Missed call · Nando · Gus":"Return call · Gus","Tomé · ransom":"A meeting."},
      lastPlace:{x:522,z:5521,yaw:0,name:"Farol do Lido"}
    }};
    localStorage.setItem("rio-quality","low");
    localStorage.setItem("rio-save",JSON.stringify(data));
    localStorage.setItem("rio-saves",JSON.stringify([{id,when:Date.now(),name:"Completed campaign",completed:true,data}]));
  });
  const play=async()=>{
    await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
    await page.locator("#play").click();
    await page.waitForFunction(()=>window.__campaign?.ctx.state.ending);
  };
  const result=page.locator("dialog.campaign-phone[open]"),handset=page.locator("#phone.up");
  const app=label=>handset.getByRole("button",{name:label,exact:true});
  const contact=name=>handset.locator(".ph-row").filter({has:page.getByText(name,{exact:true})});
  const press=key=>page.keyboard.press(key);
  await page.goto(new URL("?campaign=1",base).href,{waitUntil:"domcontentloaded"});await play();
  await result.getByRole("button",{name:"Watch credits",exact:true}).click();
  await page.locator(".ending-credits [data-cue] p:last-child").filter({hasText:"Deixa a janela aberta"}).waitFor({state:"attached"});
  await page.locator("dialog.ending-credits [data-skip]").click();
  await result.getByRole("button",{name:"Back to Rio",exact:true}).click();
  await press("p");await contact("Nando").click();
  assert.equal(await app("Return call").count(),0);
  const field=handset.getByRole("textbox",{name:"Text message"});
  await field.fill("Any work? Money?");await field.press("Enter");
  await handset.getByText(/there’s always work in Copa/).waitFor();
  await app("Call").click();
  await handset.getByText("Connected",{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>__campaign.inCall),false);
  await app("Back").click();await contact("Tomé").click();
  await app("Messages").click();
  await handset.getByText("This number is no longer in service.").waitFor();
  assert.equal(await field.count(),0);
  await app("Home").click();await app("Contacts").click();
  await contact("Dani").click();await app("Navigate").click();
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.phone.waypoint.name),"Dani");
  await app("Home").click();await app("Maps").click();
  assert.equal(await handset.locator("[data-stop]").count(),8);
  assert(await handset.locator('[data-stop="side-lapa"]').isDisabled());
  await app("Open full map").click();await page.locator("#map[open]").waitFor();
  assert.equal(await page.locator("#map-leads [data-path]").count(),0);
  await page.locator("#resume").click();await press("p");await handset.waitFor();
  await press("Escape");await press("m");await page.locator("#map[open]").waitFor();
  await page.locator("#map-to-phone").click();await page.locator("#phone.up[data-page=maps]").waitFor();
  assert.equal(await result.count(),0);
  await press("Escape");
  await page.evaluate(()=>{__campaign.ctx.earn(1400);__campaign.ctx.save();});
  await page.reload({waitUntil:"domcontentloaded"});await play();
  await press("p");await contact("Nando").click();
  await handset.getByText(/there’s always work in Copa/).waitFor();
  const resumed=await page.evaluate(()=>{
    const s=__campaign.ctx.state,archive=JSON.parse(localStorage.getItem("rio-saves")).filter(a=>a.completed);
    return [s.ending,s.flags.returnedToRio,__campaign.ctx.cash(),s.phone.waypoint.name,archive.length,archive[0].data.cash,archive[0].data.campaign.phone];
  });
  assert.deepEqual(resumed,["rival-kill",true,1910,"Dani",1,510,undefined]);
  await app("Home").click();await app("Rota").click();
  await handset.getByText("Completed campaign",{exact:true}).waitFor();
  await app("Cancel waypoint").click();await app("Ending and credits").click();
  await result.getByRole("button",{name:"Replay ending"}).waitFor();
  await press("Escape");await result.waitFor({state:"hidden"});
  await page.locator(".phone-dock").click();await handset.waitFor();
  await app("Home").click();await app("Rota").click();await app("Ending and credits").click();
  await result.getByRole("button",{name:"Start again at dawn"}).click();
  await page.waitForFunction(()=>!__campaign.ctx.state.ending&&!__campaign.ctx.state.flags.returnedToRio);
  assert.equal(await page.evaluate(()=>__campaign.ctx.cash()),40);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-save")).work.done),[]);
  assert.deepEqual(errors,[]);
  console.log("Passed postgame keyboard and dock, calls, messages, navigation, both maps, reload, archive, replay menu and restart.");
}finally{
  await browser.close();
}
