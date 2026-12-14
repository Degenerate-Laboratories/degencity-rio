// make check-coruja-transit PORT=4502 [OUT=artifacts/coruja-map/check]
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4502",out="artifacts/coruja-map/check"]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.text().startsWith("Transit "))console.log(m.text());});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  async function code(value){
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    // Tile streaming can consume the QA chord's one-second input window.
    for(let i=0;i<3&&!await field.isVisible();i++){
      await page.locator("#view").focus();
      await page.keyboard.type("/x");
    }
    await field.fill(value);await field.press("Enter");await field.waitFor({state:"hidden"});
  }
  await page.routeWebSocket(/ws:\/\/127\.0\.0\.1.*[?]token=/,()=>{});
  await page.goto(base);await play();
  await applyInPlace(page,()=>code("hill1"));
  await page.waitForFunction(()=>window.__campaign?.objective());
  await code("godmode");
  for(const driving of process.env.ARRIVALS_ONLY?[]:[true,false]){
    const result=await page.evaluate(async driving=>{
      const {gateBell}=await import("/src/world/coruja-site.ts");
      const {stationKerb,stationPath,stationLanding,stationBoarding}=await import("/src/world/praia-vermelha.ts");
      const {baseStationHeight,cableSpans}=await import("/src/world/bondinho.ts");
      const point=([x,z])=>({x,z}),r=__region;
      const route=r.route(point(gateBell),point(stationBoarding));
      if(!route.length||Math.hypot(route[0][0]-gateBell[0],route[0][1]-gateBell[1])>.2||
        Math.hypot(route.at(-1)[0]-stationKerb[0],route.at(-1)[1]-stationKerb[1])>.2)throw Error("Missing gate to station road connection");
      if(r.route(point(stationKerb),point(gateBell)).length<2)throw Error("Missing return drive");
      if(!driving)route.push(stationPath,stationLanding,stationBoarding);
      // Metres along the centreline give the city car a steering target through short OSM segments.
      const chain=[0];
      for(let i=1;i<route.length;i++)chain.push(chain[i-1]+Math.hypot(route[i][0]-route[i-1][0],route[i][1]-route[i-1][1]));
      const end=chain.at(-1),yaw=Math.atan2(route[1][0]-route[0][0],route[0][1]-route[1][1]);
      const spawn={...point(gateBell),yaw},c=__controller;
      // Keep the test repeatable. A stopped taxi on the centreline can pin the
      // scripted driver. The live car, wheels, road surfaces and walls stay active.
      const trafficBlocks=__traffic.blocks,trafficNear=__traffic.near;
      __traffic.blocks=()=>false;__traffic.near=()=>[];
      __traffic.group.visible=false;
      __campaign.ctx.state.flags.ridgeWarned=true;
      __campaign.ctx.travel(spawn,yaw);
      if(driving){c.reset(spawn,spawn);c.ride();}
      const keys=new Set();
      function key(code,on){
        if(keys.has(code)===on)return;
        window.dispatchEvent(new KeyboardEvent(on?"keydown":"keyup",{code,bubbles:true,cancelable:true}));
        if(on)keys.add(code);else keys.delete(code);
      }
      const streets=new Set(),places=new Set();
      let segment=0,metres=0,bestMetres=0,idle=0,logAt=500;
      function target(ahead){
        const at=Math.min(end,metres+ahead);
        let i=segment;while(i<route.length-2&&chain[i+1]<at)i++;
        const f=(at-chain[i])/(chain[i+1]-chain[i]||1);
        return route[i].map((v,j)=>v+(route[i+1][j]-v)*f);
      }
      try{
        while(metres<end-.9){
          for(let batch=0;batch<25;batch++){
            const {x,z,heading,speedKmh}=c.state;
            let off=Infinity;
            const stop=Math.min(segment+8,route.length-1);
            for(let i=segment;i<stop;i++){
              const [ax,az]=route[i],[bx,bz]=route[i+1],dx=bx-ax,dz=bz-az;
              const f=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
              const d=Math.hypot(x-ax-f*dx,z-az-f*dz);
              if(d<off){off=d;metres=chain[i]+f*(chain[i+1]-chain[i]);segment=i;}
            }
            if(metres>=end-.9)break;
            const [tx,tz]=target(driving?5.5:1.4);
            const angle=Math.atan2(tx-x,z-tz)-heading;
            const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
            if(driving){
              const speed=end-metres<22?7:Math.abs(turn)>.3?11:27;
              c.update(.08,{steer:Math.max(-1,Math.min(1,turn*1.9)),throttle:speedKmh<speed?.46:0,
                brake:speedKmh>speed+1?.35:0,handbrake:0,nos:0});
            }else{
              key("ArrowRight",turn>.045);key("ArrowLeft",turn<-.045);
              key("KeyW",Math.abs(turn)<1.3);key("ShiftLeft",true);
              c.update(.05);
            }
            if(metres>bestMetres+.5){bestMetres=metres;idle=0;}else idle+=driving?.08:.05;
            if(idle>8||off>9)throw Error(`${driving?"drive":"walk"} stopped at ${metres.toFixed(1)} m, ${x.toFixed(1)},${z.toFixed(1)}, ${r.roadName(x,z)} (offset ${off.toFixed(1)})`);
          }
          if(metres>logAt){console.log("Transit "+Math.round(metres)+" m · "+r.roadName(c.state.x,c.state.z));logAt+=500;}
          await new Promise(requestAnimationFrame);
          streets.add(document.querySelector("#street").textContent);
          places.add(document.querySelector("#place").textContent);
        }
        if(driving){
          for(let i=0;i<60&&c.state.speedKmh>1;i++)c.update(.08,{steer:0,throttle:0,brake:1,handbrake:1,nos:0});
          if(!c.state.canExit)throw Error("Unable to park and exit at the station kerb");
        }
      }finally{__traffic.group.visible=true;__traffic.blocks=trafficBlocks;__traffic.near=trafficNear;for(const code of keys)key(code,false);}
      if(!driving){
        const {x,z}=c.state,base=cableSpans.find(span=>span.id==="way/29189291");
        const deck=base.stationDeck(x,z);
        if(deck===undefined||Math.abs(c.footHeight-deck)>.17)throw Error("Did not walk onto the rebuilt platform");
        const {Raycaster,Vector3}=await import("/node_modules/three/build/three.core.js");
        const tiles=__scene.getObjectByName("Bondinho · Praia Vermelha · boarding aprons");
        const ray=new Raycaster(new Vector3(x,deck+.3,z),new Vector3(0,-1,0),0,.6);
        if(!ray.intersectObject(tiles,false).some(hit=>Math.abs(hit.point.y-deck)<.02))
          throw Error("Missing visible boarding floor under the player");
        // Sample the route up the steps, across the seam, and onto the island.
        for(const [start,end] of [[stationPath,stationLanding],[stationLanding,stationBoarding]]){
          let previous=baseStationHeight(...start);
          for(let i=1;i<=100;i++){
            const y=baseStationHeight(start[0]+(end[0]-start[0])*i/100,start[1]+(end[1]-start[1])*i/100);
            if(y===undefined||previous===undefined||Math.abs(y-previous)>.18)throw Error(`Station approach height changed from ${previous} to ${y} at sample ${i} from ${start}`);
            previous=y;
          }
        }
      }
      return {metres:Math.round(metres),place:document.querySelector("#place").textContent,
        pasteur:streets.has("Avenida Pasteur"),princesa:streets.has("Avenida Princesa Isabel"),urca:places.has("Urca")};
    },driving);
    console.log(driving?"Drive":"Walk",result);
    assert.match(result.place,/Praia Vermelha/);
    assert.ok(result.pasteur&&result.princesa&&result.urca,"Missing mapped street or bairro on the HUD");
    await page.screenshot({path:out+(driving?"/kerb.jpg":"/deck.jpg")});
    if(driving){
      assert.ok(await page.evaluate(()=>__controller.dismount()),"Could not get out at the entrance");
      await page.evaluate(async()=>{
        const {stationKerb:[x,z],stationLanding}=await import("/src/world/praia-vermelha.ts");
        __campaign.ctx.travel({x,z},Math.atan2(stationLanding[0]-x,z-stationLanding[1]));
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      });
      await page.screenshot({path:out+"/station-entrance.jpg"});
    }
  }
  async function ground(label,at){
    await page.waitForFunction(([x,z])=>Math.hypot(__controller.state.x-x,__controller.state.z-z)<.6,at);
    await page.waitForFunction(()=>{const {x,z}=__controller.state,r=__region;return r.solidTiles.has(Math.floor(x/r.cellSize)+"_"+Math.floor(z/r.cellSize));});
    const result=await page.evaluate(async()=>{
      const {Raycaster,Vector3}=await import("/node_modules/three/build/three.core.js");
      const {x,z,mode}=__controller.state,y=__groundHeight(x,z);
      const cast=new Raycaster(new Vector3(x,y+.4,z),new Vector3(0,-1,0),0,.85),meshes=[];
      __scene.traverseVisible(o=>{
        if(!o.isMesh)return;
        const ground=/Graded ground|Continuous asphalt|Sidewalk|Babilônia shared asphalt|Stair flights/.test(o.name);
        if(ground||o.parent?.name==="Alto da Coruja")meshes.push(o);
      });
      const hits=cast.intersectObjects(meshes,false);
      return {x,z,mode,y,feet:__controller.footHeight,offset:Math.min(...hits.map(h=>Math.abs(h.point.y-y))),
        blocked:__carBlocked(x,z,.29),roof:__region.flightFloor(x,z)};
    });
    assert.equal(result.mode,"foot",label);
    assert.equal(result.blocked,false,label+" body intersects collision");
    assert.ok(Math.abs(result.feet-result.y)<.17,label+" feet above or below ground: "+JSON.stringify(result));
    assert.ok(result.roof<=result.y+.2,label+" inside a mapped building");
    assert.ok(result.offset<.17,label+" missing rendered floor: "+JSON.stringify(result));
    console.log(label+" · floor "+result.y.toFixed(2)+" m, mesh error "+result.offset.toFixed(2)+" m");
  }
  async function walkStraight(z,sign){
    await page.locator("#view").focus();
    await page.keyboard.down("w");
    try{
      const reached=await page.evaluate(async({z,sign})=>{
        const c=__controller;
        for(let i=0;i<600&&sign*(c.state.z-z)<0;i++){
          c.update(.06);
          if(i%10===0)await new Promise(requestAnimationFrame);
        }
        return {x:c.state.x,z:c.state.z,heading:c.state.heading};
      },{z,sign});
      assert.ok(sign*(reached.z-z)>=0,"walk to "+z+" stopped at "+JSON.stringify(reached));
    }finally{await page.keyboard.up("w");}
  }
  const bell=[1048,5026.2],east=[1118,4993.2];
  for(const [name,at] of [["hill1",[1048,5037.2]],["police:yard",[1103,4984]],["cop6",bell],["gang5",east],["pay4",bell],["pay5",bell],["end1",[1077,4982]]]){
    if(name==="police:yard"){
      await page.locator("#map-button").click();
      await page.locator("#saves-tab").click();await page.locator("#load-game").click();
      await page.locator("details.test-starts summary").click();
      await page.getByRole("button",{name:"Police · helipad landing"}).click();
    }else await code(name);
    if(name==="cop6"){
      await page.waitForFunction(()=>__campaign.ctx.state.flags.convoyRiding && __campaign.ctx.state.flags.gateCrushed);
      await page.screenshot({path:out+"/cop6-gate.jpg"});
      continue;
    }
    await ground(name,at);
    if(name==="hill1"){
      await code("ultra fast travel");await page.waitForFunction(()=>document.querySelector("#hint")?.textContent.includes("Skip travel"));await page.locator("#view").focus();await page.keyboard.press("Space");await ground("hill1 Space",bell);
    }
    if(name==="police:yard"){
      assert.ok(await page.evaluate(()=>__campaign.ctx.state.flags.ridgeFront));
      await page.waitForFunction(()=>!__campaign.ctx.scenePending);
      await page.evaluate(([x,z])=>__campaign.ctx.travel({x,z,name:"West stair approach"},0),bell);
      await walkStraight(4992.8,-1);
      await page.screenshot({path:out+"/west-stair.jpg"});
    }
    if(name==="gang5"){
      const recovered=await page.evaluate(async()=>{
        const {readCampaign}=await import("/src/campaign/save.ts");
        const s=readCampaign({opening:"routes",lastPlace:{x:1134,z:5005,yaw:0},bikePlace:{x:1132.5,z:5006.6,yaw:0}});
        return [s.lastPlace.x,s.lastPlace.z,s.bikePlace.x,s.bikePlace.z];
      });
      assert.deepEqual(recovered,[east[0],east[1],east[0]+2.8,east[1]]);
      await page.screenshot({path:out+"/gang5.jpg"});
      await page.reload();await play();await ground("gang5 reload",east);
      await walkStraight(5001,1);
      await page.screenshot({path:out+"/east-landing.jpg"});
    }
    if(name==="end1"){
      await page.locator('.ending-film[data-medium="world"][data-scene="police-crossing"]').waitFor();
      await page.locator("#shot-loading").waitFor({state:"hidden"});
      await page.screenshot({path:out+"/end1.jpg"});
    }
  }
  assert.deepEqual(errors,[]);
  console.log("Coruja transit and campaign arrivals passed.");
}finally{await browser.close();}
