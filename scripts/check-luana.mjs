import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4519",out="luana-review.local/stills"]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
const page=await browser.newPage({viewport:{width:1280,height:720}});
page.setDefaultTimeout(90000);
page.on("pageerror",e=>errors.push(e.message));
await page.routeWebSocket(/ws:.*[?]token=/,()=>{});
const still=async(name)=>{
  await page.screenshot({path:join(out,name+".jpg"),quality:90});
  console.log(name);
};
const play=async()=>{
  await page.locator("#view[data-ready=true]").waitFor();
  await page.locator("#play").click();
};
const phone=page.locator(".campaign-phone[open]");
const handset=page.locator("#phone.up");
const maps=page.locator('#phone.up[data-page="maps"]');
const pick=label=>phone.getByRole("button",{name:label,exact:typeof label==="string"}).click();
const pickLead=async route=>{
  if(!await maps.isVisible()){
    await page.keyboard.press("p");
    await handset.getByRole("button",{name:/^Nando/}).click();
    await handset.getByRole("button",{name:"Open Maps",exact:true}).click();
  }
  const paid=route==="rival"||route==="money";
  await maps.locator(`[data-path="${paid?"paid":route}"]`).click();
  if(paid)await maps.locator(`[data-job="${route}"]`).click();
  await page.waitForFunction(t=>__campaign.ctx.state.track===t,route);
  await page.keyboard.press("Escape");
  await handset.waitFor({state:"hidden"});
};
const atObjective=()=>page.evaluate(()=>{const c=__campaign;c.ctx.travel(c.objective().at,0);});
async function use(){
  const label=await page.evaluate(()=>__campaign.objective().label);
  await page.keyboard.press("f");
  if(await phone.isVisible())await pick(label);
}
// Advance only already-playing lines. Leave the line under inspection on screen.
async function subtitle(line){
  await page.waitForFunction(text=>{
    if(document.querySelector("#subtitles")?.textContent.includes(text))return true;
    __campaign.skipLine(false);
    return false;
  },line,{polling:100,timeout:16000});
}
let testing=false;
async function checkpoint(id){
  if(testing){
    await page.evaluate(async id=>{
      const loaded=performance.getEntriesByType("resource").find(e=>new URL(e.name).pathname==="/src/client/qa-console.ts");
      (await import(loaded.name)).startAt(id);
    },id);
    return;
  }
  await page.goto(base+"/?review="+id);
  await page.waitForURL(url=>!url.searchParams.has("review"));await play();
  await page.waitForFunction(()=>globalThis.__campaign?.objective());testing=true;
}
const photoPrompt="Inspect the framed photo on the wall";
const baile="People on the morro say Luana was at Tomé's baile in August. I'm sorry, irmão.";
// Walk from the bell through the open gate and up the west stair with normal movement.
async function walk(key,axis,target,sign){
  await page.keyboard.down(key);
  try{
    await page.waitForFunction(([axis,target,sign])=>sign*(__campaign.ctx.player[axis]-target)>=0,
      [axis,target,sign],{polling:"raf",timeout:35000});
  }finally{await page.keyboard.up(key);}
}
async function offlineVisit(){
  await page.addInitScript(()=>{
    if(localStorage.getItem("rio-save"))return;
    localStorage.setItem("rio-save",JSON.stringify({cash:100040,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true,paymentMeeting:true},steps:{rideBeat:4},minutes:12,clues:["C2"],
      lastPlace:{x:1048,z:5026.2,yaw:0,name:"Alto da Coruja gate"}
    }}));
  });
  await page.goto(base+"/?renderer=webgl2");await play();
  assert.equal(await page.locator("#view").getAttribute("data-renderer"),"WebGL 2");
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:180000});
  await page.context().setOffline(true);await page.reload();await play();
  await page.waitForFunction(()=>globalThis.__campaign?.objective()?.label.includes("Ring the bell"));
  await use();await still("gate-invitation");
  const at=await page.evaluate(()=>__campaign.objective().at);
  await walk("w","z",4992.45,-1);
  await walk("d","x",1055.25,1);
  await walk("w","z",4980,-1);
  if(Math.abs(at.x-1055.25)>.5)await walk(at.x>1055.25?"d":"a","x",at.x,Math.sign(at.x-1055.25));
  if(at.z<4978.9)await walk("w","z",at.z+.55,-1);
  await page.waitForFunction(()=>__campaign.prompt()?.includes("framed photo"));
  await still("offline-approach");await use();await subtitle("LÉO · August.");await page.waitForTimeout(550);await still("offline-photo");
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  await page.reload();await play();
  await page.waitForFunction(()=>globalThis.__campaign?.objective()?.label.includes("Pay Tomé")&&__campaign.ctx.state.notes.C11.includes("August"));
  assert.deepEqual(errors,[]);console.log("Offline release passed gate entry, west stair and bedroom stair on foot, F inspection and saved C11 after reload.");
}
async function checkBeats(){
  await page.goto(base+"/?story=0.02");await play();
  await page.waitForFunction(()=>{
    if(document.querySelector(".story-caption")?.textContent.includes("Don't touch my stuff."))return true;
    if(document.querySelector(".story-caption")?.textContent.trim())
      window.dispatchEvent(new KeyboardEvent("keydown",{code:"Space",key:" ",bubbles:true}));
    return false;
  },null,{polling:250});
  await still("chain-in-bag");
  await page.goto(base+"/?story=0.04");await play();
  for(const [text,file] of [["Where's this from?","chain-leo"],["A gift. Don't start.","chain-luana"]]){
    await page.locator(".story-caption").filter({hasText:text}).waitFor();await still(file);
  }

  await checkpoint("crash");
  await page.waitForFunction(()=>globalThis.__campaign?.ctx.state.opening==="crash");
  // Arrive before the first nine seconds of the ride. F still delivers the full ransom beat.
  await atObjective();await use();
  for(const [text,file] of [["Tomé, give him some water.","luana-names-tome"],["Tell him, Lu.","call-tome"],["Just do what he says, Léo.","call-luana"],["She called him by his name.","after-call"]]){
    await subtitle(text);
    if(file==="after-call")assert.equal(await page.locator(".campaign-call").isVisible(),false);
    await still(file);
  }
  await page.waitForFunction(()=>{__campaign.skipLine(false);return !!document.querySelector('#phone.up[data-page="maps"]');});
  for(const route of ["rival","police","money"]){
    if(route!=="rival")await checkpoint("leads");
    await pickLead(route);
    await subtitle(baile);await still("message-"+route);
    assert.equal(await page.evaluate(()=>__campaign.ctx.state.notes["Nando · Luana in August"]),baile);
  }
  // A second lead choice must leave the already delivered message read.
  await page.waitForFunction(()=>{__campaign.skipLine(false);return !__campaign.ctx.state.messages?.["mission:baile"];});
  await pickLead("police");
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.messages?.["mission:baile"]),undefined);

  for(const [route,id,next] of [["rival","rival:yard","Face Tomé"],["police","police:yard","Face Tomé"],["money","money:meeting","Pay Tomé"]]){
    if(route==="money"){
      await page.keyboard.press("Slash");await page.keyboard.press("x");
      const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
      await field.fill("pay3");await field.press("Enter");
      await page.getByRole("button",{name:"Pay Tomé the R$ 100,000",exact:true}).click();
      await page.waitForFunction(()=>__campaign.objective()?.label.includes("Ring the bell"));
      await atObjective();await use();
    }else if(route==="police"){
      // The helicopter clears this yard before the landing checkpoint.
      await checkpoint(id);
      await subtitle("Boots down");
      await page.waitForFunction(()=>{__campaign.skipLine(false);return !__campaign.ctx.scenePending;});
      await atObjective();await use();
      await page.waitForFunction(()=>{__campaign.skipLine(false);return !__campaign.ctx.scenePending;});
    }else{
      await checkpoint(id);await atObjective();
      await page.waitForFunction(()=>[...globalThis.__guards].some(g=>g.post.key==="ridge-yard"));
      // Win the intervening yard fight using the game's playtest assist.
      await page.waitForFunction(()=>{
        if(!__campaign.objective()?.label.includes("out of the yard"))return true;
        __campaign.assist();return false;
      },null,{polling:250});
    }
    await page.waitForFunction(label=>__campaign.objective()?.label===label,photoPrompt);
    const camera=await page.evaluate(()=>{
      const c=__campaign,o=c.objective(),frame=__scene.getObjectByName("Luana and Tomé · August");
      const target=frame.getWorldPosition(__camera.position.clone());
      c.ctx.travel(o.at,Math.atan2(target.x-o.at.x,o.at.z-target.z));
      return {...o.at,lift:c.ctx.ground(o.at.x,o.at.z)-c.ctx.ground(1055.25,4992.45)};
    });
    assert.ok(camera.lift>4,"C11 approach is on the bedroom floor");
    await page.waitForFunction(()=>__campaign.prompt()?.includes("framed photo"));
    await page.waitForTimeout(550);await still("approach-"+route);
    await use();await page.locator("#subtitles").filter({hasText:"LÉO · August."}).waitFor();
    await page.waitForTimeout(550);await still("photo-"+route);
    assert.ok(await page.evaluate(()=>__campaign.ctx.state.notes.C11.includes("August")));
    assert.ok(await page.evaluate(()=>__campaign.ctx.state.clues.filter(id=>id==="C11").length===1));
    await page.waitForFunction(n=>__campaign.objective()?.label.includes(n),next);
    await page.waitForFunction(()=>!document.querySelector("#hud[data-cinematic]"));
    await page.waitForFunction(()=>__scene.getObjectByName("Luana and Tomé · August").visible,null,{timeout:2000});
    if(route==="money"){
      await page.keyboard.press("p");await handset.getByRole("button",{name:/^Field notes/}).click();
      await handset.getByText("C11",{exact:true}).waitFor();
      await handset.getByText(/On Maré Branca in August/).waitFor();
      await still("photo-notes");await page.keyboard.press("Escape");
      await page.reload();await play();await page.waitForFunction(()=>globalThis.__campaign?.ctx.state.flags.poolPhotoTaken);
      const cash=await page.evaluate(()=>__campaign.ctx.cash());
      await atObjective();await use();await page.waitForFunction(()=>__campaign.ctx.state.ending==="ransom");
      assert.equal(await page.evaluate(()=>__campaign.ctx.cash()),cash-100000);
    }
    console.log(route,"C11 at",camera.x,camera.z,"→",next);
  }
  assert.deepEqual(errors,[]);console.log("Passed four beats, three first leads, three compound routes, Notes, reload and payment.");
}
try{
  if(process.argv.includes("--offline"))await offlineVisit();else await checkBeats();
}catch(e){
  console.error(await page.evaluate(()=>({url:location.href,scene:document.body.dataset.storyScene,row:document.body.dataset.storyRow,
    objective:globalThis.__campaign?.objective()?.label,prompt:globalThis.__campaign?.prompt(),caption:document.querySelector("#subtitles")?.textContent,
    dialog:document.querySelector("dialog[open]")?.textContent})));
  throw e;
}finally{await browser.close();}
