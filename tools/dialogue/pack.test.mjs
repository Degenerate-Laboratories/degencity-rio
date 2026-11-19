import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import test from "node:test";
import {Mesh,Group} from "three";
import {bindFace,sampleFace} from "../../src/dialogue/player.ts";

test("a mono calibration tone packs atomically; audio-bound face weights interpolate on a Three mesh",async()=>{
  const work=await mkdtemp(join(tmpdir(),"rio-dialogue-"));
  try {
    const frames=48000, wav=Buffer.alloc(44+frames*2);
    wav.write("RIFF");wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);
    wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(48000,24);
    wav.writeUInt32LE(96000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(frames*2,40);
    for(let i=0;i<frames;i++) wav.writeInt16LE(Math.round(1000*Math.sin(i*2*Math.PI*220/48000)),44+i*2);
    await writeFile(join(work,"line.wav"),wav);
    const face={channels:["jawOpen","eyeBlinkLeft","tongueOut"],unsupported_channels:["tongueOut"],
      fps:30,frame_count:30,times:Array.from({length:30},(_,i)=>i/30),
      weights:Array.from({length:30},(_,i)=>[i/29,0,0]),audio:{sha256:createHash("sha256").update(wav).digest("hex"),duration_s:1}};
    const input={id:"calibration",lines:[{id:"tone",speaker:"test",audio:"line.wav",captions:"cues.json",face:"face.json"}]};
    const save=(name,doc)=>writeFile(join(work,name),JSON.stringify(doc));
    await Promise.all([save("input.json",input),save("face.json",face),save("cues.json",[{start:0,end:1,text:"[tone]"}])]);
    const run=()=>spawnSync("python3",[fileURLToPath(new URL("./pack.py",import.meta.url)),join(work,"input.json"),join(work,"packed")],{encoding:"utf8"});
    const ok=run();assert.equal(ok.status,0,ok.stderr);
    const manifestFile=join(work,"packed","chapter.json"), receipt=await readFile(manifestFile,"utf8");
    const {lines:[line],faces}=JSON.parse(receipt);
    const bytes=new Uint8Array(await readFile(join(work,"packed",faces)));
    assert.equal(bytes.length,30);assert.deepEqual(line.channels,["jawOpen"]);
    assert.equal((await readFile(join(work,"packed",line.audio))).subarray(0,4).toString(),"OggS");
    const data=sampleFace(line,bytes,14.5/30,new Float32Array(1));assert.ok(Math.abs(data[0]-.5)<.002);
    const actor=new Group(), mesh=new Mesh();mesh.morphTargetDictionary={jaw_open:0};mesh.morphTargetInfluences=[.16];actor.add(mesh);
    const binding=bindFace(line.channels,{actor});binding.apply(data);assert.equal(mesh.morphTargetInfluences[0],data[0]);
    binding.reset();assert.equal(mesh.morphTargetInfluences[0],.16);
    const values=new Map([["aa",.1]]);
    const expressions={getValue:k=>values.get(k),setValue:(k,v)=>values.set(k,v)};
    const vrm=bindFace(line.channels,{expressions});vrm.apply(data);assert.equal(values.get("aa"),data[0]);
    vrm.reset();assert.equal(values.get("aa"),.1);
    await save("face.json",{...face,audio:{...face.audio,sha256:"unrelated"}});
    assert.notEqual(run().status,0);assert.equal(await readFile(manifestFile,"utf8"),receipt);
  }finally{await rm(work,{recursive:true,force:true});}
});
