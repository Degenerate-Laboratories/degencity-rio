import {localizeMarkup,setUiText} from "../client/ui-text";
import "./menu.css";
export interface MenuItem {label:string;note?:string;confirmWithF?:boolean;pick():void}
export function campaignMenu(onClose:()=>void,onBack:()=>void) {
  const panel=document.createElement("dialog");
  panel.className="campaign-phone";
  const title=document.createElement("h2"),body=document.createElement("div"),back=document.createElement("button");
  title.id="campaign-menu-title";panel.setAttribute("aria-labelledby",title.id);
  const dismiss=()=>{panel.close();onBack();};
  setUiText(back, "Back to Rio");back.onclick=dismiss;
  panel.append(title,body,back);document.body.append(panel);
  let required=false;
  panel.addEventListener("cancel",e=>{e.preventDefault();if(!required)dismiss();});
  // The previous line and clips use Space. Only a click or Enter confirms a story choice.
  panel.addEventListener("keydown",e=>{if(required&&e.code==="Space")e.preventDefault();});
  panel.addEventListener("close",onClose);
  return {dispose(){panel.removeEventListener("close",onClose);panel.remove();},get open(){return panel.open;},close(){if(panel.open)panel.close();},
    show(name:string,items:MenuItem[],description?:string,mustChoose=false){
      required=mustChoose;back.hidden=required;
      setUiText(title, name);body.replaceChildren();
      if(description){const p=document.createElement("p");setUiText(p, description);body.append(p);}
      for(const item of items){
        const b=document.createElement("button");setUiText(b, item.label);
        if(item.note){const small=document.createElement("small");setUiText(small, item.note);b.append(small);}
        if(item.confirmWithF){
          b.setAttribute("aria-keyshortcuts","F Enter");
          b.onkeydown=e=>{
            if(e.code==="Space"){e.preventDefault();return;}
            if(e.code!=="KeyF"||e.altKey||e.metaKey||e.ctrlKey)return;
            e.preventDefault();e.stopPropagation();
            if(!e.repeat)b.click();
          };
        }
        // A menu that reopens on a pick (Valmir's van) would take the second click of a double-click as a second pick.
        b.onclick=e=>{if(e.detail<2)item.pick();};body.append(b);
      }
      localizeMarkup(panel);
      if(document.pointerLockElement)document.exitPointerLock();
      if(!panel.open)panel.showModal();
      (body.querySelector("button")??back).focus();
    }};
}
