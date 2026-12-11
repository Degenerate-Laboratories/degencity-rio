import {readFile,readdir,stat} from "node:fs/promises";
import {resolve} from "node:path";

const logDir=resolve(import.meta.dirname,"../artifacts/perf-logs");

async function latest(){
  const logs=await readdir(logDir).catch(error=>{if(error.code==="ENOENT")return [];throw error;});
  const files=await Promise.all(logs.filter(name=>name.endsWith(".jsonl")).map(async name=>{
    const file=resolve(logDir,name);
    return {file,when:(await stat(file)).mtimeMs};
  }));
  if(!files.length)throw new Error("No performance logs in artifacts/perf-logs. Play on the dev server first.");
  return files.sort((a,b)=>b.when-a.when)[0].file;
}

function number(value){
  return value===null?"—":Number(value.toFixed(2));
}

async function summarize(file){
  const groups=new Map();
  const lines=(await readFile(file,"utf8")).trim().split("\n");
  for(const [index,line] of lines.entries()){
    if(!line)continue;
    let row;
    try{row=JSON.parse(line);}
    catch{throw new Error(`${file}:${index+1} is not valid JSON`);}
    if(row.type!=="sample")continue;
    const key=JSON.stringify([row.scene,row.step]);
    if(!groups.has(key)){
      groups.set(key,{scene:row.scene,step:row.step,mission:row.mission,seconds:0,frames:[],long:0,draws:0,heap:0,heapSeconds:0});
    }
    const group=groups.get(key);
    group.seconds+=row.seconds;
    for(const ms of row.frameTimesMs)group.frames.push(ms);
    group.long+=row.longFrames;
    group.draws+=row.drawCalls*row.seconds;
    if(row.heapBytes!==null){
      group.heap+=row.heapBytes*row.seconds/1048576;
      group.heapSeconds+=row.seconds;
    }
  }

  return new Map([...groups].map(([key,g])=>{
    const frames=g.frames.sort((a,b)=>a-b),pick=q=>frames[Math.ceil(frames.length*q)-1];
    return [key,{scene:g.scene,step:g.step,mission:g.mission,seconds:g.seconds,"avg FPS":frames.length/g.seconds,
      "p50 ms":pick(.5),"p95 ms":pick(.95),"p99 ms":pick(.99),"worst ms":frames.at(-1),"long >33 ms":g.long,
      "avg draws":g.draws/g.seconds,"heap MiB":g.heapSeconds?g.heap/g.heapSeconds:null}];
  }));
}

function table(rows){
  if(!rows.length){console.log("No gameplay samples.");return;}
  console.table(rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>
    [key,typeof value==="string"?value:number(value)]))));
}

async function main(args){
  if(args[0]==="--diff"&&args.length===3){
    const [,a,b]=args,first=await summarize(a),second=await summarize(b),rows=[];
    console.log(`B − A · A = ${a} · B = ${b}`);
    for(const key of new Set([...first.keys(),...second.keys()])){
      const before=first.get(key),after=second.get(key),{scene,step,mission,...metrics}=after??before;
      const delta=Object.fromEntries(Object.keys(metrics).map(metric=>{
        const x=before?.[metric],y=after?.[metric];
        return [metric,typeof x==="number"&&typeof y==="number"?y-x:null];
      }));
      rows.push({scene,step,mission,coverage:before&&after?"both":before?"A only":"B only",...delta});
    }
    table(rows);
  }else if(!args.length||args.length===1&&!args[0].startsWith("--")){
    const file=args[0]??await latest();
    console.log(file);
    table([...(await summarize(file)).values()]);
  }else{
    throw new Error("Usage: node scripts/perf-summary.mjs [file.jsonl] | --diff a.jsonl b.jsonl");
  }
}

main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
