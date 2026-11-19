import assert from "node:assert/strict";
import {createServer} from "vite";

const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {getDistrict}=await server.ssrLoadModule("/src/world/geography.ts");
  const {marinaShore,berthPoint,charterBerth,quayHeight,dockHeight,marinaBankDistance}=await server.ssrLoadModule("/src/world/marina-shore.ts");
  const {harbourDeck}=await server.ssrLoadModule("/src/world/marina-harbour.ts");
  const {createVenue}=await server.ssrLoadModule("/src/world/venues.ts");
  const district=getDistrict("marina"),offset=region.offset("marina");
  let shoreSamples=0;
  for(const [ax,az,bx,bz,nx,nz] of marinaShore.banks){
    const run=Math.hypot(bx-ax,bz-az);
    for(let s=.25;s<run;s+=1){
      const x=ax+(bx-ax)*s/run,z=az+(bz-az)*s/run;
      assert.ok(Math.abs(district.groundHeight(x,z)-quayHeight)<.015,"Shore missed the coping elevation");
      if(Math.max(Math.abs(x),Math.abs(z))<marinaShore.extent-.5){
        assert.equal(district.isWater(x+.03*nx,z+.03*nz),true,"Water normal reversed");
        assert.equal(district.isWater(x-.03*nx,z-.03*nz),false,"Bank has no dry side");
      }
      shoreSamples++;
    }
  }
  // Every compiled land triangle belongs to dry ground, including narrow inlets.
  for(const tris of Object.values(marinaShore.indices)){
    for(let i=0;i<tris.length;i+=3){
      const points=tris.slice(i,i+3).map(k=>marinaShore.vertices[k]);
      const x=points.reduce((v,p)=>v+p[0]/300,0),z=points.reduce((v,p)=>v+p[1]/300,0);
      assert.ok(!district.isWater(x,z)||marinaBankDistance(x,z)<.012,"Land crosses surveyed water");
    }
  }
  for(const [ax,az,bx,bz] of marinaShore.gangways) {
    assert.ok(!district.isWater(ax,az) && district.isWater(bx,bz));
    for(let t=0;t<=1;t+=.125) {
      const x=ax+(bx-ax)*t+offset.x,z=az+(bz-az)*t+offset.z;
      const deck=harbourDeck(x,z);
      assert.ok(Math.abs(deck-(offset.y+quayHeight+(dockHeight-quayHeight)*t))<.02,"Floating pier ramp misses a deck");
    }
  }
  // Walk from the actual arrival through both gangways to the yacht's reception.
  // The venue and the ordinary map provide the same union used by district-scenes.
  // Three's texture loader only needs an image event target for this CPU-only geometry check.
  globalThis.document={createElementNS:()=>new EventTarget()};
  const venue=createVenue("marina",{...charterBerth,y:0});
  let previous;
  for(let z=8;z>=-16.5;z-=.125){
    const point=berthPoint(0,z),height=venue.heightAt(point.x,point.z);
    assert.ok(!venue.blocks(point.x,point.z,.27));
    assert.ok(height!==undefined || district.canMove(point.x,point.z,.27),"Yacht not connected to playable land at "+z);
    if(z<-.03)assert.ok(district.isWater(point.x,point.z),"Charter dock is inland");
    const h=height??district.groundHeight(point.x,point.z);
    if(previous!==undefined)assert.ok(Math.abs(h-previous)<.065,"Boarding surface has a step at "+z);
    previous=h;
  }
  assert.ok(Math.abs(venue.anchors.find(a=>a.id==="marina.yacht.reception").y-previous)<.01);
  // A few metres beside the dock the water must stop the player.
  const open=berthPoint(4,-7);
  assert.ok(!district.canMove(open.x,open.z,.3) && venue.heightAt(open.x,open.z)===undefined);
  venue.dispose();
  console.log(shoreSamples+" shoreline samples meet the bank; "+marinaShore.gangways.length+" public gangways and both charter boarding ramps connect at their deck elevations.");
}finally{
  await server.close();
}
