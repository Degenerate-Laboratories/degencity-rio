// The gang route's places on the Tabajaras (docs/GANG-ROUTE.md §3, src/campaign/gang-places.ts): every place well
// away from Bar do Aurélio, the boca on the Ladeira, the quadra level and at the road, no survey house on the court or
// the Casa, the back route and the walk up on open ground, and the G2 line clear of the bar.
//   make check-gang-places
import {readFileSync,existsSync} from "node:fs";
import {createServer} from "vite";
const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
const failures=[];
const fail=(what)=>{failures.push(what);console.log("  ✗ "+what);};
const ok=(what)=>console.log("  ✓ "+what);
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {gangCompound}=await server.ssrLoadModule("/src/world/geography.ts");
  const g=await server.ssrLoadModule("/src/campaign/gang-places.ts");
  const {aurelioBar}=await server.ssrLoadModule("/src/campaign/rival-places.ts");
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const places={boca:gangCompound.boca,quadra:gangCompound.quadra,casa:gangCompound.casa,lurdinha:g.lurdinha,quadraGate:g.quadraGate,
    casaGate:g.casaGate,quadraKerb:g.quadraKerb,viatura:g.viaturaStop,speedBump:g.speedBump};
  console.log("Distance from Bar do Aurélio (at least 365 m)");
  for(const [name,p] of Object.entries(places)){const d=gap(p,aurelioBar);(d>=365?ok:fail)(`${name} ${d.toFixed(0)} m`);}
  for(const [x,z] of [...g.casaWalk,...g.backRoute])if(gap({x,z},aurelioBar)<365)fail(`walk point (${x}, ${z}) ${gap({x,z},aurelioBar).toFixed(0)} m from the bar`);
  ok("walk and back-route points checked against the bar");

  // The Ladeira polyline (way 42161338 and 622500513, below the quadra bend).
  const ladeira=region.roads.filter(r=>/42161338|622500513/.test(String(r.id))).flatMap(r=>r.points.map(p=>({x:p[0]??p.x,z:p[1]??p.z})));
  const toLine=(p,line)=>{let best=Infinity;for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l));best=Math.min(best,Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t));}return best;};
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
  const rects=[{name:"quadra",...q},{name:"casa",...casa}];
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
        if(region.pads.some(p=>!p.level&&outline.some(o=>Math.hypot(o.x-p.x,o.z-p.z)<p.r+3)))continue;
        houses++;
        if(overlap(outline,box)){clash++;fail(`survey house ${id} stands on the ${r.name}`);}
      }
    }
  }
  if(!clash)ok(`${houses} standing houses in the cells, none on the court or the Casa`);

  console.log("Walkable on foot");
  const walk=(line,name)=>{
    let bad=0,steps=0;
    for(let i=1;i<line.length;i++){const [ax,az]=line[i-1],[bx,bz]=line[i],n=Math.ceil(Math.hypot(bx-ax,bz-az)/1.5);
      for(let k=0;k<=n;k++){const x=ax+(bx-ax)*k/n,z=az+(bz-az)*k/n;steps++;if(!region.canMove(x,z,.3,false)){bad++;if(bad<4)console.log(`    blocked at (${x.toFixed(1)}, ${z.toFixed(1)})`);}}}
    (bad===0?ok:fail)(`${name}: ${steps-bad} of ${steps} points open`);
  };
  walk(g.backRoute,"back route");
  walk(g.casaWalk,"quadra gate to the Casa");

  console.log("The G2 line keeps clear of the bar (300 m)");
  const {courseThrough}=await server.ssrLoadModule("/src/world/circuits.ts");
  const course=courseThrough(g.driveRoute.map(p=>[p.x,p.z]));
  const closest=Math.min(...course.map(p=>gap(p,aurelioBar)));
  (closest>=300?ok:fail)(`closest point of the ${course.length}-point line is ${closest.toFixed(0)} m from the bar`);
}finally{await server.close();}
if(failures.length){console.log(`\n${failures.length} failed`);process.exit(1);}
console.log("\ngang places ok");
