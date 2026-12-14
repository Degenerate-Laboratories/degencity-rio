// Against a local Vite server, inspect the real rooftop rig on both sides of the bucket.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4519",out="bruna-review.local"]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--mute-audio","--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist"]});
try{
  const page=await browser.newPage({viewport:{width:1440,height:810},locale:"en-US"});
  page.setDefaultTimeout(75000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.routeWebSocket(/ws:.*[?]token=/,()=>{});
  await page.goto(base+"/?story=5.04&renderer=webgl2");
  await page.locator("#view[data-ready=true]").waitFor();
  await page.locator("#play").click();

  async function closeup(text,name,cutting){
    await page.waitForFunction(text=>{
      const line=document.querySelector(".story-caption")?.textContent;
      if(line?.includes(text))return true;
      if(line?.trim())window.dispatchEvent(new KeyboardEvent("keydown",{code:"Space",key:" ",bubbles:true}));
    },text,{polling:300});
    await page.waitForTimeout(420);
    const rig=await page.evaluate(async()=>{
      const url=performance.getEntriesByType("resource").find(e=>new URL(e.name).pathname==="/src/client/cast-person.ts");
      const {people}=await import(url.name);
      const actor=id=>[...people].find(p=>p.id===id&&p.kind==="story"&&p.root.visible).actor;
      const bruna=actor("passista-gold"),head=bruna.bone("head"),clippers=bruna.root.getObjectByName("clippers");
      const world=bone=>bone.getWorldPosition(head.position.clone());
      const frame=world(head).project(__camera);
      // At a side angle even a small amount of shoulder influence on her
      // lips lets the rigid teeth slide outside when she turns to Neblina.
      const mesh=bruna.root.getObjectByName("Mesh_0");
      const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
      const slot=mesh.skeleton.bones.indexOf(head);
      let lips=0,attached=0;
      for(let i=0;i<position.count;i++){
        if(Math.abs(position.getX(i))>.025||Math.abs(position.getY(i)-1.46)>.01||position.getZ(i)<.16)continue;
        lips++;
        for(let k=0;k<4;k++)if(skinIndex.getComponent(i,k)===slot&&skinWeight.getComponent(i,k)>.999)attached++;
      }
      return {lips,attached,neck:world(head).distanceTo(world(bruna.bone("neck"))),x:frame.x,y:frame.y,
        cutting:!!clippers?.visible,distance:clippers?.visible?world(clippers.children[0]).distanceTo(world(actor("davi-19").bone("head"))):null};
    });
    await page.screenshot({path:join(out,name+".jpg"),quality:94});
    console.log(name,rig);
    assert.ok(rig.neck>.055&&rig.neck<.08);
    assert.ok(rig.lips>100);assert.equal(rig.attached,rig.lips);
    assert.ok(Math.abs(rig.x)<.8&&Math.abs(rig.y)<.7);
    assert.equal(rig.cutting,cutting);
    if(cutting)assert.ok(rig.distance>.05&&rig.distance<.19);
  }
  await closeup("Hold still","haircut",true);
  await closeup("Whoever reads","messages",true);
  await page.keyboard.press("KeyN");
  await page.waitForFunction(()=>window.__story?.scene==="5.05"&&__story.row>=0);
  await page.keyboard.press("KeyN");
  await closeup("Posto 5, with champagne","beach",false);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
