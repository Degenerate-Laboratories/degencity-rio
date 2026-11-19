import * as T from "three/webgpu";
import {districtNames,type DistrictId} from "../world/geography";
import {region} from "../world/regional";
import {createRegionalCity} from "../world/regional-city";
import {createAqueduct,archesView} from "../world/lapa-aqueduct";
import {createOcean} from "../world/ocean";
import {createPublicWalkers} from "../world/public-walkers";
import {createRoadLighting} from "../world/road-lighting";
import {createHarbour,harbourDeck} from "../world/marina-harbour";
import {createWaterfront} from "../world/waterfront";
import {createBeachSurface} from "../world/beach-surface";
import {createFauna} from "../world/coastal-fauna";
import {createTraffic} from "../world/traffic";
import {createWorldController} from "../world/controller";
import {createDistrictScenes,disposeGroup} from "./district-scenes";
import {landmarks,stopDistrict,type MapStop} from "./destinations";
import { lightWorld } from "./light";
import { Encounters } from "./encounters";
import { Ambience } from "./ambience";
import {drawRegionMap,hitStop,stopPose} from "./map";

function el<K extends HTMLElement = HTMLElement>(id: string) { return document.getElementById(id) as K; }
const canvas = el<HTMLCanvasElement>("view");
const profile=new URLSearchParams(location.search).has("profile");
const map = el<HTMLDialogElement>("map");
const play = el<HTMLButtonElement>("play");
const arrive = el<HTMLButtonElement>("arrive");
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(68,1,.12,21000);
const ambience = new Ambience();
const encounters = new Encounters(scene,text=>{ el("subtitles").textContent=text; });
let renderer: T.WebGPURenderer;
let controller: ReturnType<typeof createWorldController>;
let details:ReturnType<typeof createDistrictScenes>, regional:Awaited<ReturnType<typeof createRegionalCity>>;
let traffic:ReturnType<typeof createTraffic>, ocean:Awaited<ReturnType<typeof createOcean>>,fauna:ReturnType<typeof createFauna>;
let publicWalkers:ReturnType<typeof createPublicWalkers>;
let streetLights:ReturnType<typeof createRoadLighting>;
let harbour:ReturnType<typeof createHarbour>;
let waterfront:ReturnType<typeof createWaterfront>;
let beachSurface:Awaited<ReturnType<typeof createBeachSurface>>;
let aqueduct:ReturnType<typeof createAqueduct>;
const roadUsers:{x:number;y:number;z:number}[]=[];
let worldTime=0;
let district:DistrictId="lapa",staging:DistrictId|null=null,selected:MapStop="lapa",arrival:MapStop="lapa";
let started = false, ready = false, requested = false, failed = false;
let last = 0, lastHud = -1, startedAt = 0;
let lighting: Awaited<ReturnType<typeof lightWorld>>;

function track(x:number,z:number) {
  details.stream(x,z);regional.update(x,z);streetLights.update(x,z);waterfront.update(x,z);
  const here=region.districtAt(x,z);
  if(here!==staging) {
    staging=here;
    if(here)void encounters.arrive(here,details.anchors(here));else encounters.clear();
  }
  district=here??region.nearestDistrict(x,z);
  canvas.dataset.district=district;
  el("place").textContent=Math.hypot(x-archesView.x,z-archesView.z)<99?"Arcos da Lapa":districtNames[district];
}

function travel(stop:MapStop) {
  const id=stopDistrict(stop),pose=stopPose(stop);
  details.stream(pose.x,pose.z);regional.update(pose.x,pose.z);
  traffic.reset(pose,region.car(id));controller.reset(pose,region.car(id));arrival=stop;
  track(pose.x,pose.z);lastHud=-1;
}

function hud(time: number) {
  const s = controller.state;
  const driving = s.mode === "drive";
  const streetName = region.roadName(s.x,s.z);
  el("street").textContent = streetName===el("place").textContent?"":streetName;
  el("car-state").textContent = driving ? Math.round(s.speedKmh) + " km/h" : "On foot";
  canvas.dataset.mode = s.mode;
  el("hint").textContent = !driving && encounters.near(s.x,s.z) ? "F  ·  Talk" : s.canEnter ? "E  ·  Enter car" : driving ? (s.canExit ? "E  ·  Leave car" : "") :
    time - startedAt < 14000 ? "WASD  ·  Move     /     Drag  ·  Look" : "";
  drawRegionMap(el<HTMLCanvasElement>("radar"),s);
  canvas.dataset.traffic=String(traffic.group.userData.activeCars);
  canvas.dataset.movingTraffic=String(traffic.group.userData.movingCars);
  canvas.dataset.x=s.x.toFixed(2);canvas.dataset.z=s.z.toFixed(2);
  ambience.update(started && !map.open && !document.hidden,ocean.shoreDistance,district!=="copa",driving,s.speedKmh);
}

function frame(time: number) {
  const dt = last ? Math.min(.1,(time-last)/1000) : 0;
  last = time;
  if (!started || document.hidden || map.open) return;
  controller.update(dt);
  const {x,z}=controller.state;
  track(x,z);
  details.update(dt);publicWalkers.update(dt,x,z);
  roadUsers.length=0;roadUsers.push(...details.streetUsers,...publicWalkers.positions);
  traffic.update(dt,controller.state,roadUsers);fauna.update(dt,x,z);encounters.update(dt);
  if(time-lastHud>150 || lastHud<0) {hud(time);lastHud=time;}
  worldTime+=dt;aqueduct.update(worldTime);harbour.update(worldTime,x,z);
  lighting.follow(camera,time);
  canvas.dataset.ocean=ocean.update(dt,camera);
  renderer.render(scene,camera);
  if(profile){
    const r=renderer.info.render,m=renderer.info.memory;
    canvas.dataset.profile=JSON.stringify({draws:r.drawCalls,triangles:r.triangles,geometries:m.geometries,
      textures:m.textures,programs:m.programs,targets:m.renderTargets,bytes:m.total});
  }
}

function resize() {
  camera.aspect = canvas.clientWidth / Math.max(1,canvas.clientHeight);
  camera.updateProjectionMatrix(); renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
}

function select(id: MapStop) {
  selected = id;
  for (const button of el("places").querySelectorAll("button")) button.setAttribute("aria-pressed",String(button.dataset.id === id));
  const place = landmarks.find(d => d.id === id)!;
  el("district-name").textContent = place.name;
  el("district-copy").textContent = place.description;
  arrive.textContent = "Fast travel";
  const target=stopPose(id),state=controller.state;
  const route=Math.hypot(target.x-state.x,target.z-state.z)>80 ? region.route(state,target) : [];
  drawRegionMap(el<HTMLCanvasElement>("street-plan"),state,id,route);
}
for (const dest of landmarks) {
  const button = document.createElement("button");
  button.dataset.id = dest.id; button.textContent = dest.name;
  button.onclick = () => select(dest.id); el("places").append(button);
}
function openMap() {
  if (!started || map.open) return;
  encounters.stop();
  controller.setActive(false);
  ambience.update(false,Infinity,false,false,0);
  map.showModal(); select(Math.hypot(controller.state.x-archesView.x,controller.state.z-archesView.z)<95?"arches":district);
}
function resume() { if (map.open) map.close(); }
map.addEventListener("close",() => { controller.setActive(true); canvas.focus(); last = 0; });
map.addEventListener("cancel",event => { event.preventDefault(); resume(); });
el("map-button").onclick = openMap; el("resume").onclick = resume;
arrive.onclick = () => { travel(selected); resume(); };
el("restart").onclick = () => { travel(stopDistrict(arrival)===district?arrival:district); startedAt=performance.now(); resume(); };
el("sound").onclick = () => {
  ambience.enabled = !ambience.enabled;
  el("sound").setAttribute("aria-pressed",String(ambience.enabled)); el("sound").textContent = ambience.enabled ? "Sound on" : "Sound off";
};
window.addEventListener("keydown",event => {
  if (!started || event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
  if (!map.open && event.code === "KeyF" && controller.state.mode==="foot") {
    void encounters.speak(controller.state.x,controller.state.z);
  }
  if (event.code === "KeyM" || event.code === "Escape") {
    event.preventDefault();
    if (map.open) resume(); else openMap();
  }
});
document.addEventListener("visibilitychange",() => { if (document.hidden) openMap(); });
el<HTMLCanvasElement>("street-plan").onclick=event=>{const id=hitStop(el("street-plan"),event);if(id)select(id);};
const credits = el("credits");
credits.innerHTML = 'Geography © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> (ODbL). <a href="./geography/rio-map.zip" download>Download the Rio map data</a> · <a href="./world-credits.txt" target="_blank" rel="noopener">World credits and licenses</a>.';

function begin() {
  requested = true;
  if (!ready) { play.disabled = true; el("load").textContent = "Loading Lapa…"; return; }
  started = true; startedAt=performance.now();
  el("entry").hidden=true; el("hud").hidden=false;
  controller.setActive(true); canvas.focus(); hud(startedAt);
}
play.onclick = () => {
  if (failed) { location.reload(); return; }
  try { ambience.start(); } catch { ambience.enabled = false; }
  begin();
};

async function boot() {
  renderer = new T.WebGPURenderer({canvas,antialias:true,forceWebGL:new URLSearchParams(location.search).get("renderer")==="webgl2"});
  await renderer.init();
  canvas.dataset.renderer = "isWebGPUBackend" in renderer.backend ? "WebGPU" : "WebGL 2";
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.03; resize();
  renderer.shadowMap.enabled=true;
  lighting = await lightWorld(scene);
  const native=canvas.dataset.renderer==="WebGPU";
  details=createDistrictScenes(scene);regional=await createRegionalCity();scene.add(regional.group);
  streetLights=createRoadLighting();scene.add(streetLights.group);
  aqueduct=createAqueduct();aqueduct.update(0);scene.add(aqueduct.group);
  harbour=createHarbour();scene.add(harbour.group);
  waterfront=createWaterfront();publicWalkers=createPublicWalkers();scene.add(waterfront.group,publicWalkers.group);
  const start=region.spawn("lapa");details.stream(start.x,start.z);
  traffic=createTraffic(region,details.surface,start,region.car("lapa"));scene.add(traffic.group);
  controller=createWorldController(scene,camera,canvas,{
    groundHeight:(x,z)=>harbourDeck(x,z)??details.surface.groundHeight(x,z),
    canMove:(x,z,r,drive=false)=>(harbourDeck(x,z)!==undefined?!drive:details.surface.canMove(x,z,r,drive))&&
      !waterfront.blocks(x,z,r)&&!streetLights.blocks(x,z,r)&&!traffic.blocks(x,z,r)
  },start,region.car("lapa"));
  fauna=createFauna(region,native);scene.add(fauna.group);
  beachSurface=await createBeachSurface();scene.add(beachSurface.mesh);
  ocean=await createOcean(renderer,scene,region,native,lighting,beachSurface);
  track(start.x,start.z);controller.setActive(false);
  await regional.waitForTiles();
  details.update(0);
  lighting.follow(camera,0);
  canvas.dataset.ocean=ocean.update(0,camera);
  await renderer.compileAsync(scene,camera);
  renderer.render(scene,camera);
  const gpu = renderer.backend as {device?: {queue: {onSubmittedWorkDone():Promise<void>}}};
  await gpu.device?.queue.onSubmittedWorkDone();
  window.addEventListener("resize",resize);
  await renderer.setAnimationLoop(frame);
  ready = true; canvas.dataset.ready="true";
  if (requested) begin();
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    void navigator.serviceWorker.register(new URL("./sw.js",document.baseURI).href,{updateViaCache:"none"})
      .then(() => navigator.serviceWorker.ready)
      .then(() => { el("offline").textContent="This world is available offline on this device."; })
      .catch(() => { el("offline").textContent="Local browser caching is unavailable."; });
  }
}
void boot().catch(error => {
  console.error(error); failed=true; play.disabled=false; play.textContent="Retry";
  el("load").textContent="The world could not open. Enable WebGL 2 or WebGPU in this browser and retry.";
});
window.addEventListener("pagehide",e => {
  if (e.persisted) return;
  encounters.clear();
  streetLights?.dispose();
  void renderer?.setAnimationLoop(null); controller?.dispose(); traffic?.dispose(); fauna?.dispose(); beachSurface?.dispose(); waterfront?.dispose(); harbour?.dispose(); publicWalkers?.dispose(); ocean?.dispose(); details?.dispose(); regional?.dispose();
  if(aqueduct)disposeGroup(aqueduct.group); lighting?.dispose(); ambience.dispose(); renderer?.dispose();
});
