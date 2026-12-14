// Inspect the shipped street topology and drive the same continuous route as the world controller.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "vite";

const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try {
  const {readStreetPlan,StreetHeights,roadLevel,walkLevel,isSurfaceStreet,streetTileSurface}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {getDistrict,insideShape}=await server.ssrLoadModule("/src/world/geography.ts");
  const binary=await readFile("src/world/data/street-deck.bin");
  const {tiles,cell,scale}=readStreetPlan(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength));
  const surfaces=new Map();
  let triangles=0,curbs=0,marks=0,uncoveredPaint=0;
  assert.equal(cell,region.cellSize);
  for(const [key,tile] of tiles) {
    const n=tile.xy.length/2;
    assert(n>0,key+" vertex count");
    for(const c of tile.xy) assert(c<=cell*scale,key+" coordinate outside its tile");
    const surface=new StreetHeights(tile,scale,cell,new Float32Array(n));
    surfaces.set(key,surface);region.setStreetHeights(key,surface);
    for(const layer of [tile.asphalt,tile.walks,tile.white,tile.yellow]) {
      assert.equal(layer.length%3,0,key+" incomplete triangle");
      for(let i=0;i<layer.length;i+=3) {
        const [a,b,c]=[layer[i],layer[i+1],layer[i+2]].map(index=>index*2);
        const p=tile.xy;
        assert(Math.max(a,b,c)<p.length,key+" index out of bounds");
        assert((p[b]-p[a])*(p[c+1]-p[a+1])-(p[b+1]-p[a+1])*(p[c]-p[a])<0,key+" collapsed or inverted surface");
        triangles++;
        if(layer===tile.white || layer===tile.yellow){
          const x=tile.ix*cell+(p[a]+p[b]+p[c])/(3*scale),z=tile.iz*cell+(p[a+1]+p[b+1]+p[c+1])/(3*scale);
          if(surface.at(x,z,"road")===undefined)uncoveredPaint++;
          marks++;
        }
      }
    }
    assert.equal(tile.curbs.length%2,0,key+" incomplete curb");
    for(let i=0;i<tile.curbs.length;i+=2) {
      const a=tile.curbs[i],b=tile.curbs[i+1];
      assert(a<n && b<n && a!==b,key+" collapsed curb");
      curbs++;
    }
  }
  assert(uncoveredPaint===0,`Paint triangles without supporting asphalt: ${uncoveredPaint}`);
  function at(x,z,layer) {
    return surfaces.get(Math.floor(x/cell)+"_"+Math.floor(z/cell))?.at(x,z,layer);
  }
  // A shared cut through a road must have identical coverage on both loaded cells.
  const blocks=new Map();
  async function obstructed(x,z){
    if(region.isOcean(x,z))return true;
    const a=Math.floor(x/cell),b=Math.floor(z/cell);
    for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
      const key=i+"_"+j;
      if(!region.buildingCells.has(key))continue;
      if(!blocks.has(key)){
        const rows=JSON.parse(await readFile("src/world/data/blocks/"+key+".json","utf8"));
        blocks.set(key,rows.map(([, , ...rings])=>rings.map(r=>{
          const points=[];
          for(let k=0;k<r.length;k+=2)points.push([i*cell+r[k]/2,j*cell+r[k+1]/2]);
          return points;
        })));
      }
      if(blocks.get(key).some(rings=>insideShape(x,z,rings)))return true;
    }
    return false;
  }
  let seamSamples=0,lotEdges=0;
  for(const [key,tile] of tiles){
    const current=surfaces.get(key);
    for(const [dx,dz] of [[1,0],[0,1]]){
      const adjacent=surfaces.get((tile.ix+dx)+"_"+(tile.iz+dz));
      if(!adjacent)continue;
      for(let t=.37;t<cell;t+=1){
        const x=(tile.ix+dx)*cell+dz*t,z=(tile.iz+dz)*cell+dx*t;
        for(const layer of ["road","walk"]){
          const first=current.at(x,z,layer),second=adjacent.at(x,z,layer);
          // Tile vertices snap to 1/32 m, so where a paving edge crosses the seam the two sides may end it a few
          // centimetres apart. That is not a gap: the sides agree again within 7 cm along the seam.
          const settles=[-.07,.07].some(d=>current.at(x+dz*d,z+dx*d,layer)===adjacent.at(x+dz*d,z+dx*d,layer));
          if(first!==second && !(layer==="walk" && settles)){
            // A surveyed wall lying exactly on a tile edge legitimately ends the sidewalk there.
            assert.equal(layer,"walk","Carriageway gap at "+[x,z]);
            const left=await obstructed(x-dx*.04,z-dz*.04),right=await obstructed(x+dx*.04,z+dz*.04);
            assert(left!==right,`Unmatched sidewalk at tile seam ${x},${z}`);lotEdges++;
          }
          if(first!==undefined)seamSamples++;
        }
      }
    }
  }
  const nodes=new Map();
  for(const road of region.roads){
    if(!isSurfaceStreet(road))continue;
    for (let i=0;i<road.points.length;i++) {
      const p=road.points[i],k=p.join(",");
      if(!nodes.has(k))nodes.set(k,{point:p,arms:new Set()});
      const {arms}=nodes.get(k);
      for(const j of [i-1,i+1])if(road.points[j])arms.add(road.points[j].join(","));
    }
  }
  let junctions=0;
  for(const {point,arms} of nodes.values()){
    if(arms.size<3)continue;
    const [x,z]=point, district=region.districtAt(x,z);
    if(district){
      const o=region.offset(district);
      if(getDistrict(district).isReserved(x-o.x,z-o.z))continue;
    }
    assert.equal(at(x,z,"road"),roadLevel,"Missing at-grade junction at "+point);
    assert.equal(at(x,z,"walk"),undefined,"Raised curb island in center of junction at "+point);
    junctions++;
  }
  let routeSamples=0;
  const from=region.car("lapa"),to=region.car("marina"),route=region.route(from,to);
  assert(route.length>1);
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2);
    for(let j=0;j<=n;j++){
      const f=j/(n||1),x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f;
      const near=region.nearbyRoad(x,z,true);
      if(!near.s || !isSurfaceStreet(near.s.road))continue;
      assert.equal(at(x,z,"road"),roadLevel,`Missing asphalt on Lapa–Marina route at ${x},${z}`);
      assert.equal(at(x,z,"walk"),undefined,`Sidewalk obstructs route at ${x},${z}`);
      for(const axle of [-1.03,0,1.03]){
        const length=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
        assert(region.canMove(x+axle*(b[0]-a[0])/length,z+axle*(b[1]-a[1])/length,.87,true),"Car axle blocked on the street deck at "+[x,z]);
      }
      routeSamples++;
    }
  }
  assert(routeSamples>500 && junctions>500 && marks>1000 && curbs>1000);
  console.log(`${tiles.size} street tiles, ${seamSamples} supported seam samples (${lotEdges} surveyed wall endpoints), ${junctions} clear junction centers, ${routeSamples} Lapa–Marina samples, ${triangles} upward triangles, ${curbs} curb edges, ${marks} paint triangles; ${uncoveredPaint} unsupported paint samples`);

  // After Aurélio's rescue, the route from Túnel Velho to the ledger doubles
  // back across the exit. Exercise both stacked levels with the live tile heights.
  const {structureStrips}=await server.ssrLoadModule("/src/world/road-strips.ts");
  const {mouthSide,overlapsVelhoLane}=await server.ssrLoadModule("/src/world/ground.ts");
  const {DriveSim}=await server.ssrLoadModule("/src/drive/sim.ts");
  const {tileGround}=await server.ssrLoadModule("/src/drive/tiles.ts");
  const key=Math.floor(-1219/cell)+"_"+Math.floor(5109/cell),tile=tiles.get(key);
  assert.ok(region.grade.pieces.every(p=>p.kind===1||!(p.portalA||p.portalB)),"Tunnel portal on an open road");
  assert.ok(overlapsVelhoLane([[-1228,5155],[-1234,5162],[-1231,5164]]));
  assert.ok(!overlapsVelhoLane([[-1232,5138],[-1234,5141],[-1230,5143]]),"Building over the bore lost");
  const height=(x,z)=>region.terrainHeight(x,z);
  region.setStreetHeights(key,streetTileSurface(tile,scale,cell,height,mouthSide).surface);
  const ground=tileGround(tile,scale,cell,height,roadLevel,walkLevel,mouthSide);
  const deck=structureStrips(key),sim=await DriveSim.create();
  sim.addGround(ground.vertices,ground.indices);
  sim.addGround(Float32Array.from(deck.positions),Uint32Array.from(deck.indices));
  sim.world.step();
  function cross(points,level,sidewalk=false){
    let y=level;
    for(let i=1;i<points.length;i++){
      const [ax,az]=points[i-1],[bx,bz]=points[i],n=Math.ceil(Math.hypot(bx-ax,bz-az)*4);
      for(let j=0;j<=n;j++){
        const x=ax+(bx-ax)*j/n,z=az+(bz-az)*j/n;
        const step=region.groundHeight(x,z,y);
        assert.ok(Math.abs(step-y)<.4,`Footing drops on the ledger route at ${x},${z}`);
        if(!sidewalk)assert.ok(Math.abs(sim.groundAt(x,z,y+1)-step)<.35,`Missing tyre support at ${x},${z}`);
        y=step;
      }
    }
    return y;
  }
  const bridge=[[-1197.9,5107.8],[-1205.3,5109.7],[-1210.4,5110.4],[-1227.3,5105.9],[-1235.6,5103.7]];
  const east=region.groundHeight(...bridge[0]),west=region.groundHeight(...bridge.at(-1));
  const lower=cross([[-1220.5,5128.3],[-1209.8,5097.1]],8);
  assert.ok(lower<9&&east>lower+4&&west>lower+4,"Bridge clearance over the lower lane");
  for(const offset of [-4.2,-2,0,2,4.2]){
    assert.ok(Math.abs(cross(bridge.map(([x,z])=>[x,z+offset]),east,Math.abs(offset)>3)-west)<.4);
  }
  assert.ok(Math.abs(cross([...bridge].reverse(),west)-east)<.4);
  // Start beside the SUV and keep the same level reference through the exit,
  // overpass and both hairpins. A reset between crossings can mask a wrong turn onto a lower deck.
  const {tunnel}=await server.ssrLoadModule("/src/campaign/rival-ambush.ts");
  const {ledgerDesk}=await server.ssrLoadModule("/src/campaign/rival-places.ts");
  const climb=region.guide(tunnel,ledgerDesk);
  assert.ok(climb.length>1&&Math.hypot(climb[0][0]-tunnel.x,climb[0][1]-tunnel.z)<10,"Guide misses the SUV");
  const [endX,endZ]=climb.at(-1);
  assert.ok(Math.hypot(endX-ledgerDesk.x,endZ-ledgerDesk.z)<25,"Guide misses the yard");
  assert.ok(cross(climb,8)>57,"Guide does not reach the upper terrace");
  console.log("Túnel Velho, Rua Real Grandeza and Ladeira dos Tabajaras support feet and wheels");
} finally {await server.close();}
