// Exercise the public ending links in a local release, without waiting four minutes per roll.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";
import {preview} from "vite";

await mkdir("test-results/credits",{recursive:true});
const dir=process.argv[2]??"dist";
const server=await preview({configFile:false,build:{outDir:dir},preview:{host:"127.0.0.1",port:4291}});
const browser=await chromium.launch({channel:"chrome",args:["--mute-audio","--enable-unsafe-webgpu","--ignore-gpu-blocklist"]});
try{
  const ids=process.argv.slice(3);
  if(!ids.length)ids.push("police","rival-spare","rival-kill","gang-spare","gang-kill","deadline","ransom");
  for(const id of ids){
    const page=await browser.newPage({locale:"en-US",viewport:{width:1100,height:720},serviceWorkers:"block"});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    try{
      const base=new URL(dir==="dist-public"?"play/":"./",server.resolvedUrls.local[0]);
      // Watch the final shot to completion where production supports shot selection.
      const shot={deadline:"deadline-last",ransom:"ransom-home"}[id];
      const url=new URL("?ending="+id,base);
      if(shot)url.searchParams.set("shot",shot);
      await page.goto(url.href);
      await page.locator('#view[data-ready="true"]').waitFor();
      await page.locator("#play").click();
      const film=page.locator('.ending-film[data-state="playing"]');
      if(shot)await film.waitFor();
      else await film.locator('[data-control="leave"]').click();
      const roll=page.locator(".ending-credits");
      await roll.waitFor();
      assert.equal(await roll.locator(".credits-tribute video[loop]").count(),7);
      assert.equal((await roll.locator("[data-cast]").textContent()).includes("Neblina"),id.startsWith("gang-"));
      await roll.locator(".credits-reel").evaluate(async reel=>{
        await document.fonts.ready;
        await reel.querySelector(".credits-logo img").decode();
        const a=reel.getAnimations()[0],end=reel.querySelector(".credits-logo");
        const y=end.getBoundingClientRect().top-reel.getBoundingClientRect().top+(end.offsetHeight-reel.parentElement.clientHeight)/2;
        a.currentTime=a.effect.getTiming().duration*y/reel.offsetHeight;
      });
      await page.waitForFunction(()=>document.querySelector(".credits-logo canvas")?.width>300);
      const logo=roll.locator(".credits-logo");
      await page.screenshot({path:"test-results/credits/ending-"+id+".jpg"});
      const pixels=()=>logo.locator("canvas").evaluate(node=>node.toDataURL());
      const before=await pixels();
      await page.waitForTimeout(200);
      assert(before!==await pixels());
      await roll.locator(".credits-reel").evaluate(node=>node.getAnimations()[0].finish());
      await roll.locator(".story-gallery").waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("button",{name:"Watch credits",exact:true}).click();
      await roll.waitFor();
      await roll.locator("[data-skip]").click();
      await page.getByRole("button",{name:"Replay ending",exact:true}).waitFor();
      assert.deepEqual(errors,[]);
      console.log(dir,id,"film, tribute, animated Fim, gallery, replay and skip passed");
    }catch(error){
      console.error(id,errors,await page.locator("body").innerText().then(s=>s.slice(-400)));
      throw error;
    }finally{await page.close();}
  }
}finally{
  await browser.close();
  await server.close();
}
