// node scripts/check-ending-playback.mjs [--natural] [--stills] [--blocked-clip] [--pt] [gang-kill ...]
import assert from "node:assert/strict";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";
import {createServer} from "vite";

const out=process.env.RIO_REHEARSAL_DIR??"test-results/ending-playback";
const requested=new Set(process.argv.slice(2).filter(a=>!a.startsWith("--")));
const broken=process.argv.includes("--blocked-clip");
const pt=process.argv.includes("--pt");
const natural=process.argv.includes("--natural");
const capture=process.argv.includes("--stills");
await mkdir(out,{recursive:true});
const inputs=await Promise.all(["timeline","gang-timeline"].map(name=>readFile(`public/film/endings/${name}.json`,"utf8").then(JSON.parse)));
const cuts=inputs.flatMap(({cuts},i)=>cuts.map(cut=>({cut,gang:i>0,key:i?cut.id.replace("rival","gang"):cut.id})));
const server=await createServer({server:{host:"127.0.0.1",port:0,hmr:false},clearScreen:false,logLevel:"error"});
await server.listen();
let browser;
const report=[];

try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
  for(const {cut,gang,key} of cuts){
    if(requested.size&&!requested.has(key))continue;
    const page=await browser.newPage({viewport:{width:1366,height:768},locale:pt?"pt-BR":"en-US",reducedMotion:"no-preference",serviceWorkers:"block"});
    const errors=[],observed=[];
    let checking="startup";
    try{
      page.on("pageerror",e=>errors.push(e.message));
      page.on("request",r=>{
        if(checking!=="startup"&&checking!=="credits"&&r.url().includes("/art/story/"))errors.push("In-film gallery fetch "+r.url());
      });
      await page.addInitScript(pt=>{
        if(pt)localStorage.setItem("rio-locale","pt-BR");
        localStorage.setItem("rio-quality","low");
        const BaseAudio=window.Audio;
        window.Audio=class extends BaseAudio{
          constructor(...args){
            super(...args);
            this.addEventListener("play",()=>{
              if(this.currentSrc.includes("/film/endings/audio/"))window.__rehearsalMix=this;
              if(this.currentSrc.includes("/music/ending-"))window.__rehearsalScore=this;
            });
          }
        };
      },pt);
      if(broken)await page.route(/\/film\/.*\.mp4$/,route=>route.abort());
      const url=new URL(server.resolvedUrls.local[0]);
      url.searchParams.set("renderer","webgl2");
      if(gang)url.searchParams.set("ending",key);
      else url.searchParams.set("review","film:"+cut.id);
      await page.goto(url.href,{waitUntil:"domcontentloaded"});
      if(!gang)await page.waitForURL(u=>!u.searchParams.has("review"));
      await page.locator('#view[data-ready="true"]').waitFor({timeout:120000});
      // The happy cuts must work even if the campaign entered the bedroom in a storm.
      const spare=cut.id==="rival-spare";
      if(spare)await page.evaluate(()=>{
        window.__light.setWeather("rain");
        Object.assign(window.__light.clock,{wet:1,cloud:1});
      });
      await page.locator("#play").click();
      const film=page.locator(`.ending-film[data-ending="${cut.id}"]`);
      const play=film.locator('[data-control="play"]');
      await film.waitFor({timeout:90000});
      if(!await page.evaluate(()=>window.__rehearsalMix)){
        await film.locator('[data-control="play"]:enabled').waitFor();
        if(await film.getAttribute("data-state")!=="playing")await play.click();
      }
      await page.waitForFunction(()=>window.__rehearsalMix);
      checking="first picture";
      await page.waitForFunction(()=>!window.__rehearsalMix.paused && !window.__rehearsalMix.seeking && document.querySelector(".ending-film")?.dataset.state==="playing",null,{timeout:60000});
      if(natural){
        await page.evaluate(()=>{
          window.__rehearsalObserved=[];
          const frame=()=>{
            const d=document.querySelector(".ending-film");
            if(!d)return;
            const c=d.querySelector(".ef-caption");
            const state={scene:d.dataset.scene,medium:d.dataset.medium,caption:c.hidden?"":c.querySelector("span").textContent};
            const last=window.__rehearsalObserved.at(-1);
            if(!last||last.scene!==state.scene||last.caption!==state.caption||last.medium!==state.medium)window.__rehearsalObserved.push(state);
            requestAnimationFrame(frame);
          };
          frame();
        });
        await page.locator(".ending-credits").waitFor({timeout:Math.round((cut.duration+100)*1000)});
        checking="credits";
        const naturalReport=await page.evaluate(()=>window.__rehearsalObserved);
        observed.push(...naturalReport.filter(x=>x.scene));
        assert.deepEqual([...new Set(observed.map(x=>x.scene))],cut.scenes.map(s=>s.id),key+" playback order");
        if(!pt)for(const line of cut.lines){
          assert.ok(observed.some(x=>x.caption===line.text),key+" missing caption "+line.text);
        }
      }else{
        for(const [index,s] of cut.scenes.entries()){
          checking=s.id;
          const line=cut.lines.find(l=>l.start>=s.start&&l.end<=s.end);
          const local=s.clip?s.clip.at+Math.min(s.clip.length*.38,1.6):line?line.start-s.start+Math.min((line.end-line.start)*.22,.45):Math.min((s.end-s.start)*.54,3.65);
          const seekAt=s.start+local;
          // Step from a stable frame, then let the real player reveal the cut.
          await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
          await page.evaluate(at=>{window.__rehearsalMix.currentTime=at;},seekAt);
          // Inspect the picture and caption on the same animation frame as the
          // clock. A separate browser round trip can land after a short line.
          const point=await page.waitForFunction(({id,checksClip,fallback,at,narrated})=>{
            const f=document.querySelector(".ending-film");
            if(f?.dataset.scene!==id||window.__rehearsalMix.seeking||window.__rehearsalMix.currentTime<at-.02)return false;
            if(checksClip){
              if(f.dataset.medium!=="clip"||f.querySelector("video").currentTime<=.2)return false;
            }else if(window.__rehearsalMix.paused||(!f.hasAttribute("data-black")&&!document.querySelector("#shot-loading").hidden))return false;
            if(fallback && (f.dataset.medium==="clip"||f.querySelector(".ef-action").hidden))return false;
            const c=f.querySelector(".ef-caption");
            if(narrated&&c.hidden)return false;
            return {scene:f.dataset.scene,medium:f.dataset.medium,caption:c.hidden?"":c.querySelector("span").textContent,
              card:f.querySelector(".ef-card:not([hidden])")?.textContent,definition:f.dataset.variant,
              renderer:document.getElementById("view").dataset.renderer,
              clock:window.__rehearsalMix.currentTime,clip:f.querySelector("video").dataset.clip};
          },{id:s.id,checksClip:!!s.clip&&!broken,fallback:!!s.clip&&broken,at:seekAt,narrated:line?.who==="Narrator"&&!s.clip},{timeout:45000});
          const shot=await point.jsonValue();
          await point.dispose();
          assert.equal(shot.scene,s.id);
          if(line?.who==="Narrator"&&!s.clip)assert.equal(shot.caption,pt?(line.pt??shot.caption):line.text,key+" "+s.id);
          if(gang)assert.equal(shot.definition,"gang");
          if(spare&&!s.black){
            const sky=await page.evaluate(()=>{
              const {hour,wet,weather}=window.__light.clock;
              return {hour,wet,weather,rain:window.__scene.getObjectByName("City rain").visible};
            });
            assert.ok(sky.hour>=16&&sky.hour<18,key+" evening light at "+s.id);
            assert.equal(sky.rain,false,key+" rain visible at "+s.id);
            assert.equal(sky.weather,"rain");
            assert.equal(sky.wet,1);
          }
          if(s.id==="gang-yacht-party"||s.id==="gang-bruna-date"){
            await page.waitForFunction(src=>window.__rehearsalScore?.currentSrc.endsWith(src)&&!window.__rehearsalScore.paused,cut.music.src,{timeout:5000});
            const dancers=await page.evaluate(()=>({
              score:window.__rehearsalScore?.paused?null:window.__rehearsalScore?.currentSrc,
              cast:[...window.__castPeople].filter(p=>p.kind==="finale"&&p.root.visible&&p.actor?.root.visible).map(p=>p.root.name),
            }));
            assert.ok(dancers.score?.endsWith(cut.music.src),"Missing stereo samba on the yacht");
            assert.equal(dancers.cast.length,8);
            for(const name of ["Léo","Bruna","Nando",gang?"Tiziu":"Valmir"])assert.ok(dancers.cast.includes(name),name+" missing from yacht");
          }
          if(s.id==="gang-tome-last"||s.id==="gang-neblina-last"){
            const marks=await page.evaluate(()=>[...window.__castPeople]
              .filter(p=>p.kind==="finale"&&p.root.visible&&p.actor?.root.visible&&p.filmImpacts)
              .map(p=>[p.root.name,p.injury?.body?.stats().wounds,p.health,!!p.ragdoll]).sort());
            assert.deepEqual(marks,s.id==="gang-tome-last"?[["Tomé",3,100,false]]:[["Neblina",1,100,false],["Tiziu",1,100,false]],s.id);
          }
          observed.push(shot);
          if(capture){
            await page.screenshot({path:join(out,`${key}-${String(index).padStart(2,"0")}-${s.id}.jpg`),quality:82,timeout:15000});
          }
        }
        checking="credits";
        await film.locator('[data-control="leave"]').click();
      }
      const credits=page.locator(".ending-credits");
      await credits.waitFor({timeout:30000});
      if(spare)assert.ok(await page.evaluate(()=>{
        // Credits suspend world rendering. Sample the first ordinary frame.
        window.__light.tick(0,window.__camera);
        return window.__scene.getObjectByName("City rain").visible;
      }),key+" forecast restored after the film");
      assert.ok(await credits.locator(".credits-title h2").innerText());
      assert.equal(await credits.locator(".credits-letter h2").textContent(),"Ao povo brasileiro");
      assert.match(await credits.locator(".credits-letter p").first().textContent(),pt?/lugar à mesa/:/room at your table/);
      const song=JSON.parse(await readFile("public/music/tracks.json","utf8")).find(t=>t.id===cut.music.id);
      const cue=credits.locator("[data-cue] p:last-child").filter({hasText:song.title});
      await cue.waitFor({state:"attached"});
      if(gang)assert.ok((await credits.locator("[data-cast]").textContent()).includes("Tiziu"));
      const roll=credits.locator(".credits-roll");
      assert.equal(await roll.locator("section").count(),5);
      for(const name of ["BitHighlander","rferrari","Instituto Pereira Passos"])
        assert.ok((await roll.textContent()).includes(name));
      assert.equal(await credits.locator(".credits-tribute section").count(),4);
      await credits.locator(".credits-reel").evaluate(el=>el.getAnimations()[0].finish());
      await credits.locator(".story-gallery figure.current").waitFor();
      await page.keyboard.press("Escape");
      const watch=page.getByRole("button",{name:pt?"Ver créditos finais":"Watch credits",exact:true});
      await watch.click();
      await cue.waitFor({state:"attached"});
      assert.equal(await page.locator(".ending-film").count(),0);
      await credits.locator("[data-skip]").click();
      await watch.waitFor();
      await page.locator(".ending-film").waitFor({state:"hidden"});
      if(gang)await page.getByRole("button",{name:pt?"Voltar ao jogo":"Back to game",exact:true}).waitFor();
      assert.deepEqual(errors,[],key+" browser errors");
      report.push({key,shots:observed});
      console.log("PASS",key,observed.length,"observations");
      await writeFile(join(out,"report.json"),JSON.stringify(report,null,2)+"\n");
    }catch(e){
      await page.screenshot({path:join(out,key+"-failed.jpg"),timeout:4000}).catch(()=>{});
      console.error(key,checking,{observed:observed.slice(-2),errors},e);
      report.push({key,checking,shots:observed,error:e.message,errors});
      await writeFile(join(out,"report.json"),JSON.stringify(report,null,2)+"\n");
      if(requested.size===1)throw e;
    }finally{await page.close();}
  }
  assert.ok(report.length);
  assert.ok(!report.some(row=>row.error),"One or more rehearsals failed");
}finally{await browser?.close();await server.close();}
