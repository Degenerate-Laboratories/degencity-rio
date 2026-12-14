// Exercise the city sweep and the Rapier car with the real cast rig.
// No character meshes, textures or particles are needed for the contact test.
import assert from "node:assert/strict";
import {Scene} from "three/webgpu";
import {createServer} from "vite";

const server=await createServer({
  configFile:false,server:{middlewareMode:true,ws:false,watch:null},appType:"custom",logLevel:"error",
  plugins:[{name:"headless-contact",enforce:"pre",load(id){
    if(id.endsWith("/gyms/combat/assets.ts"))return "export const loadModel=async()=>({scene:null});";
    if(id.endsWith("/gyms/combat/wounds/interior.ts"))return "export const loadInterior=async()=>({});";
    if(id.endsWith("/gyms/combat/workshop-fx.ts"))return "export class WorkshopEffects{update(){} clear(){} impact(){}}";
  }}],
});
try {
  const load=path=>server.ssrLoadModule("/src/"+path+".ts");
  const {CityDrive}=await load("drive/city"),{cars}=await load("drive/cars");
  const {CastPerson}=await load("client/cast-person");
  const {createCityInjuries}=await load("client/city-injury");
  const scene=new Scene(),start={x:0,y:0,z:6,yaw:0};
  const drive=await CityDrive.create(cars[0],{tiles:new Map(),cell:1000,scale:1,height:()=>0,roadLevel:0,walkLevel:0},start);
  const {car,sim}=drive;
  sim.addMovingGround(250,250).setTranslation({x:0,y:-.1,z:0},true);
  const traffic=[];
  const injuries=await createCityInjuries(scene,drive,()=>0,()=>false,()=>traffic);
  const extra=new CastPerson("city-office","spectator",scene);
  extra.visible=true;
  function advance(frames){
    for(let i=0;i<frames;i++){
      drive.update(1/60);
      if(extra.ragdoll){
        extra.ragdoll.matrix(extra.worldMatrix);
        extra.position.setFromMatrixPosition(extra.worldMatrix);
      }
      injuries.update(1/60);
    }
  }
  const velocity={x:0,y:0,z:-8};
  advance(30);
  extra.protectedFromTraffic=true;
  car.body.setLinvel(velocity,true);
  advance(75);
  assert.ok(car.pos.z<0);
  assert.equal(extra.health,100);
  assert.equal(extra.ragdoll,undefined);
  extra.protectedFromTraffic=false;
  car.reset(start);
  car.body.setLinvel(velocity,true);
  advance(75);
  const rig=extra.ragdoll;
  assert.ok(rig);
  assert.equal(extra.health,0);
  advance(450);
  assert.equal(extra.ped.state,"down");
  assert.equal(extra.ped.parts.length,0);
  const {x,y,z}=extra.position;
  car.reset({...start,x,z:z+6});
  car.body.setLinvel(velocity,true);
  advance(90);
  assert.ok(car.pos.z<z-car.spec.length/2);
  assert.equal(extra.ragdoll,rig);
  assert.equal(extra.ped.state,"down");
  traffic.push({x,y,z,speed:10,type:"bus",yaw:0});
  advance(1);
  assert.equal(extra.ragdoll,rig);
  assert.equal(extra.ped.state,"down");
  injuries.recover(extra);
  assert.equal(extra.health,100);
  assert.equal(extra.ragdoll,undefined);
  extra.dispose();
  sim.world.free();
  console.log("Protected cast, normal contact, settled pose under player and ambient traffic, and recovery passed");
} finally {
  await server.close();
}
