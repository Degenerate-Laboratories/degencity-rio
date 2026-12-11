import {FrameTimes,longFrameMs} from "./frame-times";

export type FrameScene={scene:string;step:string;mission:string};
export type PerformanceDetails={
  preset:string;renderer:string;drawCalls:number;triangles:number;geometries:number;textures:number;
  heapBytes:number|null;actors:number;shooters:number;renderWidth:number;renderHeight:number;
};
export const heapUsed=()=>(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize??null;

const windowMs=5000;
const mib=1024*1024;
export function createPerformanceOverlay(scene:()=>FrameScene,details:()=>PerformanceDetails){
  const root=document.createElement("div"),readout=document.createElement("pre"),graph=document.createElement("canvas");
  root.id="performance-overlay";readout.textContent="Waiting for frames…";
  root.setAttribute("role","region");root.setAttribute("aria-label","Performance");
  graph.width=288;graph.height=35;graph.setAttribute("aria-hidden","true");
  root.append(readout,graph);document.getElementById("game")!.append(root);
  const ctx=graph.getContext("2d"),peaks=new Float32Array(graph.width-32),frames=new FrameTimes();
  let next=0,updateMs=0,renderMs=0;

  function draw(since:number){
    if(!ctx)return;
    const width=peaks.length,height=graph.height,at=(ms:number)=>height-1-Math.min(100,ms)*(height-2)/100;
    peaks.fill(0);
    frames.forEachSince(since,(ms,time)=>{
      const x=Math.min(width-1,Math.floor((time-since)*width/windowMs));
      peaks[x]=Math.max(peaks[x],ms);
    });
    ctx.clearRect(0,0,graph.width,height);
    ctx.fillStyle="#a3e6cf";
    for(let x=0;x<width;x++)if(peaks[x])ctx.fillRect(x,at(peaks[x]),1,Math.max(1,height-at(peaks[x])));
    ctx.fillStyle="#f7ca78";
    ctx.fillRect(0,Math.round(at(longFrameMs)),width,1);
    ctx.font="9px monospace";
    ctx.fillText("33 ms",width+3,at(longFrameMs)+3);
  }

  return {
    dispose(){root.remove();},
    frame(time:number,ms:number,update:number,render:number){
      if(ms>0)frames.push(time,ms);
      updateMs=update;renderMs=render;
      refresh(time,false);
    },
    idle(time:number){refresh(time,true);},
  };

  function refresh(time:number,paused:boolean){
    if(time<next)return;
    next=time+250;
    const since=time-windowMs,stats=frames.read(since),d=details(),s=scene();
    const frameStats=stats.size
      ? `${stats.fps.toFixed(1)} FPS  ·  ${stats.current.toFixed(1)} ms\np50 ${stats.p50.toFixed(1)}  p95 ${stats.p95.toFixed(1)}  p99 ${stats.p99.toFixed(1)}  max ${stats.max.toFixed(1)} ms`
      : "Waiting for frames…";
    const cpu=paused?"Paused":`CPU update/AI ${updateMs.toFixed(1)}  submit ${renderMs.toFixed(1)} ms`;
    const heap=d.heapBytes===null?"":`  ·  Heap ${(d.heapBytes/mib).toFixed(0)} MiB`;
    const content=`${s.step} ${s.mission}\n${s.scene} · ${d.preset} · ${d.renderer} · ${d.renderWidth}×${d.renderHeight}\n${frameStats}\n${cpu}\nDraws ${d.drawCalls}  ·  Tris ${d.triangles.toLocaleString()}\nGeo ${d.geometries}  ·  Tex ${d.textures}${heap}\nActors ${d.actors}  ·  Shooters ${d.shooters}`;
    if(readout.textContent!==content)readout.textContent=content;
    draw(since);
  }
}
