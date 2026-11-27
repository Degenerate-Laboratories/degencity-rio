// Run against the local Vite server. Exercise the same loader and clips as a sidewalk slot.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
const base=process.argv[2] || "http://127.0.0.1:5173/";
const browser=await chromium.launch({channel:"chrome",args:["--mute-audio"]});
try {
  const page=await browser.newPage();
  const url=new URL("/cast-check.html",base);
  await page.route(url.href,route=>route.fulfill({contentType:"text/html",body:"<!doctype html><title>Street cast check</title>"}));
  await page.goto(url.href);
  const result=await page.evaluate(async()=>{
    const {loadStreetActor}=await import("/src/client/street-actor.ts");
    const roster=await (await fetch("/src/client/assets/crowd/roster.json")).json();
    const checked=[];
    async function check(id) {
      const actor=await loadStreetActor(id,new AbortController().signal);
      const bones=new Set();
      actor.root.traverse(mesh=>{if(mesh.isSkinnedMesh)mesh.skeleton.bones.forEach(b=>bones.add(b));});
      try {
        for(const gait of ["idle","walk","jog"]) {
          actor.play(gait,1);actor.update(.22);
          const before=[...bones].map(b=>b.quaternion.clone());
          actor.update(gait==="idle"?1.24:.17);
          if(![...bones].some((b,i)=>b.quaternion.angleTo(before[i])>.01))throw Error(id+" missing "+gait+" motion");
        }
        checked.push(id);
      } finally {actor.dispose();}
    }
    for(let i=0;i<roster.length;i+=2)await Promise.all(roster.slice(i,i+2).map(row=>check(row.id)));
    const stop=new AbortController();stop.abort();
    let cancelled=false;
    try {await loadStreetActor("leo",stop.signal);}catch(error){cancelled=error.name==="AbortError";}
    return {checked:checked.sort(),cancelled};
  });
  assert.equal(result.checked.length,43);assert.equal(new Set(result.checked).size,43);assert(result.cancelled);
  await page.route(/\/leo\.rioped(?:\?|$)/,route=>route.fulfill({body:Buffer.from("truncated cast asset")}));
  result.corruptRejected=await page.evaluate(async()=>{
    const {loadStreetActor}=await import("/src/client/street-actor.ts");
    try{const actor=await loadStreetActor("leo",new AbortController().signal);actor.dispose();return false;}
    catch{return true;}
  });
  assert(result.corruptRejected);
  console.log(JSON.stringify(result));
} finally {await browser.close();}
