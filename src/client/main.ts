import {baseAt,baseArrival,baseNotice,noCivilianWalks} from "../world/base-zones";
import {policeJet} from "../world/aircraft-stands";
import {dopaPoint,dopaSite,inDopaBlock} from "../world/dopa-site";
import {G8,gangMission} from "../campaign/gang-convoy";
import {speak as performLine} from "../story/performance";
import {localizeMarkup,setUiText,uiText} from "./ui-text";
import {playGallery} from "./story-gallery";
import {hospital} from "../campaign/ridge-warning";
import {clinicShot} from "./clinic";
import {raidRecovery,RaidStage} from "../campaign/raid-checkpoint";
import {isRivalAssault,rivalLeft} from "../campaign/coruja-crew";
import {aurelioBar,barHeading,nearBoteco} from "../campaign/rival-places";
import {arrivalParking,kerbParking,rivalParking} from "../campaign/motorcycle-parking";
import {reviewHelicopter,loadPilotHelicopter} from "./review-helicopter";
import {createAirfields,airfieldStops} from "./airfields";
import {createSideQuests,sideColor,sideContactArrival} from "./side-quests";
import {reviewPlane} from "./review-plane";
import {loadPilotPlane} from "./flybaby";
import {inBabilonia,settledBabilonia,underSurveyedRoof} from "../world/babilonia";
import {campaignPassenger} from "../campaign/passenger";
import {missingShotCast,recordCastWait} from "./shot-cast";
import {createMissionCastLoader} from "./mission-cast-loader";
import {registerOfflineCache} from "./offline-cache";
import {crewAtVans} from "../campaign/rival-places";
import {playCampaignVoice,muteCampaignVoice} from "../campaign/voice";
import {startCampaign} from "../campaign/play";
import {rivalMission} from "../campaign/rival-climb";
import {dawn, deadline, freshCampaign, home, homeCar} from "../campaign/save";
import {castCard,dressCaption} from "../campaign/cast-cards";
import {atBreakfast} from "../campaign/copa-opening";
import type {Place, ShotAsset} from "../campaign/types";
import {compoundBlocks,compoundHeight,compoundRoof,streamCompound} from "../campaign/compound";
import "./preload";
import * as T from "three/webgpu";
import {districtNames,type DistrictId} from "../world/geography";
import {raidVehicleDots} from "../campaign/raid-combat";
import {G5} from "../campaign/gang-boat";
import {aboard,boatChairs} from "../world/peixe-speedboat";
import {departure,marinaBike,TRANSFER} from "../campaign/gang-boat-places";
import {G6} from "../campaign/gang-baile";
import {gangActive,plumaKerb,quadraCentre,quadraKerb} from "../campaign/gang-places";
import {clinicExit} from "../campaign/gang-clinic";
import {gateBell,siteDistance} from "../world/coruja-site";
import {stationAddress,stationKerb} from "../world/praia-vermelha";
import {atStationEntrance,baseStationHeight,mountainStationName} from "../world/bondinho";
import {compoundLocation,raidMusterStreet} from "../campaign/place-names";
import {aircraftStandOccupied,marchCrossing,muster} from "../campaign/police-places";
import {region} from "../world/regional";
import {BORE} from "../world/road-grade";
import {bootDone} from "../world/booted";
import {drawQuestMap} from "./quest-map";
import {installCheatsMenu} from "./cheats-menu";
import {rewindEntries,resetQuestHistory} from "./quest-replay";
import {installQAConsole,QA_SAVE,visitSave,qaActive,qaStart,travelAssist,replayEnabled,playtest,godMode,testStarts,startAt} from "./qa-console";
import {createCarShop} from "./car-shop";
import {bikeModels} from "../gyms/driving/procedural-car";
import {createNightGunfire} from "./night-gunfire";
import {promptCompletion,queueCompletion,watchCompletionBoard} from "./completion-board";
import {checkpoint,completedSnapshot,lockCompletedSave,openSaves,resetCheckpoint,saveSlot,saveSummary} from "./save-slots";
import {clearReceipt,showReceipt} from "./save-receipt";
import {loadRegularSave,loadTestSave} from "./qa-console";
import {setMark,stepTitle} from "./checklist";
import {questStage} from "../campaign/quest-outline";
import {createFpPhone} from "./fp-phone";
import {createRegionalCity} from "../world/regional-city";
import {createAqueduct,archesView} from "../world/lapa-aqueduct";
import {createOcean} from "../world/ocean";
import {createCopaMetrics} from "./copa-lab";
import {advancedWater,chaos,copaLab,quality,rendererChoice,setAdvancedWater} from "./settings";
import {createMusicBus} from "./music";
import {activePreset,chooseGraphics,createGraphicsPanel,initialGraphics} from "./graphics";
import {createPerformanceOverlay,heapUsed,type FrameScene} from "./performance-overlay";
import type {createPerfRecorder} from "./perf-recorder";
import {campaignPerformanceHosted,createCampaignPerformance,markCampaignPlayRequest,performanceNoticeKey,reportCampaignBoot,type CampaignPerformanceScene} from "./campaign-performance";
import {bilingualSubtitle,createHudSubtitles,subtitleChannel,subtitleText} from "./subtitles";
import {createPublicWalkers} from "../world/public-walkers";
import {createBeachPeople} from "../world/beach-people";
import {createRoadLighting} from "../world/road-lighting";
import {createPowerLines} from "../world/power-lines";
import {createHarbour,harbourDeck} from "../world/marina-harbour";
import {createWaterfront} from "../world/waterfront";
import {createBeachSurface} from "../world/beach-surface";
import {createFauna} from "../world/coastal-fauna";
import {createTraffic,type TrafficCar} from "../world/traffic";
import {driverSeat} from "../world/traffic-fleet";
import {fights,temperament,type Ped} from "../drive/street";
import {createWorldController} from "../world/controller";
import {createCityFleet} from "./city-fleet";
import {createRaceCar} from "./race-car";
import {createStreetRaces,racePrize} from "./street-races";
import {createHeat} from "./heat";
import {castAttempts,castDetail,CastPerson,createCastRenderer,people,retryCast} from "./cast-person";
import {warmMissionCast} from "./street-actor";
import {warmCrowdClips} from "./crowd-clips";
import {swimRate} from "./swimming";
import {createCityInjuries} from "./city-injury";
import RAPIER from "@dimforge/rapier3d-compat";
import {arms,createCityGun} from "./city-gun";
import {createWeaponDrops} from "./weapon-drops";
import {createCashDrops,createDeliveries,createMugging,reais,save,wallet} from "./money";
import {createVenues} from "./venues";
import {createJobs} from "./jobs";
import {roster} from "./street-roster";
import {createPreviewLap} from "./preview-lap";
import {circuits,raceStarts} from "../world/circuits";
import {startForest} from "../world/forest";
import {createDistrictScenes,disposeGroup} from "./district-scenes";
import {landmarks,raceAt,stopDistrict,venueAt,type MapStop} from "./destinations";
import {createRaceVenues} from "../world/race-venues";
import {bedHeight,blocksBedTree,inBoulevardBed} from "../world/boulevard-plan";
import { lightWorld } from "./light";
import { Encounters } from "./encounters";
import { Ambience } from "./ambience";
import {createSoundscape} from "./soundscape";
import {drawRegionMap,hitMapPin,hitLandmark,mapLocations,stopPose,type MapLocation} from "./map";
import {createMapViewport} from "./map-viewport";
import {createHud} from "./hud";
import {createPhone,type Service} from "./phone";
import {buildMaps} from "./phone/maps";
import {readPhone} from "./phone/inbox";
import {readSaveSlot} from "./save-storage";
import {deliveryReplies,garageReplies,hotlineReply,lawyerReplies,taxiReply,voicemailNames,voicemailReply,witnessReply} from "../content/city-dialogue";
import {createCitySound} from "./city-sound";
import {createDialogueVoice} from "./dialogue-voice";
import {createTrafficSound} from "./traffic-sound";
import {createTrafficDebug} from "./traffic-debug";
import {installCoords} from "./coords";
import {createSpeedRush} from "./speed-rush";
import {setMixMuted} from "./audio-mix";
import {cityOutput,unlockAudio} from "./audio-context";
import {createChopper} from "./chopper";
import {createStory,type Story,type StoryWorld} from "../story";
import type {LineRow} from "../story/types";
import {acts} from "../story/script";
import {gangCompound} from "../world/geography";
import {rideEngine} from "../story/ride-engine";
import {og} from "@opengamehq/sdk";
import {watchGoodBoy} from "./good-boy";
// Boot stages are marked boot:<stage> on the performance timeline, to time loading against OpenGame's budget.
performance.mark("boot:main-module");

function el<K extends HTMLElement = HTMLElement>(id: string) { return document.getElementById(id) as K; }

/** Bring the player's car to the kerb beside them: the first clear spot to either side or ahead. */
function bringCar() {
  const s=controller.state,yaw=s.heading,rx=Math.cos(yaw),rz=Math.sin(yaw),fx=Math.sin(yaw),fz=-Math.cos(yaw);
  for(const [a,b] of [[3.4,1],[-3.4,1],[0,6],[3.4,-3],[-3.4,-3],[6,0],[-6,0]]){
    const x=s.x+rx*a+fx*b,z=s.z+rz*a+fz*b;
    if(!(globalThis as {__carBlocked?:(x:number,z:number,r:number)=>boolean}).__carBlocked?.(x,z,1.3)){controller.reset({x:s.x,z:s.z,yaw},{x,z,yaw});return true;}
  }
  return false;
}
const hudSubtitles=createHudSubtitles(el("subtitles"));
function captionSide(channel?:string){
  return channel==="CORUJAS"?"enemy":channel==="POLICE"||channel==="MARIMBONDOS"||channel==="AURÉLIO"?"ally":undefined;
}
function subtitle(pt:string,en?:string){
  dressCaption(el("subtitles"));
  hudSubtitles.show(pt,()=>bilingualSubtitle(pt,en));
  return dialogueVoice.say(pt);
}
// Phone contacts. Fictional people and services; the cast's own numbers go to voicemail until the writer gives them lines.
const contacts:Service[]=[
  {name:"Beto’s Garage",role:"Garage · brings your car",at:{...stopPose("paint-shop"),name:"Pintura Rápida Copa"},call:()=>controller.state.mode==="drive"?garageReplies.driving:bringCar()?garageReplies.delivered:garageReplies.blocked},
  {name:"Dona Célia",role:"Lawyer",call:()=>heat?.stars?lawyerReplies.wanted:lawyerReplies.clean},
  {name:"Táxi Mar Azul",role:"A quick ride across the map",call:()=>{setTimeout(openMap,900);return taxiReply;}},
  {name:"Disque-Bagunça",role:"Calls the police",call:()=>{heat?.add(14);return hotlineReply;}},
  ...voicemailNames.map(name=>({name,role:"Voicemail",freeRoamOnly:true,call:()=>voicemailReply(name)})),
];
const phone=createPhone(el("phone"),{
  missions:()=>missions,isFreeRoam:()=>!campaign&&!story,player:()=>controller.state,services:contacts,extras,
  cash:()=>wallet.cash,endings:()=>save.seenEndings,save:()=>store(),notice:text=>hudView.toast(text),
  active(on){
    if(on)missions?.cancelHold();
    controller.setActive(!on&&!map.open&&!qaOpen&&!flight&&!missions?.busy&&!missionShot&&!story?.watching);
    if(!on)canvas.focus();
  },
  toggle:()=>togglePhone(),openMap,openCheats:()=>{openMap();mapView("cheats");el("cheat-code").focus();},sound:()=>ambience.enabled,toggleSound:()=>el("sound").click(),
  weather:()=>lighting.clock,setWeather:w=>lighting.setWeather(w),setHour:h=>lighting.setHour(h),
  caption:subtitle,
  isCaptionCurrent:hudSubtitles.isShowing,
});
function togglePhone(){
  if(map.open||flight||clinic||qaOpen||carShop.busy||missions?.busy||missionShot||story?.quiet||venues?.busy)return;
  if(missions)missions.phone();else phone.enter();
}
const hudView=createHud({
  weapons:()=>gun?.weapons()??[{id:"unarmed",name:"Unarmed"}],
  actions:()=>wheelActions??(missions?[{id:"phone",name:missions.menuLabel(),pick:togglePhone},
    {id:"map",name:"Map",pick:openMap},...(gun?.weapons()??[]).map((w,i)=>({...w,pick:()=>{if(!w.locked)gun?.equip(i);}}))]:undefined),
  phone,openPhone:togglePhone,
  current:()=>gun?.held??0,
  equip:i=>{if(!story?.quiet)gun?.equip(i);},
});
const canvas = el<HTMLCanvasElement>("view");
// L: the player's x y z for reporting a place, and a shot string that reproduces the view (coords.ts).
installCoords(()=>{
  if(!controller)return undefined;
  const e=camera.matrixWorld.elements,s=controller.state;
  const pitch=Math.asin(Math.max(-1,Math.min(1,-e[9])));
  const at=flight?{x:camera.position.x,z:camera.position.z,y:camera.position.y,yaw:Math.atan2(-e[8],e[10]),mode:"flight"}
    :s.mode==="drive"?{x:s.x,z:s.z,y:cityCar?cityCar.city.car.pos.y-.5:groundHeightAt(s.x,s.z),yaw:s.heading,mode:"drive"}
    :{x:s.x,z:s.z,y:groundHeightAt(s.x,s.z,camera.position.y),yaw:s.heading,mode:"foot"};
  const favela=settledBabilonia(at.x,at.z)||underSurveyedRoof(at.x,at.z)||region.districtAt(at.x,at.z)==="hillside";
  return {...at,pitch,favela,place:region.roadName(at.x,at.z)};
});
watchGoodBoy(qaActive);
watchCompletionBoard();
window.addEventListener("rio-cheat",()=>{
  if(qaActive)return;
  if(save.campaign)save.campaign.flags.cheated=true;
  else if(save.prologue)save.prologue.cheated=true;
  else return;
  keep();
});
// The soft account: cash and weapons saved in this browser shortly after each change, and as the page goes.
// Restore the handset extension alongside the shared campaign parser.
function loadSave(raw=visitSave?JSON.stringify(visitSave()):readSaveSlot(qaActive?QA_SAVE:copaLab?"rio-copa-museum":"rio-save",qaActive||copaLab)){
  if(raw&&!qaActive){try{raw=JSON.stringify(completedSnapshot(JSON.parse(raw)));}catch{/* The save parser handles invalid saves. */}}
  save.load(raw);
  if(!save.campaign||!raw)return;
  try{save.campaign.phone=readPhone(JSON.parse(raw)?.campaign?.phone);}catch{/* The base save parser handles invalid saves. */}
}
loadSave();
let saving=0,pendingClinic=false,otherTab=false,retiring=false;
function takeSaveOwnership(){
  if(!otherTab)return;
  otherTab=false;el("save-status").hidden=true;
}
let lastStorage: ReturnType<typeof save.write> = "device";
const store=(reason?:string)=>{
  if(retiring)return;
  if(save.campaign&&missions&&fleet?.bike){const {x,z,yaw}=fleet.bike;save.campaign.bikePlace={x,z,yaw};}
  if(save.campaign&&missions&&!missionShot){const {x,z,heading}=controller.state;save.campaign.lastPlace={x,z,yaw:heading,name:"Last stop"};}
  // Commit the destination alongside the bill, even if the tab closes
  // while the knockdown notice is still on screen.
  if(pendingClinic&&save.campaign){
    save.campaign.lastPlace={...hospital};
    save.campaign.bikePlace=kerbParking(hospital);
  }
  const kit=gun?.kit()??save.kit,stars=pendingClinic?0:heat?.stars??0;
  // A different tab has a newer world. Keep this one playable and allow a
  // manual copy, but don't write our position into the other tab's mission.
  if(otherTab&&!qaActive){save.kit=kit;save.stars=stars;return;}
  const storage=save.write(kit,stars);
  if(started&&campaign&&!storyStart&&!copaLab){
    const message=checkpoint(save.snapshot(),storage,reason);
    if(message)showReceipt(message);
  }
  const run=save.campaign;
  if(!visitSave&&run?.ending&&run.flags.endingWatched&&run.runId&&lockCompletedSave(run.runId,save.snapshot())){
    // A test session or any code is a cheat run: posted with a *. A run that did not begin at New game has no time.
    const cheated=qaActive||!!run.flags.cheated;
    if(run.ending!=="deadline"&&run.steps.runSeconds!==undefined)queueCompletion(run.runId,run.steps.runSeconds,run.ending,cheated);
  }
  if(storage!==lastStorage){
    lastStorage=storage;
    const message=storage==="memory" ? "Browser storage is blocked. Progress lasts until you leave this page." :
      storage==="tab" && !qaActive ? "Progress is saved for this tab. Keep it open to continue later." : "";
    const status=el("save-status");
    setUiText(status, message);status.hidden=!message;
    if(message)hudView.toast(message);
  }
};
const keep=()=>{clearTimeout(saving);saving=window.setTimeout(store,300);};
window.addEventListener("storage",e=>{
  if(copaLab||qaActive||e.key!=="rio-save")return;
  clearTimeout(saving);
  if(campaign&&started){
    if(otherTab)return;
    otherTab=true;
    const status=el("save-status"),message="A newer save is open in another tab. Load it to continue saving.";
    setUiText(status,message);status.hidden=false;hudView.toast(message);return;
  }
  loadSave(e.newValue);gun?.strip();gun?.restore(save.kit);showCash(0);
  if(campaign)labelPlay();
});
const showCash=(change:number)=>{hudView.cash(wallet.cash,change);canvas.dataset.cash=String(wallet.cash);if(change)keep();};
wallet.onChange=showCash;showCash(0);
const profile=new URLSearchParams(location.search).has("profile");
// GPU time of the render and compute passes of each frame, for scripts/check-frame.mjs.
const gpuMs:number[]=[];Object.assign(globalThis,{__gpuMs:gpuMs});
const lap=circuits.find(c=>c.id===new URLSearchParams(location.search).get("lap"))?.id;
// ?story=<scene id> plays the screenplay from that scene, e.g. ?story=1.01; &outcome=lose takes the losing race.
// Play is the campaign: the game's only play mode. On the dev server a link with any other query (the review and check
// links, ?freeroam) opens in free roam for the authors, and ?story=<scene> starts at that scene.
const params=new URLSearchParams(location.search);
// In a build the game has no other mode: Play is the campaign whatever the link says. The author links work on the dev server.
let storyStart=qaStart??(import.meta.env.PROD?undefined:params.get("story")??undefined);
const regularCampaign=!copaLab&&(import.meta.env.PROD||params.has("campaign")||params.has("start")||!location.search);
let campaign=qaActive||regularCampaign;
let copaMetrics:ReturnType<typeof createCopaMetrics>|undefined;
let localPerf:ReturnType<typeof createPerfRecorder>|undefined;
let perfOverlay:ReturnType<typeof createPerformanceOverlay>|undefined;
const perfStartKey="rio-perf-next-start";
function takePerfStart(){
  try{
    const tag=sessionStorage.getItem(perfStartKey);
    sessionStorage.removeItem(perfStartKey);
    return tag??undefined;
  }catch{return undefined;}
}
function tagPerfStart(tag:string){
  try{sessionStorage.setItem(perfStartKey,tag);}catch{}
}
let story:Story|undefined,missions:ReturnType<typeof startCampaign>|undefined;
let pillion:ReturnType<typeof campaignPassenger>|undefined;
function nandoAtBars(){
  return !!(save.campaign?.opening==="crash" && save.campaign.flags.nandoDrives && fleet?.current.personal && controller.state.mode==="drive" && !missionShot);
}
let shotRush=false; // playtest: the campaign cutscene on screen runs at ten times speed, and so do its next shots
let missionShot:{from:{x:number;y:number;z:number};to:{x:number;y:number;z:number};left:number;waiting:boolean;audioOnly:boolean;since:number;asset?:ShotAsset;sceneryOnly?:boolean}|undefined;
const shotCover=el("shot-loading"),shotStatus=el("shot-loading-status"),continueShot=el<HTMLButtonElement>("shot-listen");
const shotRetry=el<HTMLButtonElement>("shot-retry"),missionCastLoader=createMissionCastLoader();
let castHolding=false,castWaitingSince:number|undefined,castWaitLabel="";
function holdForCast(hold:boolean){
  if(castHolding===hold)return;
  castHolding=hold;
  // A brief cast load at either G5 vehicle handoff should not swallow the
  // throttle. Menus, dialogue shots, blur and longer waits still clear it.
  const route=save.campaign,escape=route?.steps.gang===G5.escape||
    (route?.steps.gang===G5.transfer&&route.steps.gangEscape===TRANSFER.street);
  const holdHelm=route?.track==="gang"&&!route.flags.gangPaused&&escape&&
    !missionShot&&!missions?.busy&&!phone.open&&!map.open&&!qaOpen&&!story?.quiet;
  if(hold){
    phone.close();controller.setActive(false,holdHelm);
    if(document.pointerLockElement)document.exitPointerLock();
  }else if(!missionShot&&!missions?.busy&&!phone.open&&!map.open&&!story?.quiet){
    controller.setActive(true,holdHelm);canvas.focus();
  }
}
continueShot.onclick=()=>{if(missionShot){missionShot.audioOnly=true;missionShot.waiting=false;canvas.focus();}};
const raidFrustum=new T.Frustum(),raidViewMatrix=new T.Matrix4(),raidCamera=new T.PerspectiveCamera();
const raidViewBody=new T.Sphere(new T.Vector3(),2.1);
function raidInView(at:{x:number;y:number;z:number}){
  let view=camera;
  if(missionShot){
    const {from,to}=missionShot;
    raidCamera.position.set(from.x,from.y,from.z);raidCamera.lookAt(to.x,to.y,to.z);
    view=raidCamera;
  }
  view.updateWorldMatrix(true,false);
  raidFrustum.setFromProjectionMatrix(raidViewMatrix.multiplyMatrices(camera.projectionMatrix,view.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth);
  raidViewBody.center.set(at.x,at.y+1.3,at.z);
  return raidFrustum.intersectsSphere(raidViewBody);
}
function showShotCover(visible:boolean){
  if(shotCover.hidden===!visible)return;
  shotCover.hidden=!visible;
  if(import.meta.env.DEV)localPerf?.loading("Mission cast or scene assets",visible);
}
function updateShotCover(){
  const closeOnly=!missionShot||!!missionShot.sceneryOnly;
  const cast=(!closeOnly||missions&&!story?.quiet)?missingShotCast(closeOnly):undefined;
  const preload=missionCastLoader.status, asset=missionShot?.asset?.()??"ready";
  const castMissing=!!preload||!!cast?.length, missing=castMissing||asset!=="ready";
  const audioOnly=!!missionShot?.audioOnly;
  if(missionShot)missionShot.waiting=(!!cast?.length||asset!=="ready")&&!audioOnly;
  holdForCast(castMissing&&!audioOnly);
  // The title or video is still playing. Staging behind it is not a visible
  // wait. Recheck on the first uncovered frame so the retry controls work.
  const behindFilm=missing&&save.campaign?.ending&&document.querySelector(".ending-film:is([data-black],[data-medium=clip])");
  showShotCover(missing&&!audioOnly&&!behindFilm);

  if(cast?.length&&!audioOnly&&castWaitingSince===undefined){
    castWaitingSince=performance.now();
    castWaitLabel=closeOnly?(save.campaign?.track??"campaign")+":arrival":"campaign:shot";
  }else if((!cast?.length||audioOnly)&&castWaitingSince!==undefined){
    recordCastWait(castWaitLabel,castWaitingSince);castWaitingSince=undefined;
  }
  const failed=cast?.some(person=>person.failedLoads>=castAttempts);
  shotRetry.hidden=audioOnly||!failed&&preload!=="failed";
  shotRetry.onclick=shotRetry.hidden?null:()=>{
    if(preload==="failed")missionCastLoader.retry();
    if(cast)for(const person of cast)if(person.failedLoads>=castAttempts)retryCast(person);
    shotRetry.hidden=true;
  };
  continueShot.hidden=!missionShot||audioOnly||castMissing||asset!=="failed"&&performance.now()-missionShot.since<12_000;
  const status=audioOnly?"Playing the scene with dialogue":!shotRetry.hidden?"Character download interrupted. Try again.":
    castMissing?"Loading characters…":asset==="failed"?"Character download interrupted. Retrying…":missing?"Loading Rio…":"";
  if(shotStatus.textContent!==status)setUiText(shotStatus,status);
  if(missionShot&&!missing)missionShot.since=performance.now();
}
function parkBike(at=save.campaign?.bikePlace??{x:-1443.25,z:3426.82,yaw:1.515}){
  if(marchCrossing(save.campaign,at.x,at.z,1))at=kerbParking({...at,name:"Atlântica"})??at;
  fleet?.parkBike({...at,y:groundHeightAt(at.x,at.z)});
}
// A warm destination can be ready synchronously. Show art only for outstanding tile I/O.
let stopArrival:(()=>void)|undefined;
function showArrival(){
  stopArrival?.();
  if(missionShot||save.campaign?.ending)return;
  const tile=regional?.arrivalTile();
  if(!started || !tile)return;
  const cover=el("arrival-loading");
  // A quick transfer should not fetch a full-screen painting just to discard it.
  let stop:(()=>void)|undefined;
  const timer=window.setTimeout(()=>{
    if(!missionShot&&!save.campaign?.ending)stop=playGallery(cover.querySelector(".story-gallery")!,save);
  },1200);
  cover.hidden=false;
  if(import.meta.env.DEV)localPerf?.loading("Destination tile",true);
  const close=()=>{
    clearTimeout(timer);stop?.();cover.hidden=true;stopArrival=undefined;
    if(import.meta.env.DEV)localPerf?.loading("Destination tile",false);
  };
  stopArrival=close;
  void tile.then(()=>{if(stopArrival===close)close();},()=>{if(stopArrival===close)close();});
}
let marinePursuit=false,marineScreened=false;
let marineMiss:(()=>{x:number;y:number;z:number}|undefined)|undefined;
function boatMissionActive(){
  const voyage=save.campaign,leg=voyage?.steps.gang??0;
  return voyage?.track==="gang"&&!voyage.flags.gangPaused&&!voyage.flags.gangClosed&&!voyage.ending&&
    (leg>=G5.ride&&leg<=G5.escape||leg===G5.transfer&&(voyage.steps.gangEscape??TRANSFER.harbour)===TRANSFER.harbour);
}
function relocate(at:Place,yaw=dawn.yaw,bike=fleet?.bike??save.campaign?.bikePlace,cover=true){
  streetRaces?.cancel();
  const gangAtSea=at===departure||boatMissionActive();
  // Older boat checkpoints parked on the water. Leave both road vehicles ashore.
  if(gangAtSea&&bike&&region.isOcean(bike.x,bike.z))bike=save.campaign?.steps.gang===G5.transfer?marinaBike:quadraKerb;
  const foot={...at,yaw},car=gangAtSea?plumaKerb:Math.hypot(at.x-home.x,at.z-home.z)<15?homeCar:arrivalParking(at,bike,yaw)??homeCar;
  storyWorld().moveTo(foot,car);parkBike(bike);if(cover)showArrival();
}
function beginMissions(resuming=false,cover=true){
  if(missions)return;
  dialogueVoice.enterCity();
  if(!save.campaign){
    const prologue=save.prologue,home=prologue?.homeArrival;
    save.prologue=undefined;save.campaign=atBreakfast(freshCampaign());resuming=true; // resuming puts Léo at the table
    if(!qaActive&&prologue?.runStart)save.campaign.steps.runStart=prologue.runStart;
    if(prologue?.cheated)save.campaign.flags.cheated=true;
    if(home)save.campaign.decisions={"0.01":home==="tv-clean"?"Played after tidying":"Played with the apartment untidy"};
    wallet.cash=40;showCash(0);
  }
  const state=save.campaign;
  missionCastLoader.sync(state);
  if(!visitSave&&!state.ending)state.runId??=crypto.randomUUID?.()??Math.random().toString(36).slice(2);
  if(resuming){const last=raidRecovery(state)??state.lastPlace??(state.opening==="bike"&&!state.flags.nandoRang?home:dawn);relocate(last,last.yaw,state.bikePlace,cover);if(save.stars)heat?.restore(save.stars);}
  if(isRivalAssault(state)&&rivalLeft(state)>0)gun?.draw("sidearm");
  pillion??=campaignPassenger(scene,region);
  if(resuming && state.opening==="crash" && state.flags.nandoDrives && fleet?.mountPersonal())controller.ride();
  let hiddenForRide:T.Object3D[]|undefined;
  missions=startCampaign({
    gallerySave:()=>save,current:()=>save.campaign??(save.campaign=freshCampaign()),scene,get player(){return controller.state;},
    onResults(){const id=save.campaign?.runId;if(!visitSave&&id)promptCompletion(id);},
    staticBox(centre,size,yaw=0){
      const world=cityCar?.city.sim.world;
      if(!world)return;
      const collider=world.createCollider(RAPIER.ColliderDesc.cuboid(size.x/2,size.y/2,size.z/2)
        .setRotation({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)}).setTranslation(centre.x,centre.y,centre.z));
      return ()=>world.removeCollider(collider,false);
    },
    raidInView,raidTargetHeight:()=>controller.crouched ? .82 : 1.25,
    ground:(x,z)=>groundHeightAt(x,z),cash:()=>wallet.cash,earn:n=>wallet.earn(n),spend:n=>wallet.spend(n),write:store,autosave:label=>{if(!save.campaign?.ending){store(label);}},
    notice:text=>hudView.toast(text.replace("Phone → Notes","Messages")),
    caption:(who,text,channel)=>{
      dressCaption(el("subtitles"),text?who:undefined);
      hudSubtitles.show(text,()=>text?(channel?"["+subtitleChannel(channel)+"] ":"")+castCard(who).name.toUpperCase()+" · "+subtitleText(text):"",captionSide(channel));
      return playCampaignVoice(who,text,ambience.enabled);
    },
    bike:()=>fleet?.bike?{x:fleet.bike.x,z:fleet.bike.z,name:"Léo’s motorcycle"}:undefined,
    dropOff(at){
      const parked=state.track==="rival"||nearBoteco(at.x,at.z)?rivalParking(at,state.steps.rival??0):kerbParking(at);
      if(!parked)return;
      const yaw=nearBoteco(at.x,at.z)?barHeading(Math.PI):parked.yaw;
      relocate(at,yaw,parked);state.lastPlace={...at,yaw};store();
    },
    ridingBike:()=>controller.state.mode==="drive"&&!!fleet?.current.personal,
    pause:on=>{controller.setActive(!on&&!map.open&&!missionShot&&!castHolding&&!phone.open);if(!on&&!phone.open)canvas.focus();}, quiet:()=>!!story?.quiet||map.open,
    restart:keepClues=>{missionCastLoader.reset();castWaitingSince=undefined;if(qaActive)rewindEntries();const before=save.campaign,next=atBreakfast(freshCampaign());if(keepClues&&before){next.clues=[...new Set([...next.clues,...before.clues])];next.notes=Object.fromEntries(Object.entries(before.notes??{}).filter(([k])=>next.clues.includes(k)));}missions?.dispose();missions=undefined;
      missionShot=undefined;missionCastLoader.reset();castWaitingSince=undefined;delete el("hud").dataset.cinematic;save.campaign=next;restartStreet();jobs?.clear();gun?.strip();wallet.cash=40;showCash(0);relocate(next.lastPlace!,next.lastPlace!.yaw,next.bikePlace);beginMissions();store();controller.setActive(true);},
    openPhone:phone.enter,closePhone:phone.close,phoneOpen:()=>phone.open,
    openProgress:()=>{openMap();mapView("quests");},travel:relocate,streetBlocked,stars:()=>heat?.stars??0,hurt:n=>heat?.hurt(n),wanted:n=>{if(!heat)return;if(n>heat.stars)heat.restore(n);else if(n===heat.stars)heat.spot();},arm:()=>{if(gun){if(!gun.owns("sidearm"))gun.grant("sidearm");else gun.buyAmmo("sidearm",2); }},
    canBeCaptured:()=> (heat?.health??100)>0, recoverAtClinic:()=>heat?.heal(),recoverHealth:amount=>heat?.recover(amount),health:()=>heat?.health??100,struck:()=>gun?.struck(),
    clearHeat:()=>{heat?.clear();chopper?.clear();},
    armory:gun,
    shout:(at,kind,reach)=>citySound.shout(at,kind,"morro",reach),
    convoyAudio:(vehicles,flanks,speed)=>trafficSound?.convoy(vehicles,flanks,speed),
    blastPerson:(person,at,dir,amount=200)=>{injuries?.hit(person,at,dir,amount);},
    clearWounds:()=>injuries?.fx.clear(),
    filmFlash:(at,liveAudio)=>gun?.filmFlash(at,liveAudio),
    ...(import.meta.env.DEV?{checkpointLoaded:(reason:string)=>localPerf?.checkpoint(reason)}:{}),
    recoverRival:snapshot=>{
      injuries?.clear();weaponDrops?.clear();cashDrops?.clear();chopper?.clear();
      swapSave({...save.snapshot(),...snapshot,stars:0},"Yard recovery");
    },
    mountedRound:(eye,dir,muzzle)=>gun?.mountedRound(eye,dir,muzzle,missions?.ctx.raidScenery),
    blastFx:(at,physical)=>{gun?.blastLight(at);citySound.boom(at);if(physical)cityCar?.life.boom(at);roadPanic(at,70,12);},
    incoming:(from,to)=>gun?.incoming(from,to),soundEnabled:()=>ambience.enabled,
    endShot:()=>{missionShot=undefined;missionCastLoader.reset();castWaitingSince=undefined;delete el("hud").dataset.cinematic;controller.setActive(!phone.open);},
    shotWaiting:()=>!!missionShot?.waiting,
    get swim(){return controller.swim;},
    swell:(x,z)=>x!==undefined&&z!==undefined?ocean?.swimmerHeight(x,z)??0:ocean?.waterHeight??0,
    helm:boat=>controller.helm(boat),
    marinePursuit:(active,screened=false,stray)=>{marinePursuit=active;marineScreened=screened;marineMiss=stray;},
    boatObstacles:()=>harbour?.obstacles??[],
    surfMeters:(spotted,hull)=>{
      missionSurfMeters=true;
      hudView.surf(controller.swim.underwater?controller.swim.breath/12*100:undefined,spotted,hull);
    },
    carryPassenger:(at,yaw)=>controller.carryPassenger(at,yaw),
    seat:at=>{controller.seat(at);if(gun)gun.lowered=!!at;},
    hideTraffic(hide){
      // The starter car has its own view outside the traffic batch.
      if(hide&&!hiddenForRide){
        hiddenForRide=[traffic.group,cityCar?.view.group].filter((o):o is T.Group=>!!o?.visible);
        for(const o of hiddenForRide)o.visible=false;
      }else if(!hide&&hiddenForRide){
        for(const o of hiddenForRide)o.visible=true;
        hiddenForRide=undefined;
      }
    },
    shot:(from,to,seconds,asset,sceneryOnly)=>{
      phone.close();stopArrival?.();
      // A reverse angle on an already posed cast can continue on the same audio clock.
      const waiting=!shotRush&&(!sceneryOnly||!!asset&&asset()!=="ready");
      missionShot={from,to,left:seconds,asset,sceneryOnly,waiting,audioOnly:shotRush,since:performance.now()};
      el("hud").dataset.cinematic="";controller.setActive(false);
    },
    story:(from,through,done,flags)=>playStory(from,through,done,flags),
    sayLine:sayStoryLine,voiceReady:dialogueVoice.ready,
    car(){
      const s=controller.state,car=fleet?.current.car;
      if(controller.boat||s.mode!=="drive"||!car||fleet?.current.personal)return;
      return {x:car.pos.x,y:car.pos.y-.5,z:car.pos.z,yaw:car.yaw,speed:car.vLong,model:car.spec.id};
    },
    spawnCar(model,at,paint,worn){
      if(!fleet)return false;
      const ok=fleet.spawn(model,{x:at.x,y:groundHeightAt(at.x,at.z),z:at.z,yaw:at.yaw},{paint},worn);
      if(ok){const skin=fleet.current.skin;if(skin)skin.paint=paint;controller.ride();}
      return ok;
    },
    moveCar(at){
      const car=fleet?.current.car;if(!car||controller.state.mode!=="drive")return;
      car.reset({x:at.x,y:groundHeightAt(at.x,at.z),z:at.z,yaw:at.yaw},false);
      details.stream(at.x,at.z);regional.update(at.x,at.z);track(at.x,at.z);showArrival();
    },
    get roadVehicles(){return traffic?.remoteVehicles;},
  });
  Object.assign(globalThis,{__campaign:missions});
  store();
  if(travelAssist&&!state.ending)hudView.toast("Skip travel on · Space on foot, Enter while driving");
  if(state.ending)missions.showEnding();
}

const rideSound=rideEngine();
// ?eye=<metres up>,<radians down>,<metres ahead> moves the review camera off the player: &eye=150,1 for an aerial view,
// &eye=-2,0,70 to look from under the sea ahead of the beach stop.
const eye=new URLSearchParams(location.search).get("eye")?.split(",").map(Number);
const map = el<HTMLDialogElement>("map");
const play = el<HTMLButtonElement>("play");
const arrive = el<HTMLButtonElement>("arrive");
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(68,1,.12,21000);
const music=createMusicBus();
const ambience = new Ambience(),soundscape=createSoundscape(),citySound=createCitySound(),dialogueVoice=createDialogueVoice(()=>!ambience.enabled),nightGunfire=createNightGunfire();
// Made on the Play gesture, so no audio context exists before one.
let trafficSound:ReturnType<typeof createTrafficSound>|undefined;
let encounterLine="";
const encounters = new Encounters(scene,text=>{
  // A camera cut can unload the previous district after the next speaker has started.
  if(!text&&!hudSubtitles.isShowing(encounterLine))return;
  encounterLine=text;
  dressCaption(el("subtitles"));hudSubtitles.show(text,()=>subtitleText(text));
});
let renderer: T.WebGPURenderer;
let controller: ReturnType<typeof createWorldController>;
let details:ReturnType<typeof createDistrictScenes>, regional:Awaited<ReturnType<typeof createRegionalCity>>;
let lastX=0,lastZ=0,groundHeightAt=(_x:number,_z:number,_from?:number)=>0;
let heat:ReturnType<typeof createHeat>|undefined,gun:Awaited<ReturnType<typeof createCityGun>>|undefined;
let streetBlocked:(x:number,z:number,r:number)=>boolean;
let cityCar:Awaited<ReturnType<typeof createRaceCar>>|undefined,chopper:ReturnType<typeof createChopper>|undefined;
let jobs:ReturnType<typeof createJobs>|undefined;
let airfields:ReturnType<typeof createAirfields>|undefined,sideQuests:ReturnType<typeof createSideQuests>|undefined;
function freeStreet(){
  const s=save.campaign;
  if(!s||!missions||missionShot||story?.quiet)return false;
  if(s.ending)return !!s.flags.returnedToRio;
  return s.opening==="routes"&&!s.flags.copaBreakfast&&!missions.routeLocked()&&!s.flags.courierRide&&!s.flags.escortRiding;
}
function extras(){
  if(!freeStreet()||!sideQuests)return;
  return {...sideQuests.panel(),airfields:airfieldStops()};
}
function canFly(){
  return freeStreet()&&!sideQuests?.active&&!deliveries?.current&&controller.state.mode==="foot"&&!controller.boat;
}
let weaponDrops:ReturnType<typeof createWeaponDrops>|undefined;
let cashDrops:ReturnType<typeof createCashDrops>|undefined,mugging:ReturnType<typeof createMugging>|undefined,deliveries:ReturnType<typeof createDeliveries>|undefined;
// Where the player stands, for walkers squaring up to it.
const foe={x:0,z:0};
/**
 * Drivers near something frightening flee, running lights. Some who were stopped leave the car in the road and run
 * away from it on foot.
 */
function roadPanic(at:{x:number;z:number},radius:number,seconds:number){
  const street=cityCar?.city.sim.street,out:Ped[]=[];
  if(!street||!traffic)return out;
  for(const c of traffic.panic(at.x,at.z,radius,seconds) as TrafficCar[]){
    const x=c.x+Math.cos(c.yaw)*1.7,z=c.z+Math.sin(c.yaw)*1.7,ax=x-at.x,az=z-at.z,d=Math.hypot(ax,az)||1;
    let look=Math.floor(Math.random()*1e5);while(temperament(look)!=="runner")look++;
    const i=street.addPed({ax:x,az:z,bx:x+ax/d*60,bz:z+az/d*60,y:groundHeightAt(x,z,c.y+1),speed:1.3,look});
    // Out of the car and away at a sprint, not down beside it.
    street.peds[i].sprint=true;street.threat("panic",at.x,at.z,1e4,seconds,1,street.peds[i]);out.push(street.peds[i]);
  }
  return out;
}
let gunSeenWait=0;
// The story's phone in Léo's hand, and what it puts on the Tab wheel.
let fpPhone:ReturnType<typeof createFpPhone>|undefined,wheelActions:{id:string;name:string;pick():void}[]|undefined;
let honkWait=2,nearShout=0,aimWait=0,lastStars=0,cellRadar:{x:number;z:number;color:string;size?:number}[]=[];
let prevCruise=false; // to toast when the C cruise/auto-pilot hold flips
let missionSurfMeters=false,shownBreath:number|undefined;
let graphics:ReturnType<typeof createGraphicsPanel>|undefined;
let campaignPerformance:ReturnType<typeof createCampaignPerformance>;
let traffic:ReturnType<typeof createTraffic>, ocean:Awaited<ReturnType<typeof createOcean>>,fauna:ReturnType<typeof createFauna>;
let fleet:ReturnType<typeof createCityFleet>|undefined;
let trafficDebug:ReturnType<typeof createTrafficDebug>|undefined;
let speedRush:ReturnType<typeof createSpeedRush>|undefined;
let player:CastPerson|undefined;
const playerHit=new T.Vector3(),playerDirection=new T.Vector3(),aimDirection=new T.Vector3();
let castRenderer:Awaited<ReturnType<typeof createCastRenderer>>;
let injuries:Awaited<ReturnType<typeof createCityInjuries>>|undefined;
let publicWalkers:ReturnType<typeof createPublicWalkers>,beachPeople:ReturnType<typeof createBeachPeople>;
let forest:ReturnType<typeof startForest>|undefined;
let streetLights:ReturnType<typeof createRoadLighting>;
let powerLines:ReturnType<typeof createPowerLines>|undefined;
let harbour:ReturnType<typeof createHarbour>;
let waterfront:ReturnType<typeof createWaterfront>;
let beachSurface:Awaited<ReturnType<typeof createBeachSurface>>;
let aqueduct:ReturnType<typeof createAqueduct>;
let streetRaces:ReturnType<typeof createStreetRaces>|undefined;
let raceVenues:ReturnType<typeof createRaceVenues>,venues:ReturnType<typeof createVenues>|undefined;
const roadUsers:{x:number;y:number;z:number}[]=[];
let worldTime=0,inCopacabana=false;
let district:DistrictId="lapa",staging:DistrictId|null=null,selected:MapStop="lapa",arrival:MapStop="lapa";
let started = false, ready = false, requested = false, failed = false;
let last = 0, lastHud = -1, startedAt = 0;
let lighting: Awaited<ReturnType<typeof lightWorld>>;
/** 1 while the camera is in a tunnel bore or a room, eased over about a second: their lamps are metered, not the sun. */
let indoorExposure=0;

function track(x:number,z:number) {
  streamCompound(scene,x,z);details.stream(x,z);regional.update(x,z);streetLights.update(x,z);powerLines?.update(x,z);waterfront.update(x,z);
  const here=region.districtAt(x,z);
  if(here!==staging) {
    staging=here;
    if(here)void encounters.arrive(here,details.anchors(here));else encounters.clear();
  }
  district=here??region.nearestDistrict(x,z);
  canvas.dataset.district=district;
  const onMusterStreet=Math.hypot(x-muster.x,z-muster.z)<80&&region.roadName(x,z)===raidMusterStreet;
  const atCompound=siteDistance(x,z)<1||compoundHeight(x,z)!==undefined;
  const bairro=here?undefined:region.bairro(x,z);
  inCopacabana=here==="copa" || bairro==="Copacabana";
  const neighbourhood=bairro||districtNames[district];
  setUiText(el("place"), atCompound?compoundLocation:nearBoteco(x,z)?aurelioBar.name:mountainStationName(x,z)??(
    missions?.sightseeing?"Bondinho · Morro da Urca – Pão de Açúcar":
    save.campaign?.flags.gangBatismo&&Math.hypot(x-clinicExit.x,z-clinicExit.z)<12?clinicExit.name:
    inBabilonia(x,z)?"Morro da Babilônia · Leme":onMusterStreet?"Leme":
    tabajarasFace(x,z)?"Tabajaras · Copacabana":
    Math.hypot(x-archesView.x,z-archesView.z)<99?"Arcos da Lapa":neighbourhood));
}

/** The Copacabana face of the Tabajaras, from the boca on the Ladeira up to Casa do Neblina (gang-places.ts). */
function tabajarasFace(x:number,z:number){
  const {boca,quadra,casa,lookout}=gangCompound;
  if(Math.hypot(x-lookout.x,z-lookout.z)<12)return true;
  return Math.hypot(x-boca.x,z-boca.z)<45||Math.hypot(x-quadra.x,z-quadra.z)<70||Math.hypot(x-casa.x,z-casa.z)<60||
    x>-1000&&x<-900&&z>5390&&z<5530;
}
function restartStreet() {
  streetRaces?.cancel();
  if(player)injuries?.recover(player);
  gun?.reset();
  if (story?.quiet) gun?.equip(0);
}
function travel(stop:MapStop) {
  streetRaces?.cancel();
  injuries?.clear();fleet?.reset();cashDrops?.clear();weaponDrops?.clear();mugging?.clear();venues?.close();deliveries?.fail();
  if(cityCar){
    const street=cityCar.city.sim.street;street.restartWalkers(new Set(cityCar.city.liveCells));
    // Walkers with no street cell (adopted crowds) skip the restart: end their fights here so none follows the player.
    for(const ped of street.peds)if(ped.mood==="brawling")street.provoke(ped,ped.foe??ped,false);
    street.swings.length=0;
  }
  const id=stopDistrict(stop),pose=stopPose(stop),race=raceAt(stop);
  // At a race start the car waits on the first grid slot, pointing down the course; at a venue, at the kerb outside.
  const car=race?{x:race.x-race.fx*6+race.fz*race.half*.45,z:race.z-race.fz*6-race.fx*race.half*.45,yaw:race.yaw}:venueAt(stop)?.car??region.car(id);
  details.stream(pose.x,pose.z);regional.update(pose.x,pose.z);
  traffic.reset(pose,car);controller.reset(pose,car);arrival=stop;
  track(pose.x,pose.z);lastHud=-1;showArrival();
}

function inMarch(){
  const {x,z,mode}=controller.state;
  return mode==="foot"&&save.campaign?.track==="police"&&marchCrossing(save.campaign,x,z,6);
}

function hud(time: number) {
  const s = controller.state;
  const driving = s.mode === "drive", undercover=inMarch();
  const streetName = missions?.sightseeing?"Parque Bondinho":atStationEntrance(s.x,s.z)?stationAddress:
    siteDistance(s.x,s.z)<0?"":region.roadName(s.x,s.z,"",driving);
  setUiText(el("street"), uiText(streetName)===el("place").textContent?"":streetName);
  setUiText(el("car-state"), driving ? "" : gun ? "" : "On foot");
  el("car-state").hidden = !!gun || driving;
  el("aim").hidden = driving || undercover || !!missions?.sightseeing || !gun?.firearm;
  el("cash").hidden = !!story?.quiet;
  const boat=controller.boat,car=boat?undefined:cityCar?.city.car;
  hudView.speed(driving?s.speedKmh:undefined,car?(car.vLong<-.5?"R":car.speed<.5&&!car.input.throttle?"N":String(car.gear)):"",car?car.nos:boat?.boost??0,driving?(boat?.name??car?.spec.name??""):"");
  const held=gun?.weapons()[gun.held];
  hudView.weapon(!driving&&!undercover&&held?held:undefined);
  hudView.clock(lighting.clock.hour,lighting.clock.weather);
  if(heat)hudView.heat(heat.stars,heat.searching||marineScreened);
  // Responders flash red and blue on the radar; the helicopter is a larger white dot.
  cellRadar.length=0;
  const flash=Math.floor(time/300)%2;
  for(const u of heat?.unitList??[])cellRadar.push({x:u.x,z:u.z,color:u.type==="viatura"||u.type==="blindado"?(flash?"#ff4040":"#4a7dff"):u.type==="bombeiro"?"#ff8a3a":"#c8d05a"});
  const air=chopper?.position;if(air)cellRadar.push({x:air.x,z:air.z,color:"#ffffff",size:5.5});
  if(!story?.quiet)cellRadar.push(...venues?.dots??[]);
  if(save.campaign?.flags.rivalAssault||save.campaign?.flags.rivalClimbing||save.campaign?.flags.gangConvoy){
    raidVehicleDots(scene,(x,z)=>cellRadar.push({x,z,color:"#54f291",size:4}));
    for(const person of people){
      if(person.raidSide==="ally"&&person.visible&&person.health>0)
        cellRadar.push({x:person.position.x,z:person.position.z,color:"#54f291",size:4});
    }
  }
  // A delivery: its light on the radar, yellow to pick up and green to drop off, and its clock under the cash.
  const job=deliveries?.current,jobLine=deliveries?.line(s);
  if(job)cellRadar.push({...job.target,color:job.stage==="pickup"?"#ffd23f":"#4fe36a",size:5.5});
  // Street work (E11): its two lines when no delivery is running, its blips and its route on the radar.
  const raceLine=streetRaces?.line(),work=raceLine??(story?.quiet||job?undefined:jobs?.line(s));
  const target=!raceLine&&work?jobs?.target(s):undefined;
  if(!story?.quiet&&jobs)cellRadar.push(...jobs.blips(s));
  const side=sideQuests?.blip();if(side&&!story?.quiet)cellRadar.push(side);
  el("job").hidden=!jobLine&&!work;el("job").className=job&&job.left<10?"late":"";
  if(work){el("job").innerHTML="";const head=document.createElement("b"),line=document.createElement("small");setUiText(head, work.head);setUiText(line, work.text);el("job").append(head,line);}
  else setUiText(el("job"), jobLine??"");
  if(missions&&save.campaign&&!sideQuests?.active&&!save.campaign.flags.returnedToRio){
    const status=document.createElement("small");
    setUiText(status, missions.status(wallet.cash)+(playtest?" · Playtest · V works · Z broken":"")+(godMode?" · God mode":""));el("job").hidden=false;el("job").append(status);
  }
  {
    // The countdown appears once Tomé has named the hour. One game minute is one real second, so it ticks like a stopwatch.
    const c=save.campaign,box=el("deadline"),left=c?Math.max(0,Math.ceil(deadline-c.minutes)):0,hours=Math.ceil(left/60);
    box.hidden=!missions||!c||!!c.ending||!(c.opening==="routes"||c.flags.ransomHeard)||!!c.flags.ransomPaid||!!c.flags.ridgeCommitted||rivalMission(c)||gangMission(c);
    if(!box.hidden){
      box.lastElementChild!.textContent=Math.floor(left/60)+":"+String(left%60).padStart(2,"0");
      box.dataset.tier=left<=60?"last":left<=300?"late":left<=600?"soon":"calm";
      if(hours<deadlineHours&&[20,10,5,3,2].includes(hours))hudView.toast(hours+" hours left until Tomé’s deadline");
      deadlineHours=hours;
    }
  }
  canvas.dataset.mode = s.mode;
  const live=!story?.quiet && (heat?.health??100)>0;
  const racePrompt=live&&!missions?.talking?streetRaces?.prompt(s):undefined;
  const venue=live?sideQuests?.prompt(s)??aircraftPrompt()??baseNotice(s.x,s.z,driving,s.canEnter)??(driving?racePrompt:undefined)??(sideQuests?.active&&!save.campaign?.track?undefined:missions?.prompt())??racePrompt??jobs?.prompt(s)??venues?.prompt(s):undefined;
  const robbing=!driving&&!undercover&&live&&mugging?.target();
  setUiText(el("hint"), save.campaign?.steps.gang===G8.convoy&&gangMission(save.campaign) ? "" : nandoAtBars() ? "E  ·  Ask Nando to pull over" : venue ?? (!driving && !undercover && encounters.near(s.x,s.z) ? "F  ·  Talk" : robbing ? "F  ·  Rob" : s.canEnter ? (fleet?.bike&&Math.hypot(s.x-fleet.bike.x,s.z-fleet.bike.z)<4?"E  ·  Ride motorcycle":"E  ·  Enter car") : driving ? (s.canExit ? (fleet?.current.car.spec.id==="bike"||bikeModels.has(fleet?.current.car.spec.id??"")?"E  ·  Dismount":"E  ·  Leave car") : "") :
    time - startedAt < 14000 ? "WASD  ·  Move     /     Drag  ·  Look" : ""));
  // Space is the on-foot jump and the driving handbrake, so the skip / travel / advance prompt is Enter in free play;
  // only scripted story scenes (which freeze the controller) keep Space.
  const skipKey=story?.quiet?"Space":"Enter";
  const morningLine=!!missionShot&&!missionShot.waiting&&!!save.campaign?.flags.copaBreakfast;
  el("hint").toggleAttribute("data-morning",morningLine);
  if(morningLine)setUiText(el("hint"),"Space · Next line");
  // The skip code: Space on foot, Enter while driving (Space stays the handbrake).
  if(!venue&&!raceLine&&travelAssist&&!missionShot&&!story?.quiet&&travelTarget())setUiText(el("hint"), (driving?"Enter":"Space")+" · Skip travel");
  if(playtest&&!missionShot&&!story?.quiet&&!controller.swim.swimming&&missions&&!missions.busy){
    const next=missions.objective();
    if(missions.talking)setUiText(el("hint"), missions.menuLabel().startsWith("Answer")?skipKey+" · "+missions.menuLabel():skipKey+" · Next line");
    else if(next&&!venue&&!travelTarget())setUiText(el("hint"), skipKey+" · "+next.label);
  }
  phone.sync();
  const waypoint=sideQuests?.active?undefined:phone.waypoint;
  const raceGate=streetRaces?.target;
  if(raceGate){
    for(const g of streetRaces!.pins())if(Math.abs(s.x-g.x)<150&&Math.abs(s.z-g.z)<110)cellRadar.push(g);
    cellRadar.push({...raceGate,color:"#ffcc29",size:6});
    cellRadar.push(...streetRaces!.rivalPins());
  }
  else if(waypoint)cellRadar.push({...waypoint,color:phone.routeColor,size:6});
  if(phone.demoRoute)drawRegionMap(el<HTMLCanvasElement>("radar"),s,undefined,phone.demoRoute,[],"#ffce54");
  else drawRegionMap(el<HTMLCanvasElement>("radar"),s,undefined,raceGate?streetRaces!.route():waypoint?phone.roadRoute():target?jobs!.route:[],cellRadar,
    raceGate?"#42e3ff":waypoint?phone.routeColor:target?"#"+target.color.toString(16).padStart(6,"0"):undefined);
  canvas.dataset.traffic=String(traffic.group.userData.activeCars);
  canvas.dataset.movingTraffic=String(traffic.group.userData.movingCars);
  canvas.dataset.x=s.x.toFixed(2);canvas.dataset.z=s.z.toFixed(2);
  // The race car sounds its own engine; the old tone stays for the planar hatchback.
  ambience.update(started && !map.open && !document.hidden,driving&&!cityCar,s.speedKmh);
}

/**
 * Other people on the street answer the player: drivers held up behind or beside the player's car honk, walkers
 * shout as a fast car passes close or someone is hit, and the crowd shouts at gunfire. Walkers the player points a
 * gun at raise their hands, and frightened walkers shout by what they are doing and where (on the sand or the street).
 */
function streetReactions(dt:number,x:number,z:number,inCar:boolean,speed:number) {
  if(!cityCar)return;
  const street=cityCar.city.sim.street;
  foe.x=x;foe.z=z;mugging?.update(dt);
  // No fist fight with someone in a car: a brawler gives up and runs rather than walking into the body.
  if(inCar)for(const ped of street.peds)if(ped.mood==="brawling")street.provoke(ped,foe,false);
  // A brawler's swing that reaches the player on foot: a few points and a thud, and no one else takes fright.
  for(const ped of street.swings.splice(0))if(!inCar&&heat&&heat.health>0){heat.hurt(6+Math.random()*3,{x:ped.x,y:ped.y+1.4,z:ped.z},"fist");gun?.struck();}
  for(const e of cityCar.city.events){
    if(e.type==="pedHit"){
      const ped=street.peds[e.ped];if(ped)injuries?.hitPed(ped,e.at,{x:0,y:.15,z:1},Math.min(220,40+e.speed*4),false,{vehicle:true});
    }
    if(e.type==="pedHit")citySound.shout(e.at,"hit");
    if(e.type==="wreck"||e.type==="crash"&&e.force>cityCar.city.car.spec.mass*60){
      const other=traffic.near(e.at.x,e.at.z,30).find(c=>!c.chase);if(other)citySound.honk(other,true);
    }
  }
  if((honkWait-=dt)<=0){
    honkWait=1.2+Math.random()*2.2;
    const held=traffic.near(x,z,14).find(c=>!c.chase&&c.speed<.6&&Math.hypot(c.x-x,c.z-z)<11);
    if(held&&(inCar?speed<4:Math.random()<.4))citySound.honk(held,Math.random()<.3);
  }
  if(inCar&&speed>9&&(nearShout-=dt)<=0){
    const near=street.peds.find(p=>p.state==="walk"&&Math.hypot(p.x-x,p.z-z)<7);
    if(near){citySound.shout(near,"near");nearShout=2.5;}
  }
  if(!inCar&&!inMarch()&&gun?.firearm&&(aimWait-=dt)<=0){
    aimWait=.25;
    const look=camera.getWorldDirection(aimDirection),flat=Math.hypot(look.x,look.z)||1,ux=look.x/flat,uz=look.z/flat;
    for(const p of street.peds){
      const dx=p.x-x,dz=p.z-z,along=dx*ux+dz*uz;
      // One squaring up to the player's fists puts its hands up as soon as a gun comes out.
      const aimed=along>1&&along<25&&Math.abs(dx*uz-dz*ux)<.6+along*.04;
      if(aimed||p.mood==="brawling")street.threat("aim",x,z,25,2.5,.8,p);
      // A witness on the phone drops it with a gun on them, even lying flat.
      if(aimed&&p===heat?.caller)heat.hush();
    }
    // A drawn gun is seen by walkers facing the player within 10 m (25 m once aimed) with nothing in between, though
    // about one in four (on the phone, looking elsewhere) never notices, and by drivers close by.
    if((gunSeenWait-=.25)<=0){
      gunSeenWait=.75;
      const reach=gun.aiming?25:10;
      cityCar.life.crowd.adopt(x,z,reach);
      for(const p of street.peds){
        if(p.state!=="walk"||p.mood&&p.mood!=="returning"||p.spawn.look<0||(p.spawn.look*13.7)%1>.75)continue;
        const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
        if(d>reach||d<.5||(Math.sin(p.heading)*dx-Math.cos(p.heading)*dz)/d<-.2)continue;
        let clear=true;for(let t=1.5;t<d-1;t+=1.5)if(street.walkable&&!street.walkable(p.x+dx*t/d,p.z+dz*t/d)){clear=false;break;}
        if(clear)street.threat("gun",x,z,25,6,.6,p);
      }
      roadPanic({x,z},gun.aiming?18:8,6);
    }
  }
  for(const {ped,bark} of street.barks.splice(0))citySound.shout(ped,bark,region.sandAt(ped.x,ped.z)>.3?"beach":"street");
}

type Flight={fixedWing?:boolean;pursuing?:boolean;crashed?:boolean;update(dt:number):{x:number;z:number};dispose():void};
let flight:Flight|undefined;
let qaOpen=false;
let recoveryTimer=0;
let clinic:{room:ReturnType<typeof clinicShot>;seconds:number;note:HTMLElement;hudHidden:HTMLElement["hidden"]}|undefined;
let leaveFlight:(()=>void)|undefined;
let sessionId=0;
function flightExit(hidden:T.Object3D[],hudHidden:HTMLElement["hidden"]){
  return ()=>{
    flight?.dispose();flight=undefined;leaveFlight=undefined;
    hidden.forEach(o=>o.visible=true);el("hud").hidden=hudHidden;
    controller.setActive(!story?.watching&&!missions?.busy&&!missionShot&&!qaOpen&&!map.open);
    track(controller.state.x,controller.state.z);canvas.focus();last=0;
  };
}
async function flyReview(){
  if(!ready||!started)return false;
  if(flight)return true;
  const id=sessionId,model=await loadPilotHelicopter();
  if(id!==sessionId||flight)return false;
  if(map.open)resume();
  controller.setActive(false);
  const hidden=camera.children.filter(o=>o.visible&&!(o instanceof T.Light));
  hidden.forEach(o=>o.visible=false);
  const hudHidden=el("hud").hidden;
  el("hud").hidden=true;
  flight=reviewHelicopter(scene,camera,model,controller.state,
    (x,z)=>Math.max(groundHeightAt(x,z),region.flightFloor(x,z),compoundRoof(x,z)??-Infinity),(x,z,yaw)=>{
    if(story?.watching||missionShot||missions?.busy||controller.state.mode==="drive")return false;
    if(region.isOcean(x,z)||!details.surface.canMove(x,z,.7,false)||compoundBlocks(x,z,.7)||missions?.blocks(x,z,.7))return false;
    controller.carryPassenger({x,z,y:groundHeightAt(x,z)},yaw);return true;
  },leaveFlight=flightExit(hidden,hudHidden));
  return true;
}
function beginClinic(){
  pendingClinic=false;
  phone.close();hudView.close();encounters.stop();stopArrival?.();
  dialogueVoice.stop();subtitle("");
  heat?.clear();chopper?.clear();restartStreet();
  relocate(hospital,hospital.yaw,kerbParking(hospital),false);
  if(save.campaign?.flags.ridgeCommitted)missions?.ctx.arm?.();
  store();
  controller.setActive(false);
  cityCar?.audio.park();trafficSound?.update(0,[],{x:0,z:0,yaw:0},true);
  citySound.hush();soundscape.mute();
  const note=document.createElement("div");
  note.id="clinic-note";note.setAttribute("role","status");
  setUiText(note,"Full health · F to leave the clinic");
  document.body.append(note);
  const room=clinicShot(scene,camera,groundHeightAt(hospital.x,hospital.z));
  clinic={room,note,seconds:0,hudHidden:el("hud").hidden};
  el("hud").hidden=true;
}
function finishClinic(){
  if(!clinic)return;
  clinic.room.dispose();clinic.note.remove();
  el("hud").hidden=clinic.hudHidden;
  clinic=undefined;
  controller.setActive(!story?.watching&&!missions?.busy&&!missionShot&&!qaOpen&&!map.open);
  canvas.focus();last=0;lastHud=-1;
}
function aircraftPrompt(){
  if(sideQuests?.active||controller.boat||controller.swim.swimming||controller.seated||flight||controller.state.mode!=="foot"||story?.quiet||missionShot||deliveries?.current||
    missions&&(missions.busy||missions.talking||!missions.canFly()))return;
  return airfields?.prompt(controller.state);
}
function boardAircraft(){
  if(!aircraftPrompt())return false;
  const ok=pilotPlane((land,leave)=>airfields?.start(controller.state,camera,land,leave,missions?.jetContract()));
  if(ok)heat?.stole(false);
  return ok;
}
async function flyPlane(){
  if(!ready||!started)return false;
  if(flight)return true;
  const id=sessionId,model=await loadPilotPlane();
  if(id!==sessionId||flight)return false;
  if(map.open)resume();
  return pilotPlane((land,leave)=>reviewPlane(scene,camera,model,controller.state,
    (x,z)=>Math.max(groundHeightAt(x,z),region.flightFloor(x,z),compoundRoof(x,z)??-Infinity),land,leave));
}
function pilotPlane(start:(land:(x:number,z:number,yaw:number)=>boolean,leave:()=>void)=>Flight|undefined){
  const hidden=camera.children.filter(o=>o.visible&&!(o instanceof T.Light));
  const hudHidden=el("hud").hidden;
  const leave=flightExit(hidden,hudHidden);
  const next=start((x,z,yaw)=>{
    if(story?.watching||missionShot||missions?.busy||controller.state.mode==="drive")return false;
    if((airfields?.heightAt(x,z)===undefined&&(region.isOcean(x,z)||!details.surface.canMove(x,z,.7,false)))||compoundBlocks(x,z,.7)||missions?.blocks(x,z,.7)||
      airfields?.blocks(x,z,.7)||waterfront.blocks(x,z,.7)||streetLights.blocks(x,z,.7)||powerLines?.blocks(x,z,.7)||
      traffic.blocks(x,z,.7)||raceVenues.blocks(x,z,.7)||venues?.blocks(x,z,.7,true))return false;
    controller.carryPassenger({x,z,y:groundHeightAt(x,z)},yaw);return true;
  },()=>{
    const lost=flight?.crashed;
    leave();
    if(lost)beginClinic();
  });
  if(!next)return false;
  flight=next;leaveFlight=leave;
  controller.setActive(false);hidden.forEach(o=>o.visible=false);el("hud").hidden=true;
  trafficSound?.update(0,[],{x:0,z:0,yaw:0},true);cityCar?.audio.park();citySound.party();
  return true;
}
// The car shop (opened by the `carshop` QA code): configure a procedural car on a turntable, then spawn it.
const carShop=createCarShop({
  spawn:(model,paintColor,look)=>{
    if(!started||!fleet)return false;
    const s=controller.state,ok=fleet.spawn(model,{x:s.x,y:groundHeightAt(s.x,s.z),z:s.z,yaw:s.heading},look);
    if(ok){const skin=fleet.current.skin;if(skin)skin.paint=paintColor;controller.ride();}
    return ok;
  },
  setPaused:on=>{
    if(on){if(started)controller?.setActive(false);return;}
    if(started&&!qaOpen&&!map.open){controller?.setActive(!flight&&!story?.watching&&!missions?.busy&&!phone.open&&!castHolding&&!missionShot);canvas.focus();}
  },
});
const openCheats=installQAConsole(()=>{
  qaOpen=true;
  if(document.pointerLockElement)document.exitPointerLock();
  if(started)controller?.setActive(false);
},()=>{
  qaOpen=false;
  if(started&&!carShop.busy){controller?.setActive(!flight&&!story?.watching&&!missions?.busy&&!map.open&&!missionShot);canvas.focus();}
},flyReview,()=>{
  if(started)store();
  return save.snapshot();
},
(kind,commit,regularSave)=>{
  const wasTest=qaActive;
  const keepScene=kind==="tools"&&started&&!storyStart&&(!!missions||!!story);
  // Flush delayed street changes to the slot that earned them, including
  // the cheat mark on a timed run. Test progress must never overwrite it.
  clearTimeout(saving);
  if(started&&!wasTest&&kind!=="tools")store();
  commit();
  // A failed storage write must leave the previous game live. Once it
  // succeeds, ignore any saves emitted while closing the old session.
  retiring=true;
  try{resume();if(started&&!keepScene)endSession();}
  finally{retiring=false;}
  takeSaveOwnership();
  campaign=qaActive||regularCampaign||!!regularSave;
  storyStart=undefined;
  watchGoodBoy(qaActive);
  if(keepScene){
    godKit();store();lastHud=-1;
    return;
  }
  if(wasTest!==qaActive)save.seenEndings=[];
  loadSave(regularSave?JSON.stringify(regularSave):undefined);showCash(0);
  if(!started){
    if(ready){gun?.strip();gun?.restore(save.kit);godKit();}
    if(!requested)play.click();
    return;
  }
  gun?.restore(save.kit);godKit();
  if(campaign)startChapter(false);
  else travel(district);
  store();
},type=>{
  // Spawn code: a fresh car or bike at Léo's feet, facing his heading, and he drives off in it.
  if(!started||!fleet)return false;
  const s=controller.state,ok=fleet.spawn(type,{x:s.x,y:groundHeightAt(s.x,s.z),z:s.z,yaw:s.heading});
  if(ok)controller.ride();
  return ok;
},name=>{
  if(!started)return false;
  if(name.startsWith("weapon:")){
    const weapon=arms.find(arm=>arm.weapon===name.slice(7))?.weapon;
    if(!gun||!weapon)return false;
    gun.grant(weapon,4);store();
    return true;
  }
  if(name==="gunfire"){nightGunfire.fire();return true;}
  if(name==="carshop"){carShop.open(true);return true;}
  if(name==="heal"){heat?.heal();return !!heat;}
  if(name==="calm"){heat?.clear();return !!heat;}
  if(name==="time"){
    if(!save.campaign||save.campaign.ending)return false;
    save.campaign.minutes=Math.max(0,save.campaign.minutes-360);store();return true;
  }
  if(name==="saidafrente"){const on=traffic.clearTheWay();hudView.toast(on?"Sai da frente! Road ahead clears":"Traffic back to normal");return true;}
  if(name==="flybaby"){void flyPlane();return true;}
  return false;
});
// Retire only the active story, leaving the renderer, world and audio
// context alive. A checkpoint can interrupt a film, trip or recovery timer.
function endSession(){
  sessionId++;
  clearReceipt();resetCheckpoint();
  clearTimeout(saving);clearTimeout(recoveryTimer);el("down").hidden=true;
  pendingClinic=false;finishClinic();
  missionCastLoader.reset();castWaitingSince=undefined;sideQuests?.cancel(false);streetRaces?.cancel();
  stopArrival?.();showShotCover(false);leaveFlight?.();
  phone.close();encounters.stop();hudView.close();venues?.close();deliveries?.fail();
  story?.dispose();story=undefined;
  missions?.dispose();missions=undefined;pillion?.clear();pillion=undefined;
  Reflect.deleteProperty(globalThis,"__campaign");
  wheelActions=undefined;fpPhone?.show("down");missionShot=undefined;shotRush=false;
  dialogueVoice.stop();subtitle("");delete el("hud").dataset.cinematic;el("hud").hidden=false;
  const timer=document.getElementById("run-timer");if(timer)timer.hidden=true;
  el("deadline").hidden=true;deadlineHours=Infinity;
  if(cityCar)cityCar.view.group.visible=true;
  traffic.group.visible=true;
  injuries?.clear();weaponDrops?.clear();cashDrops?.clear();mugging?.clear();
  restartStreet();heat?.clear();chopper?.clear();gun?.strip();
  clearTimeout(saving);last=0;lastHud=-1;
}
function swapSave(next:object,reason="Campaign save"){
  if(!started||!("campaign" in next&&next.campaign||"prologue" in next&&next.prologue))return false;
  const data=JSON.stringify(next);
  endSession();loadSave(data);gun?.restore(save.kit);showCash(0);godKit();
  startChapter(false);store();
  if(import.meta.env.DEV){
    const tag=takePerfStart();
    localPerf?.checkpoint(tag??reason,tag);
  }
  return true;
}
// A manual copy is independent of the rolling checkpoint list.
el("save-game").onclick=()=>{
  if(save.campaign?.ending){setUiText(el("slot-status"),"This campaign is complete.");return;}
  store();
  const where=el("place").textContent||"Rio",job=missions?.objective()?.label;
  const message=saveSlot(job?`${where} · ${job}`:where,save.snapshot())?"Game saved":"This browser refused the save";
  setUiText(el("slot-status"),message);showReceipt(message);
  el("save-summary").textContent=saveSummary();
};
const showSaves=()=>openSaves({
  load(data,test){
    if(map.open)map.close();
    takeSaveOwnership();
    if(!test&&!qaActive&&save.campaign?.flags.cheated&&data.campaign?.runId&&data.campaign.runId===save.campaign.runId)
      data.campaign.flags={...data.campaign.flags,cheated:true};
    if(test)loadTestSave(data);
    else if(qaActive||!started||storyStart||!campaign)loadRegularSave(data);
    else swapSave(data);
    hudView.toast("Game loaded");
  },
  starts:qaActive||import.meta.env.DEV?testStarts:undefined,
  start(id){
    if(map.open)map.close();
    if(import.meta.env.DEV){
      tagPerfStart("test-start:"+id);
      // An author link would otherwise keep selecting its original save on the reload into this test start.
      if(params.has("gang")){
        const url=new URL(location.href);url.searchParams.delete("gang");history.replaceState(history.state,"",url);
      }
    }
    startAt(id);
  },
  closed(){},
});
el("load-game").onclick=showSaves;
const startupSaves=el<HTMLButtonElement>("startup-saves");
startupSaves.onclick=showSaves;
startupSaves.disabled=false;
// Every open is a choice: Continue or New game beside Load game. Play stays disabled in the page until it is labelled.
function labelPlay(){
  const saved=!!(save.campaign||save.prologue);
  setUiText(play,saved?"Continue":"New game");
  el("startup-new").hidden=!saved;el("startup-new").onclick=()=>newGame(el("startup-new"));
}
if(campaign)labelPlay();
play.disabled=false;
if(copaLab){
  setUiText(el("title"),"Copa Beach Lab");
  setUiText(el("play"),lap?"Run benchmark":"Explore Copa Beach");
  for(const id of ["startup-saves","save-game","load-game","new-game"])el(id).hidden=true;
}
function godKit(){
  if(!heat)return;
  heat.immortal=godMode;
  if(!godMode)return;
  for(const a of arms)if(a.weapon)gun?.grant(a.weapon);gun?.grant("sidearm");
}
let deadlineHours=Infinity;
// Carry the distant beat at the boca into the court without restarting the song.
function baileLevel(){
  if(story?.sceneId==="5.21")return .38;
  const s=missions?.ctx.state;
  if(!s||s.steps.gang!==G6.baile||!gangActive(s)||story?.quiet)return;
  const {x,z}=controller.state;
  return 1-T.MathUtils.smoothstep(Math.hypot(x-quadraCentre.x,z-quadraCentre.z),12,110);
}
function scoreCue(baile=0){
  const s=missions?.ctx.state;
  if(!flight&&!clinic&&!story?.quiet&&!missionShot&&(!s?.ending||s.flags.returnedToRio)&&
    (!missions?.busy||missions.inCall)&&(streetRaces?.target||raceVenues?.nearVenue()))return "street-grid";
  if(s?.ending)return;
  if(flight)return flight.fixedWing&&!flight.crashed?"flight-bay":undefined;
  if(baile>0)return "baile";
  if(s&&(s.steps.gang===G6.batismo||s.steps.gang===G6.out)&&gangActive(s))return;
  // The pickup is a playable camera. Its score survives the shot and
  // switches at the first hill checkpoint, including a mid-climb retry.
  if(s&&gangMission(s)&&s.steps.gang===G8.convoy)return s.steps.raidRunFrom>0?"raid-relief":"rival-climb";
  if(s?.flags.convoyRiding){
    return s.flags.airRaid && s.steps.raidWaves>0 && !s.flags.airYardClear ? "raid-relief" : "raid-flight";
  }
  if(story?.quiet || missionShot || (missions?.busy && !missions.inCall))return;
  if(s&&gangMission(s)&&(s.steps.gang===G8.gate||s.flags.rivalAssault))
    return !s.flags.ridgeEast?"raid-relief":rivalLeft(s)>0?"rival-yard":undefined;
  if(s&&rivalMission(s))return !s.flags.rivalAssault||!s.flags.ridgeEast?"rival-climb":rivalLeft(s)>0?"rival-yard":undefined;
  if(s && s.minutes>=deadline-60 && s.minutes<deadline && !s.flags.ransomPaid && !s.flags.ridgeCommitted)return "last-hour";
  if(s?.flags.ridgeCommitted || s?.flags.rivalAssault || heat?.stars)return;
  const {x,z}=controller.state;
  if(inCopacabana && !venues?.rooms.inside(x,z))return lighting.clock.hour>=6 && lighting.clock.hour<18?"copa-day":"copa-night";
}
const yardFrameProbe=import.meta.env.DEV&&new URLSearchParams(location.search).has("yard-profile")
  ? globalThis as typeof globalThis & {__yardFrame?:(time:number,cpu:number,draws:number,triangles:number,info:typeof renderer.info)=>void}
  : undefined;
let startOfflineWarm:(()=>void)|undefined;
let perfStage:CampaignPerformanceScene="city",previousPerfTime=0,previousUpdate=0,previousSubmit=0;
function describePerformance():FrameScene{
  const c=save.campaign,id=story?.sceneId;
  const place=districtNames[district];
  const scene=id?`story ${id} · ${place}`:perfStage==="city"?place:`${perfStage} · ${place}`;
  // Gang films share the rival save IDs. Identify the actual cut even in
  // the boot log, before the campaign has restored the on-screen title.
  if(c?.track==="gang"&&(c.ending==="rival-kill"||c.ending==="rival-spare")){
    const kill=c.ending==="rival-kill";
    return {scene,step:kill?"film:gang-kill":"film:gang-spare",mission:missions?.status(wallet.cash)??(kill?"A cadeira":"Dia cinco")};
  }
  const quest=questStage(c,wallet.cash,id),step=c?.track==="gang"&&!c.ending?`gang:${c.steps.gang??0}`:
    c?quest:id??(campaign?"prologue":"free roam");
  const mission=missions?.objective()?.label??(id?stepTitle(id):c?stepTitle(quest):place);
  return {scene,step,mission};
}
function performanceDetails(){
  const memory=renderer?.info.memory;
  let actors=0,shooters=0;
  for(const person of people){
    if(!person.visible||(person.kind==="player"?(heat?.health??100):person.health)<=0)continue;
    actors++;
    const pose=person.ped?.stance??person.pose;
    if(pose==="aim"||pose==="fire"||pose==="kneel"&&
       (person.ped?.stance==="kneel"||person.gesture==="rifleKneel"))shooters++;
  }
  return {preset:activePreset(),renderer:canvas.dataset.renderer??"initializing",
    renderWidth:canvas.width,renderHeight:canvas.height,drawCalls:perfDrawCalls,triangles:perfTriangles,
    geometries:memory?.geometries??0,textures:memory?.textures??0,heapBytes:heapUsed(),actors,shooters};
}
let perfDrawCalls=0,perfTriangles=0;
let perfDistrict:DistrictId|undefined,perfStory:string|undefined,perfTrack:string|undefined,perfOpening:string|undefined,
  perfStep:number|undefined,perfEnding:string|undefined,perfStoryLoad:string|undefined;
function syncLocalPerfScene(stage:CampaignPerformanceScene){
  const c=save.campaign,track=c?.track,opening=c?.opening,ending=c?.ending,id=story?.sceneId;
  const step=track==="gang"?c?.steps.gang:track==="rival"?c?.steps.rival:
    track==="police"?c?.steps.policeStep:c?.steps.moneyJob;
  if(perfStage!==stage||perfDistrict!==district||perfStory!==id||perfTrack!==track||perfOpening!==opening||
     perfStep!==step||perfEnding!==ending){
    perfStage=stage;perfDistrict=district;perfStory=id;perfTrack=track;perfOpening=opening;perfStep=step;perfEnding=ending;
    localPerf?.sceneChanged();
  }
  const load=story?.loading;
  if(load!==perfStoryLoad){
    if(perfStoryLoad)localPerf?.loading("Story "+perfStoryLoad,false);
    if(load)localPerf?.loading("Story "+load,true);
    perfStoryLoad=load;
  }
}
function idlePerformance(time:number){
  previousPerfTime=0;
  perfOverlay?.idle(time);
  if(import.meta.env.DEV&&localPerf&&started)syncLocalPerfScene(perfStage);
}
function renderCampaignFrame(dt:number,elapsed:number,time:number,frameStart:number,stage:CampaignPerformanceScene){
  const renderStart=campaignPerformance?.beforeRender(time,copaLab?"copa-lab":stage)??0;
  const labRenderStart=copaMetrics?performance.now():0;
  const measure=!!perfOverlay||(import.meta.env.DEV&&!!localPerf);
  if(import.meta.env.DEV&&localPerf)syncLocalPerfScene(stage);
  else if(perfOverlay)perfStage=stage;
  const submitStart=measure?performance.now():0;
  ocean.render(dt);
  if(measure){
    const end=performance.now(),update=submitStart-frameStart,submit=end-submitStart;
    const ms=previousPerfTime?time-previousPerfTime:0;
    perfDrawCalls=renderer.info.render.drawCalls;perfTriangles=renderer.info.render.triangles;
    perfOverlay?.frame(time,ms,update,submit);
    if(import.meta.env.DEV)localPerf?.frame(time,ms,previousUpdate,previousSubmit,update,submit);
    previousPerfTime=time;previousUpdate=update;previousSubmit=submit;
  }
  if(startOfflineWarm){startOfflineWarm();startOfflineWarm=undefined;}
  if(yardFrameProbe?.__yardFrame){
    const {drawCalls,triangles}=renderer.info.render;
    yardFrameProbe.__yardFrame(time,performance.now()-frameStart,drawCalls,triangles,renderer.info);
  }
  campaignPerformance?.record(time,frameStart,renderStart,district,!!ocean.post);
  if(copaMetrics&&elapsed>0){
    const end=performance.now();
    copaMetrics.record({at:time,frame:elapsed*1000,cpu:end-frameStart,render:end-labRenderStart,simulation:labRenderStart-frameStart});
  }
  if(elapsed>0)graphics?.frame(elapsed);
}

function frame(time: number) {
  // Time slows while the weapon wheel is open.
  const elapsed=last?Math.max(0,(time-last)/1000):0;
  const dt=Math.min(.1,elapsed)*hudView.slow;
  last = time;
  const paused=!started || document.hidden || map.open || qaOpen || carShop.busy;
  music.mute(paused || !!missions?.playingClip || !ambience.enabled);
  if (paused || story?.playingIntro) {   // a pause (map / QA / hidden tab) silences all world audio; the next live frame restores it
    missions?.hushRing(); citySound.hush(); nightGunfire.update(dt, 0, false);
    ambience.update(false, false, 0); soundscape.mute();
    trafficSound?.update(0, [], { x: 0, z: 0, yaw: 0 }, true); cityCar?.audio.park();
    campaignPerformance?.interrupt();
    copaMetrics?.reset();
    if(perfOverlay||(import.meta.env.DEV&&localPerf))idlePerformance(time);
    return;
  }
  const frameStart=campaignPerformance||copaMetrics||yardFrameProbe||perfOverlay||(import.meta.env.DEV&&localPerf)
    ?performance.now():0;
  const talking=!!missions?.inCall || hudView.inCall || el("subtitles").hasChildNodes();
  const baile=baileLevel();
  music.duck(talking&&!flight?.fixedWing||story?.sceneId==="5.21"&&dialogueVoice.time()!==undefined,baile);
  music.select(scoreCue(baile));
  if(clinic){
    clinic.seconds+=dt;
    clinic.room.update(Math.min(1,clinic.seconds/3.5));
    lighting.follow(camera,time);
    renderCampaignFrame(dt,elapsed,time,frameStart,"cinematic");
    if(clinic.seconds>=3.5)finishClinic();
    return;
  }
  if(flight){
    cityCar?.headlights(false,0);
    const pos=flight.update(dt);
    if(!flight)return; // A crash can hand the camera to the clinic.
    track(pos.x,pos.z);details.update(dt);airfields?.update(dt,pos);
    if(!flight.pursuing)airfields?.security.update(dt,camera.position);
    // This branch returns early, so drive the city audio here: listen() restores the master (in case a hidden-tab
    // pause hushed it mid-flight), then the pilot helicopter's own rotor thrum.
    citySound.listen(camera.position.x,camera.position.z,Math.atan2(camera.matrixWorld.elements[2],camera.matrixWorld.elements[0]));
    citySound.rotor(flight.fixedWing?undefined:pos);
    publicWalkers.update(dt,pos.x,pos.z);forest?.update(camera,dt);lighting.follow(camera,time);
    castRenderer.update(dt,camera,false,!!ocean.post);ocean.update(dt,camera);
    renderCampaignFrame(dt,elapsed,time,frameStart,"flight");
    return;
  }
  if(missions?.busy&&!missions.filming){
    campaignPerformance?.interrupt();
    if(perfOverlay||(import.meta.env.DEV&&localPerf))idlePerformance(time);
    return;
  }
  if(!story?.quiet)missionCastLoader.sync(save.campaign);
  if(missionCastLoader.status)holdForCast(true);
  const streetFocus=story?.focus ?? controller.state;
  cityCar?.life.focus(streetFocus.x,streetFocus.z,!story?.quiet);
  const openingRun=save.campaign;
  const friendDriving=nandoAtBars();
  const guide=friendDriving ? pillion?.follow(controller.state) : undefined;
  // Clear the grid's existing traffic bodies before the first physics step.
  if(!lap)traffic.reserveStart(cityCar?.city.sim.race,cityCar?.life.bodies?.forget);
  controller.update(dt,guide?.input);
  if(guide?.stopping && controller.state.speedKmh<2.6 && openingRun){
    const parked=controller.dismount();
    openingRun.flags.nandoDrives=false;
    pillion?.resetStop();
    hudView.toast(parked ? "Nando parked the bike" : "Léo has the handlebars");
    store();
  }
  const state=controller.state, onFoot=state.mode==="foot", down=(heat?.health ?? 100)<=0;
  if(godMode&&gun)for(const a of arms)if(a.weapon&&a.magazine&&(gun.weapons().find(w=>w.id===a.id)?.reserve??0)<a.magazine)gun.buyAmmo(a.weapon,3); // god mode: never dry
  fpPhone?.update(dt);gun?.fists.bandage(onFoot&&!missionShot&&!gun.held&&!!save.campaign?.flags.ridgeBandage);
  const swim=controller.swim;
  if(swim.underwater&&swim.breath===0&&!missionShot&&!castHolding&&!story?.quiet)heat?.hurt(dt*12);
  if(save.campaign?.track!=="gang"||save.campaign.flags.gangPaused||(save.campaign.steps.gang??0)<10||(save.campaign.steps.gang??0)>14){
    const breath=swim.underwater?Math.round(swim.breath/12*100):undefined;
    if(missionSurfMeters||breath!==shownBreath){shownBreath=breath;missionSurfMeters=false;hudView.surf(breath);}
  }
  gun?.update(dt,onFoot && !inMarch() && !swim.underwater && (!swim.swimming||(gun&&arms[gun.held].weapon==="sidearm")) && !down && !story?.quiet && !missionShot && !castHolding && !missions?.sightseeing && !hudView.busy && !venues?.busy && !carShop.busy);
  if(player){
    const drive=!onFoot && !controller.boat && cityCar;
    player.root.visible=!story?.quiet;
    player.hideBody=onFoot && !down;
    player.pose=drive?"seat":"idle";
    player.motorcycleClip=undefined;
    if(!controller.boat&&(player.chair===boatChairs.helm||player.chair===boatChairs.guest))player.chair=undefined;
    if(drive){
      const c=drive.city.car,seat=driverSeat(c.spec.id);
      if(seat.enclosed)player.hideBody=true;
      const bike=c.spec.id==="bike",braba=bikeModels.has(c.spec.id);
      player.motorcycleClip=braba?"braba":bike?(friendDriving?"pillion":"motorcycle"):undefined;
      player.root.quaternion.copy(c.body.rotation());
      if(player.motorcycleClip){
        // Match city-fleet's inward bike lean. Turning the rigid body around like a car
        // would roll the rider the other way, lifting both hands off the grips.
        const {x: pitch,z: roll}=player.root.rotation.setFromQuaternion(player.root.quaternion,"YXZ");
        player.root.rotation.set(-pitch,Math.PI-c.yaw,roll,"YXZ");
        player.root.position.set(c.pos.x,c.pos.y-.5+.026,c.pos.z);
      }else{
        player.root.position.set(seat.x,seat.y,seat.z).applyQuaternion(player.root.quaternion).add(c.pos);
        player.root.rotateY(Math.PI);
      }
    }else if(controller.boat){
      const station=controller.boat.passenger?"guest":"helm";
      player.pose="seat";player.forced=true;player.motorcycleClip=undefined;
      player.chair=boatChairs[station];
      aboard(player.root,controller.boat,station);
    }else if(swim.swimming&&!down){
      const moving=swim.speed>.13,pose=moving||swim.underwater?"swim":"tread";
      const water=ocean?.waterHeight??0,depth=Math.max(0,water+.16-swim.eye);
      player.swimAt(pose,state.x,state.z,moving?swim.heading:Math.PI-state.heading,water,
        player.waterTime+dt*(pose==="swim"?swimRate(swim.speed):1),depth);
      if(swim.underwater)player.root.rotateX(T.MathUtils.clamp(Math.atan2(-swim.vertical,Math.max(.75,swim.speed)),-.65,.65));
    }else{
      player.waterTime=0;
      player.root.position.set(state.x,groundHeightAt(state.x,state.z,camera.position.y),state.z);
      player.root.rotation.set(0,Math.PI-state.heading,0);
      if(down){
        camera.position.x-=Math.sin(state.heading)*2.2;camera.position.z+=Math.cos(state.heading)*2.2;
        camera.lookAt(state.x,player.root.position.y+.45,state.z);
      }
    }
    // The crowd's generic seated pose cannot hold the handlebars. Warm up the
    // fitted rig as Léo approaches his bike and keep it even on Low.
    const parked=fleet?.bike;
    player.preload=!!(onFoot && parked && !down && !story?.quiet && Math.hypot(parked.x-state.x,parked.z-state.z)<5);
    player.forced=!!player.motorcycleClip || down;
  }
  story?.update(dt);
  if(!missionShot||save.campaign?.flags.airRaid)shotRush=false;
  const shotDt=shotRush&&!(save.campaign?.flags.convoyRiding&&missions?.talking)?dt*10:dt;
  // A world ending still streams the compound and its kennel while a shot waits for Farofa.
  const readyToStage=!missionCastLoader.status&&castWaitingSince===undefined;
  if((readyToStage&&!missionShot?.waiting)||missions?.filming)missions?.update(shotDt,missionShot?0:elapsed*hudView.slow);
  if(!story?.quiet)missionCastLoader.sync(save.campaign);
  if(missions?.playingClip){
    music.mute(true);citySound.muted=true;ambience.update(false,false,0);soundscape.mute();
    trafficSound?.update(0,[],{x:0,z:0,yaw:0},true);cityCar?.audio.park();
    campaignPerformance?.interrupt();
    if(perfOverlay||(import.meta.env.DEV&&localPerf))idlePerformance(time);
    return;
  }
  // Soundcheck and the MC arrival cut from sunset to night, even if Léo arrived late.
  // Respect the director's hour during the cut without advancing the campaign deadline.
  if(missions&&save.campaign&&story?.sceneId!=="5.20"&&story?.sceneId!=="5.21")lighting.setHour(missions.filmHour??(save.campaign.flags.courierRide?6.2:(6.2+save.campaign.minutes/60)%24));
  if(missionShot){
    const {from,to}=missionShot;camera.position.set(from.x,from.y,from.z);camera.lookAt(to.x,to.y,to.z);
    if(!missionShot.waiting&&!save.campaign?.ending&&(missionShot.left-=shotDt)<=0){missionShot=undefined;missionCastLoader.reset();castWaitingSince=undefined;delete el("hud").dataset.cinematic;controller.setActive(!missions?.busy&&!phone.open);}
  }
  // The review camera is off the player, so the player's hands and held weapon stay out of its stills.
  if(eye){camera.translateZ(-(eye[2]||0));camera.position.y+=eye[0];camera.rotateX(-(eye[1]||0));for(const o of camera.children)if(!(o instanceof T.Light))o.visible=false;}
  const focus=story?.focus??controller.state,{x,z}=focus;
  track(x,z);
  const camE=camera.matrixWorld.elements,camL=Math.hypot(camE[8],camE[10])||1,focusSpeed=(focus as {speedKmh?:number}).speedKmh??0;
  speedRush?.update(focusSpeed);
  details.update(dt,save.campaign?.track==="gang"&&save.campaign.steps.gang===G5.transfer&&save.campaign.steps.gangEscape===TRANSFER.street);publicWalkers.update(dt,x,z,-camE[8]/camL,-camE[10]/camL,focusSpeed);beachPeople.update(dt,x,z,ocean.waterHeight,ocean.swimmerHeight,controller.boat);
  const meetOpen=!story?.quiet&&!missionShot&&(!missions||freeStreet())&&!venues?.rooms.inside(x,z);
  raceVenues.update(dt,x,z,cityCar?.city.sim.race,meetOpen);
  airfields?.update(dt,focus);venues?.update(dt,controller.state,story?.quiet || missionShot ? camera.position : undefined);forest?.update(camera,dt);
  roadUsers.length=0;roadUsers.push(...details.streetUsers,...publicWalkers.positions);missions?.roadUsers(roadUsers);
  if(!lap){
    fleet?.update(x,z);traffic.update(dt,focus,roadUsers,camera);
    if(missions&&save.campaign)pillion?.update(save.campaign,fleet?.bike,!onFoot&&!!fleet?.current.personal,groundHeightAt,controller.boat);
    const inCar=controller.state.mode==="drive";
    const chest=inCar?{x,y:controller.boat?controller.boat.y+1:groundHeightAt(x,z)+1,z}:{x,y:camera.position.y-.3,z},speed=dt?Math.hypot(x-lastX,z-lastZ)/dt:0;
    const responsive=!castHolding&&!story?.quiet&&!missionShot&&!missions?.ridingCableLine&&!missions?.filming&&!down;
    airfields?.security.update(dt,chest,responsive?{
      alert:()=>{
        if(heat){heat.add(Math.max(0,48-heat.points));heat.spot();}
        hudView.toast("Base alert · Patrols responding");
      },
      fire:(from,vehicle)=>{
        heat?.spot();
        gun?.incoming(from,chest);
        heat?.hurt(inCar?(vehicle?5:2):(vehicle?8:4),from);
      }
    }:undefined);
    if(!marinePursuit&&!castHolding&&!story?.quiet&&!missions?.ridingCableLine&&!missions?.filming)heat?.update(dt,chest,speed,inCar,inCar&&!controller.boat&&(!!fleet?.current.skin&&!fleet.current.personal));
    if(heat&&chopper&&!castHolding&&!story?.quiet&&!missions?.ridingCableLine){
      chopper.update(dt,chest,heat.stars,speed,inCar,lighting.clock.night,marinePursuit?{screened:marineScreened,stray:marineMiss}:undefined);
      if(chopper.spotted)heat.spot();
      if(chopper.firing&&chopper.position)citySound.gatling(chopper.position,14);
    }
    lastX=x;lastZ=z;
    if(!castHolding&&!story?.quiet)streetReactions(dt,x,z,inCar,speed);
    cashDrops?.update(dt,chest,story?.quiet||down?0:inCar?2.8:1.3);
    weaponDrops?.update(dt,chest,story?.quiet||down||inCar||missionShot?0:1.4);
    streetRaces?.update(dt,controller.state,lighting.clock.night);
    sideQuests?.update(phone.open?0:dt,controller.state);
    if(!story?.quiet){deliveries?.update(dt,controller.state);jobs?.update(dt,controller.state,!gun?.scoped);}
    else jobs?.hideMarker();
  }
  fauna.update(dt,x,z);encounters.update(dt);
  // The two spare cuts share a save ID and their own location mix.
  const spareFilm=!!missions?.filming&&missions.ctx.state.ending==="rival-spare";
  lighting.tick(dt,camera,spareFilm);
  {const p=camera.position,floor=region.grade.bore(p.x,p.z,.5),indoors=floor!==undefined&&p.y<floor+BORE||!!venues?.rooms.inside(p.x,p.z);
   indoorExposure+=(+indoors-indoorExposure)*Math.min(1,dt);
   renderer.toneMappingExposure=lighting.clock.exposure+(1.03-lighting.clock.exposure)*indoorExposure;}
  cityCar?.headlights(!onFoot&&!controller.boat&&!story?.quiet&&!missionShot&&!down,lighting.clock.night);
  if(cityCar){cityCar.view.night=lighting.clock.night;cityCar.audio.running=controller.state.mode==="drive"&&!controller.boat||story?.focus?1:0;cityCar.audio.muted=!ambience.enabled;cityCar.audio.duck=talking;}
  // A story ride plays the race car's engine voice from the story car's speed.
  if(cityCar&&story?.focus)cityCar.audio.update(rideSound(story.focus.speedKmh/3.6,dt));
  citySound.muted=!ambience.enabled||map.open;
  nightGunfire.update(dt,lighting.clock.night,started&&!map.open&&!document.hidden&&ambience.enabled&&!story?.watching&&!missions?.busy);
  if(controller&&controller.state.cruise!==prevCruise){prevCruise=controller.state.cruise;hudView.toast(prevCruise?`Cruise · ${Math.round(controller.state.speedKmh)} km/h`:"Cruise off");}
  citySound.listen(camera.position.x,camera.position.z,Math.atan2(camera.matrixWorld.elements[2],camera.matrixWorld.elements[0]));
  citySound.party(venues?.party(),raceVenues.nearVenue(),cityCar?.city.sim.race,talking);
  citySound.sirens(heat?.unitList??[]);citySound.rotor(save.campaign?.flags.convoyRiding?camera.position:chopper?.position);
  trafficSound?.update(dt,traffic.near(camera.position.x,camera.position.z,150),{x:camera.position.x,z:camera.position.z,yaw:Math.atan2(camera.matrixWorld.elements[2],camera.matrixWorld.elements[0])},!ambience.enabled||map.open,talking);
  if(time-lastHud>150 || lastHud<0) {hud(time);lastHud=time;}
  trafficDebug?.update(time);
  worldTime+=dt;aqueduct.update(worldTime);harbour.update(worldTime,x,z);
  lighting.follow(camera,time);
  canvas.dataset.ocean=ocean.update(dt,camera,boatMissionActive());
  soundscape.update(dt,camera,ocean.coast,ocean.waterHeight,district==="copa",district==="marina",ambience.enabled&&!spareFilm,lighting.clock.hour,controller.boat);
  castRenderer.update(dt,camera,!!story?.quiet || !!missionShot,!!ocean.post);
  updateShotCover();
  injuries?.update(dt);
  // Keep the previous complete image during quick waits. Under an opaque card or
  // video, render progressively so the first visible frame won't compile the whole set.
  if((!shotCover.hidden||stopArrival)&&!document.querySelector(".ending-film:is([data-black],[data-covered],[data-medium=clip])")){
    campaignPerformance?.interrupt();
    if(perfOverlay||(import.meta.env.DEV&&localPerf))idlePerformance(time);
    return;
  }
  const stage=story?.quiet?"prologue":missionShot||missions?.filming?"cinematic":save.campaign?.flags.convoyRiding?"raid":"city";
  renderCampaignFrame(dt,elapsed,time,frameStart,stage);
  if(profile){
    const r=renderer.info.render,m=renderer.info.memory;
    canvas.dataset.profile=JSON.stringify({draws:r.drawCalls,triangles:r.triangles,geometries:m.geometries,
      textures:m.textures,programs:m.programs,targets:m.renderTargets,bytes:m.total});
    if(forest)canvas.dataset.forest=JSON.stringify(forest.stats);
    canvas.dataset.woodland=JSON.stringify(regional.woodlandStats);
    if(canvas.dataset.renderer==="WebGPU")void Promise.all([renderer.resolveTimestampsAsync("render"),renderer.resolveTimestampsAsync("compute")]).then(([a,b])=>{gpuMs.push((a??0)+(b??0));});
    canvas.dataset.sound=JSON.stringify(soundscape.stats);canvas.dataset.water=JSON.stringify(ocean.stats);
  }
}

let wantedRatio=1;
function resize() {
  renderer.setPixelRatio(wantedRatio);// re-clamped to the current screen ratio (zoom, monitor change)
  camera.aspect = canvas.clientWidth / Math.max(1,canvas.clientHeight);
  // Only on a real change: a same-size setSize still drops and reallocates the canvas colour and depth buffers.
  const size=renderer.getSize(new T.Vector2());
  camera.updateProjectionMatrix(); if(size.x!==canvas.clientWidth||size.y!==canvas.clientHeight)renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
}

const streetPlan=el<HTMLCanvasElement>("street-plan");
const streetMap=createMapViewport(streetPlan,region.bounds,{
  in:el<HTMLButtonElement>("street-in"),out:el<HTMLButtonElement>("street-out"),fit:el<HTMLButtonElement>("street-fit"),
},pickStreetPin);
let inspectedLandmark:MapLocation|undefined;
function describeLandmark(place:MapLocation) {
  for(const button of el("landmark-list").querySelectorAll<HTMLButtonElement>("button[data-id]"))button.setAttribute("aria-pressed",String(button.dataset.id===place.id));
  setUiText(el("district-name"),place.name);
  const race=raceAt(place.id);
  const prize=race?racePrize(race,save.campaign):0;
  const description=race&&missions
    ? [prize?"First place · "+reais(prize):"Prize already paid",place.description,"Arrive at the gantry in a vehicle, stop and press F."].map(x=>uiText(x)).join(" ")
    : place.description;
  setUiText(el("district-copy"),description);
}
function inspectLandmark(place:MapLocation,focus=false) {
  if(focus)streetMap.focus(place.at);
  if(!missions&&place.stop){select(place.stop);return;}
  inspectedLandmark=place;
  if(missions){campaignMap();return;}
  describeLandmark(place);
  setUiText(arrive,"Back to Rio");
  streetMap.show(view=>drawRegionMap(streetPlan,controller.state,place.id,[],[],undefined,view));
}
function pickStreetPin(event:MouseEvent) {
  if(missions){
    const index=hitMapPin(streetPlan,event);
    const button=el("places").querySelector<HTMLButtonElement>(`[data-lead="${index}"]`);
    if(button){
      if(missions.mapLeads()[index])button.click();
      else button.focus();
      return;
    }
  }
  const place=hitLandmark(streetPlan,event);
  if(place)inspectLandmark(place);
}
function select(id: MapStop) {
  inspectedLandmark=undefined;
  selected = id;
  const place=mapLocations.find(d=>d.stop===id)!;
  describeLandmark(place);
  setUiText(arrive, "Fast travel");
  const target=place.at,state=controller.state;
  const route=Math.hypot(target.x-state.x,target.z-state.z)>80 ? region.route(state,target) : [];
  streetMap.show(view=>drawRegionMap(streetPlan,state,id,route,[],undefined,view));
}
const transitPlaces=[
  {x:stationKerb[0],z:stationKerb[1],name:"Bondinho · Praia Vermelha"},
  {x:gateBell[0],z:gateBell[1],name:compoundLocation},
];
let transitPreview:Place|undefined;
function campaignMap(){
  if(!missions)return;
  const list=el("places"),leads=missions.mapLeads(),active=missions.objective(),s=controller.state;
  const directory=el("landmarks");
  const host=el("map-leads");
  const focused=host.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.focus:undefined;
  const extra=extras();
  buildMaps(host,missions,s,()=>{inspectedLandmark=undefined;transitPreview=undefined;campaignMap();},undefined,extra,phone.pin);
  if(focused)[...host.querySelectorAll<HTMLButtonElement>("button")].find(b=>b.dataset.focus===focused)?.focus({preventScroll:true});
  const focus=list.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.lead:undefined;
  list.querySelectorAll("[data-lead]").forEach(b=>b.remove());
  for(const [i,l] of leads.entries()){
    const button=document.createElement("button");button.dataset.lead=String(i);setUiText(button, l.label);
    button.setAttribute("aria-pressed",String(i===0&&!!active&&!transitPreview&&!inspectedLandmark));
    button.onclick=()=>{inspectedLandmark=undefined;transitPreview=undefined;l.select();campaignMap();};list.insertBefore(button,directory);
  }
  // A regular game rides every trip. The toolazytodrive code brings the stops back.
  const stops=!travelAssist||missionShot||story?.watching?[]:missions.travelStops();
  for(const [i,at] of stops.entries()){
      const button=document.createElement("button");button.dataset.lead=String(leads.length+i);
      setUiText(button, "Fast travel · "+at.name);
      button.onclick=()=>{if(missions?.fastTravel(at))resume();};
      list.insertBefore(button,directory);
  }
  const nearStop=transitPlaces.findIndex(p=>Math.hypot(s.x-p.x,s.z-p.z)<100);
  const destination=nearStop<0?transitPreview:transitPlaces[1-nearStop];
  if(transitPreview && transitPreview===transitPlaces[nearStop])transitPreview=undefined;
  if(destination){
    const button=document.createElement("button");button.dataset.lead="transit";
    setUiText(button, "Show road route · "+destination.name);
    button.setAttribute("aria-pressed",String(transitPreview===destination&&!inspectedLandmark));
    button.onclick=()=>{inspectedLandmark=undefined;transitPreview=transitPreview?undefined:destination;campaignMap();};list.insertBefore(button,directory);
  }
  if(inspectedLandmark)describeLandmark(inspectedLandmark);
  else{
    for(const button of el("landmark-list").querySelectorAll("button[aria-pressed=true]"))button.setAttribute("aria-pressed","false");
    setUiText(el("district-name"), transitPreview?.name??active?.at.name??"Rio");
    setUiText(el("district-copy"), transitPreview===transitPlaces[0]?stationAddress+" · walk from the kerb to the station stair.":
      transitPreview?"Rua Mário de Carvalho · approach the gate from Rua Doutor Vitorino.":active?.label??(save.campaign?.track==="money"?"Earn your own money":"Check the phone for leads."));
  }
  arrive.disabled=false;setUiText(arrive, "Back to Rio");
  const pins=leads.map((l,i)=>({...l.at,color:i===0&&active?"#ffd23f":"#97d8ce",size:i===0&&active?6:3}));
  pins.push(...stops.map(at=>({...at,color:"#63bcff",size:5})));
  if(extra)for(const job of extra.items)if(job.found&&!job.paid)pins.push({...job.place,color:sideColor,size:4});
  const target=transitPreview??extra?.active??phone.waypoint??active?.at;
  if(extra?.active)pins.push({...extra.active,color:sideColor,size:6});
  if(phone.waypoint)pins.push({...phone.waypoint,color:phone.routeColor,size:6});
  if(transitPreview)pins.push({...transitPreview,color:"#ffbd61",size:6});
  const route=target?region.route(s,target):[],landmark=inspectedLandmark?.id;
  const racing=streetRaces?.target;
  const path=racing?streetRaces!.route():route;
  const marks=racing?[...streetRaces!.pins(),{...racing,color:"#ffcc29",size:6},...streetRaces!.rivalPins()]:pins;
  streetMap.show(view=>drawRegionMap(streetPlan,s,landmark,path,marks,racing?"#42e3ff":phone.waypoint&&!transitPreview?phone.routeColor:"#ffbd61",view));
  if(focus)(list.querySelector<HTMLButtonElement>(`[data-lead="${focus}"]`)??arrive).focus();
}
function mayTravelToLandmark(){
  return travelAssist&&!flight&&!missionShot&&!story?.quiet&&!save.campaign?.ending&&!missions?.routeLocked()&&(heat?.health??100)>0;
}
function visitLandmark(place:MapLocation){
  if(!mayTravelToLandmark()||place.id==="galeao")return;
  if(!missions&&place.stop){travel(place.stop);resume();return;}
  const planned=place.stop?stopPose(place.stop):place.id==="dopa"?{...dopaPoint(0,7.5),yaw:-dopaSite.yaw}:place.at;
  const valid=(x:number,z:number)=>{
    if(place.id==="coruja"&&Math.hypot(x-planned.x,z-planned.z)<12)return false;
    if(!region.inside(x,z)||airfields?.blocks(x,z,.4)||compoundBlocks(x,z,.4)||raceVenues.blocks(x,z,.4))return false;
    const field=airfields?.heightAt(x,z);
    return field!==undefined?field>0:
      groundHeightAt(x,z)>.1&&!region.isOcean(x,z)&&region.canMove(x,z,.4,false)&&!venues?.blocks(x,z,.4,true);
  };
  const military=place.id.startsWith("air-")&&baseAt(planned.x,planned.z);
  const arrival=military?baseArrival(military):undefined;
  let at=arrival?{...planned,x:arrival.x,z:arrival.z}:{...planned};
  // Several landmark pins sit on a building or in the bay. Look for a
  // nearby public arrival before moving the player or writing a save.
  if(!valid(at.x,at.z)){
    let found=false;
    for(let r=2;r<=320&&!found;r+=r<24?2:8)for(let i=0;i<24;i++){
      const theta=2*Math.PI*i/24,x=at.x+Math.cos(theta)*r,z=at.z+Math.sin(theta)*r;
      if(!valid(x,z)||(military&&baseAt(x,z)))continue;
      at={...planned,x,z};found=true;break;
    }
    if(!found){hudView.toast("No accessible arrival near this landmark");return;}
  }
  const destination={...at,name:place.name},yaw=arrival?.yaw??("yaw" in planned&&typeof planned.yaw==="number"?planned.yaw:dawn.yaw);
  const bike=arrival?.bike??kerbParking(destination);
  if(save.campaign?.opening==="crash")save.campaign.flags.nandoDrives=false;
  missions?.cancelHold();
  relocate(destination,yaw,bike&&Math.hypot(bike.x-at.x,bike.z-at.z)<80?bike:undefined);
  if(save.campaign)save.campaign.lastPlace={...destination,yaw};
  store();resume();
}
for (const dest of mapLocations) {
  const row=document.createElement("div"),button=document.createElement("button"),fast=document.createElement("button");
  row.className="landmark-row";
  button.dataset.id = dest.id; button.setAttribute("aria-pressed","false"); setUiText(button, dest.name);
  button.onclick = () => {inspectLandmark(dest,true);streetPlan.scrollIntoView({block:"nearest"});};
  fast.dataset.travel=dest.id;fast.hidden=true;
  setUiText(fast,"Fast travel");
  fast.setAttribute("aria-label",uiText("Fast travel to {0}",dest.name));
  fast.onclick=()=>visitLandmark(dest);
  row.append(button,fast);
  el("landmark-list").append(row);
}
function refreshLandmarkTravel(){
  for(const button of el("landmark-list").querySelectorAll<HTMLButtonElement>("[data-travel]")){
    button.hidden=!travelAssist;
    button.disabled=button.dataset.travel==="galeao"||!mayTravelToLandmark();
    button.title=button.dataset.travel==="galeao"?uiText("Outside the playable map"):"";
  }
}
const pauseTabs=["streets","quests","cheats","game","saves","controls","credits"] as const;
const refreshCheats=installCheatsMenu(el("cheats-panel"),resume);
function mapView(view:typeof pauseTabs[number],note?:string){
  for(const id of pauseTabs){
    const selected=id===view,tab=el(id+"-tab");
    tab.setAttribute("aria-selected",String(selected));tab.tabIndex=selected?0:-1;
    el(id+"-panel").hidden=!selected;
  }
  el(view+"-panel").scrollTop=0;
  if(view==="streets")refreshLandmarkTravel();
  if(view==="quests")drawQuestMap(el("quests-panel"),save.campaign,wallet.cash,save.prologue,missions?.objective()?.label,note);
  if(view==="cheats")refreshCheats();
  if(view==="saves")el("save-summary").textContent=saveSummary();
}
for(const [index,id] of pauseTabs.entries()){
  el(id+"-tab").onclick=()=>mapView(id);
  el(id+"-tab").onkeydown=event=>{
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    event.preventDefault();
    const last=pauseTabs.length-1;
    const next=pauseTabs[event.key==="Home"?0:event.key==="End"?last:(index+(event.key==="ArrowLeft"?last:1))%pauseTabs.length];
    mapView(next);el(next+"-tab").focus();
  };
}
function openMap() {
  if (!started || map.open || carShop.busy || flight || clinic || missions?.playingClip) return;
  encounters.stop();hudView.close();venues?.close();
  controller.setActive(false);
  ambience.update(false,false,0);soundscape.mute();trafficSound?.update(0,[],{x:0,z:0,yaw:0},true);cityCar?.audio.park();
  el("slot-status").textContent="";mapView("streets");
  const waypoint=missions&&phone.waypoint;
  inspectedLandmark=waypoint?mapLocations.find(place=>raceAt(place.id)?.name===waypoint.name):undefined;
  if(inspectedLandmark)transitPreview=undefined;
  el("map-to-phone").hidden=!missions;
  if(!missions)el("map-leads").replaceChildren();
  map.showModal(); if(missions){campaignMap();return;} select(Math.hypot(controller.state.x-archesView.x,controller.state.z-archesView.z)<95?"arches":district);
}
function resume() { if (map.open) map.close(); }
el("map-to-phone").onclick=()=>{resume();phone.enter("maps");};
map.addEventListener("close",() => { if(!carShop.busy&&!phone.open){controller.setActive(!flight&&!story?.watching&&!missions?.busy&&!missionShot&&!castHolding); canvas.focus();} last = 0;
  if(save.campaign?.ending&&!missions?.busy)missions?.showEnding(); });
map.addEventListener("cancel",event => { event.preventDefault(); resume(); });
el("map-button").onclick = openMap; el("resume").onclick = resume;
arrive.onclick = () => { if(missions||inspectedLandmark){resume();return;}travel(selected); resume(); };
el("restart").onclick = () => { if(missions){resume();if(missions.restartGang())return;relocate(save.campaign?.lastPlace??dawn,save.campaign?.lastPlace?.yaw);return;}restartStreet(); travel(raceAt(arrival)||stopDistrict(arrival)===district?arrival:district); startedAt=performance.now(); resume(); };
el("water").setAttribute("aria-pressed",String(advancedWater));setUiText(el("water"), advancedWater?"Advanced water on":"Advanced water off");
el("water").onclick=()=>setAdvancedWater(!advancedWater);
// Chaos mode applies at once: the clock starts from the moment it is switched on.
let chaosSince=performance.now(),chaosStars=0;
function showChaos(){el("chaos").setAttribute("aria-pressed",String(chaos.on));setUiText(el("chaos"), chaos.on?"Chaos on":"Chaos off");canvas.dataset.chaos=String(chaos.on);}
showChaos();
// New game wipes the soft account: R$ 100, bare hands. The first click asks, a second within 3 s does it.
let wipeAsked=0;
el("new-game").onclick=()=>newGame(el("new-game"));
function newGame(button:HTMLElement){
  if(performance.now()-wipeAsked>3000){wipeAsked=performance.now();setUiText(button, "Click again to start over");setTimeout(()=>setUiText(button, "New game"),3000);return;}
  wipeAsked=0;setUiText(button, "New game");
  takeSaveOwnership();
  if(campaign){
    if(qaActive)resetQuestHistory();save.prologue=undefined;save.campaign=undefined;save.kit=[];
    gun?.strip();wallet.reset();jobs?.clear();store();location.reload();return;
  }
  gun?.strip();wallet.reset();jobs?.clear();save.write([]);hudView.toast("New game · R$ 100 and empty hands");
}
// Pick your character (E11): any look in the roster, the cast first. Saved, and what others see in a room.
const lookPick=el<HTMLSelectElement>("look");
for(const r of [...roster].sort((a,b)=>+(b.group==="cast")-+(a.group==="cast"))){const o=document.createElement("option");o.value=r.id;setUiText(o, r.id.replace(/-/g," "));lookPick.append(o);}
if(save.look&&!roster.some(person=>person.id===save.look))save.look="leo";
lookPick.value=save.look||"leo";
lookPick.onchange=()=>{
  save.look=lookPick.value;keep();jobs?.dress();
  if(player){player.dispose();player=new CastPerson(save.look,"player",scene);player.hideBody=controller.state.mode==="foot";}
};
el("chaos").onclick=()=>{chaos.set(!chaos.on);chaosSince=performance.now();chaosStars=0;showChaos();hudView.toast(chaos.on?"Chaos mode · survive":"Chaos mode off");};
el("sound").onclick = () => {
  ambience.enabled = !ambience.enabled;muteCampaignVoice(!ambience.enabled);
  setMixMuted(!ambience.enabled);
  el("sound").setAttribute("aria-pressed",String(ambience.enabled)); setUiText(el("sound"), ambience.enabled ? "Sound on" : "Sound off");
};
type TravelTarget={at:Place;heading?:number;wheels:boolean;source:"side"|"pin"|"story"|"delivery"};
function travelTarget():TravelTarget|undefined{
  if(!travelAssist||streetRaces?.target||!missions||!save.campaign)return;
  const s=save.campaign;
  if(s.ending&&!s.flags.returnedToRio)return;
  // Match the active route on the radar. Never fall through to the story while
  // waiting for a side-job interaction, even when the player is already there.
  if(sideQuests?.active){
    const leg=sideQuests.travelTarget(controller.state);
    return leg&&{...leg,source:"side"};
  }
  const pin=phone.waypoint;
  if(pin&&!missions.routeLocked()){
    const race=raceStarts.find(r=>r.name===pin.name&&r.x===pin.x&&r.z===pin.z);
    const contact=sideContactArrival(pin);
    return {source:"pin",at:contact??pin,heading:race?.yaw??contact?.arrivalHeading,wheels:!!race};
  }
  if(s.ending||s.flags.ridgeCaptured)return;
  if(save.campaign.track==="gang"&&!save.campaign.flags.gangPaused&&save.campaign.steps.gang>=10&&save.campaign.steps.gang<=14)return;
  const delivery=deliveries?.current;
  const action=missions.objective();
  const at=delivery?.target??action?.at;
  if(!at)return;
  if(at.x===policeJet.x&&at.z===policeJet.z&&baseAt(controller.state.x,controller.state.z)?.kind==="coral")return;
  const wheels=!!delivery||(save.campaign.track==="rival"&&save.campaign.steps.rival===3&&!save.campaign.steps.trackedClue);
  if(Math.hypot(controller.state.x-at.x,controller.state.z-at.z)<(delivery?3:action?.radius??4)&&(!wheels||controller.state.mode==="drive"))return;
  return {source:delivery?"delivery":"story",at:{x:at.x,z:at.z,name:delivery?"Delivery "+delivery.stage:action!.at.name},heading:delivery?undefined:action?.at.arrivalHeading,wheels};
}
// Playtest: V and Z mark the step being played. Space also does the played step of a prologue scene and, once Léo
// stands at the marked job, the job itself. The listener below still makes the trip there.
function playtestNote(text:string){
  // Its own layer: the HUD and its toasts are hidden while a cutscene plays.
  const note=document.createElement("div");note.className="playtest-note";note.setAttribute("role","status");setUiText(note, text);
  document.body.append(note);setTimeout(()=>note.remove(),1800);
}
window.addEventListener("keydown",event=>{
  if(clinic&&!qaOpen&&!event.altKey&&!event.ctrlKey&&!event.metaKey){
    event.preventDefault();event.stopImmediatePropagation();
    if(!event.repeat&&["KeyF","Enter","Escape"].includes(event.code))finishClinic();
    return;
  }
  const campaign=save.campaign,stage=campaign?.steps.raidCheckpoint;
  const stagedRaid=campaign?.flags.poolScene||stage===RaidStage.Landed||stage===RaidStage.Door;
  if(!playtest&&started&&missionShot&&!map.open&&!phone.open&&(stagedRaid||campaign?.flags.copaBreakfast||campaign?.flags.convoyRiding&&missions?.talking)&&!document.querySelector("dialog[open]")&&event.code==="Space"){
    event.preventDefault();event.stopImmediatePropagation();if(!event.repeat&&!missionShot.waiting)missions?.skipLine(false);return;
  }
  if(!playtest||!started||event.repeat||event.altKey||event.ctrlKey||event.metaKey||qaOpen||flight||map.open||document.querySelector("dialog[open]")||
     (event.target instanceof HTMLElement&&event.target.closest("input,textarea,select,button,[contenteditable=true]")))return;
  const take=()=>{event.preventDefault();event.stopImmediatePropagation();};
  if(event.code==="KeyV"||event.code==="KeyZ"){
    const id=document.body.dataset.storyScene??questStage(save.campaign,wallet.cash,save.prologue?.scene);
    take();
    if(event.code==="KeyV"){setMark(id,"ok");playtestNote("✓ Working · "+stepTitle(id));}
    else{setMark(id,"bad");openMap();mapView("quests",id);}
    return;
  }
  // Space is the on-foot jump and the driving handbrake, so the step/skip action is Enter in free play; scripted story scenes keep Space.
  // On foot a tester's Space still steps as it did before the jump (this handler only runs with the playtest code).
  if(event.code!=="Enter"&&!(event.code==="Space"&&(story?.quiet||controller.state.mode!=="drive")))return;
  if(story?.quiet){if(story.advance())take();return;}
  // The ending film takes its own Space. A menu or the phone wheel waits for a pick.
  if(missions?.busy||hudView.busy||venues?.busy||carShop.busy||(heat?.health??100)<=0)return;

  if(castHolding){take();return;}
  if(!missions||event.code==="Space"&&controller.swim.swimming&&!missionShot)return;
  if(missionShot){
    // A campaign cutscene: cut the line, stop waiting on the cast, and run the rest of it at ten times speed.
    take();
    if(stagedRaid){
      if(!missionShot.waiting)missions.skipLine(false);
      return;
    }
    if(missions.skipLine(false)&&!missionShot.waiting)return;
    if(save.campaign?.flags.airRaid)missions.assist();
    shotRush=true;missionShot.audioOnly=true;missionShot.waiting=false;
    return;
  }
  if(missions.skipLine()||encounters.skip()){take();return;}
  if(travelTarget()&&!campaign?.flags.rivalClimbing)return;
  take();
  if(!missions.assist())playtestNote("Nothing to skip here yet · try again in a moment");
  store();
},true);
window.addEventListener("keydown",event=>{
  const gangAssault=save.campaign?.track==="gang"&&save.campaign.flags.rivalAssault;
  if(!started||!travelAssist||event.altKey||event.ctrlKey||event.metaKey||qaOpen||phone.open||map.open||flight||story?.quiet||
     missions?.busy||missions?.talking&&!gangAssault||missionShot||castHolding||hudView.busy||venues?.busy||carShop.busy||document.querySelector("dialog[open]")||(heat?.health??100)<=0||
     (event.target instanceof HTMLElement&&event.target.closest("input,textarea,select,button,[contenteditable=true]"))||
     event.code!=="Enter"&&!(event.code==="Space"&&!controller.swim.swimming&&controller.state.mode!=="drive"))return;
  const target=travelTarget();
  if(!target)return;
  event.preventDefault();event.stopImmediatePropagation();
  if(event.repeat)return;
  missions!.cancelHold();
  if(target.source==="story"&&missions!.skipDrive()){store();hudView.toast("Skipped ahead · "+target.at.name);return;}
  const s=save.campaign!;
  if(s.opening==="crash")s.flags.nandoDrives=false;
  const military=baseAt(target.at.x,target.at.z);
  if(military&&(target.source==="pin"||target.at.x===policeJet.x&&target.at.z===policeJet.z)){
    const {x,z,yaw,bike}=baseArrival(military);
    relocate({x,z,name:target.at.name},yaw,bike);
    if(target.source==="pin")phone.clear();
    store();hudView.toast("Ram the gate with a vehicle · 20 km/h");return;
  }
  relocate(target.at,target.heading);
  if(target.wheels){
    parkBike({...target.at,yaw:controller.state.heading});if(fleet?.mountPersonal())controller.ride();
  }else if(target.source==="story"&&s.track==="rival"){
    const parked=rivalParking(target.at,s.steps.rival??0);
    if(parked)parkBike(parked);
  }else if(marchCrossing(s,target.at.x,target.at.z,6)){
    const parked=kerbParking(target.at);
    if(parked)parkBike(parked);
  }else if(inDopaBlock(target.at.x,target.at.z))parkBike({...dopaPoint(4,10),yaw:-dopaSite.yaw});
  else if(s.opening!=="bike")parkBike({x:target.at.x+2.2,z:target.at.z+1.6,yaw:controller.state.heading});
  if(target.source==="pin")phone.clear();
  store();hudView.toast("Arrived · "+target.at.name);
},true);
window.addEventListener("keydown",event => {
  if (!started || carShop.busy || phone.open || missions?.busy || missionShot || castHolding || event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.code === "KeyE" && !map.open && !qaOpen && nandoAtBars()) {
    event.preventDefault();pillion?.askToStop();return;
  }
  if (!map.open && !hudView.busy && event.code === "KeyF") {
    const s=controller.state,live=!story?.quiet && (heat?.health??100)>0;
    const drivingRace=()=>s.mode==="drive"&&!missions?.talking&&streetRaces?.use(s);
    const footRace=()=>s.mode==="foot"&&streetRaces?.use(s);
    const used=live&&(sideQuests?.use(s)||boardAircraft()||drivingRace()||((!sideQuests?.active||save.campaign?.track)&&missions?.interact())||footRace()||jobs?.use(s)||venues?.use(s));
    if(!used&&s.mode==="foot"&&!inMarch()&&(encounters.near(s.x,s.z)||!(live&&mugging?.start())))void encounters.speak(s.x,s.z);
  }
  if (!map.open && event.code === "KeyB" && controller.state.mode==="drive") cityCar?.audio.horn(true);
  if (event.code === "KeyQ" && !map.open && !story?.quiet) gun?.equip(0);
  if (event.code === "KeyM" || event.code === "Escape") {
    if(event.defaultPrevented || (map.open&&!map.contains(document.activeElement)) ||
       (event.code==="KeyM"&&event.target instanceof HTMLElement&&event.target.closest("input,textarea,select,[contenteditable=true]")))return;
    event.preventDefault();
    if (map.open) resume(); else openMap();
  }
});
window.addEventListener("keyup",event => { if(event.code==="KeyF")missions?.cancelHold(); if (event.code === "KeyB") cityCar?.audio.horn(false); });
document.addEventListener("visibilitychange",() => { if (document.hidden) { music.mute(true);openMap(); if (ready&&started) store(); } });
const credits = el("credits");
credits.innerHTML = 'Geography © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> (ODbL).<br><a href="https://degencity.ai/play/geography/rio-map.zip" download>Download the Rio map data (degencity.ai/play/geography/rio-map.zip)</a>';
localizeMarkup(credits);
// The full world credits and licenses, shown inline (replacing the link) so players can read every
// source and licence without leaving the game. Fetched from public/ so the text stays the single source.
void fetch("./world-credits.txt").then(response => response.ok ? response.text() : "").then(text => {
  if (!text) return;
  const block = document.createElement("div");
  block.className = "world-credits";
  block.style.whiteSpace = "pre-wrap";
  block.textContent = text;
  credits.append(document.createElement("br"), block);
}).catch(() => { /* credits are optional reading; a failed fetch just leaves the attribution line */ });

function begin() {
  markCampaignPlayRequest();
  requested = true;
  if (!ready) {
    if(import.meta.env.DEV)localPerf?.loading("Play waiting for world boot",true);
    el("entry").dataset.launching = "";
    play.disabled = true;
    setUiText(el("load"), "Loading Rio…");
    return;
  }
  started = true; startedAt=performance.now();
  if(import.meta.env.DEV)localPerf?.loading("Play waiting for world boot",false);
  if (campaignPerformanceHosted) {
    try { localStorage.setItem(performanceNoticeKey,"1"); } catch {}
  }
  el("entry").hidden=true; el("hud").hidden=false;
  controller.setActive(true); canvas.focus(); hud(startedAt); hudView.start();
  // OpenGame times "time to playable" to this call: the first frame drawn after Play, with the player in control.
  if(copaLab)copaMetrics??=createCopaMetrics(renderer,canvas,lap??"walk");
  requestAnimationFrame(()=>og.ready());
  // Left while wanted: the police are still looking (free roam only), and the save forgets it once they have the scent.
  if(storyStart===undefined && !campaign && save.stars){heat?.restore(save.stars);save.stars=0;}
  if(storyStart!==undefined||campaign)startChapter(!qaActive);
}

function startChapter(cover:boolean){
  if(!storyStart&&save.campaign){beginMissions(true,cover);if(import.meta.env.DEV)localPerf?.checkpoint("Campaign resume");return;}
  if(story)return;
  const outcome=new URLSearchParams(location.search).get("outcome")==="lose"?"lose":undefined;
  gun?.equip(0);
  let runStart=save.prologue?.runStart;
  if(!qaActive&&!storyStart&&!runStart){
    if(!save.prologue)runStart=Date.now();
    else try{runStart=Number(localStorage.getItem("rio-run-start"))||undefined;}catch{/* Legacy untimed run. */}
  }
  story=createStory(storyWorld(),{
    start:storyStart||undefined,outcome,resume:storyStart?undefined:save.prologue,
    onCheckpoint:storyStart?undefined:checkpoint=>{
      if(save.campaign)return;
      save.prologue={...checkpoint,runStart,cheated:save.prologue?.cheated};store();
    },
  });
}

/**
 * The story bridge: screenplay scenes `from` through `through`, staged mid-campaign (the gang route's club sit-down
 * and vouch). The campaign holds while the story is quiet; the director never begins a campaign on this path, and
 * `done` runs behind black once the last scene is over.
 */
function playStory(from:string,through:string,done:()=>void,flags?:Record<string,string>){
  phone.close();gun?.equip(0);missionShot=undefined;missionCastLoader.reset();castWaitingSince=undefined;delete el("hud").dataset.cinematic;
  story?.dispose();
  const bridge=story=createStory(storyWorld(),{start:from,through,flags,onDone(){
    done();store();
    // The director fades back in from black, then the bridge's story is struck.
    setTimeout(()=>{if(story===bridge){story.dispose();story=undefined;}},1200);
  }});
}
const storyLines=new Map(acts.flatMap(act=>act.scenes.flatMap(scene=>scene.rows.flatMap(row=>row.kind==="line"?[[row.id,row] as [string,LineRow]]:[]))));
let storyLineShown=0;
/** One screenplay line, by id: its recorded clip through the story voice, and its subtitle on the HUD. */
let stopLiveFace:(()=>void)|undefined;
function sayStoryLine(id:string,person?:CastPerson,channel?:"RADIO"|"MARIMBONDOS"){
  const row=storyLines.get(id);
  if(!row)return 0;
  const shown=++storyLineShown,who=row.speaker.charAt(0)+row.speaker.slice(1).toLowerCase();
  dressCaption(el("subtitles"),who);
  const heard=channel??row.channel;
  hudSubtitles.show(row.text,()=>(heard?"["+subtitleChannel(heard)+"] ":"")+row.speaker+" · "+subtitleText(row.text),captionSide(heard));
  const ms=dialogueVoice.say(id),seconds=ms/1000||Math.max(1.6,.5+.32*row.text.split(/\s+/).length);
  stopLiveFace?.();
  if(save.campaign?.flags.copaTableOnly&&id.startsWith("5.32.0")&&id>="5.32.06")phone.explainMaps(id,dialogueVoice.time);
  const finishFace=person?performLine(row,undefined,()=>dialogueVoice.time(),person):undefined;
  stopLiveFace=finishFace;
  setTimeout(()=>{
    if(shown!==storyLineShown)return;
    finishFace?.();stopLiveFace=undefined;
    if(hudSubtitles.isShowing(row.text)){dressCaption(el("subtitles"));hudSubtitles.show("",()=>"");}
  },seconds*1000+400);
  return seconds;
}
/** What the story may do to the game. The story owns nothing else. */
function storyWorld():StoryWorld {
  return {
    scene,camera,lighting,ground:(x,z,from)=>groundHeightAt(x,z,from),
    get race(){return cityCar;},
    controller:{get state(){return controller.state;},reset:(foot,car)=>controller.reset(foot,car),setActive:on=>controller.setActive(on),ride:()=>controller.ride()},
    moveTo(foot,car){fleet?.reset();streamCompound(scene,foot.x,foot.z);details.stream(car.x,car.z);regional.update(car.x,car.z);traffic.reset(foot,car);controller.reset(foot,car);track(foot.x,foot.z);lastHud=-1;},
    parkMotorcycle:()=>parkBike({x:-1443.25,z:3426.82,yaw:1.515}),beginCampaign:()=>beginMissions(!!save.campaign),
    stream(x,z){details.stream(x,z);regional.update(x,z);},
    settle:async()=>{await regional.waitForTiles();},
    hud(show){el("hud").hidden=!show;},
    disarm(){gun?.equip(0);},
    soundEnabled:()=>ambience.enabled,
    say:line=>dialogueVoice.say(line)/1000,voiceTime:()=>dialogueVoice.time(),voiceJaw:dialogueVoice.jaw,
    phone(hold,screen){if(gun)(fpPhone??=createFpPhone(gun.fists)).show(hold,screen);},
    actions(cards){wheelActions=cards;},
    playerCar(show){if(cityCar)cityCar.view.group.visible=show;},
  };
}
play.onclick = () => {
  if (failed) { location.reload(); return; }
  if (!copaLab&&location.origin==="https://degencity.ai"&&window.top===window&&document.fullscreenEnabled&&!document.fullscreenElement){
    void document.documentElement.requestFullscreen().catch(()=>{});
  }
  try { ambience.start();soundscape.resume();citySound.start();dialogueVoice.start(campaign&&!storyStart&&!save.campaign,save.campaign?.steps.gang===G8.convoy?"5.31.":undefined);nightGunfire.start();trafficSound??=createTrafficSound();if(cityCar)void cityCar.audio.start(cityCar.city.car,unlockAudio(),cityOutput()); } catch { ambience.enabled = false; }
  begin();
};

async function boot() {
  const low=!copaLab&&quality==="low";
  const forceWebGL=copaLab||rendererChoice()==="webgl2"||(low&&rendererChoice()==="auto"),webgpu=!forceWebGL && "gpu" in navigator;
  // WebGPU draws through the coastal library's scene passes: reversed float depth, and temporal anti-aliasing in place of MSAA.
  // Simple water draws straight to the canvas with MSAA. ?profile times the GPU passes.
  const temporal=webgpu&&advancedWater;
  const labSkipAA=copaLab&&params.get("msaa")==="off";
  renderer = new T.WebGPURenderer({canvas,antialias:!temporal&&!labSkipAA&&!low,forceWebGL,reversedDepthBuffer:webgpu,trackTimestamp:(profile||campaignPerformanceHosted)&&webgpu});
  await renderer.init();
  // Never more pixels than the screen has (High's 1.5 on a 1× display would shade 2.25× them, under MSAA). The asked ratio
  // is kept apart from the drawn one, so it comes back when the screen ratio rises and an adaptive step past it is a no-op.
  const drawRatio=renderer.setPixelRatio.bind(renderer);
  renderer.setPixelRatio=(r=1)=>{wantedRatio=r;drawRatio(Math.min(r,devicePixelRatio));};
  performance.mark("boot:renderer");
  canvas.dataset.renderer = "isWebGPUBackend" in renderer.backend ? "WebGPU" : "WebGL 2";
  if(campaignPerformanceHosted) campaignPerformance=createCampaignPerformance(renderer,profile);
  const graphicsAtBoot=initialGraphics();
  renderer.setPixelRatio(graphicsAtBoot.pixelRatio); renderer.toneMapping=T.ACESFilmicToneMapping;
  resize();
  renderer.shadowMap.enabled=graphicsAtBoot.shadows;
  castRenderer=await createCastRenderer(scene);
  performance.mark("boot:cast-renderer");
  lighting = await lightWorld(scene);renderer.toneMappingExposure=lighting.clock.exposure;
  performance.mark("boot:lighting");
  const native=canvas.dataset.renderer==="WebGPU";
  // WebGPU draws forest and street trees with the botanical renderer. WebGL 2 keeps the simpler trees.
  if(native)forest=startForest(scene,renderer,graphicsAtBoot.forestReach);
  details=createDistrictScenes(scene);regional=await createRegionalCity(!(low||copaLab&&params.get("skyline")==="off"));scene.add(regional.group);
  performance.mark("boot:regional-city");
  streetLights=createRoadLighting();scene.add(streetLights.group);
  powerLines=createPowerLines();scene.add(powerLines.group);
  aqueduct=createAqueduct();aqueduct.update(0);scene.add(aqueduct.group);
  harbour=createHarbour();scene.add(harbour.group);
  waterfront=createWaterfront();publicWalkers=createPublicWalkers();beachPeople=createBeachPeople();scene.add(waterfront.group,publicWalkers.group,beachPeople.group);
  raceVenues=createRaceVenues();scene.add(raceVenues.group);
  venues=createVenues({awayAtMuster:()=>crewAtVans(save.campaign),quiet:()=>!!story?.quiet,ground:(x,z)=>groundHeightAt(x,z),gun:()=>gun,heat:()=>heat,toast:(text,kind)=>hudView.toast(text,kind),
    caption:subtitle,spray:at=>citySound.spray(at),night:()=>lighting.clock.night,job:!campaign?()=>deliveries&&venues?deliveries.offer(venues.spots.duda):deliveryReplies.none:undefined,
    // A taken car is drawn by the traffic renderer from its paint. The player's own car carries a clearcoat only on
    // its paint, or on the whole livery where the model bakes it into one texture, which the colour then tints.
    repaint:color=>{const skin=fleet?.current.skin;if(skin)skin.paint=color;
      else cityCar?.view.group.traverse(node=>{for(const m of [(node as T.Mesh).material??[]].flat())if((m as T.MeshPhysicalMaterial).clearcoat===1)(m as T.MeshPhysicalMaterial).color.setHex(color);});}});
  scene.add(venues.group);
  jobs=createJobs(scene,{campaignTarget:()=>{if(missionShot||story?.quiet)return null;
    if(streetRaces?.target)return streetRaces.guidance();
    if(!missions)return undefined;
    const side=sideQuests?.target();if(side)return side;
    if(phone.waypoint&&!missions.routeLocked())return {at:phone.waypoint,color:0xff7290,text:phone.waypoint.name};
    const a=missions.objective();return a?{at:a.at,text:a.label,color:0xe9c55a,footpath:missions.sightseeing?undefined:a.footpath,worldMarker:!missions.sightseeing&&a.worldMarker!==false}:null;},ground:(x,z)=>groundHeightAt(x,z,streetRaces?.target?cityCar?.city.car.pos.y:undefined),toast:(text,kind)=>hudView.toast(text,kind),caption:subtitle,paid:()=>citySound.cash(),
    gun:()=>gun,stolen:()=>controller.state.mode==="drive"&&(!!fleet?.current.skin&&!fleet.current.personal),health:()=>heat?.health??100,heal:()=>heat?.heal(),stars:()=>heat?.stars??0,hide:()=>heat?.hide()??false,saved:keep,look:()=>save.look||"leo",camera});
  if(!lap&&!copaLab){
    airfields=createAirfields(scene,(x,z)=>groundHeightAt(x,z));
    sideQuests=createSideQuests(scene,{
      available:()=>freeStreet()&&!deliveries?.current&&(heat?.health??100)>0,
      driving:()=>controller.state.mode==="drive"&&!controller.boat,
      ground:(x,z)=>groundHeightAt(x,z),notice:(text,kind)=>hudView.toast(text,kind),
      say(pt,en){subtitle(pt,en);setTimeout(()=>{if(hudSubtitles.isShowing(pt))subtitle("");},5400);},
      alarm:()=>heat?.report(28,"known"),cash:()=>citySound.cash(),store,unpin:()=>phone.clear(),
    });
    if(import.meta.env.DEV)Object.assign(globalThis,{__sideQuests:sideQuests,__airfields:airfields});
  }
  jobs.armaria=venues.spots.gun;jobs.paint=venues.spots.paint;jobs.dress();
  const start=region.spawn(copaLab?"copa":"lapa");details.stream(start.x,start.z);
  traffic=createTraffic(region,{groundHeight:details.surface.groundHeight,canMove:(x,z,r,d)=>!baseAt(x,z,r)&&!aircraftStandOccupied(save.campaign,x,z)&&details.surface.canMove(x,z,r,d)},start,region.car("lapa"));scene.add(traffic.group);trafficDebug=createTrafficDebug(traffic);speedRush??=createSpeedRush();
  // The city car is one of the driving gym's race cars on real physics: /?car=<id> picks which, /?car=hatch keeps
  // the original hatchback with no physics world, street life, gun or heat.
  const wanted=new URLSearchParams(location.search).get("car")??"trovao",raceId=wanted==="hatch"?(campaign?"trovao":null):wanted;
  // ?lap=<circuit id> plays a preview lap: the hatchback drives the circuit by itself on closed roads.
  performance.mark("boot:before-race-car");
  cityCar=!lap&&raceId?await createRaceCar(scene,raceId,region.car("lapa"),{pedestrianZone:(x,z,r)=>marchCrossing(save.campaign,x,z,r),knockLamp:(x,z)=>streetLights.knock(x,z),traffic,mayhem:(n,who)=>heat?.report(n,who)}):undefined;
  performance.mark("boot:race-car");
  // Play clicked while the world loaded ran before the race car existed: start its engine now.
  if(requested&&cityCar)void cityCar.audio.start(cityCar.city.car,unlockAudio(),cityOutput());
  const raceCar=lap?createPreviewLap(scene,lap):cityCar;
  if(cityCar)streetRaces=createStreetRaces(scene,cityCar.city,{
    eligible:()=>!sideQuests?.active&&!!missions?.canFly()&&!story?.quiet&&!missionShot&&!flight&&(heat?.health??100)>0,
    campaign:()=>save.campaign,
    award(amount){wallet.earn(amount);citySound.cash();store("Race winnings");},
    notice:text=>hudView.toast(text),
  });
  const groundHeight=(x:number,z:number,from?:number)=>airfields?.heightAt(x,z)??missions?.heightAt(x,z,from)??compoundHeight(x,z)??baseStationHeight(x,z)??harbourDeck(x,z)??raceVenues.heightAt(x,z)??venues?.rooms.heightAt(x,z)??details.surface.groundHeight(x,z,from)+(inBoulevardBed(x,z)?bedHeight:0);
  // What stops a race car or a shot outright: buildings, walls, venue structures and the waterfront. Lamps, street
  // furniture and traffic are left to the physics world, so they can be hit.
  // A planted island is a kerb the car hops onto (its ground stands 0.18 m up); only its tree is solid.
  // A footprint on the hillside above the tunnel must not stop a walker or a round inside its lining.
  const insideBore=(x:number,y:number,z:number,r:number)=>{
    const floor=region.grade.bore(x,z,-r);
    return floor!==undefined&&y>=floor&&y<floor+BORE;
  };
  const carBlocked=(x:number,z:number,r:number,y?:number)=>!!airfields?.blocks(x,z,r)||baseStationHeight(x,z)!==undefined||compoundBlocks(x,z,r,y)||!!missions?.blocks(x,z,r,y)||!(airfields?.heightAt(x,z)!==undefined||harbourDeck(x,z)!==undefined||details.surface.canMove(x,z,r,false,false)||y!==undefined&&insideBore(x,y,z,r))||blocksBedTree(x,z,r)||waterfront.blocks(x,z,r)||raceVenues.blocks(x,z,r)||!!venues?.blocks(x,z,r);
  // Which rule stops a car at a point, for review in the console.
  streetBlocked=carBlocked;
  const carBlockedWhy=(x:number,z:number,r:number)=>harbourDeck(x,z)===undefined&&!details.surface.canMove(x,z,r,false,false)?"walk":blocksBedTree(x,z,r)?"tree":waterfront.blocks(x,z,r)?"waterfront":raceVenues.blocks(x,z,r)||venues?.blocks(x,z,r)?"venue":"";
  deliveries=createDeliveries(scene,{ground:(x,z)=>groundHeightAt(x,z),solid:carBlocked,heat:n=>heat?.report(n,"police")??false,toast:(text,kind)=>hudView.toast(text,kind),paid:()=>citySound.cash()});
  // On foot the player carries the combat gym's sidearm, firing into the same physics world the car drives in.
  const drive=cityCar;
  if(drive){
  performance.mark("boot:before-injuries");
    injuries=await createCityInjuries(scene,drive.city,groundHeight,carBlocked,(x,z,r)=>traffic.vehiclesNear(x,z,r).map(c=>{
      const bound=drive.life.bodies?.bound.get(c);
      if(!bound || bound.mode==="follow")return c;
      const velocity=bound.body.linvel();return {...c,speed:Math.hypot(velocity.x,velocity.z),velocity};
    }));
    player=new CastPerson(save.look||"leo","player",scene);player.hideBody=true;
    // Walkers who go down leave cash; the player's own body and campaign scenes do not.
    cashDrops=createCashDrops(scene,drive.city.sim.street,{
      skip:ped=>!!story?.quiet||ped===player?.ped||[...people].some(p=>p.ped===ped&&p.kind==="remote"),
      picked:(_at,n)=>{citySound.cash();hudView.toast("+"+reais(n),"cash");}});
    const street=drive.city.sim.street;
    mugging=createMugging(street,cashDrops,{foe,firearm:()=>!!gun?.firearm,heat:n=>heat?.report(n),adopt:(x,z,r)=>drive.life.crowd.adopt(x,z,r),
      where:()=>{const s=controller.state,l=camera.getWorldDirection(aimDirection),f=Math.hypot(l.x,l.z)||1;return {x:s.x,z:s.z,ux:l.x/f,uz:l.z/f};}});
  }
  if(drive)chopper=createChopper(scene,{ground:groundHeight,solid:carBlocked,roofed:(x,z)=>!!venues?.rooms.roofed(x,z),shot:(from,to)=>gun?.incoming(from,to),hurt:n=>heat?.hurt(n),
    boom:at=>{injuries?.blast(at);drive.life.boom(at);citySound.boom(at);roadPanic(at,70,12);},downed:()=>{heat?.add(30);hudView.toast("Helicopter down");}});
  performance.mark("boot:before-gun");
  if(drive && injuries)gun=await createCityGun(scene,camera,canvas,{drive:drive.city,injuries,traffic,wreck:drive.life.wreck,boom:at=>{
    if(missions?.rivalBlast(at))return;
    const killed=injuries?.blast(at,(p,here,down)=>missions?.castHit(p,here,down));
    drive.life.boom(at);citySound.boom(at);roadPanic(at,70,12);return killed;
  },canFire:id=>!controller.swim.underwater&&(!controller.swim.swimming||id==="sidearm"),
    solid:(x,z,r,y)=>carBlocked(x,z,r,y)&&!missions?.ctx.raidOpening?.(x,y,z),wallSpan:(ax,az,bx,bz)=>venues?.rooms.wallSpan(ax,az,bx,bz),magnify:value=>controller?.magnify(value),ground:groundHeight,
    mayhem:(n,who)=>{if(!rivalMission(save.campaign)&&(!save.campaign||!gangMission(save.campaign)))heat?.report(n,who);},muted:()=>!ambience.enabled,
    roundImpact:at=>missions?.roundImpact(at),castHit:(p,at,killed)=>missions?.castHit(p,at,killed),
    air:chopper,fired:at=>{
      missions?.fired(at);
      roadPanic(at,45,10);heat?.suppress(at.x,at.z);for(const p of drive.city.sim.street.threat("shot",at.x,at.z,48,8))citySound.shout(p,"gun");if(!rivalMission(save.campaign)&&(!save.campaign||!gangMission(save.campaign)))heat?.gunfire(at);},
    // A fighter squares up to the player; anyone else, or a fighter beaten under 35, runs, and those close by take fright.
    punched:person=>{
      const at=person.position,street=drive.city.sim.street;
      if(!person.ped)drive.life.crowd.adopt(at.x,at.z,.5);
      if(!person.ped||story?.quiet)return;
      const fight=fights(person.ped.spawn.look)&&person.health>=35&&person.actor?.clenches!==false;
      street.provoke(person.ped,foe,fight);
      if(!fight)street.threat("panic",at.x,at.z,6,4,.5);
    }});
  gun?.restore(save.kit);
  groundHeightAt=groundHeight;
  // Frightened walkers keep out of buildings, walls, furniture and the water; one after the player indoors takes the door.
  if(drive){drive.city.sim.street.walkable=(x,z)=>!noCivilianWalks(x,z)&&!carBlocked(x,z,.35)&&!venues?.blocks(x,z,.35,true);drive.city.sim.street.route=(fx,fz,tx,tz)=>venues?.rooms.route(fx,fz,tx,tz);drive.city.sim.street.shield=drive.life.crowd.shield=(ax,az,bx,bz)=>venues?.rooms.cut(ax,az,bx,bz)!==undefined;drive.city.sim.street.terrain=groundHeight;drive.city.sim.street.shelter={near:(x,z,r)=>traffic.near(x,z,r),blocks:(x,z)=>traffic.blocks(x,z,.3)};}
  // Police heat exists once there is a car and a gun that can do real damage.
  if(cityCar&&gun){
    const armed=gun;
    const drive=cityCar;
    heat=createHeat({traffic,street:drive.city.sim.street,ground:groundHeight,solid:carBlocked,shot:(from,to)=>{armed.incoming(from,to);drive.city.sim.street.scare(from.x,from.z,30,5);roadPanic(from,30,8);},boom:at=>{injuries?.blast(at);drive.life.boom(at);citySound.boom(at);roadPanic(at,70,12);},
      hard:()=>chaos.on,cut:(ax,az,bx,bz)=>venues?.rooms.cut(ax,az,bx,bz),indoors:(x,z)=>!!venues?.rooms.inside(x,z),route:(fx,fz,tx,tz)=>venues?.rooms.route(fx,fz,tx,tz),
      adopt:(x,z,r)=>drive.life.crowd.adopt(x,z,r),
      // A witness on the phone: six seconds to stop the call (aim at them, knock them down or get 40 m away). Not over a
      // story scene or another line, and its caption clears only if still its own.
      call:()=>{const line=witnessReply[0];if(story?.quiet||el("subtitles").textContent)return;
        const said=subtitle(...witnessReply)||0;setTimeout(()=>{if(hudSubtitles.isShowing(line))subtitle("");},Math.max(3500,said+400));},
      wounded(amount,remaining,from,kind){
        if(!player || !injuries || !player.visible)return;
        playerHit.set(0,1.22,0).applyMatrix4(player.worldMatrix);
        if(from)playerDirection.copy(playerHit).sub(from).normalize();
        else camera.getWorldDirection(playerDirection).negate();
        player.health=remaining+amount;
        injuries.hit(player,playerHit,playerDirection,amount,false,kind&&{quiet:true,blunt:true});
      },
      shout:at=>citySound.shout(at,"cop"),
      show(stars,health){
        canvas.dataset.heat=String(stars);canvas.dataset.health=String(Math.round(health));
        hudView.heat(stars,heat?.searching??false);hudView.health(health);
        if(stars>lastStars)hudView.toast(stars>=3&&lastStars<3?"Wanted · helicopter on the way":`Wanted · ${stars} ${stars>1?"stars":"star"}`);
        else if(stars<lastStars)hudView.toast(stars?"They lost your trail · one star less":"Free · the police gave up");
        lastStars=stars;chaosStars=Math.max(chaosStars,stars);
      },
      down(){
        dialogueVoice.stop();   // cut any line Léo was speaking (a phone call, mission chatter) the instant he goes down
        if(missions?.rivalDown())return;
        // Scripted retries own their staging. Everywhere else, the hospital
        // bills a tenth of the cash (R$ 100 at least, never more than there is) and every weapon is lost.
        // In Chaos mode the notice carries how long the player lasted, the most stars reached and the best time.
        const lasted=Math.round((performance.now()-chaosSince)/1000),clock=(s:number)=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
        const bill=story?.quiet?0:Math.min(wallet.cash,Math.max(100,Math.round(wallet.cash*.1)));
        el("down").innerHTML=`<b>${chaos.on?`KNOCKED DOWN · ${clock(lasted)} · ${"★".repeat(chaosStars)||"no stars"} · best ${clock(chaos.best(lasted))}`:"KNOCKED DOWN"}</b>`+
          (story?.quiet?"":`<small>Hospital · −${reais(bill)} · weapons lost</small>`);
        localizeMarkup(el("down"));
        el("down").hidden=false;deliveries?.fail();venues?.close();
        // Billed and stripped at once and saved, so a reload during the notice is no way out of it.
        const checkpoint=raidRecovery(save.campaign);
        pendingClinic=!story?.quiet&&!checkpoint;
        if(!story?.quiet){
          wallet.spend(bill);gun?.strip();
          if(missions&&save.campaign)save.campaign.minutes+=25;
          store(pendingClinic?hospital.name:undefined);
        }
        recoveryTimer=window.setTimeout(()=>{
          el("down").hidden=true;chaosSince=performance.now();chaosStars=0;
          if(pendingClinic){beginClinic();return;}
          heat?.clear();chopper?.clear();restartStreet();
          if(checkpoint&&missions){
            phone.close();missions.dispose();missions=undefined;missionShot=undefined;missionCastLoader.reset();castWaitingSince=undefined;delete el("hud").dataset.cinematic;beginMissions(true);gun?.grant("sidearm");
          }else travel(district);
        },pendingClinic?1450:2600);
      }});
    weaponDrops=createWeaponDrops(scene,weapon=>{
      if(!gun)return;
      const arm=arms.find(a=>a.weapon===weapon)!,had=!gun.weapons().find(w=>w.id===arm.id)?.locked;
      if(had)gun.buyAmmo(weapon,2);else gun.grant(weapon);
      citySound.cash();hudView.toast(had?`+${arm.magazine*2} rounds · ${arm.name}`:`+ ${arm.name}`,"cash");store();
    });
    if(import.meta.env.DEV)Object.assign(globalThis,{__weaponDrops:weaponDrops}); // scripts/combat-check.mjs
    godKit();
  }
  // A car taken from a driver is a carjack; one parked, left at a venue or abandoned by its driver is a theft.
  if(drive)drive.city.beforeWallCheck=(car,elapsed)=>{
    if(controller?.state.mode==="drive"&&airfields?.security.impact(car,elapsed))drive.audio.crash(.75);
  };
  if(drive)fleet=createCityFleet(drive,traffic,raceVenues,carBlocked,()=>{const c=fleet?.current.skin as {done?:boolean;abandoned?:boolean}|undefined;heat?.stole(!!c&&"done" in c&&!c.abandoned);});
  Object.assign(globalThis,{__jobs:jobs,__roadPanic:roadPanic,__street:drive?.city.sim.street,__fleet:fleet,__castPeople:people,__injuries:injuries,__traffic:traffic,__gun:gun,__heat:heat,__chopper:chopper,__light:lighting,__carBlocked:carBlocked,__carBlockedWhy:carBlockedWhy,__groundHeight:groundHeight,__raceVenues:raceVenues,__venues:venues,__details:details,__beach:beachPeople,__money:{wallet,drops:cashDrops,fights,jobs:deliveries,
    mug:(ped?:Ped)=>mugging?.start(ped&&[...people].find(p=>p.ped===ped))}});
  controller=createWorldController(scene,camera,canvas,{
    waterLevel:()=>ocean?.waterHeight??0,
    // A car's wheels and outline, however small their circles, never come into a room: its doorway is a person's.
    // Nor through a terrace's tables.
    groundHeight,carBlocked:(x,z,r)=>marchCrossing(save.campaign,x,z,r)||carBlocked(x,z,r)||!!venues?.blocks(x,z,r,true)||!!venues?.rooms.inside(x,z),
    canMove:(x,z,r,drive=false)=>missions?.ridingCableLine?(!drive&&!!missions.gondolaWalk(x,z,r)):
      !airfields?.blocks(x,z,r)&&!compoundBlocks(x,z,r)&&!missions?.blocks(x,z,r)&&(airfields?.heightAt(x,z)!==undefined||(harbourDeck(x,z)!==undefined?!drive:details.surface.canMove(x,z,r,drive)||!drive&&insideBore(x,camera.position.y,z,r)))&&
      !waterfront.blocks(x,z,r)&&!streetLights.blocks(x,z,r)&&!powerLines?.blocks(x,z,r)&&!traffic.blocks(x,z,r)&&!raceVenues.blocks(x,z,r)&&!venues?.blocks(x,z,r,true)&&!(drive&&venues?.rooms.inside(x,z))
  },start,region.car("lapa"),raceCar,fleet);
  Object.assign(globalThis,{__controller:controller,__camera:camera,__region:region,__scene:scene,__terrain:(x:number,z:number)=>details.surface.groundHeight(x,z)});
  fauna=createFauna(region,native);scene.add(fauna.group);
  beachSurface=await createBeachSurface();scene.add(beachSurface.mesh);
  performance.mark("boot:beach");
  ocean=await createOcean(renderer,scene,region,native&&advancedWater,lighting,beachSurface,camera);lighting.attachOcean(ocean);
  performance.mark("boot:ocean");
  track(start.x,start.z);controller.setActive(false);
  // ?at=<map stop> opens the world there, for review links such as /?start=1&at=copa.
  // The prologue opens at the top of Santa Marta: bring that hill in behind the loading screen, not Lapa.
  const at=new URLSearchParams(location.search).get("at")??(copaLab?"copa":campaign||storyStart?.startsWith("0.")?"hillside":null);
  if(landmarks.some(d=>d.id===at))travel(at as MapStop);
  if(lap){travel(("race-"+lap) as MapStop);controller.ride();traffic.group.visible=false;if(!copaLab)requested=true;}
  // The preview may start part-way round. Bring the city in around the car before the first frame.
  if(lap){const s=controller.state;details.stream(s.x,s.z);regional.update(s.x,s.z);track(s.x,s.z);}
  // ?pos=<x>,<z>[,<yaw>] puts the car at any world point with the player beside it, for road review links.
  const pos=new URLSearchParams(location.search).get("pos")?.split(",").map(Number);
  if(pos && pos.length>=2 && pos.every(Number.isFinite)){
    const yaw=pos[2]||0,car={x:pos[0],z:pos[1],yaw},foot={x:pos[0]+2.6*Math.cos(yaw),z:pos[1]+2.6*Math.sin(yaw),yaw};
    details.stream(car.x,car.z);regional.update(car.x,car.z);traffic.reset(foot,car);controller.reset(foot,car);track(foot.x,foot.z);lastHud=-1;
  }
  await regional.waitForTiles();
  performance.mark("boot:tiles");
  // The first shot needs Léo, and prepares both speakers for the reunion.
  // Fetch their packed data during shader compilation, before the full-size
  // sky and traffic start. A failed warm-up is retried by the normal loader.
  if(requested && campaign && !storyStart && !save.prologue && !save.campaign){
    void import("./cast").catch(()=>{});
    void warmMissionCast([["leo",true],["luana",true]],new AbortController().signal)?.catch(()=>{});
    void warmCrowdClips().catch(()=>{});
  }
  // Bake the leaf and impostor atlases behind the loading screen: one render per step.
  for(let i=0;forest && !forest.ready && i<600;i++){forest.update(camera,0);await new Promise(r=>setTimeout(r));}
  performance.mark("boot:forest");
  details.update(0);
  lighting.follow(camera,0);
  canvas.dataset.ocean=ocean.update(0,camera);
  // Compile every pipeline the world can draw, not only those the boot view sees: one object per kind, material, geometry
  // layout and shadow flags draws unculled through the compile and the warm-up frame (which fills the shadow map), with
  // stand-ins for every tile material and the dissolve twins streamed cells fade in through. Otherwise each compiles in
  // play, on first sight or when the first cell streams in.
  const standIns=regional.standIns(),unculled:T.Object3D[]=[],kinds=new Set<string>();
  scene.traverseVisible(o=>{const m=o as T.Mesh,k=m.frustumCulled&&m.material&&[m.type,[m.material].flat().map(x=>x.id),Object.keys(m.geometry?.attributes??{}),m.castShadow,m.receiveShadow].join();
    if(k&&!kinds.has(k)){kinds.add(k);m.frustumCulled=false;unculled.push(m);}});
  // Nothing animates behind the loading screen, so let three's boot compile yield to the main thread (scheduler.yield)
  // instead of waiting a whole frame every 8 ms: three takes that path when the document reports hidden.
  Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});
  try{await ocean.compile();}finally{Reflect.deleteProperty(document,"hidden");}
  performance.mark("boot:ocean-compile");
  ocean.render(0);standIns.visible=false;for(const o of unculled)o.frustumCulled=true;
  const gpu = renderer.backend as {device?: {queue: {onSubmittedWorkDone():Promise<void>}}};
  await gpu.device?.queue.onSubmittedWorkDone();
  performance.mark("boot:gpu-drain");
  window.addEventListener("resize",resize);
  graphics=createGraphicsPanel(renderer,scene,castDetail,ocean.post,resize,openCheats,openMap,reach=>forest?.setReach(reach),on=>{
    if(on)perfOverlay??=createPerformanceOverlay(describePerformance,performanceDetails);
    else{perfOverlay?.dispose();perfOverlay=undefined;}
    if(!localPerf)previousPerfTime=0;
  });
  el("graphics-button").onclick=()=>graphics?.toggle();
  await renderer.setAnimationLoop(frame);
  performance.mark("boot:loop");
  ready = true; canvas.dataset.ready="true";bootDone();
  if(import.meta.env.DEV)localPerf?.loading("World boot",false);
  if (requested) begin();
  startOfflineWarm=registerOfflineCache(message=>setUiText(el("offline"),message));
}
async function initialize(){
  if(import.meta.env.DEV){
    try{
      const {createPerfRecorder}=await import("./perf-recorder");
      const gang=params.get("gang");
      const tag=takePerfStart()??(gang?"link:gang:"+gang:params.has("visit")?"link:visit:"+params.get("visit"):"play");
      localPerf=createPerfRecorder(describePerformance,()=>{
        const s=controller?.state,p=flight?camera.position:undefined;
        const position=p?{x:p.x,y:p.y,z:p.z}:s?{x:s.x,y:controller.boat?.y??player?.position.y??controller.footHeight,z:s.z}:null;
        return {...performanceDetails(),position,mode:flight?"flight":controller?.boat?"boat":s?.mode??"loading",
          speedKmh:Math.round((s?.speedKmh??0)*10)/10,visibility:document.visibilityState};
      },tag);
      if(requested)localPerf.loading("Play waiting for world boot",true);
    }catch{/* The local recorder is optional. */}
  }
  await chooseGraphics();
  if(import.meta.env.DEV)localPerf?.loading("World boot",true);
  await boot();
}
void initialize().catch(error => {
  if(import.meta.env.DEV){
    localPerf?.loading("World boot",false);
    localPerf?.loading("Play waiting for world boot",false);
  }
  reportCampaignBoot("boot-error",canvas.dataset.renderer);
  console.error(error); failed=true; play.disabled=false; setUiText(play, "Retry");
  delete el("entry").dataset.launching;
  setUiText(el("load"), "The world could not open. Enable WebGL 2 or WebGPU in this browser and retry.");
});
window.addEventListener("pagehide",e => {
  if (ready && started) store();
  if (e.persisted) return;
  missionCastLoader.dispose();
  encounters.clear();streetRaces?.dispose();story?.dispose();missions?.dispose();pillion?.clear();
  streetLights?.dispose();powerLines?.dispose();
  void renderer?.setAnimationLoop(null); flight?.dispose();airfields?.dispose();sideQuests?.dispose();controller?.dispose(); traffic?.dispose(); fauna?.dispose(); forest?.dispose(); beachSurface?.dispose(); waterfront?.dispose(); harbour?.dispose(); publicWalkers?.dispose(); beachPeople?.dispose(); speedRush?.dispose(); raceVenues?.dispose(); venues?.dispose(); ocean?.dispose(); details?.dispose(); regional?.dispose();
  if(aqueduct)disposeGroup(aqueduct.group); lighting?.dispose(); music.dispose();ambience.dispose(); trafficSound?.dispose(); renderer?.dispose();
});
