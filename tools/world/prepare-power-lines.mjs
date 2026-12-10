// Overhead power lines in the favelas. The formal city's supply runs underground, so it gets none; every favela street,
// lane and stair gets concrete poles, a bundle of sagging wires between consecutive poles, and service drops from each
// pole to the houses around it, with house-to-house tap wires reaching the homes no pole serves. Favela ground is the
// survey housing of Babilônia, Tabajaras and Cabritos (babilonia.ts masks) and Santa Marta's lanes.
// Run from the project root: node tools/world/prepare-power-lines.mjs [--check]  (make bake-power-lines)
// Writes src/world/data/power-lines.json in decimetres: poles [x,z,y,yaw (centiradians),junction], spans [a,b,wires,base],
// drops [x0,z0,y0,x1,z1,y1].
import {readFile,readdir,writeFile} from "node:fs/promises";
import {createServer} from "vite";

const SPACING=21, JITTER=8, SNAP=9, SPAN=36, DROP=15, TAP=11, CLEAR=2.4;
const mix=(seed,k)=>{let h=(seed^Math.imul(k+1,0x9e3779b1))>>>0;h=Math.imul(h^h>>>16,0x85ebca6b);h=Math.imul(h^h>>>13,0xc2b2ae35);return ((h^h>>>16)>>>0)/4294967296;};
const fnv=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;};
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:"custom",logLevel:"error"});
try{
  const {region,segmentProjection}=await server.ssrLoadModule("/src/world/regional.ts");
  const {insideShape,getDistrict,pedestrianRoads}=await server.ssrLoadModule("/src/world/geography.ts");
  const {settledBabilonia,underSurveyedRoof}=await server.ssrLoadModule("/src/world/babilonia.ts");
  const {siteDistance}=await server.ssrLoadModule("/src/world/coruja-site.ts");
  const {readStreetPlan,StreetHeights}=await server.ssrLoadModule("/src/world/street-plan.ts");
  // The drawn street surface, so a pole on a sidewalk stands on its paving.
  const bytes=await readFile("src/world/data/street-deck.bin");
  const deck=readStreetPlan(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  for(const [key,tile] of deck.tiles){
    const h=new Float32Array(tile.xy.length/2);
    for(let i=0;i<h.length;i++)h[i]=region.terrainHeight(tile.ix*deck.cell+tile.xy[2*i]/deck.scale,tile.iz*deck.cell+tile.xy[2*i+1]/deck.scale);
    region.setStreetHeights(key,new StreetHeights(tile,deck.scale,deck.cell,h));
  }
  const marta=getDistrict("hillside"),mo=region.offset("hillside");
  const lane=(x,z)=>marta.hillside.project(x-mo.x,z-mo.z);
  /** Favela ground: survey housing, or within 14 m of a Santa Marta lane. Never Tomé's compound or the crew yard. */
  function favela(x,z){
    if(siteDistance(x,z)<14||region.pads.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+3))return false;
    const id=region.districtAt(x,z);
    if(id)return id==="hillside"&&(lane(x,z)?.distance??99)<14;
    return settledBabilonia(x,z)||underSurveyedRoof(x,z);
  }
  function ground(x,z){
    if(region.districtAt(x,z)==="hillside")return marta.groundHeight(x-mo.x,z-mo.z)+mo.y;
    return region.groundHeight(x,z);
  }
  const natural=(x,z)=>region.districtAt(x,z)==="hillside"?marta.terrainHeight(x-mo.x,z-mo.z)+mo.y:region.terrainHeight(x,z);

  // Every footprint on favela ground: regional tiles in world metres, Santa Marta's own houses moved into the world.
  const houses=[],grid=new Map(),G=16;
  function file(rings,height){
    const ring=rings[0];
    if(!ring.some(([x,z])=>favela(x,z)))return;
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),house={i:houses.length,rings,height:height||6,drops:0,
      x:xs.reduce((a,b)=>a+b)/xs.length,z:zs.reduce((a,b)=>a+b)/zs.length,box:[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)]};
    houses.push(house);
    for(let i=Math.floor(house.box[0]/G);i<=Math.floor(house.box[2]/G);i++)for(let j=Math.floor(house.box[1]/G);j<=Math.floor(house.box[3]/G);j++){
      const k=i+","+j;grid.get(k)?.push(house)??grid.set(k,[house]);
    }
  }
  for(const name of (await readdir("src/world/data/blocks")).filter(f=>f.endsWith(".json")).sort()){
    const [col,row]=name.slice(0,-5).split("_").map(Number);
    for(const [,height,...packed] of JSON.parse(await readFile("src/world/data/blocks/"+name,"utf8"))){
      const rings=packed.map(r=>{const p=[];for(let i=0;i<r.length;i+=2)p.push([col*region.cellSize+r[i]/2,row*region.cellSize+r[i+1]/2]);return p;});
      if(rings[0]?.length>=3)file(rings,height);
    }
  }
  for(const b of marta.map.buildings)if(b.rings[0]?.length>=3)file(b.rings.map(r=>r.map(([x,z])=>[x+mo.x,z+mo.z])),b.height);
  const near=(x,z)=>grid.get(Math.floor(x/G)+","+Math.floor(z/G))??[];
  const inside=(x,z,skip)=>near(x,z).find(h=>h!==skip&&x>=h.box[0]&&x<=h.box[2]&&z>=h.box[1]&&z<=h.box[3]&&insideShape(x,z,h.rings));
  function wallGap(x,z){
    let best=Infinity;
    for(const h of near(x,z))for(const ring of h.rings)for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
      best=Math.min(best,Math.hypot(a[0]+dx*t-x,a[1]+dz*t-z));
    }
    return best;
  }
  /** A pole may not stand on another road's carriageway. Pedestrian lanes may be narrowed at their edge. */
  const onCarriageway=(x,z,own)=>region.segmentsAt(x,z).some(s=>s.road!==own&&!pedestrianRoads.has(s.road.kind)&&!s.road.tunnel&&!s.road.bridge&&!s.road.layer&&segmentProjection(x,z,s).d2<(s.road.width/2+.2)**2);
  const roofTop=h=>h.top??=Math.max(...h.rings[0].map(([x,z])=>natural(x,z)))+h.height;
  /** A wire between two points that keeps 2.4 m over the ground and 0.7 m over any roof it crosses, sag included. */
  function clear(a,b,sag,skip){
    const L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(8,Math.ceil(L/1.5));
    for(let k=1;k<n;k++){
      const t=k/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,y=a[2]+(b[2]-a[2])*t-sag*4*t*(1-t);
      const h=L*(1-t)>.6&&L*t>.6?inside(x,z,skip):undefined;
      if(h&&y<roofTop(h)+.7)return false;
      if(y<natural(x,z)+CLEAR)return false;
    }
    return true;
  }

  // Poles: along every street, lane and stair on favela ground, every 21 to 29 m on one side and at every end of a
  // way, sharing any pole within 9 m (which is how junctions gather their wires).
  const poles=[],poleGrid=new Map(),P=24;
  const poleNear=(x,z,r)=>{const out=[];for(let i=Math.floor((x-r)/P);i<=Math.floor((x+r)/P);i++)for(let j=Math.floor((z-r)/P);j<=Math.floor((z+r)/P);j++)
    for(const p of poleGrid.get(i+","+j)??[])if(Math.hypot(p.x-x,p.z-z)<r)out.push(p);return out;};
  const routes=region.roads.filter(r=>!r.tunnel&&!r.bridge&&!r.layer&&r.kind!=="motorway"&&r.kind!=="trunk");
  function stand(road,cx,cz,ux,uz,seed){
    if(!favela(cx,cz)||poleNear(cx,cz,SNAP).length)return;
    const side=mix(seed,1)<.5?-1:1,foot=pedestrianRoads.has(road.kind),half=road.width/2;
    const offsets=foot?[half+.3,half-.2,half*.5].flatMap(o=>[side*Math.max(.25,o),-side*Math.max(.25,o)]):[side*(half+.45),-side*(half+.45)];
    for(const shift of [0,2.5,-2.5,5,-5])for(const off of offsets){
      const x=cx+ux*shift-uz*off,z=cz+uz*shift+ux*off;
      if(!favela(x,z)||inside(x,z)||wallGap(x,z)<.12||onCarriageway(x,z,road)||region.isOcean(x,z))continue;
      const pole={i:poles.length,x,z,y:ground(x,z),yaw:Math.atan2(ux,-uz),links:0};
      poles.push(pole);const k=Math.floor(x/P)+","+Math.floor(z/P);poleGrid.get(k)?.push(pole)??poleGrid.set(k,[pole]);
      return;
    }
  }
  for(const road of routes){
    const seed=fnv(road.id),pts=road.points;
    let along=0,station=SPACING/2+mix(seed,2)*6;
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.01)continue;
      const ux=(b[0]-a[0])/len,uz=(b[1]-a[1])/len;
      if(i===1)stand(road,a[0]+ux*Math.min(2.5,len/2),a[1]+uz*Math.min(2.5,len/2),ux,uz,seed+11);
      for(;station<=along+len;station+=SPACING+mix(seed,station|0)*JITTER)stand(road,a[0]+ux*(station-along),a[1]+uz*(station-along),ux,uz,seed+(station|0));
      if(i===pts.length-1)stand(road,b[0]-ux*Math.min(2.5,len/2),b[1]-uz*Math.min(2.5,len/2),ux,uz,seed+13);
      along+=len;
    }
  }
  // Poles in the alleys no map records: on a 22 m lattice over the housing, the most open spot within 7 m of each
  // lattice point that has at least five houses around it.
  const lattice=22;
  {
    const xs=houses.map(h=>h.x),zs=houses.map(h=>h.z);
    for(let gx=Math.floor(Math.min(...xs)/lattice);gx<=Math.ceil(Math.max(...xs)/lattice);gx++)
      for(let gz=Math.floor(Math.min(...zs)/lattice);gz<=Math.ceil(Math.max(...zs)/lattice);gz++){
        const cx=(gx+.5)*lattice,cz=(gz+.5)*lattice;
        if(!favela(cx,cz)||poleNear(cx,cz,13).length)continue;
        if(near(cx,cz).filter(h=>Math.hypot(h.x-cx,h.z-cz)<16).length<5)continue;
        let best;
        for(let r=0;r<=7;r+=1)for(let k=0;k<(r?8:1);k++){
          const x=cx+r*Math.cos(k*Math.PI/4),z=cz+r*Math.sin(k*Math.PI/4);
          if(!favela(x,z)||inside(x,z)||onCarriageway(x,z)||region.isOcean(x,z))continue;
          const gap=wallGap(x,z);if(gap>=.15&&(!best||gap>best.gap))best={x,z,gap};
        }
        if(!best)continue;
        const pole={i:poles.length,x:best.x,z:best.z,y:ground(best.x,best.z),yaw:mix(gx*7919+gz,4)*Math.PI*2,links:0,alley:true};
        poles.push(pole);const k=Math.floor(pole.x/P)+","+Math.floor(pole.z/P);poleGrid.get(k)?.push(pole)??poleGrid.set(k,[pole]);
      }
  }
  // Spans: the poles' relative neighbourhood graph (no third pole nearer to both ends). A link between street poles
  // runs along a street or lane the whole way; an alley pole's links may cross low roofs. All clear the ground.
  const alongRoad=(x,z)=>region.segmentsAt(x,z).some(s=>!s.road.tunnel&&!s.road.bridge&&!s.road.layer&&segmentProjection(x,z,s).d2<(s.road.width/2+3.5)**2);
  const spans=new Map();
  for(const a of poles)for(const b of poleNear(a.x,a.z,SPAN)){
    if(b.i<=a.i)continue;
    const d=Math.hypot(a.x-b.x,a.z-b.z);
    if(d<4||poleNear((a.x+b.x)/2,(a.z+b.z)/2,d).some(c=>c!==a&&c!==b&&Math.max(Math.hypot(c.x-a.x,c.z-a.z),Math.hypot(c.x-b.x,c.z-b.z))<d))continue;
    const follows=a.alley||b.alley||[1,2,3,4,5,6,7].every(k=>alongRoad(a.x+(b.x-a.x)*k/8,a.z+(b.z-a.z)*k/8));
    // The bundle hangs as low on the poles as it can: 5.4 m, or higher where a roof or a hump is in the way.
    const base=follows?[5.4,6.2,7,7.6].find(y=>clear([a.x,a.z,a.y+y],[b.x,b.z,b.y+y],d*.045)):undefined;
    if(base===undefined)continue;
    spans.set(a.i+","+b.i,[a.i,b.i,base]);a.links++;b.links++;
  }
  // Service drops: from each pole to the nearest walls it can reach, at most two to a house; then a tap wire from
  // each unserved house to a served neighbour's wall.
  const drops=[];
  const wallPoint=(h,x,z)=>{let best;for(const a0 of h.rings[0].keys()){
    const ring=h.rings[0],a=ring[a0],b=ring[(a0+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(.08,Math.min(.92,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    const px=a[0]+dx*t,pz=a[1]+dz*t,d=Math.hypot(px-x,pz-z);if(!best||d<best.d)best={x:px,z:pz,d};}return best;};
  const eave=(h,x,z,k)=>natural(x,z)+Math.min(h.height-.35,2.6+mix(h.i,k)*1.3);
  for(const pole of poles){
    const want=3+Math.floor(mix(pole.i,7)*5)+(pole.links>2?3:0),seen=new Set(),options=[];
    for(let i=Math.floor((pole.x-DROP)/G);i<=Math.floor((pole.x+DROP)/G);i++)for(let j=Math.floor((pole.z-DROP)/G);j<=Math.floor((pole.z+DROP)/G);j++)
      for(const h of grid.get(i+","+j)??[])if(!seen.has(h)){seen.add(h);const w=wallPoint(h,pole.x,pole.z);if(w.d<DROP&&w.d>.8)options.push({h,w});}
    options.sort((a,b)=>a.w.d-b.w.d);
    let made=0;
    for(const {h,w} of options){
      if(made>=want)break;
      if(h.drops>=2)continue;
      const from=[pole.x,pole.z,pole.y+5.1+mix(pole.i,made+20)*.9],to=[w.x,w.z,eave(h,w.x,w.z,made)];
      if(to[2]>from[2]+6||!clear(from,to,w.d*.06,h))continue;
      drops.push([...from,...to]);h.drops++;made++;
    }
  }
  // Taps spread outward from the served houses in rounds, so the wiring reaches deep into the blocks.
  for(let round=0;round<5;round++)for(const h of houses){
    if(h.drops)continue;
    let best;
    for(const o of near(h.x,h.z).concat(near(h.x+TAP,h.z),near(h.x-TAP,h.z),near(h.x,h.z+TAP),near(h.x,h.z-TAP))){
      if(o===h||!o.drops)continue;
      const a=wallPoint(h,o.x,o.z),b=wallPoint(o,a.x,a.z),d=Math.hypot(a.x-b.x,a.z-b.z);
      if(d>.8&&d<TAP&&(!best||d<best.d))best={a,b,d,o};
    }
    if(!best)continue;
    const from=[best.b.x,best.b.z,eave(best.o,best.b.x,best.b.z,9)],to=[best.a.x,best.a.z,eave(h,best.a.x,best.a.z,10)];
    if(clear(from,to,best.d*.05,h)&&!inside(...from.slice(0,2),best.o)){drops.push([...from,...to]);h.drops++;}
  }
  const dm=v=>Math.round(v*10);
  const data={poles:poles.map(p=>[dm(p.x),dm(p.z),dm(p.y),Math.round(p.yaw*100),p.links>2?1:0]),
    spans:[...spans.values()].map(([a,b,base])=>[a,b,7+Math.floor(mix(a*7919+b,3)*9)+(poles[a].links>2||poles[b].links>2?5:0),dm(base)]),
    drops:drops.map(d=>d.map(dm))};
  const name="src/world/data/power-lines.json",text=JSON.stringify(data)+"\n";
  if(process.argv.includes("--check")){
    if(text!==await readFile(name,"utf8").catch(()=>""))throw Error("Rebake the favela power lines after geography changes: make bake-power-lines");
  }else await writeFile(name,text);
  const served=houses.filter(h=>h.drops).length;
  console.log(`${poles.length} poles, ${data.spans.length} spans, ${drops.length} drops; ${served} of ${houses.length} favela houses wired`);
}finally{await server.close();}
