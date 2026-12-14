// node scripts/check-bike-pointer.mjs http://127.0.0.1:4199/ [--gl]
// A saved stop beside the personal bike. All interactions after Play use
// Chrome's mouse and keyboard, including the release through the street map.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4199/"]=process.argv.slice(2).filter(a=>a!=="--gl");
const url=new URL(base);
assert.ok(["localhost","127.0.0.1"].includes(url.hostname));
url.searchParams.set("campaign","1");
if(process.argv.includes("--gl"))url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  await page.routeWebSocket("**/*",()=>{});
  page.on("pageerror",err=>errors.push(err.message));
  page.setDefaultTimeout(30000);
  await page.addInitScript(gl=>{
    localStorage.setItem("rio-quality",gl?"low":"medium");
    localStorage.setItem("rio-save",JSON.stringify({cash:151,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true,posto6Block:true},clues:["C2"],steps:{},minutes:122,
      lastPlace:{name:"Farol do Lido",x:526.72,z:5524.23,yaw:1.17},
      bikePlace:{x:527.97,z:5523.58,yaw:-2},
    }}));
  },process.argv.includes("--gl"));
  await page.goto(url.href);
  const canvas=page.locator('#view[data-ready="true"]');
  await canvas.waitFor({timeout:120000});
  console.log("Renderer",await canvas.getAttribute("data-renderer"));
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__fleet?.bike&&__controller.state.canEnter);
  await canvas.click({position:{x:640,y:340}});
  const waitLock=()=>page.waitForFunction(()=>document.pointerLockElement===document.querySelector("#view"));
  await waitLock();
  async function interact(mode){
    await page.waitForFunction(mode=>mode==="drive"?__controller.state.canEnter:__controller.state.canExit,mode);
    await page.keyboard.press("e");
    await page.waitForFunction(mode=>__controller.state.mode===mode,mode);
    await waitLock();
    if(mode==="drive")assert.equal(await page.evaluate(()=>__fleet.current.personal&&__fleet.current.car.spec.id),"bike");
  }
  const camera=()=>page.evaluate(()=>{
    const v=__camera.getWorldDirection(__camera.position.clone()),yaw=Math.atan2(v.x,-v.z);
    const diff=yaw-__controller.state.heading;
    return {yaw,pitch:v.y,offset:Math.atan2(Math.sin(diff),Math.cos(diff)),locked:document.pointerLockElement?.id};
  });
  async function look(mode,x,y){
    const before=await camera();
    await page.mouse.move(x,y,{steps:3});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const after=await camera(),dy=after.yaw-before.yaw;
    const yaw=Math.atan2(Math.sin(dy),Math.cos(dy)),pitch=after.pitch-before.pitch;
    console.log(mode,"mouse look",{yaw,pitch,lock:after.locked});
    assert.equal(after.locked,"view");
    assert.ok(Math.abs(yaw)>.1&&Math.abs(pitch)>.02,mode+" camera must respond to captured mouse movement");
    if(mode==="drive"){
      assert.ok(Math.abs(after.offset)>.1,"the camera must orbit relative to the bike");
      await page.waitForFunction(()=>{
        const d=__camera.getWorldDirection(__camera.position.clone());
        return Math.cos(Math.atan2(d.x,-d.z)-__controller.state.heading)>Math.cos(.025);
      });
      assert.equal((await camera()).locked,"view");
    }
  }
  async function openAndCloseMap(){
    await page.keyboard.press("m");
    await page.locator("#map[open]").waitFor();
    await page.waitForFunction(()=>!document.pointerLockElement);
    // The dialog disappears synchronously. Its close event resumes the
    // controller on the next render turn, before the next gameplay input.
    await page.evaluate(()=>{
      window.mapClosed=new Promise(done=>document.getElementById("map").addEventListener("close",()=>done(),{once:true}));
    });
    await page.keyboard.press("Escape");
    await page.evaluate(()=>window.mapClosed);
    assert.equal(await page.evaluate(()=>document.pointerLockElement),null);
  }
  await interact("drive");
  await look("drive",795,414);
  await interact("foot");
  await look("foot",525,307);
  await openAndCloseMap();
  await interact("drive");
  await look("drive",790,395);
  await openAndCloseMap();
  await interact("foot");
  await look("foot",472,299);
  assert.deepEqual(errors,[]);
  console.log("PASS personal bike · E mount and dismount retain capture, orbit recenters, E recaptures after map in both directions");
}finally{await browser.close();}
