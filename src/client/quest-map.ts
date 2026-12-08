import {localizeMarkup,setUiText} from "./ui-text";
import {questGroups,questStage} from "../campaign/quest-outline";
import type {CampaignState} from "../campaign/types";
import type {PrologueCheckpoint} from "../story/checkpoint";
import {hasQuestEntry,testedChoices} from "./quest-replay";
import {playtest,qaActive,replayEnabled,replayQuest,restartPlaytest,travelAssist} from "./qa-console";
import {markOf,replyTo,report,retest,setMark,tally} from "./checklist";

export function drawQuestMap(panel:HTMLElement,state:CampaignState|undefined,cash:number,prologue:PrologueCheckpoint|undefined,objective?:string,note?:string){
  const current=questStage(state,cash,prologue?.scene);
  let count=()=>{};
  panel.replaceChildren();
  const line=(tag:string,value:string,parent:HTMLElement=panel)=>{
    const element=document.createElement(tag);setUiText(element, value);parent.append(element);return element;
  };
  const currentName=questGroups.flatMap(group=>group.rows).find(([id])=>id===current)?.[1];
  line("h3",objective??currentName??"Quest progression");
  if(playtest)line("p","Playtest · Space answers the phone, cuts to the next line, then does the marked step. V marks it working, Z marks it broken and opens its note.");
  else if(travelAssist)line("p","Exit your vehicle, then press Space to skip travel to the marked objective.");
  if(qaActive){
    const bar=document.createElement("p");bar.className="verify-bar";panel.append(bar);
    const total=line("b","",bar);
    count=()=>{const {ok,bad,open}=tally();setUiText(total, "Checklist · "+ok+" working · "+bad+" broken · "+open+" to check");};
    count();
    const copy=line("button","Copy report",bar) as HTMLButtonElement;copy.type="button";
    copy.onclick=()=>{
      // The text is also left selected on the page for a browser that refuses the clipboard.
      const text=bar.querySelector("textarea")??document.createElement("textarea");
      text.readOnly=true;text.rows=8;text.value=report();bar.append(text);text.select();
      void navigator.clipboard.writeText(text.value).then(()=>{setUiText(copy, "Copied · paste it to Claude");},()=>{setUiText(copy, "Press ⌘C · then paste it to Claude");});
    };
    const again=line("button",playtest?"Start again from the balcony":"Start a playtest from the balcony",bar) as HTMLButtonElement;again.type="button";
    again.onclick=restartPlaytest;
  }
  if(replayEnabled)line("p","Select a mission to replay. Visited missions restore your entry save. Other missions start with prepared gear and progress.");
  const choices={...state?.decisions};
  if(prologue?.homeArrival)choices["0.01"]=prologue.homeArrival==="tv-clean"?"Played after tidying":"Played with the apartment untidy";
  if(state?.flags.policeWarned)choices["police:choice"]="Warned Ícaro";
  if(state?.flags.policeFramed)choices["police:choice"]="Planted the parcel";
  if(state?.flags.rivalAssault)choices["rival:vans"]=state.flags.rivalSix?"Six allies":"Five allies";
  if(state?.flags.goldSold)choices["money:gold"]="Sold the gold";
  if(state?.flags.ridgeWarned)choices.ridge="Received Tomé’s warning";
  if(state?.flags.collectorPaid)choices["money:envelope"]="Paid";
  if(state?.flags.vanPaid)choices["money:pickup"]="Collected the payroll";
  if(state?.steps.runsDone)choices["money:delivery"]=state.steps.runsDone+" deliveries completed";
  for(const {name,rows} of questGroups){
    const section=document.createElement("details");
    section.open=rows.some(([id])=>id===current||id===note);
    panel.append(section);
    const closed=(name.startsWith("Ferraz")&&state?.flags.policeClosed)||(name.startsWith("Aurélio")&&state?.flags.rivalClosed);
    line("summary",name+(closed?" · Lead closed":section.open?" · Current":""),section);
    const list=document.createElement("ol");section.append(list);
    for(const [id,title,options] of rows){
      const item=document.createElement("li");list.append(item);
      const visited=hasQuestEntry(id);
      if(id===current)item.setAttribute("aria-current","step");
      if(replayEnabled){
        const button=document.createElement("button");setUiText(button, title);button.type="button";
        button.setAttribute("aria-label","Replay "+title);button.onclick=()=>replayQuest(id);item.append(button);
      }else line("strong",title,item);
      if(id===current||visited)line("small",id===current?"Current":"Visited",item);
      if(options)line("p",options,item);
      if(choices[id])line("b",(id.startsWith("film:")?"":"Selected · ")+choices[id],item);
      if(id.startsWith("clue:")&&state?.clues.includes("C"+id.slice(5)))line("b","Collected",item);
      if(replayEnabled||travelAssist){
        const previous=testedChoices(id).filter(value=>value!==choices[id]);
        if(previous.length)line("p","Previously tested · "+previous.join(" / "),item);
      }
      if(qaActive){
        const reply=replyTo(id),box=document.createElement("span");box.className="verify";item.append(box);
        const field=document.createElement("input");field.type="text";field.placeholder="What’s wrong?";
        field.setAttribute("aria-label","Note · "+title);
        // Marks repaint their own row: a redraw here would take the focus and the open report with it.
        const states=["ok","bad"] as const,buttons=states.map((state,i)=>{
          const button=line("button","✓✗"[i],box) as HTMLButtonElement;button.type="button";
          button.setAttribute("aria-label",["Working","Broken"][i]+" · "+title);
          button.onclick=()=>{setMark(id,markOf(id)?.state===state?undefined:state);paint();};
          return button;
        });
        const paint=()=>{
          const mark=markOf(id);
          if(mark)item.dataset.verify=retest(id)?"retest":mark.state;else delete item.dataset.verify;
          buttons.forEach((button,i)=>button.setAttribute("aria-pressed",String(mark?.state===states[i])));
          field.value=mark?.note??"";count();
        };
        field.onchange=()=>{setMark(id,field.value?markOf(id)?.state??"bad":markOf(id)?.state,field.value);paint();};
        box.append(field);paint();
        if(reply)line("p","Claude · "+reply.date.slice(0,10)+" · "+reply.note+(retest(id)?" · Play it again":""),item);
        if(id===note)queueMicrotask(()=>{item.scrollIntoView({block:"center"});field.focus();});
      }
    }
  }
  const extra=Object.entries(choices).filter(([id])=>!questGroups.some(group=>group.rows.some(([row])=>row===id)));
  if(extra.length){
    const section=document.createElement("details");panel.append(section);line("summary","Conversations and rides",section);
    for(const [id,value] of extra)line("p",(id==="meetingRide"?"First meeting":id.replace(/^call · /,""))+" · "+value,section);
  }
  localizeMarkup(panel);
}
