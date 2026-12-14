// Build the pure exports for Node with Vite's SSR transform. No browser or server is started.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {build} from "vite";

const root=fileURLToPath(new URL("../",import.meta.url));
const result=await build({
  root,configFile:false,logLevel:"error",
  plugins:[{
    name:"rival-climb-logic",
    resolveId(id){if(id==="virtual:climb-logic")return "\0"+id;},
    load(id){
      if(id==="\0virtual:climb-logic")return `
        export {climbTuning,roadLine,rivalMap,residentDown,climbBlastDamage,saveRivalRecovery,seedRivalRecovery,carryYardProgress} from "/src/campaign/rival-climb.ts";
        export {rivalAssault} from "/src/campaign/rival-assault.ts";
        export {crewNav} from "/src/campaign/crew-nav.ts";
        export {mark,ridge} from "/src/campaign/coruja-set.ts";
        export {compoundObjective} from "/src/campaign/compound.ts";
        export {Scene} from "three/webgpu";
        export {prepareGangFinale,G9} from "/src/campaign/gang-finale.ts";
        export {raidEntryClear,raidPacing} from "/src/campaign/raid-combat.ts";
        export {assaultTuning} from "/src/campaign/coruja-crew.ts";
        export {readCampaign,freshCampaign} from "/src/campaign/save.ts";
      `;
    },
  }],
  build:{ssr:true,write:false,rolldownOptions:{input:"virtual:climb-logic"}},
});
const chunk=result.output.find(file=>file.type==="chunk"&&file.isEntry);
const code=chunk.code.replaceAll(/(from\s*|import\s*)["'](three[^"']*)["']/g,(_,prefix,id)=>prefix+JSON.stringify(import.meta.resolve(id)));
let logic;
try{logic=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));}
catch(error){throw new Error("Could not load the climb checks: "+error.message.slice(0,240));}
const {roadLine,rivalMap,residentDown,climbBlastDamage,saveRivalRecovery,seedRivalRecovery,readCampaign,freshCampaign}=logic;
const bend=roadLine([{x:0,z:0},{x:0,z:10},{x:0,z:10},{x:10,z:10}]);
assert.equal(bend.length,20);
assert.deepEqual(bend.nearest({x:4,z:9}),{m:14,off:1});
assert.equal(bend.nearest({x:4,z:9},0,10).m,9);
assert.ok(Math.hypot(bend.at(9.999,2).x-bend.at(10.001,2).x,bend.at(9.999,2).z-bend.at(10.001,2).z)<.01);
assert.deepEqual(bend.corners,[10]);
const {path,top,stops,sites,marks,roadPoints,guides}=rivalMap();
assert.equal(roadPoints,41);
assert.ok(Math.abs(top-418)<2);
assert.ok(Math.abs((path.length-top)-110)<7);
assert.ok(sites.length>=20&&sites.length<=27);
assert.ok(stops.slice(1).every(m=>guides.includes(m)));
assert.ok(path.corners.filter(c=>c>=14&&c<path.length-14).every(c=>sites.some(m=>Math.abs(c-m)<=9)));
assert.ok(Math.max(...sites.slice(1).map((m,i)=>m-sites[i]))<33);
assert.ok(climbBlastDamage(0)>=100&&climbBlastDamage(3)>0&&climbBlastDamage(9)===0);
const state={...freshCampaign(),opening:"routes",track:"rival",flags:{rivalClimbing:true},steps:{rival:9}};
const lines=[],shouts=[],at={x:0,y:0,z:0};
let saves=0;
const ctx={state,say:(...line)=>lines.push(line),shout:(_at,kind)=>shouts.push(kind),save:()=>saves++};
const kit=[{id:"launcher",ammo:1,reserve:4}];
saveRivalRecovery(state,kit,700,marks[0],true);
for(let i=0;i<7;i++)residentDown(ctx,at);
assert.equal(state.steps.rivalResidents,5);
assert.equal(lines.length,1);
assert.equal(shouts.length,5);
assert.equal(saves,5);
state.steps["morro:0:0"]=0;
state.steps.rivalClimbStop=1;kit[0].reserve=3;
saveRivalRecovery(state,kit,500,marks[1]);
kit[0].reserve=0;
const copy=readCampaign(JSON.parse(JSON.stringify(state)));
assert.deepEqual(copy.rivalRecovery.foot.kit,[{id:"launcher",ammo:1,reserve:4}]);
assert.equal(copy.rivalRecovery.foot.campaign.steps["morro:0:0"],undefined);
assert.equal(copy.rivalRecovery.foot.campaign.steps.rivalResidents??0,0);
assert.equal(copy.rivalRecovery.foot.cash,700);
assert.equal(copy.rivalRecovery.last.campaign.steps["morro:0:0"],0);
assert.equal(copy.rivalRecovery.last.campaign.steps.rivalClimbStop,1);
assert.equal(copy.rivalRecovery.last.kit[0].reserve,3);
assert.equal(copy.rivalRecovery.last.cash,500);
const yard={...freshCampaign(),opening:"routes",track:"rival",flags:{rivalAssault:true,ridgeEast:true,farofaFree:true},
  steps:{rival:9,rivalResidents:4,rivalCorujas:35,rivalPosts:9,rivalCompoundStop:2,"morro:0:0":0},
  rivalGuards:[{key:"ridge-tower",x:1,y:2,z:3,yaw:4,health:66}],
  rivalPeople:[{x:2,z:3,yaw:4,health:0,sheltered:true}]};
seedRivalRecovery(yard,kit,500,marks[3]);
yard.steps.rivalCorujas=20;yard.rivalGuards[0].health=1;yard.rivalPeople[0].x=7;
const {foot,last}=readCampaign(JSON.parse(JSON.stringify(yard))).rivalRecovery;
assert.equal(foot.campaign.steps.rivalCorujas,70);
assert.equal(foot.campaign.steps.rivalPosts,0);
assert.equal(foot.campaign.steps.rivalResidents,0);
assert.equal(foot.campaign.steps["morro:0:0"],undefined);
assert.equal(foot.campaign.rivalPeople,undefined);
assert.equal(foot.campaign.rivalGuards,undefined);
assert.ok(foot.campaign.flags.rivalClimbing&&!foot.campaign.flags.ridgeEast&&!foot.campaign.flags.farofaFree);
assert.equal(last.campaign.steps.rivalCorujas,35);
assert.equal(last.campaign.steps.rivalPosts,9);
assert.equal(last.campaign.steps.rivalResidents,4);
assert.equal(last.campaign.rivalGuards[0].health,66);
assert.deepEqual(last.campaign.rivalPeople[0],{x:2,z:3,yaw:4,health:0,sheltered:true});
const gang={...freshCampaign(),opening:"routes",track:"gang",minutes:1968,
  flags:{gangConvoy:true,gangAlly:true,gangShoulder:true},steps:{gang:23,raidTank:72}};
logic.prepareGangFinale(gang);
assert.equal(gang.steps.gang,logic.G9.assault);
assert.equal(gang.steps.rivalCorujas,12);
assert.equal(gang.steps.raidTank,72);
assert.ok(gang.flags.gangAlly&&gang.flags.gangShoulder&&gang.flags.ridgeCommitted&&gang.flags.rivalAssault);
seedRivalRecovery(gang,kit,900,marks[3]);
gang.flags.ridgeEast=gang.flags.farofaFree=true;
gang.steps.rivalCorujas=8;
saveRivalRecovery(gang,kit,800,marks[3]);
const gangCopy=readCampaign(JSON.parse(JSON.stringify(gang)));
assert.equal(gangCopy.rivalRecovery.foot.campaign.minutes,1968);
assert.equal(gangCopy.rivalRecovery.foot.campaign.flags.rivalClimbing,undefined);
assert.equal(gangCopy.rivalRecovery.foot.campaign.flags.farofaFree,undefined);
assert.equal(gangCopy.rivalRecovery.last.campaign.flags.farofaFree,true);
assert.equal(gangCopy.rivalRecovery.last.campaign.steps.rivalCorujas,8);
assert.equal(logic.carryYardProgress(gangCopy,gangCopy.rivalRecovery.foot).campaign.steps.rivalCorujas,8);
assert.equal(gangCopy.notes["Aurélio’s Copa errands"],undefined);
state.track="police";state.steps.rivalResidents=0;residentDown(ctx,at);assert.equal(state.steps.rivalResidents,0);
console.log(`rival climb logic ok · ${top.toFixed(1)} m road · ${(path.length-top).toFixed(1)} m lane · ${sites.length} sites · climb and compound recovery · five-resident limit`);

const eye={x:0,y:1.55,z:0},feet={x:0,y:0,z:28};
const clear={ground:()=>0,raidInView:()=>true,streetBlocked:()=>false};
assert.equal(logic.raidPacing.distance,25);
assert.equal(logic.raidEntryClear(clear,eye,feet),false,"distant but visible");
assert.equal(logic.raidEntryClear({...clear,raidInView:()=>false},eye,feet),true);
assert.equal(logic.raidEntryClear({...clear,raidInView:()=>false},eye,{...feet,z:24}),false,"close even out of view");
assert.equal(logic.raidEntryClear({...clear,streetBlocked:(_x,z)=>z>=9&&z<=13},eye,feet),true,"wall between player and entry");
assert.equal(logic.raidEntryClear(clear,eye,feet,()=>true),true,"compound collision can supply cover");
assert.equal(logic.climbTuning.residents,5);
assert.equal(logic.climbTuning.openingAim,1);
assert.equal(logic.assaultTuning({track:"gang"}).openingAim,2);
assert.equal(logic.assaultTuning({track:"rival"}).alive,12);
console.log("raid entry logic ok · 25 m, view and cover checks · opening shooter caps");

// Run the actual yard state machine with a flat walk grid and a minimal HUD. No rig loads:
// a missing or slow model must never hold the wave ledger open.
const outputs=[];
class TextNode{constructor(text){this.textContent=text;}}
globalThis.Text=TextNode;
globalThis.document={
  getElementById:()=>({append(){}}),body:{append(){}},
  createElement(){const output={append(){},remove(){},hidden:false,textContent:""};outputs.push(output);return output;},
};
const {ridge,mark}=logic;
const posts=["bell","hut","cars","yard","hall","safe"].map((name,i)=>({
  ...mark(-16+i*2.2,10,name),key:"ridge-"+name,skin:"coruja-rider",yaw:0,
}));
function yardSim(track){
  let state={...freshCampaign(),opening:"routes",track,flags:{rivalAssault:true,ridgeEast:true,farofaFree:true},steps:{}};
  if(track==="gang")logic.prepareGangFinale(state);
  Object.assign(state.flags,{ridgeEast:true,farofaFree:true});
  const nav=logic.crewNav(ridge,()=>0,()=>false),player={...mark(20,9,"Yard"),mode:"foot",heading:-Math.PI/2};
  for(let i=0;!nav.grid&&i<250;i++)nav.tick(1);
  assert.ok(nav.grid,"yard grid built");
  let shots=0,n=0,peak=0;
  const deployed=new Set();
  const ctx={get state(){return state;},scene:new logic.Scene(),player,ground:()=>0,raidInView:()=>true,save(){},incoming(){shots++;}};
  let fight=logic.rivalAssault(ctx,nav,posts);
  function tick(){
    nav.tick(1);fight.update(1/60,true,true);
    peak=Math.max(peak,fight.live.size);n++;
    let aimed=0;
    for(const guard of fight.live.keys()){
      deployed.add(guard.post.key);
      if(guard.aimToken>0)aimed++;
    }
    assert.ok(aimed<=fight.aimLimit);

  }
  function until(test,frames=4200){
    for(let i=0;i<frames&&!test();i++)tick();
    assert.ok(test(),`${track} stalled at ${fight.left} left, ${fight.live.size} active, ${fight.waves} waves`);
  }
  assert.equal(fight.left,track==="gang"?12:70);
  for(let i=0;i<logic.assaultTuning(state).grace*60-1;i++)tick();
  assert.equal(shots,0,"opening approach has no incoming shots");
  until(()=>fight.live.size===(track==="gang"?6:posts.length));
  let expected=fight.left,restored=false;
  const ids=new Set();
  while(expected>0){
    until(()=>fight.live.size>0);
    const g=fight.live.keys().next().value;
    assert.ok(!ids.has(g.post.key),"a defeated defender cannot be issued again");
    ids.add(g.post.key);g.p.health=0;fight.castHit(g.p);
    tick();
    assert.equal(fight.left,--expected);
    assert.ok(outputs.some(output=>output.textContent==="Corujas left: "+expected));
    if(!restored&&fight.waves>0){
      const snapshot=logic.carryYardProgress(state,{campaign:{...state,steps:{...state.steps,rivalCorujas:70}},cash:0,kit:[]});
      assert.equal(snapshot.campaign.steps.rivalCorujas,expected);
      fight.dispose();state=readCampaign(JSON.parse(JSON.stringify(snapshot.campaign)));
      fight=logic.rivalAssault(ctx,nav,posts);restored=true;
      assert.equal(fight.left,expected,"save and retry preserve the current ledger");
    }
  }
  const waves=fight.waves;
  for(let i=0;i<900;i++)tick();
  assert.equal(fight.live.size,0);
  assert.equal(fight.reserve,0);
  assert.equal(deployed.size,track==="gang"?12:70,"all ledger entries were fielded");
  assert.equal(fight.waves,waves,"cleared yard stays clear");
  if(track==="gang"){
    assert.equal(waves,2);
    assert.equal(peak,6);
    assert.match(logic.compoundObjective(ctx)?.label,/framed photo/,"the last defender opens the photo discovery");
    ctx.state.flags.poolPhotoTaken=true;
    assert.equal(logic.compoundObjective(ctx),undefined,"the photograph opens the bedroom handoff");
  }else assert.ok(peak<=12);
  fight.dispose();
  console.log(`${track} yard ledger ok · ${deployed.size} unique defenders · peak ${peak} · ${n} simulation frames · ${nav.stats.sightRays} sight rays`);
}
yardSim("gang");
yardSim("rival");
