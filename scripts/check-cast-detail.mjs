// A scene can prepare and show its rig while the three normal street downloads are held.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const base=new URL(process.argv[2] || "http://127.0.0.1:5173/");
const browser=await chromium.launch({channel:"chrome"});
try {
  const page=await browser.newPage();
  const host=new URL("cast-detail-check.html",base);
  await page.route(host.href,r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>Cast detail check</title>"}));
  await page.goto(host.href);
  let release;
  const held=new Promise(resolve=>{release=resolve;});
  await page.route(/\/city-office\.rioped$/,async r=>{await held;await r.continue();});
  try {
    await page.evaluate(async()=>{
      const {Scene,PerspectiveCamera}=await import("/node_modules/.vite/deps/three_webgpu.js");
      const {CastPerson,castDetail,createCastRenderer}=await import("/src/client/cast-person.ts");
      const scene=new Scene(),camera=new PerspectiveCamera(60,1,.1,1000);
      const renderer=await createCastRenderer(scene);
      const street=[-3,-5,-7].map(z=>{
        const person=new CastPerson("city-office","street",scene);
        person.root.position.z=z;
        return person;
      });
      const distant=new CastPerson("city-office","spectator",scene);
      distant.root.position.z=-240;
      const speaker=new CastPerson("dani","story",scene);
      speaker.root.visible=false;
      speaker.face=true;
      speaker.root.position.z=-12;
      window.fixture={
        street,speaker,castDetail,
        frame:(cinematic=false)=>renderer.update(.05,camera,cinematic),
        proxies:()=>scene.children.filter(x=>x.name==="Rio cast distance mesh"&&x.visible).reduce((n,x)=>n+x.count,0)
      };
      window.fixture.frame();
    });
    await page.waitForFunction(()=>{const t=window.fixture;t.frame();return t.street.every(p=>p.pending&&!p.actor);});
    assert.equal(await page.evaluate(()=>window.fixture.proxies()),4,"street LOD continues to draw during ordinary roaming");
    await page.evaluate(()=>{const t=window.fixture;t.speaker.preload=true;t.frame();});
    await page.waitForFunction(()=>{const t=window.fixture;t.frame();return t.speaker.actor&&!t.speaker.actor.root.visible;});
    const cut=await page.evaluate(()=>{
      const t=window.fixture;
      t.castDetail.count=0;t.speaker.preload=false;t.speaker.root.visible=true;t.frame(true);
      return {speaking:!!t.speaker.actor?.root.visible,proxies:t.proxies()};
    });
    assert.deepEqual(cut,{speaking:true,proxies:0},"the prepared speaker is visible immediately even on the lowest crowd setting");
    const resumed=await page.evaluate(()=>{const t=window.fixture;t.speaker.dispose();t.frame();return t.proxies();});
    assert.equal(resumed,4,"free-roam distance figures return as soon as the shot ends");
    console.log("Street LOD, three held street requests, hidden cast preload, first visible shot and return to roaming passed.");
  }finally{release();}
}finally{await browser.close();}
