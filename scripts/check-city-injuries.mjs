import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "@playwright/test";
const base=new URL(process.argv[2]||"http://127.0.0.1:5195/");base.searchParams.set("freeroam","1");
const gl=process.argv.includes("--gl");if(gl)base.searchParams.set("renderer","webgl2");
const all=JSON.parse(await readFile(new URL("../src/client/assets/crowd/roster.json",import.meta.url)));
const ids=process.argv.includes("--all")?all.map(r=>r.id):["leo","ambulance-1","beach-grandma","serginho"];
const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--mute-audio"]});
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  page.on("console",m=>{if(m.type()==="error")console.error(m.text().slice(0,400));});
  await page.goto(base.href);await page.locator("#play").click();await page.locator("#hud").waitFor({timeout:120000});
  await page.waitForFunction(()=>[...window.__castPeople].some(p=>p.actor));
  for(const id of ids){
    const result=await page.evaluate(async id=>{
      const scene=window.__camera.parent,people=window.__castPeople,game=window.__injuries;
      const Actor=[...people][0].constructor;
      const person=new Actor(id,"cast check",scene);
      const camera=window.__camera;
      const pos=camera.getWorldDirection(camera.position.clone()).multiplyScalar(3.2).add(camera.position);
      person.root.position.set(pos.x,window.__groundHeight(pos.x,pos.z,camera.position.y),pos.z);
      person.root.rotation.y=Math.atan2(camera.position.x-pos.x,camera.position.z-pos.z);person.forced=true;
      const tick=()=>new Promise(r=>requestAnimationFrame(r));
      try{
        const until=performance.now()+15000;
        while(!person.actor && performance.now()<until)await tick();
        if(!person.actor)throw Error("No detailed actor for "+id);
        await tick();
        const chest=person.actor.bone("chest").getWorldPosition(pos.clone());
        chest.lerp(person.actor.bone("neck").getWorldPosition(pos.clone()),.45);
        const dir=chest.clone().sub(camera.position).normalize();
        game.hit(person,chest,dir,220,true);
        let emitting=0;
        for(let i=0;i<(id==="leo"?100:18);i++){
          await tick();emitting=Math.max(emitting,game.fx.streams.bodies().size);
        }
        const body=person.injury.body,s=body.stats();
        const effects={emitting,parcels:game.fx.active};
        if(id==="leo"){
          effects.pool=game.fx.film.stats();
          const piece=[...person.injury.pieces.values()][0];
          effects.pieceMoved=piece && piece.frame.position.distanceTo(chest);
        }
        return {id,...s,...effects};
      }finally{person.dispose();}
    },id);
    console.log(JSON.stringify(result));
    if(id==="leo"){
      assert(result.pool.wetCells>0 && result.pool.volume>0 && result.pieceMoved>.1,JSON.stringify(result));
    }
    assert(result.wounds>0 && result.cuts>0 && result.organs>0 && result.blood<1 && result.emitting>0,id);
  }
  await page.keyboard.press("m");await page.locator("#game-tab").click();await page.locator("#restart").click();assert.equal(await page.evaluate(()=>window.__injuries.stats().length),0);
  assert.equal(await page.evaluate(()=>window.__injuries.fx.film.stats().wetCells),0);
  await page.waitForFunction(()=>[...window.__castPeople].some(p=>p.kind==="player" && p.visible && p.hideBody));
  assert(await page.evaluate(()=>{
    const player=[...window.__castPeople].find(p=>p.kind==="player");
    return !player.actor && !player.wantsRig;
  }),"the unhurt player needs no first-person rig");
  await page.evaluate(()=>window.__heat.hurt(30));
  await page.waitForFunction(()=>window.__injuries.stats().some(s=>s.kind==="player" && s.wounds && s.blood<1));
  assert(await page.evaluate(()=>{
    const player=[...window.__castPeople].find(p=>p.kind==="player");
    return player.actor && !player.actor.root.visible && player.injury.body.anatomy.every(part=>
      !part.mesh.visible && !part.geometry.hasAttribute("skinWeight"));
  }),"first-person damage tracks the body without drawing or fitting hidden meshes");
  await page.evaluate(()=>window.__heat.hurt(200));
  await page.waitForFunction(()=>[...window.__castPeople].some(p=>p.kind==="player" && p.actor?.root.visible && p.ragdoll && p.ped.parts.length>1));
  await page.waitForFunction(()=>window.__heat.health===100 && window.__injuries.stats().length===0);
  assert.deepEqual(errors,[]);console.log("passed "+ids.length+" cast injuries and restart");
}finally{await browser.close();}
