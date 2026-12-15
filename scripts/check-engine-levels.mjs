// Render the actual driving synth before it reaches the city's shared limiter.
// Usage: node scripts/check-engine-levels.mjs http://127.0.0.1:4199/ [folder for WAVs]
import {chromium} from "@playwright/test";
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
const out=process.argv[3];
const url=new URL(process.argv[2]??"http://127.0.0.1:4199/");
assert(["localhost","127.0.0.1"].includes(url.hostname));
const browser=await chromium.launch({channel:"chrome",args:["--mute-audio"]});
try{
  const page=await browser.newPage();
  await page.goto(new URL("/src/gyms/driving/audio.ts",url).href);
  if(out){
    await mkdir(out,{recursive:true});
    await page.exposeFunction("saveWave",async(name,b64,hz)=>{
      const bytes=Buffer.from(b64,"base64"),header=Buffer.alloc(44);
      header.write("RIFF");header.writeUInt32LE(36+bytes.length,4);header.write("WAVEfmt ",8);
      header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);
      header.writeUInt32LE(hz,24);header.writeUInt32LE(2*hz,28);header.writeUInt16LE(2,32);
      header.writeUInt16LE(16,34);header.write("data",36);header.writeUInt32LE(bytes.length,40);
      await writeFile(join(out,name+".wav"),Buffer.concat([header,bytes]));
    });
  }
  const results=await page.evaluate(async()=>{
    const {GymAudio,VOICES,voiceFor}=await import("/src/gyms/driving/audio.ts");
    const {cars,cityBikeTune}=await import("/src/drive/cars.ts");
    const rows=[];
    // Seed the noise buffer for exact comparisons across revisions.
    let seed=168;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(const [name,voice] of Object.entries(VOICES)){
      const hz=48000,ctx=new OfflineAudioContext(1,hz*4,hz),meter=ctx.createAnalyser();
      meter.fftSize=8192;meter.smoothingTimeConstant=0;meter.connect(ctx.destination);
      const spec=cars.find(c=>voiceFor(c.id)===voice)??(voice===voiceFor("bike")
        ? {id:"bike",...cityBikeTune("bike",180)} : {id:"bus",redline:4200});
      const car={spec,input:{throttle:0},wheels:[{contact:true,skid:0}],rpm:800,speed:0};
      const synth=new GymAudio();
      synth.voiceOverride=voice;
      await synth.start(car,ctx,meter);
      synth.update(car);
      const events=Array.from({length:61},(_,i)=>ctx.suspend(.40+i/30).then(()=>{
        car.input.throttle=1;car.speed=i*.9;car.rpm=800+(spec.redline-800)*i/60;
        synth.update(car);
        return ctx.resume();
      }));
      const bins=new Float32Array(meter.frequencyBinCount);
      // Hold full throttle at redline for another 1.6 s. Inspect the last settled window.
      events.push(ctx.suspend(3.85).then(()=>{meter.getFloatFrequencyData(bins);return ctx.resume();}));
      const rendered=await ctx.startRendering();await Promise.all(events);
      const data=rendered.getChannelData(0);
      let peak=0,power=0;
      for(let i=hz*.4;i<data.length;i++){peak=Math.max(peak,Math.abs(data[i]));power+=data[i]*data[i];}
      const energy=Array.from(bins,db=>10**(db/10));
      const total=energy.reduce((sum,n)=>sum+n,0);
      const band=(lo,hi)=>energy.slice(Math.ceil(lo*meter.fftSize/hz),Math.ceil(hi*meter.fftSize/hz));
      const share=values=>+(10*Math.log10(values.reduce((sum,n)=>sum+n,0)/total)).toFixed(2);
      const upper=band(2000,8000);
      rows.push({name,rpm:car.rpm,peak:+(20*Math.log10(peak)).toFixed(2),rms:+(10*Math.log10(power/(data.length-hz*.4))).toFixed(2),
        body:share(band(80,800)),mid:share(band(800,2000)),upper:share(upper),tone:share([Math.max(...upper)])});
      if(window.saveWave){
        const pcm=new Int16Array(data.length);
        for(let i=0;i<data.length;i++)pcm[i]=Math.round(32767*data[i]*Math.min(1,(data.length-i)/480));
        await window.saveWave(name,new Uint8Array(pcm.buffer).toBase64(),hz);
      }
    }
    return rows;
  });
  console.log("Meter only. Peak and RMS in dBFS. At redline, dB relative to total energy: body 80–800 Hz, mid 800–2,000 Hz, upper 2–8 kHz, tone strongest upper bin.");
  console.table(results);
  for(const row of results){
    assert(row.peak < -6 && row.rms < -16 && row.rms > -40,JSON.stringify(row));
    // Reject a dominant nasal resonance or a sustained high whistle even if the whole bus is quiet.
    assert(row.body > -3 && row.mid < -4 && row.upper < -20 && row.tone < -30,JSON.stringify(row));
  }
}finally{await browser.close();}
