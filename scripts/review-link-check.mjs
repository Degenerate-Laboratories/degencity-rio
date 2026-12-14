// node scripts/review-link-check.mjs <base url>: each ?review= link must land on its mission in a playtest session.
import {chromium} from "@playwright/test";
const base=process.argv[2]??"http://127.0.0.1:4410/";
// The independent earning route has no guided objective.
const cases={"police:deal":/bars/,"police:convoy":/helicopter|muster|column/i,"rival":/Aurélio/,"money:last-run":null};
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
let failed=0;
try{
  for(const [id,want] of Object.entries(cases)){
    const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.setDefaultTimeout(120000);
    let loads=0;
    page.on("request",request=>{if(request.isNavigationRequest()&&request.frame()===page.mainFrame())loads++;});
    await page.goto(base+"?review="+encodeURIComponent(id));
    await page.waitForURL(u=>!u.search.includes("review="));
    await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
    await page.waitForFunction(guided=>window.__campaign&&(!guided||__campaign.objective()),!!want);
    const {label,track,cash,playtest}=await page.evaluate(()=>({
      label:__campaign.objective()?.label,track:__campaign.ctx.state.track,cash:__campaign.ctx.cash(),
      playtest:JSON.parse(sessionStorage.getItem("rio-qa-tools"))?.playtest
    }));
    const ok=loads===1&&playtest&&(want?want.test(label):track==="money"&&cash===75040&&!label);
    failed+=!ok;console.log(ok?"ok  ":"FAIL",id,"·",label??[track,cash],loads,"load(s)");
    await page.context().close();
  }
}finally{await browser.close();}
process.exit(failed?1:0);
