// Kauã's ten-second phone video. Preserve the encoded picture when just remixing.
// Usage: node tools/gang-film/batismo-mix.mjs [input.mp4] [output.mp4]
import {execFileSync} from "node:child_process";
import {renameSync} from "node:fs";
const [video="public/film/cutscenes/gang-batismo.mp4",out=video]=process.argv.slice(2);
const temp=out+".mix.mp4";
const args=["-loglevel","error","-y","-i",video];
const layers=[];
// The phone swings up to the lamps, then Bruna rushes into earshot.
function layer(file,ms,gain,filter="",loop=false){
  if(loop)args.push("-stream_loop","-1");
  args.push("-i","public/sound/voice/quadra-court-"+file+".ogg");
  const i=layers.length+1;
  layers.push(`[${i}:a]atrim=duration=10,volume=${gain},${filter}adelay=${ms}:all=1[a${i}]`);
}
layer("crowd",0,.44,"afade=in:d=0.18,",true);
layer("rush",120,.72);
layer("snap",422,.87);
layer("thump",901,.98);
layer("rush",1080,.83);
layer("snap",2350,.31);
layer("thump",3080,.42);
layer("rush",3620,.61);
layer("cry",4050,.78);
layer("thump",5500,.51);
layer("out",6030,.84);
layer("rush",6260,.46);
layer("out",8160,.36,"lowpass=f=330,");
const graph=layers.join(";")+";"+layers.map((_,i)=>`[a${i+1}]`).join("")+
  `amix=inputs=${layers.length}:normalize=0,highpass=f=140,lowpass=f=6500,afade=out:st=8.44:d=1.54,loudnorm=I=-17:TP=-1.5:LRA=9[mix]`;
execFileSync("ffmpeg",[...args,"-filter_complex",graph,"-map","0:v:0","-map","[mix]","-c:v","copy",
  "-c:a","aac","-ar","48000","-b:a","96k","-t","10","-movflags","+faststart",temp]);
renameSync(temp,out);
