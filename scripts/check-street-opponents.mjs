// Two real rivals race on the campaign road deck, with the player's car parked clear of the line.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createServer} from "vite";

const server=await createServer({configFile:false,server:{middlewareMode:true,ws:false,watch:null},appType:"custom",logLevel:"error"});
try {
  const load=path=>server.ssrLoadModule("/src/"+path+".ts");
  const {region}=await load("world/regional");
  const {readStreetPlan,roadLevel,walkLevel}=await load("world/street-plan");
  const {streetRaceCourse,raceStarts}=await load("world/circuits");
  const {structureStrips}=await load("world/road-strips");
  const {mouthSide}=await load("world/ground");
  const {CityDrive}=await load("drive/city");
  const {cars}=await load("drive/cars");
  const {Race}=await load("drive/race");
  const {gridRivals}=await load("client/street-opponents");
  const packed=readFileSync("src/world/data/street-deck.bin");
  const {tiles,scale,cell}=readStreetPlan(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));
  const ground={tiles,scale,cell,height:(x,z)=>region.terrainHeight(x,z),roadLevel,walkLevel,mouthSide,strips:structureStrips};
  assert.equal(raceStarts.length,5);
  for (const event of raceStarts) {
    const {course,gates,grid}=streetRaceCourse(event);
    if (event.id==="reboucas") {
      // Charging straight through the junction used to pin both rivals in the turn.
      const launch=await CityDrive.create(cars[0],ground,grid(0)),start=new Race(gates,"circuit",1);
      launch.place(grid(1),false,(x,z,y)=>region.groundHeight(x,z,y));
      start.add(launch.car,"Léo",true);
      gridRivals(launch.sim,start,course,grid);
      launch.sim.race=start;
      launch.sim.dirty=false;
      start.start();
      for(let frame=0;frame<60*13;frame++){
        launch.car.input.throttle=start.state==="running"&&start.clock<3?1:0;
        launch.update(1/60);
      }
      for(const {name,splits} of start.entrants.slice(1)){
        assert.ok(splits[1]<9,name+" reached checkpoint 2 with the player accelerating");
        console.log("Rebouças full throttle",name,"checkpoint 2",splits[1].toFixed(2)+" s");
      }
      launch.sim.world.free();
    }
    const drive=await CityDrive.create(cars[0],ground,grid(0)),sim=drive.sim;
    drive.car.body.setEnabled(false);
    drive.car.reset({...grid(0),x:grid(0).x-82});
    const race=new Race(gates,course.closed?"circuit":"sprint",1);
    const rivals=gridRivals(sim,race,course,grid);
    assert.deepEqual(rivals.map(({driver})=>driver.spec.id),["jaguar","garra"]);
    sim.race=race;
    sim.dirty=false;
    race.start();
    const peaks=[0,0];
    for (let frame=0;frame<60*(course.length/17+30);frame++) {
      drive.update(1/60);
      if (race.state==="finished") break;
      race.entrants.forEach(({car,finish},i)=>{
        if (finish===undefined) peaks[i]=Math.max(peaks[i],car.kmh);
      });
    }
    for (const [i,{car,finish,passed,splits}] of race.entrants.entries()) {
      const label=event.id+" "+car.spec.name;
      if (event.id==="reboucas") assert.ok(splits[1]<9,label+" cleared the first right without a reset");
      assert.equal(passed,gates.length+Number(course.closed),label+" crossed every gate");
      assert.ok(finish>0,label+" finished");
      const average=course.length*3.6/finish;
      assert.ok(peaks[i]>(event.id==="lapa"?95:155),label+" reaches racing speed");
      assert.ok(average>(event.id==="lapa"?45:90),label+" keeps a competitive pace");
      console.log(label,passed+" gates",Math.round(finish)+" s",Math.round(average)+" km/h average",Math.round(peaks[i])+" km/h peak");
    }
    sim.world.free();
  }
} finally {
  await server.close();
}
