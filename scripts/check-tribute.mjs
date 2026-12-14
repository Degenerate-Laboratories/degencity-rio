// Run against a local Vite server. Seek the actual crawl rather than using a copy of its timing.
import {chromium} from "@playwright/test";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const dir="test-results/credits";
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--mute-audio"]});
try{
  for(const locale of ["en-US","pt-BR"]){
    const reduced=locale==="pt-BR";
    const page=await browser.newPage({locale,reducedMotion:reduced?"reduce":"no-preference"});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    const url=new URL("/tribute-test",process.argv[2]??"http://127.0.0.1:4199/");
    await page.route(url.href,r=>r.fulfill({contentType:"text/html",body:`
      <link rel="stylesheet" href="/src/client/theme.css">
      <link rel="stylesheet" href="/src/client/world.css">
      <link rel="stylesheet" href="/src/campaign/ending-film.css">
      <button id="start" disabled>Watch credits</button>
      <script type="module">
        import {playEndingCredits} from "/src/campaign/ending-credits.ts";
        window.done=0;window.tracks=[];
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(){tracks.push(this);return play.call(this)};
        const btn=document.querySelector("#start");
        btn.onclick=()=>playEndingCredits("rival-kill",{},{title:"Rio",variant:"gang",onDone:()=>done++});
        btn.disabled=false;
      </script>`}));
    await page.goto(url.href);
    const roll=page.locator(".ending-credits"),reel=roll.locator(".credits-reel"),card=roll.locator(".credits-tribute");
    const currentAnimation=()=>reduced?reel.locator("section:not([hidden])"):reel;
    const advance=async()=>{
      const current=currentAnimation();
      await current.evaluate(async node=>{
        const a=node.getAnimations()[0];
        await new Promise(resolve=>{a.addEventListener("finish",resolve,{once:true});a.finish()});
      });
    };
    const centre=async selector=>reel.evaluate((node,selector)=>{
      const a=node.getAnimations()[0],target=node.querySelector(selector);
      const centre=target.getBoundingClientRect().top-node.getBoundingClientRect().top+target.offsetHeight/2;
      a.currentTime=a.effect.getTiming().duration*(centre-node.parentElement.clientHeight/2)/node.offsetHeight;
    },selector);
    await page.locator("#start").click();
    await page.waitForFunction(()=>window.tracks.some(a=>a.src.endsWith("/copa-day.ogg")&&!a.paused&&a.currentTime>.15));
    assert.equal(await card.locator("section").count(),4);
    assert.equal(await card.locator("img").count(),10);
    assert.equal(await card.locator("video").count(),7);
    assert.deepEqual(await card.locator(".credits-letter img").evaluateAll(images=>images.map(i=>i.src.split("/").pop())),["supper.webp","dinner.webp"]);
    await card.locator("img").evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
    assert.equal(await card.locator("video[loop]").count(),7);
    assert.equal(await card.locator("section:first-child [data-live]").count(),1);
    assert.equal(await card.locator("section:last-child.credits-letter").count(),1);
    const text=await card.textContent();
    assert.match(text,reduced?/Cantora/:/Singer/);assert.match(text,/@eusounicolec/);assert.match(text,/@bithighlander/);
    if(reduced)for(let i=0;i<6;i++)await advance();
    else {
      const duration=await reel.evaluate(el=>el.getAnimations()[0].effect.getTiming().duration);
      assert(duration>=255000);console.log("crawl duration",duration/1000);
      await centre(".credits-letter");
    }
    await roll.locator("[data-pause]").click();
    assert.equal(await currentAnimation().evaluate(node=>node.getAnimations()[0].playState),"paused");
    for(const [width,height] of [[1360,800],[390,844],[740,360]]){
      await page.setViewportSize({width,height});
      if(!reduced)await centre(".credits-letter");
      await page.screenshot({path:dir+"/tribute-"+locale+"-"+width+".jpg",quality:85});
      assert(await card.evaluate(node=>[...node.querySelectorAll("section:not([hidden]) :is(img,video,h2,p,.rio-signature)")].every(el=>{
        const b=el.getBoundingClientRect();
        return b.width>5&&b.height>5&&b.left>=-1&&b.right<=innerWidth+1;
      })),locale+" "+width+" clipped");
    }
    await page.setViewportSize({width:1360,height:800});
    await roll.locator("[data-pause]").click();
    for(const [i,names] of [["1",["nicole","stage","night-market","carnival"]],["2",["coast","bay","dusk"]],["3",[]],["4",[]]]){
      if(reduced&&i!=="1")await advance();
      const section=card.locator("section:nth-child("+i+")");
      for(const name of names){
        const selector='video[src$="/'+name+'.mp4"]';
        if(!reduced)await centre(selector);
        await page.waitForFunction(s=>{const v=document.querySelector(s);return v?.currentTime>0&&v.videoWidth>0&&!v.paused;},selector);
        if(name==="nicole"){
          await roll.locator("[data-pause]").click();
          assert(await card.locator("[data-live]").evaluate(v=>v.paused&&!v.muted));
          await roll.locator("[data-pause]").click();
          await page.waitForFunction(()=>!document.querySelector("[data-live]").paused);
        }
        const video=page.locator(selector);
        await video.evaluate(v=>v.currentTime=v.duration-.15);
        await page.waitForFunction(s=>{const v=document.querySelector(s);return !v.paused&&v.currentTime<v.duration-.2;},selector);
      }
      if(!reduced){
        await centre(".credits-tribute section:nth-child("+i+")");
        await page.screenshot({path:dir+"/rio-section-"+i+".jpg",quality:80});
      }else assert(await section.evaluate(el=>[...el.querySelectorAll("img,video,h2,p,.rio-signature")].every(e=>{
        const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight-36;
      })),"reduced screen clipped "+i);
    }
    await page.waitForFunction(()=>[...document.querySelectorAll(".credits-tribute video")].every(v=>v.paused));
    if(reduced)await advance();else await centre(".credits-end");
    const logo=roll.locator(".credits-logo");
    await logo.locator("img").evaluate(img=>img.decode());
    assert.equal(await logo.locator("img").evaluate(img=>img.naturalWidth),1254);
    const pixels=()=>logo.locator("canvas").evaluate(c=>c.toDataURL());
    if(reduced){
      assert(await logo.isVisible());
      assert.equal(await logo.locator("canvas").evaluate(c=>c.width),300);
    }else{
      await page.waitForFunction(()=>document.querySelector(".credits-logo canvas").width!==300);
      const first=await pixels();
      await page.waitForTimeout(240);
      assert(first!==await pixels(),"smoke did not move");
      await roll.locator("[data-pause]").click();
      const paused=await pixels();
      await page.waitForTimeout(200);
      assert(paused===await pixels(),"smoke moved during pause");
      await roll.locator("[data-pause]").click();
    }
    await page.screenshot({path:dir+"/fim-"+locale+".jpg",quality:85});
    await advance();
    await roll.locator(".story-gallery").waitFor();
    await page.keyboard.press("Escape");
    await page.route("**/credits/rio/nicole.mp4",route=>route.abort());
    await page.locator("#start").click();
    if(reduced)for(let i=0;i<6;i++)await advance();else await centre(".rio-performance");
    await page.waitForFunction(()=>document.querySelector("[data-live]").error);
    await page.waitForFunction(()=>tracks.some(t=>!t.paused&&t.src.endsWith("copa-day.ogg")));
    await roll.locator("[data-skip]").click();
    assert(await page.evaluate(()=>done===2&&tracks.every(a=>a.paused)));
    assert.deepEqual(errors,[]);console.log(locale,"10 photos, 7 looping videos, pause, gallery, replay, missing video and skip passed");
    await page.close();
  }
}finally{await browser.close();}
