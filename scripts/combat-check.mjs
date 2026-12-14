// node scripts/combat-check.mjs <dev server url> <still prefix>
// Starts the police raid at the compound gate and watches the gunmen for 20 s:
// they must change position, duck and run, stay near their posts, and the man on the tower must hold his perch.
// The alarm must bring hunters from outside, and a gunman put down must leave a gun on the ground.
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const [base="http://127.0.0.1:4410/",out="/tmp/rio-combat"]=process.argv.slice(2);
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.setDefaultTimeout(120000);
  page.on("pageerror",e=>{errors.push(e.message);console.log("PAGE ERROR",e.message);});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  await page.goto(base);await play();
  await page.locator("#map-button").click();await page.locator("#saves-tab").click();await page.locator("#load-game").click();
  await page.locator("details.test-starts summary").click();
  await applyInPlace(page,()=>page.getByRole("button",{name:"Rival · the east gate"}).click());
  await page.waitForFunction(()=>window.__campaign&&window.__guards?.size>5);
  await page.evaluate(()=>{
    const c=window.__campaign.ctx,bell=[...window.__guards].find(g=>g.post.key==="ridge-bell").post;
    c.state.track="police";
    Object.assign(c.state.flags,{rivalAssault:false,policeAssault:true,ridgeFront:true,ridgeCommitted:true});
    c.travel({x:bell.x+2,z:bell.z+3.6,name:"inside the gate"},Math.PI); // the fight starts once Léo is inside the walls
  });
  const sample=()=>page.evaluate(()=>[...window.__guards].filter(g=>g.p.health>0).map(g=>({key:g.post.key,roof:!!g.post.height,hunt:!!g.post.hunt,pose:g.p.pose,
    moved:Math.hypot(g.p.root.position.x-g.post.x,g.p.root.position.z-g.post.z)})));
  const most={},poses={},hunters=new Set();
  for(let i=0;i<80;i++){
    for(const g of await sample()){if(g.hunt){hunters.add(g.key);continue;}most[g.key]=Math.max(most[g.key]??0,g.moved);(poses[g.key]??=new Set()).add(g.pose);if(g.roof)assert.ok(g.moved<.1,g.key+" left the roof");}
    if(i===12||i===24||i===40)await page.screenshot({path:out+"-"+i+".jpg",type:"jpeg",quality:72});
    await page.waitForTimeout(250);
  }
  const report=Object.keys(most).map(k=>k.replace("ridge-","")+" "+most[k].toFixed(1)+"m "+[...poses[k]].join("/"));
  console.log(report.join("\n"));
  const movers=Object.values(most).filter(m=>m>1.5).length,all=new Set(Object.values(poses).flatMap(s=>[...s]));
  assert.ok(movers>=3,"at least three gunmen changed position, saw "+movers);
  assert.ok(Math.max(...Object.values(most))<14.6,"nobody strays from his post");
  assert.ok(hunters.size>=4,"the alarm brought hunters, saw "+hunters.size);
  const drops=await page.evaluate(async()=>{
    const g=[...window.__guards].find(g=>g.p.health>0&&!g.post.boss);g.p.health=0;
    await new Promise(r=>setTimeout(r,600));return window.__weaponDrops.count;
  });
  assert.ok(drops>=1,"a downed gunman dropped his gun");
  console.log("hunters "+hunters.size+" · guns on the ground "+drops);
  assert.ok(all.has("duck")&&all.has("runGun"),"they duck and run, saw "+[...all]);
  assert.equal(errors.length,0);
  console.log("combat check ok");
}finally{await browser.close();}
