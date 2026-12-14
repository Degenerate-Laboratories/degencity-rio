import {setUiText} from "./ui-text";

// The HUD is hidden in films, and the route choice is a modal dialog. A
// non-interactive popover keeps the receipt visible without stealing focus.
const badge=document.createElement("div");
badge.id="save-receipt";badge.hidden=true;badge.setAttribute("role","status");
if(typeof badge.showPopover==="function")badge.popover="manual";
document.body.append(badge);
let timer=0;
export function clearReceipt(){
  clearTimeout(timer);
  if(badge.popover&&badge.matches(":popover-open"))badge.hidePopover();
  badge.hidden=true;
}
export function showReceipt(message:string){
  clearReceipt();
  const error=message==="Save failed"||message==="This browser refused the save";
  badge.toggleAttribute("data-error",error);
  badge.innerHTML=`<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="16" cy="16" r="13" opacity=".22"/>
    <circle cx="16" cy="16" r="13" class="save-ring" pathLength="100"/>
    <path d="${error?"M16 9v8 M16 22v.2":"M9.5 16l4 4 9-9"}" class="save-tick" pathLength="100"/>
    </svg><span></span>`;
  setUiText(badge.querySelector("span")!,message);
  // Let the same input finish opening or closing any menus first.
  timer=window.setTimeout(()=>{
    const radar=document.getElementById("radar");
    badge.toggleAttribute("data-nav",!document.querySelector("dialog[open]")&&!!radar?.getClientRects().length);
    badge.hidden=false;
    if(badge.popover)badge.showPopover();
    timer=window.setTimeout(clearReceipt,2500);
  },0);
}
