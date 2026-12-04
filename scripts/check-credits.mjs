// Run against the dev server. --offline runs against the installed production preview.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const base=process.argv[2];
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  await page.goto(new URL("music/tracks.json",base).href);
  const cases=[
    [{},["start"]],
    [{prologue:{scene:"0.03"}},["start","prologue"]],
    [{campaign:{opening:"bike"}},["start","prologue","dawn"]],
    [{campaign:{opening:"routes",track:"rival",flags:{travelPolice:true,travelMoney:true}}},["start","prologue","dawn","police","money","rival"]],
    [{campaign:{opening:"routes",track:"police",steps:{raidCheckpoint:1},flags:{ridgeCommitted:true}}},["start","prologue","dawn","police"]],
    [{campaign:{opening:"routes",track:"police",steps:{raidCheckpoint:2},ending:"police"}},["start","prologue","dawn","police","compound"]],
    [{seenEndings:["deadline","unknown","deadline"]},["start","ending-deadline"]],
  ];
  for(const id of ["deadline","ransom","police","rival-kill","rival-spare"]){
    cases.push([{campaign:{opening:"routes",ending:id,flags:{endingWatched:true}}},["start","prologue","dawn","ending-"+id]]);
  }
  const actual=await page.evaluate(async saves=>{
    const {unlockedStages}=await import("/src/campaign/story-stages.ts");
    return saves.map(unlockedStages);
  },cases.map(([save])=>save));
  assert.deepEqual(actual,cases.map(([,stages])=>stages));
  console.log("Stage mapping passed for "+cases.length+" saves.");
} finally {await browser.close();}
