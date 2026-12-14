// Run Nando and Léo's opening cuts against the same road and sidewalk triangles as the renderer.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Scene} from "three/webgpu";
import {createServer} from "vite";

const server=await createServer({configFile:false,server:{middlewareMode:true,ws:false,watch:null},appType:"custom",logLevel:"error"});
try {
  const load=path=>server.ssrLoadModule("/src/"+path+".ts");
  const {region}=await load("world/regional");
  const {mouthSide}=await load("world/ground");
  const {readStreetPlan,streetTileSurface}=await load("world/street-plan");
  const {dimensions}=await load("world/traffic-fleet");
  const {copaRide,rideStreets,CUT}=await load("campaign/ride-cut");
  const {people}=await load("client/cast-person");
  const packed=readFileSync("src/world/data/street-deck.bin");
  const {tiles,scale,cell}=readStreetPlan(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));
  const surfaces=new Map();
  function on(x,z,layer){
    const key=Math.floor(x/cell)+"_"+Math.floor(z/cell);
    if(!surfaces.has(key))surfaces.set(key,streetTileSurface(tiles.get(key),scale,cell,(x,z)=>region.terrainHeight(x,z),mouthSide).surface);
    return surfaces.get(key).at(x,z,layer)!==undefined;
  }
  let hidden=false;
  const scene=new Scene();
  const ride=copaRide({scene,state:{},ground:()=>0,travel(){},shot(){},hideTraffic:value=>{hidden=value;}});
  for(let cut=1;cut<=rideStreets.length;cut++){
    const {line:[ax,az,bx,bz],traffic}=rideStreets[cut%rideStreets.length];
    const length=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/length,dz=(bz-az)/length;
    const name=region.nearbyRoad(ax+20*dx,az+20*dz,true).s.road.name;
    ride.play("ride");
    ride.update(0);
    assert.ok(hidden);
    const cast=new Set([...people].map(p=>p.root));
    const cars=scene.children.filter(node=>!cast.has(node)).flatMap(node=>node.children);
    const kinds=["bike",...traffic.map(v=>v[0])];
    assert.equal(cars.length,kinds.length);
    for(let frame=0;frame<CUT*20;frame++){
      if(frame)ride.update(.05);
      const label=name+" at "+frame/20+" s",placed=[];
      assert.ok(Math.abs(Math.hypot(cars[0].position.x-ax,cars[0].position.z-az)-7*frame/20)<.01,label+" bike keeps moving");
      for(const [i,car] of cars.entries()){
        const kind=kinds[i],{width,length}=dimensions[kind],{x,z}=car.position;
        const s=region.nearbyRoad(x,z,true).s;
        const dot=((s.b[0]-s.a[0])*Math.sin(car.rotation.y)+(s.b[1]-s.a[1])*Math.cos(car.rotation.y))/s.length;
        if(s.road.oneway && Math.abs(dot)>.75)assert.ok(dot*s.road.oneway>0,label+" "+kind+" follows traffic");
        // Both flanks, including the bus overhangs and a margin at the kerb.
        for(const side of [-width/2-.15,width/2+.15])for(let n=0;n<=12;n++){
          const along=length*(n/12-.5);
          assert.ok(on(x+dx*along-dz*side,z+dz*along+dx*side,"road"),label+" "+kind+" stays on asphalt");
        }
        for(const other of placed){
          const a=other.x-x,b=other.z-z;
          assert.ok(Math.abs(dx*a+dz*b)>(length+other.length)/2+.2 || Math.abs(dz*a-dx*b)>(width+other.width)/2+.2,
            label+" "+kind+" clears "+other.kind);
        }
        placed.push({x,z,width,length,kind});
      }
      for(const p of people)if(p.pose!=="seat"){
        const {x,z}=p.root.position;
        assert.ok(on(x,z,"walk"),label+" "+p.id+" stays on sidewalk");
      }
    }
    console.log(name,traffic.length+" vehicles plus riders and walkers clear");
  }
  ride.end();
  assert.equal(hidden,false);
  assert.equal(people.size,0);
  assert.equal(scene.children.length,0);

  // After the cut, ambient buses follow compiled lanes. Include the flanks
  // and the overhang beyond each axle around bends near each shot.
  const {parseLanes}=await load("world/traffic/lanes");
  const {busRoad}=await load("world/traffic-network");
  const data=readFileSync("src/world/data/lanes.bin");
  const graph=parseLanes(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  const roads=new Map(region.roads.map(road=>[road.id,road]));
  const bus=dimensions.bus;
  let samples=0;
  for(let lane=0;lane<graph.count;lane++){
    const road=roads.get(graph.roadId(lane));
    if(!road || road.layer || !graph.lanes.spawn[lane] || !busRoad({road}) || graph.lanes.length[lane]<=13)continue;
    for(let s=bus.length/2;s<graph.lanes.length[lane]-bus.length/2;s+=.5){
      const center=graph.lanePoint(lane,s);
      if(rideStreets.every(({line:[x,z]})=>Math.hypot(x-center.x,z-center.z)>120))continue;
      const {x,z,dx,dz}=graph.longVehiclePose(lane,s,bus,road.width);
      for(const side of [-bus.width/2,bus.width/2])for(const along of [-.5,-.25,0,.25,.5]){
        assert.ok(on(x+dx*bus.length*along-dz*side,z+dz*bus.length*along+dx*side,"road"),
          road.name+" bus left the road near "+x+","+z);
      }
      samples++;
    }
  }
  assert.ok(samples>10000);
  console.log(samples+" ambient bus poses clear");
} finally {
  await server.close();
}
