// Use the ordinary console for each playable ending and restore the same regular save.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "@playwright/test";
const codes=Object.fromEntries(readFileSync(".env.rio-cheats","utf8").trim().split("\n").map(line=>line.split("=")));
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage(),errors=[];
  page.setDefaultTimeout(120000);page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify({cash:731,campaign:{opening:"routes",flags:{nandoRang:true}}}));
  });
  // Keep a development rebuild from replacing a level during a long interactive run.
  await page.routeWebSocket(/ws:\/\/127\.0\.0\.1.*[?]token=/,()=>{});
  await page.goto(process.argv[2]??"http://127.0.0.1:4214/");
  const dialog=page.getByRole("dialog",{name:"QA console"});
  async function jump(key){
    await page.locator('[aria-label="QA console"]').waitFor({state:"attached"});
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=dialog.getByLabel("Test code");
    await field.fill(codes["RIO_"+key].toUpperCase().replace(/(\d+)$/," $1"));
    await Promise.all([page.waitForEvent("domcontentloaded"),field.press("Enter")]);
    await page.waitForFunction(()=>document.querySelector("#view")?.dataset.ready==="true");
    await page.locator("#play").click();
  }
  async function interact(expected){
    await page.waitForFunction(text=>!document.querySelector("#hud[data-cinematic]")&&__campaign.objective()?.label===text,expected);
    console.log("Interact · "+expected);
    await page.keyboard.press("f");
    const choice=page.getByRole("dialog",{name:"Léo’s phone"}).getByRole("button",{name:expected,exact:true});
    if(await choice.isVisible())await choice.click();
    await page.waitForFunction(text=>__campaign.objective()?.label!==text,expected);
  }
  async function epilogue(name){
    if(name==="The Chair"){
      for(const label of ["Sit down with Aurélio and Luana","Take the chair at the head of the table","Watch Farofa leave the terrace"])await interact(label);
    }
    if(name==="Fetch")await interact("Go home with Farofa and throw his ball");
    await page.getByRole("heading",{name,exact:true}).waitFor();
  }
  if(process.argv.includes("--gondolas")){
    for(const [branch,name] of [["POLICE","The Yacht"],["RIVAL","The Chair"],["MONEY","Fetch"]]){
      await jump("GONDOLA_"+branch);
      await page.waitForFunction(()=>!!window.__campaign);
      const rival=branch==="RIVAL";
      await interact(rival?"Call out to Tomé":"Speak to Luana");
      const board="Board the gondola to Pão de Açúcar";
      await page.waitForFunction(label=>__campaign.objective()?.label===label,board);
      await page.keyboard.down("KeyW");
      try{
        await page.waitForFunction(()=>{const p=__campaign.ctx.player,a=__campaign.objective();return a&&Math.hypot(p.x-a.at.x,p.z-a.at.z)<3.5;},null,{timeout:30000});
      }finally{await page.keyboard.up("KeyW");}
      await interact(board);
      await interact("Continue to Mirante do Sol");
      await interact(rival?"Confront Tomé":branch==="POLICE"?"Face Ferraz and Luana":"Ask Luana to come home");
      if(rival){await interact("Take Aurélio’s launcher");await interact("Stop the getaway helicopter");}
      await epilogue(name);
      console.log(branch+" gondola pursuit, confrontation and "+name+" completed using movement and interaction keys.");
    }
  }else{
    for(const [key,name] of [["YACHT","The Yacht"],["CHAIR","The Chair"],["FETCH","Fetch"],["COURIER","The Courier"]]){
      await jump("ENDING_"+key);
      await page.waitForFunction(()=>!!window.__campaign);
      await epilogue(name);
      console.log(name+" reached through its ending checkpoint.");
    }
  }
  await jump("EXIT");
  await page.waitForFunction(()=>__money.wallet.cash===731&&!sessionStorage.getItem("rio-qa-save"));
  assert.deepEqual(errors,[]);
  console.log("Regular campaign restored.");
}finally{await browser.close();}
