// Run from the project root. Bake ordinary connecting streets using the same path generator
// as the detail districts, while all footprint tiles are available for clearance checks.
import {readFile, readdir, writeFile} from "node:fs/promises";
import {createServer} from "vite";
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:"custom",logLevel:"error"});
try {
  const {region,segmentProjection}=await server.ssrLoadModule("/src/world/regional.ts");
  const {buildStreetWalks}=await server.ssrLoadModule("/src/world/pedestrian-routes.ts");
  const {insideShape}=await server.ssrLoadModule("/src/world/geography.ts");
  const {aqueductBlocks}=await server.ssrLoadModule("/src/world/lapa-aqueduct.ts");
  const cells=new Map(), lookupSize=32;
  for (const file of (await readdir("src/world/data/blocks")).filter(f=>f.endsWith(".json")).sort()) {
    const [col,row]=file.slice(0,-5).split("_").map(Number);
    const buildings=JSON.parse(await readFile("src/world/data/blocks/"+file,"utf8"));
    for (const [, , ...packed] of buildings) {
      const rings=packed.map(ring=>{
        const points=[];
        for(let i=0;i<ring.length;i+=2)points.push([col*region.cellSize+ring[i]/2,row*region.cellSize+ring[i+1]/2]);
        return points;
      });
      const xs=rings[0].map(p=>p[0]),zs=rings[0].map(p=>p[1]);
      for(let i=Math.floor((Math.min(...xs)-1)/lookupSize);i<=Math.floor((Math.max(...xs)+1)/lookupSize);i++){
        for(let j=Math.floor((Math.min(...zs)-1)/lookupSize);j<=Math.floor((Math.max(...zs)+1)/lookupSize);j++){
          const k=i+","+j;
          if(!cells.has(k))cells.set(k,[]);
          cells.get(k).push(rings);
        }
      }
    }
  }
  function free(x,z) {
    if(region.districtAt(x,z) || !region.inside(x,z) || region.isOcean(x,z) || aqueductBlocks(x,z,.4))return false;
    for (const rings of cells.get(Math.floor(x/lookupSize)+","+Math.floor(z/lookupSize))??[]) {
      if(insideShape(x,z,rings))return false;
      for(const ring of rings)for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1];
        const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
        if((a[0]+dx*t-x)**2+(a[1]+dz*t-z)**2<.45**2)return false;
      }
    }
    return true;
  }
  const blocks=new Map(), blockSize=230;
  for(const road of region.roads) {
    let lastKey,run;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i];
      const key=Math.floor((a[0]+b[0])/(2*blockSize))+","+Math.floor((a[1]+b[1])/(2*blockSize));
      if(key!==lastKey){
        run={...road,points:[a]};
        if(!blocks.has(key))blocks.set(key,[]);
        blocks.get(key).push(run);
        lastKey=key;
      }
      run.points.push(b);
    }
  }
  // Crosswalk tracks where compile-streets.py road_markings paints a crossing: on a residential to primary street 4.8 m
  // wide or more, the 2.6 m band just behind the corner return of a junction with a signal, stop or crossing node (or of
  // an arterial crossroads), spanning the carriageway from walking line to walking line (half width + 0.55 m).
  const {readStreetPlan,StreetHeights,isSurfaceStreet}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const node=p=>Math.round(p[0]*10)+","+Math.round(p[1]*10),spokes=new Map(),crossings=new Map();
  const controlled=new Set(JSON.parse(await readFile("src/world/data/traffic-controls.json","utf8"))
    .filter(c=>c[4]===0&&/^(traffic_signals|stop|crossing)$/.test(c[3])).map(c=>node([c[1],c[2]])));
  const streets=region.roads.filter(r=>isSurfaceStreet(r)&&r.points.length>=2);
  for(const r of streets)r.points.forEach((p,i)=>{
    if(!spokes.has(node(p)))spokes.set(node(p),new Map());
    for(const q of [r.points[i-1],r.points[i+1]])if(q&&Math.hypot(q[0]-p[0],q[1]-p[1])>.15){
      const d=Math.round(Math.atan2(q[1]-p[1],q[0]-p[0])*100),a=spokes.get(node(p));a.set(d,Math.max(r.width/2,a.get(d)??0));
    }
  });
  for(const r of streets){
    if(!/^(residential|unclassified|tertiary|secondary|primary)$/.test(r.kind)||r.width<4.8)continue;
    const at=[0];for(let i=1;i<r.points.length;i++)at.push(at[i-1]+Math.hypot(r.points[i][0]-r.points[i-1][0],r.points[i][1]-r.points[i-1][1]));
    const length=at.at(-1),junctions=[];
    r.points.forEach((p,i)=>{const a=spokes.get(node(p));if(a.size>2)junctions.push([at[i],Math.max(...a.values())*1.45+1,node(p)]);});
    const point=t=>{let i=1;while(i<at.length-1&&at[i]<t)i++;const f=Math.max(0,Math.min(1,(t-at[i-1])/(at[i]-at[i-1]||1))),a=r.points[i-1],b=r.points[i];
      return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];};
    for(const [pos,radius,k] of junctions){
      if(!controlled.has(k)&&(!/^(tertiary|secondary|primary)$/.test(r.kind)||spokes.get(k).size<4))continue;
      for(const start of [pos+radius,pos-radius-2.6]){
        if(start<.5||start+2.6>length-.5||junctions.some(([p,q])=>p!==pos&&start<p+q+1&&start+2.6>p-q-1))continue;
        const p=point(start),q=point(start+2.6),c=point(start+1.3),len=Math.hypot(q[0]-p[0],q[1]-p[1]);
        if(len<.3)continue;
        const reach=r.width/2+.55,nx=-(q[1]-p[1])/len*reach,nz=(q[0]-p[0])/len*reach;
        const block=Math.floor(c[0]/blockSize)+","+Math.floor(c[1]/blockSize);
        if(!crossings.has(block))crossings.set(block,[]);
        crossings.get(block).push([[c[0]-nx,c[1]-nz],[c[0]+nx,c[1]+nz]]);
      }
    }
  }
  const carriageway=(x,z)=>Math.max(0,...region.segmentsAt(x,z).filter(s=>/^(residential|unclassified|tertiary|secondary|primary|trunk|motorway)(_link)?$/.test(s.road.kind)&&
    isSurfaceStreet(s.road)&&segmentProjection(x,z,s).d2<(s.road.width/2)**2).map(s=>s.road.width));
  const surface={groundHeight:(x,z)=>region.terrainHeight(x,z),canMove:free};
  const output=[];
  for(const [key,roads] of blocks){
    const [i,j]=key.split(",").map(Number);
    const paths=buildStreetWalks(roads,surface,{x:(i+.5)*blockSize,z:(j+.5)*blockSize},10,{crossings:crossings.get(key)??[],carriageway});
    for(const path of paths){
      if(path.length<18)continue;
      const points=[];
      for(const [x,z] of path.points){
        const a=Math.round(x*10),b=Math.round(z*10);
        if(points.at(-2)!==a || points.at(-1)!==b)points.push(a,b);
      }
      output.push(points);
    }
  }
  const bytes=await readFile("src/world/data/street-deck.bin");
  const deck=readStreetPlan(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const surfaces=new Map();
  function onSidewalk(x,z,layer="walk"){
    const key=Math.floor(x/deck.cell)+"_"+Math.floor(z/deck.cell);
    const tile=deck.tiles.get(key);
    if(!tile)return false;
    if(!surfaces.has(key))surfaces.set(key,new StreetHeights(tile,deck.scale,deck.cell,new Float32Array(tile.xy.length/2)));
    return surfaces.get(key).at(x,z,layer)!==undefined;
  }
  const lights=[],lampCells=new Map(),pedestrianSegments=new Map();
  for(const line of output)for(let i=2;i<line.length;i+=2){
    const ax=line[i-2]/10,az=line[i-1]/10,bx=line[i]/10,bz=line[i+1]/10;
    const segment={ax,az,dx:bx-ax,dz:bz-az};
    for(let col=Math.floor((Math.min(ax,bx)-.62)/24);col<=Math.floor((Math.max(ax,bx)+.62)/24);col++)
      for(let row=Math.floor((Math.min(az,bz)-.62)/24);row<=Math.floor((Math.max(az,bz)+.62)/24);row++){
        const key=col+","+row;
        if(!pedestrianSegments.has(key))pedestrianSegments.set(key,[]);
        pedestrianSegments.get(key).push(segment);
      }
  }
  for(const road of region.roads) {
    if(!isSurfaceStreet(road) || !/^(primary|secondary|tertiary|residential|unclassified)$/.test(road.kind))continue;
    const spacing=road.width>7?36:45;
    let along=0,station=spacing*.5,side=1;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(len<.01)continue;
      const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
      for(;station<=along+len;station+=spacing){
        side=-side;
        const offset=(road.width/2+1.36)*side;
        const x=Math.round((a[0]+dx*(station-along)-dz*offset)*10)/10;
        const z=Math.round((a[1]+dz*(station-along)+dx*offset)*10)/10;
        // A post stays on paving with room behind it, clear of cross streets and nearby posts.
        if(!onSidewalk(x,z) || !onSidewalk(x-dz*side*.18,z+dx*side*.18) || !free(x,z))continue;
        if(region.segmentsAt(x,z).some(s=>s.road!==road && isSurfaceStreet(s.road) &&
            segmentProjection(x,z,s).d2<(s.road.width*.5+4.5)**2))continue;
        const col=Math.floor(x/24),row=Math.floor(z/24);
        if((pedestrianSegments.get(col+","+row)??[]).some(({ax,az,dx,dz})=>{
          const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
          return (x-ax-t*dx)**2+(z-az-t*dz)**2<.62**2;
        }))continue;
        let occupied=false;
        for(let ii=col-1;ii<=col+1;ii++)for(let jj=row-1;jj<=row+1;jj++)
          if((lampCells.get(ii+","+jj)??[]).some(p=>Math.hypot(x-p[0],z-p[1])<23))occupied=true;
        if(occupied)continue;
        const key=col+","+row;
        if(!lampCells.has(key))lampCells.set(key,[]);
        lampCells.get(key).push([x,z]);
        lights.push([Math.round(x*10),Math.round(z*10),Math.round(Math.atan2(dz*side,-dx*side)*1000)]);
      }
      along+=len;
    }
  }
  // Street trees: a pit 1.6 m in from the kerb, behind the walking line that follows it, every 12 m on both sides,
  // where the paving runs at least 2.4 m deep and no building stands within 1.6 m behind the trunk. Clear of cross
  // streets, lamps, walking lines and each other.
  const trees=[],treeCells=new Map(),lampNear=(x,z,r)=>{const col=Math.floor(x/24),row=Math.floor(z/24);
    for(let ii=col-1;ii<=col+1;ii++)for(let jj=row-1;jj<=row+1;jj++)if((lampCells.get(ii+","+jj)??[]).some(p=>Math.hypot(x-p[0],z-p[1])<r))return true;return false;};
  for(const road of region.roads) {
    if(!isSurfaceStreet(road) || !/^(primary|secondary|tertiary|residential|living_street|unclassified)$/.test(road.kind))continue;
    for(const side of [1,-1]){
      let along=0,station=side>0?4:10;
      for(let i=1;i<road.points.length;i++){
        const a=road.points[i-1],b=road.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len<.01)continue;
        const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len,nx=-dz*side,nz=dx*side;
        for(;station<=along+len;station+=12){
          const cx=a[0]+dx*(station-along),cz=a[1]+dz*(station-along),off=road.width/2+1.6;
          const x=Math.round((cx+nx*off)*10)/10,z=Math.round((cz+nz*off)*10)/10;
          if(!onSidewalk(x,z)||!onSidewalk(x+nx*.8,z+nz*.8)||!free(x,z)||!free(x+nx*1.6,z+nz*1.6)||!free(x+dx*1.5,z+dz*1.5)||!free(x-dx*1.5,z-dz*1.5))continue;
          if(region.segmentsAt(x,z).some(s=>s.road!==road && isSurfaceStreet(s.road) && segmentProjection(x,z,s).d2<(s.road.width*.5+6)**2))continue;
          if(lampNear(x,z,3.5))continue;
          const col=Math.floor(x/24),row=Math.floor(z/24);
          if((pedestrianSegments.get(col+","+row)??[]).some(({ax,az,dx,dz})=>{
            const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
            return (x-ax-t*dx)**2+(z-az-t*dz)**2<.6**2;
          }))continue;
          let near=false;
          for(let ii=col-1;ii<=col+1&&!near;ii++)for(let jj=row-1;jj<=row+1;jj++)if((treeCells.get(ii+","+jj)??[]).some(p=>Math.hypot(x-p[0],z-p[1])<9)){near=true;break;}
          if(near)continue;
          const key=col+","+row;if(!treeCells.has(key))treeCells.set(key,[]);treeCells.get(key).push([x,z]);
          // East and south in decimetres, then the street's bearing in centiradians, which squares the pit to the kerb.
          trees.push([Math.round(x*10),Math.round(z*10),Math.round(Math.atan2(dx,dz)*100)]);
        }
        along+=len;
      }
    }
  }
  // Traffic light poles, one per mapped signal, at a corner of its junction: off the node toward the kerb of one of its
  // drivable roads and 5 m back up it (else on past the node), nudged 0.85 m deeper where the kerb strip is not paving.
  // A pole stands on paving, or on open ground beside a street with none, clear of buildings (a district's own layout
  // inside one), lamps, trees and other poles, with carriageway 3.1 m out toward its road for its lamps to face.
  // Every signal the lane traffic obeys gets a pole, or the bake fails. Rows: OSM node, east and south in decimetres,
  // yaw in milliradians.
  const {pedestrianRoads}=await server.ssrLoadModule("/src/world/geography.ts");
  const {parseLanes}=await server.ssrLoadModule("/src/world/traffic/lanes.ts");
  const laneBytes=await readFile("src/world/data/lanes.bin");
  const lanes=parseLanes(laneBytes.buffer.slice(laneBytes.byteOffset,laneBytes.byteOffset+laneBytes.byteLength));
  const obeyed=new Set(),S=lanes.signals;
  for(let k=0;k<S.osm.length;k++)if(S.kind[k]===0&&S.as[k]!==lanes.header.signalAs.unmatched)obeyed.add(S.osm[k]);
  const stands=(x,z)=>(onSidewalk(x,z)||!onSidewalk(x,z,"road")&&!region.isOcean(x,z))&&(region.districtAt(x,z)?region.canMove(x,z,.45):free(x,z));
  const poles=[],lost=[],treeNear=(x,z)=>{const col=Math.floor(x/24),row=Math.floor(z/24);
    for(let ii=col-1;ii<=col+1;ii++)for(let jj=row-1;jj<=row+1;jj++)if((treeCells.get(ii+","+jj)??[]).some(p=>Math.hypot(x-p[0],z-p[1])<1.2))return true;return false;};
  for(const [osm,x,z,kind] of JSON.parse(await readFile("src/world/data/traffic-controls.json","utf8"))){
    if(kind!=="traffic_signals")continue;
    const near=region.segmentsAt(x,z).filter(s=>!pedestrianRoads.has(s.road.kind)).map(s=>[segmentProjection(x,z,s).d2,s]).sort((a,b)=>a[0]-b[0]);
    const roads=near.filter(([d2],i)=>i===0||d2<4).map(n=>n[1]);
    let pole;
    for(const back of [5,-5])for(const s of roads)for(const deep of [0,.85,1.7])for(const side of [1,-1]){
      if(pole)break;
      const ux=(s.b[0]-s.a[0])/s.length,uz=(s.b[1]-s.a[1])/s.length,reach=s.road.width/2+.9+deep;
      const px=x-uz*side*reach-ux*side*back,pz=z+ux*side*reach-uz*side*back;
      if(stands(px,pz)&&onSidewalk(px+uz*side*3.1,pz-ux*side*3.1,"road")&&!lampNear(px,pz,1.2)&&!treeNear(px,pz)&&
        !poles.some(p=>Math.hypot(px-p[1]/10,pz-p[2]/10)<1.5))pole=[osm,Math.round(px*10),Math.round(pz*10),Math.round(Math.atan2(ux*side,-uz*side)*1000)];
    }
    if(pole)poles.push(pole);else if(obeyed.has(osm))lost.push(osm+" at "+x+","+z+" ("+(roads[0]?.road.kind??"no road")+(region.districtAt(x,z)?", in "+region.districtAt(x,z):"")+")");
  }
  if(lost.length)throw Error(lost.length+" signals the traffic obeys have no place for a pole:\n"+lost.join("\n"));
  // Stop signs where streets meet and nothing is mapped (OSM maps only 143 stop and give-way signs here). At a priority
  // junction the approaches the lane graph has yield stop; at a give-way-to-the-right one every approach of a lesser
  // named street stops. The major street is the highest class, then the one with more arms there, then the longest,
  // and an approach whose straight-ahead lane runs into it belongs to it (a street that changes name there). Only
  // named streets below primary, never a major approach, nor a merge of two approaches of one class. Not on service
  // lanes, motorways, bridges or tunnels, nor on a link under 10 m between two carriageways. The sign stands on the kerb to the right
  // of the approach, 2 to 8 m short of its stop line, with road 1.5 m in front; an approach with no place for one
  // keeps the compiled rule. Rows: approach in lanes.bin, its stop line and the sign in decimetres, the sign's yaw in
  // milliradians. The traffic stops only where the stop line still matches (traffic.ts).
  const signs=[],{links:K,lanes:LN,intersections:I,approaches:A,header:H}=lanes,P=lanes.points;
  const byId=new Map(region.roads.map(r=>[r.id,r])),RANK=["service","living_street","residential","unclassified","tertiary","secondary","primary","trunk"];
  const long=new Map();
  for(const r of region.roads)if(r.name)long.set(r.name,(long.get(r.name)??0)+r.points.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-r.points[i][0],p[1]-r.points[i][1]),0));
  const roadOf=link=>byId.get(H.roads[K.road[link]]),arms=new Map();
  for(let l=0;l<K.road.length;l++)for(const ci of [K.from[l],K.to[l]])if(ci>=0&&K.from[l]!==K.to[l]){const k=ci+" "+roadOf(l)?.name;arms.set(k,(arms.get(k)??0)+1);}
  const straightInto=(link,name)=>{for(let lane=K.firstLane[link];lane<K.firstLane[link]+K.lanes[link];lane++)
    for(let c=LN.connStart[lane];c<LN.connStart[lane+1];c++)if(lanes.connectors.turn[c]===H.turns.through&&roadOf(LN.link[lanes.connectors.to[c]])?.name===name)return true;return false;};
  for(let ci=0;ci<I.kind.length;ci++){
    const right=I.kind[ci]===H.kinds.right;
    if(!right&&I.kind[ci]!==H.kinds.priority)continue;
    const aps=[];
    for(let a=I.approachStart[ci];a<I.approachStart[ci+1];a++)aps.push({a,road:roadOf(A.link[a])});
    if(aps.some(({road})=>!road||!RANK.includes(road.kind)||!isSurfaceStreet(road)))continue;
    if(aps.length===2&&aps[0].road.kind===aps[1].road.kind)continue;
    const streets=aps.filter(({road})=>road.name&&road.kind!=="service");
    let stops=streets.filter(({a})=>A.control[a]===H.controls.yield);
    if(right){
      if(new Set(streets.map(({road})=>road.name)).size<2)continue;
      const score=r=>[RANK.indexOf(r.kind),arms.get(ci+" "+r.name)??0,long.get(r.name)];
      const major=streets.map(({road})=>road).reduce((m,r)=>{const a=score(r),b=score(m);return (a[0]-b[0]||a[1]-b[1]||a[2]-b[2])>0?r:m;}).name;
      stops=streets.filter(({a,road})=>road.name!==major&&!straightInto(A.link[a],major));
    }
    for(const {a,road} of stops){
      const link=A.link[a];
      if(road.kind==="primary"||road.kind==="trunk"||K.length[link]<10)continue;
      const lane=K.firstLane[link],e=LN.pointStart[lane+1]-1,sx=P[e*2],sz=P[e*2+1];
      let hx=sx-P[e*2-2],hz=sz-P[e*2-1];const hl=Math.hypot(hx,hz)||1;hx/=hl;hz/=hl;
      // The road's centre line at the stop line, and its right side for traffic on this approach.
      let c,d2=Infinity;
      for(let i=1;i<road.points.length;i++){const s={a:road.points[i-1],b:road.points[i]},p=segmentProjection(sx,sz,s);if(p.d2<d2){d2=p.d2;c=[s.a[0]+(s.b[0]-s.a[0])*p.t,s.a[1]+(s.b[1]-s.a[1])*p.t];}}
      let sign;
      for(const back of [2,4,6,8])for(const deep of [0,.85,1.7,2.55]){
        if(sign)break;
        const reach=road.width/2+.9+deep,px=c[0]-hz*reach-hx*back,pz=c[1]+hx*reach-hz*back;
        if(stands(px,pz)&&onSidewalk(px+hz*1.5,pz-hx*1.5,"road")&&!lampNear(px,pz,1.2)&&!treeNear(px,pz)&&
          ![...poles,...signs.map(s=>[0,s[3],s[4]])].some(p=>Math.hypot(px-p[1]/10,pz-p[2]/10)<1.5))
          sign=[a,Math.round(sx*10),Math.round(sz*10),Math.round(px*10),Math.round(pz*10),Math.round(Math.atan2(-hx,hz)*1000)];
      }
      if(sign)signs.push(sign);
    }
  }
  for(const [name,data] of [["street-walks",output],["street-lights",lights],["street-trees",trees],["signal-poles",poles],["stop-signs",signs]]){
    const file="src/world/data/"+name+".json",text=JSON.stringify(data)+"\n";
    if(process.argv.includes("--check")){
      if(text!==await readFile(file,"utf8"))throw Error("Rebake public street placements after geography changes: node tools/world/prepare-city-walks.mjs");
    }else await writeFile(file,text);
  }
  console.log(output.length,"walking paths,",lights.length,"supported curbside lamps and",trees.length,"street trees outside the six districts,",poles.length,"signal poles and",signs.length,"stop signs");
}finally{await server.close();}
