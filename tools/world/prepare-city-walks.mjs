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
  const surface={groundHeight:(x,z)=>region.terrainHeight(x,z),canMove:free};
  const output=[];
  for(const [key,roads] of blocks){
    const [i,j]=key.split(",").map(Number);
    const paths=buildStreetWalks(roads,surface,{x:(i+.5)*blockSize,z:(j+.5)*blockSize},10);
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
  const {readStreetPlan,StreetHeights,isSurfaceStreet}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const bytes=await readFile("src/world/data/street-deck.bin");
  const deck=readStreetPlan(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const surfaces=new Map();
  function onSidewalk(x,z){
    const key=Math.floor(x/deck.cell)+"_"+Math.floor(z/deck.cell);
    const tile=deck.tiles.get(key);
    if(!tile)return false;
    if(!surfaces.has(key))surfaces.set(key,new StreetHeights(tile,deck.scale,deck.cell,new Float32Array(tile.xy.length/2)));
    return surfaces.get(key).at(x,z,"walk")!==undefined;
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
  for(const [name,data] of [["street-walks",output],["street-lights",lights],["street-trees",trees]]){
    const file="src/world/data/"+name+".json",text=JSON.stringify(data)+"\n";
    if(process.argv.includes("--check")){
      if(text!==await readFile(file,"utf8"))throw Error("Rebake public street placements after geography changes: node tools/world/prepare-city-walks.mjs");
    }else await writeFile(file,text);
  }
  console.log(output.length,"walking paths,",lights.length,"supported curbside lamps and",trees.length,"street trees outside the six districts");
}finally{await server.close();}
