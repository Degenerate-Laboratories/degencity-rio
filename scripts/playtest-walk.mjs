// Plays the game from the balcony to an ending with the playtest code: Space for every step, a still per step.
//   node scripts/playtest-walk.mjs <base url> <police|rival-kill|rival-spare|money|deadline> <out dir> [--watch]
// --watch lets cutscene lines play at their own length; without it Space skips each line after a still.
import {applyInPlace} from "./qa-in-place.mjs";
import {mkdirSync,writeFileSync} from "node:fs";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4410/",route="money",out="/tmp/rio-walk"]=process.argv.slice(2).filter(a=>!a.startsWith("--"));
const watch=process.argv.includes("--watch");
const track=route.startsWith("rival")?"rival":route==="deadline"?"money":route;
const paid=track==="rival"||track==="money";
mkdirSync(out,{recursive:true});
// The first matching button is clicked when a menu opens. Anything else takes the first button.
const picks=[
  /^I’ll drive/,
  route==="rival-spare"?/^Let Tomé live$/:/^Raise the gun$/, /^Shove Luana and fire$/,
];
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const log=[],errors=[];
const say=line=>{log.push(line);console.log(line);};
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();
  page.setDefaultTimeout(120000);
  page.on("pageerror",e=>{errors.push(e.message);say("PAGE ERROR · "+e.message);});
  page.on("console",m=>{if(m.type()==="error")say("console.error · "+m.text().slice(0,300));});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  await page.goto(base);await play();
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await field.fill("playtest");
  await applyInPlace(page,()=>field.press("Enter"));
  if(route==="deadline")say("deadline · the clock is moved once the leads are open");
  const probe=()=>page.evaluate(()=>{
    const c=window.__campaign,s=c?.ctx.state;
    const menu=[...document.querySelectorAll("dialog[open]")].map(d=>({name:d.className||d.getAttribute("aria-label"),title:d.querySelector("h2")?.textContent??"",
      scene:d.dataset.scene,buttons:[...d.querySelectorAll("button")].map(b=>b.firstChild?.textContent??"")}))[0];
    return {scene:document.body.dataset.storyScene,row:document.body.dataset.storyRow,objective:c?.objective()?.label,busy:!!c?.busy,
      maps:!!document.querySelector('#phone.up[data-page="maps"] [data-path]'),
      ending:s?.ending,opening:s?.opening,track:s?.track,minutes:s&&Math.round(s.minutes),cash:document.getElementById("cash")?.textContent,
      menu,line:(document.querySelector(".story-caption")?.textContent||document.getElementById("subtitles")?.textContent||"").trim().slice(0,140),
      hint:document.getElementById("hint")?.textContent,at:c?[Math.round(c.ctx.player.x),Math.round(c.ctx.player.z)]:undefined};
  });
  let shot=0,last="",idle=0,late=false;
  const still=async label=>{
    const name=String(++shot).padStart(3,"0")+"-"+label.replace(/[^a-z0-9]+/gi,"-").slice(0,60)+".jpg";
    await page.screenshot({path:out+"/"+name,type:"jpeg",quality:70});return name;
  };
  const started=Date.now();
  for(;;){
    if(Date.now()-started>40*60e3){say("STOP · forty minutes");break;}
    const p=await probe();
    const film=p.menu?.name==="ending-film";
    const key=p.maps?"maps":film?"film:"+p.menu.scene:p.menu?"menu:"+p.menu.title+":"+p.menu.buttons.join("|"):p.scene?"story:"+p.scene+":"+p.row:"job:"+p.objective+":"+p.ending;
    if(key!==last){
      last=key;idle=0;
      await page.waitForTimeout(film||p.scene?900:350); // let the cut land before the still
      const name=await still(key);
      say(name+" · "+JSON.stringify({...p,menu:p.menu&&{title:p.menu.title,buttons:p.menu.buttons}}));
    }else if(++idle===50){say("STALL · "+await still("stall-"+key)+" · "+JSON.stringify(p));
      if(idle>=50&&!film&&!p.menu){say("STOP · stalled");break;}}
    if(film){ // the ending plays itself; stills as its scenes change, then leave at the results menu
      await page.waitForTimeout(1000);
      if(idle>120){say("STOP · the film did not end");break;}
      continue;
    }
    if(p.maps){
      const maps=page.locator('#phone.up[data-page="maps"]');
      await maps.locator(`[data-path="${paid?"paid":track}"]`).click();
      if(paid)await maps.locator(`[data-job="${track}"]`).click();
      await page.waitForFunction(t=>window.__campaign.ctx.state.track===t,track);
      await page.keyboard.press("Escape");
      await page.locator("#phone.up").waitFor({state:"hidden"});continue;
    }
    if(p.menu){
      if(p.menu.buttons.some(b=>/^Replay ending/.test(b))){say("ENDING · "+p.ending+" · results menu reached");break;}
      const wanted=picks.map(re=>p.menu.buttons.findIndex(b=>re.test(b))).find(i=>i>=0)??0;
      await page.locator("dialog[open] button").nth(wanted).click();
      await page.waitForTimeout(500);continue;
    }
    if(route==="deadline"&&!late&&p.opening==="routes"&&p.track){
      late=true;await page.evaluate(()=>{window.__campaign.ctx.state.minutes=2380;});say("clock moved to eight minutes before 22:00 Day 2");
    }
    if(route==="deadline"&&late){await page.waitForTimeout(1500);continue;}
    if(p.scene&&watch&&p.line){await page.waitForTimeout(700);continue;}
    await page.keyboard.press("Space");
    await page.waitForTimeout(p.scene?450:700);
  }
}finally{
  say(errors.length?errors.length+" page errors":"no page errors");
  writeFileSync(out+"/walk.log",log.join("\n")+"\n");
  await browser.close();
}
