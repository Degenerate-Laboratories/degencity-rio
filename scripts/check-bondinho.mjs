// make check-bondinho PORT=4501 OUT=artifacts/bondinho/after [RENDERER=webgl2]
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4501",out="artifacts/bondinho/after",backend="webgpu"]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  let moduleURL,disconnected=false,offlineMisses=0;
  page.on("request",request=>{if(new URL(request.url()).pathname==="/src/world/bondinho.ts")moduleURL=request.url();});
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{
    if(m.type()!=="error")return;
    if(disconnected&&m.text().includes("ERR_INTERNET_DISCONNECTED")){offlineMisses++;return;}
    if(/shader|GPUValidationError|INVALID_OPERATION/i.test(m.text()))errors.push(m.text());
    console.error(m.text().slice(0,340));
  });
  await page.goto(base+"/?visit=bondinho&time=11&weather=clear&profile&renderer="+backend,{waitUntil:"domcontentloaded"});
  await page.locator("#play").click({timeout:180000});
  await page.waitForFunction(()=>globalThis.__campaign?.sightseeing && document.querySelector("canvas").dataset.profile,undefined,{timeout:180000});
  async function setup(){
    await page.evaluate(async url=>{
      globalThis.route=await import(url);
      // Count the submissions the renderer actually visits for this camera after culling.
      let pass=-1;
      globalThis.submitted={draws:0,triangles:0};
      __scene.traverse(o=>{
        if(!o.isMesh||!(/Bondinho|Corcovado/i.test(o.name)))return;
        const previous=o.onBeforeRender;
        o.onBeforeRender=function(renderer,scene,camera,g,...rest){
          previous.call(this,renderer,scene,camera,g,...rest);
          if(camera!==__camera)return;
          if(pass!==renderer.info.render.calls){
            pass=renderer.info.render.calls;submitted.draws=submitted.triangles=0;
          }
          submitted.draws++;
          submitted.triangles+=(g.index?.count??g.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);
        };
      });
      globalThis.placeEye=(x,z,yaw)=>{
        const car=__controller.state;
        __controller.reset({x,z,yaw},{x:car.carX,z:car.carZ,yaw:car.carHeading});
      };
    },moduleURL);
  }
  await setup();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  async function still(name){
    await page.screenshot({path:out+"/"+name+".png",timeout:60000});
    const stats=await page.evaluate(()=>{
      let draws=0,triangles=0;
      __scene.traverseVisible(o=>{
        if(!o.isMesh||!(/Bondinho|Corcovado/i.test(o.name)))return;
        const g=o.geometry,n=o.isInstancedMesh?o.count:1;
        draws+=Array.isArray(o.material)?g.groups.length:1;
        triangles+=(g.index?.count??g.attributes.position.count)*n/3;
      });
      const d=document.querySelector("#view").dataset,p=JSON.parse(d.profile);
      return {renderer:d.renderer,activeLandmark:{draws,triangles},submitted,frame:{draws:p.draws,triangles:p.triangles}};
    });
    console.log(name,JSON.stringify(stats));return stats;
  }
  async function walkRamp(end){
    await page.evaluate(i=>{
      const s=route.mountainSpan,e=s.terminals[i],{x,z}=__controller.state;
      placeEye(x,z,Math.atan2(-e.face*s.ux,e.face*s.uz));
    },end);
    await page.keyboard.down("KeyW");
    try {
      await page.waitForFunction(i=>{
        const s=route.mountainSpan,e=s.terminals[i],p=__controller.state;
        return ((p.x-e.p[0])*s.ux+(p.z-e.p[1])*s.uz)*e.face < -19;
      },end,{timeout:30000});
    }finally{await page.keyboard.up("KeyW");}
    await page.waitForTimeout(400);
    const delta=await page.evaluate(()=>{
      const p=__controller.state;return __camera.position.y-route.mountainSpan.stationDeck(p.x,p.z)-1.65;
    });
    assert.ok(Math.abs(delta)<.18,"ramp eye height "+delta);
    console.log("Walked ramp",end,"eye error",delta.toFixed(3),"m");
  }
  async function returnToCar(t){
    await page.evaluate(t=>{const s=route.mountainSpan,p=s.cabin(t);placeEye(p.x,p.z,s.heading);},t);
  }
  const first=await still("platform");
  assert.equal(first.renderer,backend==="webgl2"?"WebGL 2":"WebGPU");
  const arrival=await page.evaluate(()=>{const p=__controller.state;return [p.x,p.z,p.heading];});
  await walkRamp(0);
  await page.evaluate(p=>placeEye(...p),arrival);
  await page.keyboard.press("KeyF");
  await page.waitForFunction(()=>route.bondinhoProgress()>.24,undefined,{timeout:150000});
  await still("passenger");
  const height=await page.evaluate(()=>__camera.position.y-route.mountainSpan.cabin(route.bondinhoProgress()).y);
  assert.ok(Math.abs(height-1.65)<.03,"passenger eye "+height);
  console.log("Passenger eye above floor",height.toFixed(3),"m");
  await page.evaluate(()=>{const s=route.mountainSpan,p=s.cabin(route.bondinhoProgress());placeEye(p.x,p.z,s.heading);});
  await page.waitForFunction(()=>route.bondinhoProgress()>.29,undefined,{timeout:180000});
  await still("opposing-car");
  await page.waitForFunction(()=>route.bondinhoProgress()===1,undefined,{timeout:180000});
  await still("summit");
  await page.evaluate(()=>{
    const s=route.mountainSpan,{x,z}=__controller.state;
    placeEye(x,z,Math.atan2(-s.nx,s.nz));
  });
  await page.keyboard.down("KeyW");
  try {
    await page.waitForFunction(()=>{
      const s=route.mountainSpan,p=__controller.state;
      return (p.x-s.b[0])*s.nx+(p.z-s.b[1])*s.nz < .7;
    },undefined,{timeout:15000});
  }finally{await page.keyboard.up("KeyW");}
  console.log("Exited through the summit boarding door");
  await walkRamp(1);
  await returnToCar(1);
  disconnected=true;await page.context().setOffline(true);
  await page.keyboard.press("KeyF");
  await page.waitForFunction(()=>route.bondinhoProgress()===0,undefined,{timeout:180000});
  await page.context().setOffline(false);
  disconnected=false;console.log("Round trip complete, return leg disconnected; streamed resource misses:",offlineMisses);
  // Use the normal standing camera at reproducible exterior locations, including the lower line.
  await page.locator("#view").click();
  await page.evaluate(()=>{
    const s=route.mountainSpan,[x,z]=s.terminals[0].point(0,4.5);
    const t=(4.5+Math.sqrt(300**2-3.4**2))/s.length;
    route.setBondinhoProgress(t);
    const p=s.cabin(t);
    placeEye(x,z,Math.atan2(p.x-x,z-p.z));
    const pitch=Math.atan2(p.y+1.35-__camera.position.y,300);
    document.dispatchEvent(new MouseEvent("mousemove",{movementY:(.035-pitch)/.00225}));
  });
  await page.waitForTimeout(350);
  await still("cabin-300m");
  await page.evaluate(()=>route.setBondinhoProgress(0));
  for(const [leg,end,label,across,along] of [[0,0,"praia-vermelha",-20,18],[0,1,"urca-west",18,20],[1,0,"urca-east",19,16],[1,1,"summit-exterior",-9,-22],[1,0,"city-distance",0,0]]){
    const target=await page.evaluate(([leg,end,across,along,label])=>{
      const e=route.cableSpans[leg].terminals[end],distant=label==="city-distance";
      const [x,z]=distant?[-290,3654]:e.point(across,along);
      const subject=distant?route.mountainSpan.cabin(.5):{x:e.p[0],z:e.p[1],y:e.height+2.7};
      placeEye(x,z,Math.atan2(subject.x-x,z-subject.z));
      return subject;
    },[leg,end,across,along,label]);
    await page.waitForTimeout(1000);
    await page.evaluate(p=>{
      const eye=__camera.position,pitch=Math.atan2(p.y-eye.y,Math.hypot(p.x-eye.x,p.z-eye.z));
      document.dispatchEvent(new MouseEvent("mousemove",{movementY:(.035-pitch)/.00225}));
    },target);
    await page.waitForTimeout(300);
    const costs=await still(label);
    if(label==="city-distance")assert.ok(costs.activeLandmark.draws<=8 && costs.activeLandmark.triangles<10000,"distant landmark cost");
  }
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#play").click({timeout:180000});
  await page.waitForFunction(()=>globalThis.__campaign?.sightseeing,undefined,{timeout:180000});
  await setup();
  assert.equal(await page.evaluate(()=>route.bondinhoProgress()),0);
  assert.deepEqual(errors,[]);
  console.log("Visit restart passed");
} finally {await browser.close();}
