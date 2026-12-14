// Exercise the actual schedulers against a controllable Web Audio clock. A long
// break outside a venue used to schedule all the missing beats on one frame.
import assert from "node:assert/strict";
import {registerHooks} from "node:module";

registerHooks({
  resolve(id,context,next){
    return next(id.startsWith(".")&&!id.endsWith(".ts")?id+".ts":id,context);
  },
});
const {createCitySound}=await import("../src/client/city-sound.ts");
const starts=[],stops=[],fetches=[];
const param=()=>({
  setValueAtTime(){return this;},setTargetAtTime(){return this;},
  exponentialRampToValueAtTime(){return this;},linearRampToValueAtTime(){return this;},
});
const node=()=>({
  context:ctx,connect(output){return output;},gain:param(),pan:param(),frequency:param(),playbackRate:param(),
  threshold:param(),knee:param(),ratio:param(),attack:param(),release:param(),
  setPeriodicWave(){this.engine=true;},
  start(){starts.push(this.buffer?.file??(this.engine?"rev":"other"));},
  stop(){stops.push(this.buffer?.file);},
});
const ctx={
  currentTime:0,sampleRate:48000,createGain:node,createOscillator:node,createPeriodicWave:node,
  createBufferSource:node,createBiquadFilter:node,createStereoPanner:node,createDynamicsCompressor:node,
  createBuffer(){return {getChannelData:()=>new Float32Array(500)};},
  async decodeAudioData(file){return {file};},
};
globalThis.window={rioAudioContext:ctx};
globalThis.document={baseURI:"https://local.test/"};
globalThis.fetch=async url=>{
  fetches.push(url.pathname);
  return {ok:true,json:()=>({}),arrayBuffer:()=>url.pathname.split("/").pop()};
};

const sound=createCitySound(),club={x:0,z:0},meet={pad:{x:20,z:0}};
sound.start();sound.listen(0,0,0);sound.party();
starts.length=0;
ctx.currentTime=720;sound.party(club);
assert.ok(starts.length>0&&starts.length<=3,"Returning after 12 minutes should schedule just the next beat");
sound.hush();starts.length=0;
ctx.currentTime=3600;sound.listen(0,0,0);sound.party(club);
assert.ok(starts.length<=3,"Resuming a long pause should discard missed notes");

starts.length=fetches.length=stops.length=0;
function tick(seconds,race){
  ctx.currentTime=3601+seconds;
  sound.party(undefined,meet,race);
}
tick(0);await new Promise(setImmediate);
for(const t of [.1,.25,.65,1])tick(t);
assert.equal(fetches.length,5);
assert.deepEqual(starts,["quadra-court-crowd.ogg","rev","rev","deck-party-whoop.ogg"]);
const race={state:"countdown"};
tick(2,race);tick(3.4,race);
starts.length=0;
race.state="running";tick(5,race);tick(5.05,race);
assert.deepEqual(starts,["rev","rev","deck-party-whoop.ogg"],"Only one launch cue");
tick(7,race);
assert.match(starts.at(-1),/deck-cheer/);
sound.hush();assert.ok(stops.includes("quadra-court-crowd.ogg"));
sound.listen(0,0,0);starts.length=0;tick(3600,race);
assert.deepEqual(starts,["quadra-court-crowd.ogg"]);
assert.equal(fetches.length,5,"Reuse decoded clips on re-entry");
sound.party();sound.muted=true;tick(4200,race);
assert.equal(starts.length,1,"Muted meet stays silent");
console.log("PASS race meet crowd, revs, flag cue, pause, re-entry, mute and bounded club scheduler");
