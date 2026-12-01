// Exercise the same destinations repeatedly. Measure steady rendered frames after
// streaming and compare resource ownership when the camera returns to the same place.
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [target="http://127.0.0.1:4176",file="/tmp/rio-profile.json",cycles="4",backend="auto"]=process.argv.slice(2);
const url=new URL(target);url.searchParams.set("profile","1");url.searchParams.set("freeroam","1");
if(backend==="webgl2")url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--mute-audio"]});
const samples=[],issues=[];
try {
  const context=await browser.newContext({viewport:{width:1280,height:720}});
  const page=await context.newPage(),cdp=await context.newCDPSession(page);
  page.on("pageerror",e=>issues.push(String(e)));
  page.on("console",m=>{if(m.type()==="error")issues.push(m.text().slice(0,450));});
  await page.goto(url.href);await page.locator("#play").click();
  await page.waitForSelector("#hud:not([hidden])",{timeout:60000});
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  const actual=await page.locator("#view").getAttribute("data-renderer");
  for(let cycle=0;cycle<Number(cycles);cycle++){
    if(cycle===1)await context.setOffline(true);
    for(const stop of ["arches","marina","estate","airport","hillside","copa","beach","lapa"]){
      const begin=Date.now();
      await page.keyboard.press("KeyM");
      await page.locator('#places button[data-id="'+stop+'"]').click();await page.locator("#arrive").click();
      await page.waitForSelector("#map:not([open])",{state:"attached"});
      await page.waitForTimeout(1300);
      const sample=await page.evaluate(()=>new Promise(resolve=>{
        const values=[];let previous=performance.now();
        function frame(time){
          if(time>previous)values.push(time-previous);
          previous=time;
          if(values.length<48){requestAnimationFrame(frame);return;}
          values.sort((a,b)=>a-b);const d=document.querySelector("#view").dataset;
          resolve({data:JSON.parse(d.profile),traffic:Number(d.movingTraffic),medianMs:values[24],
            p95Ms:values[45],worstMs:values[47],ocean:d.ocean});
        }
        requestAnimationFrame(frame);
      }));
      assert(sample.data.draws>0);assert(sample.data.triangles>0);
      samples.push({cycle,stop,...sample,elapsedMs:Date.now()-begin});
      if(stop==="lapa"){
        await cdp.send("HeapProfiler.collectGarbage");const heap=await cdp.send("Runtime.getHeapUsage");
        samples.at(-1).jsUsed=heap.usedSize;
        if(process.env.RIO_HEAP && (cycle===0 || cycle===Number(cycles)-1)){
          const chunks=[];
          const chunk=data=>chunks.push(data.chunk);
          cdp.on("HeapProfiler.addHeapSnapshotChunk",chunk);
          try{await cdp.send("HeapProfiler.takeHeapSnapshot");await writeFile(process.env.RIO_HEAP+"-"+cycle+".heapsnapshot",chunks.join(""));}
          finally{cdp.off("HeapProfiler.addHeapSnapshotChunk",chunk);}
        }
        console.log(cycle+1,actual,"Lapa",JSON.stringify(samples.at(-1)));
      }
      await writeFile(file,JSON.stringify({actual,issues,samples},null,2));
    }
  }
  assert.deepEqual(issues,[]);
} finally {await browser.close();}
