import type * as T from "three/webgpu";
import {defaultMusicVolume} from "./music";
import {castDetail} from "./cast-person";
import {advancedWater,setAdvancedWater} from "./settings";

// In-game graphics panel: live quality knobs for experimenting, kept in this browser. It stays open over the running
// game (no pause) so each change is seen at once, with a frame-time readout. Opened from the HUD button or G.
type Post = {setScale(s:number):void;setAO(on:boolean):void;setBloomPasses(on:boolean):void;taau:{frameWeight:{value:number}}};
const KEY="rio-graphics";
const defaults={pixelRatio:1.5,scale:1,taa:.06,ao:true,bloom:true,people:24,range:38,aniso:false,music:defaultMusicVolume};
type Settings=typeof defaults;
function load():Settings{try{return {...defaults,...JSON.parse(localStorage.getItem(KEY)??"{}")};}catch{return {...defaults};}}

export function createGraphicsPanel(renderer:T.WebGPURenderer,scene:T.Scene,post:Post|undefined,resize:()=>void,openCheats:()=>void,setMusicVolume:(value:number)=>void){
  const s=load(),panel=document.createElement("div"),fps=document.createElement("p");
  panel.id="graphics";panel.hidden=true;panel.setAttribute("role","region");panel.setAttribute("aria-label","Settings");
  const native=Math.max(1,devicePixelRatio);
  const rows:[keyof Settings,string,number,number,number,boolean?][]=[
    ["music","Music volume (%)",0,100,1],
    ["pixelRatio",`Resolution (×CSS px, screen is ×${native})`,.5,Math.max(2,native),.25],
    ["scale","Internal render scale (advanced water)",.5,1,.05,!post],
    ["taa","Temporal AA response (higher = sharper, more shimmer)",.03,.4,.01,!post],
    ["people","Full-detail people",0,128,4],
    ["range","Full-detail people range (m)",15,150,5],
  ];
  const checks:[keyof Settings,string,boolean?][]=[["ao","Ambient occlusion",!post],["bloom","Bloom",!post],["aniso","Sharp textures at angles (16× anisotropic)"]];
  panel.innerHTML=`<header><strong>Settings</strong><button type="button" data-act="reset">Defaults</button><button type="button" data-act="close">Close</button></header>`+
    `<label><input type=checkbox data-act="water" ${advancedWater?"checked":""}> Advanced water: FFT ocean, breakers, underwater, TAA post chain (reloads)</label>`+
    rows.map(([k,label,min,max,step,off])=>`<label for="settings-${k}"${off?" class=off":""}>${label} <output></output><input id="settings-${k}" type=range data-k=${k} min=${min} max=${max} step=${step} ${off?"disabled":""}></label>`).join("")+
    checks.map(([k,label,off])=>`<label${off?" class=off":""}><input type=checkbox data-k=${k} ${off?"disabled":""}> ${label}</label>`).join("")+
    `<p class=note>People models ship as baked LOD2 meshes with 512 px textures; the sliders above only choose how many get the rigged model instead of the distance figure.${post?"":" Turn on advanced water above to use the greyed-out knobs."}</p>`;
  const cheats=document.createElement("button");cheats.textContent="Cheat codes";cheats.onclick=()=>{toggle(false);openCheats();};
  panel.append(cheats,fps);document.body.append(panel);
  const inputs=[...panel.querySelectorAll<HTMLInputElement>("input")];

  let maxAniso=1,anisoTimer=0;
  function sharpen(){
    // ponytail: rescans the scene every 4 s so streamed-in textures pick it up; a texture-load hook if this shows in a profile.
    scene.traverse(o=>{const m=(o as T.Mesh).material;for(const mat of Array.isArray(m)?m:m?[m]:[])for(const v of Object.values(mat)){
      const t=v as T.Texture;if(t?.isTexture && t.anisotropy!==maxAniso){t.anisotropy=maxAniso;t.needsUpdate=true;}}});
  }
  function apply(){
    setMusicVolume(s.music);
    renderer.setPixelRatio(s.pixelRatio);resize();
    post?.setScale(s.scale);if(post)post.taau.frameWeight.value=s.taa;post?.setAO(s.ao);post?.setBloomPasses(s.bloom);
    castDetail.count=s.people;castDetail.range=s.range;
    maxAniso=s.aniso?(renderer as unknown as {getMaxAnisotropy():number}).getMaxAnisotropy?.()??16:1;
    clearInterval(anisoTimer);sharpen();if(s.aniso)anisoTimer=window.setInterval(sharpen,4000);
    for(const i of inputs.filter(i=>i.dataset.k)){const k=i.dataset.k as keyof Settings;
      if(i.type==="checkbox")i.checked=!!s[k];else{i.value=String(s[k]);i.previousElementSibling!.textContent=String(s[k]);}}
    try{localStorage.setItem(KEY,JSON.stringify(s));}catch{}
  }
  panel.addEventListener("input",e=>{const i=e.target as HTMLInputElement,k=i.dataset.k as keyof Settings;
    if(i.dataset.act==="water"){setAdvancedWater(i.checked);return;}
    if(k==="music"){
      s.music=i.valueAsNumber;i.previousElementSibling!.textContent=i.value;setMusicVolume(s.music);
      try{localStorage.setItem(KEY,JSON.stringify(s));}catch{}
      return;
    }
    (s as Record<string,number|boolean>)[k]=i.type==="checkbox"?i.checked:Number(i.value);apply();});
  panel.addEventListener("click",e=>{const act=(e.target as HTMLElement).dataset.act;
    if(act==="close")toggle(false);if(act==="reset"){Object.assign(s,defaults);apply();}});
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
  apply();
  let avg=16,shown=0;
  return {toggle,
    /** Feed each frame's dt; the readout refreshes twice a second while the panel is open. */
    frame(dt:number){avg+=(dt*1000-avg)*.05;if(!panel.hidden && (shown+=dt)>.5){shown=0;fps.textContent=`${avg.toFixed(1)} ms · ${Math.round(1000/avg)} fps · ${renderer.domElement.width}×${renderer.domElement.height} px`;}},
  };
}
