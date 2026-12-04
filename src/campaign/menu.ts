import "./menu.css";
export interface MenuItem {label:string;note?:string;pick():void}
export function campaignMenu(onClose:()=>void) {
  const panel=document.createElement("dialog");
  panel.className="campaign-phone"; panel.setAttribute("aria-label","Léo’s phone");
  const title=document.createElement("h2"),body=document.createElement("div"),back=document.createElement("button");
  back.textContent="Back to Rio";back.onclick=()=>panel.close();
  panel.append(title,body,back);document.body.append(panel);
  let required=false;
  panel.addEventListener("cancel",e=>{if(required)e.preventDefault();});
  // The previous line and clips use Space. Only a click or Enter confirms a story choice.
  panel.addEventListener("keydown",e=>{if(required&&e.code==="Space")e.preventDefault();});
  panel.addEventListener("close",onClose);
  return {dispose(){panel.removeEventListener("close",onClose);panel.remove();},get open(){return panel.open;},close(){if(panel.open)panel.close();},
    show(name:string,items:MenuItem[],description?:string,mustChoose=false){
      required=mustChoose;back.hidden=required;
      title.textContent=name;body.replaceChildren();
      if(description){const p=document.createElement("p");p.textContent=description;body.append(p);}
      for(const item of items){
        const b=document.createElement("button");b.textContent=item.label;
        if(item.note){const small=document.createElement("small");small.textContent=item.note;b.append(small);}
        b.onclick=item.pick;body.append(b);
      }
      if(document.pointerLockElement)document.exitPointerLock();
      if(!panel.open)panel.showModal();
      (body.querySelector("button")??back).focus();
    }};
}
