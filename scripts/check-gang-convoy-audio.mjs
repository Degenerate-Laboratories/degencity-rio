// Run against the Vite game server. Tap the mix before Chrome's muted speaker.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const args=process.argv.slice(2);
const base=args.find(a=>!a.startsWith("--"))??"http://127.0.0.1:4440/";
const url=new URL("?gang=convoy",base);
if(args.includes("--gl"))url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio","--autoplay-policy=user-gesture-required"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(90000);
  await page.addInitScript(low=>{
    localStorage.setItem("rio-quality",low?"low":"high");
    const names=new WeakMap(),cues=[],decks=[];
    // Keep the URL on both decoded buffers and the story player's temporary copy.
    const read=Response.prototype.arrayBuffer,decode=BaseAudioContext.prototype.decodeAudioData;
    Response.prototype.arrayBuffer=async function(){
      const bytes=await read.call(this);
      if(this.url.includes("/sound/")){
        const name=this.url.split("/").pop();
        names.set(bytes,name);
        bytes.slice=function(...args){
          const copy=ArrayBuffer.prototype.slice.call(this,...args);
          names.set(copy,name);return copy;
        };
      }
      return bytes;
    };
    BaseAudioContext.prototype.decodeAudioData=function(bytes,...args){
      const name=names.get(bytes),pending=decode.call(this,bytes,...args);
      if(name)pending.then(buffer=>names.set(buffer,name),()=>{});
      return pending;
    };
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      const name=names.get(this.buffer);
      if(name)cues.push(name);
      return start.apply(this,args);
    };
    window.outputs=new WeakMap();
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(node,...args){
      if(this instanceof MediaElementAudioSourceNode)decks.push(this.mediaElement);
      if(node instanceof DynamicsCompressorNode)window.outputs.set(this,node);
      return connect.call(this,node,...args);
    };
    window.cues=cues;window.decks=decks;
  },args.includes("--gl"));
  await page.goto(url.href);
  await page.locator('#view[data-ready="true"]').waitFor();
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign?.gangInspect().convoy&&window.__raidRun);
  await page.evaluate(async()=>{
    const {cityOutput}=await import("/src/client/audio-context.ts");
    const music=cityOutput("master");
    const channels={music,speech:cityOutput("dialogue"),ambience:cityOutput("ambience"),out:window.outputs.get(music)};
    const meters=Object.entries(channels).map(([name,node])=>{
      const tap=node.context.createAnalyser();
      tap.fftSize=2048;node.connect(tap);
      return {tap,name,wave:new Float32Array(tap.fftSize)};
    });
    window.levels={};
    setInterval(()=>{
      for(const {tap,name,wave} of meters){
        tap.getFloatTimeDomainData(wave);
        let sum=0;
        for(const v of wave)sum+=v*v;
        window.levels[name]=Math.max(window.levels[name]??0,Math.sqrt(sum/wave.length));
      }
    },40);
  });
  await page.waitForFunction(()=>window.__campaign.gangInspect().convoy.distance>200);
  const report=await page.evaluate(()=>({
    levels:window.levels,shouts:window.cues.filter(n=>n.startsWith("morro-")),
    radio:window.cues.filter(n=>n.startsWith("5.31.")),
    songs:window.decks.filter(d=>!d.paused&&d.currentTime>0).map(d=>d.currentSrc.split("/").pop())
  }));
  console.log("Convoy opening",report);
  assert.deepEqual(errors,[]);
  if(!args.includes("--probe")){
    assert.equal(report.songs.length,1);
    assert.ok(report.radio.includes("5.31.01.ogg"),"Kauã audible at departure");
    assert.ok(report.shouts.some(n=>n.includes("taunt")),"opposition calls out");
    assert.ok(report.shouts.some(n=>/run|hide|gun|beg|cower/.test(n)),"street reaction");
    for(const name of ["music","speech","ambience","out"])assert.ok(report.levels[name]>.002,name+" signal");
    await page.evaluate(async()=>{
      const {setVolumes,defaultVolumes}=await import("/src/client/audio-mix.ts");
      setVolumes({...defaultVolumes,master:0});
    });
    await page.waitForTimeout(400);
    await page.evaluate(()=>window.levels={});
    await page.waitForTimeout(400);
    const muted=await page.evaluate(()=>window.levels.out);
    assert.ok(muted<1e-4,"master mute also silences the convoy");
    await page.evaluate(async()=>{
      const {setVolumes,defaultVolumes}=await import("/src/client/audio-mix.ts");
      setVolumes(defaultVolumes);
      window.__campaign.ctx.state.steps.raidTank=window.__raidRun.rocketDamage;
      window.__raidRun.testRocket();
    });
    await page.waitForFunction(()=>window.cues.includes("5.31.12.ogg"));
    await page.waitForTimeout(1700);
    const retry=await page.evaluate(()=>({
      songs:window.decks.filter(d=>!d.paused&&d.currentTime>0).length,
      start:window.cues.filter(n=>n==="5.31.01.ogg").length,levels:window.levels
    }));
    console.log("Convoy retry",retry);
    assert.equal(retry.songs,1);
    assert.equal(retry.start,1);
    assert.ok(retry.levels.out>.002&&retry.levels.music>.002);
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}
