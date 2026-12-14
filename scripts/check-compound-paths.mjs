// make check-compound-paths PORT=4531 [ARGS=--fallback]
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";
import {bedroomFrame} from "./bedroom-evidence.mjs";

const [base="http://127.0.0.1:4531",out="test-results/bedroom"]=process.argv.slice(2);
const fallback=process.argv.includes("--fallback");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
async function open(id){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.on("pageerror",error=>errors.push(error.message));
  page.setDefaultTimeout(120000);
  await page.routeWebSocket("**/*",()=>{});
  const url=new URL(base);url.searchParams.set("review",id);
  if(fallback)url.searchParams.set("renderer","webgl2");
  await page.goto(url.href);await page.waitForURL(u=>!u.searchParams.has("review"));
  await page.locator("#view[data-ready=true]").waitFor();await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__scene.getObjectByName("Alto da Coruja"));
  assert.equal(await page.locator("#view").getAttribute("data-renderer"),fallback?"WebGL 2":"WebGPU");
  return page;
}
const still=(page,name)=>page.screenshot({path:join(out,name+".jpg"),quality:90});
async function waitWithSpace(page,test){
  const until=Date.now()+120000;
  while(!await page.evaluate(test)){
    assert.ok(Date.now()<until,"The expected raid step did not start");
    if(await page.locator("#shot-loading").isHidden())await page.keyboard.press("Space");
    await page.waitForTimeout(120);
  }
}
async function overhead(page,name,x,z,moving){
  const actors=await page.evaluate(({x,z})=>{
    const c=__campaign.ctx,y=c.ground(x,z);
    c.shot({x:x+5,y:y+31,z:z+13},{x,y:y+1,z},Infinity,undefined,true);
    return [...__castPeople].filter(p=>p.root.visible&&Number.isInteger(p.root.userData.raidOfficer))
      .map(p=>({id:p.root.userData.raidOfficer,pose:p.pose,point:p.root.position.toArray()}));
  },{x,z});
  assert.ok(actors.some(p=>p.pose===moving),JSON.stringify({name,actors}));
  await still(page,name);return actors;
}
try{
  const yard=await open("police:raid");
  await waitWithSpace(yard,()=>window.__raidYardPaths?.length===8);
  await waitWithSpace(yard,()=>__campaign.ctx.state.steps.raidSquadTime>=4.5&&!document.querySelector(".campaign-clip[open]"));
  const yardOfficers=await overhead(yard,"officers-yard",1046,5028,"runGun");
  const yardPaths=await yard.evaluate(()=>window.__raidYardPaths);
  await yard.close();

  const escort=await open("police:yard");
  await waitWithSpace(escort,()=>__campaign.ctx.state.flags.heardOnPad&&!__campaign.ctx.scenePending);
  const report=await escort.evaluate(async yardPaths=>{
    const [{compoundBlocks},{escortPath,raidPathRadius},{bedroomStair,bedroomEntry,bedroomMeet}]=await Promise.all([
      import("/src/campaign/compound.ts"),import("/src/campaign/raid-squad.ts"),import("/src/campaign/raid-checkpoint.ts")
    ]);
    const mark=p=>[p.x,p.z],ground=__campaign.ctx.ground;
    const sample=(name,path)=>{
      let samples=0,worstStep=0;const failures=[];
      for(let i=1;i<path.length;i++){
        const [ax,az]=path[i-1],[bx,bz]=path[i],n=Math.ceil(Math.hypot(bx-ax,bz-az)/.08);
        if(!n)throw Error(name+" has a zero-length leg "+i);
        let previous=ground(ax,az);
        for(let j=0;j<=n;j++){
          const x=ax+(bx-ax)*j/n,z=az+(bz-az)*j/n,y=ground(x,z);
          const blocked=compoundBlocks(x,z,raidPathRadius),step=Math.abs(y-previous);
          worstStep=Math.max(worstStep,step);previous=y;samples++;
          if(blocked||step>.26)failures.push({leg:i,x,y,z,blocked,step});
        }
      }
      return {name,samples,worstStep,failures};
    };
    return {
      yard:yardPaths.map((p,i)=>sample("Officer "+(i+1),p)),
      escort:sample("Four officers in single file",escortPath()),
      entry:sample("Player stair", [bedroomStair,bedroomEntry].map(mark)),
      meeting:sample("Bedroom entry to conversation", [bedroomEntry,bedroomMeet].map(mark)),
      fault:sample("Deliberate pool crossing",[[1058,4986],[1074,4986]]),
    };
  },yardPaths);
  assert.equal(report.yard.length,8);
  assert.ok(report.fault.failures.some(f=>f.blocked),"The sampler must flag a planted pool crossing");
  for(const route of [...report.yard,report.escort,report.entry,report.meeting]){
    assert.ok(route.samples>0,route.name);
    assert.deepEqual(route.failures,[],route.name+" crossed a block or a step over 26 cm");
  }
  await escort.evaluate(()=>__campaign.ctx.travel({x:1098,z:4986.2,name:"Annex lane"},-Math.PI/2));
  await escort.waitForFunction(()=>[...__castPeople].filter(p=>p.root.visible&&p.pose==="walk"&&Number.isInteger(p.root.userData.raidOfficer)).length===4);
  const escortOfficers=await overhead(escort,"officers-escort",1099,4987,"walk");
  await escort.evaluate(async()=>{
    const {bedroomStair}=await import("/src/campaign/raid-checkpoint.ts");
    __campaign.ctx.endShot();__campaign.ctx.travel(bedroomStair,bedroomStair.arrivalHeading);
  });
  await escort.keyboard.press("f");
  await waitWithSpace(escort,()=>__campaign.ctx.state.steps.raidCheckpoint===4&&!__campaign.ctx.scenePending);
  await escort.keyboard.down("w");
  try{
    await escort.waitForFunction(()=>__campaign.ctx.player.z<4981.85,null,{timeout:15000});
  }finally{await escort.keyboard.up("w");}
  await escort.waitForFunction(()=>!document.querySelector("#hud[data-cinematic]"));
  await escort.keyboard.down("ArrowLeft");
  try{
    await escort.waitForFunction(()=>__campaign.ctx.player.heading<-.65);
  }finally{await escort.keyboard.up("ArrowLeft");}
  await still(escort,"bedroom-entry");
  assert.ok(await escort.evaluate(()=>__campaign.ctx.ground(__campaign.ctx.player.x,__campaign.ctx.player.z)-
    __campaign.ctx.ground(1055.25,4992.45)>4),"Normal movement reached the upper floor");
  await escort.close();

  const bedroom=await open("police:boss"),frames=[];
  // The approach starts the first shot on its own. Pressing Space while
  // waiting for the stage to appear can skip the very line being checked.
  for(const [name,seconds] of [["arrival",.3],["tome",.3],["leo",.3],["luana",.3],["release",1.65],["tome",.3],["cuffs",1.65],["custody",.85]]){
    await bedroom.waitForFunction(({name,seconds})=>{
      const shot=__scene.getObjectByName("Bedroom confrontation")?.userData;
      return shot?.shot===name&&shot.elapsed>=seconds&&document.querySelector("#shot-loading").hidden;
    },{name,seconds});
    const frame=await bedroomFrame(bedroom,name);
    frames.push(frame);
    await still(bedroom,"bedroom-"+name+(frames.filter(f=>f.shot===name).length>1?"-reply":""));
    if(seconds===.3)await bedroom.keyboard.press("Space");
  }
  await waitWithSpace(bedroom,()=>__campaign.ctx.state.steps.raidCheckpoint===5);
  assert.deepEqual(errors,[]);
  await writeFile(join(out,"compound-paths.json"),JSON.stringify({renderer:fallback?"WebGL 2":"WebGPU",report,yardOfficers,escortOfficers,frames},null,2)+"\n");
  console.log("PASS", [...report.yard,report.escort,report.entry,report.meeting].reduce((n,p)=>n+p.samples,0),
    "path samples, planted pool crossing, stair entry and",frames.length,"bedroom frames");
}finally{await browser.close();}
