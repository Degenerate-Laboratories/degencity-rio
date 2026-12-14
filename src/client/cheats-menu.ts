import {setUiText,uiText} from "./ui-text";
import {cheatGroups} from "./cheats";
import {forgetModes,godMode,modeNames,playtest,qaActive,rememberedModes,renderCodeHistory,replayEnabled,resumeSavedCheats,runCode,travelAssist} from "./qa-console";
import "./cheat-history.css";

export function installCheatsMenu(panel:HTMLElement,resume:()=>void){
  const form=panel.querySelector<HTMLFormElement>("#cheat-form")!,field=form.querySelector("input")!;
  const status=panel.querySelector("#cheat-status")!,groups=panel.querySelector("#cheat-groups")!;
  const modes=panel.querySelector("#cheat-modes")!,leave=panel.querySelector<HTMLButtonElement>("#leave-cheats")!;
  const saved=document.createElement("div"),labels=document.createElement("span");
  const restore=document.createElement("button"),forget=document.createElement("button");
  saved.id="saved-cheat-modes";
  setUiText(restore,"Resume saved cheats");setUiText(forget,"Forget modes");
  restore.onclick=()=>void use();
  forget.onclick=()=>{forgetModes();refresh();field.focus();};
  saved.append(labels,restore,forget);
  const history=document.createElement("section");history.id="cheat-history";
  groups.before(saved,history);
  let running=false;
  async function use(code?:string){
    if(running)return;
    running=true;status.textContent="";
    try{
      if(code===undefined?resumeSavedCheats():await runCode(code)){field.value="";refresh();resume();return;}
      setUiText(status, "Code not recognized.");
    }catch(error){
      setUiText(status, error instanceof Error&&error.message.startsWith("Press Play")?error.message:"Cheats require HTTPS or localhost and browser storage.");
    }finally{running=false;}
  }
  form.onsubmit=event=>{event.preventDefault();void use(field.value);};
  leave.onclick=()=>void use("back0");
  for(const group of cheatGroups){
    const items=group.items.filter(item=>item.code!=="back0");
    if(!items.length)continue;
    const section=document.createElement("section"),heading=document.createElement("h3"),buttons=document.createElement("div");
    setUiText(heading, group.name);section.append(heading);
    if(group.about){const about=document.createElement("p");setUiText(about, group.about);section.append(about);}
    buttons.className="cheat-buttons";
    for(const {code,label} of items){
      const button=document.createElement("button"),tag=document.createElement("kbd");
      button.type="button";button.dataset.code=code;tag.textContent=code;
      setUiText(button,label);button.append(tag);button.onclick=()=>void use(code);buttons.append(button);
    }
    section.append(buttons);groups.append(section);
  }
  function refresh(){
    modes.replaceChildren();
    for(const [label,on] of [["Test save",qaActive],[modeNames.travel,travelAssist],[modeNames.replay,replayEnabled],[modeNames.playtest,playtest],[modeNames.god,godMode]] as const){
      const row=document.createElement("li"),value=document.createElement("strong");
      setUiText(row,label);setUiText(value,on?"On":"Off");value.classList.toggle("on",on);row.append(value);modes.append(row);
    }
    leave.disabled=!qaActive;
    const remembered=rememberedModes();
    const enabled=(Object.keys(modeNames) as (keyof typeof modeNames)[]).filter(k=>remembered[k]);
    saved.hidden=qaActive||!enabled.length;
    if(!saved.hidden)labels.textContent=[uiText("Saved cheats"),...enabled.map(k=>uiText(modeNames[k]))].join(" · ");
    renderCodeHistory(history,use);
  }
  return ()=>{status.textContent="";refresh();};
}
