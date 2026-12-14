// Dev server: make check-music. Installed production preview on port 4518: make check-music ARGS=--offline.
// The fixture exists only inside the browser check. The default checks the shipped masters.
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4518"]=process.argv.slice(2);
const fixture=process.argv.includes("--fixture");
const ids=["flight-bay","street-grid","copa-night","raid-flight","raid-relief","rival-climb","rival-yard","ending-deadline","ending-police","ending-ransom","ending-rival-kill","ending-rival-spare","ending-gang-kill","ending-gang-spare","last-hour","copa-day","end-credits","baile"];
const out="test-results/music";
await mkdir(out,{recursive:true});
function tone(){
  const rate=16000, seconds=2, bytes=rate*seconds*2, wav=Buffer.alloc(44+bytes);
  wav.write("RIFF");wav.writeUInt32LE(36+bytes,4);wav.write("WAVEfmt ",8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(bytes,40);
  for(let i=0;i<bytes/2;i++)wav.writeInt16LE(Math.round(8000*Math.sin(2*Math.PI*240*i/rate)),44+i*2);
  return wav;
}
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  await page.routeWebSocket(/ws:.*[?]token=/,()=>{});
  page.setDefaultTimeout(120000);
  const errors=[],files=new Map(ids.map(id=>[id,id+".wav"]));
  page.on("pageerror",e=>errors.push(e.message));
  if(fixture){
    const wav=tone();
    await page.route("**/music/tracks.json",r=>r.fulfill({json:ids.map(id=>({id,file:id+".wav",loopPoints:id.startsWith("end")?null:[0,2]}))}));
    await page.route("**/music/*.wav",r=>r.fulfill({contentType:"audio/wav",body:wav}));
  }else{
    const response=await page.request.get(new URL("./music/tracks.json",base).href);
    assert.ok(response.ok());const tracks=await response.json();
    assert.deepEqual(tracks.map(track=>track.id).sort(),[...ids].sort(),"expected release score masters");
    const lengths=new Map();
    for(const name of ["timeline","gang-timeline"]){
      const url=new URL("./film/endings/"+name+".json",base);
      for(const cut of (await (await page.request.get(url.href)).json()).cuts){
        const {music:m}=cut;
        const start=id=>cut.scenes.find(s=>s.id===id).start;
        const at=start(m.scene)+m.at;
        const expected="ending-"+(name==="timeline"?cut.id:cut.id.replace("rival-","gang-"));
        assert.equal(m.id,expected);
        assert.equal(m.src,"music/"+expected+".ogg");
        assert.ok(!lengths.has(m.id),"Shared ending score");
        if(m.reprise){
          assert.ok(start(m.reprise.until)>at&&start(m.reprise.scene)>start(m.reprise.until));
          assert.ok(Math.abs(start(m.reprise.until)-at-m.reprise.offset)<.001);
        }
        lengths.set(m.id,cut.duration-(m.reprise?start(m.reprise.scene)-m.reprise.offset:at));
      }
    }
    assert.equal(lengths.size,7);
    // Decode the seven picture-length scores and the gameplay masters.
    await page.goto(new URL("./music/tracks.json",base).href);
    const decoded=await page.evaluate(async tracks=>{
      const context=new AudioContext({sampleRate:48000});
      try{
        const results=[];
        for(const track of tracks){
          const response=await fetch(new URL(track.file,location.href));
          if(!response.ok || !response.headers.get("content-type")?.startsWith("audio/")){
            throw Error("Missing audio for "+track.id);
          }
          const clip=await context.decodeAudioData(await response.arrayBuffer());
          const channels=[];
          for(let i=0;i<clip.numberOfChannels;i++){
            const data=clip.getChannelData(i);
            let energy=0;
            for(const sample of data)energy+=sample*sample;
            channels.push(Math.sqrt(energy/data.length));
          }
          if(track.loopPoints){
            const media=new Audio(track.file);
            media.muted=true;
            media.loop=true;
            await media.play();
            media.currentTime=media.duration-.25;
            await new Promise((resolve,reject)=>{
              const timeout=setTimeout(()=>reject(Error("Loop failed to wrap for "+track.id)),5000);
              media.ontimeupdate=()=>{
                if(!media.seeking && media.currentTime<1){
                  clearTimeout(timeout);resolve();
                }
              };
            });
            media.pause();
            media.removeAttribute("src");
            media.load();
          }
          results.push({id:track.id,duration:clip.duration,channels});
        }
        return results;
      }finally{await context.close();}
    },tracks);
    for(const t of tracks){
      files.set(t.id,t.file);
      assert.ok(t.mood&&t.licenceNote,t.id);
      if(lengths.has(t.id))assert.ok(Math.abs(lengths.get(t.id)-t.length)<.001,t.id+" score length vs picture");
      else assert.ok(t.id==="end-credits"?t.length>=90 && t.length<=120:t.length>=60 && t.length<=90,t.id);
      if(!t.id.startsWith("end"))assert.deepEqual(t.loopPoints,[0,t.length],t.id);
      else assert.equal(t.loopPoints,null,t.id);
      const master=decoded.find(master=>master.id===t.id);
      assert.ok(Math.abs(master.duration-t.length)<.002,t.id+" decoded duration");
      assert.ok(master.channels.length===2 && master.channels.every(rms=>rms>.001),t.id+" stereo signal");
    }
  }
  // Meter the score after its volume and ducking gain, before it joins the other city buses.
  await page.addInitScript(()=>{
    window.scoreDecks=[];
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(dest,...args){
      const result=connect.call(this,dest,...args);
      if(this instanceof MediaElementAudioSourceNode && this.mediaElement.src.includes("/music/")){
        window.scoreDecks.push({media:this.mediaElement,fade:dest});
      }
      const deck=window.scoreDecks.find(d=>d.fade===this);
      if(deck && !deck.meter){
        deck.volume=dest.gain;deck.meter=dest.context.createAnalyser();connect.call(dest,deck.meter);
      }
      return result;
    };
    window.scoreRead=()=>window.scoreDecks.filter(d=>!d.media.paused).map(d=>{
      const samples=new Float32Array(d.meter.fftSize);d.meter.getFloatTimeDomainData(samples);
      return {file:d.media.src.split("/").pop(),gain:d.volume.value,
        rms:Math.sqrt(samples.reduce((sum,v)=>sum+v*v,0)/samples.length),time:d.media.currentTime};
    });
  });
  const code=async value=>{
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(value);await field.press("Enter");
  };
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  const cue=async id=>{
    await page.waitForFunction(file=>window.scoreRead().some(d=>d.file===file && d.time>.1 && d.rms>.00001),files.get(id));
    console.log(id,await page.evaluate(()=>window.scoreRead()));
  };
  if(process.argv.includes("--masters")){
    assert.ok(!fixture,"Use --masters with the release masters");
    console.log("PASS music masters, seven picture lengths, stereo decode and loop points");
  }else if(process.argv.includes("--offline")){
    // Run against the built game. Wait for the complete static edition to install.
    // --webgpu checks the High preset through Auto, including the offline reload.
    const gpu=process.argv.includes("--webgpu"),expected=gpu?"WebGPU":"WebGL 2";
    if(gpu)await page.addInitScript(()=>localStorage.setItem("rio-quality","high"));
    await page.goto(gpu?base:new URL("?renderer=webgl2",base).href);
    await play();
    assert.equal(await page.locator("#view").getAttribute("data-renderer"),expected);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await applyInPlace(page,()=>code("pay1"));
    await cue("copa-day");
    await page.context().setOffline(true);
    const resumed=await page.reload();
    assert.ok(resumed?.fromServiceWorker(),"offline navigation used the installed worker");
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    await play();
    await cue("copa-day");
    const assets=await page.evaluate(async()=>{
      const manifest=await fetch("./music/tracks.json");
      const tracks=await manifest.json();
      for(const track of tracks){
        const response=await fetch("./music/"+track.file,{headers:{Range:"bytes=0-127"}});
        if(response.status!==206 || (await response.arrayBuffer()).byteLength!==128){
          throw Error("Offline range unavailable for "+track.id);
        }
      }
      return tracks.length;
    });
    assert.equal(assets,ids.length);
    assert.equal(await page.locator("#view").getAttribute("data-renderer"),expected);
    assert.deepEqual(errors,[]);
    await page.screenshot({path:out+"/after-offline.jpg"});
    console.log("Music check passed · installed game · "+expected+" · offline reload, daytime playback and "+assets+" cached media ranges");
  }else{
    if(!process.argv.includes("--city-only")){
      await page.goto(base);await play();
      await applyInPlace(page,()=>code("playtest"));
      await code("cop5");await page.waitForFunction(()=>window.__campaign?.objective()?.label.includes("helicopter"));
      await page.keyboard.press("f");await cue("raid-flight");
      await page.waitForFunction(()=>window.scoreRead().some(d=>d.gain>0 && d.gain<.12) && document.querySelector("#subtitles").textContent);
      await page.screenshot({path:out+"/after-column.jpg"});
      await page.keyboard.press("g");const slider=page.getByRole("slider",{name:/Music volume/});
      await slider.press("Home");await page.waitForFunction(()=>window.scoreRead().some(d=>d.rms<.00001));
      await page.screenshot({path:out+"/after-settings.jpg"});
      await slider.press("End");
      await page.locator("#graphics").getByRole("button",{name:"Close",exact:true}).click();
      await page.locator("#view").focus();
      await page.waitForFunction(()=>window.__campaign.ctx.state.steps.policeConvoyDistance>115);
      await page.keyboard.press("Space");await cue("raid-relief");
      await page.waitForFunction(()=>window.scoreRead().length===1);
      await page.screenshot({path:out+"/after-relief.jpg"});
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-graphics")).music),100);
      await code("cop6");await page.waitForFunction(()=>window.__campaign?.ctx.state.steps.raidWaves===4);
      await page.reload();await play();await cue("raid-relief");
      const until=Date.now()+60000;
      while(!await page.evaluate(()=>window.__campaign.ctx.state.flags.airYardClear)){
        assert.ok(Date.now()<until,"QA advance did not clear the fourth relief wave");
        await page.keyboard.press("Space");await page.waitForTimeout(200);
      }
      await cue("raid-flight");
      await page.waitForFunction(()=>!window.__campaign.ctx.state.flags.convoyRiding && !window.scoreRead().length);
      await page.screenshot({path:out+"/after-landing.jpg"});
    }
    const review=async id=>{
      await page.goto(new URL("?review="+id,base).href);await page.waitForURL(url=>!url.searchParams.has("review"));await play();
    };
    await review("courier");await cue("last-hour");
    let interrupted=false;
    await page.route("**/music/"+files.get("copa-day"),route=>{interrupted=true;return route.abort();},{times:1});
    await review("money");
    console.log("Daytime checkpoint",await page.locator("#place").innerText());
    await cue("copa-day");
    assert.ok(interrupted,"exercised recovery after a failed media request");
    const dayFile=files.get("copa-day");
    const volume=await page.evaluate(()=>Number(JSON.parse(localStorage.getItem("rio-graphics")||"{}").music??45)/100);
    await page.waitForFunction(({dayFile,volume})=>window.scoreRead().some(d=>d.file===dayFile && d.gain>volume*.95),{dayFile,volume});
    await page.keyboard.press("p");
    const phone=page.locator("#phone.up");
    await phone.getByRole("button",{name:"Contacts",exact:true}).click();
    await phone.locator(".ph-row").filter({has:page.getByText("Dani",{exact:true})}).click();
    await phone.getByRole("button",{name:"Call",exact:true}).click();
    await page.waitForFunction(({dayFile,volume})=>document.querySelector('.campaign-call[data-phase="connected"]') &&
      window.scoreRead().some(d=>d.file===dayFile && d.rms>.00001 && Math.abs(d.gain-volume*.24)<.01),{dayFile,volume});
    console.log("Connected phone call",await page.evaluate(()=>window.scoreRead()));
    assert.deepEqual(errors,[]);
    console.log("Music check passed ·",fixture?"test tones":"shipped audio","·",process.argv.includes("--city-only")?"city beds, retry and phone duck":"raid boarding, dialogue duck, Settings mute, relief, reload, descent, landing, last hour, daytime media retry, phone duck");
  }
}finally{await browser.close();}
