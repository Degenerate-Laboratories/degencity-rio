// The gang route's places on the Tabajaras (docs/GANG-ROUTE.md §3, src/campaign/gang-places.ts): every place well
// away from Bar do Aurélio, the boca on the Ladeira, the quadra level and at the road, no survey house on the court or
// the Casa, the back route and the walk up on open ground, and the G2 line clear of the bar. S2: every wing (the party
// laje, the rehearsal roof, Bar do Jurandir, the stash house, the lookout) as far from the bar, clear of survey houses,
// walked onto flush from its beco, and joined to the quadra by a walk with no house on it and no step a person can't take.
//   make check-gang-places
import {readFileSync,existsSync} from "node:fs";
import {createServer} from "vite";
const server=await createServer({configLoader:"runner",server:{middlewareMode:true},appType:"custom",logLevel:"error"});
const failures=[];
const fail=(what)=>{failures.push(what);console.log("  ✗ "+what);};
const ok=(what)=>console.log("  ✓ "+what);
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {gangCompound,opened}=await server.ssrLoadModule("/src/world/geography.ts");
  const g=await server.ssrLoadModule("/src/campaign/gang-places.ts");
  const {aurelioBar}=await server.ssrLoadModule("/src/campaign/rival-places.ts");
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const wings=["party","rehearsal","jurandir","stash","lookout"];
  const places={boca:gangCompound.boca,quadra:gangCompound.quadra,casa:gangCompound.casa,lurdinha:g.lurdinha,quadraGate:g.quadraGate,
    casaGate:g.casaGate,quadraKerb:g.quadraKerb,viatura:g.viaturaStop,speedBump:g.speedBump,neideKiosk:g.neideKiosk,
    ...Object.fromEntries(wings.map(w=>[w,gangCompound[w]]))};
  console.log("Distance from Bar do Aurélio (at least 365 m)");
  for(const [name,p] of Object.entries(places)){const d=gap(p,aurelioBar);(d>=365?ok:fail)(`${name} ${d.toFixed(0)} m`);}
  for(const [x,z] of [...g.casaWalk,...g.backRoute,...Object.values(g.wingWalks).flat()])if(gap({x,z},aurelioBar)<365)fail(`walk point (${x}, ${z}) ${gap({x,z},aurelioBar).toFixed(0)} m from the bar`);
  ok("walk and back-route points checked against the bar");

  // The Ladeira polyline (way 42161338 and 622500513, below the quadra bend).
  const ladeira=region.roads.filter(r=>/42161338|622500513/.test(String(r.id))).flatMap(r=>r.points.map(p=>({x:p[0]??p.x,z:p[1]??p.z})));
  const toLine=(p,line)=>{let best=Infinity;for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l));best=Math.min(best,Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t));}return best;};
  const separation=gap(g.neideKiosk,g.neideSkewers);
  (separation>1.8+1.5?ok:fail)(`Neide’s hold and skewer prompts are ${separation.toFixed(2)} m apart`);

  console.log("The boca box on the Ladeira");
  const off=toLine(g.bocaBox,ladeira);(off<4?ok:fail)(`boca box centre ${off.toFixed(1)} m from the Ladeira's centreline`);
  const bump=toLine(g.speedBump,ladeira);(bump<1?ok:fail)(`speed bump ${bump.toFixed(2)} m from the centreline`);

  console.log("The quadra pad");
  const q=gangCompound.quadra,c=Math.cos(q.yaw),s=Math.sin(q.yaw);
  const local=(x,z)=>({x:q.x+x*c+z*s,z:q.z-x*s+z*c});
  let lo=Infinity,hi=-Infinity;
  for(let x=-q.w/2;x<=q.w/2;x+=2)for(let z=-q.d/2;z<=q.d/2;z+=2){const p=local(x,z),h=region.terrainHeight(p.x,p.z);lo=Math.min(lo,h);hi=Math.max(hi,h);}
  (hi-q.y<=.3&&q.y-lo<=.3?ok:fail)(`court ground ${lo.toFixed(2)} to ${hi.toFixed(2)} m against the pad at ${q.y} m`);
  const gate=region.terrainHeight(g.quadraGate.x,g.quadraGate.z);
  const near=ladeira.reduce((b,p)=>gap(p,g.quadraGate)<gap(b,g.quadraGate)?p:b);
  const road=region.terrainHeight(near.x,near.z);
  (Math.abs(gate-road)<=.5?ok:fail)(`gate ${gate.toFixed(2)} m against the road beside it ${road.toFixed(2)} m`);
  const casa=gangCompound.casa,casaH=region.terrainHeight(casa.x,casa.z);
  (Math.abs(casaH-casa.y)<=.3?ok:fail)(`Casa lot ${casaH.toFixed(2)} m against ${casa.y} m`);

  console.log("No survey house on the court or the Casa");
  // Same rule as regional-city.ts: a house with an outline point within r + 3 of a forecourt pad is not built.
  const rects=[{name:"quadra",...q},{name:"casa",...casa},...wings.map(w=>({name:w,...gangCompound[w]}))];
  const corners=r=>{const c=Math.cos(r.yaw),s=Math.sin(r.yaw);return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>({x:r.x+a*r.w/2*c+b*r.d/2*s,z:r.z-a*r.w/2*s+b*r.d/2*c}));};
  const inside=(p,poly)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.z>p.z)!==(b.z>p.z)&&p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x)c=!c;}return c;};
  const cross=(a,b,c,d)=>{const o=(p,q,r)=>Math.sign((q.x-p.x)*(r.z-p.z)-(q.z-p.z)*(r.x-p.x));return o(a,b,c)!==o(a,b,d)&&o(c,d,a)!==o(c,d,b);};
  const overlap=(A,B)=>A.some(p=>inside(p,B))||B.some(p=>inside(p,A))||A.some((a,i)=>B.some((b,j)=>cross(a,A[(i+1)%A.length],b,B[(j+1)%B.length])));
  const size=region.cellSize;let houses=0,clash=0;
  for(const r of rects){
    const box=corners(r);
    const cells=new Set(box.map(p=>Math.floor(p.x/size)+"_"+Math.floor(p.z/size)));
    for(const key of cells){
      const file=`src/world/data/blocks/${key}.json`;if(!existsSync(file))continue;
      const [i,j]=key.split("_").map(Number),ox=i*size,oz=j*size;
      for(const [id,,ring] of JSON.parse(readFileSync(file,"utf8"))){
        const outline=[];for(let k=0;k+1<ring.length;k+=2)outline.push({x:ox+ring[k]/2,z:oz+ring[k+1]/2});
        if(outline.length<3)continue;
        if(region.pads.some(p=>!p.level&&outline.some(o=>Math.hypot(o.x-p.x,o.z-p.z)<p.r+3))||opened.has(String(id)))continue;
        houses++;
        if(overlap(outline,box)){clash++;fail(`survey house ${id} stands on the ${r.name}`);}
      }
    }
  }
  if(!clash)ok(`${houses} standing houses in the cells, none on the court, the Casa or a wing`);

  console.log("Walkable on foot");
  const walk=(line,name)=>{
    let bad=0,steps=0;
    for(let i=1;i<line.length;i++){const [ax,az]=line[i-1],[bx,bz]=line[i],n=Math.ceil(Math.hypot(bx-ax,bz-az)/1.5);
      for(let k=0;k<=n;k++){const x=ax+(bx-ax)*k/n,z=az+(bz-az)*k/n;steps++;if(!region.canMove(x,z,.3,false)){bad++;if(bad<4)console.log(`    blocked at (${x.toFixed(1)}, ${z.toFixed(1)})`);}}}
    (bad===0?ok:fail)(`${name}: ${steps-bad} of ${steps} points open`);
  };
  walk(g.backRoute,"back route");
  walk([...g.backRoute].reverse(),"back route, down");
  walk(g.casaWalk,"quadra gate to the Casa");

  console.log("Each wing joined to the quadra (no survey house on the walk, no step a person can't take: 0.5 m in 10 cm)");
  // Survey houses still standing, by cell, for the walks.
  const standing=new Map();
  const housesIn=(x,z)=>{const key=Math.floor(x/size)+"_"+Math.floor(z/size);if(!standing.has(key)){const file=`src/world/data/blocks/${key}.json`,[i,j]=key.split("_").map(Number);
    standing.set(key,existsSync(file)?JSON.parse(readFileSync(file,"utf8")).flatMap(([id,,ring])=>{const o=[];for(let k=0;k+1<ring.length;k+=2)o.push({x:i*size+ring[k]/2,z:j*size+ring[k+1]/2});
      return o.length<3||opened.has(String(id))||region.pads.some(p=>!p.level&&o.some(v=>Math.hypot(v.x-p.x,v.z-p.z)<p.r+3))?[]:[{id,o}];}):[]);}return standing.get(key);};
  const houseAt=(x,z)=>{for(const dx of [-size,0,size])for(const dz of [-size,0,size])for(const h of housesIn(x+dx,z+dz))if(inside({x,z},h.o))return h.id;};
  // A wing's own floor is walked on, not the slope under it.
  const setFloor=(x,z)=>{for(const w of wings){const r=gangCompound[w],c=Math.cos(r.yaw),s=Math.sin(r.yaw),dx=x-r.x,dz=z-r.z,lx=dx*c-dz*s,lz=dx*s+dz*c;
    if(Math.abs(lx)<=r.w/2&&Math.abs(lz)<=r.d/2)return r.y;
    // Its ramp up from the beco (gang-places.ts wingApproaches), as gang-wings.ts builds it.
    const ap=g.wingApproaches[w];
    if(ap){const [ax,az]=ap.a,[bx,bz]=ap.b,len=Math.hypot(bx-ax,bz-az),t=((lx-ax)*(bx-ax)+(lz-az)*(bz-az))/(len*len),side=Math.abs((lx-ax)*(bz-az)-(lz-az)*(bx-ax))/len;
      if(t>=0&&t<=1&&side<=ap.half){const foot=region.terrainHeight(r.x+ax*c+az*s,r.z-ax*s+az*c);return foot+(r.y-foot)*t;}}
    // The lookout's plank ramp (gang-wings.ts buildLookout): from the path 9.5 m west of the deck up to its edge.
    if(w==="lookout"&&lx>=-9.5&&lx<-1.6&&Math.abs(lz)<=.55){const foot=region.terrainHeight(r.x-9.5*c,r.z+9.5*s);return foot+(r.y-foot)*(lx+9.5)/7.9;}}};
  const linkTo={jurandir:[],rehearsal:[],party:[],stash:[],lookout:g.casaWalk};
  for(const [name,line] of [...Object.entries(g.wingWalks),["back route",g.backRoute]]){
    const full=[...(linkTo[name]??[]),...line];let where,worst=0,hit=new Set(),length=0;
    for(let i=1;i<full.length;i++){const [ax,az]=full[i-1],[bx,bz]=full[i],n=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)*10));length+=Math.hypot(bx-ax,bz-az);
      let prev=setFloor(ax,az)??region.terrainHeight(ax,az);
      for(let k=1;k<=n;k++){const x=ax+(bx-ax)*k/n,z=az+(bz-az)*k/n,h=setFloor(x,z)??region.terrainHeight(x,z);if(Math.abs(h-prev)>worst){worst=Math.abs(h-prev);where=[x.toFixed(1),z.toFixed(1),prev.toFixed(2),h.toFixed(2)];}prev=h;const id=houseAt(x,z);if(id!==undefined)hit.add(id);}}
    (hit.size?fail:ok)(`${name}: ${length.toFixed(0)} m from the ${!linkTo[name]?"Ladeira":linkTo[name].length?"quadra by the Casa":"quadra gate"}${hit.size?", through survey houses "+[...hit].join(", "):", no house on it"}`);
    (worst<=.5?ok:fail)(`${name}: largest step ${worst.toFixed(2)} m in 10 cm${worst>.5?" at "+where.join(" "):""}`);
  }
  console.log("Each wing walked onto flush from its beco (within 0.5 m)");
  const entries={party:[-905,5444],rehearsal:[-968,5468],stash:[-1041.9,5410],jurandir:[-1001.6,5500]};
  for(const [name,[x,z]] of Object.entries(entries)){const d=region.terrainHeight(x,z)-gangCompound[name].y;(Math.abs(d)<=.5?ok:fail)(`${name}: beco ${d>=0?"+":""}${d.toFixed(2)} m against its floor at ${gangCompound[name].y} m`);}

  console.log("The G2 line keeps clear of the bar (300 m)");
  const {courseThrough}=await server.ssrLoadModule("/src/world/circuits.ts");
  const course=courseThrough(g.driveRoute.map(p=>[p.x,p.z]));
  const closest=Math.min(...course.map(p=>gap(p,aurelioBar)));
  (closest>=300?ok:fail)(`closest point of the ${course.length}-point line is ${closest.toFixed(0)} m from the bar`);

  console.log("Hospital do Leme walkout and the convoy approach");
  const {clinicExit}=await server.ssrLoadModule("/src/campaign/gang-clinic.ts");
  const {convoyArrival,convoyKerb,convoyRoute}=await server.ssrLoadModule("/src/campaign/gang-convoy.ts");
  const {compoundGate,makeRidgeSet,ridge,mark}=await server.ssrLoadModule("/src/campaign/coruja-set.ts");
  const samples=Array.from({length:61},(_,i)=>{
    const t=i/60,x=clinicExit.x+(convoyKerb.x-clinicExit.x)*t,z=clinicExit.z+(convoyKerb.z-clinicExit.z)*t;
    return {x,z,y:region.groundHeight(x,z)};
  });
  const walkable=samples.every((p,i)=>region.canMove(p.x,p.z,.5)&&(!i||Math.abs(p.y-samples[i-1].y)<.18));
  (walkable?ok:fail)(`${gap(clinicExit,convoyKerb).toFixed(1)} m from the clinic exit to the convoy on walkable ground`);
  const route=convoyRoute();
  if(!route)fail("The convoy has no route");
  else{
    const {x,z,yaw}=convoyArrival(route);
    (region.canMove(x,z,.5)&&z>compoundGate.z+2?ok:fail)("Arrival clear of the Alto da Coruja gate wall");
    (Number.isFinite(yaw)&&gap({x,z},compoundGate)<18?ok:fail)("Arrival faces the convoy within reach of the assault action");
    const launcher=route.at(route.gate-13),gun=route.at(route.gate-46);
    const clear=Array.from({length:20},(_,i)=>{
      const t=i/20,px=gun.x+(launcher.x-gun.x)*t,pz=gun.z+(launcher.z-gun.z)*t;
      return region.canMove(px,pz,.3);
    }).every(Boolean);
    (clear?ok:fail)("Last launcher can be seen from the pickup's stand-off");
  }

  console.log("Alto da Coruja east wicket and kennel");
  const {gangWicketPositions}=await server.ssrLoadModule("/src/campaign/rival-assault.ts");
  const {gangKennel}=await server.ssrLoadModule("/src/campaign/compound.ts");
  const {walkGrid}=await server.ssrLoadModule("/src/campaign/crew-nav.ts");
  // The geometry check only uses floor and collision. Provide inert canvas and image elements for signage.
  const gradient={addColorStop(){}};
  const brush=new Proxy({}, {get:()=>()=>gradient});
  globalThis.document={createElement:()=>({getContext:()=>brush}),createElementNS:()=>new EventTarget()};
  const set=makeRidgeSet();
  const ground=(x,z)=>set.heightAt(x,z)??region.groundHeight(x,z);
  const blocked=(x,z,r)=>set.blocks(x,z,r)||!region.canMove(x,z,r);
  (blocked(ridge.x+36,ridge.z+6,.29)?ok:fail)("Closed wicket blocks the player");
  set.openDoors(false,true,false,false);
  function wicketWalk(name,line){
    let worst=0,obstructed=false;
    for(let i=1;i<line.length;i++){
      const [ax,az]=line[i-1],[bx,bz]=line[i],n=Math.ceil(Math.hypot(bx-ax,bz-az)/.05);
      let previous=ground(ridge.x+ax,ridge.z+az);
      for(let j=0;j<=n;j++){
        const x=ridge.x+ax+(bx-ax)*j/n,z=ridge.z+az+(bz-az)*j/n,y=ground(x,z);
        worst=Math.max(worst,Math.abs(y-previous));
        obstructed||=blocked(x,z,.29);
        previous=y;
      }
    }
    (!obstructed&&worst<=.26?ok:fail)(`${name}: largest step ${worst.toFixed(2)} m${obstructed?", collision blocks the path":""}`);
  }
  for(const x of [37.45,39.45,40.85])wicketWalk(`South approach at ${x} m to the open wicket`,[[x,11.25],[x,6.05],[33,6.05]]);
  wicketWalk("Rua Dom Hélder Câmara to the open wicket",[[40,-2.8],[40,6.05],[33,6.05]]);
  const {convoyWalk,frontWalk,summitWalk,stairWalk}=await server.ssrLoadModule("/src/campaign/rival-climb.ts");
  for(const [name,path] of Object.entries({convoyWalk,frontWalk,summitWalk,stairWalk})){
    wicketWalk(name+" arrows follow clear ground",path.map(([x,z])=>[x-ridge.x,z-ridge.z]));
  }
  const grid=walkGrid({x:ridge.x+16,z:ridge.z-3},53,49,ground,blocked);
  for(const _ of grid.build()){}
  for(const [i,{start,entry}] of gangWicketPositions.entries()){
    const a=grid.nearest(start),b=grid.nearest(entry);
    (!blocked(start.x,start.z,.3)&&grid.path(start,a,b)?ok:fail)(`Marimbondo ${i+1} can walk through the wicket`);
  }
  const dog=mark(22.7,10,"Farofa");
  const {x,z}=gangKennel;
  (!blocked(x,z,.35)&&dog.x>x&&dog.z===z?ok:fail)("Kennel interaction stands clear and faces Farofa");
  set.dispose();
}finally{await server.close();}
if(failures.length){console.log(`\n${failures.length} failed`);process.exit(1);}
console.log("\ngang places ok");
