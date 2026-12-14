// Local Vite only. Start beside each boarding ring, then use real controls.
// WebGPU is required by default. Pass --gl for the fallback renderer.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const url=new URL(process.argv.find(a=>a.startsWith("http"))??"http://127.0.0.1:4199/");
assert(["localhost","127.0.0.1"].includes(url.hostname));
const gl=process.argv.includes("--gl"),out=process.env.AIR_CAPTURES;
url.searchParams.set("campaign","1");
if(gl)url.searchParams.set("renderer","webgl2");
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[];
await page.routeWebSocket("**/*",()=>{});
page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(45000);
const capture=async name=>{
  if(out)await page.screenshot({path:out+"/"+name+".jpg",quality:92});
};
try{
  await page.addInitScript(gl=>{
    localStorage.setItem("rio-quality",gl?"low":"high");
    localStorage.setItem("rio-save",JSON.stringify({cash:150,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true},steps:{},minutes:334,clues:["C2"],
      lastPlace:{x:640,z:1934.49,name:"Flamengo",yaw:Math.PI/2}
    }}));
  },gl);
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__airfields&&window.__castPeople&&
    !document.querySelector("#entry:not([hidden]),#arrival-loading:not([hidden]),dialog[open]"));
  const renderer=await page.locator("#view").getAttribute("data-renderer");
  console.log("Renderer",renderer);assert.equal(renderer,gl?"WebGL 2":"WebGPU");
  const stops=await page.evaluate(async()=>{
    const {airfieldStops,sites}=await import("/src/world/aircraft-stands.ts");
    return airfieldStops().map((at,i)=>({at,kind:sites[i].kind,patrol:sites[i].name+" · Patrol"}));
  });
  assert.deepEqual(stops.map(s=>s.kind),["brisa","coral","azul"]);
  const hud=page.locator("#aircraft-hud");
  for(const {at,kind,patrol} of stops){
    const liner=kind==="azul";
    await page.evaluate(at=>{__campaign.ctx.clearHeat();__campaign.ctx.travel(at,0);},at);
    await page.waitForFunction(({at,patrol,liner})=>
      Math.hypot(__controller.state.x-at.x,__controller.state.z-at.z)<1&&
      !document.querySelector("#arrival-loading:not([hidden])")&&
      (liner||__scene.getObjectByName(patrol)?.children.filter(o=>o.visible&&o.name.endsWith("viatura")).length===2),
      {at,patrol,liner});
    await page.locator("#hint").filter({hasText:liner?/Steal airliner/:/Steal jet/}).waitFor();
    await page.evaluate(patrol=>{
      const group=__scene.getObjectByName(patrol);
      window.apron=group?[...group.children]:[];
      const stats=window.runwayStats={active:false,officers:0,vehicles:0,firing:false,streak:false,crossing:false,duel:false,hull:null,alt:0};
      // Sample every frame so capturing a screenshot cannot miss a brief crossing.
      function inspect(){
        const hud=document.querySelector("#aircraft-hud");
        if(hud){
          const stage=__scene.getObjectByProperty("name","Runway · Warning streaks")?.parent;
          if(stage){
            stats.active=true;
            const cast=[...__castPeople].filter(a=>apron.includes(a.root)&&a.root.parent===stage&&a.visible);
            stats.officers=Math.max(stats.officers,cast.length);
            stats.firing||=cast.some(a=>a.pose==="fire");
            const units=stage.children.filter(o=>o.visible&&apron.includes(o)&&/tanque|viatura|blindado/.test(o.name));
            stats.vehicles=Math.max(stats.vehicles,units.length);
            stats.crossing||=units.some(o=>o.name.endsWith("viatura")&&Math.abs(o.position.x)<2);
            stats.streak||=stage.children.some(o=>o.isInstancedMesh&&o.visible&&o.count>0);
          }
          stats.duel||=!!document.querySelector("#jet-job");
          stats.alt=parseInt(hud.querySelector("[data-alt]")?.textContent)||0;
          const value=document.querySelector("#jet-job b")?.textContent.match(/(\d+)%/);
          if(value)stats.hull=Number(value[1]);
        }
        if(stats.alt<=18)window.runwayFrame=requestAnimationFrame(inspect);
      }
      inspect();
    },patrol);
    await page.keyboard.press("f");
    await hud.waitFor();
    await page.keyboard.down("w");
    try{
      if(out&&!liner){
        await page.waitForFunction(()=>runwayStats.crossing);
        await capture(kind+"-crossing");
      }
      await page.waitForFunction(()=>runwayStats.alt>18);
    }finally{await page.keyboard.up("w");}
    const stats=await page.evaluate(()=>runwayStats);
    console.log(at.name,stats);
    assert.equal(stats.active,!liner);assert.equal(stats.duel,!liner);
    if(liner)assert.equal(stats.hull,null);
    else{
      assert(stats.officers>=10&&stats.vehicles===5,"the stand's responders moved with the jet");
      assert(stats.firing&&stats.streak&&stats.crossing,"officers, visible pulses and crossing vehicles");
      assert(stats.hull>=65&&stats.hull<100,"a prompt takeoff takes damage and leaves room for the air duel");
    }
    await capture(kind+"-airborne");
    await page.keyboard.press("Escape");
    await hud.waitFor({state:"detached"});
    await page.waitForFunction(patrol=>__controller.state.mode==="foot"&&!document.querySelector("#jet-job")&&
      !__scene.getObjectByName("Runway · Warning streaks")&&apron.every(o=>o.parent?.name===patrol),patrol);
  }
  // Staying parked must be dangerous even with no airborne rival active.
  await page.evaluate(at=>{__campaign.ctx.clearHeat();__campaign.ctx.travel(at,0);},stops[0].at);
  await page.locator("#hint").filter({hasText:/Steal jet/}).waitFor();
  await page.keyboard.press("f");
  await page.locator('#aircraft-hud[data-crashed="true"]').waitFor({timeout:30000});
  await capture("brisa-parked-loss");
  await page.keyboard.press("Escape");
  await page.locator("#clinic-note").waitFor();
  await page.waitForTimeout(1700);await capture("brisa-clinic");
  await page.keyboard.press("f");
  await page.waitForFunction(()=>__controller.state.mode==="foot"&&__heat.health===100&&__heat.stars===0&&
    Math.hypot(__controller.state.x-640.5,__controller.state.z-5411.5)<1&&
    !__scene.getObjectByName("Runway · Warning streaks")&&!document.querySelector("#jet-job,#aircraft-hud,#clinic-note"));
  assert.deepEqual(errors,[]);
  console.log("PASS both jet departures, civilian flight, return cleanup and stationary loss to clinic");
}catch(e){
  console.error(await page.evaluate(()=>({hint:document.querySelector("#hint")?.innerText,hud:document.querySelector("#aircraft-hud")?.innerText,stats:window.runwayStats})).catch(()=>null));
  await capture("runway-failure");throw e;
}finally{await browser.close();}
