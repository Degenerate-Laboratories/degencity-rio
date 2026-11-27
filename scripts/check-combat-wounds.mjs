// Wound harness for the combat court on real WebGPU: shared measurement helpers plus one section per work package.
// usage: node scripts/check-combat-wounds.mjs [--wp 0] [--cast davi|lia] [--base http://127.0.0.1:5173]
// Captures and result.json go to $RIO_CAPTURES/wp<N> (default artifacts/combat-wounds/wp<N>).
// --wp 0: impact cost, frame/GPU with 1 and every opponent, pipelines, chest crops, and the bind-space gate.
// --wp 1: red particle colour before Play, a spray crop with no white specks, falling bleed drops, no new pipelines.
// --wp 2: shader holes, cavity and running skin blood: crops, grades, independence, impact cost, pipelines, sever, shadow,
//         the back-face gate, Enter, and GPU time with every opponent at 32 sites.
// --wp 4: exposed anatomy: containment with no site, an open torso (bone, red, interior toggle), registration of every
//         segment at idle, aim, crouch and after a ragdoll, draw calls/triangles/GPU with every opponent's torso open,
//         a full sever, Enter, pipelines, and a capture next to the workshop's target look.
// --wp 5: blood streams: colour before Play, parcels from a deep torso hit, falling parcels, a crop below the wound,
//         outlets that follow a ragdoll and a cut, effects update time with every opponent bleeding, pipelines, Enter.
// --wp 6: floor pooling: film patches before Play, wet cells and a floor crop after a deep bleed, volume over 2 s of
//         spreading, pools under a settled ragdoll and under sever stumps, film CPU with every opponent and every patch,
//         lending the oldest dry patch, Enter, pipelines. Every patch is a quad of one mesh: the film is one draw.
// --wp 5b: blood against the court: stream colour and brightness against the skin blood beside it (front captures at
//         250, 600 and 1500 ms, with three-quarter and side captures for review), blood stopped by the (4.6, -4.5) cover
//         wall with splats on its near face, a strand chain from a forearm sever, the cut piece bleeding out, pressed
//         outlets seeping and stopping, a lent pool left as dried blood over its own footprint, a body taking the spare
//         patch, effects and film time with every opponent bleeding, Enter, pipelines.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const arg=(name,fallback)=>{const i=process.argv.indexOf(`--${name}`);return i>0?process.argv[i+1]:fallback;};
const wpArg=String(arg('wp',0)),wp=/^\d+$/.test(wpArg)?Number(wpArg):wpArg, base=arg('base','http://127.0.0.1:5173');
const casts=arg('cast',process.env.RIO_CAST)?[arg('cast',process.env.RIO_CAST)]:['davi','lia'];
const output=`${process.env.RIO_CAPTURES??'artifacts/combat-wounds'}/wp${wp}`;
await mkdir(output,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

// In-page helpers, installed once __gym exists (before Play) so the pipeline counter sees Play.
function install() {
 const g=window.__gym,backend=g.renderer.backend,h=window.__wh={created:0,impacts:[],crops:{}};
 const create=backend.createRenderPipeline.bind(backend);
 // Covers the sync and async paths: both go through the backend's createRenderPipeline.
 h.labels=[];
 backend.createRenderPipeline=(...a)=>{h.created++;const o=a[0]?.object;h.labels.push(`${o?.name||o?.type}|${a[0]?.material?.name||a[0]?.material?.type}|${o?.parent?.name??''}`);return create(...a);};
 h.pipelines=()=>h.created;
 h.project=v=>{
  const p=g.camera.position.clone().set(v.x,v.y,v.z).project(g.camera),r=g.renderer.domElement.getBoundingClientRect();
  return {x:r.x+(p.x+1)*r.width/2,y:r.y+(1-p.y)*r.height/2,z:p.z};
 };
 h.timeImpact=()=>g.opponents.forEach((o,actor)=>{
  const d=o.destruction;if(!d||d.timed)return;const impact=d.impact.bind(d);d.timed=true;
  // `opened`: the call added a rendered wound (stats() is read outside the timed span).
  d.impact=(...a)=>{const w=d.stats().wounds,t=performance.now(),r=impact(...a),ms=performance.now()-t;
   h.impacts.push({actor,link:a[0],ms,opened:d.stats().wounds>w});return r;};
 });
 // Front of opponent i: the costume faces +Z in its actor root.
 h.front=i=>{const e=g.opponents[i].root.matrixWorld.elements,l=Math.hypot(e[8],e[10]);return {x:e[8]/l,y:0,z:e[10]/l};};
 // Standard scene: a watch camera about 1.1 m in front of opponent i's chest.
 h.chestView=(i=0,distance=1.1)=>{
  const c=g.sim.hitZonePosition(1,i),f=h.front(i);
  g.watch([c.x+f.x*distance,c.y+.08,c.z+f.z*distance,c.x,c.y,c.z]);
 };
 // Every live opponent in frame: an oblique view from the player's side of the court, sized to their spread.
 h.courtView=()=>{
  const n=g.sim.opponentCount,c={x:0,z:0},p=g.sim.player.pos;
  for(let i=0;i<n;i++){const o=g.sim.opponentAt(i).pos;c.x+=o.x/n;c.z+=o.z/n;}
  let spread=0;for(let i=0;i<n;i++){const o=g.sim.opponentAt(i).pos;spread=Math.max(spread,Math.hypot(o.x-c.x,o.z-c.z));}
  const dx=p.x-c.x,dz=p.z-c.z,l=Math.hypot(dx,dz)||1,distance=Math.max(4,spread*1.8+2.5);
  g.watch([c.x+dx/l*distance,3.2,c.z+dz/l*distance,c.x,.9,c.z]);
 };
 h.court=n=>{
  g.equip('sidearm');g.sim.mode='passive';g.reset(n);
  for(let i=0;i<g.sim.opponentCount;i++)g.sim.opponentAt(i).t=999;
 };
 // Scripted hit: injure link at its hit zone, travelling from the camera to the point.
 h.injure=(actor,link,amount)=>{
  const point=g.sim.hitZonePosition(link,actor),c=g.camera.position;
  const d={x:point.x-c.x,y:point.y-c.y,z:point.z-c.z},l=Math.hypot(d.x,d.y,d.z);
  g.sim.injure(g.sim.enemies[actor],link,amount,{x:d.x/l,y:d.y/l,z:d.z/l},{x:point.x,y:point.y,z:point.z});
 };
 h.measure=async(b64,name,vs)=>{
  const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
  const canvas=new OffscreenCanvas(image.width,image.height),context=canvas.getContext('2d');context.drawImage(image,0,0);
  const data=context.getImageData(0,0,image.width,image.height).data;h.crops[name]=data;
  let red=0,white=0,bone=0,dark=0,delta=0,changed=0,soft=0;const n=data.length/4,ref=vs&&h.crops[vs];
  for(let i=0;i<data.length;i+=4){
   const r=data[i],gg=data[i+1],b=data[i+2];
   if(r>60&&r>1.7*gg&&r>1.7*b)red++;
   if(Math.min(r,gg,b)>200)white++;
   if(r>150&&gg>110&&b>70&&r-b<100)bone++;
   if(Math.max(r,gg,b)<60)dark++;
   if(ref){const e=Math.abs(r-ref[i])+Math.abs(gg-ref[i+1])+Math.abs(b-ref[i+2]);delta+=e;if(e>30)changed++;if(e>12)soft++;}
  }
  const same=ref&&ref.length===data.length;
  return {n,red,white,bone,dark,redFraction:red/n,meanAbsDelta:same?delta/(3*n):null,changedFraction:same?changed/n:null,softChangedFraction:same?soft/n:null};
 };
 // Bind-space gate: for single-bone vertices the skinned world position must equal bone.matrixWorld · boneInverse · bindMatrix · p.
 // `above` is the dominant-weight threshold; residual weights on other bones add error in proportion to how far those bones moved.
 h.bindGate=(i=0,samples=200,above=.99)=>{
  const d=g.opponents[i].destruction,root=d.costume.root,hips=d.costume.targetBone('hips');
  root.updateMatrixWorld(true);
  const meshes=[];root.traverse(m=>{if(m.isSkinnedMesh&&m.visible)meshes.push(m);});
  return meshes.map(mesh=>{
   const {skinIndex,skinWeight,position}=mesh.geometry.attributes,single=[];
   for(let v=0;v<position.count;v++)for(let k=0;k<4;k++){const w=skinWeight.getComponent(v,k);if(w>above){single.push([v,skinIndex.getComponent(v,k),1-w]);break;}}
   const step=Math.max(1,Math.floor(single.length/samples)),skinned=mesh.position.clone(),expected=mesh.position.clone(),m=mesh.matrixWorld.clone();
   let worst=0,count=0,residual=0,worstResidual=0;
   for(let s=0;s<single.length&&count<samples;s+=step,count++){
    const [v,b,rest]=single[s];
    mesh.localToWorld(mesh.getVertexPosition(v,skinned));
    m.multiplyMatrices(mesh.skeleton.bones[b].matrixWorld,mesh.skeleton.boneInverses[b]).multiply(mesh.bindMatrix);
    expected.fromBufferAttribute(position,v).applyMatrix4(m);
    const error=skinned.distanceTo(expected);
    if(error>worst){worst=error;worstResidual=rest;}
    residual=Math.max(residual,rest);
   }
   const e=mesh.bindMatrix.elements,identity=e.every((x,k)=>Math.abs(x-(k%5===0?1:0))<1e-6);
   const hipsIndex=mesh.skeleton.bones.indexOf(hips),scale=mesh.position.clone().setFromMatrixScale(mesh.skeleton.boneInverses[hipsIndex]);
   const world=mesh.position.clone().setFromMatrixScale(mesh.matrixWorld);
   return {mesh:mesh.name,above,bindMode:mesh.bindMode,vertices:position.count,singleBone:single.length,checked:count,worstMeters:worst,
    worstVertexResidualWeight:worstResidual,maxResidualWeight:residual,
    bindMatrixIdentity:identity,bindMatrix:identity?undefined:Array.from(e),hipsBoneInverseScale:scale.toArray(),meshWorldScale:world.toArray()};
  });
 };
}

async function boot(browser,actor,beforePlay) {
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error'&&!/favicon/.test(m.text()))errors.push(m.text());});
 await page.goto(`${base}/gyms/combat/?actor=${actor}&quality=balanced`);
 await page.waitForFunction(()=>!!window.__gym,null,{timeout:90000});
 assert.equal(await page.evaluate(()=>window.__gym.renderer.backend.isWebGPUBackend),true,'court must render on WebGPU');
 assert.equal(await page.evaluate(()=>window.__gym.opponent.castId),actor);
 await page.evaluate(install);
 const early=beforePlay&&await beforePlay(page);
 await page.evaluate(()=>{if(!document.getElementById('panel').hidden)window.__gym.toggles.panel();});
 await page.locator('#auto-reports').uncheck();await page.locator('#play').click();
 await page.evaluate(()=>{document.exitPointerLock();window.__wh.timeImpact();});
 return {page,errors,early};
}

const h=(page,fn,arg)=>page.evaluate(fn,arg);
async function crop(page,name,at,size,vs) {
 const view=page.viewportSize(),w=Math.min(size,view.width),hh=Math.min(size,view.height);
 const x=Math.round(Math.min(Math.max(at.x-w/2,0),view.width-w)),y=Math.round(Math.min(Math.max(at.y-hh/2,0),view.height-hh));
 const buffer=await page.screenshot({clip:{x,y,width:w,height:hh}});
 await writeFile(`${output}/${name}.png`,buffer);
 return {clip:[x,y,w,hh],...await page.evaluate(({b64,name,vs})=>window.__wh.measure(b64,name,vs),{b64:buffer.toString('base64'),name,vs})};
}
// HUD perf rows over a fresh window (speed() clears the metrics), plus per-frame draw calls and triangles.
async function frameStats(page,ms=8000) {
 await h(page,()=>{const g=window.__gym;if(document.getElementById('hud').hidden)g.toggles.hud();g.speed(1);});
 await sleep(ms);
 return h(page,async()=>{
  const g=window.__gym,text=id=>document.getElementById(id).textContent,nums=id=>(text(id).match(/[\d.]+/g)??[]).map(Number);
  const draws=[],tris=[];
  for(let k=0;k<20;k++){await new Promise(r=>setTimeout(r,30));draws.push(g.renderer.info.render.drawCalls);tris.push(g.renderer.info.render.triangles);}
  const [frameP50,frameP95,frameP99]=nums('perf-frame'),[gpuP50,gpuP95]=nums('perf-gpu'),[cpuP50,cpuP95]=nums('perf-cpu');
  return {quality:text('perf-active-quality'),frameP50,frameP95,frameP99,gpuP50,gpuP95,gpuSamples:Number(text('perf-gpu-samples')),cpuP50,cpuP95,
   drawCalls:[Math.min(...draws),Math.max(...draws)],triangles:[Math.min(...tris),Math.max(...tris)],page:g.frameStats()};
 });
}
const hideHud=page=>h(page,()=>{if(!document.getElementById('hud').hidden)window.__gym.toggles.hud();});
const percentile=(values,p)=>{const s=[...values].sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.floor(s.length*p))];};

async function wp0(browser,actor) {
 const {page,errors}=await boot(browser,actor),result={actor};
 result.pipelinesAfterPlay=await h(page,async()=>{await new Promise(r=>setTimeout(r,1500));const g=window.__gym;
  return {createdSinceBootHook:window.__wh.pipelines(),cached:g.renderer._pipelines.caches.size};});
 result.opponents=await h(page,()=>window.__gym.opponents.length);
 // Bind-space gate (a): idle animation.
 await h(page,()=>window.__wh.court(1));await sleep(800);
 result.bindIdle=await h(page,()=>[.99,.999].flatMap(above=>window.__wh.bindGate(0,200,above)));
 // Chest crops, then 3 scripted sidearm-class hits on the torso.
 await hideHud(page);
 await h(page,()=>window.__wh.chestView(0));await sleep(500);
 const site=await h(page,()=>window.__wh.project(window.__gym.sim.hitZonePosition(1,0)));
 await page.screenshot({path:`${output}/${actor}-chest-before-full.png`});
 result.chestBefore=await crop(page,`${actor}-chest-before`,site,240);
 result.siteBefore=await crop(page,`${actor}-site-before`,site,60);
 const before=await h(page,()=>window.__wh.pipelines());
 for(let k=0;k<3;k++){await h(page,()=>window.__wh.injure(0,1,34));await sleep(250);}
 await sleep(900);
 await page.screenshot({path:`${output}/${actor}-chest-after-full.png`});
 result.chestAfter=await crop(page,`${actor}-chest-after`,site,240,`${actor}-chest-before`);
 result.siteAfter=await crop(page,`${actor}-site-after`,site,60,`${actor}-site-before`);
 result.statsAfter3=await h(page,()=>window.__gym.opponent.destruction.stats());
 // Impact cost over 20 hits spread so no link reaches its cut threshold.
 await h(page,()=>{window.__wh.court(1);window.__wh.impacts.length=0;});await sleep(500);
 await h(page,()=>window.__wh.chestView(0));await sleep(300);
 for(const link of [1,0,1,0,2,3,4,5,6,7,8,9,10,1,0,1,0,3,7,9]){await h(page,link=>window.__wh.injure(0,link,34),link);await sleep(150);}
 await sleep(300);
 const records=await h(page,()=>window.__wh.impacts),impacts=records.map(i=>i.ms);
 result.statsAfter20=await h(page,()=>window.__gym.opponent.destruction.stats());
 assert.equal(impacts.length,20,'every scripted hit reaches destruction.impact');
 const summary=values=>values.length?{n:values.length,median:+percentile(values,.5).toFixed(2),p95:+percentile(values,.95).toFixed(2),
  min:+Math.min(...values).toFixed(2),max:+Math.max(...values).toFixed(2)}:{n:0};
 result.impactMs={...summary(impacts),opened:summary(records.filter(i=>i.opened).map(i=>i.ms)),
  noWound:summary(records.filter(i=>!i.opened).map(i=>i.ms)),hits:records.map(i=>({link:i.link,ms:+i.ms.toFixed(2),opened:i.opened}))};
 result.pipelineDelta23Hits=await h(page,()=>window.__wh.pipelines())-before;
 result.cutsAfterHits=await h(page,()=>window.__gym.sim.bodyDamage(0).severed);
 assert.deepEqual(result.cutsAfterHits,[],'the impact run must not sever');
 // A real shot through the aim rig (check-combat-cast pattern) on opponent 0.
 await h(page,()=>{window.__wh.court(1);window.__wh.impacts.length=0;const g=window.__gym;g.watch(null);g.place(4.6,1.5,0,0);g.aim(true);});
 await sleep(250);
 await h(page,()=>{const g=window.__gym,p=g.sim.player.pos,o=g.sim.opp.pos,dx=o.x-p.x,dz=o.z-p.z;
  g.rig.yaw=Math.atan2(-dx,-dz);g.rig.pitch=Math.atan2(o.y+1.42-(p.y+g.sim.eyeHeight),Math.hypot(dx,dz));});
 await sleep(200);await h(page,()=>window.__gym.press('fire'));
 await page.waitForFunction(()=>window.__gym.opponent.destruction.wounds>0,null,{timeout:5000});
 result.realShot=await h(page,()=>({impacts:window.__wh.impacts.map(i=>({link:i.link,ms:+i.ms.toFixed(2),opened:i.opened})),stats:window.__gym.opponent.destruction.stats()}));
 await h(page,()=>window.__gym.aim(false));
 // Frame and GPU with 1 opponent and with every opponent the court has (the count comes from the page).
 result.perf={view:'courtView (all live opponents framed)',preset:'balanced'};
 for(const n of [1,result.opponents]){
  await h(page,n=>{window.__wh.court(n);window.__wh.courtView();},n);await sleep(400);
  await hideHud(page);await sleep(200);await page.screenshot({path:`${output}/${actor}-perf-${n}.png`});
  result.perf[`opponents${n}`]=await frameStats(page);
 }
 // Bind-space gate (b): after a ragdoll death has settled.
 await h(page,()=>{const g=window.__wh;g.court(1);});await sleep(400);
 await h(page,()=>{const g=window.__gym,e=g.sim.enemies[0],p=g.sim.hitZonePosition(1,0);
  g.sim.damageEnemy(e,1,e.state.hp,{x:0,y:0,z:-1},{x:p.x,y:p.y,z:p.z});});
 await page.waitForFunction(()=>window.__gym.sim.opponentAt(0).settled,null,{timeout:15000});
 await sleep(300);
 result.bindRagdoll=await h(page,()=>[.99,.999].flatMap(above=>window.__wh.bindGate(0,200,above)));
 await hideHud(page);
 await h(page,()=>{const g=window.__gym,p=g.sim.hitZonePosition(1,0);g.watch([p.x+1.2,1.4,p.z+1.2,p.x,.3,p.z]);});await sleep(400);
 await page.screenshot({path:`${output}/${actor}-ragdoll.png`});
 const failures=result.failures=[];
 // Weights are 8-bit, so the plan's >.99 set includes vertices with 1-2/255 on another bone: that residual alone moves a ragdolled
 // vertex 1-3 mm. The identity is asserted on exactly single-bone vertices (>.999); the >.99 figures are recorded beside it.
 for(const [label,gate] of [['idle',result.bindIdle],['ragdoll',result.bindRagdoll]]) for(const mesh of gate.filter(m=>m.above===.999)) {
  if(!(mesh.checked>=Math.min(200,mesh.singleBone)&&mesh.checked>0))failures.push(`${label} ${mesh.mesh} >${mesh.above}: no single-bone vertices checked`);
  if(!(mesh.worstMeters<1e-3))failures.push(`${label} ${mesh.mesh} >${mesh.above}: bind-space error ${mesh.worstMeters} m`);
 }
 result.errors=errors;if(errors.length)failures.push(`page errors: ${errors.join(' | ')}`);
 await page.close();
 return result;
}

async function wp1(browser,actor) {
 // Particle colour must exist before Play (before the pipelines are compiled).
 const {page,errors,early}=await boot(browser,actor,page=>h(page,()=>{const w=window.__gym.workshop;
  return {blood:!!w.bloodMesh.instanceColor,fragments:!!w.fragmentMesh.instanceColor,flash:!!w.flash.instanceColor};}));
 const result={actor,instanceColorBeforePlay:early},failures=result.failures=[];
 for(const [k,v] of Object.entries(early))if(!v)failures.push(`${k} instanceColor is null before Play`);
 await h(page,()=>window.__wh.court(1));await sleep(600);await hideHud(page);
 await h(page,()=>window.__wh.chestView(0));await sleep(600);
 // Spray point: beside the chest, 15 cm toward the camera, against the dark wall band (no red there, so every red pixel is blood).
 // The hits go through the game's own path: sim.damageEnemy pushes a flinch event whose dir is the round's travel (camera -> point).
 const spray=await h(page,()=>{const g=window.__gym,c=g.sim.hitZonePosition(1,0),cam=g.camera.position,f=window.__wh.front(0);
  const right={x:-f.z,y:0,z:f.x},p={x:c.x+f.x*.15+right.x*.5,y:c.y-.2,z:c.z+f.z*.15+right.z*.5};
  const d={x:p.x-cam.x,y:p.y-cam.y,z:p.z-cam.z},l=Math.hypot(d.x,d.y,d.z);
  return {p,dir:{x:d.x/l,y:d.y/l,z:d.z/l},px:window.__wh.project(p)};});
 const at={x:spray.px.x,y:spray.px.y+20};
 result.before=await crop(page,`${actor}-spray-before`,at,200);
 const before=await h(page,()=>window.__wh.pipelines());
 await h(page,({p,dir})=>{const g=window.__gym,e=g.sim.enemies[0];g.workshop.clear();g.speed(.25);
  for(let k=0;k<6;k++)g.sim.damageEnemy(e,1,1,dir,p);},spray);
 await sleep(300);
 // Drops on the shooter's side of the hit point (more than 5 cm back along the round's travel).
 result.shooterSide=await h(page,({p,dir})=>{let n=0,side=0;for(const q of window.__gym.workshop.drops){if(q.remaining<=0)continue;n++;
  if((q.at.x-p.x)*dir.x+(q.at.y-p.y)*dir.y+(q.at.z-p.z)*dir.z<-.05)side++;}return {drops:n,shooterSide:side};},spray);
 result.after=await crop(page,`${actor}-spray-after`,at,200,`${actor}-spray-before`);
 await page.screenshot({path:`${output}/${actor}-spray-full.png`});
 await h(page,()=>window.__gym.speed(1));await sleep(1200);
 // Bleed: since --wp 5 a wound starts a stream outlet (wounds/bleed.ts) in place of the periodic upward drop burst;
 // record the launch speed of its jet parcels.
 await h(page,()=>{const s=window.__gym.workshop.streams,place=s.place.bind(s);s.bleedSpeeds=[];
  s.place=(owner,p,v,size,jet)=>{if(jet)s.bleedSpeeds.push(v.y);return place(owner,p,v,size,jet);};});
 await h(page,()=>window.__wh.injure(0,1,34));await sleep(1500);
 const speeds=await h(page,()=>window.__gym.workshop.streams.bleedSpeeds);
 result.bleed={drops:speeds.length,meanSpeedY:speeds.reduce((a,b)=>a+b,0)/Math.max(1,speeds.length),maxSpeedY:Math.max(...speeds)};
 await page.screenshot({path:`${output}/${actor}-bleed-full.png`});
 result.pipelineDelta=await h(page,()=>window.__wh.pipelines())-before;
 // Plan: red >= 400 px in the crop. Asserted on the red gained over the pre-spray crop, so background red cannot pass it.
 result.redGained=result.after.red-result.before.red;
 if(!(result.redGained>=400))failures.push(`spray crop red gained ${result.redGained} < 400 (before ${result.before.red})`);
 if(!(result.after.white<=20))failures.push(`spray crop white ${result.after.white} > 20`);
 if(!(result.shooterSide.drops>0&&result.shooterSide.shooterSide>=.8*result.shooterSide.drops))
  failures.push(`hit spray: ${result.shooterSide.shooterSide}/${result.shooterSide.drops} drops on the shooter's side (need >= 80%)`);
 if(!(result.bleed.drops>0))failures.push('no bleed drops spawned');
 if(!(result.bleed.meanSpeedY<=0))failures.push(`bleed mean speed.y ${result.bleed.meanSpeedY} > 0`);
 if(result.pipelineDelta!==0)failures.push(`pipelines created across the hits: ${result.pipelineDelta}`);
 result.errors=errors;if(errors.length)failures.push(`page errors: ${errors.join(' | ')}`);
 await page.close();
 return result;
}

// A crop of any rectangle in page pixels (crop() is square around a point).
async function cropRect(page,name,{x,y,w,h:hh},vs) {
 const view=page.viewportSize();
 x=Math.round(Math.max(0,Math.min(x,view.width-1)));y=Math.round(Math.max(0,Math.min(y,view.height-1)));
 w=Math.round(Math.max(8,Math.min(w,view.width-x)));hh=Math.round(Math.max(8,Math.min(hh,view.height-y)));
 const buffer=await page.screenshot({clip:{x,y,width:w,height:hh}});
 await writeFile(`${output}/${name}.png`,buffer);
 return {clip:[x,y,w,hh],...await page.evaluate(({b64,name,vs})=>window.__wh.measure(b64,name,vs),{b64:buffer.toString('base64'),name,vs})};
}
// Blood that arrived: red now and either not red before or clearly changed (Lia's jacket is already red).
function blood(page,name,vs){return h(page,({name,vs})=>{
 const a=window.__wh.crops[name],b=window.__wh.crops[vs];let n=0,y=0;const w=window.__wh.widths[name];
 for(let i=0;i<a.length;i+=4){const r=a[i],g=a[i+1],bb=a[i+2],red=r>60&&r>1.7*g&&r>1.7*bb;if(!red)continue;
  const was=b[i]>60&&b[i]>1.7*b[i+1]&&b[i]>1.7*b[i+2],e=Math.abs(r-b[i])+Math.abs(g-b[i+1])+Math.abs(bb-b[i+2]);
  if(!was||e>30){n++;y+=Math.floor(i/4/w);}}
 return {fraction:n/(a.length/4),pixels:n,centroidY:n?y/n:null};},{name,vs});}

// In-page wound helpers shared by --wp 2 and --wp 4 (installed after install()).
function woundHelpers() {
  const g=window.__gym,h=window.__wh;h.widths={};
  const measure=h.measure;h.measure=async(b64,name,vs)=>{const r=await measure(b64,name,vs);
   const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));h.widths[name]=image.width;return r;};
  const V=()=>g.camera.position.clone().set(0,0,0);
  // Newest (or k-th) site of opponent i: world centre, world normal, world size of its extent and stain.
  h.site=(i=0,k=-1)=>{const d=g.opponents[i].destruction,s=d.book.sites.at(k);if(!s)return null;
   const m=d.siteMatrix(s,g.camera.matrix.clone()),scale=V().setFromMatrixScale(m).x,p=d.siteWorld(s),n=s.n.clone().transformDirection(m);
   return {p:{x:p.x,y:p.y,z:p.z},n:{x:n.x,y:n.y,z:n.z},extent:Math.max(s.extent.x,s.extent.y)*scale,stain:d.book.stainSize(s)*scale,grade:s.grade,deep:s.deep,link:s.link};};
  // Screen rectangle of the band 1..2.5 extents below a site, as wide as its stain.
  h.band=(s,from=1,to=2.5)=>{const right=V().set(1,0,0).applyQuaternion(g.camera.quaternion);
   const a=h.project({x:s.p.x,y:s.p.y-from*s.extent,z:s.p.z}),b=h.project({x:s.p.x,y:s.p.y-to*s.extent,z:s.p.z});
   const c=h.project({x:s.p.x+right.x*.6*s.stain,y:s.p.y-from*s.extent,z:s.p.z+right.z*.6*s.stain}),half=Math.abs(c.x-a.x);
   return {x:a.x-half,y:Math.min(a.y,b.y),w:2*half,h:Math.abs(b.y-a.y)};};
  h.direct=(i,link,amount,point,dir)=>g.opponents[i].destruction.impact(link,point,dir,amount,false);
  h.freeze=on=>g.speed(on?1e-4:1);
  // Hide or restore opponent i's holes without touching its sites (the field rows stay, the count drops).
  h.holes=(i,on)=>{const f=g.opponents[i].destruction.field,stash=f.stash??=[];
   if(!on&&f.sites.length){stash.push(...f.sites.splice(0));f.upload();}
   if(on&&stash.length){f.sites.push(...stash.splice(0));f.upload();}};
  h.sun=()=>{let sun;g.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow)sun=o;});
   const d=sun.target.position.clone().sub(sun.position).normalize();return {x:d.x,y:d.y,z:d.z};};
  h.bone=(i,role)=>{const p=g.opponents[i].destruction.costume.targetBone(role).getWorldPosition(V());return {x:p.x,y:p.y,z:p.z};};
  // The front of opponent i's chest skin: the torso's frontmost (+Z in bind space) vertex on its midline, halfway up
  // its bind axis, through the chest bone's skin matrix. Lia's chest collider sits at her throat (see 1-3).
  h.chestPoint=(i=0)=>{const d=g.opponents[i].destruction,m=d.skins[0].mesh,pr=d.skins[0].proxies,bind=m.geometry.attributes.dqBind;
   const a=pr.a[1],b=pr.b[1],y=(a.y+b.y)/2,x=(a.x+b.x)/2;let best=-1,z=-Infinity;
   for(const v of pr.members[1]){if(Math.abs(bind.getY(v)-y)>.02||Math.abs(bind.getX(v)-x)>.03)continue;if(bind.getZ(v)>z){z=bind.getZ(v);best=v;}}
   const bone=m.skeleton.bones.indexOf(d.costume.targetBone('chest'));
   const p=V().fromBufferAttribute(bind,best).applyMatrix4(d.siteMatrix({bone},g.camera.matrix.clone()));return {x:p.x,y:p.y,z:p.z};};
  // injure() on the torso link, aimed from the camera at that chest point.
  h.injureChest=(actor=0,amount=34)=>{const point=h.chestPoint(actor),c=g.camera.position,e={x:point.x-c.x,y:point.y-c.y,z:point.z-c.z},l=Math.hypot(e.x,e.y,e.z);
   g.sim.injure(g.sim.enemies[actor],1,amount,{x:e.x/l,y:e.y/l,z:e.z/l},point);};
}

async function wp2(browser,actor) {
 const {page,errors}=await boot(browser,actor),result={actor},failures=result.failures=[];
 const check=(ok,message)=>{if(!ok)failures.push(message);};
 await h(page,woundHelpers);
 const begin=await h(page,()=>window.__wh.pipelines()),beginLabels=await h(page,()=>window.__wh.labels.length);
 const phase={};
 const stats=(i=0)=>h(page,i=>window.__gym.opponents[i].destruction.stats(),i);

 // ── 1–3, 10, 11: one opponent, chest watch camera.
 await h(page,()=>window.__wh.court(1));await sleep(600);await hideHud(page);
 await h(page,()=>window.__wh.chestView(0));await sleep(500);
 // Criteria 1-3 shoot the chest skin, not the collider centre: Lia's chest collider sits at her throat, where the
 // round grazes her jaw and the torso's wound (which may not open the head) only half-opens on the collar.
 const at=await h(page,()=>window.__wh.project(window.__wh.chestPoint(0)));
 result.siteBefore=await crop(page,`${actor}-site-before`,at,60);
 result.holeBefore=await crop(page,`${actor}-hole-before`,at,120);
 result.chestBefore=await crop(page,`${actor}-chest-before`,at,240);
 // 10. Gate: the collar with 0 sites, then with a deep site far away on the shin (frozen pose, direct impact).
 const collar=await h(page,()=>{const n=window.__wh.bone(0,'neck');return window.__wh.project({x:n.x,y:n.y-.04,z:n.z});});
 await h(page,()=>window.__wh.freeze(true));await sleep(150);
 result.collar0=await crop(page,`${actor}-collar-0`,collar,90);
 await h(page,()=>{const g=window.__gym,p=g.sim.hitZonePosition(8,0),c=g.camera.position,l=Math.hypot(p.x-c.x,p.y-c.y,p.z-c.z);
  window.__wh.direct(0,8,34,{x:p.x,y:p.y,z:p.z},{x:(p.x-c.x)/l,y:(p.y-c.y)/l,z:(p.z-c.z)/l});});
 await sleep(150);
 result.collarFar=await crop(page,`${actor}-collar-far-site`,collar,90,`${actor}-collar-0`);
 result.collarFarStats=await stats();
 check(result.collarFarStats.tears===1,`gate: the shin hit opened no site (${JSON.stringify(result.collarFarStats)})`);
 check(result.collarFar.meanAbsDelta<1,`gate: collar crop changed by ${result.collarFar.meanAbsDelta} with one far site`);
 await h(page,()=>window.__wh.freeze(false));
 await page.keyboard.press('Enter');await h(page,()=>window.__wh.court(1));await sleep(600);
 await h(page,()=>window.__wh.chestView(0));await sleep(500);
 result.chestBeforeAgain=await crop(page,`${actor}-chest-before-again`,at,240,`${actor}-chest-before`);
 // 1. One sidearm-class hit through the game's injure path. Blood particles are off while the skin is measured:
 // the falling bleed drops would cross the rivulet crops.
 await h(page,()=>{window.__gym.workshop.blood=false;window.__wh.injureChest(0);});
 await page.waitForFunction(()=>window.__gym.opponent.destruction.stats().tears>0,null,{timeout:3000});
 await sleep(200);
 const site1=result.site1=await h(page,()=>window.__wh.site(0));
 const band=await h(page,s=>window.__wh.band(s,0,Math.max(3,1.8*s.stain/s.extent)),site1),drip=await h(page,s=>window.__wh.band(s),site1);
 // The pre-hit references of the drip regions: the same rectangles from the before-capture are not available, so
 // they are taken from the chest-before crop through the same rectangles.
 result.statsHit1=await stats();
 const s1=result.statsHit1;
 check(s1.tears===1&&s1.deep===1&&s1.wet===1,`one hit: tears/deep/wet ${s1.tears}/${s1.deep}/${s1.wet}, want 1/1/1`);
 result.runEarly=await cropRect(page,`${actor}-run-early`,band);
 await sleep(250);
 // The site crop is centred on the opened site, which can lie off the collider point (a round that grazes Lia's jaw
 // at her throat collider opens her neck below it); its pre-hit reference is cut from the chest crop taken just before.
 const siteAt=await h(page,s=>window.__wh.project(s.p),site1),view=page.viewportSize();
 const siteClip={x:Math.round(Math.min(Math.max(siteAt.x-30,0),view.width-60)),y:Math.round(Math.min(Math.max(siteAt.y-30,0),view.height-60)),w:60,h:60};
 await h(page,({chest,r,name})=>{const h=window.__wh,src=h.crops[chest.name],W=chest.clip[2],out=new Uint8ClampedArray(r.w*r.h*4);
  for(let y=0;y<r.h;y++)for(let x=0;x<r.w;x++){const sx=r.x+x-chest.clip[0],sy=r.y+y-chest.clip[1];
   if(sx<0||sy<0||sx>=W||sy>=chest.clip[3])continue;out.set(src.subarray((sy*W+sx)*4,(sy*W+sx)*4+4),(y*r.w+x)*4);}
  h.crops[name]=out;},{chest:{name:`${actor}-chest-before-again`,clip:result.chestBeforeAgain.clip},r:siteClip,name:`${actor}-site-ref`});
 result.siteHit1=await crop(page,`${actor}-site-hit1`,siteAt,60,`${actor}-site-ref`);
 result.siteHit1Blood=await blood(page,`${actor}-site-hit1`,`${actor}-site-ref`);
 result.hole1=await crop(page,`${actor}-hole-hit1`,at,120);
 await page.screenshot({path:`${output}/${actor}-hit1-full.png`});
 // A dark hole on Lia's dark maroon jacket differs from the cloth by less than 30 per channel even where it covers
 // the crop, so the crop also passes when at least a quarter of it turned dark (max channel < 60) by the hit.
 result.siteRefDark=await h(page,name=>{const a=window.__wh.crops[name];let n=0;for(let i=0;i<a.length;i+=4)if(Math.max(a[i],a[i+1],a[i+2])<60)n++;return n/(a.length/4);},`${actor}-site-ref`);
 result.siteDarkGain=result.siteHit1.dark/result.siteHit1.n-result.siteRefDark;
 // Since --wp 4 the hole shows ribs and tissue, not a dark pit: on Lia's jacket that changes about half the crop by
 // more than 30 per pixel while the mean stays under 30, so a crop that changed by at least 40% passes as well.
 check(result.siteHit1.meanAbsDelta>30||result.siteDarkGain>=.25||result.siteHit1.changedFraction>=.4,
  `one hit: site crop meanAbsDelta ${result.siteHit1.meanAbsDelta?.toFixed(1)} <= 30, dark gain ${(result.siteDarkGain*100).toFixed(1)}% < 25% and changed ${(result.siteHit1.changedFraction*100).toFixed(1)}% < 40%`);
 check(result.siteHit1Blood.fraction>=.015,`one hit: new blood ${(result.siteHit1Blood.fraction*100).toFixed(2)}% < 1.5% of the site crop`);
 result.siteBeforeRed=result.siteBefore.redFraction;
 // 2. Rivulets: 1.2 s after the hit the band 1..2.5 extents below carries blood, and the blood has moved down.
 await sleep(750);
 result.runLate=await cropRect(page,`${actor}-run-late`,band);
 result.drip=await cropRect(page,`${actor}-drip-late`,drip);
 // References for the band crops: re-capture the same rectangles with the holes and stains hidden is not possible
 // (stains have no hide), so blood is measured against the pre-hit chest crop resampled into the band rectangle.
 const ref=await h(page,({chest,rects})=>{const h=window.__wh,src=h.crops[chest.name],W=chest.clip[2];
  for(const [name,r] of Object.entries(rects)){const out=new Uint8ClampedArray(r.w*r.h*4);
   for(let y=0;y<r.h;y++)for(let x=0;x<r.w;x++){const sx=Math.round(r.x+x-chest.clip[0]),sy=Math.round(r.y+y-chest.clip[1]);
    if(sx<0||sy<0||sx>=W||sy>=chest.clip[3])continue;out.set(src.subarray((sy*W+sx)*4,(sy*W+sx)*4+4),(y*r.w+x)*4);}
   h.crops[name+'-ref']=out;h.widths[name+'-ref']=r.w;}
  return true;},{chest:{name:`${actor}-chest-before`,clip:result.chestBefore.clip},
   rects:{[`${actor}-run-early`]:{x:result.runEarly.clip[0],y:result.runEarly.clip[1],w:result.runEarly.clip[2],h:result.runEarly.clip[3]},
    [`${actor}-run-late`]:{x:result.runLate.clip[0],y:result.runLate.clip[1],w:result.runLate.clip[2],h:result.runLate.clip[3]},
    [`${actor}-drip-late`]:{x:result.drip.clip[0],y:result.drip.clip[1],w:result.drip.clip[2],h:result.drip.clip[3]}}});
 void ref;
 const early=result.runEarlyBlood=await blood(page,`${actor}-run-early`,`${actor}-run-early-ref`);
 const late=result.runLateBlood=await blood(page,`${actor}-run-late`,`${actor}-run-late-ref`);
 const drip1=result.dripBlood=await blood(page,`${actor}-drip-late`,`${actor}-drip-late-ref`);
 // The early and late crops share one rectangle, so their centroids compare directly.
 check(drip1.fraction>=.08,`rivulets: ${(drip1.fraction*100).toFixed(1)}% blood in the band 1-2.5 extents below (< 8%)`);
 check(early.centroidY!==null&&late.centroidY!==null&&late.centroidY>early.centroidY+2,
  `rivulets: blood centroid did not move down (${early.centroidY?.toFixed(1)} -> ${late.centroidY?.toFixed(1)} px)`);
 await h(page,()=>{window.__gym.workshop.blood=true;});
 // 3. A second hit at the same point merges into the site and opens it fully.
 await h(page,()=>window.__wh.injureChest(0));await sleep(600);
 result.site2=await h(page,()=>window.__wh.site(0));
 result.statsHit2=await stats();
 result.hole2=await crop(page,`${actor}-hole-hit2`,at,120,`${actor}-hole-hit1`);
 result.hole2Blood=await blood(page,`${actor}-hole-hit2`,`${actor}-hole-before`);
 check(result.hole2Blood.fraction>=.04,`second hit: new blood ${(result.hole2Blood.fraction*100).toFixed(1)}% < 4% of the hole crop`);
 await page.screenshot({path:`${output}/${actor}-hit2-full.png`});
 check(result.statsHit2.tears===1&&result.site2.grade===3,`second hit: tears ${result.statsHit2.tears}, grade ${result.site2.grade} (want 1 site at grade 3)`);
 check(result.site2.extent>result.site1.extent*1.5,`second hit: extent ${result.site2.extent} not larger than ${result.site1.extent}`);
 check(result.hole2.dark>result.hole1.dark*1.3,`second hit: hole crop dark pixels ${result.hole1.dark} -> ${result.hole2.dark}`);
 // 4. No wound spheres anywhere under the costume.
 result.spheres=await h(page,()=>{let n=0;window.__gym.opponents.forEach(o=>o.destruction?.costume.root.traverse(m=>{if(m.isMesh&&m.geometry?.type==='SphereGeometry')n++;}));return n;});
 check(result.spheres===0,`${result.spheres} SphereGeometry meshes under the costumes`);
 phase.single=await h(page,()=>window.__wh.pipelines())-begin;

 // ── 5. Every opponent: distinct materials; a hit on opponent 0 leaves opponent 1 untouched.
 await h(page,()=>window.__wh.court(window.__gym.opponents.length));await sleep(700);
 result.materials=await h(page,()=>window.__gym.opponents.map(o=>{const u=new Set();o.destruction.costume.root.traverse(m=>{if(m.isSkinnedMesh)u.add(m.material.uuid);});return [...u];}));
 const uuids=result.materials.flat();
 check(new Set(uuids).size===uuids.length,`opponent wound materials are shared: ${JSON.stringify(result.materials)}`);
 await h(page,()=>window.__wh.chestView(1));await sleep(400);
 const at1=await h(page,()=>window.__wh.project(window.__gym.sim.hitZonePosition(1,1)));
 await h(page,()=>window.__wh.freeze(true));await sleep(150);
 result.other0=await crop(page,`${actor}-other-before`,at1,160);
 await h(page,()=>{const g=window.__gym,p=g.sim.hitZonePosition(1,0),c=g.sim.hitZonePosition(1,1),l=Math.hypot(p.x-c.x,p.y-c.y,p.z-c.z)||1;
  window.__wh.direct(0,1,34,{x:p.x,y:p.y,z:p.z},{x:(p.x-c.x)/l,y:(p.y-c.y)/l,z:(p.z-c.z)/l});});
 await sleep(150);
 result.other1=await crop(page,`${actor}-other-after`,at1,160,`${actor}-other-before`);
 result.otherStats=[await stats(0),await stats(1)];
 await h(page,()=>window.__wh.freeze(false));
 check(result.otherStats[0].tears===1,`independence: opponent 0 has ${result.otherStats[0].tears} tears after its hit`);
 check(result.otherStats[1].tears===0,`independence: opponent 1 has ${result.otherStats[1].tears} tears`);
 check(result.other1.meanAbsDelta<1,`independence: opponent 1 crop changed by ${result.other1.meanAbsDelta?.toFixed(2)}`);
 phase.every=await h(page,()=>window.__wh.pipelines())-begin;

 // ── 6. Impact cost: 20 scripted hits across every link, no sever.
 await h(page,()=>{window.__wh.court(1);window.__wh.impacts.length=0;});await sleep(500);
 await h(page,()=>window.__wh.chestView(0));await sleep(300);
 for(const link of [1,0,1,0,2,3,4,5,6,7,8,9,10,1,0,1,0,3,7,9]){await h(page,link=>window.__wh.injure(0,link,34),link);await sleep(150);}
 await sleep(300);
 const records=await h(page,()=>window.__wh.impacts),ms=records.map(r=>r.ms);
 result.impactMs={n:ms.length,median:+percentile(ms,.5).toFixed(2),p95:+percentile(ms,.95).toFixed(2),max:+Math.max(...ms).toFixed(2),
  hits:records.map(r=>({link:r.link,ms:+r.ms.toFixed(2),opened:r.opened}))};
 result.statsAfter20=await stats();
 check(ms.length===20,`impact: ${ms.length} timed hits`);
 check(result.impactMs.median<=2,`impact median ${result.impactMs.median} ms > 2`);
 check(result.impactMs.max<=5,`impact max ${result.impactMs.max} ms > 5`);
 // Ten more through the real player shot path: 30 hits in all for the pipeline count. A defeated opponent is
 // stood up again first, so every round has a standing target.
 await h(page,()=>{const g=window.__gym;g.watch(null);g.place(4.6,1.5,0,0);g.aim(true);});await sleep(250);
 for(let k=0;k<10;k++){
  if(await h(page,()=>window.__gym.sim.opp.dead)){await h(page,()=>window.__wh.court(1));await sleep(400);}
  await h(page,()=>{const g=window.__gym,p=g.sim.player.pos,o=g.sim.opp.pos,dx=o.x-p.x,dz=o.z-p.z;
   g.rig.yaw=Math.atan2(-dx,-dz);g.rig.pitch=Math.atan2(o.y+1.2-(p.y+g.sim.eyeHeight),Math.hypot(dx,dz));g.sim.player.ammo=15;});
  await sleep(120);await h(page,()=>window.__gym.press('fire'));await sleep(260);
 }
 await h(page,()=>window.__gym.aim(false));
 result.realShots=await h(page,()=>window.__wh.impacts.length-20);
 check(result.realShots>=10,`real shots: ${result.realShots} of 10 landed (want 30 hits in all)`);
 phase.hits=await h(page,()=>window.__wh.pipelines())-begin;

 // ── 8. Sever: a hole on the forearm, then the forearm is cut; caps appear and the piece keeps its hole.
 await h(page,()=>window.__wh.court(1));await sleep(500);
 await h(page,()=>window.__wh.chestView(0));await sleep(300);
 await h(page,()=>window.__wh.injure(0,4,34));await sleep(300);
 await h(page,()=>{const g=window.__gym,p=g.sim.hitZonePosition(4,0);g.sim.injure(g.sim.enemies[0],4,220,{x:0,y:0,z:-1},{x:p.x,y:p.y,z:p.z});});
 // Freeze as soon as the cut is drawn, before the piece turns its hole away from the camera.
 await page.waitForFunction(()=>window.__gym.opponent.destruction.severed.has(4),null,{timeout:3000});
 // Stiller than freeze(): the flying piece still drifts about 3 mm/s at 1e-4, and with the anatomy in its hole
 // (bone edges) that drift alone changed 13% of the crop between captures.
 await h(page,()=>window.__gym.speed(1e-7));await sleep(200);
 result.sever=await h(page,()=>{const g=window.__gym,mats=new Set();let caps=0,pieces=0,bind=0;g.opponent.destruction.costume.root.traverse(m=>{
  if(m.visible&&m.name.startsWith('Section ')&&m.children.length)caps++;
  if(m.isSkinnedMesh&&m.name.includes(' cut ')){pieces++;if(m.geometry.attributes.dqBind)bind++;}
  if(m.isSkinnedMesh)mats.add(m.material.uuid);});
  return {caps,pieces,piecesWithBind:bind,materials:mats.size,severed:[...g.opponent.destruction.severed],stats:g.opponent.destruction.stats()};});
 check(result.sever.severed.includes(4)&&result.sever.caps>=2&&result.sever.pieces>=1&&result.sever.piecesWithBind===result.sever.pieces&&result.sever.materials===1,
  `sever: ${JSON.stringify(result.sever)}`);
 // Look straight at the piece's hole along its normal (the struck side need not face the court camera).
 await h(page,()=>{const s=window.__wh.site(0,0),p=s.p,n=s.n;
  window.__gym.watch([p.x+n.x*.4,Math.max(.1,p.y+n.y*.4),p.z+n.z*.4,p.x,p.y,p.z]);});
 await sleep(200);
 const pieceAt=await h(page,()=>window.__wh.project(window.__wh.site(0,0).p));
 result.pieceHoles=await crop(page,`${actor}-piece-holes`,pieceAt,90);
 await h(page,()=>window.__wh.holes(0,false));await sleep(150);
 result.pieceNoHoles=await crop(page,`${actor}-piece-no-holes`,pieceAt,90,`${actor}-piece-holes`);
 await h(page,()=>window.__wh.holes(0,true));await sleep(150);
 result.pieceHolesAgain=await crop(page,`${actor}-piece-holes-again`,pieceAt,90,`${actor}-piece-holes`);
 await page.screenshot({path:`${output}/${actor}-sever-full.png`});
 await h(page,()=>window.__wh.freeze(false));
 check(result.pieceNoHoles.changedFraction>.03&&result.pieceNoHoles.changedFraction>3*result.pieceHolesAgain.changedFraction,
  `sever: the severed piece's hole is not visible (hidden vs shown changed ${result.pieceNoHoles.changedFraction}, noise ${result.pieceHolesAgain.changedFraction})`);
 // 7. Enter after the sever; the pipeline count must not have moved since Play.
 await page.keyboard.press('Enter');await sleep(400);
 result.afterSeverEnter=await stats();
 phase.end=await h(page,()=>window.__wh.pipelines())-begin;
 result.pipelines=phase;result.pipelineLabels=await h(page,n=>window.__wh.labels.slice(n),beginLabels);
 // Boot warms the first shot's muzzle flash, dust puff and tracer as well (fx.warm), so every pipeline counts.
 check(result.pipelineLabels.length===0,`pipelines created since Play: ${JSON.stringify(phase)} ${JSON.stringify(result.pipelineLabels)}`);

 // ── 9. Shadow: an opening through the hand along the sun leaves a gap in the hand's floor shadow.
 // (A frontal hole near a limb's middle stops inside it; one past the wrist goes through.)
 await h(page,()=>window.__wh.court(1));await sleep(800);
 const shadow=await h(page,()=>{const h=window.__wh,g=window.__gym,d=h.sun(),a=h.bone(0,'leftLowerArm'),b=h.bone(0,'leftHand');
  const p={x:a.x+(b.x-a.x)*1.1,y:a.y+(b.y-a.y)*1.1,z:a.z+(b.z-a.z)*1.1},t=(.01-p.y)/d.y,q={x:p.x+d.x*t,y:.01,z:p.z+d.z*t};
  g.watch([q.x+1.2,2.6,q.z-1.6,q.x-.4,q.y,q.z+.3]);return {p,d,q};});
 await sleep(400);
 await h(page,()=>window.__wh.freeze(true));await sleep(200);
 const qAt=await h(page,q=>window.__wh.project(q),shadow.q);
 result.shadowBefore=await crop(page,`${actor}-shadow-before`,qAt,120);
 await h(page,({p,d})=>window.__wh.direct(0,4,60,{x:p.x-d.x*.3,y:p.y-d.y*.3,z:p.z-d.z*.3},d),shadow);
 await sleep(250);
 result.shadowStats=await stats();
 result.shadowSite=await h(page,()=>window.__wh.site(0));
 result.shadowAfter=await crop(page,`${actor}-shadow-after`,qAt,120,`${actor}-shadow-before`);
 // The natural opening past the wrist removes too little of the hand to show in the Balanced shadow map
 // (1024 texels over 34 m, PCF): widen the same site through the hand to check that holes cut the shadow pass.
 await h(page,()=>{const d=window.__gym.opponent.destruction,s=d.book.sites[0];s.extent.set(.3,.3);s.previous.set(.3,.3);s.reach=.8;d.field.upload();});
 await sleep(250);
 result.shadowWide=await crop(page,`${actor}-shadow-wide`,qAt,120,`${actor}-shadow-before`);
 await sleep(150);
 result.shadowNoise=await crop(page,`${actor}-shadow-noise`,qAt,120,`${actor}-shadow-wide`);
 await page.screenshot({path:`${output}/${actor}-shadow-full.png`});
 await h(page,()=>window.__wh.freeze(false));
 check(result.shadowStats.tears===1,`shadow: the sun-aligned hit opened ${result.shadowStats.tears} sites`);
 check(result.shadowWide.softChangedFraction>.005&&result.shadowWide.softChangedFraction>3*result.shadowNoise.softChangedFraction,
  `shadow: floor crop changed ${(result.shadowWide.softChangedFraction*100).toFixed(2)}% (want > 0.5%, noise ${(result.shadowNoise.softChangedFraction*100).toFixed(2)}%)`);

 // ── 12. Every opponent with 32 sites and 32 stains: GPU and frame time on Balanced.
 await h(page,()=>window.__wh.court(window.__gym.opponents.length));await sleep(600);
 result.filled=await h(page,()=>window.__gym.opponents.map(o=>{const d=o.destruction,m=d.skins[0].mesh,pr=d.skins[0].proxies;
  const bind=m.geometry.attributes.dqBind,nor=m.geometry.attributes.normal,V=()=>m.position.clone();
  for(let k=0,v=0;k<4000&&d.book.sites.length<32;k++){v=(v+7919)%bind.count;
   const p=V().fromBufferAttribute(bind,v),n=V().fromBufferAttribute(nor,v).normalize();
   const {site}=d.book.add(pr.owner[v],pr.dominant[v],p,n,n.clone().negate(),34,false);d.field.addBlood(site.id,p,n,V().set(0,-1,0),d.book.stainSize(site));}
  return d.stats();}));
 check(result.filled.every(s=>s.tears===32&&s.wet===32),`fill: ${JSON.stringify(result.filled)}`);
 await h(page,()=>window.__wh.courtView());await sleep(400);await hideHud(page);await sleep(200);
 await page.screenshot({path:`${output}/${actor}-perf-filled.png`});
 // GPU time is sampled once per 500 ms (one frame, shadow-map frames or not), so one 8 s window swings
 // by about 0.3 ms: take three windows and compare their median p50.
 result.perfWindows=[];for(let k=0;k<3;k++)result.perfWindows.push(await frameStats(page));
 result.perfFilled={...result.perfWindows[1],gpuP50:percentile(result.perfWindows.map(w=>w.gpuP50),.5),
  frameP95:percentile(result.perfWindows.map(w=>w.frameP95),.5),gpuP50s:result.perfWindows.map(w=>w.gpuP50)};
 let baseline=null;try{baseline=JSON.parse(await readFile(`${process.env.RIO_CAPTURES??'artifacts/combat-wounds'}/wp0/baseline.json`,'utf8')).results.find(r=>r.actor===actor);}catch{}
 const base=baseline?.perf?.[`opponents${baseline.opponents}`];
 result.perfBaseline=base??null;
 if(base){
  check(result.perfFilled.gpuP50<=base.gpuP50+1.8,`GPU p50 ${result.perfFilled.gpuP50} ms > baseline ${base.gpuP50} + 1.8`);
 } else failures.push('no wp0 baseline.json to compare GPU time against');
 check(result.perfFilled.frameP95<=17.5,`frame p95 ${result.perfFilled.frameP95} ms > 17.5`);
 // ── 11. Enter clears everything and the chest looks as it did before the hits. Frames are stepped by hand
 // (fixed 1/60 s) from each reset, so the idle pose is the same in both captures.
 const ticks=n=>h(page,async n=>{for(let k=0;k<n;k++)await window.__gym.tick();},n);
 // Hit zones read (0,-20,0) until the first step after a reset: step, then place the camera.
 await h(page,()=>{window.__wh.court(1);window.__gym.manual();});await ticks(5);
 await h(page,()=>window.__wh.chestView(0));await ticks(35);
 const at0=await h(page,()=>window.__wh.project(window.__gym.sim.hitZonePosition(1,0)));
 result.enterBefore=await crop(page,`${actor}-enter-before`,at0,240);
 await h(page,()=>window.__wh.injure(0,1,34));await ticks(15);
 await h(page,()=>window.__wh.injure(0,1,34));await ticks(40);
 result.enterHit=await crop(page,`${actor}-enter-hit`,at0,240,`${actor}-enter-before`);
 await page.keyboard.press('Enter');
 await h(page,()=>window.__wh.court(1));await ticks(5);
 await h(page,()=>window.__wh.chestView(0));await ticks(35);
 result.afterEnter=await stats();
 result.enterAfter=await crop(page,`${actor}-enter-after`,at0,240,`${actor}-enter-before`);
 check(result.enterHit.meanAbsDelta>3,`Enter: the hits did not change the chest crop (${result.enterHit.meanAbsDelta})`);
 check(result.afterEnter.tears===0&&result.afterEnter.wet===0&&result.afterEnter.wounds===0,`Enter left ${JSON.stringify(result.afterEnter)}`);
 check(result.enterAfter.meanAbsDelta<3,`Enter: chest crop differs by ${result.enterAfter.meanAbsDelta?.toFixed(2)} (>= 3) from before the hits`);
 result.errors=errors;if(errors.length)failures.push(`page errors: ${errors.join(' | ')}`);
 await page.close();
 return result;
}

// In-page helpers for --wp 4 (after woundHelpers()).
function interiorHelpers() {
  const g=window.__gym,h=window.__wh;
  const V=()=>g.camera.position.clone(),M=()=>g.camera.matrix.clone();
  // Force every opponent's interior shown (true) or hidden (false), or give it back to the wound rule (null).
  h.anatomy=on=>{for(const o of g.opponents){const d=o.destruction;if(!d)continue;
   if(on===null){delete d.expose;d.expose();}else{d.expose=()=>{};for(const p of d.anatomy)p.mesh.visible=on;}}};
  h.exposed=(i=0)=>g.opponents[i].destruction.anatomy.filter(p=>p.mesh.visible).map(p=>p.key);
  // Draw calls and triangles over a dozen frames (shadow-map frames differ: min and max).
  h.info=async()=>{const r=g.renderer.info.render,d=[],t=[];
   for(let k=0;k<12;k++){await new Promise(q=>requestAnimationFrame(q));d.push(r.drawCalls);t.push(r.triangles);}
   return {draws:[Math.min(...d),Math.max(...d)],triangles:[Math.min(...t),Math.max(...t)]};};
  // Two sidearm-class hits straight into opponent i's chest skin: one merged grade-3 opening.
  h.openTorso=i=>{const p=h.chestPoint(i),f=h.front(i);for(let k=0;k<2;k++)h.direct(i,1,34,p,{x:-f.x,y:0,z:-f.z});};
  // A skinned vertex's world transform: sum(w * bone.matrixWorld * boneInverse) (attached mode, identity bind).
  const skinMatrix=(out,m,bones,inv,si,sw,v)=>{out.elements.fill(0);
   for(let j=0;j<4;j++){const w=sw[4*v+j];if(!w)continue;m.multiplyMatrices(bones[si[4*v+j]].matrixWorld,inv[si[4*v+j]]);for(let e=0;e<16;e++)out.elements[e]+=w*m.elements[e];}
   return out;};
  // Registration (cm) of n vertices per interior segment (400: a sparser sample missed a 10 cm groin outlier). own and
  // any: the interior vertex's own skin transform applied
  // to the nearest skin vertex (bind space) against that skin vertex's skinned position; own = nearest of the segment's
  // link (0 for the trunk and head, which copy those weights), any = nearest of the whole shell (the WP3 rigid-mount
  // measure). local (asserted): the interior vertex's world position against where each of its 8 nearest skin vertices
  // of any link carries it (that skin vertex's transform applied to the interior vertex), averaged: independent of the
  // weights chosen, it measures how far the anatomy slides against the skin around it. spread: how far those 8 carried
  // positions lie from their own mean, about the least local any single transform can reach;
  // excess = local - spread per vertex. over2: vertices with local > 2 cm, and the largest excess among them.
  h.registration=(i=0,N=400)=>{
   const d=g.opponents[i].destruction,shell=d.skins[0].mesh,pr=d.skins[0].proxies,bind=shell.geometry.attributes.dqBind.array;
   const ssi=shell.geometry.attributes.skinIndex.array,ssw=shell.geometry.attributes.skinWeight.array,sb=shell.skeleton.bones,sinv=shell.skeleton.boneInverses;
   d.costume.root.updateMatrixWorld(true);
   const m=M(),acc=M(),ms=M(),x=V(),y=V(),out={},K=8;
   for(const part of d.anatomy){
    const geo=part.geometry,pos=geo.attributes.position.array,si=geo.attributes.skinIndex.array,sw=geo.attributes.skinWeight.array,n=pos.length/3;
    const bones=part.mesh.skeleton.bones,inv=part.mesh.skeleton.boneInverses,own=[],any=[],local=[],spread=[],excess=[];
    for(let k=0;k<N;k++){
     const v=Math.floor((k+.5)/N*n),q=[pos[3*v],pos[3*v+1],pos[3*v+2]];
     skinMatrix(acc,m,bones,inv,si,sw,v);
     const world=V().set(...q).applyMatrix4(acc),near=[];
     for(const [list,errors] of [[pr.members[part.link],own],[null,any]]){
      let best=-1,bd=Infinity;
      const test=s=>{const dx=bind[3*s]-q[0],dy=bind[3*s+1]-q[1],dz=bind[3*s+2]-q[2],dd=dx*dx+dy*dy+dz*dz;if(dd<bd){bd=dd;best=s;}
       if(!list&&(near.length<K||dd<near[K-1][0])){near.push([dd,s]);near.sort((a,b)=>a[0]-b[0]);near.length=Math.min(near.length,K);}};
      if(list)for(const s of list)test(s);else for(let s=0;s<bind.length/3;s++)test(s);
      x.set(bind[3*best],bind[3*best+1],bind[3*best+2]).applyMatrix4(acc);
      errors.push(x.distanceTo(shell.localToWorld(shell.getVertexPosition(best,y))));
     }
     const carried=near.map(([,s])=>V().set(...q).applyMatrix4(skinMatrix(ms,m,sb,sinv,ssi,ssw,s)));
     const centre=carried.reduce((c,p)=>c.addScaledVector(p,1/carried.length),V().set(0,0,0));
     local.push(carried.reduce((sum,p)=>sum+p.distanceTo(world),0)/carried.length);
     spread.push(carried.reduce((sum,p)=>sum+p.distanceTo(centre),0)/carried.length);excess.push(local.at(-1)-spread.at(-1));
    }
    const over=local.map((l,k)=>l>.02?excess[k]:null).filter(e=>e!==null);
    const stat=e=>{e.sort((a,b)=>a-b);return {median:+(e[N>>1]*100).toFixed(2),p90:+(e[Math.floor(N*.9)]*100).toFixed(2),max:+(e[N-1]*100).toFixed(2)};};
    out[part.key]={own:stat(own),any:stat(any),local:stat(local),spread:stat(spread),excess:stat(excess),
     over2:{count:over.length,maxExcess:+(Math.max(0,...over)*100).toFixed(2)}};
   }
   return out;
  };
  // Longest interior triangle edge (m) in world space over every segment, its weights as mounted (original) or as now
  // (after a sever rewrote them): a segment spanning a cut stretches metres from the stump to the piece.
  h.stretch=(i=0,original=false)=>{
   const d=g.opponents[i].destruction,m=M(),acc=M(),p=[V(),V(),V()];
   d.costume.root.updateMatrixWorld(true);
   let max=0,key=null;
   for(const part of d.anatomy){
    const geo=original?part.source:part.geometry,pos=part.geometry.attributes.position.array,index=part.geometry.index.array;
    const si=geo.attributes.skinIndex.array,sw=geo.attributes.skinWeight.array,bones=part.mesh.skeleton.bones,inv=part.mesh.skeleton.boneInverses;
    const world=new Float32Array(pos.length);
    for(let v=0;v<pos.length/3;v++){p[0].set(pos[3*v],pos[3*v+1],pos[3*v+2]).applyMatrix4(skinMatrix(acc,m,bones,inv,si,sw,v)).toArray(world,3*v);}
    for(let t=0;t<index.length;t+=3){for(let k=0;k<3;k++)p[k].fromArray(world,3*index[t+k]);
     const e=Math.max(p[0].distanceTo(p[1]),p[1].distanceTo(p[2]),p[2].distanceTo(p[0]));if(e>max){max=e;key=part.key;}}
   }
   return {max:+max.toFixed(3),key};
  };
  // Opponent 0 held aiming (passive mode clears the flag every step) or ducking.
  h.pose=name=>{const o=g.sim.opponentAt(0),sim=g.sim;sim.step0??=sim.step.bind(sim);
   sim.step=name==='aim'?(...a)=>{const r=sim.step0(...a);o.aim=true;return r;}:sim.step0;
   if(name==='crouch'){o.state='duck';o.t=999;}else{o.state='idle';o.t=999;}};
}

async function wp4(browser,actor) {
 const {page,errors}=await boot(browser,actor),result={actor},failures=result.failures=[];
 const check=(ok,message)=>{if(!ok)failures.push(message);};
 await h(page,woundHelpers);await h(page,interiorHelpers);
 const begin=await h(page,()=>window.__wh.pipelines()),beginLabels=await h(page,()=>window.__wh.labels.length);
 const stats=(i=0)=>h(page,i=>window.__gym.opponents[i].destruction.stats(),i);
 result.segments=await h(page,()=>window.__gym.opponent.destruction.anatomy.map(p=>({key:p.key,triangles:p.geometry.index.count/3,vertices:p.geometry.attributes.position.count})));

 // ── 1. Containment: every segment forced visible with no site draws nothing (whole body, frozen pose).
 await h(page,()=>window.__wh.court(1));await sleep(600);await hideHud(page);
 await h(page,()=>{const g=window.__gym,c=g.sim.hitZonePosition(1,0),f=window.__wh.front(0);g.watch([c.x+f.x*2.6,1,c.z+f.z*2.6,c.x,.85,c.z]);});
 await sleep(400);await h(page,()=>window.__wh.freeze(true));await sleep(200);
 const body=await h(page,()=>window.__wh.project(window.__gym.sim.hitZonePosition(1,0)));
 result.bodyHidden=await cropRect(page,`${actor}-body-hidden`,{x:body.x-160,y:0,w:320,h:720});
 await h(page,()=>window.__wh.anatomy(true));await sleep(200);
 result.bodyForced=await cropRect(page,`${actor}-body-forced`,{x:body.x-160,y:0,w:320,h:720},`${actor}-body-hidden`);
 await h(page,()=>window.__wh.anatomy(null));await h(page,()=>window.__wh.freeze(false));
 check(result.bodyForced.meanAbsDelta<1,`containment: every segment shown with 0 sites changed the body crop by ${result.bodyForced.meanAbsDelta}`);

 // ── 2, 4. Two deep torso hits: the torso interior is drawn inside the opening, and no pipeline is built for it.
 await h(page,()=>window.__wh.court(1));await sleep(600);
 await h(page,()=>window.__wh.chestView(0));await sleep(500);
 const at=await h(page,()=>window.__wh.project(window.__wh.chestPoint(0)));
 result.holeBefore=await crop(page,`${actor}-hole-before`,at,120);
 await h(page,()=>{window.__gym.workshop.blood=false;window.__wh.injureChest(0);});await sleep(150);
 await h(page,()=>window.__wh.injureChest(0));await sleep(700);
 await h(page,()=>window.__wh.freeze(true));await sleep(200);
 result.statsOpen=await stats();result.exposedOpen=await h(page,()=>window.__wh.exposed(0));result.siteOpen=await h(page,()=>window.__wh.site(0));
 const holeAt=await h(page,s=>window.__wh.project(s.p),result.siteOpen);
 result.hole=await crop(page,`${actor}-hole-open`,holeAt,120);
 await page.screenshot({path:`${output}/${actor}-open-full.png`});
 await h(page,()=>window.__wh.anatomy(false));await sleep(200);
 result.holeNoInterior=await crop(page,`${actor}-hole-no-interior`,holeAt,120,`${actor}-hole-open`);
 await h(page,()=>window.__wh.anatomy(null));await sleep(200);
 result.holeAgain=await crop(page,`${actor}-hole-again`,holeAt,120,`${actor}-hole-open`);
 await h(page,()=>window.__wh.freeze(false));
 result.pipelinesFirstDeepWound=await h(page,()=>window.__wh.pipelines())-begin;
 check(result.exposedOpen.includes('torso'),`open torso: exposed ${JSON.stringify(result.exposedOpen)}`);
 check(result.exposedOpen.every(k=>k==='torso'||k==='pelvis'),`open torso shows another link's interior: ${JSON.stringify(result.exposedOpen)}`);
 check(result.hole.bone>=150,`open torso: ${result.hole.bone} bone-ish pixels in the hole crop (< 150)`);
 check(result.hole.redFraction>=.03,`open torso: red ${(result.hole.redFraction*100).toFixed(1)}% of the hole crop (< 3%)`);
 check(result.holeNoInterior.meanAbsDelta>15,`open torso: hiding the interior changed the hole crop by ${result.holeNoInterior.meanAbsDelta?.toFixed(1)} (<= 15)`);
 check(result.pipelinesFirstDeepWound===0,`pipelines built through the first deep wound: ${result.pipelinesFirstDeepWound}`);

 // ── 8. Target look: the chest after 3 sidearm hits, next to the workshop capture.
 await h(page,()=>window.__wh.court(1));await sleep(600);
 await h(page,()=>{window.__gym.workshop.blood=true;window.__wh.chestView(0,.9);});await sleep(400);
 for(let k=0;k<3;k++){await h(page,()=>window.__wh.injureChest(0));await sleep(250);}
 await sleep(900);
 result.statsThree=await stats();
 const court=await page.screenshot();
 await writeFile(`${output}/${actor}-three-hits.png`,court);
 // The workshop capture to compare with: $RIO_TARGET, else workshop-shots-zoom.png beside the captures folder.
 const target=await readFile(process.env.RIO_TARGET??`${process.env.RIO_CAPTURES??'artifacts/combat-wounds'}/../workshop-shots-zoom.png`).catch(()=>null);
 result.targetCompare=!!target;
 if(target){
  const pair=await h(page,async([a,b])=>{const load=async b64=>createImageBitmap(new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'image/png'}));
   const [x,y]=await Promise.all([load(a),load(b)]),c=new OffscreenCanvas(1280,360),k=c.getContext('2d');
   k.drawImage(x,0,0,640,360);k.drawImage(y,640,0,640,360);const blob=await c.convertToBlob({type:'image/png'});
   return btoa(Array.from(new Uint8Array(await blob.arrayBuffer()),v=>String.fromCharCode(v)).join(''));},[target.toString('base64'),court.toString('base64')]);
  await writeFile(`${output}/${actor}-target-compare.png`,Buffer.from(pair,'base64'));
 }

 // ── 3. Registration at idle, aiming, crouched and after a settled ragdoll.
 result.registration={};
 for(const pose of ['idle','aim','crouch']){
  await h(page,()=>window.__wh.court(1));await h(page,pose=>window.__wh.pose(pose),pose);await sleep(1500);
  result.registration[pose]=await h(page,()=>window.__wh.registration(0));
 }
 await h(page,()=>window.__wh.pose('idle'));
 await h(page,()=>window.__wh.court(1));await sleep(400);
 await h(page,()=>{const g=window.__gym,e=g.sim.enemies[0],p=g.sim.hitZonePosition(1,0);g.sim.damageEnemy(e,1,e.state.hp,{x:0,y:0,z:-1},{x:p.x,y:p.y,z:p.z});});
 await page.waitForFunction(()=>window.__gym.sim.opponentAt(0).settled,null,{timeout:15000});await sleep(300);
 result.registration.ragdoll=await h(page,()=>window.__wh.registration(0));
 const limbs=['armL','foreL','armR','foreR','legL','shinL','legR','shinR'];
 // Within 2 cm, or, where the skin around the vertex itself disagrees by more (a bent knee, the hip of a settled ragdoll,
 // which sinks 14-22 cm and bends past the rig's range), no more than 0.5 cm worse than that disagreement.
 for(const pose of ['idle','aim','crouch','ragdoll'])for(const key of limbs){const r=result.registration[pose][key];
  check(r&&r.over2.maxExcess<=.5,`registration ${pose} ${key}: ${r?.over2.count} of 400 vertices over 2 cm (local max ${r?.local.max}, spread max ${r?.spread.max}), up to ${r?.over2.maxExcess} cm past the skin's own spread (> 0.5)`);}
 result.registrationOver2cm=Object.fromEntries(['idle','aim','crouch','ragdoll'].map(pose=>[pose,limbs.filter(key=>result.registration[pose][key].over2.count)
  .map(key=>`${key} ${result.registration[pose][key].over2.count} over, local max ${result.registration[pose][key].local.max} cm, spread max ${result.registration[pose][key].spread.max} cm`)]));

 // ── 5. Every opponent with an open torso: draw calls, triangles and GPU against the WP0 baseline.
 await h(page,()=>window.__wh.court(window.__gym.opponents.length));await sleep(700);
 await h(page,()=>{const g=window.__gym;for(let i=0;i<g.sim.opponentCount;i++)window.__wh.openTorso(i);});await sleep(300);
 result.openTorsos=await h(page,()=>window.__gym.opponents.map((_,i)=>({stats:window.__gym.opponents[i].destruction.stats(),exposed:window.__wh.exposed(i)})));
 check(result.openTorsos.every(o=>o.exposed.includes('torso')),`open torsos: ${JSON.stringify(result.openTorsos.map(o=>o.exposed))}`);
 await h(page,()=>window.__wh.courtView());await sleep(400);await hideHud(page);await sleep(200);
 await page.screenshot({path:`${output}/${actor}-perf-open.png`});
 await h(page,()=>window.__wh.freeze(true));await sleep(150);
 result.infoShown=await h(page,()=>window.__wh.info());
 await h(page,()=>window.__wh.anatomy(false));result.infoHidden=await h(page,()=>window.__wh.info());
 await h(page,()=>window.__wh.anatomy(null));await h(page,()=>window.__wh.freeze(false));
 const n=result.openTorsos.length;
 result.perWoundedBody={draws:(result.infoShown.draws[1]-result.infoHidden.draws[1])/n,triangles:(result.infoShown.triangles[1]-result.infoHidden.triangles[1])/n};
 result.perfWindows=[];for(let k=0;k<3;k++)result.perfWindows.push(await frameStats(page));
 result.perf={...result.perfWindows[1],gpuP50:percentile(result.perfWindows.map(w=>w.gpuP50),.5),
  frameP95:percentile(result.perfWindows.map(w=>w.frameP95),.5),gpuP50s:result.perfWindows.map(w=>w.gpuP50)};
 let baseline=null;try{baseline=JSON.parse(await readFile(`${process.env.RIO_CAPTURES??'artifacts/combat-wounds'}/wp0/baseline.json`,'utf8')).results.find(r=>r.actor===actor);}catch{}
 const base=baseline?.perf?.[`opponents${n}`];result.perfBaseline=base??null;
 if(base){
  check(result.perf.gpuP50<=base.gpuP50+2.5,`GPU p50 ${result.perf.gpuP50} ms > baseline ${base.gpuP50} + 2.5`);
  check(result.perf.drawCalls[1]<=base.drawCalls[1]+12,`draw calls ${result.perf.drawCalls} > baseline ${base.drawCalls} + 12`);
 } else failures.push(`no wp0 baseline with ${n} opponents to compare against`);
 check(result.perf.frameP95<=17.5,`frame p95 ${result.perf.frameP95} ms > 17.5`);

 // ── 6. Sever every link of an opponent with an open torso.
 await h(page,()=>window.__wh.court(1));await sleep(500);
 await h(page,()=>window.__wh.openTorso(0));await sleep(200);
 result.stretchIntact=await h(page,()=>window.__wh.stretch(0));
 result.sever=await h(page,async()=>{const g=window.__gym,sim=g.sim,enemy=sim.enemies[0];
  const at={x:enemy.state.pos.x,y:1.3,z:enemy.state.pos.z},dir={x:0,y:0,z:-1};
  for(const link of [4,3,6,5,8,7,10,9,2,1])sim.injure(enemy,link,220,dir,at);
  await new Promise(r=>setTimeout(r,1800));
  return {stats:g.opponent.destruction.stats(),severed:[...g.opponent.destruction.severed],exposed:window.__wh.exposed(0)};});
 await page.screenshot({path:`${output}/${actor}-sever-all.png`});
 check(result.sever.severed.length===10&&result.sever.stats.organs>=9&&result.sever.stats.lowestOrgan>0,`sever: ${JSON.stringify(result.sever)}`);
 // No interior triangle spans a cut: every segment forced on, seen from above, and its longest world edge against the
 // intact body's (the weights as mounted would stretch from each stump to its piece).
 result.stretchSevered=await h(page,()=>window.__wh.stretch(0));
 result.stretchUncut=await h(page,()=>window.__wh.stretch(0,true));
 await h(page,()=>{const g=window.__gym,p=g.sim.opponentAt(0).pos;window.__wh.freeze(true);window.__wh.anatomy(true);g.watch([p.x+.3,3.4,p.z+.3,p.x,0,p.z]);});
 await sleep(300);await hideHud(page);await page.screenshot({path:`${output}/${actor}-sever-all-top.png`});
 await h(page,()=>{window.__wh.anatomy(null);window.__wh.freeze(false);window.__gym.watch(null);});
 check(result.stretchSevered.max<=result.stretchIntact.max+.05,
  `sever: an interior edge stretches ${result.stretchSevered.max} m (${result.stretchSevered.key}) against ${result.stretchIntact.max} m intact`);

 // ── 7. Enter hides every segment and the chest looks as before (frames stepped by hand, as in --wp 2).
 const ticks=k=>h(page,async k=>{for(let i=0;i<k;i++)await window.__gym.tick();},k);
 await h(page,()=>{window.__wh.court(1);window.__gym.manual();});await ticks(5);
 await h(page,()=>window.__wh.chestView(0));await ticks(35);
 const at0=await h(page,()=>window.__wh.project(window.__gym.sim.hitZonePosition(1,0)));
 result.enterBefore=await crop(page,`${actor}-enter-before`,at0,240);
 await h(page,()=>window.__wh.injureChest(0));await ticks(15);
 await h(page,()=>window.__wh.injureChest(0));await ticks(40);
 result.enterExposed=await h(page,()=>window.__wh.exposed(0));
 result.enterHit=await crop(page,`${actor}-enter-hit`,at0,240,`${actor}-enter-before`);
 await page.keyboard.press('Enter');
 await h(page,()=>window.__wh.court(1));await ticks(5);
 await h(page,()=>window.__wh.chestView(0));await ticks(35);
 result.afterEnter={stats:await stats(),shown:await h(page,()=>window.__gym.opponents.flatMap(o=>o.destruction.anatomy.filter(p=>p.mesh.visible).map(p=>p.key)))};
 result.enterAfter=await crop(page,`${actor}-enter-after`,at0,240,`${actor}-enter-before`);
 check(result.enterExposed.includes('torso')&&result.enterHit.meanAbsDelta>3,`Enter: the hits did not open the chest (${JSON.stringify(result.enterExposed)}, ${result.enterHit.meanAbsDelta})`);
 check(result.afterEnter.shown.length===0&&result.afterEnter.stats.tears===0,`Enter left ${JSON.stringify(result.afterEnter)}`);
 check(result.enterAfter.meanAbsDelta<3,`Enter: chest crop differs by ${result.enterAfter.meanAbsDelta?.toFixed(2)} (>= 3) from before the hits`);

 result.pipelines=await h(page,()=>window.__wh.pipelines())-begin;result.pipelineLabels=await h(page,n=>window.__wh.labels.slice(n),beginLabels);
 check(result.pipelineLabels.length===0,`pipelines created since Play: ${result.pipelines} ${JSON.stringify(result.pipelineLabels)}`);
 result.errors=errors;if(errors.length)failures.push(`page errors: ${errors.join(' | ')}`);
 await page.close();
 return result;
}

// In-page helpers for --wp 5 (after woundHelpers()).
function streamHelpers() {
  const g=window.__gym,h=window.__wh,s=g.workshop.streams,place=s.place.bind(s);
  // Every parcel birth: time, owner (opponent index), jet or spray, point and launch velocity.
  h.births=[];
  s.place=(owner,p,v,size,jet)=>{const d=place(owner,p,v,size,jet);
   h.births.push({t:performance.now(),actor:g.opponents.findIndex(o=>o.destruction===owner),jet,p:{x:p.x,y:p.y,z:p.z},vy:v.y});return d;};
  h.streams=()=>({parcels:s.parcels.length,emitters:s.emitters.length,born:s.born,beads:s.beads.count,strands:s.strands.count,
   perActor:g.opponents.map(o=>s.parcels.filter(d=>d.owner===o.destruction).length)});
  // Parcels at least 0.2 s old, and how many of them fall.
  h.falling=()=>{const old=s.parcels.filter(d=>d.age>=.2);return {old:old.length,down:old.filter(d=>d.v.y<0).length};};
  h.showStreams=on=>{s.beads.visible=s.strands.visible=on;};
  // A camera on opponent i's chest bone wherever it went, from the player's side of the court.
  h.follow=(i=0,distance=1.8)=>{const c=h.bone(i,'chest'),p=g.sim.player.pos,dx=p.x-c.x,dz=p.z-c.z,l=Math.hypot(dx,dz)||1;
   g.watch([c.x+dx/l*distance,Math.max(.5,c.y+.7),c.z+dz/l*distance,c.x,c.y-.25,c.z]);};
  // Effects update time per frame: every opponent's destruction.update plus workshop.update (streams included).
  h.fxTimes=[];h.fxOnly=[];let acc=0;
  for(const o of g.opponents){const d=o.destruction;if(!d||d.fxTimed)continue;d.fxTimed=true;const u=d.update.bind(d);
   d.update=(...a)=>{const t=performance.now();u(...a);acc+=performance.now()-t;};}
  const wu=g.workshop.update.bind(g.workshop);
  g.workshop.update=(...a)=>{const t=performance.now();wu(...a);const w=performance.now()-t;h.fxTimes.push(acc+w);h.fxOnly.push(w);acc=0;};
}

async function wp5(browser,actor) {
 const {page,errors,early}=await boot(browser,actor,page=>h(page,()=>{const g=window.__gym,s=g.workshop.streams;
  return {beads:!!s.beads.instanceColor,strands:!!s.strands.instanceColor,inScene:s.beads.parent===g.scene&&s.strands.parent===g.scene};}));
 const result={actor,beforePlay:early},failures=result.failures=[];
 const check=(ok,message)=>{if(!ok)failures.push(message);};
 check(early.beads&&early.strands&&early.inScene,`stream meshes before Play: ${JSON.stringify(early)}`);
 await h(page,woundHelpers);await h(page,interiorHelpers);await h(page,streamHelpers);
 const begin=await h(page,()=>window.__wh.pipelines()),beginLabels=await h(page,()=>window.__wh.labels.length);
 const stats=(i=0)=>h(page,i=>window.__gym.opponents[i].destruction.stats(),i);

 // ── Deep torso hit: parcels born in 1.5 s, falling parcels, and the crop 0-25 cm below the wound.
 await h(page,()=>window.__wh.court(1));await sleep(600);await hideHud(page);
 await h(page,()=>window.__wh.chestView(0));await sleep(500);
 const band=await h(page,()=>{const h=window.__wh,p=h.chestPoint(0),a=h.project(p),b=h.project({x:p.x,y:p.y-.25,z:p.z});
  const f=h.front(0),c=h.project({x:p.x-f.z*.1,y:p.y,z:p.z+f.x*.1}),half=Math.max(12,Math.abs(c.x-a.x));
  return {x:a.x-half,y:a.y,w:2*half,h:b.y-a.y};});
 result.band=band;
 result.bandBefore=await cropRect(page,`${actor}-below-before`,band);
 const t0=await h(page,()=>{window.__wh.births.length=0;window.__wh.injureChest(0);return performance.now();});
 const samples=[];
 for(let k=0;k<15;k++){await sleep(100);samples.push(await h(page,()=>window.__wh.falling()));
  if(k===4){result.bandAfter=await cropRect(page,`${actor}-below-after`,band,`${actor}-below-before`);
   result.bandBlood=await blood(page,`${actor}-below-after`,`${actor}-below-before`);
   await page.screenshot({path:`${output}/${actor}-stream-front.png`});
   await h(page,()=>window.__wh.freeze(true));await sleep(80);
   await h(page,()=>window.__wh.showStreams(false));await sleep(80);
   result.bandNoStreams=await cropRect(page,`${actor}-below-no-streams`,band,`${actor}-below-after`);
   await h(page,()=>window.__wh.showStreams(true));await h(page,()=>window.__wh.freeze(false));}
 }
 result.statsHit=await stats();
 result.births=await h(page,t0=>{const b=window.__wh.births.filter(b=>b.actor===0&&b.t-t0<=1500);return {all:b.length,jet:b.filter(b=>b.jet).length,spray:b.filter(b=>!b.jet).length};},t0);
 result.falling=samples.reduce((a,s)=>({old:a.old+s.old,down:a.down+s.down}),{old:0,down:0});
 result.fallingFraction=result.falling.old?result.falling.down/result.falling.old:null;
 check(result.statsHit.deep>=1,`deep torso hit: ${JSON.stringify(result.statsHit)}`);
 check(result.births.all>=40,`deep torso hit: ${result.births.all} parcels in 1.5 s (< 40)`);
 check(result.fallingFraction!==null&&result.fallingFraction>=.7,`falling: ${result.falling.down} of ${result.falling.old} parcels older than 0.2 s fall (< 70%)`);
 check(result.bandBlood.fraction>=.01,`below the wound: new blood ${(result.bandBlood.fraction*100).toFixed(2)}% of the crop (< 1%)`);
 check(result.bandAfter.white<=10,`below the wound: ${result.bandAfter.white} white pixels (> 10; ${result.bandBefore.white} before)`);
 // A side view of the stream falling from the chest.
 await h(page,()=>{const g=window.__gym,h=window.__wh,c=h.chestPoint(0),f=h.front(0);
  g.watch([c.x+f.z*1.3+f.x*.35,c.y-.2,c.z-f.x*1.3+f.z*.35,c.x+f.x*.3,c.y-.45,c.z+f.z*.3]);});
 await h(page,()=>window.__wh.injureChest(0,50));await sleep(450);
 await page.screenshot({path:`${output}/${actor}-stream-side.png`});
 result.streamsSide=await h(page,()=>window.__wh.streams());

 // ── Follow: a grade-3 outlet on the chest while the body falls as a ragdoll; jets are born where the chest is.
 await h(page,()=>window.__wh.court(1));await sleep(500);
 await h(page,()=>window.__wh.chestView(0,1.6));await sleep(300);
 await h(page,()=>{window.__wh.injureChest(0,50);});await sleep(200);
 // The measurement runs in the page every frame while the captures are taken from here.
 await h(page,()=>{const g=window.__gym,h=window.__wh,e=g.sim.enemies[0],p=g.sim.hitZonePosition(1,0);
  const chest=()=>h.bone(0,'chest'),start=chest();h.births.length=0;
  g.sim.damageEnemy(e,1,e.state.hp,{x:0,y:0,z:-1},{x:p.x,y:p.y,z:p.z});
  h.followRun=(async()=>{let worst=0,travel=0,n=0;const until=performance.now()+2400;
   while(performance.now()<until){await new Promise(r=>requestAnimationFrame(r));const c=chest();travel=Math.max(travel,Math.hypot(c.x-start.x,c.y-start.y,c.z-start.z));
    h.follow(0,1.8);
    for(const b of h.births.splice(0))if(b.jet&&b.actor===0){n++;worst=Math.max(worst,Math.hypot(b.p.x-c.x,b.p.y-c.y,b.p.z-c.z));}}
   return {jets:n,worstFromChest:+worst.toFixed(3),chestTravel:+travel.toFixed(3),ragdoll:g.sim.opponentAt(0).ragdoll};})();});
 for(const ms of [350,900,2000]){await sleep(ms===350?350:ms===900?550:1100);await page.screenshot({path:`${output}/${actor}-ragdoll-bleed-${ms}.png`});}
 result.follow=await h(page,()=>window.__wh.followRun);
 check(result.follow.jets>=20&&result.follow.chestTravel>.3&&result.follow.worstFromChest<.4,`ragdoll follow: ${JSON.stringify(result.follow)}`);
 // A forearm cut: both ends jet for 5.2 s (ids -1..-99) and drip for 9 s (ids -100 and below, since --wp 6).
 await h(page,()=>window.__wh.court(1));await sleep(500);
 await h(page,()=>window.__wh.chestView(0,1.6));await sleep(300);
 await h(page,()=>{const g=window.__gym,p=g.sim.hitZonePosition(4,0);window.__wh.births.length=0;g.sim.injure(g.sim.enemies[0],4,220,{x:0,y:0,z:-1},{x:p.x,y:p.y,z:p.z});});
 await sleep(250);await h(page,()=>window.__wh.follow(0,1.6));await sleep(450);
 result.sever=await h(page,()=>{const s=window.__gym.workshop.streams;return {severed:[...window.__gym.opponent.destruction.severed],
  ends:s.emitters.filter(e=>e.id<0&&e.id>-100).length,drips:s.emitters.filter(e=>e.id<=-100).length,jets:window.__wh.births.filter(b=>b.jet).length};});
 await page.screenshot({path:`${output}/${actor}-sever-bleed.png`});
 check(result.sever.severed.includes(4)&&result.sever.ends===2&&result.sever.drips===2&&result.sever.jets>=10,`sever ends: ${JSON.stringify(result.sever)}`);

 // ── Every opponent bleeding from an open torso (grade 3) and a grade-2 thigh: effects update time and fair shares.
 await h(page,()=>window.__wh.court(window.__gym.opponents.length));await sleep(700);
 await h(page,()=>{const g=window.__gym,h=window.__wh;for(let i=0;i<g.sim.opponentCount;i++){h.openTorso(i);
  const p=g.sim.hitZonePosition(7,i),f=h.front(i);h.direct(i,7,34,p,{x:-f.x,y:0,z:-f.z});}});
 await h(page,()=>window.__wh.courtView());await sleep(1500);
 await h(page,()=>{window.__wh.fxTimes.length=0;window.__wh.fxOnly.length=0;});
 const shares=[];for(let k=0;k<8;k++){await sleep(500);shares.push(await h(page,()=>window.__wh.streams()));}
 await page.screenshot({path:`${output}/${actor}-court-bleeding.png`});
 const times=await h(page,()=>window.__wh.fxTimes.slice()),only=await h(page,()=>window.__wh.fxOnly.slice());
 result.bleedingOpponents=await h(page,()=>window.__gym.sim.opponentCount);
 result.effectsMs={frames:times.length,p50:+percentile(times,.5).toFixed(3),p95:+percentile(times,.95).toFixed(3),max:+Math.max(...times).toFixed(3),
  workshopOnlyP95:+percentile(only,.95).toFixed(3)};
 result.shares=shares;
 check(result.effectsMs.frames>=60&&result.effectsMs.p95<=.5,`effects update p95 ${result.effectsMs.p95} ms over ${result.effectsMs.frames} frames (> 0.5)`);
 check(shares.every(s=>s.perActor.slice(0,result.bleedingOpponents).every(n=>n<=Math.floor(384/result.bleedingOpponents))),`fair shares exceeded: ${JSON.stringify(shares.map(s=>s.perActor))}`);
 check(shares.some(s=>s.perActor.slice(0,result.bleedingOpponents).every(n=>n>0)),`not every opponent bleeds: ${JSON.stringify(shares.map(s=>s.perActor))}`);

 // ── Saturation: eight grade-3 outlets on every opponent ask for more than the pool; each body keeps its share.
 await h(page,()=>{const g=window.__gym,h=window.__wh;for(let i=0;i<g.sim.opponentCount;i++)for(const link of [0,2,3,4,5,6,8,10]){
  const p=g.sim.hitZonePosition(link,i),f=h.front(i);h.direct(i,link,50,p,{x:-f.x,y:0,z:-f.z});}});
 await sleep(1000);await h(page,()=>{window.__wh.fxTimes.length=0;window.__wh.fxOnly.length=0;});
 const full=[];for(let k=0;k<6;k++){await sleep(400);full.push(await h(page,()=>window.__wh.streams()));}
 await page.screenshot({path:`${output}/${actor}-court-saturated.png`});
 const fullTimes=await h(page,()=>window.__wh.fxTimes.slice()),fullOnly=await h(page,()=>window.__wh.fxOnly.slice());
 const share=Math.floor(384/result.bleedingOpponents);
 result.saturated={share,emitters:full.at(-1).emitters,perActor:full.map(s=>s.perActor),parcels:full.map(s=>s.parcels),
  effectsMs:{frames:fullTimes.length,p50:+percentile(fullTimes,.5).toFixed(3),p95:+percentile(fullTimes,.95).toFixed(3),max:+Math.max(...fullTimes).toFixed(3),
   workshopOnlyP95:+percentile(fullOnly,.95).toFixed(3)}};
 check(full.every(s=>s.perActor.every(n=>n<=share))&&full.some(s=>s.parcels>=.8*384)&&full.every(s=>s.perActor.slice(0,result.bleedingOpponents).every(n=>n>=share*.5)),
  `saturation: ${JSON.stringify(result.saturated)}`);

 // ── Enter leaves no parcel and no outlet; no pipeline was built since Play.
 await page.keyboard.press('Enter');await sleep(400);
 result.afterEnter=await h(page,()=>window.__wh.streams());
 check(result.afterEnter.parcels===0&&result.afterEnter.emitters===0&&result.afterEnter.beads===0,`Enter left ${JSON.stringify(result.afterEnter)}`);
 result.pipelines=await h(page,()=>window.__wh.pipelines())-begin;result.pipelineLabels=await h(page,n=>window.__wh.labels.slice(n),beginLabels);
 check(result.pipelineLabels.length===0,`pipelines created since Play: ${result.pipelines} ${JSON.stringify(result.pipelineLabels)}`);
 result.errors=errors;if(errors.length)failures.push(`page errors: ${errors.join(' | ')}`);
 await page.close();
 return result;
}

// In-page helpers for --wp 6 (after streamHelpers()).
function filmHelpers() {
  const g=window.__gym,h=window.__wh,f=g.workshop.film,update=f.update.bind(f);
  h.filmMs=[];f.update=(...a)=>{const t=performance.now();update(...a);h.filmMs.push(performance.now()-t);};
  const grid=Math.round(Math.sqrt(f.patches[0].volume.length)),cell=f.size/grid;
  // A cell is drawn from R = 255 sqrt(depth / 4 mm) > 6 (the flush's wet count).
  const wet=v=>255*Math.sqrt(v/(cell*cell)/.004)>6.5;
  h.film=()=>({...f.stats(),stains:g.workshop.pools,patchList:f.patches.filter(p=>p.anchored).map(p=>({x:+p.x.toFixed(2),z:+p.z.toFixed(2),
   ground:+p.ground.toFixed(3),litres:+(p.volume.reduce((a,b)=>a+b,0)*1000).toFixed(3),wet:p.wetCells,moving:p.moving}))});
  // Wet cells in the two outer rings of any patch: a pool cut off by the patch's square border.
  h.filmBorder=()=>{let n=0;for(const p of f.patches){if(!p.anchored)continue;for(let i=0;i<p.volume.length;i++){const x=i%grid,z=Math.floor(i/grid);
   if((x<2||z<2||x>=grid-2||z>=grid-2)&&wet(p.volume[i]))n++;}}return n;};
  // Wet film cells within r m of (x, z), on any patch.
  h.wetNear=(x,z,r)=>{let n=0;for(const p of f.patches){if(!p.anchored)continue;
   for(let i=0;i<p.volume.length;i++){if(!wet(p.volume[i]))continue;const cx=p.x-grid*cell/2+(i%grid+.5)*cell,cz=p.z-grid*cell/2+(Math.floor(i/grid)+.5)*cell;
    if(Math.hypot(cx-x,cz-z)<=r)n++;}}return n;};
  // A floor view beside opponent i, looking at the floor in front of it.
  h.floorView=(i=0,distance=2.2,height=1.9)=>{const o=g.sim.opponentAt(i).pos,f=h.front(i);
   g.watch([o.x+f.z*distance+f.x*.4,height,o.z-f.x*distance+f.z*.4,o.x+f.x*.4,.2,o.z+f.z*.4]);};
  // Screen box of a floor square (half size m) around (x, z).
  h.floorBox=(x,z,half,y=0)=>{const c=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,b])=>h.project({x:x+a*half,y,z:z+b*half}));
   const xs=c.map(p=>p.x),ys=c.map(p=>p.y);return {x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)};};
  // Hide what stands over the floor (bodies, parcels, drops) for a floor crop, or show it again.
  h.floorOnly=on=>{for(const o of g.opponents)o.root.visible=!on&&g.opponents.indexOf(o)<g.sim.opponentCount;h.showStreams(!on);g.workshop.bloodMesh.visible=!on;};
}

async function wp6(browser,actor) {
 const {page,errors,early}=await boot(browser,actor,page=>h(page,()=>{const g=window.__gym,f=g.workshop.film;
  return {patches:f.patches.length,dried:f.dried?.length??0,bodies:g.opponents.length,inScene:f.mesh.parent===g.scene,hidden:!f.mesh.visible,drawn:f.mesh.geometry.index.count/6};}));
 const result={actor,beforePlay:early},failures=result.failures=[];
 const check=(ok,message)=>{if(!ok)failures.push(message);};
 // Since --wp 5b the mesh also holds a quad per dried-pool slot (one per body).
 check(early.patches===early.bodies+1&&early.drawn===early.patches+early.dried&&early.inScene&&early.hidden,`film patches before Play: ${JSON.stringify(early)}`);
 await h(page,woundHelpers);await h(page,interiorHelpers);await h(page,streamHelpers);await h(page,filmHelpers);
 const begin=await h(page,()=>window.__wh.pipelines()),beginLabels=await h(page,()=>window.__wh.labels.length);
 const film=()=>h(page,()=>window.__wh.film());

 // ── Deep torso bleed on a standing opponent: wet cells after 3 s and the floor around its feet.
 await h(page,()=>window.__wh.court(1));await sleep(600);await hideHud(page);
 await h(page,()=>window.__wh.chestView(0));await sleep(300);
 await h(page,()=>window.__wh.floorView(0));await sleep(400);
 const box=await h(page,()=>{const h=window.__wh,o=window.__gym.sim.opponentAt(0).pos,f=h.front(0);return h.floorBox(o.x+f.x*.5,o.z+f.z*.5,.65);});
 result.floorBox=box;
 await h(page,()=>window.__wh.floorOnly(true));await sleep(150);
 result.floorBefore=await cropRect(page,`${actor}-floor-before`,box);
 await h(page,()=>window.__wh.floorOnly(false));
 // Shot from the chest view so the wound faces the front, then back to the floor view.
 await h(page,()=>{const h=window.__wh;h.chestView(0);h.injureChest(0,50);h.floorView(0);});
 await sleep(3000);
 result.after3s=await film();
 await page.screenshot({path:`${output}/${actor}-standing-3s.png`});
 await h(page,()=>window.__wh.floorOnly(true));await sleep(150);
 result.floorAfter=await cropRect(page,`${actor}-floor-after`,box,`${actor}-floor-before`);
 result.floorBlood=await blood(page,`${actor}-floor-after`,`${actor}-floor-before`);
 await h(page,()=>window.__wh.floorOnly(false));
 check(result.after3s.wetCells>=30,`3 s of deep bleed: ${result.after3s.wetCells} wet cells (< 30)`);
 check(result.floorBlood.fraction>=.02,`floor under the opponent: new red ${(result.floorBlood.fraction*100).toFixed(2)}% (< 2%)`);
 check(Math.abs(result.after3s.taken-result.after3s.overflow-result.after3s.volume)<=1e-9+.001*result.after3s.taken,
  `film volume ${result.after3s.volume} != taken ${result.after3s.taken} - overflow ${result.after3s.overflow}`);
 await sleep(4000);await page.screenshot({path:`${output}/${actor}-standing-7s.png`});result.after7s=await film();

 // ── Volume over 2 s of spreading: 0.6 l poured on open floor, then nothing more.
 await h(page,()=>window.__wh.court(1));await sleep(400);
 result.spread=await h(page,async()=>{const g=window.__gym,f=g.workshop.film,frame=()=>new Promise(r=>requestAnimationFrame(r));
  const x=0,z=3.5,ground=g.sim.floorBelow({x,y:0,z});for(let k=0;k<6;k++)f.deposit(x+k*.05,z,ground,1e-4);
  await frame();await frame();const a=f.stats(),moving=f.patches.some(p=>p.moving);
  const until=performance.now()+2000;while(performance.now()<until)await frame();
  const b=f.stats();return {ground,start:a,after2s:b,movingAtStart:moving,drift:Math.abs(b.volume-a.volume)/a.volume};});
 check(result.spread.start.patches===1&&result.spread.movingAtStart&&result.spread.after2s.wetCells>result.spread.start.wetCells,`spreading did not run: ${JSON.stringify(result.spread)}`);
 check(result.spread.drift<=.01,`volume drift over 2 s of spreading ${(result.spread.drift*100).toFixed(3)}% (> 1%)`);
 await h(page,()=>{const g=window.__gym;g.watch([1.6,2.2,5.1,0,0,3.5]);});await sleep(300);
 await page.screenshot({path:`${output}/${actor}-spread.png`});

 // ── A settled ragdoll with an open torso: a pool under the body.
 await h(page,()=>window.__wh.court(1));await sleep(500);
 await h(page,()=>{const g=window.__gym,h=window.__wh;h.chestView(0,1.6);h.injureChest(0,50);
  const e=g.sim.enemies[0],p=g.sim.hitZonePosition(1,0);g.sim.damageEnemy(e,1,e.state.hp,{x:0,y:0,z:-1},{x:p.x,y:p.y,z:p.z});});
 await page.waitForFunction(()=>window.__gym.sim.opponentAt(0).settled,null,{timeout:15000});
 await h(page,()=>{window.__wh.takenAtSettle=window.__gym.workshop.film.stats().taken;});
 await sleep(3000);
 result.ragdoll=await h(page,()=>{const h=window.__wh,c=h.bone(0,'chest');return {chest:c,wetNear:h.wetNear(c.x,c.z,.8),takenSinceSettled:window.__gym.workshop.film.stats().taken-h.takenAtSettle,film:h.film()};});
 await h(page,()=>{const g=window.__gym,c=window.__wh.bone(0,'chest');g.watch([c.x+1.3,2.4,c.z+1.3,c.x,0,c.z]);});await sleep(300);
 await page.screenshot({path:`${output}/${actor}-ragdoll-pool.png`});
 check(result.ragdoll.wetNear>=60&&result.ragdoll.takenSinceSettled>0,`settled ragdoll: ${result.ragdoll.wetNear} wet cells within 0.8 m of the chest (< 60)`);

 // ── A forearm and a thigh cut: each stump pools under it. Since --wp 5b a cut piece bleeds out within 2.6 s and an
 // outlet pressed against the floor seeps for 3 s and stops, so after 6 s the pools are measured at the stump ends
 // themselves (not at the drip outlets still alive), and every outlet of the pieces must be gone.
 await h(page,()=>window.__wh.court(1));await sleep(500);
 // Struck downward, so the pieces fall by the body instead of flying over the court wall.
 await h(page,()=>{const g=window.__gym;window.__wh.chestView(0,1.6);for(const link of [4,7]){const p=g.sim.hitZonePosition(link,0);
  g.sim.injure(g.sim.enemies[0],link,220,{x:0,y:-1,z:0},{x:p.x,y:p.y,z:p.z});}});
 await sleep(6000);
 result.stumps=await h(page,()=>{const g=window.__gym,h=window.__wh,d=g.opponents[0].destruction,out=[];
  for(const [link,key,role] of [[4,'foreL','leftLowerArm'],[7,'legL','leftUpperLeg']])for(const end of d.sections.show(key)){
   if(end.frame===d.costume.targetBone(role))continue;
   const p=end.local.clone().applyMatrix4(end.frame.matrixWorld);
   out.push({link,at:p.toArray().map(v=>+v.toFixed(2)),wetNear:h.wetNear(p.x,p.z,.4)});}
  return out;});
 result.stumpOutlets=await h(page,()=>window.__gym.workshop.streams.emitters.map(e=>e.id));
 result.stumpFilm=await film();
 await h(page,()=>{const g=window.__gym,c=window.__wh.bone(0,'hips');g.watch([c.x+1.6,2.8,c.z+1.6,c.x,0,c.z]);});await sleep(300);
 await page.screenshot({path:`${output}/${actor}-stump-pools.png`});
 check(result.stumps.length===2&&result.stumps.every(s=>s.wetNear>=10),`sever stumps (2 stump ends, >= 10 wet cells within 0.4 m each): ${JSON.stringify(result.stumps)}`);
 check(!result.stumpOutlets.some(id=>[-10,-110,-16,-116].includes(id)),`sever pieces still bleed after 6 s: ${JSON.stringify(result.stumpOutlets)}`);

 // ── Film CPU with every opponent bleeding (grade-3 torso and a grade-2 thigh), then with every patch spreading.
 await h(page,()=>window.__wh.court(window.__gym.opponents.length));await sleep(700);
 await h(page,()=>{const g=window.__gym,h=window.__wh;for(let i=0;i<g.sim.opponentCount;i++){h.openTorso(i);
  const p=g.sim.hitZonePosition(7,i),f=h.front(i);h.direct(i,7,34,p,{x:-f.x,y:0,z:-f.z});}});
 await h(page,()=>window.__wh.courtView());await sleep(1500);
 await h(page,()=>{window.__wh.filmMs.length=0;});await sleep(4000);
 const times=await h(page,()=>window.__wh.filmMs.slice());
 result.everyOpponent={opponents:await h(page,()=>window.__gym.sim.opponentCount),film:await film(),
  filmMs:{frames:times.length,p50:+percentile(times,.5).toFixed(3),p95:+percentile(times,.95).toFixed(3),max:+Math.max(...times).toFixed(3)}};
 await page.screenshot({path:`${output}/${actor}-court-pools.png`});
 check(result.everyOpponent.film.patches>=Math.min(3,result.everyOpponent.opponents),`every opponent bleeding: ${result.everyOpponent.film.patches} patches anchored`);
 check(result.everyOpponent.filmMs.frames>=60&&result.everyOpponent.filmMs.p95<=.3,`film update p95 ${result.everyOpponent.filmMs.p95} ms (> 0.3) with every opponent bleeding`);
 // Every free patch gets a pool of its own on open floor, poured over 2 s while the opponents bleed on.
 result.openSpots=await h(page,async()=>{const g=window.__gym,f=g.workshop.film,frame=()=>new Promise(r=>requestAnimationFrame(r)),spots=[[0,3.5],[-3.5,3.5],[3.5,3.5],[0,6],[-6,1.5]];
  const placed=[];for(const [x,z] of spots){if(f.patches.every(p=>p.anchored))break;const ground=g.sim.floorBelow({x,y:0,z});if(f.deposit(x,z,ground,5e-5))placed.push([x,z]);}
  for(let k=0;k<60;k++){for(const [x,z] of placed)f.deposit(x,z,g.sim.floorBelow({x,y:0,z}),4e-6);await frame();}
  return {placed,patches:f.stats().patches};});
 await h(page,()=>{window.__wh.filmMs.length=0;});await sleep(3000);
 const busy=await h(page,()=>window.__wh.filmMs.slice());
 result.everyPatch={film:await film(),filmMs:{frames:busy.length,p50:+percentile(busy,.5).toFixed(3),p95:+percentile(busy,.95).toFixed(3),max:+Math.max(...busy).toFixed(3)}};
 check(result.everyPatch.film.patches===early.patches,`every patch: ${result.everyPatch.film.patches} of ${early.patches} anchored`);
 check(result.everyPatch.filmMs.frames>=60&&result.everyPatch.filmMs.p95<=.3,`film update p95 ${result.everyPatch.filmMs.p95} ms (> 0.3) with every patch in use`);

 // ── Several opponents (the verifier's starvation scene): every torso open, opponent 1's forearm cut off and
 // opponent 2 killed. Every bleeding opponent gets a pool within 1 m of its hips, no pool runs into a patch's square
 // border, and the film stays in budget with every patch busy. Twice, as patches go to whichever blood lands first.
 result.several=[];
 for(let run=0;run<2;run++){
  await h(page,()=>window.__wh.court(window.__gym.opponents.length));await sleep(800);
  await h(page,()=>{const g=window.__gym,h=window.__wh,n=g.sim.opponentCount;for(let i=0;i<n;i++)h.openTorso(i);
   if(n>1){const p=g.sim.hitZonePosition(4,1);g.sim.injure(g.sim.enemies[1],4,220,{x:0,y:-1,z:0},{x:p.x,y:p.y,z:p.z});}
   if(n>2){const e=g.sim.enemies[2],p=g.sim.hitZonePosition(1,2);g.sim.damageEnemy(e,1,e.state.hp,{x:0,y:0,z:-1},{x:p.x,y:p.y,z:p.z});}});
  await sleep(8000);await h(page,()=>{window.__wh.filmMs.length=0;});await sleep(4000);
  const ms=await h(page,()=>window.__wh.filmMs.slice());
  const r=await h(page,()=>{const g=window.__gym,h=window.__wh;
   return {wetNear:[...Array(g.sim.opponentCount)].map((_,i)=>{const c=h.bone(i,'hips');return h.wetNear(c.x,c.z,1);}),border:h.filmBorder(),film:h.film()};});
  r.filmMs={frames:ms.length,p50:+percentile(ms,.5).toFixed(3),p95:+percentile(ms,.95).toFixed(3),max:+Math.max(...ms).toFixed(3)};
  result.several.push(r);
  for(let i=0;i<r.wetNear.length;i++){await h(page,i=>{const g=window.__gym,c=window.__wh.bone(i,'hips');g.watch([c.x+1.4,2.0,c.z+1.4,c.x,0,c.z]);},i);await sleep(300);
   await page.screenshot({path:`${output}/${actor}-several${run}-opp${i}.png`});}
  check(r.wetNear.every(n=>n>=100),`several opponents, run ${run}: wet cells within 1 m of each opponent ${JSON.stringify(r.wetNear)} (< 100)`);
  check(r.border===0,`several opponents, run ${run}: ${r.border} wet cells on a patch border`);
  check(r.filmMs.frames>=60&&r.filmMs.p95<=.3,`several opponents, run ${run}: film update p95 ${r.filmMs.p95} ms (> 0.3)`);
 }

 // ── Lending: with every patch wet a new pool goes to the decals; once one has dried, the oldest is lent again and its
 // pool is left in place as dried blood (since --wp 5b a dried slot of the film, no longer a stain).
 await h(page,()=>window.__wh.court(1));await sleep(400);
 result.lending=await h(page,async()=>{const g=window.__gym,f=g.workshop.film,frame=()=>new Promise(r=>requestAnimationFrame(r)),spots=[[0,3.5],[-3.5,3.5],[3.5,3.5],[0,6],[-6,1.5],[6,1.5],[-3,6]];
  const at=([x,z])=>[x,z,g.sim.floorBelow({x,y:0,z})],used=[],unlevel=[];
  // A spot refused while a patch is free has no level floor around it (a prop stands there).
  for(const s of spots){if(used.length===f.patches.length)break;if(f.deposit(...at(s),2e-5)){used.push(s);for(let k=0;k<20;k++)await frame();}else unlevel.push(s);}
  const spare=spots.find(s=>!used.includes(s)&&!unlevel.includes(s));
  const refusedWet=!f.deposit(...at(spare),2e-5);
  for(let k=0;k<90;k++)await frame(); // the pools pin
  const quiet=f.patches.every(p=>!p.moving),stains=g.workshop.pools,dried=f.stats().dried,oldest=f.patches.reduce((a,b)=>a.last<=b.last?a:b);
  f.time+=9; // as if 9 s passed with no blood
  const lent=f.deposit(...at(spare),2e-5);
  return {used:used.length,unlevel,refusedWet,quiet,lent,oldestMovedTo:[+oldest.x.toFixed(2),+oldest.z.toFixed(2)],spare,stainsBefore:stains,stainsAfter:g.workshop.pools,
   driedBefore:dried,driedAfter:f.stats().dried,patches:f.stats().patches};});
 check(result.lending.used===early.patches&&result.lending.refusedWet&&result.lending.quiet&&result.lending.lent&&
  result.lending.oldestMovedTo[0]===result.lending.spare[0]&&result.lending.oldestMovedTo[1]===result.lending.spare[1]&&result.lending.driedAfter===result.lending.driedBefore+1&&result.lending.stainsAfter===result.lending.stainsBefore,
  `lending the oldest dry patch: ${JSON.stringify(result.lending)}`);

 // ── Enter leaves no film; no pipeline was built since Play.
 await page.keyboard.press('Enter');await sleep(400);
 result.afterEnter=await h(page,()=>({...window.__wh.film(),visible:+window.__gym.workshop.film.mesh.visible}));
 check(result.afterEnter.wetCells===0&&result.afterEnter.patches===0&&result.afterEnter.volume===0&&result.afterEnter.visible===0,`Enter left ${JSON.stringify(result.afterEnter)}`);
 result.pipelines=await h(page,()=>window.__wh.pipelines())-begin;result.pipelineLabels=await h(page,n=>window.__wh.labels.slice(n),beginLabels);
 check(result.pipelineLabels.length===0,`pipelines created since Play: ${result.pipelines} ${JSON.stringify(result.pipelineLabels)}`);
 result.errors=errors;if(errors.length)failures.push(`page errors: ${errors.join(' | ')}`);
 await page.close();
 return result;
}

// In-page helpers for --wp 5b (after filmHelpers()).
function courtHelpers() {
  const g=window.__gym,h=window.__wh,w=g.workshop,s=w.streams,f=w.film;
  const L=(r,gg,b)=>.2126*r+.7152*gg+.0722*b;
  // Stream pixels: the pixels the streams cover (with them against without them, channel change summed > 60).
  h.streamPixels=(withName,withoutName)=>{const a=h.crops[withName],b=h.crops[withoutName];let n=0,r=0,gg=0,bb=0,lum=0,pass=0;
   for(let i=0;i<a.length;i+=4){const e=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);if(e<=60)continue;
    n++;r+=a[i];gg+=a[i+1];bb+=a[i+2];lum+=L(a[i],a[i+1],a[i+2]);if(a[i]>=2.2*a[i+1]&&a[i]>=2.2*a[i+2])pass++;}
   return {n,mean:n?[r/n,gg/n,bb/n].map(v=>+v.toFixed(1)):null,luminance:n?+(lum/n).toFixed(1):null,pixelsPassing:n?+(pass/n).toFixed(3):null};};
  // Skin blood: blood-red pixels the hit brought (red now, and not red or clearly changed before it).
  h.skinBlood=(name,vs)=>{const a=h.crops[name],b=h.crops[vs];let n=0,r=0,gg=0,bb=0,lum=0;
   for(let i=0;i<a.length;i+=4){const red=a[i]>60&&a[i]>1.7*a[i+1]&&a[i]>1.7*a[i+2];if(!red)continue;
    const was=b[i]>60&&b[i]>1.7*b[i+1]&&b[i]>1.7*b[i+2],e=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
    if(was&&e<=30)continue;n++;r+=a[i];gg+=a[i+1];bb+=a[i+2];lum+=L(a[i],a[i+1],a[i+2]);}
   return {n,mean:n?[r/n,gg/n,bb/n].map(v=>+v.toFixed(1)):null,luminance:n?+(lum/n).toFixed(1):null};};
  // Footprints of two crops against a reference: pixels changed by > 30 (summed), their overlap, and the mean colour of
  // the second's footprint.
  h.footprints=(first,second,vs)=>{const a=h.crops[first],b=h.crops[second],c=h.crops[vs];let na=0,nb=0,both=0,r=0,gg=0,bb=0;
   for(let i=0;i<c.length;i+=4){const ea=Math.abs(a[i]-c[i])+Math.abs(a[i+1]-c[i+1])+Math.abs(a[i+2]-c[i+2])>30,eb=Math.abs(b[i]-c[i])+Math.abs(b[i+1]-c[i+1])+Math.abs(b[i+2]-c[i+2])>30;
    if(ea)na++;if(eb){nb++;r+=b[i];gg+=b[i+1];bb+=b[i+2];}if(ea&&eb)both++;}
   return {first:na,second:nb,overlap:both,covered:na?+(both/na).toFixed(3):null,outside:nb?+((nb-both)/nb).toFixed(3):null,
    mean:nb?[r/nb,gg/nb,bb/nb].map(v=>+v.toFixed(1)):null,redOverGreen:nb&&gg?+(r/gg).toFixed(2):null};};
  // The opponent's front view: in the gap between its chest and the cover wall, above the wound and looking down it.
  h.frontView=(i=0,ahead=.5,side=0,up=.32)=>{const c=h.chestPoint(i),f=h.front(i),r={x:-f.z,z:f.x};
   g.watch([c.x+f.x*ahead+r.x*side,c.y+up,c.z+f.z*ahead+r.z*side,c.x+f.x*.1,c.y-.28,c.z+f.z*.1]);};
  // Longest chain of drawn strands (parcels in it) now.
  h.chain=()=>{let best=0;for(const d of s.parcels){let n=1,x=d;while(x.drawn&&x.previous){n++;x=x.previous;}if(n>best)best=n;}return best;};
  // The cover wall at (4.6, -3.6): its faces lie at z = -3.76 (toward the wall post) and -3.44 (toward the player).
  h.cover={x0:3.1,x1:6.1,near:-3.76,far:-3.44};
  const grid=Math.round(Math.sqrt(f.patches[0].volume.length)),cell=f.size/grid,wet=v=>255*Math.sqrt(v/(cell*cell)/.004)>6.5;
  h.farFilm=()=>{let n=0;for(const p of f.patches){if(!p.anchored||p.ground>.5)continue;for(let i=0;i<p.volume.length;i++){if(!wet(p.volume[i]))continue;
   const x=p.x-grid*cell/2+(i%grid+.5)*cell,z=p.z-grid*cell/2+(Math.floor(i/grid)+.5)*cell;if(z>h.cover.far+.04&&x>h.cover.x0-.7&&x<h.cover.x1+.7)n++;}}
   for(const d of f.dried)if(d.used&&d.cz>h.cover.far)n+=1000;return n;};
  // Decals written since index `from` of the ring: floor stains beyond the wall, splats on its near face, the rest.
  h.decalsSince=from=>{const out={farStains:0,nearSplats:0,otherSplats:0,floor:0,top:0};for(let k=from;k<w.nextStain;k++){const d=w.stainPools[k%w.stainPools.length];
   if(d.kind===0){if(d.y>.5){out.top++;continue;}out.floor++;if(d.z>h.cover.far+.02&&d.x>h.cover.x0-.7&&d.x<h.cover.x1+.7)out.farStains++;}
   else if(d.kind===1){if(d.nz<-.9&&Math.abs(d.z-h.cover.near)<.03&&d.x>h.cover.x0-.05&&d.x<h.cover.x1+.05)out.nearSplats++;else out.otherSplats++;}}return out;};
  // Outlet ids alive now.
  h.outlets=()=>s.emitters.map(e=>({id:e.id,flat:e.flat,pressed:+e.pressed.toFixed(2),life:e.life}));
}

async function wp5b(browser,actor) {
 const {page,errors,early}=await boot(browser,actor,page=>h(page,()=>{const g=window.__gym,w=g.workshop;
  return {stains:!!w.stains.instanceColor,beads:!!w.streams.beads.instanceColor,strands:!!w.streams.strands.instanceColor,
   patches:w.film.patches.length,dried:w.film.dried.length,quads:w.film.mesh.geometry.index.count/6,bodies:g.opponents.length};}));
 const result={actor,beforePlay:early},failures=result.failures=[];
 const check=(ok,message)=>{if(!ok)failures.push(message);};
 check(early.stains&&early.beads&&early.strands&&early.dried===early.bodies&&early.quads===early.patches+early.dried,`before Play: ${JSON.stringify(early)}`);
 await h(page,woundHelpers);await h(page,interiorHelpers);await h(page,streamHelpers);await h(page,filmHelpers);await h(page,courtHelpers);
 const begin=await h(page,()=>window.__wh.pipelines()),beginLabels=await h(page,()=>window.__wh.labels.length);
 const full=async name=>{const buffer=await page.screenshot();await writeFile(`${output}/${name}.png`,buffer);
  return h(page,({b64,name})=>window.__wh.measure(b64,name),{b64:buffer.toString('base64'),name});};

 // ── 1. Stream look: a grade-3 chest wound seen from the front at 250, 600 and 1500 ms, with and without the streams.
 result.look=[];
 for(const t of [250,600,1500]){
  await h(page,()=>window.__wh.court(1));await sleep(600);await hideHud(page);
  await h(page,()=>window.__wh.frontView(0));await sleep(400);
  await h(page,()=>window.__wh.showStreams(true));
  await full(`${actor}-look-${t}-pre`);
  await h(page,t=>new Promise(done=>{const g=window.__gym,h=window.__wh;h.chestView(0);h.injureChest(0,50);h.frontView(0);
   const start=performance.now(),tick=()=>{if(performance.now()-start>=t){g.speed(1e-7);done();}else requestAnimationFrame(tick);};requestAnimationFrame(tick);}),t);
  await sleep(120);
  const site=await h(page,()=>window.__wh.site(0)),band=await h(page,s=>window.__wh.band(s,.6,2.2),site);
  await full(`${actor}-look-${t}-front`);
  await h(page,()=>window.__wh.showStreams(false));await sleep(120);
  await full(`${actor}-look-${t}-front-bare`);
  await h(page,()=>window.__wh.showStreams(true));
  const stream=await h(page,({t,actor})=>window.__wh.streamPixels(`${actor}-look-${t}-front`,`${actor}-look-${t}-front-bare`),{t,actor});
  // The skin blood in the rivulet band below the wound, from the capture without streams against the pre-hit one.
  const skin=await h(page,({t,band,actor})=>{const h=window.__wh,cut=(name,out)=>{const src=h.crops[name],W=1280,o=new Uint8ClampedArray(Math.round(band.w)*Math.round(band.h)*4);
    for(let y=0;y<Math.round(band.h);y++)for(let x=0;x<Math.round(band.w);x++){const sx=Math.round(band.x)+x,sy=Math.round(band.y)+y;if(sx<0||sy<0||sx>=W||sy>=720)continue;o.set(src.subarray((sy*W+sx)*4,(sy*W+sx)*4+4),(y*Math.round(band.w)+x)*4);}
    h.crops[out]=o;};cut(`${actor}-look-${t}-front-bare`,'band-now');cut(`${actor}-look-${t}-pre`,'band-pre');return h.skinBlood('band-now','band-pre');},{t,band,actor});
  for(const [name,[side,ahead,up]] of Object.entries({three:[.55,.6,.1],side:[1.6,.2,.15]})){
   await h(page,({side,ahead,up})=>window.__wh.frontView(0,ahead,side,up),{side,ahead,up});await sleep(150);
   await page.screenshot({path:`${output}/${actor}-look-${t}-${name}.png`});
  }
  result.look.push({t,band,stream,skin,streams:await h(page,()=>window.__wh.streams())});
  await h(page,()=>window.__gym.speed(1));
 }
 const pooled=result.look.reduce((a,l)=>{if(!l.stream.n)return a;a.n+=l.stream.n;for(let k=0;k<3;k++)a.sum[k]+=l.stream.mean[k]*l.stream.n;a.lum+=l.stream.luminance*l.stream.n;return a;},{n:0,sum:[0,0,0],lum:0});
 const skinPooled=result.look.reduce((a,l)=>{if(!l.skin.n)return a;a.n+=l.skin.n;a.lum+=l.skin.luminance*l.skin.n;return a;},{n:0,lum:0});
 result.lookPooled={streamPixels:pooled.n,mean:pooled.sum.map(v=>+(v/Math.max(1,pooled.n)).toFixed(1)),luminance:+(pooled.lum/Math.max(1,pooled.n)).toFixed(1),
  skinPixels:skinPooled.n,skinLuminance:+(skinPooled.lum/Math.max(1,skinPooled.n)).toFixed(1)};
 const lp=result.lookPooled;lp.redOverGreen=+(lp.mean[0]/lp.mean[1]).toFixed(2);lp.redOverBlue=+(lp.mean[0]/lp.mean[2]).toFixed(2);lp.luminanceRatio=+(lp.luminance/lp.skinLuminance).toFixed(3);
 check(lp.streamPixels>=200&&lp.skinPixels>=100,`stream look: too few pixels (stream ${lp.streamPixels}, skin blood ${lp.skinPixels})`);
 check(lp.redOverGreen>=2.2&&lp.redOverBlue>=2.2,`stream look: stream pixels ${JSON.stringify(lp.mean)} (red/green ${lp.redOverGreen}, red/blue ${lp.redOverBlue}; need >= 2.2)`);
 check(Math.abs(lp.luminanceRatio-1)<=.25,`stream look: stream luminance ${lp.luminance} is ${lp.luminanceRatio} x the skin blood's ${lp.skinLuminance} (need within 25%)`);
 for(const l of result.look)if(l.stream.n>=40)check(l.stream.mean[0]>=2.2*l.stream.mean[1]&&l.stream.mean[0]>=2.2*l.stream.mean[2],`stream look at ${l.t} ms: ${JSON.stringify(l.stream)}`);

 // ── 2. Cover: the opponent ducks at the wall post, where the cover wall hides it from the player, and bleeds toward
 // the wall (a grade-3 chest wound, a thigh wound and four hit bursts toward the player, the burst a shot makes without
 // its stagger, which would walk the opponent off its post). No pool or stain beyond the wall; splats on its near face.
 // Then the same standing (its chest above the wall's top), recorded only: blood thrown over the top may land beyond.
 cover:
 for(const pose of ['crouch','stand']){
  await h(page,()=>window.__wh.court(1));await sleep(300);
  if(pose==='crouch'){await h(page,()=>window.__wh.pose('crouch'));await sleep(900);}
  const cover=result[`cover-${pose}`]={opponent:await h(page,()=>{const o=window.__gym.sim.opponentAt(0);return {x:+o.pos.x.toFixed(2),z:+o.pos.z.toFixed(2),crouched:o.crouched,chest:+window.__wh.chestPoint(0).y.toFixed(2)};})};
  cover.start=await h(page,()=>({stain:window.__gym.workshop.nextStain,far:window.__wh.farFilm(),struck:window.__gym.workshop.streams.struck}));
  await h(page,()=>{const g=window.__gym,h=window.__wh,f=h.front(0);h.chestView(0);h.injureChest(0,50);
   const p=g.sim.hitZonePosition(7,0);h.direct(0,7,34,p,{x:-f.x,y:0,z:-f.z});
   const c=h.chestPoint(0);for(let k=0;k<4;k++)g.workshop.impact({x:c.x,y:c.y+.03*k,z:c.z},{x:f.x,y:.05,z:f.z},false);});
  await h(page,()=>window.__gym.watch([4.6,2.4,-1.2,4.6,.4,-3.9]));
  await sleep(3500);
  cover.end=await h(page,()=>{const o=window.__gym.sim.opponentAt(0);return {x:+o.pos.x.toFixed(2),z:+o.pos.z.toFixed(2),crouched:o.crouched};});
  await page.screenshot({path:`${output}/${actor}-cover-${pose}-player-side.png`});
  await h(page,()=>window.__gym.watch([3.2,1.9,-5.6,4.6,.5,-3.7]));await sleep(250);
  await page.screenshot({path:`${output}/${actor}-cover-${pose}-near-face.png`});
  cover.after=await h(page,from=>({decals:window.__wh.decalsSince(from),far:window.__wh.farFilm(),struck:window.__gym.workshop.streams.struck,splats:window.__gym.workshop.splats,film:window.__wh.film()}),cover.start.stain);
  await h(page,()=>window.__wh.pose('idle'));
  if(pose!=='crouch')continue cover;
  const behind=o=>o.z<-3.76&&o.x>3.1&&o.x<6.1;
  check(behind(cover.opponent)&&behind(cover.end)&&cover.opponent.crouched&&cover.end.crouched,`cover: the opponent did not stay crouched behind the wall (${JSON.stringify([cover.opponent,cover.end])})`);
  check(cover.after.far===0,`cover: ${cover.after.far} wet film cells beyond the wall`);
  check(cover.after.decals.farStains===0,`cover: ${cover.after.decals.farStains} new stains beyond the wall`);
  check(cover.after.decals.nearSplats>=1,`cover: no splat on the wall's near face (${JSON.stringify(cover.after.decals)})`);
 }

 // ── 3. A forearm cut: the stump's jet is one rope of linked parcels within 250 ms.
 await h(page,()=>window.__wh.court(1));await sleep(600);
 await h(page,()=>window.__wh.chestView(0,1.6));await sleep(300);
 result.chain=await h(page,()=>new Promise(done=>{const g=window.__gym,h=window.__wh,p=g.sim.hitZonePosition(4,0),frames=[];
  g.sim.injure(g.sim.enemies[0],4,220,{x:0,y:-1,z:0},{x:p.x,y:p.y,z:p.z});const start=performance.now();
  const tick=()=>{const t=performance.now()-start;frames.push([Math.round(t),h.chain(),g.workshop.streams.strands.count]);
   if(t<250)requestAnimationFrame(tick);else{g.speed(1e-7);done({longest:Math.max(...frames.map(f=>f[1])),frames});}};requestAnimationFrame(tick);}));
 await h(page,()=>{const g=window.__gym,c=window.__wh.bone(0,'leftUpperArm'),f=window.__wh.front(0);g.watch([c.x+f.x*.45+f.z*.95,c.y+.05,c.z+f.z*.45-f.x*.95,c.x,c.y-.45,c.z]);});
 await sleep(150);await page.screenshot({path:`${output}/${actor}-sever-rope.png`});
 await h(page,()=>window.__gym.speed(1));
 check(result.chain.longest>=8,`sever: longest strand chain ${result.chain.longest} parcels within 250 ms (< 8)`);

 // ── 4. The cut piece bleeds out: a grade-3 forearm wound, then the forearm cut; every outlet on the piece (its end,
 // its drip, the forearm's wound) is gone within 4 s.
 await h(page,()=>window.__wh.court(1));await sleep(600);
 await h(page,()=>window.__wh.chestView(0,1.6));await sleep(300);
 result.piece=await h(page,()=>new Promise(done=>{const g=window.__gym,h=window.__wh,d=g.opponents[0].destruction,f=h.front(0),p=g.sim.hitZonePosition(4,0);
  h.direct(0,4,50,{x:p.x,y:p.y,z:p.z},{x:-f.x,y:0,z:-f.z});const sites=d.book.sites.filter(s=>s.link===4).map(s=>s.id);
  g.sim.injure(g.sim.enemies[0],4,220,{x:0,y:-1,z:0},{x:p.x,y:p.y,z:p.z});
  const piece=new Set([-10,-110,...sites]),stump=new Set([-9,-109]),start=performance.now();let seen=0,stumpAt4=null;
  const tick=()=>{const t=(performance.now()-start)/1000,ids=g.workshop.streams.emitters.filter(e=>e.owner===d).map(e=>e.id);
   if(ids.some(id=>piece.has(id)))seen=t;if(stumpAt4===null&&t>=4)stumpAt4=ids.filter(id=>stump.has(id));
   if(t<5.5)requestAnimationFrame(tick);else done({siteIds:sites,pieceIds:[...piece],lastSeen:+seen.toFixed(2),stumpAt4s:stumpAt4,severed:[...d.severed]});};
  requestAnimationFrame(tick);}));
 check(result.piece.severed.includes(4)&&result.piece.siteIds.length>=1,`piece: ${JSON.stringify(result.piece)}`);
 check(result.piece.lastSeen<=4,`piece: an outlet on the cut piece lived ${result.piece.lastSeen} s (> 4)`);

 // ── 5. Pressed outlets: an outlet held at the floor facing it seeps into the pool, places no parcel and stops within
 // 3.5 s; and every outlet of a settled ragdoll that lay pressed stopped.
 await h(page,()=>window.__wh.court(1));await sleep(400);
 result.pressed=await h(page,()=>new Promise(done=>{const g=window.__gym,s=g.workshop.streams,f=g.workshop.film,owner=g.opponents[0].destruction;
  const x=0,z=3.5,ground=g.sim.floorBelow({x,y:0,z}),taken=f.stats().taken+g.workshop.pools;let births=0;
  const place=s.place;s.place=(o,p,v,size,jet)=>{if(jet&&Math.hypot(p.x-x,p.z-z)<.05)births++;return place.call(s,o,p,v,size,jet);};
  s.emitter(owner,999,(p,n)=>{p.set(x,ground+.015,z);n.set(0,-1,0);return true;},{life:Infinity,speed:4.1,bend:.88,size:1,pulse:.45,rate:60});
  const start=performance.now();let gone=null;
  const tick=()=>{const t=(performance.now()-start)/1000;if(gone===null&&!s.emitters.some(e=>e.id===999))gone=t;
   if(t<4.5)requestAnimationFrame(tick);else{s.place=place;done({ground:+ground.toFixed(3),births,stoppedAfter:gone===null?null:+gone.toFixed(2),fed:+(f.stats().taken+g.workshop.pools-taken).toExponential(2)});}};
  requestAnimationFrame(tick);}));
 check(result.pressed.births===0&&result.pressed.stoppedAfter!==null&&result.pressed.stoppedAfter<=3.5&&result.pressed.fed>0,`pressed outlet: ${JSON.stringify(result.pressed)}`);
 await h(page,()=>window.__wh.court(1));await sleep(500);
 await h(page,()=>{const g=window.__gym,h=window.__wh;h.chestView(0,1.6);h.openTorso(0);const p=g.sim.hitZonePosition(7,0),f=h.front(0);h.direct(0,7,50,p,{x:-f.x,y:0,z:-f.z});
  const e=g.sim.enemies[0],c=g.sim.hitZonePosition(1,0);g.sim.damageEnemy(e,1,e.state.hp,{x:0,y:0,z:-1},{x:c.x,y:c.y,z:c.z});});
 await page.waitForFunction(()=>window.__gym.sim.opponentAt(0).settled,null,{timeout:15000});
 result.ragdollOutlets=await h(page,()=>new Promise(done=>{const g=window.__gym,s=g.workshop.streams,flat=new Map(),start=performance.now();
  const tick=()=>{const t=(performance.now()-start)/1000;for(const e of s.emitters)if(e.flat&&!flat.has(e.id))flat.set(e.id,t);
   if(t<4.5)requestAnimationFrame(tick);else done({pressed:[...flat].map(([id,t])=>({id,from:+t.toFixed(2),alive:s.emitters.some(e=>e.id===id)})),outlets:window.__wh.outlets()});};
  requestAnimationFrame(tick);}));
 check(result.ragdollOutlets.pressed.every(o=>!o.alive||o.from>1),`settled ragdoll: a pressed outlet still bleeds ${JSON.stringify(result.ragdollOutlets)}`);

 // ── 6. A lent pool stays as dried blood over its own footprint; once its slot is needed it is left as a dried decal.
 await h(page,()=>{window.__wh.court(1);window.__gym.workshop.clear();});await sleep(400);
 await h(page,()=>{window.__gym.watch([0,2.6,3.51,0,0,3.5]);window.__wh.floorOnly(true);});await sleep(300);
 const box=await h(page,()=>window.__wh.floorBox(0,3.5,.75));
 await cropRect(page,`${actor}-retire-before`,box);
 await h(page,async()=>{const g=window.__gym,f=g.workshop.film,frame=()=>new Promise(r=>requestAnimationFrame(r)),at=(x,z)=>[x,z,g.sim.floorBelow({x,y:0,z})];
  // An uneven pool: a main pour and two side splashes.
  for(let k=0;k<30;k++){f.deposit(...at(0,3.5),2e-5);if(k%3===0)f.deposit(...at(.28,3.62),1.2e-5);if(k%4===0)f.deposit(...at(-.12,3.2),1e-5);await frame();}
  for(let k=0;k<120;k++)await frame();});
 await sleep(200);
 await cropRect(page,`${actor}-retire-film`,box);
 result.retire=await h(page,async()=>{const g=window.__gym,f=g.workshop.film,frame=()=>new Promise(r=>requestAnimationFrame(r)),at=(x,z)=>[x,z,g.sim.floorBelow({x,y:0,z})];
  const spots=[[-3.5,3.5],[3.5,3.5],[0,6],[-6,1.5],[6,1.5],[-3,6],[-6,6],[2.5,6.5],[-1.5,1.5],[9,4],[-9,-1],[0,-2.5]],used=[];
  // Every patch in use, then lent again oldest first: the pool at (0, 3.5) is the oldest.
  const lend=async()=>{for(const s of spots){if(used.includes(s))continue;if(f.patches.every(p=>p.anchored))f.time+=9;
   if(f.deposit(...at(...s),2e-5)){used.push(s);for(let k=0;k<20;k++)await frame();return s;}}return null;};
  while(f.patches.some(p=>!p.anchored)){if(!await lend())break;}
  const dried0=f.stats().dried;const lent=await lend();for(let k=0;k<10;k++)await frame();
  return {used:used.length,lent,dried:f.stats().dried,driedBefore:dried0,stains:g.workshop.pools,pool:f.dried.filter(d=>d.used).map(d=>({cx:+d.cx.toFixed(2),cz:+d.cz.toFixed(2),r:+d.radius.toFixed(3)}))};});
 await sleep(200);
 await cropRect(page,`${actor}-retire-dried`,box);
 result.retireDried=await h(page,a=>window.__wh.footprints(`${a}-retire-film`,`${a}-retire-dried`,`${a}-retire-before`),actor);
 // Three more lends take every dried slot: the dried pool at (0, 3.5), the oldest, becomes a decal.
 result.retireDecal=await h(page,async()=>{const g=window.__gym,f=g.workshop.film,frame=()=>new Promise(r=>requestAnimationFrame(r)),at=(x,z)=>[x,z,g.sim.floorBelow({x,y:0,z})];
  const spots=[[-1.5,1.5],[9,4],[-9,-1],[0,-2.5],[-4.5,-2.5],[8.5,-6],[-10,7.5],[3,-1.5]],stains=g.workshop.pools;let n=0;
  for(const s of spots){if(f.dried.every(d=>d.used)&&!f.dried.some(d=>d.used&&Math.hypot(d.cx,d.cz-3.5)<.5))break;f.time+=9;if(f.deposit(...at(...s),2e-5)){n++;for(let k=0;k<20;k++)await frame();}}
  return {lends:n,stainsAdded:g.workshop.pools-stains,stillDried:f.dried.some(d=>d.used&&Math.hypot(d.cx,d.cz-3.5)<.5)};});
 await sleep(200);
 await cropRect(page,`${actor}-retire-decal`,box);
 result.retireDecal.footprint=await h(page,a=>window.__wh.footprints(`${a}-retire-film`,`${a}-retire-decal`,`${a}-retire-before`),actor);
 await h(page,()=>window.__wh.floorOnly(false));
 check(result.retire.lent&&result.retire.dried===result.retire.driedBefore+1,`retire: the lent pool was not dried in place ${JSON.stringify(result.retire)}`);
 check(result.retireDried.covered>=.7&&result.retireDried.redOverGreen>=1.7,`retired pool: covers ${result.retireDried.covered} of its film footprint, red/green ${result.retireDried.redOverGreen} ${JSON.stringify(result.retireDried)}`);
 check(!result.retireDecal.stillDried&&result.retireDecal.stainsAdded>=1&&result.retireDecal.footprint.covered>=.7&&result.retireDecal.footprint.redOverGreen>=1.7,
  `retired pool as a decal: ${JSON.stringify(result.retireDecal)}`);

 // ── 7. A body bleeding in a second spot takes the spare patch while no other body waits, and leaves it to one that does.
 await h(page,()=>window.__wh.court(1));await sleep(300);
 result.spare=await h(page,()=>{const g=window.__gym,f=g.workshop.film,bleeding=f.bleeding,a={},b={},at=(x,z)=>[x,z,g.sim.floorBelow({x,y:0,z})];
  const spots=[[0,3.5],[-3.5,3.5],[3.5,3.5],[0,6],[-6,1.5],[6,1.5],[-3,6]];
  const run=(bodies,second)=>{g.workshop.clear();f.bleeding=()=>bodies;let placed=0;for(const s of spots){if(placed===f.patches.length)break;if(f.deposit(...at(...s),2e-5,a))placed++;}
   const r={patches:f.stats().patches,refused:f.stats().refused};if(second){r.otherTook=f.deposit(...at(-6,6),2e-5,b);r.patchesAfter=f.stats().patches;}return r;};
  const alone=run([a],false),waiting=run([a,b],true);f.bleeding=bleeding;g.workshop.clear();return {patches:f.patches.length,alone,waiting};});
 check(result.spare.alone.patches===result.spare.patches&&result.spare.waiting.patches===result.spare.patches-1&&result.spare.waiting.otherTook,`spare patch: ${JSON.stringify(result.spare)}`);

 // ── 8. Every opponent bleeding: effects and film time; deposits left to decals.
 await h(page,()=>window.__wh.court(window.__gym.opponents.length));await sleep(700);
 await h(page,()=>{const g=window.__gym,h=window.__wh;for(let i=0;i<g.sim.opponentCount;i++){h.openTorso(i);
  const p=g.sim.hitZonePosition(7,i),f=h.front(i);h.direct(i,7,34,p,{x:-f.x,y:0,z:-f.z});}});
 await h(page,()=>window.__wh.courtView());await sleep(1500);
 await h(page,()=>{const h=window.__wh;h.fxTimes.length=0;h.fxOnly.length=0;h.filmMs.length=0;});await sleep(4000);
 await page.screenshot({path:`${output}/${actor}-court-bleeding.png`});
 const times=await h(page,()=>window.__wh.fxTimes.slice()),film=await h(page,()=>window.__wh.filmMs.slice());
 result.every={opponents:await h(page,()=>window.__gym.sim.opponentCount),film:await h(page,()=>window.__wh.film()),struck:await h(page,()=>window.__gym.workshop.streams.struck),
  effectsMs:{frames:times.length,p50:+percentile(times,.5).toFixed(3),p95:+percentile(times,.95).toFixed(3),max:+Math.max(...times).toFixed(3)},
  filmMs:{frames:film.length,p50:+percentile(film,.5).toFixed(3),p95:+percentile(film,.95).toFixed(3),max:+Math.max(...film).toFixed(3)}};
 check(result.every.effectsMs.frames>=60&&result.every.effectsMs.p95<=.5,`effects update p95 ${result.every.effectsMs.p95} ms with every opponent bleeding (> 0.5)`);
 check(result.every.filmMs.frames>=60&&result.every.filmMs.p95<=.3,`film update p95 ${result.every.filmMs.p95} ms with every opponent bleeding (> 0.3)`);

 // ── Enter leaves no splat, dried pool or parcel; no pipeline was built since Play.
 await page.keyboard.press('Enter');await sleep(400);
 result.afterEnter=await h(page,()=>({...window.__wh.film(),splats:window.__gym.workshop.splats,decals:window.__gym.workshop.pools,...window.__wh.streams()}));
 check(result.afterEnter.dried===0&&result.afterEnter.splats===0&&result.afterEnter.decals===0&&result.afterEnter.parcels===0&&result.afterEnter.wetCells===0,`Enter left ${JSON.stringify(result.afterEnter)}`);
 result.pipelines=await h(page,()=>window.__wh.pipelines())-begin;result.pipelineLabels=await h(page,n=>window.__wh.labels.slice(n),beginLabels);
 check(result.pipelineLabels.length===0,`pipelines created since Play: ${result.pipelines} ${JSON.stringify(result.pipelineLabels)}`);
 result.errors=errors;if(errors.length)failures.push(`page errors: ${errors.join(' | ')}`);
 await page.close();
 return result;
}

const sections={0:wp0,1:wp1,2:wp2,4:wp4,5:wp5,6:wp6,'5b':wp5b};
if(!sections[wp])throw Error(`no section for --wp ${wp}`);
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-webgpu','--mute-audio']});
const results=[];
try {
 for(const actor of casts){
  const r=await sections[wp](browser,actor);results.push(r);
  console.log(`wp${wp} ${actor}: ${r.failures.length?'FAILED':'passed'}`,JSON.stringify({impactMs:r.impactMs&&{all:r.impactMs.median,opened:r.impactMs.opened,noWound:r.impactMs.noWound},
   bind:[...r.bindIdle??[],...r.bindRagdoll??[]].map(m=>`${m.mesh}>${m.above} ${(m.worstMeters*1000).toFixed(3)}mm`)}));
 }
 const report=JSON.stringify({wp,base,at:new Date().toISOString(),results},null,2)+'\n';
 await writeFile(`${output}/result.json`,report);
 if(wp===0)await writeFile(`${output}/baseline.json`,report);
 console.log(`wrote ${output}/result.json`);
 const failures=results.flatMap(r=>r.failures.map(f=>`${r.actor}: ${f}`));
 assert.deepEqual(failures,[],'wound harness failures');
} finally {await browser.close();}
