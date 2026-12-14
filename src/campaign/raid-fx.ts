// Explosions for the raid column's run through the favela: fireball, smoke, flying debris, scorch marks, holes in
// walls and fires that keep burning. Original effect, built in code. Everything is instanced: five draw calls however
// much is burning, and no lights, because adding a light makes WebGPU rebuild every material in view.
import * as T from "three/webgpu";

type V3={x:number;y:number;z:number};
type Puff={p:T.Vector3;v:T.Vector3;life:number;span:number;from:number;to:number;drag:number;rise:number;hot:number};
const fireLimit=420,smokeLimit=520,debrisLimit=200,groundLimit=90,holeLimit=56,fireSites=18;

function canvasTexture(size:number,paint:(c:CanvasRenderingContext2D,s:number)=>void){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=size;
  paint(canvas.getContext("2d")!,size);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
}
function blob(c:CanvasRenderingContext2D,x:number,y:number,r:number,core:string,edge:string){
  const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,core);g.addColorStop(.55,edge);g.addColorStop(1,"rgba(0,0,0,0)");
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
// A fixed scatter keeps the painted textures the same on every run.
const scatter=(i:number)=>{const v=Math.sin(i*127.1+311.7)*43758.5453;return v-Math.floor(v);};

export function raidEffects(scene:T.Scene,water=false){
  const group=new T.Group();group.name="Raid explosions";scene.add(group);
  const fireMap=canvasTexture(64,(c,s)=>blob(c,s/2,s/2,s/2,"rgba(255,255,255,1)","rgba(255,255,255,.42)"));
  const smokeMap=canvasTexture(128,(c,s)=>{
    for(let i=0;i<9;i++)blob(c,s*(.3+scatter(i)*.4),s*(.3+scatter(i+20)*.4),s*(.2+scatter(i+40)*.12),"rgba(255,255,255,.62)","rgba(255,255,255,.26)");
  });
  const scorchMap=canvasTexture(128,(c,s)=>{
    blob(c,s/2,s/2,s/2,"rgba(8,7,6,.95)","rgba(14,12,10,.6)");
    c.strokeStyle="rgba(10,9,8,.5)";
    for(let i=0;i<26;i++){const a=scatter(i)*Math.PI*2,r=s*(.28+scatter(i+9)*.2);c.lineWidth=1+scatter(i+3)*3;c.beginPath();c.moveTo(s/2+Math.cos(a)*s*.12,s/2+Math.sin(a)*s*.12);c.lineTo(s/2+Math.cos(a)*r,s/2+Math.sin(a)*r);c.stroke();}
  });
  // A blown wall: soot around a ragged black opening with broken brick at its edge.
  const holeMap=canvasTexture(256,(c,s)=>{
    blob(c,s/2,s/2,s/2,"rgba(20,17,14,.92)","rgba(24,20,17,.5)");
    const edge=(scale:number,fill:string)=>{
      c.fillStyle=fill;c.beginPath();
      for(let i=0;i<=22;i++){const a=i/22*Math.PI*2,r=s*scale*(.74+scatter(i%22)*.42);c[i?"lineTo":"moveTo"](s/2+Math.cos(a)*r,s/2+Math.sin(a)*r*.86);}
      c.fill();
    };
    edge(.33,"#7a4a36");
    c.fillStyle="#5d3628";
    for(let i=0;i<40;i++){const a=scatter(i+50)*Math.PI*2,r=s*(.24+scatter(i+70)*.09);c.fillRect(s/2+Math.cos(a)*r-6,s/2+Math.sin(a)*r*.86-3,12,6);}
    edge(.25,"#050404");
  });
  const quad=new T.PlaneGeometry(1,1),flat=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),chip=new T.BoxGeometry(1,1,1);
  const fireMat=new T.MeshBasicMaterial({map:fireMap,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const smokeMat=new T.MeshBasicMaterial({map:smokeMap,transparent:true,depthWrite:false});
  const debrisMat=new T.MeshStandardMaterial({roughness:.9});
  const scorchMat=new T.MeshBasicMaterial({map:scorchMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3});
  const holeMat=new T.MeshBasicMaterial({map:holeMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,side:T.DoubleSide});
  const hide=new T.Matrix4().makeScale(0,0,0),white=new T.Color(1,1,1);
  function batch(geometry:T.BufferGeometry,material:T.Material,count:number,order:number){
    const mesh=new T.InstancedMesh(geometry,material,count);mesh.frustumCulled=false;mesh.renderOrder=order;
    for(let i=0;i<count;i++){mesh.setMatrixAt(i,hide);mesh.setColorAt(i,white);}
    group.add(mesh);return mesh;
  }
  const scorches=batch(flat,scorchMat,groundLimit,1),holes=batch(quad,holeMat,holeLimit,2),debris=batch(chip,debrisMat,debrisLimit,0);
  const smoke=batch(quad,smokeMat,smokeLimit,3),fire=batch(quad,fireMat,fireLimit,4);
  debris.castShadow=true;
  for(const mesh of [scorches,holes,debris,smoke,fire])mesh.count=0;
  // The camera of the last frame turns the puffs to face it.
  const facing=new T.Quaternion(),eye=new T.Vector3();
  let hasEye=false;
  const faceCamera:typeof fire.onBeforeRender=(_r,_s,camera)=>{
    if((camera as T.PerspectiveCamera).isPerspectiveCamera){
      facing.copy(camera.quaternion);eye.copy(camera.position);hasEye=true;
    }
  };
  fire.onBeforeRender=smoke.onBeforeRender=faceCamera;
  const make=():Puff=>({p:new T.Vector3(),v:new T.Vector3(),life:0,span:1,from:1,to:1,drag:0,rise:0,hot:1});
  const flames=Array.from({length:fireLimit},make),clouds=Array.from({length:smokeLimit},make);
  const chips=Array.from({length:debrisLimit},()=>({p:new T.Vector3(),v:new T.Vector3(),spin:new T.Vector3(),turn:new T.Euler(),size:new T.Vector3(),life:0,burning:false,tone:0}));
  let flameAt=0,cloudAt=0,chipAt=0,scorchAt=0,holeAt=0;
  const burning:{at:T.Vector3;left:number;size:number;next:number;smokeNext:number}[]=[];
  const m=new T.Matrix4(),s=new T.Vector3(),q=new T.Quaternion(),tint=new T.Color(),hot=new T.Color(),turn=new T.Quaternion();
  const rand=(a:number,b:number)=>a+Math.random()*(b-a);

  function flame(at:V3,vx:number,vy:number,vz:number,from:number,to:number,life:number,heat=1,drag=1.6,rise=1.5){
    const f=flames[flameAt=(flameAt+1)%fireLimit];
    f.p.set(at.x,at.y,at.z);f.v.set(vx,vy,vz);f.life=f.span=life;f.from=from;f.to=to;f.drag=drag;f.rise=rise;f.hot=heat;
  }
  function cloud(at:V3,vx:number,vy:number,vz:number,from:number,to:number,life:number,shade=.07){
    const c=clouds[cloudAt=(cloudAt+1)%smokeLimit];
    c.p.set(at.x,at.y,at.z);c.v.set(vx,vy,vz);c.life=c.span=life;c.from=from;c.to=to;c.drag=.7;c.rise=1.1;c.hot=shade;
  }
  function shard(at:V3,speed:number,size:number,tone:number,alight:boolean){
    const d=chips[chipAt=(chipAt+1)%debrisLimit],a=Math.random()*Math.PI*2,up=rand(.35,1);
    d.p.set(at.x,at.y+.4,at.z);d.v.set(Math.cos(a)*speed*(1-up*.5),speed*up,Math.sin(a)*speed*(1-up*.5));
    d.spin.set(rand(-9,9),rand(-9,9),rand(-9,9));d.size.set(size*rand(.4,1.6),size*rand(.15,.5),size*rand(.5,1.4));
    d.life=rand(2.2,4);d.burning=alight;d.tone=tone;
  }
  function scorch(at:V3,size:number){
    const slot=scorchAt=(scorchAt+1)%groundLimit;
    scorches.setMatrixAt(slot,m.compose(s.set(at.x,at.y+.09,at.z),q.setFromAxisAngle(T.Object3D.DEFAULT_UP,Math.random()*6.28),new T.Vector3(size,1,size)));
    scorches.setColorAt(slot,white);scorches.count=Math.max(scorches.count,slot+1);scorches.instanceMatrix.needsUpdate=true;scorches.instanceColor!.needsUpdate=true;
  }
  /** A fireball with smoke, shards and a scorch mark. `size` 1 is a rocket or a shell; a car is about 1.6. */
  function explode(at:V3,size=1,ground=at.y){
    flame(at,0,0,0,7*size,11*size,.11,1.6,0,0);                                       // flash
    for(let i=0;i<12;i++){
      const a=Math.random()*Math.PI*2,out=rand(1.5,6)*size;
      flame({x:at.x,y:at.y+.5,z:at.z},Math.cos(a)*out,rand(2,7.5)*size,Math.sin(a)*out,1.6*size,rand(3.6,5.8)*size,rand(.8,1.5),1.25,2.4);
    }
    for(let i=0;i<5;i++)flame({x:at.x+rand(-.6,.6),y:at.y+1+i*.5,z:at.z+rand(-.6,.6)},rand(-1,1),rand(7,11)*size,rand(-1,1),1.4*size,rand(2.8,4.2)*size,rand(1,1.7),1.1,1.3,2.5); // rolling column
    for(let i=0;i<26;i++){                                                             // sparks
      const a=Math.random()*Math.PI*2,out=rand(6,17)*size;
      flame({x:at.x,y:at.y+.6,z:at.z},Math.cos(a)*out,rand(3,15)*size,Math.sin(a)*out,.22,.05,rand(.5,1.1),1.4,.4,-9);
    }
    for(let i=0;i<14;i++){
      const a=Math.random()*Math.PI*2,out=rand(.6,3.4)*size;
      cloud({x:at.x+Math.cos(a)*size,y:at.y+rand(.8,2.6),z:at.z+Math.sin(a)*size},Math.cos(a)*out,rand(2.6,6.5)*size,Math.sin(a)*out,2.2*size,rand(6,9.5)*size,rand(2.6,4.8),rand(.04,.11));
    }
    for(let i=0;i<8;i++){                                                              // dust thrown along the ground
      const a=i/8*Math.PI*2+Math.random();
      cloud({x:at.x,y:ground+.5,z:at.z},Math.cos(a)*8*size,.6,Math.sin(a)*8*size,1.6*size,5*size,rand(1.2,2),rand(.32,.44));
    }
    for(let i=0;i<Math.round(16*size);i++)shard(at,rand(5,15)*size,rand(.25,.6),i%3?0x191614:0x4a4038,i%4===0);
    if(!water)scorch({x:at.x,y:ground,z:at.z},7.5*size);
  }
  /** A hole blown in a wall that faces along `normal` (flat on xz), with rubble and dust falling out of it. */
  function breach(at:V3,normal:{x:number;z:number},size=3.2){
    const slot=holeAt=(holeAt+1)%holeLimit;
    holes.setMatrixAt(slot,m.compose(s.set(at.x+normal.x*.14,at.y,at.z+normal.z*.14),
      q.setFromAxisAngle(T.Object3D.DEFAULT_UP,Math.atan2(normal.x,normal.z)),new T.Vector3(size,size*.86,1)));
    holes.count=Math.max(holes.count,slot+1);holes.instanceMatrix.needsUpdate=true;
    for(let i=0;i<12;i++)shard({x:at.x+normal.x*.5,y:at.y-.4,z:at.z+normal.z*.5},rand(2,8),rand(.3,.75),i%2?0x8a5540:0x9b948a,false);
    for(let i=0;i<7;i++)cloud({x:at.x+normal.x*rand(.5,2),y:at.y+rand(-1,1),z:at.z+normal.z*rand(.5,2)},normal.x*rand(1,5),rand(.5,2.5),normal.z*rand(1,5),2,rand(5,7.5),rand(2.4,4),rand(.42,.55));
  }
  /** A fire that keeps burning where something was hit, with a smoke column that marks the place from far off. */
  function burn(at:V3,seconds=70,size=1){
    if(burning.length>=fireSites)burning.shift();
    burning.push({at:new T.Vector3(at.x,at.y,at.z),left:seconds,size,next:0,smokeNext:0});
  }
  /** A rocket's exhaust or a shell's smoke at the muzzle. */
  function trail(at:V3,size=.7){
    flame(at,0,0,0,size*.9,size*.3,.16,1.2,0,0);
    cloud(at,rand(-.4,.4),rand(.2,.8),rand(-.4,.4),size*.7,size*2.6,rand(.9,1.5),.5);
  }
  function muzzle(at:V3,dir:V3,size=1){
    flame(at,dir.x*6,dir.y*6,dir.z*6,2.4*size,4.2*size,.13,1.5,0,0);
    for(let i=0;i<6;i++)cloud({x:at.x+dir.x*i*.5,y:at.y,z:at.z+dir.z*i*.5},dir.x*rand(3,9)+rand(-1,1),rand(.3,1.6),dir.z*rand(3,9)+rand(-1,1),1.1*size,rand(3,4.6)*size,rand(1,1.8),.4);
  }
  function write(mesh:T.InstancedMesh,list:Puff[],dt:number,paint:(p:Puff,t:number)=>void){
    let count=0;
    for(let i=0;i<list.length;i++){
      const p=list[i];
      if(p.life<=0)continue;
      p.life-=dt;
      if(p.life<=0){mesh.setMatrixAt(i,hide);continue;}
      count=i+1;
      const t=1-p.life/p.span;
      p.v.multiplyScalar(Math.max(0,1-p.drag*dt));p.v.y+=p.rise*dt;p.p.addScaledVector(p.v,dt);
      paint(p,t);
      mesh.setMatrixAt(i,m.compose(p.p,facing,s));mesh.setColorAt(i,tint);
    }
    mesh.count=count;
    if(count){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true;}
  }
  function update(dt:number,groundAt:(x:number,z:number)=>number){
    dt=Math.min(dt,.05);
    for(let i=burning.length-1;i>=0;i--){
      const b=burning[i];
      if((b.left-=dt)<=0){burning.splice(i,1);continue;}
      // Fires far behind the camera keep their smoke and drop their flames.
      const far=hasEye&&b.at.distanceToSquared(eye)>170**2,dying=Math.min(1,b.left/8);
      if(!far&&(b.next-=dt)<=0){
        b.next=.05;
        flame({x:b.at.x+rand(-1,1)*b.size,y:b.at.y+rand(.3,1.2),z:b.at.z+rand(-1,1)*b.size},rand(-.4,.4),rand(2.6,5.2),rand(-.4,.4),2.3*b.size*dying,.7*b.size,rand(.5,.95),1.1,.5,1);
      }
      if((b.smokeNext-=dt)<=0){
        b.smokeNext=far?.5:.2;
        cloud({x:b.at.x+rand(-.5,.5),y:b.at.y+1.8*b.size,z:b.at.z+rand(-.5,.5)},rand(.6,1.4),rand(3.4,5.2),rand(-.3,.5),1.7*b.size,rand(6,9)*b.size,rand(5,8),rand(.03,.09));
      }
    }
    write(fire,flames,dt,(p,t)=>{
      s.setScalar(p.from+(p.to-p.from)*Math.sqrt(t));
      // White heat, then orange, then a deep red that fades out against the additive blend.
      const cool=Math.min(1,t*1.5);
      tint.setRGB(1,.92-cool*.62,.62-cool*.56).multiplyScalar(p.hot*(1-t)*(1-t)*1.25);
    });
    write(smoke,clouds,dt,(p,t)=>{
      // Smoke cannot fade per instance: it thins by shrinking over its last third.
      s.setScalar((p.from+(p.to-p.from)*Math.sqrt(t))*(t>.68?1-(t-.68)/.32:Math.min(1,t*9)));
      const lit=p.hot+t*.13;tint.setRGB(lit,lit*.97,lit*.93);
    });
    let chipCount=0;
    for(let i=0;i<chips.length;i++){
      const d=chips[i];
      if(d.life<=0)continue;
      d.life-=dt;
      if(d.life<=0){debris.setMatrixAt(i,hide);continue;}
      chipCount=i+1;
      d.v.y-=22*dt;d.p.addScaledVector(d.v,dt);
      const floor=groundAt(d.p.x,d.p.z)+.08;
      if(water&&d.p.y<floor){d.life=0;debris.setMatrixAt(i,hide);continue;}
      if(d.p.y<floor){d.p.y=floor;d.v.y*=-.32;d.v.x*=.55;d.v.z*=.55;d.spin.multiplyScalar(.4);if(Math.abs(d.v.y)<1.2){d.v.set(0,0,0);d.spin.set(0,0,0);d.burning=false;}}
      d.turn.x+=d.spin.x*dt;d.turn.y+=d.spin.y*dt;d.turn.z+=d.spin.z*dt;
      if(d.burning&&Math.random()<dt*26)flame(d.p,0,.8,0,.75,.2,.42,1,.5,1);
      debris.setMatrixAt(i,m.compose(d.p,turn.setFromEuler(d.turn),s.copy(d.size).multiplyScalar(Math.min(1,d.life*2))));
      debris.setColorAt(i,hot.setHex(d.tone));
    }
    debris.count=chipCount;
    if(chipCount){debris.instanceMatrix.needsUpdate=true;debris.instanceColor!.needsUpdate=true;}
  }
  return {explode,breach,burn,trail,muzzle,scorch,update,
    get active(){return !!(burning.length||fire.count||smoke.count||debris.count);},
    dispose(){group.removeFromParent();for(const batch of [scorches,holes,debris,smoke,fire])batch.dispose();for(const o of [quad,flat,chip,fireMat,smokeMat,debrisMat,scorchMat,holeMat,fireMap,smokeMap,scorchMap,holeMap])o.dispose();}};
}
