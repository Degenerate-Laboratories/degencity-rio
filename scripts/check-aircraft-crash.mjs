// Local Vite only. Use a real boarding, engine and takeoff, then move the
// airborne model to a clear test approach to make the crash reproducible.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const url=new URL(process.argv[2]??"http://127.0.0.1:4199/");
assert(["localhost","127.0.0.1"].includes(url.hostname));
const low=process.argv.includes("--gl");
url.searchParams.set("campaign","1");
if(low)url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[];
page.setDefaultTimeout(45000);
await page.routeWebSocket("**/*",()=>{});
page.on("pageerror",error=>{errors.push(error.message);console.error(error.message);});
const still=async(name)=>{
  if(process.env.AIR_CAPTURES)await page.screenshot({path:process.env.AIR_CAPTURES+"/"+name+".jpg",quality:90});
};
try{
  await page.addInitScript(low=>{
    localStorage.setItem("rio-quality",low?"low":"high");
    localStorage.setItem("rio-save",JSON.stringify({cash:150,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true,jetJob:true},steps:{},minutes:334,clues:["C2"],
      lastPlace:{x:1553.58,z:72.69,name:"Hangar",yaw:0}
    }}));
  },low);
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__airfields);
  const renderer=await page.locator("#view").getAttribute("data-renderer");
  console.log("Renderer",renderer);
  if(process.argv.includes("--webgpu"))assert.equal(renderer,"WebGPU","Auto fell back to WebGL 2");
  const stops=await page.evaluate(async()=> (await import("/src/client/airfields.ts")).airfieldStops());
  const hud=page.locator("#aircraft-hud");
  const board=async i=>{
    await page.evaluate(at=>{__campaign.ctx.clearHeat();__campaign.ctx.travel(at,0);},stops[i]);
    await page.locator("#hint").filter({hasText:/Steal (jet|airliner)/}).waitFor();
    await page.keyboard.press("f");await hud.waitFor();
    await page.keyboard.down("w");
    try{await page.waitForFunction(()=>parseInt(document.querySelector("#aircraft-hud [data-alt]")?.textContent)>20,null,{timeout:30000});}
    finally{await page.keyboard.up("w");}
  };
  for(const [i,kind] of [[1,"district"],[2,"block"]]){
    await board(i);
    if(i===1)await page.locator("#jet-job").waitFor();
    // Stream the test area above the rooftops first.
    await page.evaluate(i=>{
      window.airframe=__scene.children.find(m=>m.name===(i===1?"Arara · jet":"Maré · airliner")&&m.visible);
      const o=__region.offset("copa");airframe.position.set(o.x,170,o.z+140);
    },i);
    await page.waitForFunction(()=>__scene.getObjectByName("Mapped regional façades")&&__scene.getObjectByName("Mapped façades 1"));
    await page.waitForTimeout(1650);
    const target=await page.evaluate(async kind=>{
      const {hitBuilding}=await import("/src/world/building-damage.ts");
      const Vector3=airframe.position.constructor;
      const region=window.__region;
      const o=region.offset("copa");
      // Find an unobstructed stretch facing a generated façade. Probe
      // only the game meshes so this adapts to future city changes.
      const p=new Vector3(),q=new Vector3(),counts=[0,0,0,0],diagnostic=[];
      for(let x=o.x-620;x<=o.x+620;x+=4){
        for(let z=o.z+720;z>=o.z-600;z-=28){
          const h=hitBuilding([[p.set(x,23,z),q.set(x,23,z-80)]]);
          if(!h||h.lot.owner.key.startsWith("@")!==(kind==="district"))continue;
          counts[0]++;const {lot,point}=h,{max,min}=lot.bounds;
          if(max.y<30||max.y>85||point.z>z-27||max.x-min.x>85||max.z-min.z>85)continue;
          counts[1]++;
          if([0,-11,11].some(dx=>hitBuilding([[p.set(x+dx,23,point.z+67),q.set(x+dx,23,point.z+14)]])))continue;
          counts[2]++;const center=lot.bounds.getCenter(new Vector3());
          if(diagnostic.length<2)diagnostic.push([center.x,center.z,lot.owner.key,region.solidTiles.size,region.solidTiles.get(lot.owner.key)?.length]);
          if(!Number.isFinite(region.flightFloor(center.x,center.z)))continue;
          counts[3]++;
          if(region.terrainHeight(center.x,center.z)>10)continue;
          window.probe={hitBuilding,lot,p:new Vector3(x,23,point.z+30),q:new Vector3(x,23,point.z-1),center,region};
          airframe.position.set(x,21,point.z+62);
          return {kind,id:lot.owner.key,row:lot.index};
        }
      }
      throw Error("No clear approach for "+kind+" "+counts+" "+JSON.stringify(diagnostic));
    },kind);
    console.log("Staged",target);
    await still(kind+"-approach");
    await page.locator('#aircraft-hud[data-crashed="true"]').waitFor({timeout:6000});
    await still(kind+"-impact");
    await page.waitForTimeout(1200);await still(kind+"-fire");
    await page.waitForTimeout(1850);await still(kind+"-wave");
    assert(await page.evaluate(()=>!!__scene.getObjectByName("Folding storeys")&&!!__scene.getObjectByName("Falling masonry")));
    // Check the aircraft while the shot is active. Slow captures can span the cut to the clinic.
    const result=await page.evaluate(()=>{
      const {hitBuilding,lot,p,q,center,region}=probe;
      return {retired:lot.owner.lots.indexOf(lot)<0,hitAgain:hitBuilding([[p,q]])?.lot===lot,
        high:region.flightFloor(center.x,center.z),lost:!airframe.visible,
        rubble:__scene.children.filter(m=>m.name==="Collapsed building · rubble").length,
        wallet:__campaign.ctx.cash(),job:__campaign.ctx.state.flags.jetJob};
    });
    console.log(result);
    assert(result.retired&&!result.hitAgain&&result.lost&&result.rubble===i);
    assert.equal(result.wallet,150);assert.equal(result.job,true);
    if(i===1){
      await page.waitForTimeout(1600);await still(kind+"-second");
      await page.waitForTimeout(1600);await still(kind+"-fall");
      await page.waitForTimeout(1650);await still(kind+"-dust");
      await page.waitForTimeout(1100);await still(kind+"-reveal");
    }
    if(i===2)await page.keyboard.press("Escape");
    await hud.waitFor({state:"detached",timeout:12000});
    await page.locator("#clinic-note").waitFor();
    await page.waitForTimeout(1600);await still(kind+"-clinic");
    if(i===2)await page.keyboard.press("f");
    await page.locator("#clinic-note").waitFor({state:"detached",timeout:10000});
    assert(await page.evaluate(()=>{
      const c=__campaign.ctx,p=c.player;
      return p.mode==="foot"&&Math.hypot(p.x-640.5,p.z-5411.5)<1&&__heat.health===100&&__heat.stars===0&&
        c.cash()===150&&c.state.flags.jetJob;
    }),"Alive outside the clinic with the contract available for retry");
    assert(await page.evaluate(()=>["Aircraft impact","Collapsing façade","Folding storeys","Falling masonry"]
      .every(name=>!__scene.getObjectByName(name))&&!document.querySelector("#jet-job")&&!document.querySelector("#hud").hidden));
    await page.evaluate(at=>__campaign.ctx.travel(at,0),stops[i]);
    await page.locator("#hint").filter({hasText:/Steal (jet|airliner)/}).waitFor();
    await page.keyboard.press("f");await hud.waitFor();
    await page.keyboard.press("Escape");await hud.waitFor({state:"detached"});
    // The return to base unloaded the lot. Revisit it from the street.
    await page.evaluate(()=>{const {center}=probe;__campaign.ctx.travel({x:center.x,z:center.z,name:"Revisit"},0);});
    await page.waitForTimeout(1300);
    const back=await page.evaluate(()=>{
      const {hitBuilding,p,q,center,region}=probe;
      return {clear:!hitBuilding([[p,q]]),open:region.canMove(center.x,center.z,.2),
        grounded:!Number.isFinite(region.flightFloor(center.x,center.z))};
    });
    console.log("Revisited",back);
    assert(back.clear&&back.grounded&&back.open);
  }
  assert.deepEqual(errors,[]);
  console.log("PASS jet job failure, airliner, collapse, clinic, reboarding and streamed revisit");
}catch(e){
  console.error(await page.evaluate(()=>({hud:document.querySelector("#aircraft-hud")?.innerText,hint:document.querySelector("#hint")?.innerText})));
  await still("failure");throw e;
}finally{await browser.close();}
