// Exercise the real stage and Three.js scene graph without a renderer or asset fetches.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import * as T from "three/webgpu";

const source=new URL("../src/campaign/rival-epilogue.ts",import.meta.url).href;
const yachtSource=new URL("../src/campaign/yacht-party.ts",import.meta.url).href;
const three=import.meta.resolve("three/webgpu");
const doubles={
  "../client/cast-person":`import {Group} from "${three}";
    export const people=new Set();
    export class CastPerson {
      root=new Group(); actor={root:this.root,bone(){}};
      constructor(id,kind,parent){this.id=id;this.root.userData.person=this;parent.add(this.root);}
      swimAt(pose,x,z){this.pose=pose;this.root.position.set(x,0,z);}
      dispose(){this.root.removeFromParent();}
    }`,
  "../gyms/combat/weapon-art":"export const createWeaponArt=()=>{};",
  "../story/performance":"export const performer=()=>()=>{},speak=()=>()=>{};",
  "./dopa-station":`import {Group} from "${three}";
    export const dopaStationKit=()=>({finish:()=>({group:new Group(),dispose(){}})});`,
  "./dopa-rooms":"export const serviceWindow={x:0,z:0};",
  "./police-places":"export const policeStation={x:5,z:1},stationExit={x:7,z:3};",
  "./police-world":"export const yachtShot=()=>({x:0,y:2,z:0});",
  "../world/marina-shore":"export const charterBerth={yaw:.4};",
  "./gang-places":"export const casaRoof=3,casaFrame={},gangCompound={casa:{w:8,y:6}},frameMark=(_,x,z)=>({x,z});",
  "./gang-wounds":"export const dressWound=()=>{},noWings=()=>{},bower=()=>()=>{},reach=()=>{};",
  "./gang-compound":`import {Group} from "${three}";
    export const buildCasa=()=>({group:Object.assign(new Group(),{name:"Casa do Neblina"})}),disposeSet=set=>set.group.removeFromParent();`,
  "./courtyard-water":"export const waterline=-.1;",
  "../world/regional":"export const region={corujaGrade:0};",
  "./coruja-set":`export const mark=(x,z,name)=>({x:1078+x,z:4996+z,name});
    export const dinner=mark(-17,-19,"Aurélio’s table");`,
  "./coruja-house":"export const suiteLevel=4.32;",
  "./fetch":`export function waitForDog(load){
    let ready=false;return ()=>{if(!ready){ready=true;void load();}return "ready";};
  }`,
  "./ending-stage":`import {Group} from "${three}";
    export async function dogActor(){const root=new Group();return {root,at(){},dispose(){root.removeFromParent();}};}`,
  "./police-wardrobe":"export const dressForScene=()=>{};",
};
registerHooks({
  resolve(id,context,next){
    if((context.parentURL!==source&&context.parentURL!==yachtSource)||!/^\.{1,2}\//.test(id))return next(id,context);
    if(id in doubles)return {url:"data:text/javascript,"+encodeURIComponent(doubles[id]),shortCircuit:true};
    return next(id+".ts",context);
  },
  load(url,context,next){
    if(url!==source)return next(url,context);
    return {format:"module-typescript",source:"import.meta.env={DEV:true};\n"+readFileSync(new URL(url),"utf8"),shortCircuit:true};
  },
});
const {rivalEpilogue}=await import(source);
const brief=process.argv.includes("--brief");
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
function fromBrief(){
  const section=read("../docs/ENDINGS.md").split("## The two rival endings are one table")[1].split("## How every ending is told")[0];
  const rows=section.split(/^### Rival · /m).slice(1);
  return rows.map(row=>{
    const id="rival-"+row.split(":")[0];
    const scenes=[],lines=[];
    for(const match of row.matchAll(/^\| `(rival-[\w-]+|gang-yacht-party|gang-bruna-date)` \| (.*?) \| (.*)$/gm)){
      const [,name,where,action]=match;
      if(name==="rival-spare-order")continue;
      const start=scenes.length*30;
      scenes.push({id:name,start,end:start+30,black:where==="Black"});
      let t=start+1;
      for(const [,who] of action.matchAll(/\*\*(Narrator|Léo|Luana|Tomé|Seu Aurélio|Nando)\*\*/g)){
        lines.push({who,start:t,end:t+1});t+=3;
      }
    }
    return {id,scenes,lines};
  });
}
const cuts=brief?fromBrief():JSON.parse(read("../public/film/endings/timeline.json")).cuts.filter(c=>c.id.startsWith("rival-"));
assert.deepEqual(cuts.map(c=>c.id).sort(),["rival-kill","rival-spare"]);
const failures=[];
const verify=(label,test)=>{try{test();}catch(error){failures.push(label+" · "+error.message);}};
const returns={
  "rival-spare-yard":5,"rival-spare-table":7,"rival-spare-feast":12,
  "rival-inherits":6,"rival-shoulder":6,"rival-money":4,"rival-supper":4,"rival-decision":4,
  "rival-betrayal":3,"rival-takeover":3,"rival-mirror":2,"rival-chair":2,
};
const masters=new Map();
const guests={"rival-inherits":8,"gang-four":4,"gang-two":2,"rival-chair":1};
const gangCuts=JSON.parse(read("../public/film/endings/gang-timeline.json")).cuts;
for(const cut of brief?cuts:[...cuts,...gangCuts]){
  const gang=gangCuts.includes(cut),{id,scenes,lines}=cut;
  const seats=gang?{"rival-spare-yard":5,"rival-spare-feast":12,"rival-inherits":8,"gang-four":8,"gang-two":8,"rival-money":8,"rival-takeover":8,"rival-chair":8}:returns;
  const scene=new T.Scene();
  let camera;
  const stage=rivalEpilogue({scene,state:{track:gang?"gang":"rival",flags:{}},ground:()=>0,travel(){},shot(from,to){camera={from,to};}});
  assert.ok(scenes.length,id+" has no scenes");
  verify(id,()=>assert.throws(()=>stage.shot("rival-absent",0),/Unknown rival ending scene/));
  let staged=0,spoken=0,previousTable;
  for(const s of scenes){
    camera=undefined;
    verify(id+" "+s.id,()=>{
      stage.shot(s.id,0);
      assert.equal(!!camera,!s.black,s.black?"black scene called a world camera":"world scene has no camera");
      if(camera)assert.ok([...camera.from.toArray(),...camera.to.toArray()].every(Number.isFinite)&&camera.from.distanceTo(camera.to)>.1,"invalid camera");
      const table=scene.getObjectByName("Rival long table");
      const visible=scene.children.filter(p=>p.visible&&p.userData.person).map(p=>p.userData.person);
      assert.ok(visible.every(p=>p.sceneCast),"featured actors must keep their rigs across reverse angles");
      if(s.id==="rival-pool-fall"||s.id==="gang-shots"){
        const actor=name=>scene.getObjectByName(name)?.userData.person;
        assert.equal(actor("Léo")?.gesture,"sidearmIdle","wrong pose for the prop");
        if(s.id==="rival-pool-fall"){
          assert.deepEqual(actor("Tomé").filmImpacts.cues,gang?[2.2,2.63,3.06]:[4]);
        }else{
          assert.deepEqual(actor("Tiziu").filmImpacts.cues,[2]);
          assert.deepEqual(actor("Neblina").filmImpacts.cues,[3.05]);
        }
      }
      if(s.id==="gang-yacht-party"||s.id==="gang-bruna-date"){
        const deck=scene.getObjectByName("Maré Branca · Pluma Dourada");
        const guests=deck.children.filter(p=>p.visible&&p.userData.person);
        assert.equal(guests.length,8);
        assert.equal(deck.getObjectByName("Bruna").userData.person.id,"passista-gold");
        assert.equal(deck.getObjectByName("Léo").userData.person.gesture,s.id==="gang-bruna-date"?"idle":"samba2");
        assert.equal(stage.hour,16.2);
      }
      if(gang&&s.id in guests)assert.equal(visible.filter(p=>p.chair).length,guests[s.id],"occupied places at dinner");
      if(table){if(previousTable)assert.equal(table,previousTable,"rebuilt the shared table");previousTable=table;}
      if(s.id in seats){
        assert.ok(table?.visible,"shared table is missing");
        assert.equal(table.children.filter(p=>p.name==="Rival dining chair"&&p.visible).length,seats[s.id],"visible chairs");
        if(s.id!=="rival-betrayal"&&!(gang&&s.id==="rival-takeover")){
          const pose=[...camera.from.toArray(),...camera.to.toArray()];
          if(!masters.has(gang))masters.set(gang,pose);
          assert.deepEqual(pose,masters.get(gang),"master camera moved between table scenes");
        }
      }else assert.ok(!table?.visible,"table visible outside a table scene");
      staged++;
    });
    for(const l of lines.filter(l=>l.start>=s.start&&l.start<s.end)){
      verify(id+" "+s.id+" "+l.who,()=>{
        for(const at of [l.start,(l.start+l.end)/2,Math.min(l.end,s.end)-.01])stage.shot(s.id,at-s.start,l.who,.4);
        const voiceOver=l.who==="Narrator"&&(s.id==="gang-yacht-party"||s.id==="gang-bruna-date");
        if(!s.black&&!voiceOver)assert.ok(scene.getObjectByName(l.who)?.visible,"no visible cast member");
        spoken++;
      });
    }
  }
  for(const l of lines)verify(id+" "+l.who,()=>assert.ok(scenes.some(s=>l.start>=s.start&&l.start<s.end),"line is outside every scene"));
  await new Promise(resolve=>setImmediate(resolve));
  stage.dispose();
  verify(id,()=>assert.equal(scene.children.length,0,"stage left objects behind"));
  console.log(`${gang?"gang ":""}${id} · ${staged}/${scenes.length} scenes staged · ${spoken}/${lines.length} lines cast`);
}
if(failures.length){for(const failure of failures)console.error("FAIL "+failure);process.exitCode=1;}
else console.log("PASS rival stage · "+(brief?"owner’s scene list":"shipped timeline"));
