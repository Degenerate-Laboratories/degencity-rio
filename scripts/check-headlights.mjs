// node scripts/check-headlights.mjs http://127.0.0.1:4199/ [output-directory] [--gl]
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const gl=process.argv.includes("--gl");
const [base="http://127.0.0.1:4199/",out]=process.argv.slice(2).filter(a=>a!=="--gl");
const url=new URL(base);
assert.ok(["localhost","127.0.0.1"].includes(url.hostname));
url.searchParams.set("campaign","1");
if(gl)url.searchParams.set("renderer","webgl2");
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  await page.routeWebSocket("**/*",()=>{});
  page.on("pageerror",err=>errors.push(err.message));
  page.setDefaultTimeout(30000);
  await page.addInitScript(gl=>{
    localStorage.setItem("rio-quality",gl?"low":"medium");
    localStorage.setItem("rio-save",JSON.stringify({cash:151,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true,posto6Block:true},clues:["C2"],steps:{},minutes:945,
      lastPlace:{name:"Farol do Lido",x:526.72,z:5524.23,yaw:1.17},
      bikePlace:{x:527.97,z:5523.58,yaw:-2},
    }}));
  },gl);
  await page.goto(url.href);
  const canvas=page.locator('#view[data-ready="true"]');
  await canvas.waitFor({timeout:120000});
  console.log("Renderer",await canvas.getAttribute("data-renderer"));
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__fleet?.bike&&__controller.state.canEnter);
  const dark=()=>page.waitForFunction(()=>__scene.getObjectByName("Player headlights")?.intensity===0);
  const frames=n=>page.evaluate(async n=>{while(n-->0)await new Promise(requestAnimationFrame);},n);
  async function mounted(type){
    await page.waitForFunction(()=>__controller.state.mode==="drive"&&__scene.getObjectByName("Player headlights")?.intensity>0);
    await frames(6);
    const stats=await page.evaluate(()=>{
      const beam=__scene.getObjectByName("Player headlights"),c=__fleet.current.car;
      const p=[...__castPeople].find(p=>p.kind==="player");
      const direction=beam.target.position.clone().sub(beam.position);
      const dx=beam.position.x-c.pos.x,dz=beam.position.z-c.pos.z,s=Math.sin(c.yaw),f=-Math.cos(c.yaw);
      return {id:c.spec.id,hideBody:p.hideBody,actorVisible:p.actor?.root.visible??false,clip:p.actor?.clip,
        night:__light.clock.night,intensity:beam.intensity,drop:-direction.y,reach:direction.x*s+direction.z*f,
        noseGap:dx*s+dz*f-c.spec.length*.5,lamps:__scene.children.filter(o=>o.name===beam.name).length};
    });
    console.log(stats);
    if(out)await page.screenshot({path:join(out,type+".png")});
    assert.equal(stats.id,type);
    assert.equal(stats.lamps,1);
    assert.ok(stats.night>.9&&stats.intensity>0);
    assert.ok(stats.reach>10&&stats.drop>0&&Math.abs(stats.noseGap)<.15);
    if(type==="bike"){
      assert.equal(stats.hideBody,false);
      assert.equal(stats.clip,"motorcycle");
    }else{
      assert.equal(stats.hideBody,true);
      assert.equal(stats.actorVisible,false);
    }
  }
  await dark();
  await page.keyboard.press("e");
  await page.waitForFunction(()=>[...__castPeople].some(p=>p.kind==="player"&&p.actor?.clip==="motorcycle"));
  await mounted("bike");
  await page.waitForFunction(()=>__controller.state.canExit);
  await page.keyboard.press("e");
  await page.waitForFunction(()=>__controller.state.mode==="foot");
  await dark();
  // The normal vehicle spawn shortcut, using the same instanced sedan as a taxi.
  await page.evaluate(()=>{
    const {x:bx,z:bz,yaw:by}=__fleet.bike;
    const {s,t}=__region.nearbyRoad(bx+36*Math.sin(by),bz-36*Math.cos(by),true);
    const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],x=s.a[0]+dx*t,z=s.a[1]+dz*t;
    const yaw=Math.atan2(dx,-dz)+(s.road.oneway===-1?Math.PI:0);
    if(!__fleet.spawn("sedan",{x,y:__groundHeight(x,z),z,yaw}))throw Error("No sedan");
    __fleet.current.skin.taxi=true;__fleet.current.skin.paint=0xf3ba23;
    __controller.ride();
  });
  await mounted("sedan");
  await page.evaluate(()=>{__campaign.ctx.state.minutes=330;});
  await dark();
  assert.equal(await page.evaluate(()=>__controller.state.mode),"drive");
  assert.deepEqual(errors,[]);
  console.log("PASS personal motorcycle, dismount, sedan at night and daytime cutoff");
}finally{await browser.close();}
