// node cityscan/probe.mjs cityscan/tunnel-passage.mjs
// Drive the Velho campaign crossing and the Pasmado/Novo detours in both directions.
import assert from "node:assert/strict";

export default async function checkPassages({region,load,root,fs}) {
  const {readStreetPlan,roadLevel,walkLevel,streetTileSurface}=await load("/src/world/street-plan.ts");
  const {mouthSide}=await load("/src/world/ground.ts");
  const {structureStrips}=await load("/src/world/road-strips.ts");
  const {CityDrive}=await load("/src/drive/city.ts");
  const {Course}=await load("/src/drive/course.ts");
  const {Rival}=await load("/src/drive/rival.ts");
  const {cars}=await load("/src/drive/cars.ts");
  const bytes=fs.readFileSync(root+"src/world/data/street-deck.bin");
  const deck=readStreetPlan(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const terrain=(x,z,from)=>region.groundHeight(x,z,from);
  const ground={...deck,roadLevel,walkLevel,height:(x,z)=>region.terrainHeight(x,z),
    mouthSide,strips:structureStrips};
  const roads=region.roads.filter(r=>r.tunnel&&["Túnel Velho","Túnel do Pasmado","Túnel Novo"].includes(r.name));
  assert.equal(roads.length,5);
  for(const road of roads){
    const pieces=region.grade.of(road),positions=[];
    for(const [i,p] of pieces.entries()){
      const put=d=>{
        const x=p.ax+p.ux*d,z=p.az+p.uz*d;
        // Continue up the exit ramp from the previous station. Reusing
        // the tunnel floor for all 18 m of runoff sampled the lower fork
        // at Velho, even while all four tyres were on the climbing deck.
        const from=d>p.len?positions.at(-1).y:p.ha+.55;
        positions.push({x,z,y:terrain(x,z,from),half:p.half});
      };
      if(i===0)for(const d of [-18,-12,-8,-4])put(d);
      const samples=Math.ceil(p.len/2);
      for(let n=0;n<samples;n++)put(p.len*n/samples);
      if(i===pieces.length-1)for(const d of [0,4,8,12,18])put(p.len+d);
    }
    for(const direction of ["forward","reverse"]){
      const course=new Course(direction==="forward"?positions:[...positions].reverse(),false);
      const at=course.pose(2,0),drive=await CityDrive.create({...cars[0],topSpeed:13},ground,at);
      try{
        // A rendered tile adds triangles to the height query used by the fallback collision slab.
        drive.onCell=(key,live)=>{
          const tile=deck.tiles.get(key);
          if(tile)region.setStreetHeights(key,live?streetTileSurface(tile,deck.scale,deck.cell,ground.height,mouthSide).surface:null);
        };
        for(const key of drive.liveCells)drive.onCell(key,true);
        drive.place(at,true,terrain);
        const driver=new Rival(drive.car,course,.65,3);driver.lineOffset=()=>0;
        let best=0,since=0,peak=0,lift=0;
        for(let frame=0;frame<60*(course.length/5+25);frame++){
          // Disable the AI recovery teleport. Steering, throttle, tyres and collisions remain active.
          driver.update(1/60,[],0,false);drive.car.input.nos=0;
          drive.update(1/60,(x,z,r)=>!region.canMove(x,z,r,false,false),terrain);
          const station=course.at(driver.station),progress=station.s;
          lift=Math.max(lift,drive.car.pos.y-station.y);
          peak=Math.max(peak,drive.car.kmh);
          if(progress>=course.length-3)break;
          if(progress>best+.5){best=progress;since=0;}
          else if(++since>300)break;
        }
        const travelled=course.at(driver.station).s,label=road.name+" "+road.id+" "+direction;
        assert.ok(travelled>=course.length-3,label+" stopped at "+Math.round(travelled)+" of "+Math.round(course.length)+" m");
        assert.ok(peak<70,label+" was launched from the road at "+Math.round(peak)+" km/h");
        assert.ok(lift<2,label+" rose "+lift.toFixed(2)+" m above the road");
        console.log(label,Math.round(travelled)+" m");
      }finally{
        for(const key of drive.liveCells)region.setStreetHeights(key,null);
        drive.dispose();
      }
    }
  }
}
