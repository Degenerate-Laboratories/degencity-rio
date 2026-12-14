import assert from "node:assert/strict";
import {crewNav,walkGrid} from "../src/campaign/crew-nav.ts";

const from={x:0,z:1},to={x:4,z:1},ground=(x,z)=>x>=2.5?(z===2?.5:1):0;
const blocked=(x,z)=>Math.abs(x-2)<.2&&z<1.8;
const g=walkGrid({x:0,z:0},9,5,ground,blocked);
for(const _ of g.build()){}
const a=g.nearest(from),b=g.nearest(to),path=g.path(from,a,b);
assert.deepEqual(path.at(-1),to);
assert.ok(path.some(p=>p.z===2),"the route uses the only open crossing");
assert.ok(path.length<12,"A* route was smoothed");
assert.deepEqual(g.path(from,a,a),[from]);
const closed=walkGrid({x:0,z:0},9,5,ground,x=>Math.abs(x-2)<.2);
for(const _ of closed.build()){}
assert.equal(closed.path(from,closed.nearest(from),closed.nearest(to)),undefined);
const ledge=walkGrid({x:0,z:0},9,5,x=>x>=2?.51:0,()=>false);
for(const _ of ledge.build()){}
assert.equal(ledge.path(from,ledge.nearest(from),ledge.nearest(to)),undefined);
let gate=true;
const solid=(x,z,r)=>Math.abs(x-2)<=r+.05&&(gate||Math.abs(z-1)>1);
const nav=crewNav({x:0,z:0},()=>0,solid);
const ready=key=>{
  const prev=nav.version;
  nav.tick(key);
  assert.equal(nav.version,prev,"the whole site built in one tick");
  for(let i=0;i<1000&&nav.version===prev;i++)nav.tick(key);
  assert.equal(nav.version,prev+1);
};
const toGoal=()=>nav.route(from,g=>g.nearest(to));
ready(0);
assert.equal(toGoal(),undefined);
gate=false;
ready(1);
for(let i=0;i<2;i++)assert.deepEqual(toGoal().at(-1),to);
assert.equal(toGoal(),null,"path request limit");
nav.tick(1);
assert.deepEqual(toGoal().at(-1),to,"deferred requests resume next frame");
const hidden=crewNav({x:0,z:0},()=>0,(_x,_z,_r,y)=>y!==undefined);
while(!hidden.grid)hidden.tick(1);
const dest={x:16,z:4,y:1.2};
const detour=hidden.hunt({},from,dest,32);
assert.ok(detour?.length,"a failed visibility search still produces movement");
assert.ok(hidden.stats.sightRays<=32,"a hidden target cannot trigger an unbounded search");
const travel={x:1.6,y:0,z:1};
gate=true;
assert.equal(nav.advance(travel,[to],.1,3.6),false,"a closed gate blocks an old route immediately");
assert.deepEqual(travel,{x:1.6,y:0,z:1});
const lowCover=crewNav({x:0,z:0},ground,(x,_z,r,y)=>Math.abs(x-2)<.4+r&&(y===undefined||y<1.18));
assert.equal(lowCover.sees({x:1,y:1.3,z:1},{x:2.6,y:.82,z:1}),false,"crouch-height shot hits the planter");
assert.equal(lowCover.sees({x:1,y:1.3,z:1},{x:2.6,y:1.25,z:1}),true,"standing shot clears the cap");
console.log("crew nav check ok · wall detour, 0.5 m step, smoothing, disconnected goals, gate rebuild, path budget and stale-path collision");
