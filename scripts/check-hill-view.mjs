// Test on the local development server, with an isolated campaign save.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const url=new URL(process.argv[2]??"http://127.0.0.1:4199/");
assert(["127.0.0.1","localhost"].includes(url.hostname));
url.searchParams.set("review","police:yard");
url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(120000);
  await page.routeWebSocket("**/*",()=>{});
  await page.goto(url.href);await page.waitForURL(u=>!u.searchParams.has("review"));
  await page.locator("#view[data-ready=true]").waitFor();await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.heardOnPad&&!__campaign.ctx.scenePending);
  const data=await page.evaluate(async()=>{
    const {compoundGuide}=await import("/src/campaign/compound-guide.ts");
    const {showRidge}=await import("/src/campaign/compound.ts");
    const {landing,bedroomStair}=await import("/src/campaign/raid-checkpoint.ts");
    const {eastApproach}=await import("/src/world/coruja-site.ts");
    const {eastGate,mark}=await import("/src/campaign/coruja-set.ts");
    const {photoPlace}=await import("/src/campaign/pool-photo.ts");
    const {motorPoolRoute}=await import("/src/campaign/police-world.ts");
    const {convoyView}=await import("/src/campaign/convoy-view.ts");
    const c=__campaign.ctx,g=c.ground,set=showRidge(__scene),path=motorPoolRoute();
    const sample=(name,route)=>{
      const blocked=[],steps=[];
      let count=0,worst=0;
      for(let i=1;i<route.length;i++){
        const [ax,az]=route[i-1],[bx,bz]=route[i];
        const n=Math.ceil(Math.hypot(bx-ax,bz-az)/.065);
        let last=g(ax,az);
        for(let j=0;j<=n;j++){
          const x=ax+(bx-ax)*j/n,z=az+(bz-az)*j/n,y=g(x,z),dy=Math.abs(y-last);
          last=y;count++;
          if(set.blocks(x,z,.29)||!__region.canMove(x,z,.29))blocked.push([x,z]);
          if(dy>.55)steps.push([x,z,dy]);
          worst=Math.max(worst,dy);
        }
      }
      return {name,count,worst,blocked:blocked.slice(0,3),steps:steps.slice(0,3)};
    };
    const escort=compoundGuide(landing,bedroomStair);
    const routed=JSON.stringify(__jobs.route)===JSON.stringify(escort);
    const walks=[sample("escort",escort),sample("suite",compoundGuide(bedroomStair,photoPlace)),
      sample("west",compoundGuide(mark(-29,20,"west"),photoPlace))];
    set.openDoors(true,true,false,false,true);
    walks.push(sample("east",compoundGuide(eastApproach,eastGate)));
    const jump=(sample)=>{
      let prev,max=0;
      for(let m=160;m<path.gate-45;m+=.25){
        const p=sample(path,m-30,g,2);
        if(prev)max=Math.max(max,Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z));
        prev=p;
      }
      return max;
    };
    const old=jump((path,m,g)=>{
      const p=path.at(m),x=p.x+2*Math.cos(p.yaw),z=p.z-2*Math.sin(p.yaw);
      return {x,y:g(x,z),z};
    });
    return {walks,routed,old,smoothed:jump(convoyView)};
  });
  console.log(JSON.stringify(data,null,2));
  assert(data.routed);
  for(const w of data.walks){assert(w.count>100);assert.deepEqual(w.blocked,[]);assert.deepEqual(w.steps,[]);}
  assert(data.smoothed<.55&&data.smoothed<data.old);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
