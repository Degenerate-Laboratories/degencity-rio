import {localizeMarkup,setUiText} from "./ui-text";
import {onLocaleChange} from "./locale";
import type * as T from "three/webgpu";
import {defaultVolumes,isChannel,safeVolumes,setVolumes,type Channel} from "./audio-mix";
import {advancedWater,copaLab,quality,rendererChoice,setAdvancedWater,setQuality,setRendererChoice,type Preset,type RendererChoice} from "./settings";

// In-game graphics panel: live quality knobs for experimenting, kept in this browser. It stays open over the running
// game (no pause) so each change is seen at once, with a frame-time readout. Opened from the HUD button or G.
type Post = {setScale(s:number):void;setAO(on:boolean):void;setBloomPasses(on:boolean):void;taau:{frameWeight:{value:number}}};
const KEY="rio-graphics";
const defaults={pixelRatio:1.5,scale:1,taa:.06,ao:true,bloom:true,people:24,range:38,forestReach:1500,aniso:false,shadows:true,adaptive:false,performance:false,...defaultVolumes};
type Settings=typeof defaults;
const presets = {
  low: {...defaults,pixelRatio:.75,scale:.65,ao:false,bloom:false,shadows:false,people:4,range:20,forestReach:650},
  medium: {...defaults,pixelRatio:1,scale:.85,ao:false,people:12,range:28,forestReach:1000},
  high: defaults,
};

const cores=navigator.hardwareConcurrency;
const memory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
const recommended:Preset=!cores||cores<=4||(memory!==undefined&&memory<=4)?"low":
  cores>=12&&memory!==undefined&&memory>=8?"high":"medium";
const presetNames={low:"Low",medium:"Medium",high:"High"};
let livePreset:((preset:Preset)=>void)|undefined;
function readGraphics():Partial<Settings>{
  try{return JSON.parse(localStorage.getItem(KEY)??"{}")??{};}catch{return {};}
}
function load():Settings{
  const saved=readGraphics(),performance=saved.performance===true;
  if(copaLab)return {...presets.low,...safeVolumes(saved),performance};
  // The chosen preset, then the knobs changed in the panel on top of it.
  return {...presets[activePreset()],...saved,...safeVolumes(saved),performance};
}
export function initialGraphics(){return load();}
export function activePreset(){return copaLab?"low":quality??recommended;}
function savePreset(preset:Preset){
  const current=load();
  const settings={...presets[preset],...safeVolumes(current),performance:current.performance};
  setQuality(preset);
  try{if(!copaLab)localStorage.setItem(KEY,JSON.stringify(settings));}catch{/* Live settings still work. */}
}
// The title starts this while the main module downloads. The renderer waits on
// the same choice, even when the player is still reading the recommendations.
let pendingChoice:Promise<void>|undefined;
export function chooseGraphics(){return pendingChoice??=firstPreset();}
function firstPreset():Promise<void>{
  // ponytail: automated checks (webdriver) skip the dialog and keep the hardware recommendation.
  if(copaLab||quality||navigator.webdriver)return Promise.resolve();
  const dialog=document.createElement("dialog");
  dialog.id="graphics-choice";dialog.setAttribute("aria-labelledby","graphics-choice-title");
  dialog.innerHTML=`<h2 id="graphics-choice-title">Choose your graphics</h2><p>Recommended graphics: ${presetNames[recommended]}</p>`+
    ([["low","Fastest. For older computers and laptops."],["medium","Balanced detail and speed."],["high","Full detail. For gaming computers."]] as const)
      .map(([k,note])=>`<button type="button" value="${k}"${k===recommended?" autofocus":""}><strong>${presetNames[k]}</strong> <span>${note}</span></button>`).join("");
  document.body.append(dialog);localizeMarkup(dialog);
  return new Promise(done=>{
    dialog.onclick=e=>{
      const preset=(e.target as HTMLElement).closest("button")?.value as Preset|undefined;
      if(!preset)return;
      savePreset(preset);
      for(const select of document.querySelectorAll<HTMLSelectElement>("[data-graphics-preset]"))select.value=preset;
      dialog.remove();
      if(preset==="low"&&advancedWater){setAdvancedWater(false);return;}
      done();
    };
    dialog.oncancel=e=>e.preventDefault();
    dialog.onclose=()=>{if(dialog.isConnected)dialog.showModal();};
    dialog.showModal();
  });
}
export function setupGraphicsPresets(){
  for(const rendererSelect of document.querySelectorAll<HTMLSelectElement>("[data-renderer-choice]")){
    rendererSelect.value=copaLab?"webgl2":rendererChoice();
    rendererSelect.disabled=copaLab;
    rendererSelect.onchange=()=>setRendererChoice(rendererSelect.value as RendererChoice);
  }
  for(const select of document.querySelectorAll<HTMLSelectElement>("[data-graphics-preset]")){
    select.value=quality??recommended;
    select.onchange=()=>{
      const preset=select.value as Preset;
      if(!Object.hasOwn(presets,preset))return;
      const wasLow=quality==="low";
      savePreset(preset);
      if(preset==="low"&&advancedWater){setAdvancedWater(false);return;}
      if(!copaLab&&wasLow!==(preset==="low")){location.reload();return;}
      livePreset?.(preset);
    };
  }
}


// Keep the title independent of the city and character modules.
export function createGraphicsPanel(renderer:T.WebGPURenderer,scene:T.Scene,castDetail:typeof import("./cast-person").castDetail,post:Post|undefined,resize:()=>void,openCheats:()=>void,openMap:()=>void,setForestReach:(value:number)=>void,setPerformance:(on:boolean)=>void){
  const s=load(),panel=document.createElement("div"),fps=document.createElement("p");
  panel.id="graphics";panel.hidden=true;panel.setAttribute("role","region");panel.setAttribute("aria-label","Settings");
  const native=Math.max(1,devicePixelRatio);
  const channels:[Channel,string][]=[
    ["master","Master volume"],["effects","Sound effects"],["dialogue","Dialogue"],
    ["music","Music volume"],["ambience","Ambience"],
  ];
  const rows:[keyof Settings,string,number,number,number,boolean?][]=[
    ["pixelRatio",`Resolution (×CSS px, screen is ×${native})`,.5,Math.max(2,native),.25],
    ["scale","Internal render scale (advanced water)",.5,1,.05,!post],
    ["taa","Temporal AA response (higher = sharper, more shimmer)",.03,.4,.01,!post],
    ["people","Full-detail people",0,128,4],
    ["range","Full-detail people range (m)",15,150,5],
    ["forestReach","Forest draw distance (m)",400,1500,50],
  ];
  const checks:[keyof Settings,string,boolean?][]=[["shadows","Dynamic shadows"],["adaptive","Adaptive resolution"],["ao","Ambient occlusion",!post],["bloom","Bloom",!post],["aniso","Sharp textures at angles (16× anisotropic)"]];
  panel.innerHTML=`<header><strong>Settings</strong><button type="button" data-act="reset">Defaults</button><button type="button" data-act="close">Close</button></header>`+
    `<fieldset class="sound-mix"><legend>Audio</legend>`+
    channels.map(([k,label])=>`<label for="settings-${k}"><span id="volume-${k}">${label}</span><output></output><input id="settings-${k}" aria-labelledby="volume-${k}" type=range data-k=${k} min=0 max=100 step=1></label>`).join("")+
    `</fieldset><label><input type=checkbox data-act="water" ${advancedWater?"checked":""}> Advanced water: FFT ocean, breakers, refraction, TAA post chain (reloads)</label>`+
    rows.map(([k,label,min,max,step,off])=>`<label for="settings-${k}"${off?" class=off":""}>${label} <output></output><input id="settings-${k}" type=range data-k=${k} min=${min} max=${max} step=${step} ${off?"disabled":""}></label>`).join("")+
    `<label><input type=checkbox id="settings-performance"> Performance (F3)</label>`+
    checks.map(([k,label,off])=>`<label${off?" class=off":""}><input type=checkbox data-k=${k} ${off?"disabled":""}> ${label}</label>`).join("")+
    `<p class=note>People models ship as baked LOD2 meshes with 512 px textures; the sliders above only choose how many get the rigged model instead of the distance figure.${post?"":" Turn on advanced water above to use the greyed-out knobs."}</p>`;
  const cheats=document.createElement("button");setUiText(cheats, "Cheat codes");cheats.onclick=()=>{toggle(false);openCheats();};
  const map=document.createElement("button");setUiText(map, "Street map");map.onclick=()=>{toggle(false);openMap();};
  panel.querySelector("header")!.append(map);
  panel.append(cheats,fps);document.body.append(panel);
  localizeMarkup(panel);
  onLocaleChange(()=>localizeMarkup(panel));
  const inputs=[...panel.querySelectorAll<HTMLInputElement>("[data-k]")];
  const performanceToggle=panel.querySelector<HTMLInputElement>("#settings-performance")!;
  function togglePerformance(on:boolean){
    s.performance=performanceToggle.checked=on;
    setPerformance(on);
    try{
      const settings=copaLab?{...readGraphics(),performance:on}:s;
      localStorage.setItem(KEY,JSON.stringify(settings));
    }catch{}
  }
  performanceToggle.oninput=event=>{event.stopPropagation();togglePerformance(performanceToggle.checked);};
  window.addEventListener("keydown",event=>{
    if(event.code!=="F3"||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
    event.preventDefault();
    if(!event.repeat)togglePerformance(!s.performance);
  },true);

  let maxAniso=1,anisoTimer=0;
  function sharpen(off=false){
    // ponytail: rescans the scene every 4 s so streamed-in textures pick it up; a texture-load hook if this shows in a profile.
    scene.traverse(o=>{const m=(o as T.Mesh).material;for(const mat of Array.isArray(m)?m:m?[m]:[])for(const v of Object.values(mat)){
      // A texture still loading has a null image; marking it for upload makes the renderer throw.
      const t=v as T.Texture;if(!t?.isTexture||!t.image)continue;
      // Off puts back only the textures this raised, so the default aniso-off boot re-uploads nothing.
      if(off){const a=t.userData.authoredAniso;if(a!==undefined&&t.anisotropy!==a){t.anisotropy=a;t.needsUpdate=true;}continue;}
      // Raise only: lowering a texture below its authored 4–8× blurs road grain past ~10 m and re-uploads it.
      if(t.anisotropy<maxAniso){t.userData.authoredAniso??=t.anisotropy;t.anisotropy=maxAniso;t.needsUpdate=true;}}});
  }
  let adaptiveTime=0,adaptiveFrames=0,fastWindows=0;
  function apply(){
    adaptiveTime=0;adaptiveFrames=0;fastWindows=0;
    renderer.shadowMap.enabled=s.shadows;
    setVolumes(s);
    renderer.setPixelRatio(s.pixelRatio);resize();
    post?.setScale(s.scale);if(post)post.taau.frameWeight.value=s.taa;post?.setAO(s.ao);post?.setBloomPasses(s.bloom);
    castDetail.count=s.people;castDetail.range=s.range;setForestReach(s.forestReach);
    // Off returns raised textures to their authored anisotropy; nothing else is touched or re-uploaded.
    clearInterval(anisoTimer);
    if(s.aniso){maxAniso=(renderer as unknown as {getMaxAnisotropy():number}).getMaxAnisotropy?.()??16;sharpen();anisoTimer=window.setInterval(()=>sharpen(),4000);}
    else sharpen(true);
    for(const i of inputs){const k=i.dataset.k as keyof Settings;
      if(i.type==="checkbox")i.checked=!!s[k];else{i.value=String(s[k]);i.previousElementSibling!.textContent=isChannel(k)?i.value+"%":i.value;}}
    try{if(!copaLab)localStorage.setItem(KEY,JSON.stringify(s));}catch{}
  }
  panel.addEventListener("input",e=>{const i=e.target as HTMLInputElement,k=i.dataset.k as keyof Settings;
    if(i.dataset.act==="water"){setAdvancedWater(i.checked);return;}
    if(isChannel(k)){
      s[k]=i.valueAsNumber;i.previousElementSibling!.textContent=i.value+"%";
      setVolumes(s);
      try{if(!copaLab)localStorage.setItem(KEY,JSON.stringify(s));}catch{}
      return;
    }
    (s as Record<string,number|boolean>)[k]=i.type==="checkbox"?i.checked:Number(i.value);apply();});
  panel.addEventListener("click",e=>{const act=(e.target as HTMLElement).dataset.act;
    if(act==="close")toggle(false);if(act==="reset"){Object.assign(s,presets[recommended]);togglePerformance(false);apply();}});
  // Keys typed in the panel stay out of the game.
  panel.addEventListener("keydown",e=>{
    e.stopPropagation();
    if(e.key==="Escape"||(e.code==="KeyG"&&!(e.target instanceof HTMLInputElement))){e.preventDefault();toggle(false);}
  });
  let previousFocus:HTMLElement|undefined;
  function toggle(open=panel.hidden){
    if(open===!panel.hidden)return;
    panel.hidden=!open;
    if(open){
      previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:undefined;
      if(document.pointerLockElement)document.exitPointerLock();
      panel.querySelector<HTMLButtonElement>('[data-act="close"]')!.focus();
    }else previousFocus?.focus();
  }
  window.addEventListener("keydown",e=>{if(e.code==="KeyG" && !e.repeat && !(e.target instanceof HTMLInputElement))toggle();});
  livePreset=preset=>{Object.assign(s,{...presets[preset],...safeVolumes(s),performance:s.performance});apply();};
  performanceToggle.checked=s.performance===true;
  if(performanceToggle.checked)setPerformance(true);
  apply();
  let avg=16,shown=0;
  return {toggle,
    /** Feed each frame's dt; the readout refreshes twice a second while the panel is open. */
    frame(dt:number){
      if(s.adaptive&&dt<1){
        adaptiveTime+=dt;
        adaptiveFrames++;
        if(adaptiveTime>=3){
          const ms=1000*adaptiveTime/adaptiveFrames;
          fastWindows=ms<23?fastWindows+1:0;
          const current=renderer.getPixelRatio();
          const ratio=ms>37?Math.max(Math.min(.5,s.pixelRatio),current-.125):fastWindows>=3?Math.min(s.pixelRatio,current+.125):current;
          if(ratio!==current){renderer.setPixelRatio(ratio);resize();fastWindows=0;}
          adaptiveTime=0;adaptiveFrames=0;
        }
      }
      avg+=(dt*1000-avg)*.05;if(!panel.hidden && (shown+=dt)>.5){shown=0;setUiText(fps, `${cores || "?"} logical cores · ${memory === undefined ? "RAM unavailable" : memory+" GB browser estimate"} · ${avg.toFixed(1)} ms · ${Math.round(1000/avg)} fps · ${renderer.domElement.width}×${renderer.domElement.height} px`);}},
  };
}
