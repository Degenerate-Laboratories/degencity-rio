import {deadline} from "../../campaign/save";
import {evidenceNotes} from "../../campaign/clues";
import {endingNames,questGroups,questStage} from "../../campaign/quest-outline";
import type {CampaignState,Ending,Place} from "../../campaign/types";
import {reais} from "../money";
import {button,element} from "./dom";
import {metres} from "./inbox";
import {setUiText,uiText} from "../ui-text";

const leadGroups={police:3,rival:4,money:5,gang:6};
const evidenceCount=Object.keys(evidenceNotes).length;
type Action={label:string;pick():void};
type Rota={
  state:CampaignState; cash:number; from:Pick<Place,"x"|"z">; objective?:{label:string;at:Place}; waypoint?:Place; deadlineActive:boolean;
  clues:{id:number;label:string;at:Place}[]; endings:Ending[]; actions:Action[];
  navigate(at:Place,name?:string):void; clear():void; track(id?:number):void; openMap():void;
};
export function refreshRota(container:ParentNode,minutes:number,from:Pick<Place,"x"|"z">,objective?:Place){
  const remain=Math.max(0,Math.ceil(deadline-minutes)),timer=container.querySelector<HTMLElement>(".ph-deadline");
  if(timer)setUiText(timer,uiText("{0}h {1}m left",Math.floor(remain/60),String(remain%60).padStart(2,"0")));
  const distance=container.querySelector<HTMLElement>(".ph-objective-distance");
  if(distance&&objective)distance.textContent=metres(from,objective)+" m";
}
export function buildRota(scroll:HTMLElement,h:Rota){
  const {state:s,cash,objective,waypoint}=h,stage=questStage(s,cash);
  const hero=element("div","ph-rota-hero");
  const objectiveCard=element("div","ph-objective"),row=element("div","ph-objective-row");
  row.append(element("small","","CURRENT OBJECTIVE"),element("span","ph-objective-distance"));
  objectiveCard.append(row,element("strong","",objective?.label??"Check your messages for the next move"));
  const nav=element("div","ph-actions");
  if(objective&&(s.track||s.opening!=="routes"||s.flags.corujasPinned||s.steps.trackedClue))nav.append(button("Navigate",()=>h.navigate(objective.at),"ph-primary","pin"));
  nav.append(button("Open Maps",h.openMap,"ph-soft","map"));
  objectiveCard.append(nav);hero.append(objectiveCard);scroll.append(hero);
  if(waypoint){
    const line=element("div","ph-route-line");
    line.append(element("span","",waypoint.name),button("Cancel waypoint",h.clear,"ph-soft"));scroll.append(line);
  }
  if(h.deadlineActive){
    const stats=element("div","ph-stats"),timer=element("div"),wallet=element("div");
    timer.append(element("small","","DUE 22:00 · DAY 2"),element("strong","ph-deadline"));
    const progress=element("progress");progress.max=100000;progress.value=Math.max(0,Math.min(cash,100000));progress.setAttribute("aria-label",uiText("Ransom savings"));
    wallet.append(element("small","","RANSOM · R$ 100.000"),element("strong","",reais(cash)),progress);
    stats.append(timer,wallet);scroll.append(stats);
  }
  refreshRota(scroll,s.minutes,h.from,objective?.at);

  if(h.actions.length){
    const actions=element("div","ph-rota-actions");
    for(const a of h.actions)actions.append(button(a.label,a.pick,"ph-soft"));
    scroll.append(actions);
  }
  const group=questGroups[s.track?leadGroups[s.track]:1],timeline=element("ol","ph-timeline");
  scroll.append(element("h3","ph-section",group.name));
  const at=group.rows.findIndex(([id])=>id===stage);
  const routeStage=at>=0?stage:questStage({...s,steps:{...s.steps,trackedClue:0},flags:{...s.flags,corujasPinned:false}},cash);
  const routeIndex=group.rows.findIndex(([id])=>id===routeStage);
  const currentGroup=questGroups.find(g=>g.rows.some(([id])=>id===stage));
  if(at<0&&currentGroup){
    const title=currentGroup.rows.find(([id])=>id===stage)![1],current=element("li","",title);
    current.dataset.status="current";current.setAttribute("aria-current","step");timeline.append(current);
  }
  const moneyDone:Record<string,boolean|undefined>={
    dispatch:!!s.steps.runsDone||s.steps.moneyJob===1,"money:delivery":(s.steps.runsDone??0)>0,
    "money:collector":s.flags.collectorEnvelope,"money:envelope":s.flags.collectorPaid,"money:pickup":s.flags.vanPaid,
    "money:gold":s.flags.goldSold||s.flags.goldGiven,buyback:s.flags.paymentMeeting||s.flags.ransomPaid,
  };
  for(let i=2;i<=4;i++){
    moneyDone["dispatch:"+i]=(s.steps.runsDone??0)>=i||(s.steps.runsDone??0)===i-1&&s.steps.moneyJob===1;
    moneyDone["delivery:"+i]=(s.steps.runsDone??0)>=i;
  }
  for(const [i,[id,title]] of group.rows.entries()){
    const choice=s.decisions?.[id],done=!!choice||(s.track==="money"?!!moneyDone[id]:routeIndex>=0&&i<routeIndex);
    const label=id==="rival:decision"&&id!==stage&&!done?"Make the final choice":title;
    const item=element("li","",label);
    item.dataset.status=id===stage?"current":done?"done":"upcoming";
    if(id===stage)item.setAttribute("aria-current","step");
    if(choice)item.append(element("small","",choice));
    timeline.append(item);
  }
  scroll.append(timeline);
  const found=s.clues.filter(id=>Object.hasOwn(evidenceNotes,id));
  scroll.append(element("h3","ph-section","Evidence · "+new Set(found).size+"/"+evidenceCount));
  const evidence=element("div","ph-evidence");
  for(const clue of h.clues){
    const active=s.steps.trackedClue===clue.id;
    const b=button(clue.label,()=>h.track(active?undefined:clue.id),"ph-soft","pin");
    b.setAttribute("aria-pressed",String(active));evidence.append(b);
  }
  for(const id of new Set(found)){
    const detail=element("details");
    detail.append(element("summary","",id+" · Found"),element("p","",s.notes?.[id]??evidenceNotes[id]));evidence.append(detail);
  }
  scroll.append(evidence,element("h3","ph-section","Endings seen · "+h.endings.length+"/"+Object.keys(endingNames).length));
  if(h.endings.length){
    const endings=element("ul","ph-endings");
    for(const ending of h.endings)endings.append(element("li","",endingNames[ending]));
    scroll.append(endings);
  }
}
