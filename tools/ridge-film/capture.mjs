import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4538",out="artifacts/private-authoring/ridge-warning",flag]=process.argv.slice(2);
const stills=[.53,2.64,3.61,5.77,7.04,11.05,11.85,12.33,16.8,20.58,22.55,23.88];
const fps=30,frames=744;
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.on("pageerror",error=>console.error(error));
  const mouth=JSON.parse(await readFile(join(out,"mouth.json"),"utf8").catch(error=>{
    if(error.code!=="ENOENT")throw error;
    return "{}";
  }));
  await page.addInitScript(mouth=>{window.ridgeMouth=mouth;},mouth);
  await page.goto(new URL("/tools/ridge-film/index.html",base).href);
  await page.waitForFunction(()=>typeof window.ridgeFrame==="function",null,{timeout:120000});
  const image=async time=>Buffer.from(await page.evaluate(time=>window.ridgeFrame(time),time),"base64");
  if(flag==="--stills"){
    for(const time of stills){
      await writeFile(join(out,`frame-${time}.jpg`),await image(time));
      if(time===2.64||time===20.58||time===22.55){
        console.log(time,JSON.stringify(await page.evaluate(()=>window.ridgePose()),(_,v)=>typeof v==="number"?Math.round(v*100)/100:v));
      }
    }
  }else{
    const ffmpeg=spawn("ffmpeg",[
      "-v","warning","-y","-f","image2pipe","-framerate",String(fps),"-c:v","mjpeg","-i","pipe:0",
      "-vf","scale=out_color_matrix=bt709,format=yuv420p","-an","-c:v","libx264","-preset","slow","-crf","17",
      "-color_primaries","bt709","-color_trc","bt709","-colorspace","bt709","-movflags","+faststart",join(out,"picture.mp4")
    ],{stdio:["pipe","inherit","inherit"]});
    const exported=once(ffmpeg,"exit");
    try{
      for(let frame=0;frame<frames;frame++){
        if(!ffmpeg.stdin.write(await image(frame/fps)))await once(ffmpeg.stdin,"drain");
        if(frame%120===119)console.log(`Captured ${frame+1}/${frames} frames`);
      }
    }finally{ffmpeg.stdin.end();}
    const [code]=await exported;
    if(code!==0)throw Error(`Capture encoder exited ${code}`);
  }
}finally{await browser.close();}
