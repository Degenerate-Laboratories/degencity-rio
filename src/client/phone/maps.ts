import type {startCampaign} from "../../campaign/play";
import type {Place,Track} from "../../campaign/types";
import type {ControllerState} from "../../world/controller";
import {region} from "../../world/regional";
import {drawPhoneMap} from "../map";
import {button,element,icon} from "./dom";
import {metres} from "./inbox";
import "./maps.css";

type Campaign=ReturnType<typeof startCampaign>;
type Handset={expand():void;close():void};
// The handset and expanded Maps tab use the same actions. The two paid jobs
// retain independent campaign saves and share a single numbered pin.
export function buildMaps(host:HTMLElement,mission:Campaign,from:ControllerState,refresh:()=>void,phone?:Handset){
  const s=mission.ctx.state,available=mission.leadChoices(),waypoint=s.phone?.waypoint;
  const ready=s.opening==="routes"&&!s.flags.copaBreakfast&&!s.ending;
  const wantsDuda=s.flags.rivalClosed||s.flags.dudaPreferred&&!s.flags.moneyClosed;
  const paid=s.track==="money"||(s.track!=="rival"&&wantsDuda)?"money":"rival";
  const paths=[
    {id:"police",track:"police",title:"Go to the police",detail:"Ferraz · Posto 6"},
    {id:"paid",track:paid,title:"Paid work",detail:paid==="money"?"Duda · Farol do Lido":"Aurélio · Tabajaras"},
    {id:"gang",track:"gang",title:"Find Neblina",detail:"Pluma Dourada"},
  ] as const;
  const active=paths.findIndex(p=>p.track===s.track);
  const objective=mission.objective(),redirected=!!(waypoint||s.flags.corujasPinned||s.steps.trackedClue);
  const pins:(Place|undefined)[]=ready?paths.map((p,i)=>i===active&&!redirected?objective?.at:available.find(a=>a.track===p.track)?.at):[];
  const container=element("div","ph-leads");
  function select(track:Track){
    const item=available.find(a=>a.track===track);
    if(item){item.pick();refresh();}
  }
  if(phone){
    const atlas=element("div","ph-atlas"),expand=button("Open full map",phone.expand,"ph-expand","map");
    const map=element("canvas");
    map.width=640;map.height=matchMedia("(max-height: 560px)").matches?175:262;
    const manual=waypoint??(redirected?objective?.at:undefined),target=manual??pins[active];
    const hit=drawPhoneMap(map,from,pins,active,target?region.route(from,target):[],manual);
    map.onclick=e=>{
      const index=hit(e);
      if(index!==undefined)select(paths[index].track);else phone.expand();
    };
    atlas.append(map,expand);container.append(atlas);
  }
  if(ready){
    const help=element("div","ph-lead-help");
    help.append(element("strong","","Nando’s leads"),element("span","",available.length?"Switch anytime. Your progress is saved.":"Finish this scene to switch leads."));
    container.append(help);
    paths.forEach(({id,track,title,detail},i)=>{
      const b=button(title,()=>select(track),"ph-lead");
      b.dataset.path=id;
      const closed=id==="paid"?s.flags.rivalClosed&&s.flags.moneyClosed:s.flags[track+"Closed"];
      const number=element("span","ph-pin",String(i+1),false);
      const name=element("span","ph-lead-text");
      const both=id==="paid"&&active!==i&&!s.flags.rivalClosed&&!s.flags.moneyClosed;
      name.append(element("strong","",title),element("span","",closed?"Closed":both?"Aurélio or Duda":detail));
      b.replaceChildren(number,name);
      b.disabled=!available.some(a=>a.track===track);
      b.setAttribute("aria-pressed",String(i===active));
      if(i===active)b.insertAdjacentHTML("beforeend",icon("rota"));
      container.append(b);
      if(id==="paid"&&active===i){
        const jobs=element("div","ph-employers");
        for(const [job,label] of [["rival","Aurélio"],["money","Duda"]] as const){
          const chip=button(label,()=>select(job));
          chip.dataset.job=job;chip.disabled=!available.some(a=>a.track===job);
          chip.setAttribute("aria-pressed",String(s.track===job));jobs.append(chip);
        }
        container.append(jobs);
      }
    });
  }
  if(phone){
    const guidance=element("div","ph-guidance");
    guidance.setAttribute("role","status");
    const dest=waypoint??objective?.at;
    if(dest&&(active>=0||!ready||redirected)){
      guidance.append(element("b","",waypoint?.name??objective?.label),element("span","",metres(from,dest)+" m"));
    }else guidance.append(element("span","","Tap a lead and follow the gold line."));
    container.append(guidance,button("Back to Rio",phone.close,"ph-primary","rota"));
  }
  host.replaceChildren(container);
}
