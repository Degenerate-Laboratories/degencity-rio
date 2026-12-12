import {G9,prepareGangFinale} from "./gang-finale";
import {G8,convoyArrival,convoyKerb} from "./gang-convoy";
import {clinicExit} from "./gang-clinic";
import {G5,gangBaileArrival} from "./gang-boat";
import {departure,garageInside,harbourStart,marinaFoot,offshore,TRANSFER} from "./gang-boat-places";
import {bedroomEntry,bedroomMeet,landing,poolDoor,RaidStage} from "./raid-checkpoint";
import {beteSite,copaErrandNote,kitchen,lidoKerb,lidoSite,printer,radio,sabiaSite,vans,workplaceMark} from "../world/copa-workplaces";
import {rivalParking} from "./motorcycle-parking";
import {barHeading,barMark} from "./rival-places";
import {endingNames} from "./quest-outline";
import type {Ending} from "./types";
import {till} from "./money-route";
import {closingTime,collector,dispatches,originalDrops,vanStop} from "./duda-dispatch";
import {photoNote} from "./pool-photo";
import {suiteMarks} from "./coruja-house";
import {mark} from "./coruja-set";
import {dawn, deadline, freshCampaign, home} from "./save";
import {aurelioBar, rivalArrival, rivalMusterMinutes, tunnel} from "./rival";
import {rivalMap,seedRivalRecovery} from "./rival-climb";
import {compoundGate, tableArrival, terrace, vault, kennel, annex} from "./coruja-set";
import {compoundGuardKeys} from "./compound";
import {rivalTuning} from "./coruja-crew";
import {fetchCorner} from "./fetch";
import {policeMusterMinutes, Step as PoliceStep} from "./police";
import type {Place,Track} from "./types";
import {dudaStand, openingKerb, jeweller, leadPlaces} from "./clues";
import {cell, firstPost, secondPost, rally, interview, marchStart, helicopterDoor, stationExit, supportVan} from "./police-places";
import {weapons, type WeaponId} from "../gyms/combat/weapons";

import {atBreakfast} from "./copa-opening";
import {ransomNote} from "./opening-ride";
import {compoundLocationNote} from "./place-names";
import {casaGate,plumaDoor,quadraCentre,quadraGate,quadraKerb} from "./gang-places";
import {CLOCK,G6} from "./gang-baile";
import {BUCKET_AT,G4} from "./gang-bucket";
import {drivePoints} from "./gang-drive";
export const qaScenes=["0.01","0.02","0.03","0.04","0.05","0.06","0.07","0.08"] as const;
export function qaCheckpoint(id:string,previous?:Record<string,unknown>){
  const campaign=freshCampaign();
  let cash=40,at={...dawn},kit=Array.isArray(previous?.kit)?previous.kit:[];
  function route(place:Place,track?:Track){
    campaign.opening="routes";campaign.track=track;campaign.flags.nandoRang=true;
    campaign.clues=["C2"];at={...place,yaw:0};
    if(place===dudaStand){
      at={...place,x:place.x+1.2,z:place.z+2.4,yaw:-.45};
      campaign.bikePlace={x:516,z:5532.3,yaw:-2.0};
    }else if(place!==fetchCorner)campaign.bikePlace={x:place.x-1.5,z:place.z+1.6,yaw:0};
  }
  function police(place:Place,step:PoliceStep){
    route(place,"police");campaign.steps.policeStep=step;
    if(step>=PoliceStep.Truck)campaign.clues.push("C7");
    if(step>=PoliceStep.Muster){
      // The copied folder lets Léo warn Ícaro and still qualify for the convoy.
      campaign.steps.policeTrust=5;campaign.flags.policeWarned=true;
      campaign.minutes=step===PoliceStep.Muster?policeMusterMinutes-60:policeMusterMinutes;
    }
    if(step>=PoliceStep.Assault){
      Object.assign(campaign.flags,{ridgeCommitted:true,policeAssault:true});arm();
    }
  }
  function rival(place:Place,step:number){
    route(place,"rival");campaign.steps.rival=step;
    campaign.bikePlace=rivalParking(place,step);
    if(step>=1)(campaign.notes??={})["Aurélio’s Copa errands"]=copaErrandNote;
    if(place===kitchen||place===radio||place===printer||place===vans){
      const site=place===kitchen?lidoSite:place===radio?sabiaSite:beteSite;
      const x=place===printer?-3:place===vans?2.2:0;
      const z=place===kitchen?14:place===radio?10:9;
      at={...workplaceMark(site,x,z,place.name),yaw:-site.yaw};
    }
    if(place===lidoKerb){at.x+=1.8;at.yaw=-lidoSite.yaw;}
    if(place===tunnel)at.yaw=-2.79;
    if(place===aurelioBar){at={...barMark(-1,3.6,place.name),yaw:barHeading(Math.PI)};}
    if(step>=7){
      cash=5040;campaign.steps["ambush-left"]=campaign.steps["ambush-right"]=0;
    }
    if(step>=8){
      campaign.clues.push("C8");
      campaign.minutes=step===8?rivalMusterMinutes-60:rivalMusterMinutes;
    }
    if(step===9){
      const ammo=weapons.sidearm.magazine;
      campaign.flags.rivalAssault=true;
      kit=[...kit.filter(item=>item?.id!=="sidearm"),{id:"sidearm",ammo,reserve:rivalTuning.rounds-ammo}];
    }
  }
  function arm(){
    if(!kit.some(item=>item?.id==="sidearm"))kit=[...kit,{id:"sidearm",ammo:weapons.sidearm.magazine,reserve:80}];
  }
  function clearYard(){
    for(const key of compoundGuardKeys)campaign.steps[key]=0;
    if(campaign.track==="rival")campaign.steps.rivalCorujas=0;
    Object.assign(campaign.flags,{ridgeCommitted:true,tomeKey:true,ridgeNoiseOff:true});
  }
  function collectedPhoto(){
    campaign.flags.poolPhotoTaken=true;campaign.clues.push("C11");(campaign.notes??={}).C11=photoNote;
  }
  function rivalAfterSafe(place:Place){
    rival(place,9);clearYard();collectedPhoto();cash+=240000;
    Object.assign(campaign.flags,{ridgeEast:true,luanaFree:true,farofaFree:true,ridgeSafe:true,gondolaChase:true});
  }
  function policeAfterTerrace(place:Place,step:PoliceStep){
    police(place,step);clearYard();collectedPhoto();
    Object.assign(campaign.flags,{ridgeFront:true,tomeYielded:true,gondolaChase:true});
  }
  switch(id){
    case "visit:babilonia":
      route({x:1188.9,z:5002.2,name:"Morro da Babilônia"});at.yaw=1.60;campaign.minutes=199;break;
    case "visit:portao":
      route(mark(-29.5,32.3,"Alto da Coruja · entrada"));at.yaw=.18;
      Object.assign(campaign.flags,{ridgeFront:true,ridgeWarned:true,castVisit:true});campaign.minutes=199;break;
    case "visit:suite":
      route(mark(suiteMarks.camera.x,suiteMarks.camera.z,"Tomé’s upper house"));at.yaw=.80;
      Object.assign(campaign.flags,{ridgeFront:true,ridgeWarned:true,castVisit:true});campaign.minutes=199;break;
    case "visit:corujas":
      route(mark(-17.5,-3.6,"Alto da Coruja"));at.yaw=.48;
      Object.assign(campaign.flags,{ridgeFront:true,ridgeWarned:true,castVisit:true});campaign.minutes=199;break;
    case "visit:bondinho":
      policeAfterTerrace(terrace,PoliceStep.Assault);campaign.flags.cableVisit=true;campaign.minutes=218;break;
    case "dawn":at={...home};break;
    case "breakfast":case "lunch":
      atBreakfast(campaign);
      at={...campaign.lastPlace!,yaw:campaign.lastPlace!.yaw!};
      if(id==="lunch"){
        // Skip the ride but keep what Léo learned on the way to Nando's table.
        Object.assign(campaign.flags,{copaTableOnly:true,lunchCall:true,heardDogRide:true});
        campaign.steps.rideBeat=5;
        const notes=campaign.notes??={};
        notes["Tomé · ransom"]=ransomNote;
        notes["Alto da Coruja"]=compoundLocationNote;
      }
      break;
    case "crash":campaign.opening="crash";at={...openingKerb,yaw:0};campaign.bikePlace={x:at.x-2,z:at.z-1,yaw:1.5};break;
    case "leads":route(openingKerb);break;
    case "police":police(stationExit,PoliceStep.Report);break;
    case "police:search":police(interview,PoliceStep.Search);campaign.flags.goldGiven=true;break;
    case "police:deal":police(cell,PoliceStep.Deal);campaign.flags.policeDetained=true;campaign.clues.push("C7");break;
    case "police:listen1":police(firstPost,PoliceStep.ListenOne);break;
    case "police:listen2":police(secondPost,PoliceStep.ListenTwo);campaign.steps.policeTrust=1;break;
    case "police:phone":police(rally,PoliceStep.Phone);campaign.steps.policeTrust=2;break;
    case "police:report":police(rally,PoliceStep.ReportBack);campaign.steps.policeTrust=5;campaign.flags.policeWarned=true;break;
    case "police:follow":police({...helicopterDoor,z:helicopterDoor.z+3},PoliceStep.Convoy);break;
    case "police:cell":police(cell,PoliceStep.Cell);campaign.flags.policeDetained=true;break;
    case "march":police(marchStart,PoliceStep.Truck);break;
    case "police:choice":police(supportVan,PoliceStep.Choice);campaign.steps.policeTrust=5;break;
    case "police:convoy":police({...helicopterDoor,z:helicopterDoor.z+3},PoliceStep.Muster);break;
    case "police:morro":
      police(compoundGate,PoliceStep.Convoy);
      Object.assign(campaign.flags,{convoyRiding:true,ridgeCommitted:true,raidScanner:true,raidGunFree:true});
      campaign.steps.policeConvoyDistance=campaign.steps.raidRunFrom=820;break;
    case "police:raid":
      police(compoundGate,PoliceStep.Convoy);
      Object.assign(campaign.flags,{convoyRiding:true,raidGateStart:true,ridgeCommitted:true,raidScanner:true,convoyRadio:true,convoyGate:true});break;
    case "ending:police":case "ending:yacht":
      policeAfterTerrace(terrace,PoliceStep.Party);
      Object.assign(campaign.flags,{gondolaDone:true,policeCinematic:true});campaign.ending="police";break;
    case "rival":rival(aurelioBar,0);break;
    case "rival:envelope":rival(kitchen,1);arm();break;
    case "rival:radio":rival(radio,2);cash=1540;arm();break;
    case "rival:return":rival(lidoKerb,3);cash=1540;arm();break;
    case "rival:tickets":rival(printer,4);cash=3540;arm();break;
    case "rival:rescue":rival(tunnel,6);arm();campaign.steps.rescueUntil=95;break;
    case "police:yard":case "police:suite":case "police:boss":case "police:terrace":
      police(id==="police:yard"?landing:id==="police:boss"?bedroomMeet:bedroomEntry,PoliceStep.Assault);
      if(id==="police:suite")at.yaw=bedroomEntry.arrivalHeading;
      Object.assign(campaign.flags,{ridgeFront:true,gateCrushed:true,airYardClear:true});
      for(const key of compoundGuardKeys)campaign.steps[key]=0;
      campaign.steps.raidCheckpoint=id==="police:yard"?RaidStage.Landed:id==="police:terrace"?RaidStage.After:RaidStage.Door;
      if(id==="police:boss"||id==="police:terrace")collectedPhoto();
      if(id==="police:terrace"){clearYard();campaign.flags.tomeYielded=true;}
      break;
    case "rival:kennel":case "rival:yard":case "rival:boss":case "rival:annex":
      rival(id==="rival:boss"?bedroomMeet:id==="rival:annex"?poolDoor:kennel,9);
      Object.assign(campaign.flags,{ridgeCommitted:true,ridgeEast:true,farofaFree:id!=="rival:kennel"});
      if(id==="rival:boss"||id==="rival:annex"){clearYard();collectedPhoto();}
      break;
    case "rival:face":case "rival:decision":
      rival(bedroomMeet,9);clearYard();collectedPhoto();
      Object.assign(campaign.flags,{ridgeEast:true,luanaFree:true,farofaFree:true});
      campaign.steps.rival=id==="rival:face"?9:10;break;
    case "rival:suv":rival(tunnel,5);arm();break;
    case "rival:ledger":rival(aurelioBar,7);arm();break;
    case "rival:vans":rival(vans,8);campaign.flags.legitLedgerChosen=true;arm();break;
    case "rival:climb":case "rival:climb-half":case "rival:climb-top":{
      const stop=id==="rival:climb"?0:id==="rival:climb-half"?1:2,mark=rivalMap().marks[stop];
      rival(mark,9);at=mark;
      delete campaign.flags.rivalAssault;campaign.flags.rivalClimbing=true;campaign.steps.rivalClimbStop=stop;
      break;
    }
    case "assault":
      rival(rivalArrival,9);at.yaw=rivalArrival.yaw;break;
    case "ending:chair":
      rivalAfterSafe(tableArrival);at.yaw=Math.atan2(-1.3,.6);campaign.flags.gondolaDone=true;break;
    case "gang":route(plumaDoor,"gang");campaign.steps.gang=0;at={...plumaDoor,x:plumaDoor.x+3,z:plumaDoor.z+1.5,yaw:plumaDoor.arrivalHeading};campaign.bikePlace={x:plumaDoor.x+5,z:plumaDoor.z-2,yaw:0};break;
    case "gang:drive":case "gang:boca":case "gang:climb":{
      const point=id==="gang:drive"?0:id==="gang:boca"?2:3,p=drivePoints[point];
      route(p,"gang");arm();Object.assign(campaign.steps,{gang:id==="gang:climb"?3:2,gangLeg:point===0?1:point===2?3:5,gangCheckpoint:Math.min(point,2),gangCar:100});
      campaign.flags.gangBoca=id==="gang:climb";at={...p};campaign.bikePlace={x:plumaDoor.x+5,z:plumaDoor.z-2,yaw:0};campaign.minutes=170;break;
    }
    case "gang:vouch":case "gang:close":
      route(id==="gang:vouch"?quadraGate:casaGate,"gang");arm();campaign.steps.gang=id==="gang:vouch"?4:5;campaign.flags.gangBoca=true;
      at={...(id==="gang:vouch"?quadraGate:casaGate),yaw:0};campaign.bikePlace={x:plumaDoor.x+5,z:plumaDoor.z-2,yaw:0};campaign.minutes=360;break;
    // S3: G4, the bucket: the set-up (5.04) plays at once at 15:00, then the live window at Neblina's table.
    case "gang:bucket":
      route(casaGate,"gang");arm();campaign.steps.gang=G4.scene;campaign.flags.gangBoca=true;
      at={...casaGate,yaw:casaGate.arrivalHeading};campaign.bikePlace={x:plumaDoor.x+5,z:plumaDoor.z-2,yaw:0};campaign.minutes=BUCKET_AT;break;
    // G5 test starts on the water, at the quay and inside the garage.
    case "gang:boat":case "gang:escape":case "gang:harbour":case "gang:motorcycle":case "gang:garage":{
      const ride=id==="gang:boat",chase=id==="gang:escape",garage=id==="gang:garage";
      const place=ride?departure:chase?offshore:garage?garageInside:id==="gang:motorcycle"?marinaFoot:harbourStart;
      route(place,"gang");arm();
      campaign.steps.gang=ride?G5.ride:chase?G5.escape:G5.transfer;
      if(!ride&&!chase)campaign.steps.gangEscape=garage?TRANSFER.garage:id==="gang:motorcycle"?TRANSFER.quay:TRANSFER.harbour;
      campaign.flags.gangBoca=true;campaign.minutes=555;
      at={...place,yaw:0};break;
    }
    case "gang:roam":case "gang:baile":case "gang:batismo":{
      const place=id==="gang:roam"?quadraGate:id==="gang:baile"?gangBaileArrival:quadraCentre;
      route(place,"gang");arm();Object.assign(campaign.flags,{gangBoca:true,gangBaile:id==="gang:batismo"||undefined});
      if(!campaign.flags.gangBaile)delete campaign.flags.gangBaile;
      campaign.steps.gang=id==="gang:roam"?5:id==="gang:baile"?G6.golden:G6.batismo;
      at={...place,yaw:id==="gang:baile"?gangBaileArrival.yaw:0};
      campaign.bikePlace=id==="gang:baile"?quadraKerb:{x:plumaDoor.x+5,z:plumaDoor.z-2,yaw:0};
      if(id==="gang:roam")campaign.flags.gangRoam=true;
      campaign.minutes=id==="gang:roam"?420:id==="gang:baile"?CLOCK.golden-10:CLOCK.dawn;break;
    }
    case "gang:hospital":case "gang:convoy":{
      const convoy=id==="gang:convoy",place=convoy?convoyKerb:clinicExit;
      route(place,"gang");arm();
      Object.assign(campaign.flags,{gangBoca:true,gangBatismo:true,gangBandage:true});
      campaign.minutes=CLOCK.day2At14+60;campaign.steps.gang=convoy?G8.convoy:G6.hospital;
      if(convoy){campaign.flags.gangConvoy=true;campaign.flags.gangKerbSeen=true;campaign.steps.raidTank=100;}
      at={...place,yaw:clinicExit.yaw};break;
    }
    case "gang:gate":case "gang:assault":{
      route(compoundGate,"gang");arm();
      at=convoyArrival();
      const ammo=weapons.carbine.magazine;
      kit=[...kit.filter(item=>item?.id!=="carbine"),{id:"carbine",ammo,reserve:ammo*3}];
      Object.assign(campaign.flags,{gangConvoy:true,gangAlly:true,gangKerbSeen:true});
      campaign.minutes=CLOCK.day2At14+60;campaign.steps.gang=G8.gate;
      if(id==="gang:assault")prepareGangFinale(campaign);
      break;
    }
    case "gang:ending-kill":case "gang:ending-spare":
      route(compoundGate,"gang");
      campaign.ending=id==="gang:ending-kill"?"rival-kill":"rival-spare";
      campaign.steps.gang=G9.assault;
      campaign.flags.gangConvoy=true;
      break;
    case "dispatch":route(dudaStand,"money");break;
    case "money:delivery":route(dispatches[0].start,"money");Object.assign(campaign.steps,{moneyJob:1,parcelPhase:1,bellCloses:closingTime});campaign.clues.push("C10");break;
    case "money:collector":route(collector,"money");campaign.steps.moneyJob=2;break;
    case "money:envelope":route(till,"money");campaign.steps.moneyJob=3;campaign.flags.collectorEnvelope=true;break;
    case "money:pickup":route(vanStop,"money");campaign.steps.moneyJob=4;campaign.minutes=228;break;
    case "money:gold":route(jeweller,"money");campaign.steps.moneyJob=5;break;
    case "money:last-run":route(dudaStand,"money");cash=75040;campaign.steps.runsDone=3;campaign.clues.push("C10");break;
    case "buyback":case "legit:choice":route(compoundGate,"money");cash=100040;break;
    case "money:meeting":route(compoundGate,"money");cash=100040;campaign.flags.paymentMeeting=true;break;
    case "money:departure":route(compoundGate,"money");campaign.flags.ransomPaid=true;campaign.steps.fetchPhase=1;break;
    case "ending:fetch":
      route(fetchCorner,"money");Object.assign(campaign.flags,{ransomPaid:true,gondolaChase:true,gondolaDone:true});campaign.steps.fetchPhase=2;break;
    case "ridge":route({...compoundGate,z:compoundGate.z+11});campaign.flags.corujasPinned=true;break;
    case "courier":route(openingKerb);campaign.minutes=deadline-10;break;
    case "ending:courier":route(openingKerb);campaign.minutes=deadline;break;
    default:{
      const parcel=/^(dispatch|delivery):([2-6])$/.exec(id);
      if(parcel){
        const index=Number(parcel[2])-1,loaded=parcel[1]==="delivery";
        route(loaded?(dispatches[index]?.start??originalDrops[index]):dudaStand,"money");
        if(loaded&&index<dispatches.length)campaign.steps.parcelPhase=1;
        campaign.steps.runsDone=index;campaign.steps.moneyJob=loaded?1:0;campaign.clues.push("C10");
        cash=40+25000*Math.min(index,3);break;
      }
      const clue=leadPlaces.find(([n])=>id==="clue:"+n);
      if(clue){
        const [n,,place]=clue;route(place);campaign.steps.trackedClue=n;
        if(n===2)campaign.clues=[];
        if(n===5)campaign.clues.push("C4");
        if(n===9||n===11)campaign.clues.push("C6");
        if(n===9)campaign.minutes=750;
        break;
      }
      const ending=id.slice(5);
      if(id.startsWith("film:")&&Object.hasOwn(endingNames,ending)){
        route(openingKerb);campaign.ending=ending as Ending;break;
      }
      if(!id.startsWith("weapon:")&&!["cash","late"].includes(id))return;
      const existing=previous??{cash:40,campaign:{...campaign,lastPlace:at},kit:[]};
      if(id==="cash")return {...existing,cash:100040};
      if(id==="late"){
        const saved=typeof existing.campaign==="object"&&existing.campaign?existing.campaign:campaign;
        return {...existing,campaign:{...saved,minutes:deadline-8}};
      }
      const weapon=id.slice(7) as WeaponId;
      if(!Object.hasOwn(weapons,weapon))return;
      const ammo=weapons[weapon].magazine;
      kit=kit.filter(item=>item?.id!==weapon);
      return {...existing,kit:[...kit,{id:weapon,ammo,reserve:ammo*4}]};
    }
  }
  if((campaign.flags.rivalAssault||campaign.flags.policeAssault)&&Math.hypot(at.x-terrace.x,at.z-terrace.z)<45)
    campaign.bikePlace={x:compoundGate.x+2.4,z:compoundGate.z+4,yaw:0};
  if(!campaign.ending&&(campaign.flags.rivalClimbing||campaign.flags.rivalAssault))
    seedRivalRecovery(campaign,kit,cash,at);
  return {campaign:{...campaign,lastPlace:at},cash,kit};
}
