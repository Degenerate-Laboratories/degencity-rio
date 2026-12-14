import {setUiText,uiText} from "../ui-text";
const paths:Record<string,string>={
  messages:'<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.4-3A7.5 7.5 0 1 1 20 11.5Z"/><path d="M9 11.5h.01m3 0h.01m3 0h.01"/>',
  contacts:'<circle cx="12" cy="8" r="3"/><path d="M6 19v-1a6 6 0 0 1 12 0v1M3.5 5.5v13m17-13v13"/>',
  rota:'<path d="m5 19 13-5-7-2-2-7-4 14Z"/><path d="m14.5 5.5 3-2m1 6h3m-7 10.5 2 1.5"/>',
  races:'<path d="M4 21V3h16v12H4"/><path stroke="none" fill="currentColor" d="M4 3h4v4H4zm8 0h4v4h-4zM8 7h4v4H8zm8 0h4v4h-4zM4 11h4v4H4zm8 0h4v4h-4z"/>',
  map:'<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2Zm6-2v14m6-12v14"/>',
  sound:'<path d="M4 9h4l5-4v14l-5-4H4Zm12-1a6 6 0 0 1 0 8m2-10a9 9 0 0 1 0 12"/>',
  mute:'<path d="M4 9h4l5-4v14l-5-4H4Zm12 0 5 6m0-6-5 6"/>',
  weather:'<path d="M7 18a3.5 3.5 0 0 1-.7-7 5 5 0 0 1 9.7 1.3 3 3 0 1 1 1 5.7Zm8-14v2m4 1 1-1m0 4h2"/>',
  cheats:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-12-2 14"/>',
  back:'<path d="m15 5-7 7 7 7"/>',
  forward:'<path d="m10 6 6 6-6 6"/>',
  close:'<path d="m7 7 10 10m0-10L7 17"/>',
  send:'<path d="M12 19V5m-6 6 6-6 6 6"/>',
  pin:'<path d="M18 10c0 4-6 9-6 9s-6-5-6-9a6 6 0 1 1 12 0Z"/><circle cx="12" cy="10" r="1.5"/>',
  call:'<path d="M8 4 5 5c-1 6 7 14 13 14l2-4-4-2-2 2c-3-1-4-2-5-5l2-2-2-4Z"/>',
  notes:'<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h3"/>',
};
export const icon=(name:string)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
export function element<K extends keyof HTMLElementTagNameMap>(tag:K,className="",text?:string,localize=true){
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!==undefined){
    if(localize)setUiText(node,text);
    else{node.textContent=text;node.dataset.languageNeutral="";}
  }
  return node;
}
export function button(label:string,run:()=>void,className="",glyph?:string,iconOnly=false){
  const b=element("button",className);
  b.type="button";b.onclick=run;b.dataset.focus=label;
  if(glyph)b.innerHTML=icon(glyph);
  if(iconOnly){b.setAttribute("aria-label",uiText(label));b.title=uiText(label);}
  else b.append(uiText(label));
  return b;
}
