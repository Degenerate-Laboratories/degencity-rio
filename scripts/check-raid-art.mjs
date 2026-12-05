// make check-raid-art                         -- CPU geometry, batching and placement
// make dev PORT=4533; make check-raid-art ARGS=--stills  -- 33 neutral WebGPU views
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import * as T from "three/webgpu";

registerHooks({resolve(specifier,context,next){
  if(specifier==="../world/traffic-fleet")return next(specifier+".ts",context);
  return next(specifier,context);
}});
const art=await import("../src/campaign/raid-art.ts");
const {dimensions}=await import("../src/world/traffic-fleet.ts");
const models=[
  ["raidTank"],["raidTankWreck"],["raidPickup"],["raidLauncher"],["raidRocket"],
  ["burntCar","hatch"],["burntCar","sedan"],["burntCar","van"],["wallBreach",3.4],["rubblePile",2],["barricade"]
];
const label=([fn,arg])=>[fn,arg].filter(v=>v!==undefined).join("-");

for(const spec of models){
  const [fn,arg]=spec,name=label(spec),m=art[fn](arg),{root}=m;
  assert.ok(root.isGroup&&root.position.length()===0,name+" origin");
  new T.Scene().add(root);root.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(root,true),size=bounds.getSize(new T.Vector3());
  let draws=0,triangles=0,released=0;
  const materials=new Set();
  root.traverse(node=>{
    assert.ok(!node.isLight,name+" embedded light");
    if(!node.isMesh)return;
    assert.ok(node.castShadow&&node.receiveShadow,name+" shadows");
    assert.ok(!Array.isArray(node.material)&&node.geometry.groups.length===0,name+" unbatched material ranges");
    const g=node.geometry,positions=g.getAttribute("position");
    for(const attribute of ["position","normal","color"])
      assert.ok(g.attributes[attribute].array.every(Number.isFinite),name+" "+attribute);
    draws++;triangles+=(g.index?.count??positions.count)/3;materials.add(node.material);
    g.addEventListener("dispose",()=>released++);
  });
  for(const mat of materials)mat.addEventListener("dispose",()=>released++);
  assert.ok(draws>0&&draws<=12,name+" draw budget "+draws);
  assert.ok(Number.isInteger(triangles)&&triangles>0,name+" triangles");
  if(fn!=="raidLauncher")assert.ok(Math.abs(bounds.min.y)<.025,name+" ground "+bounds.min.y);
  if(fn.startsWith("raidTank")){
    for(const part of ["turret","barrel","muzzle","trackRuns","roadWheels","hatches","stowage","hullNumber"])
      assert.equal(root.getObjectByName(part),m[part],name+" "+part);
    assert.equal(m.barrel.parent,m.turret);assert.equal(m.muzzle.parent,m.barrel);
    const pivotWorld=()=>m.barrel.getWorldPosition(new T.Vector3());
    const tipWorld=()=>m.muzzle.getWorldPosition(new T.Vector3());
    const pivot=pivotWorld(),tip=tipWorld();assert.ok(tip.distanceTo(pivot)>3);
    m.barrel.rotation.x-=.30;
    assert.ok(tipWorld().y>tip.y+.80,name+" barrel pitch");
    assert.ok(pivotWorld().distanceTo(pivot)<1e-6);
    m.turret.rotation.y+=.60;assert.ok(tipWorld().distanceTo(tip)>1,name+" turret yaw");
    if(fn==="raidTank")assert.ok(size.z>6.7&&size.z<7.5&&Math.abs(tip.z-bounds.max.z)<1e-5);
  }
  if(fn==="raidPickup"){
    for(const [part,x,z,top] of [["benches",-.66,-1.3,1.365],["benches",.66,-.6,1.365],["bedFloor",.08,-1.3,.93]]){
      const ray=new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0));
      const hit=ray.intersectObject(root.getObjectByName(part))[0];
      assert.ok(hit&&Math.abs(hit.point.y-top)<.002,part+" top at passenger anchor");
    }
  }
  if(fn==="raidLauncher")assert.ok(bounds.max.x<0&&bounds.min.y>1.25&&size.z>1&&size.z<1.22);
  if(fn==="raidRocket")assert.ok(size.z>.68&&size.z<.72);
  if(fn==="burntCar"){
    assert.ok(Math.abs(size.z-dimensions[arg].length)<.06,name+" fleet length");
    assert.ok(size.y<dimensions[arg].height,name+" collapsed roof");
    assert.ok(Math.abs(root.getObjectByName("openDoor").rotation.y)>.3,name+" door");
  }
  if(fn==="wallBreach")assert.ok(bounds.min.z>=0&&bounds.max.z>1.85&&bounds.max.z<2.25,"wall plane and rubble fan");
  if(fn==="barricade")assert.ok(size.x>3.3&&size.x<3.65,"barricade width");
  m.dispose();m.dispose();assert.equal(root.parent,null);assert.equal(released,draws+materials.size,name+" resource disposal");
  console.log(name.padEnd(20),String(draws).padStart(2),"draws",String(triangles).padStart(6),"triangles");
}

if(process.argv.includes("--stills")){
  const {chromium}=await import("@playwright/test");
  const folder=resolve("test-results/raid-art");await mkdir(folder,{recursive:true});
  const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/__raid_art_review",route=>route.fulfill({contentType:"text/html",body:'<style>*{margin:0}canvas{display:block}</style><canvas></canvas>'}));
    await page.goto(new URL("/__raid_art_review",process.argv[2]).href);
    const backend=await page.evaluate(async()=>{
      const source=await (await fetch("/src/campaign/raid-art.ts")).text();
      const url=source.match(/from\s*["']([^"']*three[._/]webgpu[^"']*)["']/)?.[1];
      if(!url)throw Error("Vite did not resolve the raid builder's three/webgpu import");
      const T=await import(url),art=await import("/src/campaign/raid-art.ts");
      const renderer=new T.WebGPURenderer({canvas:document.querySelector("canvas"),antialias:true});
      renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
      await renderer.init();renderer.toneMapping=T.ACESFilmicToneMapping;
      const scene=new T.Scene();scene.background=new T.Color(0xa7acae);
      const floor=new T.Mesh(new T.PlaneGeometry(300,300),new T.MeshStandardMaterial({color:0x919797,roughness:.93}));
      floor.rotation.x=-Math.PI/2;floor.position.y=-.009;floor.receiveShadow=true;scene.add(floor);
      const hemi=new T.HemisphereLight(0xe3edfc,0xafa294,1.6),key=new T.DirectionalLight(0xfff1db,2.6);
      key.position.set(-6,11,6);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
      Object.assign(key.shadow.camera,{left:-6,right:6,bottom:-6,top:6,near:.1,far:35});
      key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.0002;scene.add(hemi,key);
      const camera=new T.PerspectiveCamera(45,innerWidth/innerHeight,.03,200);
      let current,previous;
      window.drawRaid=async(fn,arg,distance)=>{
        if(distance===3||!current){previous=current;current=art[fn](arg);scene.add(current.root);previous?.dispose();}
        const box=new T.Box3().setFromObject(current.root,true),target=box.getCenter(new T.Vector3());
        const face=fn==="wallBreach"||fn==="barricade";
        const angle=(face?-.33:distance===30?2.37:-.99),up=distance===3?1.65:distance===30?12:30;
        const forward=new T.Vector3(Math.sin(angle),0,Math.cos(angle)),span=box.getSize(new T.Vector3());
        // Near distance is from the visible body surface. Far distances are slant ranges to its centre.
        const offset=Math.min(Math.abs(span.x/(2*forward.x)),Math.abs(span.z/(2*forward.z)));
        const range=distance===3?3+offset:Math.sqrt(distance*distance-(up-target.y)**2);
        camera.position.copy(target).addScaledVector(forward,range);camera.position.y=up;camera.lookAt(target);
        camera.fov=distance===3?58:45;camera.updateProjectionMatrix();
        if(distance===3){
          // Frame long vehicles without moving the eye. Preserve the fixed lens at both aerial distances.
          camera.updateMatrixWorld();let slope=0;
          current.root.updateMatrixWorld(true);
          current.root.traverse(node=>{
            if(!node.isMesh)return;
            const mv=camera.matrixWorldInverse.clone().multiply(node.matrixWorld),p=new T.Vector3(),pos=node.geometry.attributes.position;
            for(let i=0;i<pos.count;i++){
              p.fromBufferAttribute(pos,i).applyMatrix4(mv);
              slope=Math.max(slope,Math.abs(p.y/p.z),Math.abs(p.x/p.z)/camera.aspect);
            }
          });
          camera.fov=Math.max(camera.fov,T.MathUtils.radToDeg(2*Math.atan(slope*1.15)));camera.updateProjectionMatrix();
        }
        renderer.render(scene,camera);await new Promise(requestAnimationFrame);
      };
      return renderer.backend.isWebGPUBackend?"WebGPU":"WebGL2 fallback";
    });
    assert.equal(backend,"WebGPU");console.log("Chrome",browser.version(),backend);
    for(const spec of models)for(const d of [3,30,90]){
      await page.evaluate(([fn,arg,d])=>window.drawRaid(fn,arg,d),[spec[0],spec[1],d]);
      const path=resolve(folder,label(spec)+"-"+d+"m.png");
      await page.screenshot({path});console.log(path);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
