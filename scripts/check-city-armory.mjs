// Start make dev PORT=4504, then make check-city-armory PORT=4504 OUT=artifacts/armory/after.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [base, out = "artifacts/armory/after"] = process.argv.slice(2);
const baseline = process.argv.includes("--baseline");
const browser = await chromium.launch({channel:"chrome", args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  await page.routeWebSocket(/.*/, () => {}); // Keep one build for the entire photo session.
  const url = new URL(base);
  url.searchParams.set("freeroam","1");
  if(process.argv.includes("--gl")) url.searchParams.set("renderer","webgl2");
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator('#view[data-ready="true"]').waitFor();
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__gun && window.__weaponDrops);
  await mkdir(out,{recursive:true});
  const frames = (n=3)=>page.evaluate(async n=>{
    for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);
  },n);
  const still = name=>page.screenshot({path:join(out,name+".jpg"),type:"jpeg",quality:90});
  const ids = await page.evaluate(async ()=>{
    const {createWeaponArt} = await import("/src/gyms/combat/weapon-art.ts");
    window.armoryArt = createWeaponArt;
    const cards = window.__gun.weapons();
    return cards.filter(c=>!["unarmed","minigun"].includes(c.id)).map(c=>c.id==="pistol"?"sidearm":c.id);
  });
  console.log("Entry",await page.locator("#view").getAttribute("data-renderer"),ids.length,"eligible weapons");
  for(const id of ids){
    await page.evaluate(id=>window.__gun.grant(id),id);
    await frames(4);
    await still(id+"-held");
    const shot=await page.evaluate(()=>{
      const g=window.__gun,before=g.ammo,cam=window.__camera.position;
      const hit=g.shoot({x:cam.x,y:cam.y+100,z:cam.z});
      return {before,after:g.ammo,hit};
    });
    assert.equal(typeof shot.hit,"string",id+" attack");
    if(shot.before)assert.equal(shot.after,shot.before-1,id+" spent round");
  }
  await page.evaluate(()=>{
    const g=window.__gun;
    g.equip(0);
    const camera=window.__camera;
    const forward=camera.getWorldDirection(camera.position.clone());forward.y=0;forward.normalize();
    const right=forward.clone().set(-forward.z,0,forward.x);
    const anchor=(distance,offset)=>{
      const p=camera.position.clone().addScaledVector(forward,distance).addScaledVector(right,offset);
      p.y=window.__groundHeight(p.x,p.z,camera.position.y);return p;
    };
    const Cast=[...window.__castPeople][0].constructor;
    const carrier=new Cast("rafa","armory review",window.__scene);
    carrier.root.position.copy(anchor(2,-.38));
    carrier.root.rotation.y=Math.atan2(right.x,right.z)+.35;
    carrier.forced=true;carrier.gesture="rifleAim";
    window.armoryFixture={carrier,ground:anchor(1.85,.45),angle:Math.atan2(-right.x,-right.z)};
  });
  await page.waitForFunction(()=>window.armoryFixture.carrier.actor);
  await page.locator("#view").click({position:{x:640,y:270}});
  await page.waitForFunction(()=>!!document.pointerLockElement);
  await page.evaluate(()=>document.dispatchEvent(new MouseEvent("mousemove",{movementY:205})));
  for(const id of ids){
    await page.evaluate(id=>{
      const f=window.armoryFixture;
      f.weapon?.removeFromParent();
      f.weapon=window.armoryArt(id);
      f.carrier.actor.hold(f.weapon);
      window.__weaponDrops.clear();
      window.__weaponDrops.place(id,f.ground,f.angle);
    },id);
    await frames();
    await still(id+"-world");
  }
  await page.evaluate(()=>{
    window.armoryFixture.carrier.dispose();window.__weaponDrops.clear();
    document.dispatchEvent(new MouseEvent("mousemove",{movementY:-205}));
  });
  console.log(ids.length,"weapons equipped, attacked and photographed in hand, on a carrier and on the ground");
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
