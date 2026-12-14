import {FrameTimes} from "./frame-times";
import type {FrameScene,PerformanceDetails} from "./performance-overlay";

const endpoint="/__perf";
const round=(ms:number)=>Math.round(ms*100)/100;

export function createPerfRecorder(
  scene:()=>FrameScene,
  snapshot:()=>PerformanceDetails & {position:{x:number;y:number;z:number}|null;mode:string;speedKmh:number;visibility:DocumentVisibilityState},
  start: string,
){
  const sessionId=crypto.randomUUID?.()??[...crypto.getRandomValues(new Uint32Array(4))]
    .map(n=>n.toString(16).padStart(8,"0")).join("");
  const build=import.meta.env.VITE_RIO_PERF_BUILD||null;
  const frames=new FrameTimes(),batch:string[]=[],waits=new Map<string,number>();
  let current=scene(),tag=start;

  function row(data:object){
    batch.push(JSON.stringify({timestamp:new Date().toISOString(),sessionId,build,start:tag,...current,...data})+"\n");
  }
  function event(event:string,reason:string,extra?:object){row({type:"event",event,reason,...extra});}

  let updateMs=0,submitMs=0;
  function sample(){
    const stats=frames.read(-Infinity);
    if(!stats.size)return;
    row({type:"sample",...snapshot(),updateMs:round(updateMs),submitMs:round(submitMs),frames:stats.size,seconds:stats.totalMs/1000,
      fps:round(stats.fps),p50:round(stats.p50),p95:round(stats.p95),p99:round(stats.p99),
      max:round(stats.max),longFrames:stats.longFrames,longestFrame:round(stats.max),
      frameTimesMs:Array.from(stats.sorted,round)});
    frames.clear();
  }

  function flush(){
    if(!batch.length)return;
    const body=new Blob(batch.splice(0),{type:"text/plain"});
    try{if(navigator.sendBeacon?.(endpoint,body))return;}catch{/* Try fetch when beacon is unavailable. */}
    void fetch(endpoint,{method:"POST",body,keepalive:true}).catch(()=>{});
  }

  function sceneChanged(checkpoint=false){
    const next=scene();
    if(next.step===current.step&&next.scene===current.scene&&!checkpoint){
      current=next;
      return;
    }
    sample();
    const from=current.step;
    current=next;
    if(from!==next.step)event("mission-step",`${from} → ${next.step}`,{from});
  }

  setInterval(()=>{
    sceneChanged();
    sample();
  },1000);
  setInterval(flush,5000);
  window.addEventListener("pagehide",event=>{
    sample();
    row({type:"event",event:"pagehide",persisted:event.persisted});
    flush();
  },{capture:true});
  event("session-start",tag);

  return {
    sceneChanged,
    frame(time:number,ms:number,previousUpdate:number,previousSubmit:number,update:number,submit:number){
      if(ms<=0)return;
      frames.push(time,ms);
      updateMs=update;submitMs=submit;
      if(ms>100){
        const reason=previousUpdate>=ms/2?"Previous frame spent most of the interval in update/AI":
          previousSubmit>=ms/2?"Previous frame spent most of the interval submitting render work":
          waits.keys().next().value??"Frame stalled outside the measured CPU sections";
        event("slow-frame",reason,{...snapshot(),ms:round(ms),previousUpdateMs:round(previousUpdate),previousSubmitMs:round(previousSubmit),
          unaccountedMs:round(Math.max(0,ms-previousUpdate-previousSubmit))});
      }
    },
    checkpoint(reason:string,startTag?:string){
      sceneChanged(true);
      if(startTag)tag=startTag;
      event("checkpoint-load",reason);
    },
    loading(reason:string,on:boolean){
      const previous=waits.get(reason);
      if(on&&previous===undefined){
        waits.set(reason,performance.now());
        event("loading-wait-begin",reason);
      }else if(!on&&previous!==undefined){
        waits.delete(reason);
        event("loading-wait-end",reason,{durationMs:round(performance.now()-previous)});
      }
    },
  };
}
