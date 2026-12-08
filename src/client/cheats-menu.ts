import {setUiText} from "./ui-text";
import {cheatGroups} from "./cheats";
import {godMode,playtest,qaActive,replayEnabled,runCode,travelAssist} from "./qa-console";

export function installCheatsMenu(panel:HTMLElement,resume:()=>void){
  const form=panel.querySelector<HTMLFormElement>("#cheat-form")!,field=form.querySelector("input")!;
  const status=panel.querySelector("#cheat-status")!,groups=panel.querySelector("#cheat-groups")!;
  const modes=panel.querySelector("#cheat-modes")!,leave=panel.querySelector<HTMLButtonElement>("#leave-cheats")!;
  let running=false;
  async function use(code:string){
    if(running)return;
    running=true;status.textContent="";
    try{
      if(await runCode(code)){refresh();resume();return;}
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
    for(const [label,on] of [["Test save",qaActive],["Fast travel",travelAssist],["Quest replay",replayEnabled],["Playtest",playtest],["God mode",godMode]] as const){
      const row=document.createElement("li"),value=document.createElement("strong");
      setUiText(row,label);setUiText(value,on?"On":"Off");value.classList.toggle("on",on);row.append(value);modes.append(row);
    }
    leave.disabled=!qaActive;
  }
  return ()=>{status.textContent="";refresh();};
}
