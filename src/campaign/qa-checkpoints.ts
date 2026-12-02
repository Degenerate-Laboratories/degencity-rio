import {dawn, deadline, freshCampaign, posto} from "./save";
import {aurelioBar} from "./rival";
import {compoundGate, eastGate} from "./coruja-set";
import {dudaStand, openingKerb} from "./clues";
import {marchStart, stationExit} from "./police-places";
import {weapons, type WeaponId} from "../gyms/combat/weapons";

export const qaScenes=["0.01","0.02","0.03","0.04","0.05","0.06","0.07","0.08"] as const;
export function qaCheckpoint(id:string,previous?:Record<string,unknown>){
  const campaign=freshCampaign();
  let cash=40,at={...dawn},kit=Array.isArray(previous?.kit)?previous.kit:[];
  const route=()=>{campaign.opening="routes";campaign.flags.nandoRang=true;at={...posto,yaw:0};};
  switch(id){
    case "dawn":break;
    case "crash":campaign.opening="crash";at={...openingKerb,yaw:0};break;
    case "leads":route();break;
    case "police":route();campaign.track="police";at={...stationExit,yaw:0};break;
    case "march":route();campaign.track="police";campaign.steps.policeStep=4;at={...marchStart,yaw:0};break;
    case "rival":route();campaign.track="rival";at={...aurelioBar,yaw:0};break;
    case "assault":route();campaign.track="rival";campaign.flags.rivalAssault=true;campaign.steps.rival=9;at={...eastGate,yaw:-Math.PI/2};break;
    case "dispatch":route();campaign.track="money";at={...dudaStand,yaw:0};break;
    case "buyback":route();campaign.track="money";cash=100040;at={...compoundGate,yaw:0};break;
    case "ridge":route();at={...compoundGate,z:compoundGate.z+11,yaw:0};break;
    case "courier":route();campaign.minutes=deadline-10;break;
    default:{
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
  return {campaign:{...campaign,lastPlace:at},cash,kit};
}
