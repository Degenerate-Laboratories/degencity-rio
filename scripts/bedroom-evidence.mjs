import assert from "node:assert/strict";

// Sample the rendered room, the animated rig and the actual game camera.
export async function bedroomFrame(page,expected){
  const frame=await page.evaluate(async expected=>{
    const stage=__scene.getObjectByName("Bedroom confrontation");
    const room=__scene.getObjectByName("Alto da Coruja");
    const shot=stage?.userData.shot;
    if(!room||shot!==expected)return {shot};
    const source=await (await fetch("/src/campaign/compound.ts")).text();
    const threeURL=source.match(/from\s*"([^"]*three[._]webgpu[^"]*)"/)?.[1];
    if(!threeURL)throw Error("Cannot locate the running game's Three.js module");
    const [{Raycaster},{compoundBlocks}]=await Promise.all([import(threeURL),import("/src/campaign/compound.ts")]);
    const focus={
      arrival:["tome","luana"],tome:["tome"],leo:["leo"],luana:["luana"],release:["luana"],
      cuffs:["tome","police-1"],custody:["tome","police-1"],choice:["luana"],
      threat:["leo"],lower:["leo"],fall:["tome"],down:["tome"],leave:["leo"]
    }[shot];
    const camera=__camera;
    camera.updateMatrixWorld();
    room.updateWorldMatrix(true,true);
    const ray=new Raycaster(),people=[];
    for(const p of __castPeople){
      if(p.root.parent!==stage||!p.root.visible)continue;
      const point=p.root.getWorldPosition(camera.position.clone());
      const actor={id:p.id,blocked:compoundBlocks(point.x,point.z,.26),body:p.actor?.root.visible===true};
      if(focus.includes(p.id)){
        const head=p.actor?.bone("head")?.getWorldPosition(point.clone())??point.clone().add({x:0,y:1.5,z:0});
        const dir=head.clone().sub(camera.position);
        ray.far=dir.length()-.05;ray.set(camera.position,dir.normalize());
        actor.occluder=ray.intersectObject(room,true)[0]?.object.name??null;
        actor.faceInFrame=head.project(camera).toArray();
      }
      people.push(actor);
    }
    return {shot,elapsed:stage.userData.elapsed,eye:camera.position.toArray(),people,focus};
  },expected);
  assert.equal(frame.shot,expected,"The requested bedroom camera was on screen");
  assert.ok(frame.people?.length>=3,"The bedroom cast was present");
  for(const actor of frame.people){
    assert.ok(actor.body&&!actor.blocked,JSON.stringify({shot:expected,actor}));
    if(frame.focus.includes(actor.id)){
      assert.equal(actor.occluder,null,JSON.stringify({shot:expected,actor}));
      assert.ok(actor.faceInFrame.every(v=>Math.abs(v)<=1),JSON.stringify({shot:expected,actor}));
    }
  }
  return frame;
}
