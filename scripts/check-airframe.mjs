// Run against "make dev PORT=4515". The yard-clear flag isolates the six-second landing.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join,resolve} from "node:path";
import {chromium} from "@playwright/test";

// Intersect the actual rotor plane with nearby visible opaque triangles, including
// individual instance transforms. Report the nearest obstruction beyond each tip.
async function clearance(name){
  const body=window.__scene.getObjectByName(name);
  const source=await (await fetch("/src/client/chopper.ts")).text();
  const T=await import(source.match(/from "([^"]*three[._]webgpu[^"]*)"/)[1]);
  const ctx=window.__campaign.ctx;
  const wheels=[[-1.72,-1.36,-1.87],[1.72,-1.36,-1.87],[0,-1.36,5.38]].map(p=>{
    const v=body.localToWorld(new T.Vector3(...p));return +(v.y-ctx.ground(v.x,v.z)).toFixed(3);
  });
  function rotorGap(name,radius){
    const rotor=body.getObjectByName(name),basis=rotor.matrixWorld.clone();
    if(name==="TailRotor")basis.multiply(new T.Matrix4().makeRotationZ(Math.PI/2));
    const inverse=basis.invert(),world=new T.Matrix4(),local=new T.Matrix4(),sphere=new T.Sphere();
    const vertices=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
    const line=new T.Line3(),origin=new T.Vector3(),closest=new T.Vector3();
    let gap=5;
    window.__scene.traverseVisible(o=>{
      if(!o.isMesh||o.isSkinnedMesh||o.material?.transparent)return;
      for(let p=o;p;p=p.parent)if(p===body||p===window.__camera)return;
      const g=o.geometry,at=g.attributes.position,index=g.index;
      if(!at)return;
      if(!g.boundingSphere)g.computeBoundingSphere();
      for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
        if(o.isInstancedMesh){o.getMatrixAt(i,world);world.premultiply(o.matrixWorld);}else world.copy(o.matrixWorld);
        local.multiplyMatrices(inverse,world);sphere.copy(g.boundingSphere).applyMatrix4(local);
        if(Math.abs(sphere.center.y)>sphere.radius||sphere.distanceToPoint(origin)>radius+gap)continue;
        for(let j=0;j<(index?.count??at.count);j+=3){
          for(let k=0;k<3;k++)vertices[k].fromBufferAttribute(at,index?index.getX(j+k):j+k).applyMatrix4(local);
          let edges=0;
          for(let k=0;k<3;k++){
            const a=vertices[k],b=vertices[(k+1)%3];
            if((a.y>0)===(b.y>0))continue;
            (edges++?line.end:line.start).lerpVectors(a,b,-a.y/(b.y-a.y));
          }
          if(edges===2)gap=Math.min(gap,line.closestPointToPoint(origin,true,closest).length()-radius);
        }
      }
    });
    return +gap.toFixed(2);
  }
  return {wheels,main:rotorGap("MainRotor",8.2),tail:rotorGap("TailRotor",1.58)};
}

const out=resolve(process.argv.slice(2).find(arg=>!arg.startsWith("--"))??"test-results/chopper/after");
await mkdir(out,{recursive:true});
const chrome=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try {
  const page=await chrome.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  const webgl=process.argv.includes("--webgl");
  const url=id=>(process.env.BASE??"http://127.0.0.1:4515")+"/?review="+id+(webgl?"&renderer=webgl2":"");
  page.setDefaultTimeout(150000);
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  const still=async name=>{
    await page.screenshot({path:join(out,name+".jpg"),quality:92});
    console.log(name);
  };
  const code=async value=>{
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(value);await field.press("Enter");
    await page.waitForFunction(()=>!document.querySelector("dialog[open]"));
  };
  await page.goto(url("police:convoy"));
  await page.waitForURL(url=>!url.searchParams.has("review"));
  await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
  await page.waitForFunction(()=>window.__scene?.getObjectByName("DOPA raid helicopter"));
  console.log("Chrome",chrome.version(),await page.locator("#view").getAttribute("data-renderer"));
  await page.waitForTimeout(2000);await still("muster-entry");
  const travel=(x,z,yaw)=>page.evaluate(([x,z,yaw])=>window.__campaign.ctx.travel({x,z,name:"Rua Gustavo Sampaio"},yaw),[x,z,yaw]);
  const places=await page.evaluate(async()=>{const {muster,helicopterDoor}=await import("/src/campaign/police-places.ts");return {muster,helicopterDoor};});
  const {x,z}=places.muster;
  const checkFit=async(label,body)=>{
    const fit=await page.evaluate(clearance,body);console.log(label,fit);
    assert.ok(fit.main>0 && fit.tail>0 && fit.wheels.every(v=>Math.abs(v)<.12),label+" landing clearance "+JSON.stringify(fit));
  };
  await checkFit("street","DOPA raid helicopter");
  // Catch the two independent car sources at the muster: ambient reseeding and the scripted convoy.
  const checkStand=async()=>{
    const blocked=await page.evaluate(()=>{
      const h=window.__scene.getObjectByName("DOPA raid helicopter");
      const neighbours=window.__scene.children.filter(n=>n.children.some(c=>c.isMesh&&c.material?.color?.getHex()===0x536eb2));
      const cars=window.__traffic.near(h.position.x,h.position.z,11);
      return [...neighbours.map(n=>n.position),...cars].filter(p=>{
        const v=h.worldToLocal(h.position.clone().set(p.x,p.y,p.z));
        return Math.abs(v.x)<2.35 && v.z>-6.5 && v.z<7;
      }).map(p=>[p.x,p.z]);
    });
    assert.deepEqual(blocked,[],"vehicle occupying the aircraft stand");
  };
  await checkStand();
  assert.ok(await page.evaluate(({x,z})=>window.__campaign.blocks(x,z,.35),places.muster),"parked hull blocks walkers");
  assert.ok(!await page.evaluate(({x,z})=>window.__campaign.blocks(x,z,.35),places.helicopterDoor),"door can be reached on foot");
  await travel(x+9,z+5.5,Math.atan2(-9,5.5));await page.waitForTimeout(800);await checkStand();await still("muster");
  await page.evaluate(()=>{
    const body=window.__scene.getObjectByName("DOPA raid helicopter"),v=body.position.clone();
    const from=body.localToWorld(v.set(1.78,.62,.68)).clone(),to=body.localToWorld(v.set(-.26,.28,-1.02));
    window.__campaign.ctx.shot(from,to,2,undefined,true);
  });
  await page.waitForTimeout(300);await still("cabin");await page.evaluate(()=>window.__campaign.ctx.endShot());
  await travel(places.helicopterDoor.x,places.helicopterDoor.z,0);await page.keyboard.press("f");
  await page.waitForFunction(()=>window.__campaign.ctx.state.steps.policeConvoyDistance>230);
  await still("column");
  await code("cop6");
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.airRaid);
  await page.evaluate(()=>{window.__campaign.ctx.state.flags.airYardClear=true;});
  await page.waitForFunction(()=>window.__campaign.ctx.state.steps.raidDescent>5.3);
  await still("touchdown");
  await page.waitForFunction(()=>!window.__campaign.ctx.state.flags.convoyRiding);
  const landing=await page.evaluate(()=>{const {x,z}=window.__controller.state;return {x,z};});
  assert.ok(Math.hypot(landing.x-1105,landing.z-4984)<4);
  console.log("landed",landing);
  await page.goto(url("film:police"));await page.waitForURL(url=>!url.searchParams.has("review"));
  await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
  await page.waitForFunction(()=>window.__scene?.getObjectByName("DOPA utility helicopter") && document.getElementById("shot-loading").hidden);
  await still("helipad");await checkFit("pad","DOPA utility helicopter");
  await code("cop5");await page.waitForFunction(()=>window.__campaign.ctx.state.steps.policeStep===10);
  await travel(-850,6605,0);
  await page.evaluate(()=>{window.__heat.immortal=true;window.__heat.restore(3);});
  await page.waitForFunction(()=>{const h=window.__chopper.position,p=window.__controller.state;return h&&h.x>p.x+24&&Math.hypot(h.x-p.x,h.z-p.z)<48;});
  await page.locator("#view").click();
  await page.waitForFunction(()=>!!document.pointerLockElement);
  for(let i=0;i<6;i++){
    await page.evaluate(()=>{
      const cam=window.__camera,h=window.__chopper.position,v=cam.position.clone();
      const aim=v.set(h.x,h.y-3,h.z).sub(cam.position).normalize(),wantedYaw=Math.atan2(aim.x,-aim.z),pitch=Math.asin(aim.y);
      const look=cam.getWorldDirection(v),delta=wantedYaw-Math.atan2(look.x,-look.z);
      document.dispatchEvent(new MouseEvent("mousemove",{movementX:Math.round(Math.atan2(Math.sin(delta),Math.cos(delta))/.00225),movementY:Math.round((Math.asin(look.y)-pitch)/.00225)}));
    });
    await page.waitForTimeout(70);
  }
  await still("wanted");
  const submitted=await page.evaluate(async()=>{
    const group=window.__scene.getObjectByName("DOPA patrol helicopter"),saved=[];
    let pass=-1,draws=0,triangles=0;
    group.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const original=mesh.onBeforeRender;saved.push(()=>{mesh.onBeforeRender=original;});
      mesh.onBeforeRender=function(renderer,scene,camera,geo,...rest){
        original.call(this,renderer,scene,camera,geo,...rest);
        if(camera!==window.__camera)return;
        if(pass!==renderer.info.render.calls){pass=renderer.info.render.calls;draws=triangles=0;}
        draws++;triangles+=(geo.index?.count??geo.attributes.position.count)/3;
      };
    });
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    saved.forEach(restore=>restore());return {draws,triangles};
  });
  console.log("Wanted aircraft submitted to the street camera",submitted);
  const budget=await page.evaluate(async()=>{
    const {airframe}=await import("/src/client/chopper.ts"),figures=[];
    const moduleText=await (await fetch("/src/client/chopper.ts")).text();
    const {Box3}=await import(moduleText.match(/from "([^"]*three[._]webgpu[^"]*)"/)[1]);
    for(const far of [false,true]){
      const frame=airframe(!far,far);frame.rotorBlur(1);frame.beacons[1].visible=false;
      let meshes=0,triangles=0;
      frame.g.traverseVisible(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
      const size=frame.g.position.clone();
      const bounds=new Box3().setFromObject(frame.g,true);bounds.getSize(size);
      figures.push({meshes,triangles,dimensions:size.toArray().map(n=>+n.toFixed(2))});frame.dispose();
    }
    return figures;
  });
  console.log("Airframe base pass (crew and mission equipment separate)",JSON.stringify(budget));
  assert.ok(budget[1].meshes<=7 && budget[1].triangles<=3500);
  assert.ok(budget[1].triangles<budget[0].triangles*.5);
  const [width,height,length]=budget[0].dimensions;
  assert.ok(Math.abs(width-16.4)<.12 && Math.abs(height-5.1)<.22 && Math.abs(length-19.8)<.25);
  assert.ok(submitted.draws===7 && submitted.triangles===budget[1].triangles);
  await page.evaluate(()=>{window.__heat.clear();window.__chopper.clear();document.exitPointerLock();});
  await travel(-850,6605,0);
  await code("heli1");await page.locator(".flight-controls").waitFor();
  const start=await page.evaluate(()=>window.__scene.getObjectByName("Map review helicopter").position.y);
  await page.keyboard.down("Space");
  await page.waitForFunction(y=>window.__scene.getObjectByName("Map review helicopter").position.y>y+18,start);
  await page.keyboard.up("Space");await still("review-flight");
  const fits=await page.evaluate(()=>{
    const body=window.__scene.getObjectByName("Map review helicopter").children[0],v=body.position.clone();
    const extremes=[[0,2.28,11.12],[0,0,-5.16],[8.2,2.64,-.51],[-8.2,2.64,-.51]];
    return extremes.every(p=>{body.localToWorld(v.set(...p)).project(window.__camera);return Math.abs(v.x)<.98&&Math.abs(v.y)<.96;});
  });
  assert.ok(fits,"nose, main rotor and tail fit the airborne review camera");
  await page.keyboard.press("Escape");await page.locator(".flight-controls").waitFor({state:"detached"});
  assert.equal(await page.evaluate(()=>!!window.__scene.getObjectByName("Map review helicopter")),false);
  console.log("Review helicopter lifted, spooled up and returned to foot");
  assert.deepEqual(errors,[]);
} finally {await chrome.close();}
