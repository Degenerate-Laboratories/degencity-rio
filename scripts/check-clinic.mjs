// Local Vite only. Exercise the ordinary street knockdown and a reload during the receipt.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const url=new URL(process.argv[2]??"http://127.0.0.1:4199/");
assert(["localhost","127.0.0.1"].includes(url.hostname));
url.searchParams.set("campaign","1");
if(process.argv.includes("--gl"))url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--enable-gpu","--use-angle=metal","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"});
const errors=[];
page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
await page.routeWebSocket("**/*",()=>{});
await page.addInitScript(low=>{
  localStorage.setItem("rio-quality",low?"low":"high");
  if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify({
    cash:1500,campaign:{opening:"routes",track:"money",flags:{nandoRang:true},steps:{},minutes:280,clues:["C2"],
      lastPlace:{x:640,z:1934.49,name:"Flamengo",yaw:1.57}}
  }));
},process.argv.includes("--gl"));
const still=async name=>{if(process.env.AIR_CAPTURES)await page.screenshot({path:process.env.AIR_CAPTURES+"/"+name+".jpg",quality:90});};
async function play(){
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
  const renderer=await page.locator("#view").getAttribute("data-renderer");
  console.log(renderer);
  if(process.argv.includes("--webgpu"))assert.equal(renderer,"WebGPU");
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__heat);
}
async function down(){
  const receipt=await page.evaluate(()=>{
    const minutes=__campaign.ctx.state.minutes;
    __heat.add(40);__heat.hurt(200);
    const {campaign,stars,cash}=JSON.parse(localStorage.getItem("rio-save"));
    return {elapsed:campaign.minutes-minutes,place:campaign.lastPlace,stars,cash};
  });
  console.log("Knockdown",receipt);
  assert.equal(receipt.elapsed,25);
  assert.equal(receipt.stars??0,0);
  assert.equal(receipt.place.x,640.5);assert.equal(receipt.place.z,5411.5);
  await page.locator("#down").waitFor();
  return receipt.cash;
}
async function outside(cash){
  await page.waitForFunction(()=>__heat.health===100&&__heat.stars===0&&!document.querySelector("#hud").hidden);
  const p=await page.evaluate(()=>{
    const c=__campaign.ctx,{x,z,mode}=c.player;
    return {x,z,mode,cash:c.cash(),track:c.state.track,bike:c.state.bikePlace};
  });
  console.log("Discharged",p);
  assert.equal(p.mode,"foot");assert.equal(p.cash,cash);assert.equal(p.track,"money");
  assert(Math.hypot(p.x-640.5,p.z-5411.5)<1);
  assert(Math.hypot(p.x-p.bike.x,p.z-p.bike.z)<15);
}
try{
  await page.goto(url.href,{waitUntil:"domcontentloaded"});await play();
  assert.equal(await down(),1350);
  await page.locator("#clinic-note").waitFor();
  await page.waitForTimeout(2000);await still("street-clinic");
  await page.keyboard.press("f");await page.locator("#clinic-note").waitFor({state:"detached"});
  await page.waitForTimeout(800);await outside(1350);await still("discharged");
  await page.keyboard.down("s");
  try{await page.waitForFunction(()=>Math.hypot(__campaign.ctx.player.x-640.5,__campaign.ctx.player.z-5411.5)>1.5,null,{timeout:5000});}
  finally{await page.keyboard.up("s");}
  assert.equal(await down(),1215);
  await page.reload({waitUntil:"domcontentloaded"});await play();await outside(1215);
  assert.deepEqual(errors,[]);console.log("PASS ordinary knockdown, treatment, discharge, movement and reload during the receipt");
}catch(e){await still("clinic-failure");throw e;}finally{await browser.close();}
