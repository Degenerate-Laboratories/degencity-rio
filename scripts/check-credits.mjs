// Run against the dev server. --offline runs against the installed production preview.
import {applyInPlace,loadManualSave} from "./qa-in-place.mjs";
import {mkdir} from "node:fs/promises";
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const base=process.argv[2];
const offline=process.argv.includes("--offline");
const out="test-results/credits";
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(offline?300000:120000);
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  const still=name=>page.screenshot({path:out+"/"+name+".jpg",type:"jpeg",quality:85});
  const url=path=>new URL(path,base).href;
  const open=path=>page.goto(url(path),{waitUntil:"domcontentloaded"});
  const play=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
    await page.locator("#entry").waitFor({state:"hidden"});
    assert.equal(await page.locator("#entry-gallery figure").count(),0,"entry gallery disposed");
  };
  if(process.argv.includes("--timed")){
    const submissions=[];
    await page.route("**/api/leaderboard",async route=>{
      const request=route.request();
      if(request.method()==="POST"){
        submissions.push(request.postDataJSON());
        await route.fulfill({status:204});return;
      }
      await route.fulfill({json:submissions});
    });
    const name=page.getByRole("textbox",{name:"Username"});
    const replay=page.getByRole("button",{name:"Replay ending"});
    for(const reload of [false,true]){
      await open("");
      await page.evaluate(async()=>{
        const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");
        const save=qaCheckpoint("ending:fetch");
        save.campaign.steps.runStart=Date.now()-720000;
        save.campaign.ending="ransom";
        save.campaign.steps.runSeconds=720;
        save.campaign.runId=crypto.randomUUID();
        localStorage.setItem("rio-save",JSON.stringify(save));
      });
      await open("");await play();
      await page.locator('.ending-film[data-state=playing] [data-control=leave]').click();
      await page.locator(".ending-credits").waitFor();
      assert.equal(await page.locator('dialog input[aria-label="Username"]').count(),0);
      assert.ok(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith("rio-completion-pending:"))));
      if(reload){await page.reload({waitUntil:"domcontentloaded"});await play();}
      else await page.keyboard.press("Escape");
      await name.waitFor();
      assert.ok(await name.evaluate(node=>node===document.activeElement));
      if(reload)await page.getByRole("button",{name:"Skip",exact:true}).click();
      else {
        await name.fill("José 1");
        await page.getByRole("button",{name:"Post my time"}).click();
        await page.getByText(/José 1/).waitFor();
        await page.getByRole("button",{name:"Back",exact:true}).click();
      }
      await replay.click();
      await page.locator('.ending-film[data-state=playing] [data-control=leave]').click();
      await page.locator(".ending-credits").waitFor();await page.keyboard.press("Escape");
      await replay.waitFor();assert.equal(await name.count(),0);
      assert.equal(submissions.length,1);
      assert.equal(submissions[0].seconds,720);
    }
    console.log("Timed credits, reload, name, mock post, skip and replay passed.");
    assert.deepEqual(errors,[]);await browser.close();process.exit(0);
  }
  if(process.argv.includes("--routes")){
    await open("");await play();
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill("ride3");
    await applyInPlace(page,()=>field.press("Enter"));
    // A dropped timeline can still return to results, without granting its unrevealed ending.
    await page.route("**/film/endings/timeline.json",r=>r.abort(),{times:1});
    await page.evaluate(()=>window.__campaign.ctx.finish("deadline"));
    await page.locator('.ending-film[data-state="error"] [data-control=leave]').click();
    await page.getByRole("dialog",{name:"End credits"}).waitFor();await page.keyboard.press("Space");
    await page.getByRole("button",{name:"Start again at dawn"}).click();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(sessionStorage.getItem("rio-qa-save")).seenEndings),[]);
    console.log("Interrupted ending returned to results and kept its art locked.");
    const seen=[];
    for(const ending of ["deadline","police","rival-kill","rival-spare","ransom"]){
      await page.waitForFunction(()=>window.__campaign && !window.__campaign.ctx.state.ending);
      await page.evaluate(id=>window.__campaign.ctx.finish(id),ending);
      const film=page.locator("dialog.ending-film");
      await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.state==="playing");
      const medium=await film.getAttribute("data-medium");
      assert.equal(medium,"world");
      await film.locator("[data-control=leave]").click();
      const credits=page.getByRole("dialog",{name:"End credits"});
      await credits.waitFor();
      if(ending==="ransom"){
        const pieces=(await(await page.request.get(url("art/story/manifest.json"))).json()).pieces;
        const eligible=pieces.filter(p=>[...seen,ending].includes(p.stage.replace(/^ending-/,"")) && p.stage.startsWith("ending-"));
        const sequence=eligible.sort((a,b)=>Number(a.stage==="ending-ransom")-Number(b.stage==="ending-ransom")||a.order-b.order).map(p=>p.id);
        await credits.evaluate(dialog=>{
          window.endingPieces=[];
          const obs=new MutationObserver(()=>{
            const picture=dialog.querySelector("figure.current");
            if(picture?.dataset.stage.startsWith("ending-") && window.endingPieces.at(-1)!==picture.dataset.piece)window.endingPieces.push(picture.dataset.piece);
          });
          obs.observe(dialog,{childList:true,subtree:true});
          dialog.addEventListener("close",()=>obs.disconnect(),{once:true});
        });
        await page.waitForFunction(last=>window.endingPieces.at(-1)===last,sequence.at(-1),{timeout:180000});
        assert.deepEqual(await page.evaluate(()=>window.endingPieces),sequence);
        await page.waitForTimeout(900);await still("last-ransom-art");await page.keyboard.press("Escape");
        console.log("Collected ending pieces in order: "+sequence.join(", ")+".");
      }else await page.keyboard.press("Space");
      await page.getByRole("button",{name:"Start again at dawn"}).click();
      seen.push(ending);
      assert.deepEqual(await page.evaluate(()=>JSON.parse(sessionStorage.getItem("rio-qa-save")).seenEndings),seen);
      console.log(ending+" ("+medium+") reached credits, returned to results and survived restart.");
    }
    assert.deepEqual(errors,[]);await browser.close();process.exit(0);
  }
  const manifest=await (await page.request.get(url("art/story/manifest.json"))).json();
  const lateSave={key:"gallery-qa",cash:400,campaign:{opening:"routes",track:"police",steps:{},flags:{travelPolice:true,compoundReached:true},minutes:80,clues:[]},seenEndings:["ransom"]};
  const current=page.locator("#entry-gallery figure.current");
  const startPieces=manifest.pieces.filter(p=>p.stage==="start");
  const requested=new Set();
  page.on("request",r=>{if(r.resourceType()==="image")requested.add(r.url());});
  if(!offline){
    await open("music/tracks.json");
    const cases=[
      [{},["start"]],
      [{prologue:{scene:"0.01"}},["start"]],
      [{prologue:{scene:"0.03"}},["start"]],
      [{prologue:{scene:"0.08"}},["start","prologue"]],
      [{campaign:{opening:"bike"}},["start","prologue","dawn"]],
      [{campaign:{opening:"routes",track:"rival",flags:{travelPolice:true,travelMoney:true}}},["start","prologue","dawn","police","money","rival"]],
      [{campaign:{opening:"routes",track:"police",steps:{raidCheckpoint:1},flags:{ridgeCommitted:true}}},["start","prologue","dawn","police"]],
      [{campaign:{opening:"routes",track:"police",steps:{raidCheckpoint:2},ending:"police"}},["start","prologue","dawn","police","compound"]],
      [{campaign:{opening:"routes",ending:"The Yacht",flags:{endingWatched:true}}},["start","prologue","dawn","police","compound","ending-police"]],
      [{seenEndings:["deadline","unknown","deadline"]},["start","ending-deadline"]],
    ];
    for(const id of ["deadline","ransom","police","rival-kill","rival-spare"]){
      const route=id==="deadline"?[]:[id==="ransom"?"money":id==="police"?"police":"rival","compound"];
      cases.push([{campaign:{opening:"routes",ending:id,flags:{endingWatched:true}}},["start","prologue","dawn",...route,"ending-"+id]]);
    }
    const actual=await page.evaluate(async saves=>{
      const {unlockedStages}=await import("/src/campaign/story-stages.ts");
      return saves.map(unlockedStages);
    },cases.map(([save])=>save));
    assert.deepEqual(actual,cases.map(([,stages])=>stages));
    console.log("Stage mapping passed for "+cases.length+" saves.");
    if(process.argv.includes("--stages")){await browser.close();process.exit(0);}
  }
  // Hold the world module on the first dev visit to check a slow connection deterministically.
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  if(!offline)await page.route("**/src/client/main.ts",async r=>{await gate;await r.continue();},{times:1});
  await open("");
  await current.waitFor();
  assert.equal(await current.getAttribute("data-stage"),"start");
  await page.waitForTimeout(1000);
  await still("fresh-entry");
  await page.emulateMedia({reducedMotion:"reduce"});
  assert.deepEqual(await current.evaluate(figure=>[figure,figure.querySelector("img")].map(el=>getComputedStyle(el).animationName)),["none","none"]);
  await page.emulateMedia({reducedMotion:"no-preference"});
  const startId=await current.getAttribute("data-piece");
  if(!offline && startPieces.length>1){
    await page.waitForFunction(id=>document.querySelector("#entry-gallery .current")?.dataset.piece!==id,startId);
    assert.equal(await current.getAttribute("data-stage"),"start");
  }
  for(const piece of manifest.pieces){
    if(piece.stage!=="start")assert.equal(requested.has(url(piece.src)),false,"fresh profile fetched "+piece.id);
  }
  release();
  await play();
  if(offline){
    // Let installation finish while the world is paused, just as it can in the player's map.
    await page.keyboard.press("m");
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{polling:500}).catch(async error=>{
      console.log("Offline install",await page.evaluate(async()=>({
        status:document.querySelector("#offline").textContent,
        registrations:(await navigator.serviceWorker.getRegistrations()).map(r=>[r.installing?.state,r.waiting?.state,r.active?.state]),
        caches:await Promise.all((await caches.keys()).map(async name=>[name,(await(await caches.open(name)).keys()).length]))
      })));
      throw error;
    });
    console.log("Offline edition installed.");
  }
  // Seed the later soft account off the game page so pagehide finishes saving the fresh one first.
  await open("music/tracks.json");
  await page.evaluate(save=>localStorage.setItem("rio-save",JSON.stringify(save)),lateSave);
  if(offline)await page.context().setOffline(true);
  const response=await open("");
  if(offline){
    assert.ok(response.fromServiceWorker());assert.equal(await page.evaluate(()=>navigator.onLine),false);
    const reloaded=await page.reload({waitUntil:"domcontentloaded"});assert.ok(reloaded.fromServiceWorker());
  }
  const lateStages=["start","prologue","dawn","police","compound","ending-ransom"];
  const newest=lateStages.filter(stage=>manifest.pieces.some(p=>p.stage===stage)).at(-1);
  await current.waitFor();assert.equal(await current.getAttribute("data-stage"),newest);
  await page.waitForTimeout(1100);
  await still(offline?"offline-reload":"later-entry");
  const available=manifest.pieces.filter(p=>lateStages.includes(p.stage));
  assert.ok(available.length>startPieces.length,"the later save grows the gallery");
  console.log("Fresh save: "+startPieces.length+" pieces. Later save: "+available.length+" pieces, newest stage "+newest+".");
  await play();
  await page.waitForFunction(()=>window.__campaign?.ctx.state.track==="police");
  await still(offline?"offline-play":"later-play");
  if(offline){
    const cue=await page.evaluate(async()=>{
      const r=await fetch("./music/end-credits.ogg",{headers:{Range:"bytes=0-127"}});
      return [r.status,(await r.arrayBuffer()).byteLength];
    });
    assert.deepEqual(cue,[206,128]);
    console.log("Installed edition reloaded and resumed the police save offline. Credits audio range served.");
    const preview=await open("?ending=ransom&shot=ransom-home");
    assert.ok(preview.fromServiceWorker());await play();
    await page.locator('.ending-film[data-state="playing"][data-medium="world"][data-scene="ransom-home"]').waitFor();
    await page.getByRole("dialog",{name:"End credits"}).waitFor();
    const slides=page.getByRole("dialog",{name:"Story artwork"});
    await slides.locator("figure.current img").waitFor();
    await slides.getByRole("button",{name:"Skip slideshow"}).click();
    await page.getByRole("button",{name:"Replay ending"}).waitFor();
    assert.ok(await page.evaluate(()=>!navigator.onLine && JSON.parse(sessionStorage.getItem("rio-location-visit")).seenEndings.includes("ransom")));
    console.log("Offline ransom balcony reached credits, artwork and results. Watched ending saved.");
  }else{
    await page.locator("#map-button").click();
    await page.locator("#saves-tab").click();await page.locator("#save-game").click();
    await page.keyboard.press("Escape");
    const origin=await page.evaluate(()=>{const {x,z}=window.__campaign.ctx.player;return {x,z};});
    async function checkTransfer(action,name){
      await page.evaluate(()=>{
        const fetch=window.fetch;
        let release;
        const held=new Promise(resolve=>{release=resolve;});
        window.fetch=async(input,init)=>{
          const path=input instanceof Request?input.url:String(input);
          if(/\/data\/blocks\/[^/]+\.json(?:\?.*)?$/.test(path))await held;
          return fetch(input,init);
        };
        window.releaseGalleryCheck=()=>{window.fetch=fetch;release();delete window.releaseGalleryCheck;};
      });
      try{
        await action();
        const cover=page.locator("#arrival-loading figure.current");
        // A checkpoint can land back in a tile still resident from the outward trip.
        if(name==="checkpoint"&&await page.locator("#arrival-loading").isHidden()){
          await page.waitForFunction(from=>{
            const p=window.__campaign.ctx.player;
            return Math.hypot(from.x-p.x,from.z-p.z)<10;
          },origin,{timeout:5000});
          assert.equal(await cover.count(),0);
          return;
        }
        await cover.waitFor({timeout:15000});
        assert.equal(await cover.getAttribute("data-stage"),newest);
        await page.waitForTimeout(900);await still(name);
      }finally{await page.evaluate(()=>window.releaseGalleryCheck());}
      await page.waitForFunction(()=>document.querySelector("#arrival-loading").hidden);
      assert.equal(await page.locator("#arrival-loading figure").count(),0);
    }
    // A normal campaign hides the fast-travel controls. Exercise the same drop-off directly.
    await checkTransfer(()=>page.evaluate(()=>{
      const c=window.__campaign,stop=c.travelStops().find(place=>/DOPA/i.test(place.name));
      if(!stop||!c.fastTravel(stop))throw Error("Missing DOPA stop");
    }),"fast-travel");
    await page.locator("#map-button").click();
    await page.locator("#saves-tab").click();await page.locator("#load-game").click();
    await loadManualSave(page);
    await page.locator("#map-button").click();
    await page.locator("#game-tab").click();
    const wipe=page.locator("#new-game");
    await wipe.click();
    await Promise.all([page.waitForEvent("domcontentloaded"),wipe.click()]);
    await current.waitFor();
    const kept=await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-save")));
    assert.equal(kept.campaign,undefined);assert.deepEqual(kept.seenEndings,["ransom"]);
    console.log("Fast travel cleared the gallery. Manual load stayed on the same canvas with no cover. New Game kept the seen ending.");
    // Play the last camera of the world-staged police preview through the real results menu.
    await open("?ending=police&shot=police-last");
    await play();
    const film=page.locator("dialog.ending-film");
    await film.waitFor();
    await page.evaluate(()=>{window.creditAudio=[];const original=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){if(this.src.endsWith("/end-credits.ogg"))window.creditAudio.push(this);return original.call(this);};
    });
    await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.scene==="police-last");
    await page.waitForFunction(()=>{
      const film=document.querySelector(".ending-film");
      return film?.dataset.medium==="world" && Number(film.querySelector(".ef-fade").style.opacity)<.1
        && document.querySelector("#shot-loading").hidden;
    });
    await still("police-final-hold");
    const credits=page.getByRole("dialog",{name:"End credits"});
    await credits.waitFor();
    await page.waitForTimeout(1800);await still("end-credits");
    assert.ok(await credits.getByRole("heading",{name:"The police",exact:true}).isVisible());
    const reel=credits.locator(".credits-reel");
    await credits.getByRole("button",{name:"Pause credits"}).click();
    assert.equal(await reel.evaluate(d=>d.getAnimations()[0].playState),"paused");
    await credits.getByRole("button",{name:"Resume credits"}).click();
    for(const name of ["BitHighlander","rferrari"])assert.ok((await credits.locator(".credits-roll").textContent()).includes(name));
    for(const [selector,name] of [[".credits-roll section:nth-child(2)","roll"],[".credits-letter","dedication"],[".credits-end","fim"]]){
      await reel.evaluate((node,selector)=>{
        const a=node.getAnimations()[0],target=node.querySelector(selector);
        const centre=target.getBoundingClientRect().top-node.getBoundingClientRect().top+target.offsetHeight/2;
        a.currentTime=a.effect.getTiming().duration*(centre-node.parentElement.clientHeight/2)/node.offsetHeight;
      },selector);
      await page.waitForTimeout(700);await still(name);
    }
    assert.equal(await credits.locator("[data-cue] p:last-child").textContent(),"“Do outro lado da grade”");
    await reel.evaluate(node=>node.getAnimations()[0].finish());
    const slides=page.getByRole("dialog",{name:"Story artwork"});
    await slides.waitFor();
    const shown=slides.locator("figure.current");
    await shown.waitFor();
    await page.waitForFunction(()=>window.creditAudio?.some(a=>!a.paused&&a.currentTime>.15));
    await page.waitForTimeout(800);await still("ending-gallery");
    const slidesSeen=[];
    const until=Date.now()+180000;
    while(await slides.count()){
      assert.ok(Date.now()<until,"slideshow did not return to the end screen");
      const id=await shown.getAttribute("data-piece",{timeout:700}).catch(()=>null);
      if(id&&slidesSeen.at(-1)!==id){
        slidesSeen.push(id);
        if(manifest.pieces.some(p=>p.id===id && p.stage==="ending-police")){
          await page.waitForTimeout(900);await still("ending-police-art");
        }
      }
      await page.waitForTimeout(250);
    }
    const expected=manifest.pieces.filter(p=>["start","prologue","dawn","police","compound","ending-police"].includes(p.stage))
      .sort((a,b)=>Number(a.stage==="ending-police")-Number(b.stage==="ending-police")||a.order-b.order).map(p=>p.id);
    assert.deepEqual(slidesSeen,expected);
    await page.getByRole("button",{name:"Replay ending"}).waitFor();await still("end-screen");
    const watched=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("rio-location-visit")));
    assert.ok(watched.seenEndings.includes("police"));
    console.log("World ending → credits → "+slidesSeen.length+" pieces → results. Sound played and ending saved.");
    // Enter the ransom preview through Play, then exercise replay and both skip keys.
    await open("?ending=ransom");await play();
    for(const key of ["Space","Escape"]){
      await page.locator(".ending-film [data-control=leave]").click();
      await page.getByRole("dialog",{name:"End credits"}).waitFor();
      await page.keyboard.press(key);
      const replay=page.getByRole("button",{name:"Replay ending"});await replay.waitFor();
      if(key==="Space")await replay.click();
    }
    console.log("World ransom preview, replay, Space and Escape passed.");
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
