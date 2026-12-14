import {mixGain,onMix} from "../client/audio-mix";
import type { Mesh, Object3D } from "three";

export interface CaptionCue { start: number; end: number; text: string }
export interface DialogueLine {
  id: string; speaker: string; audio: string; duration: number;
  fps: number; frameCount: number; offset: number; channels: string[]; captions: CaptionCue[];
}
export interface DialogueChapter { id: string; base: URL; lines: DialogueLine[]; weights: Uint8Array }
interface Expressions {
  getValue(name: string): number | null | undefined;
  setValue(name: string, value: number): void;
}
export interface PlaybackOptions {
  actor?: Object3D;
  expressions?: Expressions;
  aliases?: Record<string,string>;
  caption?: (text: string) => void;
  signal?: AbortSignal;
}

export async function loadChapter(url: string | URL, signal?: AbortSignal): Promise<DialogueChapter> {
  const base = new URL(url,document.baseURI);
  const result = await fetch(base,{signal});
  if (!result.ok) throw Error("Unable to open the dialogue chapter.");
  const manifest = await result.json();
  if (manifest.schema !== 1 || typeof manifest.id !== "string" || !Array.isArray(manifest.lines) ||
    !/^[a-f0-9]{64}\.u8$/.test(manifest.faces)) throw Error("Invalid dialogue chapter.");
  const response = await fetch(new URL(manifest.faces,base),{signal});
  if (!response.ok) throw Error("Unable to load the chapter face animation.");
  const weights = new Uint8Array(await response.arrayBuffer());
  const ids = new Set<string>();
  for (const line of manifest.lines as DialogueLine[]) {
    if (typeof line.id!=="string" || ids.has(line.id) || !/^[a-f0-9]{64}\.ogg$/.test(line.audio) ||
      !Number.isFinite(line.fps) || line.fps<=0 || !Number.isInteger(line.frameCount) || line.frameCount<1 ||
      !Array.isArray(line.channels) || !line.channels.every(c=>typeof c==="string") || !Array.isArray(line.captions) ||
      !Number.isInteger(line.offset) || line.offset<0 || line.offset+line.frameCount*line.channels.length>weights.length) {
      throw Error("Invalid dialogue line.");
    }
    ids.add(line.id);
  }
  return { id:manifest.id,base,lines:manifest.lines,weights };
}

export function sampleFace(line: Pick<DialogueLine, "fps" | "frameCount" | "offset" | "channels">, weights: Uint8Array, time: number, result: Float32Array) {
  const t = Math.max(0,Math.min(line.frameCount-1,time*line.fps));
  const frame = Math.floor(t), blend=t-frame, count=line.channels.length;
  const a=line.offset+frame*count, b=line.offset+Math.min(frame+1,line.frameCount-1)*count;
  for(let c=0;c<count;c++) result[c]=(weights[a+c]+(weights[b+c]-weights[a+c])*blend)/255;
  return result;
}

export function bindFace(channels: string[], options: PlaybackOptions) {
  const setters: ((values: Float32Array) => void)[] = [], resets: (() => void)[] = [];
  const direct = new Set<string>();
  const normalize = (key:string) => key.toLowerCase().replace(/[^a-z0-9]/g,"");
  const map=new Map(channels.map((name,i)=>[normalize(options.aliases?.[name]??name),i]));
  options.actor?.traverse(node=>{
    const mesh=node as Mesh;
    const dict=mesh.morphTargetDictionary, influences=mesh.morphTargetInfluences;
    if (!dict || !influences) return;
    for (const [target,index] of Object.entries(dict)) {
      const c=map.get(normalize(target));
      if(c===undefined) continue;
      const rest=influences[index];
      setters.push(v=>{ influences[index]=v[c]; }); resets.push(()=>{influences[index]=rest;});
      direct.add(channels[c]);
    }
  });
  const expressions=options.expressions;
  if (expressions) {
    const lookup=new Map(channels.map((name,i)=>[name,i]));
    function expression(name:string, value:(v:Float32Array)=>number) {
      const rest=expressions!.getValue(name);
      if(rest===null || rest===undefined) return false;
      setters.push(v=>expressions!.setValue(name,value(v)));
      resets.push(()=>expressions!.setValue(name,rest));
      return true;
    }
    for(const [name,i] of lookup){
      if (!direct.has(name) && expression(options.aliases?.[name]??name,v=>v[i])) direct.add(name);
    }
    const val=(v:Float32Array,name:string)=>v[lookup.get(name)??-1]??0;
    if (![...direct].some(name=>name==="jawOpen" || name.startsWith("mouth"))) {
      const open=(v:Float32Array)=>val(v,"jawOpen")*(1-val(v,"mouthClose"));
      const round=(v:Float32Array)=>Math.max(val(v,"mouthFunnel"),val(v,"mouthPucker"));
      const wide=(v:Float32Array)=>Math.max(val(v,"mouthStretchLeft"),val(v,"mouthStretchRight"));
      expression("aa",v=>open(v)*(1-round(v))*(1-wide(v)));
      expression("oh",v=>open(v)*val(v,"mouthFunnel"));
      expression("ou",v=>round(v)*(1-open(v)));
      expression("ee",v=>open(v)*wide(v));
      expression("ih",v=>wide(v)*(1-open(v))*.6);
    }
    for(const [name,preset] of [["eyeBlinkLeft","blinkLeft"],["eyeBlinkRight","blinkRight"]]) {
      if(lookup.has(name) && !direct.has(name)) expression(preset,v=>val(v,name));
    }
  }
  return { apply:(v:Float32Array)=>{for(const fn of setters) fn(v);}, reset:()=>{for(const fn of resets) fn();} };
}

const active = new WeakMap<object,()=>void>();

export async function playLine(chapter: DialogueChapter, id: string, options: PlaybackOptions = {}) {
  options.signal?.throwIfAborted();
  const line=chapter.lines.find(row=>row.id===id);
  if(!line) throw Error("Unknown dialogue line: "+id);
  const owner=options.actor??options.expressions;
  if(owner) active.get(owner)?.();
  const face=bindFace(line.channels,options);
  const audio=new Audio(new URL(line.audio,chapter.base).href);
  audio.preload="auto";
  const releaseMix=onMix(()=>{audio.volume=mixGain("dialogue");});
  const samples=new Float32Array(line.channels.length);
  let raf=0, stopped=false, oldCaption="";
  type Outcome = "ended" | "stopped" | "error";
  let resolve!:(reason:Outcome)=>void;
  const finished=new Promise<Outcome>(r=>{resolve=r;});
  function pose() {
    if(stopped) return;
    face.apply(sampleFace(line!,chapter.weights,audio.currentTime,samples));
    const text=line!.captions.find(c=>c.start<=audio.currentTime && audio.currentTime<c.end)?.text??"";
    if(text!==oldCaption) { options.caption?.(text); oldCaption=text; }
  }
  function tick() { pose(); if(!stopped) raf=requestAnimationFrame(tick); }
  const stop=()=>finish("stopped");
  const ended=()=>finish("ended");
  const failed=()=>finish("error");
  function finish(reason:Outcome) {
    if(stopped) return;
    stopped=true; releaseMix(); cancelAnimationFrame(raf);
    audio.removeEventListener("ended",ended); audio.removeEventListener("error",failed); audio.removeEventListener("seeked",pose);
    options.signal?.removeEventListener("abort",stop);
    audio.pause(); audio.removeAttribute("src"); audio.load();
    face.reset(); if(oldCaption) options.caption?.("");
    if(owner && active.get(owner)===stop) active.delete(owner);
    resolve(reason);
  }
  if(owner) active.set(owner,stop);
  audio.addEventListener("ended",ended); audio.addEventListener("error",failed);
  audio.addEventListener("seeked",pose); options.signal?.addEventListener("abort",stop,{once:true});
  try { await audio.play(); tick(); } catch(error) { finish("error"); throw error; }
  return { audio, stop, finished };
}
