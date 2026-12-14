import type {startCampaign} from "../../campaign/play";
import type {Place,Track} from "../../campaign/types";
import type {ControllerState} from "../../world/controller";
import {region} from "../../world/regional";
import {drawPhoneMap} from "../map";
import {button,element,icon} from "./dom";
import type {QuestList} from "../side-quests";
import {gameLocale} from "../locale";
import {metres} from "./inbox";
import "./maps.css";

type Campaign=ReturnType<typeof startCampaign>;
// Word onsets measured against the three recorded takes. Only the preview changes.
// Nothing in this walkthrough calls a mission action or writes a waypoint.
export function mapsCue(id:string,seconds:number){
  switch(id){
    case "5.32.06":
      return seconds<2.06?undefined:seconds<3.82?"intro":seconds<4.76?"police":seconds<5.59?"paid":"gang";
    case "5.32.07":
      return seconds<1.35?"tap":seconds<2.68?"route":"radar";
    case "5.32.08":
      return seconds<1.37?"radar":seconds<2.24?"change":seconds<3.62?"switch":"saved";
  }
}
export type MapsCue=NonNullable<ReturnType<typeof mapsCue>>;
export type MapExtras=QuestList&{airfields:Place[]};
type Handset={expand():void;close():void;cue?:MapsCue};
// The handset and expanded Maps tab use the same actions. Independent
// earnings has no fixed destination until Léo arranges a handoff.
export function buildMaps(host:HTMLElement,mission:Campaign,from:ControllerState,refresh:()=>void,phone?:Handset,extra?:MapExtras,pin?:(place:Place)=>void){
  const s=mission.ctx.state,available=mission.leadChoices(),waypoint=s.phone?.waypoint;
  const cue=phone?.cue;
  const ready=!!cue||s.opening==="routes"&&!s.flags.copaBreakfast&&!s.ending;
  const paths=[
    {id:"police",track:"police",title:"Go to the police",detail:"Ferraz · Posto 6"},
    {id:"rival",track:"rival",title:"Talk to Aurélio",detail:"Aurélio · Tabajaras"},
    {id:"money",track:"money",title:"Earn your own money",detail:"Street races"},
    {id:"gang",track:"gang",title:"Find Neblina",detail:"Pluma Dourada"},
  ] as const;
  const active=paths.findIndex(p=>p.track===s.track);
  const objective=mission.objective(),redirected=!!(waypoint||s.flags.corujasPinned||s.steps.trackedClue);
  const preview=cue==="police"||cue==="switch"?0:cue==="gang"?3:cue==="intro"||cue==="saved"?-1:1;
  const selected=cue?preview:active;
  const trace=cue==="route"||cue==="radar"||cue==="change"||cue==="switch";
  const pins:(Place|undefined)[]=cue?paths.map(p=>mission.firstContacts[p.track]):ready?paths.map((p,i)=>i===active&&!redirected?objective?.at:available.find(a=>a.track===p.track)?.at):[];
  const container=element("div","ph-leads");
  let demoRoute:ReturnType<typeof region.route>|undefined;
  function select(track:Track){
    const item=available.find(a=>a.track===track);
    if(item){item.pick();refresh();}
  }
  if(phone){
    const atlas=element("div","ph-atlas"),expand=button("Open full map",phone.expand,"ph-expand","map");
    const map=element("canvas");
    map.width=640;map.height=matchMedia("(max-height: 560px)").matches?175:262;
    const manual=cue?undefined:extra?.active??waypoint??(redirected?objective?.at:undefined);
    const target=manual??pins[selected],route=target&&(!cue||trace)?region.route(from,target):[];
    if(trace)demoRoute=route;
    const hit=drawPhoneMap(map,from,pins,selected,route,manual);
    map.onclick=e=>{
      const index=hit(e);
      if(index!==undefined)select(paths[index].track);else phone.expand();
    };
    atlas.append(map,expand);container.append(atlas);
  }
  if(ready){
    const help=element("div","ph-lead-help");
    help.append(element("strong","","Nando’s leads"),element("span","",cue||available.length?"Switch anytime. Your progress is saved.":"Finish this scene to switch leads."));
    container.append(help);
    paths.forEach(({id,track,title,detail},i)=>{
      const b=button(title,()=>select(track),"ph-lead");
      b.dataset.path=id;
      const closed=s.flags[track+"Closed"];
      const number=element("span","ph-pin",String(i+1),false);
      const name=element("span","ph-lead-text");
      name.append(element("strong","",title),element("span","",closed?"Closed":detail));
      b.replaceChildren(number,name);
      b.disabled=!cue&&!available.some(a=>a.track===track);
      if(cue&&i===selected)b.dataset.highlight=cue;
      b.setAttribute("aria-pressed",String(i===active));
      if(i===active)b.insertAdjacentHTML("beforeend",icon("rota"));
      container.append(b);
    });
  }
  if(phone){
    const guidance=element("div","ph-guidance");
    guidance.setAttribute("role","status");
    const dest=extra?.active??waypoint??objective?.at;
    if(cue){
      const text=cue==="saved"?"Your turn. Choose a lead or come back later.":trace?"Follow the gold line on the radar.":"Tap a lead and follow the gold line.";
      guidance.append(element("b","",text));
    }else if(extra?.active)guidance.append(element("b","",extra.active.name),element("span","",metres(from,extra.active)+" m"));
    else if(dest&&(active>=0||!ready||redirected)){
      guidance.append(element("b","",waypoint?.name??objective?.label),element("span","",metres(from,dest)+" m"));
    }else if(s.track==="money")guidance.append(element("span","","Raise R$ 100,000 however you like. Street race prizes are marked on the map."));
    else if(ready)guidance.append(element("span","","Tap a lead and follow the gold line."));
    container.append(guidance);
    if(!cue)container.append(button("Back to Rio",phone.close,"ph-primary","rota"));
  }
  if(extra&&pin&&!cue){
    const pt=gameLocale()==="pt-BR",list=element("section","ph-side"),count=extra.items.filter(j=>j.paid).length;
    const intro=element("div","ph-lead-help");
    intro.append(element("strong","",(pt?"Missões secundárias":"Side quests")+" · "+count+"/"+extra.items.length),
      element("span","",pt?"Marque uma área. Procure o ! turquesa e fale com a pessoa usando F.":"Pin an area. Look for the turquoise ! and press F to talk."));
    list.append(intro);
    const add=(id:string,title:string,detail:string,place:Place,found:boolean,paid=false)=>{
      const marked=waypoint?.x===place.x&&waypoint.z===place.z;
      const label=paid?(pt?"Pago":"Paid"):marked?(pt?"Remover":"Unpin"):found?(pt?"Marcar":"Pin"):(pt?"Buscar":"Search");
      const row=button(title,()=>{pin(place);refresh();},"ph-lead");
      row.dataset.stop=id;row.disabled=paid||!!extra.active;
      row.setAttribute("aria-pressed",String(marked));
      const body=element("span","ph-lead-text");
      body.append(element("strong","",title),element("span","",detail));
      row.replaceChildren(element("span","ph-pin",paid?"✓":found?"!":"?",false),body,element("small","",label));
      list.append(row);
    };
    if(extra.active){
      list.append(button(pt?"Abandonar missão secundária":"Abandon side quest",()=>{extra.cancel();refresh();},"ph-soft"));
    }
    for(const j of extra.items)add(j.id,j.name,j.detail,j.place,j.found,j.paid);
    list.append(element("strong","",pt?"Aviação":"Aircraft"));
    extra.airfields.forEach((at,i)=>add("air-"+i,at.name,i===2?(pt?"Avião comercial":"Airliner"):(pt?"Jato":"Jet"),at,true));
    container.append(list);
  }
  host.replaceChildren(container);
  return demoRoute;
}
