import {localizeMarkup,setUiText} from "../client/ui-text";
import {castCard} from "./cast-cards";

/** The call stays on screen while Léo drives. Only the response choices open his phone. */
export function callPanel(answer:()=>void,decline:()=>void) {
  const panel=document.createElement("aside"),icon=document.createElement("span"),copy=document.createElement("div");
  const status=document.createElement("small"),caller=document.createElement("strong"),title=document.createElement("em"),buttons=document.createElement("div");
  panel.className="campaign-call";panel.hidden=true;panel.setAttribute("aria-label","Phone call");
  copy.setAttribute("role","status");copy.setAttribute("aria-live","polite");
  icon.className="call-icon";icon.setAttribute("aria-hidden","true");icon.textContent="☎";
  copy.append(status,caller,title);panel.append(icon,copy,buttons);
  const pick=document.createElement("button"),dismiss=document.createElement("button");
  pick.type=dismiss.type="button";setUiText(pick, "Answer · P");setUiText(dismiss, "Decline · J");
  pick.onclick=answer;dismiss.onclick=decline;buttons.className="call-actions";buttons.append(pick,dismiss);
  const toasts=document.getElementById("toasts");
  if(toasts)toasts.before(panel);else (document.getElementById("hud")??document.body).append(panel);
  localizeMarkup(panel);
  return {
    show(name:string,phase:"ringing"|"connected",voiceMessage=false){
      panel.hidden=false;panel.dataset.phase=phase;
      setUiText(status, phase==="ringing"?"Incoming call":voiceMessage?"Voice message":"On the phone");
      const card=castCard(name);
      setUiText(caller, card.name);setUiText(title, card.title);title.hidden=!card.title;buttons.hidden=phase==="connected";
      icon.textContent=card.face?"":"☎";icon.style.backgroundImage=card.face?`url("${card.face}")`:"";icon.classList.toggle("face",!!card.face);
    },
    hide(){panel.hidden=true;delete panel.dataset.phase;},
    dispose(){panel.remove();}
  };
}
