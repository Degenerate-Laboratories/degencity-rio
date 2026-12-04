// Start make dev PORT=4504, then make check-city-armory PORT=4504 OUT=artifacts/armory/after.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [base = "http://127.0.0.1:4504", out = "artifacts/armory/after"] = process.argv.slice(2).filter(arg=>!arg.startsWith("--"));
const baseline = process.argv.includes("--baseline");
const browser = await chromium.launch({channel:"chrome", args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  await page.routeWebSocket(/.*/, () => {}); // Freeze Vite HMR while capturing a build.
  const url = new URL(base);
  url.searchParams.set("freeroam","1");
  if(process.argv.includes("--gl")) url.searchParams.set("renderer","webgl2");
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  const play=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor();
    await page.locator("#play").click();
  };
  await play();
  await page.waitForFunction(()=>window.__gun && window.__weaponDrops);
  await mkdir(out,{recursive:true});
  const frames = (n=3)=>page.evaluate(async n=>{
    for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);
  },n);
  const still = name=>page.screenshot({path:join(out,name+".jpg"),type:"jpeg",quality:90});
  const ids = await page.evaluate(()=>{
    const cards = window.__gun.weapons();
    return cards.filter(c=>!["unarmed","minigun"].includes(c.id)).map(c=>c.id==="pistol"?"sidearm":c.id);
  });
  console.log("Entry",await page.locator("#view").getAttribute("data-renderer"),ids.length,"eligible weapons");
  assert.equal(ids.length,31);
  async function photographArsenal() {
    await page.evaluate(()=>{window.armoryMeshes=new Map();});
    for(const id of ids){
      const selected=await page.evaluate(id=>{
        const gun=window.__gun;gun.grant(id);
        return gun.weapons()[gun.held].id;
      },id);
      assert.equal(selected,id==="sidearm"?"pistol":id);
      await page.waitForFunction(()=>{
        const g=window.__gun;
        return document.querySelector("#weapon small")?.textContent.endsWith(g.weapons()[g.held].name);
      });
      await frames(4);
      if(!baseline) await page.evaluate(id=>{
        const muzzle=window.__camera.getObjectsByProperty("name","court-muzzle").find(n=>n.parent.visible);
        const mesh=muzzle?.parent.children.find(n=>n.isMesh && n.material.map && n.material.roughnessMap);
        if(!mesh)throw Error(id+" is missing its graded material");
        window.armoryMeshes.set(id,mesh.geometry);
      },id);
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
      await page.evaluate(({id,baseline})=>{
        const f=window.armoryFixture;
        f.weapon?.removeFromParent();
        window.__weaponDrops.clear();
        const dropped=window.__weaponDrops.place(id,f.ground,f.angle);
        if(!baseline && !dropped.children.some(n=>n.geometry===window.armoryMeshes.get(id)))
          throw Error(id+" pickup geometry differs from the held weapon");
        f.weapon=dropped.clone();
        f.carrier.actor.hold(f.weapon);
      },{id,baseline});
      await frames();
      await still(id+"-world");
    }
    await page.evaluate(()=>{
      window.armoryFixture.carrier.dispose();window.__weaponDrops.clear();
      document.dispatchEvent(new MouseEvent("mousemove",{movementY:-205}));
    });
    console.log(ids.length,"weapons equipped, attacked and photographed in hand, on a carrier and on the ground");
  }
  if(!process.argv.includes("--scope-only")) await photographArsenal();
  if(!baseline){
    const fov = () => page.evaluate(()=>window.__camera.fov);
    const expectZoom = async (base,power) => {
      const target = Math.atan(Math.tan(base*Math.PI/360)/power)*360/Math.PI;
      await page.waitForFunction(target=>Math.abs(window.__camera.fov-target)<.02,target);
      return (await fov()).toFixed(3);
    };
    const lock = async () => {
      if(!await page.evaluate(()=>!!document.pointerLockElement)){
        await page.locator("#view").click({position:{x:640,y:280}});
        await page.waitForFunction(()=>document.pointerLockElement===document.querySelector("#view"));
      }
    };
    await lock();
    await page.evaluate(()=>window.__gun.grant("marksman"));
    const baseFov=await fov();
    // Face the tiled stairs above passing traffic for the two matching lens views.
    await page.evaluate(()=>document.dispatchEvent(new MouseEvent("mousemove",{movementY:-45})));
    await frames();
    await page.mouse.down({button:"right"});
    assert.equal(await page.locator("#view").getAttribute("data-renderer"),process.argv.includes("--gl")?"WebGL 2":"WebGPU");
    const low=await expectZoom(baseFov,8);
    await still("scope-8x");
    await page.mouse.wheel(0,-120);
    const high=await expectZoom(baseFov,16);
    assert.equal(await page.locator(".scope-controls b").innerText(),"16×");
    await still("scope-16x");
    const drift=()=>page.evaluate(async ()=>{
      let lo=Infinity,hi=-Infinity;
      for(let i=0;i<65;i++){await new Promise(requestAnimationFrame);const pitch=window.__camera.rotation.x;lo=Math.min(lo,pitch);hi=Math.max(hi,pitch);}
      return hi-lo;
    });
    const breathing=await drift();
    await page.keyboard.down("Shift");await frames(45);
    const held=await drift();
    assert.ok(breathing>.0003 && held<breathing*.24,`breathing ${breathing} held ${held}`);
    await page.keyboard.up("Shift");
    await page.mouse.wheel(0,140);await expectZoom(baseFov,8);
    const ammo=await page.evaluate(()=>window.__gun.ammo);
    await page.mouse.down();
    await page.waitForFunction(n=>window.__gun.ammo===n-1,ammo);
    await page.mouse.up();
    // The action unlocks exactly one round at the end of its cycle. The QA fire path
    // uses the same lock, letting us probe it without leaving another press queued.
    const during=await page.evaluate(()=>{window.__gun.shoot();return window.__gun.ammo;});
    assert.equal(during,ammo-1,"bolt locks the next round");
    await page.locator("#rifle-scope[hidden]").waitFor({state:"attached"});
    await still("bolt");
    await expectZoom(baseFov,8);
    await page.keyboard.press("r");await expectZoom(baseFov,1);
    await expectZoom(baseFov,8);
    assert.ok(await page.evaluate(()=>window.__gun.ammo)>ammo-1,"reload refills the rifle");
    await page.keyboard.press("q");await expectZoom(baseFov,1);
    await page.mouse.up({button:"right"});
    await page.keyboard.press("8");
    await page.mouse.down({button:"right"});await expectZoom(baseFov,8);
    await page.evaluate(()=>document.exitPointerLock());
    await expectZoom(baseFov,1);
    await page.mouse.up({button:"right"});
    console.log(`City FOV ${baseFov}° → ${low}° (8×) → ${high}° (16×) → ${baseFov}°; breath motion ${breathing.toFixed(5)} → ${held.toFixed(5)} rad; bolt lock passed`);

    const centerSubject=()=>page.evaluate(base=>{
      const camera=window.__camera,g=window.armorySubject;
      const center=g.actor?.bone("chest")?.getWorldPosition(g.position.clone()) ?? g.position.clone().add({x:0,y:1,z:0});
      const target=center.sub(camera.position).normalize();
      const scale=Math.tan(base*Math.PI/360)/Math.tan(camera.fov*Math.PI/360);
      const forward=camera.getWorldDirection(camera.position.clone());
      const yaw=Math.atan2(target.x,-target.z)-Math.atan2(forward.x,-forward.z);
      document.dispatchEvent(new MouseEvent("mousemove",{
        movementX:Math.round(Math.atan2(Math.sin(yaw),Math.cos(yaw))*scale/.00225),
        movementY:Math.round((Math.asin(forward.y)-Math.asin(target.y))*scale/.00225),
      }));
    },baseFov);

    // Two real partitions at Farol do Lido. Check the ordinary sidearm and the
    // rifle along the same segment. The second wall must end the rifle trace.
    const walls=await page.evaluate(async ()=>{
      const {rooms}=await import("/src/client/interiors.ts");
      const room=rooms.find(r=>r.name==="Farol do Lido"),c=Math.cos(room.yaw),s=Math.sin(room.yaw);
      const place=(x,z)=>({x:room.x+c*x+s*z,z:room.z-s*x+c*z});
      const from=place(-6,-3),target=place(-6,-11),ctrl=window.__controller,car=window.__raceCar.car;
      ctrl.reset({...from,yaw:-room.yaw},{x:car.pos.x,z:car.pos.z,yaw:car.yaw});
      const g=window.__gun,point={...target,y:window.__camera.position.y};
      g.grant("sidearm"); const ordinary=g.shoot(point);
      g.grant("marksman");const rifle=g.shoot(point);
      return {ordinary,rifle};
    });
    assert.match(walls.ordinary,/^plaster at [\d.]+ m$/);
    assert.match(walls.rifle,/^plaster at [\d.]+ m → plaster at [\d.]+ m$/);
    console.log("Farol partitions",JSON.stringify(walls));
    await page.evaluate(async ()=>{
      const {beachView}=await import("/src/world/coastal-sites.ts"),ctrl=window.__controller,car=window.__raceCar.car;
      const range=210,fx=Math.sin(beachView.yaw),fz=-Math.cos(beachView.yaw);
      const start={...beachView,x:beachView.x-fz*50,z:beachView.z+fx*50};
      ctrl.reset(start,{x:car.pos.x,z:car.pos.z,yaw:car.yaw});
      const x=start.x+fx*range,z=start.z+fz*range,Cast=[...window.__castPeople][0].constructor;
      const figure=new Cast("rafa","range review",window.__scene);
      figure.root.position.set(x,window.__groundHeight(x,z,20),z);
      window.armorySubject=figure;
      window.__gun.equip(0);
    });
    await lock();await page.keyboard.press("8");
    await page.waitForFunction(()=>window.armorySubject.visible);
    await page.mouse.down({button:"right"});await expectZoom(baseFov,8);
    await centerSubject();await frames(3);await still("beach-8x");
    await page.mouse.wheel(0,-100);await expectZoom(baseFov,16);
    await page.keyboard.down("Shift");await frames(25);
    await centerSubject();await frames(2);await still("beach-16x");
    await page.mouse.down();await page.mouse.up();
    await page.waitForFunction(()=>window.armorySubject.health===0,null,{timeout:4000});
    console.log("Beach range: scoped shot downed the 210 m target");
    await page.mouse.up({button:"right"});await page.keyboard.up("Shift");
    await page.evaluate(()=>window.armorySubject.dispose());
    url.searchParams.delete("freeroam");
    url.searchParams.set("campaign","1");
    await page.goto(url.href,{waitUntil:"domcontentloaded"});
    await play();
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const code=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await code.fill("cop6");
    await Promise.all([page.waitForEvent("domcontentloaded"),code.press("Enter")]);
    await play();
    await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.convoyRiding);
    await page.evaluate(async()=>{(await import("/src/client/qa-console.ts")).startAt("police:yard");});
    await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.policeAssault && !window.__campaign.ctx.state.flags.convoyRiding && window.__guards?.size>5);
    await page.evaluate(()=>{
      const ctx=window.__campaign.ctx;
      const guard=[...window.__guards].find(g=>g.post.key==="ridge-bell");
      ctx.travel({x:guard.post.x,z:guard.post.z+6,name:"compound gate"},0);
      window.armorySubject=guard.p;
      window.__gun.grant("marksman");
    });
    await lock();
    await page.waitForFunction(()=>window.armorySubject.actor);
    const hip=await fov();
    await page.mouse.down({button:"right"});await expectZoom(hip,8);
    await page.mouse.wheel(0,-100);await expectZoom(hip,16);
    await page.keyboard.down("Shift");await frames(15);
    const before=await page.evaluate(()=>window.armorySubject.health);
    assert.ok(before>0,"guard is standing before the shot");
    await centerSubject();await frames(2);await still("compound-16x");
    await centerSubject();await frames(2);
    await page.mouse.down();await page.mouse.up();
    await page.waitForFunction(()=>window.armorySubject.health===0,null,{timeout:4000});
    await page.keyboard.up("Shift");
    const hit={before,after:await page.evaluate(()=>window.armorySubject.health)};
    await page.mouse.up({button:"right"});
    await expectZoom(hip,1);
    console.log("Compound courtyard, 8× and 16×, one shot:",JSON.stringify(hit));
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
