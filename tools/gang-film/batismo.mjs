// node tools/gang-film/batismo.mjs [base] [out.mp4]: Kauã's phone clip of the batismo (G6, docs/GANG-ROUTE.md §6),
// filmed from the running game at the dawn court (the gang:batismo test save) with the campaign's scenery camera,
// cropped to a vertical phone frame on black. 10 s: the last floodlight over the court, Bruna shouting from the step,
// Neblina's watch going in and out of focus. Frames come from Chrome's screencast with their times and are timed into a 30 fps file.
import {spawnSync} from "node:child_process";
import {mkdirSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4440",out="public/film/cutscenes/gang-batismo.mp4"]=process.argv.slice(2);
const dir="artifacts/gang-film/batismo";rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  page.on("pageerror",e=>console.error("pageerror",e.message));
  await page.goto(base);
  await page.evaluate(async()=>{const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");localStorage.setItem("rio-save",JSON.stringify(qaCheckpoint("gang:batismo")));sessionStorage.clear();});
  await page.reload();await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign?.gangInspect().fight?.phase==="count",undefined,{timeout:90000});
  await page.addStyleTag({content:"#hud,#batismo-count{visibility:hidden!important}"});
  // Marks in the quadra's frame (gang-baile-set.ts dawn cast): Kauã filming at (2.4, hd−1.4), Bruna on the step at
  // (−6, hd−.9), Neblina beside her at (−4.2, hd−.9), the floodlight lens at (8, 10.2, hd−1.95).
  await page.evaluate(async()=>{
    const {frameMark,quadraFrame,gangCompound}=await import("/src/campaign/gang-places.ts");
    const q=gangCompound.quadra,hd=q.d/2;
    const w=(x,y,z)=>{const m=frameMark(quadraFrame,x,z,"");return {x:m.x,y:q.y+y,z:m.z};};
    const mix=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k});
    const ease=k=>k*k*(3-2*k),clamp=k=>Math.max(0,Math.min(1,k));
    const shake=(p,t,s)=>({x:p.x+Math.sin(t*7.1)*s+Math.sin(t*13.3)*s*.4,y:p.y+Math.sin(t*9.7+1)*s,z:p.z+Math.cos(t*8.3)*s*.6});
    window.__batismoShot=t=>{
      let from,to;
      if(t<3.4){from=w(2.4,1.55,hd-2.1);to=mix(w(-1,1.2,-1),w(8,10.2,hd-1.95),ease(clamp((t-.4)/2.4)));}
      else if(t<6.6){const k=ease(clamp((t-3.4)/.5));from=mix(w(2.4,1.7,hd-2.6),w(-3.2,1.8,hd-3.4),ease(clamp((t-3.4)/3)));to=mix(w(8,10.2,hd-1.95),w(-6,2.05,hd-.9),k);}
      else{from=w(-3.7,1.55,hd-2.4);to=w(-4.4,1.35,hd-.9);}
      window.__campaign.ctx.shot(shake(from,t,.012),shake(to,t+.5,.02),1,undefined,true);
    };
  });
  // The camera runs in the page on its own clock; Chrome's screencast hands back frames with their times.
  const cdp=await page.context().newCDPSession(page),frames=[];
  cdp.on("Page.screencastFrame",async f=>{frames.push({data:f.data,at:f.metadata.timestamp});await cdp.send("Page.screencastFrameAck",{sessionId:f.sessionId}).catch(()=>{});});
  await page.evaluate(()=>{const t0=performance.now();const tick=()=>{const t=(performance.now()-t0)/1000;if(t>10.6)return;window.__batismoShot(t);requestAnimationFrame(tick);};window.__batismoT0=Date.now();tick();});
  const start=await page.evaluate(()=>window.__batismoT0/1000);
  await cdp.send("Page.startScreencast",{format:"jpeg",quality:90,maxWidth:1280,maxHeight:720,everyNthFrame:1});
  await page.waitForTimeout(10800);
  await cdp.send("Page.stopScreencast");
  const times=[];
  for(const f of frames){const t=f.at-start;if(t<0||t>10.2)continue;writeFileSync(join(dir,`f${String(times.length).padStart(4,"0")}.jpg`),Buffer.from(f.data,"base64"));times.push(t);}
  const list=times.map((t,i)=>`file 'f${String(i).padStart(4,"0")}.jpg'\nduration ${((times[i+1]??10.2)-t).toFixed(4)}`).join("\n")+`\nfile 'f${String(times.length-1).padStart(4,"0")}.jpg'\n`;
  writeFileSync(join(dir,"list.txt"),list);
  console.log("frames",times.length,"·",(times.length/10.2).toFixed(1),"per second");
  // A vertical phone frame (9:16) in the middle; focus hunts on the watch (6.6 s on).
  const vf="crop=405:720:437:0,eq=brightness=.05:gamma=1.45:saturation=.9,boxblur=8:1:enable='between(t,6.6,7.3)+between(t,8.4,8.9)+between(t,9.6,10)',boxblur=3:1:enable='between(t,7.3,7.6)+between(t,8.1,8.4)+between(t,9.3,9.6)',pad=1280:720:437:0:black,fps=30,format=yuv420p";
  const r=spawnSync("ffmpeg",["-v","warning","-y","-f","concat","-safe","0","-i",join(dir,"list.txt"),"-vf",vf,"-t","10","-an","-c:v","libx264","-preset","slow","-crf","19","-movflags","+faststart",out],{stdio:"inherit"});
  if(r.status)throw Error("ffmpeg "+r.status);
  console.log("wrote",out);
}finally{await browser.close();}
