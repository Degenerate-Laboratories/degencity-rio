/**
 * Where am I: a small x y z readout for reporting places in the world. L shows it and copies the spot as a shot for
 * scripts/shot-at.mjs ("name:x,z,yaw,up,down,ahead"), which reproduces this exact view; Shift+L hides it. `?xyz` opens
 * with it shown, and the choice is kept between visits. Its own layer and its own clock, so it also reads in flight,
 * in cutscenes and while paused.
 */
export interface Spot {x:number;y:number;z:number;yaw:number;pitch:number;mode:string;place?:string;favela?:boolean}

const key="rio-xyz";
export function installCoords(spot:()=>Spot|undefined){
  let shown=new URLSearchParams(location.search).has("xyz");
  try{shown||=localStorage.getItem(key)==="1";}catch{}
  const box=document.createElement("output");
  box.className="coords";box.dataset.languageNeutral="";
  Object.assign(box.style,{position:"fixed",left:"24px",top:"50%",zIndex:"55",font:"12px/1.5 ui-monospace,monospace",
    background:"rgba(0,0,0,.6)",color:"#f2e6b8",padding:"6px 10px",borderRadius:"6px",whiteSpace:"pre",pointerEvents:"none"});
  document.body.append(box);
  const angle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
  // ?pos puts the car at x,z and the player 2.6 m to its right, so a walker's own spot is moved back by that much;
  // the eye then stands at the player's eye height and tilt.
  function shot(s:Spot){
    const yaw=angle(s.yaw);
    if(s.mode!=="foot")return `${s.x.toFixed(1)},${s.z.toFixed(1)},${yaw.toFixed(2)},1.2,0.05,0`;
    const x=s.x-2.6*Math.cos(yaw),z=s.z-2.6*Math.sin(yaw);
    return `${x.toFixed(1)},${z.toFixed(1)},${yaw.toFixed(2)},0,${(-s.pitch).toFixed(2)},0`;
  }
  let last="";
  function draw(){
    requestAnimationFrame(draw);
    box.hidden=!shown;
    const s=shown?spot():undefined;if(!s)return;
    const text=`x ${s.x.toFixed(1)}  y ${s.y.toFixed(1)}  z ${s.z.toFixed(1)}\n`+
      `yaw ${angle(s.yaw).toFixed(2)}  ${s.mode}${s.favela?"  favela":""}\n`+
      (s.place?s.place+"\n":"")+`L copies  ·  shot ${shot(s)}`;
    if(text!==last){box.textContent=text;last=text;}
  }
  requestAnimationFrame(draw);
  // Capture phase, registered before the flight controls, which swallow every key.
  window.addEventListener("keydown",event=>{
    if(event.code!=="KeyL"||event.repeat||event.metaKey||event.ctrlKey||event.altKey)return;
    const target=event.target as HTMLElement|null;
    if(target?.closest("input,textarea,select,[contenteditable]"))return;
    shown=!event.shiftKey;
    try{localStorage.setItem(key,shown?"1":"0");}catch{}
    const s=shown?spot():undefined;if(!s)return;
    const text="spot:"+shot(s);
    void navigator.clipboard?.writeText(text).then(()=>flash("Copied "+text),()=>flash(text));
  },true);
  function flash(text:string){
    const note=document.createElement("div");note.className="playtest-note";note.dataset.languageNeutral="";
    note.textContent=text;document.body.append(note);setTimeout(()=>note.remove(),2200);
  }
}
