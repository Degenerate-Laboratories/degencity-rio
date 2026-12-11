// Run against the Vite development build on the same machine before and after a change.
// node scripts/perf-gang.mjs http://127.0.0.1:4427/ 15 gang:bucket gang:boat
import {cpus,loadavg,platform,release} from "node:os";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4427/",duration="15",...checkpoints]=process.argv.slice(2);
const seconds=Number(duration),throttle=Number(process.env.RIO_PERF_CPU??1);
const renderer=process.env.RIO_PERF_RENDERER??"webgpu";
const headless=process.env.RIO_PERF_HEADED!=="1";
const preset=process.env.RIO_PERF_PRESET??"default";
const sampleExit=process.env.RIO_PERF_EXIT==="1";
if(!Number.isFinite(seconds)||seconds<3||!Number.isFinite(throttle)||throttle<1)throw Error("Use at least three seconds and a CPU multiplier of at least one.");
if(!["webgpu","webgl2"].includes(renderer)||!["default","low","medium","high"].includes(preset))throw Error("Invalid renderer or graphics preset.");
const defaults=["drive","boca","climb","vouch","close","roam","bucket","boat","escape","harbour","motorcycle","garage","baile","batismo","hospital","convoy","gate","assault"].map(name=>"gang:"+name);
const args=["--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"];
if(platform()==="darwin")args.push("--use-angle=metal");
const browser=await chromium.launch({channel:"chrome",headless,args});
try{
  console.log(JSON.stringify({browser:browser.version(),os:platform(),release:release(),cpu:cpus()[0]?.model,headless,renderer,preset,throttle,seconds}));
  for(const checkpoint of checkpoints.length?checkpoints:defaults){
    const context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:"block",deviceScaleFactor:1});
    const page=await context.newPage(),errors=[];
    const loadBefore=loadavg();
    page.on("pageerror",error=>errors.push(error.message));
    const cdp=await context.newCDPSession(page);
    try{
      const url=new URL(base);
      url.searchParams.set("renderer",renderer);
      url.searchParams.set("yard-profile","");
      if(preset!=="default")await page.addInitScript(value=>localStorage.setItem("rio-quality",value),preset);
      await page.goto(url.href,{waitUntil:"domcontentloaded"});
      await page.evaluate(async checkpoint=>{
        const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");
        const save=qaCheckpoint(checkpoint);
        if(!save?.campaign||save.campaign.track!=="gang")throw Error("Unknown gang checkpoint "+checkpoint);
        if(checkpoint==="gang:assault"){
          const {gangKennel}=await import("/src/campaign/compound.ts");
          save.campaign.lastPlace={...gangKennel,yaw:gangKennel.arrivalHeading};
          Object.assign(save.campaign.flags,{ridgeEast:true,farofaFree:true});
        }
        localStorage.setItem("rio-save",JSON.stringify(save));
      },checkpoint);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.locator('#view[data-ready="true"]').waitFor({timeout:180_000});
      await cdp.send("Emulation.setCPUThrottlingRate",{rate:throttle});
      const adapter=await page.evaluate(async requested=>{
        if(requested==="webgpu"){
          const info=(await navigator.gpu?.requestAdapter())?.info;
          return info&&{vendor:info.vendor,architecture:info.architecture,description:info.description};
        }
        const gl=document.createElement("canvas").getContext("webgl2");
        const extension=gl?.getExtension("WEBGL_debug_renderer_info");
        return extension&&gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
      },renderer);
      await page.evaluate(()=>{
        const probe=window.__gangPerf={play:0,first:0,last:0,frames:[],tasks:[],info:[],peakHeap:0};
        probe.observer=new PerformanceObserver(list=>{
          for(const entry of list.getEntries())if(probe.play&&entry.startTime+entry.duration>=probe.play)probe.tasks.push(entry.duration);
        });
        probe.observer.observe({type:"longtask",buffered:false});
        document.querySelector("#play").addEventListener("click",()=>{probe.play=performance.now();},{once:true,capture:true});
        window.__yardFrame=(time,cpu,drawCalls,triangles,info)=>{
          if(!probe.play)return;
          if(!probe.first)probe.first=performance.now();
          if(probe.last)probe.frames.push([time-probe.last,cpu,drawCalls,triangles]);
          probe.last=time;
          if(!probe.info.length||time-probe.info.at(-1).time>=500){
            const memory=info?.memory;
            probe.peakHeap=Math.max(probe.peakHeap,performance.memory?.usedJSHeapSize??0);
            probe.info.push({time,drawCalls,triangles,geometries:memory?.geometries,textures:memory?.textures,
              programs:memory?.programs,renderTargets:memory?.renderTargets,bytes:memory?.total,
              calls:info?.render?.calls,heap:performance.memory?.usedJSHeapSize});
          }
        };
      });
      const heapAtPlay=(await cdp.send("Runtime.getHeapUsage")).usedSize;
      await page.locator("#play").click();
      await page.waitForFunction(()=>window.__gangPerf?.first,{},{timeout:180_000});
      await page.waitForTimeout(seconds*1000);
      const sample=await page.evaluate(()=>{
        const p=window.__gangPerf;
        delete window.__yardFrame;p.observer.disconnect();
        const canvas=document.querySelector("#view"),campaign=window.__campaign?.ctx.state;
        return {firstFrame:p.first-p.play,frames:p.frames,tasks:p.tasks,info:p.info,peakHeap:p.peakHeap,
          actualRenderer:canvas.dataset.renderer,resolution:[canvas.width,canvas.height],
          campaign:{track:campaign?.track,step:campaign?.steps.gang,remaining:campaign?.steps.rivalCorujas,
            scene:window.__story?.scene,player:window.__campaign?.ctx.player.mode}};
      });
      const heapEnd=(await cdp.send("Runtime.getHeapUsage")).usedSize;
      if(sample.actualRenderer?.toLowerCase().replaceAll(" ","")!==renderer)throw Error("Requested "+renderer+" but got "+sample.actualRenderer);
      if(!adapter||/swiftshader|llvmpipe|software/i.test(JSON.stringify(adapter)))throw Error("Hardware renderer unavailable: "+JSON.stringify(adapter));
      if(sample.campaign.track!=="gang"||sample.frames.length<2)throw Error("The gang checkpoint did not render");
      const stats=values=>{
        const sorted=values.toSorted((a,b)=>a-b);
        const percentile=p=>sorted[Math.ceil(sorted.length*p)-1];
        return {p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),max:sorted.at(-1)};
      };
      const {frames,tasks,info,...summary}=sample;
      console.log(JSON.stringify({checkpoint,...summary,adapter,loadBefore,loadAfter:loadavg(),frames:frames.length,
        frameMs:stats(frames.map(frame=>frame[0])),cpuMs:stats(frames.map(frame=>frame[1])),
        draws:stats(frames.map(frame=>frame[2])),triangles:stats(frames.map(frame=>frame[3])),
        longTasks:{count:tasks.length,max:Math.max(0,...tasks)},heapAtPlay,heapEnd,rendererInfo:info,errors}));
      if(errors.length)process.exitCode=1;
      if(sampleExit&&(checkpoint==="gang:bucket"||checkpoint==="gang:boat")){
        // Observe a real route transition in this tab. Collect garbage only after the frame-time sample.
        const exitStep=checkpoint==="gang:bucket"?9:15;
        await cdp.send("HeapProfiler.collectGarbage");
        const before=(await cdp.send("Runtime.getHeapUsage")).usedSize;
        await page.waitForFunction(step=>window.__campaign?.ctx.state.steps.gang>=step&&!window.__story?.scene,
          exitStep,{timeout:600_000,polling:500});
        await page.waitForTimeout(2500);
        await cdp.send("HeapProfiler.collectGarbage");
        console.log(JSON.stringify({checkpoint,heapAfterRouteExit:{before,after:(await cdp.send("Runtime.getHeapUsage")).usedSize,
          step:await page.evaluate(()=>window.__campaign.ctx.state.steps.gang)}}));
      }
    }catch(error){
      console.error(JSON.stringify({checkpoint,error:String(error),errors}));
      process.exitCode=1;
    }finally{
      await context.close();
    }
  }
}finally{
  await browser.close();
}
