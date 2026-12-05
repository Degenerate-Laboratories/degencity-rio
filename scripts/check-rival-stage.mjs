// Exercise the real stage and Three.js scene graph without a renderer or asset fetches.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import * as T from "three/webgpu";

const source=new URL("../src/campaign/rival-epilogue.ts",import.meta.url).href;
const three=import.meta.resolve("three/webgpu");
const doubles={
  "../client/cast-person":`import {Group} from "${three}";
    export class CastPerson {
      root=new Group(); actor={root:this.root,bone(){}};
      constructor(id,kind,parent){this.id=id;parent.add(this.root);}
      dispose(){this.root.removeFromParent();}
    }`,
  "../gyms/combat/weapon-art":"export const createWeaponArt=()=>{};",
  "../story/performance":"export const performer=()=>()=>{};",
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
    if(context.parentURL!==source||!/^\.{1,2}\//.test(id))return next(id,context);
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
    for(const match of row.matchAll(/^\| `(rival-[\w-]+)` \| (.*?) \| (.*)$/gm)){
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
let master;
for(const {id,scenes,lines} of cuts){
  const scene=new T.Scene();
  let camera;
  const stage=rivalEpilogue({scene,travel(){},shot(from,to){camera={from,to};}});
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
      if(table){if(previousTable)assert.equal(table,previousTable,"rebuilt the shared table");previousTable=table;}
      if(s.id in returns){
        assert.ok(table?.visible,"shared table is missing");
        assert.equal(table.children.filter(p=>p.name==="Rival dining chair"&&p.visible).length,returns[s.id],"visible chairs");
        if(s.id!=="rival-betrayal"){
          const pose=[...camera.from.toArray(),...camera.to.toArray()];
          master??=pose;assert.deepEqual(pose,master,"master camera moved between table scenes");
        }
      }else assert.ok(!table?.visible,"table visible outside a table scene");
      staged++;
    });
    for(const l of lines.filter(l=>l.start>=s.start&&l.start<s.end)){
      verify(id+" "+s.id+" "+l.who,()=>{
        for(const at of [l.start,(l.start+l.end)/2,Math.min(l.end,s.end)-.01])stage.shot(s.id,at-s.start,l.who,.4);
        if(!s.black)assert.ok(scene.getObjectByName(l.who)?.visible,"no visible cast member");
        spoken++;
      });
    }
  }
  for(const l of lines)verify(id+" "+l.who,()=>assert.ok(scenes.some(s=>l.start>=s.start&&l.start<s.end),"line is outside every scene"));
  await new Promise(resolve=>setImmediate(resolve));
  stage.dispose();
  verify(id,()=>assert.equal(scene.children.length,0,"stage left objects behind"));
  console.log(`${id} · ${staged}/${scenes.length} scenes staged · ${spoken}/${lines.length} lines cast`);
}
if(failures.length){for(const failure of failures)console.error("FAIL "+failure);process.exitCode=1;}
else console.log("PASS rival stage · "+(brief?"owner’s scene list":"shipped timeline"));
