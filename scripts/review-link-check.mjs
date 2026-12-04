// node scripts/review-link-check.mjs <base url>: each ?review= link must land on its mission in a playtest session.
import {chromium} from "@playwright/test";
const base=process.argv[2]??"http://127.0.0.1:4410/";
const cases={"police:deal":/bars/,"police:convoy":/helicopter|muster|column/i,"rival":/Aurélio/,"money:last-run":/./};
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
let failed=0;
try{
  for(const [id,want] of Object.entries(cases)){
    const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.setDefaultTimeout(120000);
    await page.goto(base+"?review="+encodeURIComponent(id));
    await page.waitForURL(u=>!u.search.includes("review="));
    await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
    await page.waitForFunction(()=>window.__campaign?.objective());
    const label=await page.evaluate(()=>window.__campaign.objective().label);
    const ok=want.test(label);failed+=!ok;console.log(ok?"ok  ":"FAIL",id,"·",label);
    await page.context().close();
  }
}finally{await browser.close();}
process.exit(failed?1:0);
