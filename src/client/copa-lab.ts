import type {WebGPURenderer} from "three/webgpu";
import {distribution,drawHistory} from "../gyms/combat/metrics";
import "../gyms/combat/metrics.css";

type Sample={at:number;frame:number;cpu:number;render:number;simulation:number};
export function createCopaMetrics(renderer:WebGPURenderer,canvas:HTMLCanvasElement,route:string){
  const panel=document.createElement("aside");
  panel.className="metrics copa-metrics";
  panel.style.zIndex="10";
  panel.setAttribute("aria-label","Copa Beach performance");
  panel.innerHTML=`
    <header class="metrics-header"><h2>Copa Beach performance</h2><strong data-rate>— FPS</strong></header>
    <canvas id="perf-chart" width="288" height="92" aria-hidden="true"></canvas>
    <div class="metrics-legend"><span class="time-frame">Frame</span><span class="time-cpu">CPU</span><span>Last 10 s</span></div>
    <dl class="metrics-values">
      <dt>Frame p50 / p95 / p99</dt><dd data-frame>—</dd>
      <dt>Worst frame</dt><dd data-worst>—</dd>
      <dt>Frames over 25 / 50 ms</dt><dd data-hitches>—</dd>
      <dt>CPU before render / submission p95</dt><dd data-cpu>—</dd>
      <dt>Draw calls / triangles</dt><dd data-draw>—</dd>
      <dt>Renderer / size</dt><dd data-size>—</dd>
    </dl>
    <p class="metrics-note">GPU timings are unavailable in this WebGL 2 lab.</p>
    <div class="metrics-actions"><button type="button" data-export disabled>Download JSON</button>
      <button type="button" data-reset>Reset sample</button></div>`;
  document.body.append(panel);
  const label=(name:string)=>panel.querySelector<HTMLElement>("[data-"+name+"]")!;
  const exportButton=panel.querySelector<HTMLButtonElement>("[data-export]")!;
  const chart=panel.querySelector("canvas")!.getContext("2d");
  const samples:Sample[]=[];
  let paintAt=0;
  const reset=()=>{samples.length=0;paintAt=0;exportButton.disabled=true;};
  panel.querySelector<HTMLButtonElement>("[data-reset]")!.onclick=reset;
  document.addEventListener("visibilitychange",reset);
  const params=new URLSearchParams(location.search);
  function report(){
    const total=samples.reduce((sum,sample)=>sum+sample.frame,0);
    return {
      exhibit:"copa-beach", route,
      build:document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src.split("/").at(-1),
      renderer:canvas.dataset.renderer, width:canvas.width, height:canvas.height, pixelRatio:renderer.getPixelRatio(),
      msaaSamples:renderer.samples, skyline:params.get("skyline")!=="off",
      woodland:params.get("woodland")??"full", districtForest:params.get("district-forest")??"full",
      samples:samples.length, fps:total?samples.length*1000/total:0,
      frame:distribution(samples.map(s=>s.frame)), cpu:distribution(samples.map(s=>s.cpu)),
      render:distribution(samples.map(s=>s.render)), beforeRender:distribution(samples.map(s=>s.simulation)),
      over25:samples.filter(s=>s.frame>25).length, over50:samples.filter(s=>s.frame>50).length,
      drawCalls:renderer.info.render.drawCalls, triangles:renderer.info.render.triangles,
    };
  }
  exportButton.onclick=()=>{
    const href=URL.createObjectURL(new Blob([JSON.stringify({ ...report(), frames:samples },null,2)],{type:"application/json"}));
    const link=document.createElement("a");
    link.href=href;link.download="rio-copa-performance.json";link.click();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
  };
  return {reset,record(sample:Sample){
    samples.push(sample);
    while(samples.length&&samples[0].at<sample.at-10_000)samples.shift();
    if(sample.at<paintAt)return;
    paintAt=sample.at+500;
    const data=report();
    label("rate").textContent=data.fps.toFixed(1)+" FPS";
    label("frame").textContent=[data.frame.p50,data.frame.p95,data.frame.p99].join(" / ")+" ms";
    label("worst").textContent=data.frame.max+" ms";
    label("hitches").textContent=data.over25+" / "+data.over50;
    label("cpu").textContent=data.beforeRender.p95+" / "+data.render.p95+" ms";
    label("draw").textContent=data.drawCalls+" / "+data.triangles.toLocaleString();
    label("size").textContent=data.renderer+" · "+data.width+"×"+data.height;
    exportButton.disabled=false;
    if(chart)drawHistory(chart,samples,[],sample.at);
  }};
}
