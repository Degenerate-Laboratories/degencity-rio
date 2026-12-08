// Slow and failed texture downloads must not throw. Run against a served build: make check-slow-assets PORT=4173
// BROWSER=firefox runs it in Playwright's Firefox.
import {chromium,firefox} from "@playwright/test";
const url=`http://localhost:${process.env.PORT||4173}/`;
const browser=process.env.BROWSER==="firefox"?await firefox.launch()
  :await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
let failed=false;
try{
  for(const mode of ["slow","broken"]){
    const page=await browser.newPage(),errors=new Map();let hit=0;
    page.on("pageerror",e=>errors.set(e.message,(errors.get(e.message)??0)+1));
    await page.route("**/*",async route=>{
      if(route.request().resourceType()!=="image")return route.continue();
      if(mode==="broken"&&hit++%3===0)return route.abort();
      if(mode==="slow"){hit++;await new Promise(r=>setTimeout(r,25000));}
      return route.continue().catch(()=>{});
    });
    await page.goto(url,{waitUntil:"domcontentloaded"});
    await page.locator("#play:not([disabled])").click({timeout:120000});
    await page.locator("#hud, .story-gallery, dialog").first().waitFor({state:"attached"});
    await page.waitForTimeout(45000);
    const ok=errors.size===0&&hit>0;failed||=!ok;
    console.log(ok?"pass":"FAIL",mode,`${hit} images`,Object.fromEntries(errors));
    await page.close();
  }
}finally{await browser.close();}
process.exit(failed?1:0);
