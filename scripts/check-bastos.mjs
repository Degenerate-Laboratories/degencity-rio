// node scripts/check-bastos.mjs http://127.0.0.1:4506/ <capture-directory>
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4506/",out="artifacts/bastos-check"]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  let requests=0;
  await page.route(/\/chief\.rioped(?:\?t=\d+)?$/,route=>{
    requests++;
    return requests===1?route.abort("failed"):route.continue();
  });
  const play=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor();
    await page.locator("#play").click();
  };
  const still=name=>page.screenshot({path:join(out,name+".png")});
  await page.goto(base);await play();
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await field.fill("cop2");
  await applyInPlace(page,()=>field.press("Enter"));
  await page.waitForFunction(()=>window.__campaign?.objective()?.label.startsWith("Read the evidence"));
  await page.evaluate(()=>{
    const c=window.__campaign,o=c.objective();
    c.ctx.travel(o.at,0);
  });
  await page.waitForTimeout(1200);await still("player-cell");
  const use=()=>page.evaluate(()=>{const c=window.__campaign;c.objective().use(c.ctx);});
  await use();
  await page.waitForFunction(()=>!window.__campaign.talking && window.__campaign.objective().label.startsWith("Go to the bars"));
  await use();
  async function captureSpeech(speaker,id,open,name){
    // Read the canvas on the frame whose morph we measured. A later browser
    // screenshot can already be several mouth samples into the next syllable.
    const match=await page.waitForFunction(({speaker,id,open})=>{
      if(!document.querySelector("#shot-loading").hidden||!document.querySelector("#subtitles").textContent.startsWith(speaker))return false;
      const p=[...window.__castPeople].find(p=>p.id===id && p.root.visible && p.kind==="campaign");
      const v=p?.actor?.vrm?.expressionManager?.getValue("aa");
      if(!p?.actor?.root.visible || typeof v!=="number" || (open?v<.61:v>.035))return false;
      const view=document.querySelector("#view"),frame=document.createElement("canvas");
      frame.width=view.clientWidth;frame.height=view.clientHeight;
      frame.getContext("2d").drawImage(view,0,0,frame.width,frame.height);
      return {weight:v,pixels:frame.toDataURL("image/png")};
    },{speaker,id,open});
    const {weight,pixels}=await match.jsonValue();await match.dispose();
    await writeFile(join(out,name+".png"),Buffer.from(pixels.split(",")[1],"base64"));
    console.log(name,"jaw",weight.toFixed(3));
  }
  await captureSpeech("CORONEL BASTOS","chief",true,"chief-speaking");
  await captureSpeech("CORONEL BASTOS","chief",false,"chief-rest");
  await captureSpeech("LÉO","leo",true,"leo-reverse");
  const info=await page.evaluate(async()=>{
    const p=[...window.__castPeople].find(p=>p.kind==="campaign" && p.id==="chief");
    const leo=[...window.__castPeople].find(p=>p.kind==="campaign" && p.id==="leo" && p.root.visible);
    const head=p.actor.bone("head"),other=leo.actor.bone("head");
    const origin=head.getWorldPosition(p.position.clone()),target=other.getWorldPosition(p.position.clone());
    // Compare the posed head's bind-forward axis with the line to Léo in world space.
    const facing=p.position.clone().set(0,0,1);
    let rest;
    p.actor.root.traverse(mesh=>{
      const index=mesh.skeleton?.bones.indexOf(head)??-1;
      if(index>=0)rest=head.quaternion.clone().setFromRotationMatrix(mesh.skeleton.boneInverses[index].clone().invert());
    });
    facing.applyQuaternion(head.getWorldQuaternion(head.quaternion.clone()).multiply(rest.invert()));
    const aimErrorDegrees=facing.angleTo(target.sub(origin))*180/Math.PI;
    const {loadStreetActor}=await import("/src/client/street-actor.ts");
    const tactical=await loadStreetActor("chief-tactical",new AbortController().signal,true);
    try{
      return {station:p.actor.id,desk:[...window.__castPeople].some(p=>p.kind==="campaign"&&p.id==="ferraz"),
        listening:p.actor.vrm.expressionManager.getValue("aa"),aimErrorDegrees,
        lookYaw:p.actor.vrm.lookAt.yaw,roles:Object.keys(tactical.vrm.humanoid.humanBones).length,
        clips:["idle","walk","jog"].filter(name=>tactical.has(name)),
        expressions:["aa","ih","ee","oh","ou","blink"].filter(name=>tactical.vrm.expressionManager.getExpression(name))};
    }finally{tactical.dispose();}
  });
  assert.equal(info.station,"chief");assert.ok(info.desk);assert.equal(info.listening,0);
  assert.equal(info.clips.length,3);assert.equal(info.expressions.length,6);
  assert.ok(info.aimErrorDegrees<12,JSON.stringify(info));assert.ok(Number.isFinite(info.lookYaw));assert.ok(requests>=2,"The interrupted dress download must retry");
  // Inspect the raid skin through the real wardrobe loader at the cell camera's
  // mark. This change lives in this disposable browser session.
  await page.evaluate(()=>{
    const p=[...window.__castPeople].find(p=>p.kind==="campaign"&&p.id==="chief");
    p.actor.dispose();p.actor=undefined;p.skin="chief-tactical";
    window.__stationShot(window.__campaign.ctx,"cell-chief");
  });
  await page.waitForFunction(()=>document.querySelector("#shot-loading").hidden &&
    [...window.__castPeople].some(p=>p.id==="chief"&&p.actor?.id==="chief-tactical"&&p.actor.root.visible));
  await still("tactical-wardrobe-preview");
  assert.deepEqual(errors,[]);console.log(JSON.stringify({requests,...info}));
}finally{await browser.close();}
